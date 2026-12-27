import crypto from 'node:crypto';
import type { Audience, Gender, RiskTier, UserRole } from '../src/shared/types.ts';
import { config } from './core/config.ts';
import { hmac, safeEqual, signToken, verifyToken } from './core/crypto.ts';
import { getKV } from './core/kv.ts';
import { consume } from './core/rateLimit.ts';

// ---------------------------------------------------------------------------------------------
// Text helpers
// ---------------------------------------------------------------------------------------------
export function maskMobile(mobile: string): string {
  if (mobile.length < 8) return '***';
  return `${mobile.slice(0, 4)}***${mobile.slice(-4)}`;
}

// eslint-disable-next-line no-control-regex
const CONTROL_CHARS = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/g;

/** Strips markup-significant and control/bidi-override characters, trims and caps the length. */
export function sanitizeText(input: unknown, maxLen = 600): string {
  return String(input ?? '')
    .replace(CONTROL_CHARS, '')
    .replace(/[<>]/g, '')
    .trim()
    .slice(0, maxLen);
}

/** Canonical Persian form so banned-term checks cannot be dodged with ي/ك, ZWNJ, tatweel or digit variants. */
export function normalizeFa(text: string): string {
  return String(text || '')
    .normalize('NFKC')
    .replace(/[\u064A\u0649]/g, '\u06CC')
    .replace(/\u0643/g, '\u06A9')
    .replace(/[\u200B-\u200D\u2060\uFEFF\u0640\u064B-\u065F]/g, '')
    .replace(/[\u06F0-\u06F9]/g, (d) => String(d.charCodeAt(0) - 0x06f0))
    .replace(/[\u0660-\u0669]/g, (d) => String(d.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();
}

const HOST_RE = /^(?=.{4,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/i;

export function validateExternalUrl(url: string, kind: 'whatsapp' | 'bale' | 'instagram' | 'website'): string | null {
  const cleaned = String(url || '').trim();
  if (!cleaned || cleaned.length > 500 || /[\r\n\t\s"'<>\\]/.test(cleaned)) return null;
  if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned) && !/^https?:\/\//i.test(cleaned)) return null;
  try {
    const parsed = new URL(/^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    if (parsed.username || parsed.password) return null;
    if (parsed.port && parsed.port !== '80' && parsed.port !== '443') return null;
    const host = parsed.hostname.toLowerCase();
    // Only real DNS names: rejects every IPv4/IPv6 literal (incl. decimal/hex/octal forms), localhost, single-label hosts.
    if (!HOST_RE.test(host)) return null;
    if (/(^|\.)(localhost|local|internal|intranet|lan|home|corp|test|invalid|example)$/.test(host)) return null;
    if (kind === 'whatsapp' && !['wa.me', 'api.whatsapp.com'].includes(host)) return null;
    if (kind === 'bale' && !['ble.ir', 'web.bale.ai'].includes(host)) return null;
    if (kind === 'instagram' && !['instagram.com', 'www.instagram.com'].includes(host)) return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

// ---------------------------------------------------------------------------------------------
// OTP (hash-only storage, atomic attempt counters, layered rate limits)
// ---------------------------------------------------------------------------------------------
const OTP_TTL_SEC = 120;

type OtpFail = { ok: false; code: string; message: string; retryAfterSec?: number };

export async function issueOtp(mobile: string, ip: string): Promise<{ ok: true; code: string } | OtpFail> {
  const checks: Array<[string, string, number, number, string]> = [
    ['otp-cd', mobile, 60_000, 1, 'کد قبلی هنوز معتبر است. پس از یک دقیقه می‌توانید کد جدید بگیرید.'],
    ['otp-h', mobile, 3600_000, 5, 'تعداد درخواست کد برای این شماره بیش از سقف ساعتی است. کمی بعد دوباره امتحان کنید.'],
    ['otp-ip', ip, 3600_000, 20, 'تعداد درخواست‌ها از این شبکه بیش از حد مجاز است. کمی بعد دوباره امتحان کنید.'],
    // SMS-pumping guard: sequential numbers sharing the same 8-digit prefix.
    ['otp-pfx', mobile.slice(0, 8), 3600_000, 25, 'درخواست‌های مشکوک شناسایی شد. کمی بعد دوباره امتحان کنید.'],
  ];
  for (const [name, key, win, max, message] of checks) {
    const r = await consume(name, key, win, max, true);
    if (!r.allowed) return { ok: false, code: 'OTP_RATE_LIMIT', message, retryAfterSec: r.retryAfterSec };
  }
  const rawCode = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  await getKV().set(`otp:${mobile}`, hmac('otp', `${mobile}:${rawCode}`), OTP_TTL_SEC);
  return { ok: true, code: rawCode };
}

export async function verifyOtpCode(mobile: string, rawCode: string, ip: string): Promise<{ ok: true } | OtpFail> {
  const ipGate = await consume('otp-verify-ip', ip, 600_000, 40, true);
  if (!ipGate.allowed) {
    return { ok: false, code: 'OTP_LOCKED', message: 'تلاش‌های ناموفق زیاد از این شبکه. کمی بعد دوباره تلاش کنید.', retryAfterSec: ipGate.retryAfterSec };
  }
  // Atomic attempt counter (works across instances with Redis): 5 tries per 15 minutes per mobile.
  const gate = await consume('otp-try', mobile, 15 * 60_000, 5, true);
  if (!gate.allowed) {
    return { ok: false, code: 'OTP_LOCKED', message: 'به دلیل تلاش‌های ناموفق، ورود موقتاً محدود شده است. ۱۵ دقیقه دیگر تلاش کنید.', retryAfterSec: gate.retryAfterSec };
  }
  const stored = await getKV().get(`otp:${mobile}`);
  if (!stored) {
    return { ok: false, code: 'OTP_EXPIRED', message: 'اعتبار کد دو دقیقه‌ای به پایان رسیده یا کدی درخواست نشده است.' };
  }
  const expected = hmac('otp', `${mobile}:${String(rawCode).trim()}`);
  if (!safeEqual(expected, stored)) {
    return { ok: false, code: 'OTP_INVALID', message: 'کد وارد شده صحیح نیست.' };
  }
  await getKV().del(`otp:${mobile}`);
  return { ok: true };
}

// ---------------------------------------------------------------------------------------------
// Sessions: short-lived access token + rotating, reuse-detecting refresh token (HttpOnly cookie)
// ---------------------------------------------------------------------------------------------
interface SessionRecord {
  u: string; // user id
  h: string; // current refresh hash
  ph?: string; // previous refresh hash (10 s grace for parallel tabs)
  pexp?: number;
  ua?: string;
  ip?: string;
  at: number;
  /** privileged (staff-role) session => shorter absolute lifetime */
  pv?: boolean;
}

interface AccessPayload {
  sub: string;
  sid: string;
  ep: number;
  exp: number;
}

async function userEpoch(userId: string): Promise<number> {
  return Number((await getKV().get(`ue:${userId}`)) ?? 0);
}

export interface IssuedSession {
  accessToken: string;
  refreshToken: string;
  sid: string;
  accessExpiresAt: number;
  refreshMaxAgeSec: number;
}

function mintAccess(userId: string, sid: string, epoch: number): { token: string; exp: number } {
  const exp = Date.now() + config.accessTtlSec * 1000;
  return { token: signToken('access', { sub: userId, sid, ep: epoch, exp } satisfies AccessPayload), exp };
}

export async function createSession(
  userId: string,
  meta: { ua?: string; ip?: string; privileged?: boolean }
): Promise<IssuedSession> {
  const sid = crypto.randomUUID();
  const secret = crypto.randomBytes(32).toString('base64url');
  const maxAge = meta.privileged ? config.adminSessionTtlSec : config.refreshTtlSec;
  const rec: SessionRecord = {
    u: userId,
    h: hmac('refresh', secret),
    ua: (meta.ua || '').slice(0, 200),
    ip: meta.ip,
    at: Date.now(),
    pv: Boolean(meta.privileged),
  };
  await getKV().set(`sess:${sid}`, JSON.stringify(rec), maxAge);
  const { token, exp } = mintAccess(userId, sid, await userEpoch(userId));
  return { accessToken: token, refreshToken: `${sid}.${secret}`, sid, accessExpiresAt: exp, refreshMaxAgeSec: maxAge };
}

export async function verifySessionToken(token: string | undefined): Promise<{ userId: string; sid: string } | null> {
  const p = verifyToken<AccessPayload>('access', token);
  if (!p || typeof p.sub !== 'string' || typeof p.sid !== 'string') return null;
  const kv = getKV();
  if (await kv.get(`rev:${p.sid}`)) return null;
  if ((await userEpoch(p.sub)) !== p.ep) return null;
  return { userId: p.sub, sid: p.sid };
}

export type RefreshResult =
  | { ok: true; userId: string; session: IssuedSession }
  | { ok: false; reason: 'invalid' | 'reuse' };

export async function refreshSession(refreshToken: string | undefined, meta: { ua?: string; ip?: string }): Promise<RefreshResult> {
  if (!refreshToken || refreshToken.length > 200) return { ok: false, reason: 'invalid' };
  const dot = refreshToken.indexOf('.');
  if (dot < 1) return { ok: false, reason: 'invalid' };
  const sid = refreshToken.slice(0, dot);
  const secret = refreshToken.slice(dot + 1);
  const kv = getKV();
  const raw = await kv.get(`sess:${sid}`);
  if (!raw) return { ok: false, reason: 'invalid' };
  let rec: SessionRecord;
  try {
    rec = JSON.parse(raw) as SessionRecord;
  } catch {
    return { ok: false, reason: 'invalid' };
  }
  const presented = hmac('refresh', secret);
  const now = Date.now();
  const isCurrent = safeEqual(presented, rec.h);
  const isGraceReplay = Boolean(rec.ph && rec.pexp && rec.pexp > now && safeEqual(presented, rec.ph));
  if (!isCurrent && !isGraceReplay) {
    // A rotated-out token was replayed => assume theft: kill the whole session immediately.
    await revokeSession(sid);
    return { ok: false, reason: 'reuse' };
  }
  const newSecret = crypto.randomBytes(32).toString('base64url');
  if (isCurrent) {
    rec.ph = rec.h;
    rec.pexp = now + 10_000;
    rec.h = hmac('refresh', newSecret);
    rec.ip = meta.ip;
    rec.ua = (meta.ua || rec.ua || '').slice(0, 200);
    const cap = rec.pv ? config.adminSessionTtlSec : config.refreshTtlSec;
    const remainingSec = Math.max(30, Math.round((rec.at + cap * 1000 - now) / 1000));
    if (rec.at + cap * 1000 <= now) {
      await revokeSession(sid);
      return { ok: false, reason: 'invalid' };
    }
    await kv.set(`sess:${sid}`, JSON.stringify(rec), remainingSec);
  }
  const { token, exp } = mintAccess(rec.u, sid, await userEpoch(rec.u));
  return {
    ok: true,
    userId: rec.u,
    session: {
      accessToken: token,
      // Grace replays receive the same (already rotated) secret they can no longer use; they only need the access token.
      refreshToken: `${sid}.${isCurrent ? newSecret : secret}`,
      sid,
      accessExpiresAt: exp,
      refreshMaxAgeSec: rec.pv ? config.adminSessionTtlSec : config.refreshTtlSec,
    },
  };
}

export async function revokeSession(sid: string): Promise<void> {
  const kv = getKV();
  await kv.del(`sess:${sid}`);
  await kv.set(`rev:${sid}`, '1', config.accessTtlSec + 60);
}

/** Invalidates every session of a user (blocked, role changed, password-equivalent reset). */
export async function revokeAllSessionsForUser(userId: string): Promise<void> {
  await getKV().incr(`ue:${userId}`);
}

// ---------------------------------------------------------------------------------------------
// Two-factor login challenge (privileged roles)
// ---------------------------------------------------------------------------------------------
export interface LoginChallenge {
  sub: string;
  mode: 'verify' | 'setup';
  /** Encrypted pending TOTP seed (setup only). */
  setup?: string;
  exp: number;
}
export function signLoginChallenge(c: Omit<LoginChallenge, 'exp'>): string {
  return signToken('challenge', { ...c, exp: Date.now() + 5 * 60_000 });
}
export function verifyLoginChallenge(token: string | undefined): LoginChallenge | null {
  return verifyToken<LoginChallenge>('challenge', token);
}

// ---------------------------------------------------------------------------------------------
// Authorization helpers
// ---------------------------------------------------------------------------------------------
export const PRIVILEGED_ROLES: readonly UserRole[] = ['admin', 'support', 'finance', 'content_editor'];

/**
 * Shared server-side gender audience filter rule (per docs/07 §1):
 * - male viewer -> ONLY 'men' | 'both'
 * - female viewer -> 'women' | 'men' | 'both'
 * - null -> viewer must choose audience before viewing results
 */
export function isServiceVisibleToGender(serviceAudience: Audience, viewerGender: Gender | null): boolean {
  if (!viewerGender) return false;
  if (viewerGender === 'female') return true;
  return serviceAudience === 'men' || serviceAudience === 'both';
}

export function checkComplianceTerms(text: string, bannedTerms: string[], riskTier: RiskTier): string[] {
  if (riskTier < 3) return [];
  const normalized = normalizeFa(text);
  const flags: string[] = [];
  for (const term of bannedTerms) {
    const t = normalizeFa(term);
    if (t && normalized.includes(t)) flags.push(term);
  }
  return flags;
}
