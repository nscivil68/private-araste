import crypto from 'node:crypto';
import { config } from './config.ts';

/** HKDF-derived, purpose-separated keys so a leak/misuse of one context never affects another. */
function derive(purpose: string): Buffer {
  return Buffer.from(crypto.hkdfSync('sha256', config.sessionSecret, 'arasteh-v1', purpose, 32));
}

const KEYS = {
  access: derive('access-token'),
  refresh: derive('refresh-token'),
  otp: derive('otp-code'),
  challenge: derive('login-challenge'),
  data: derive('data-encryption'),
  ticket: derive('download-ticket'),
};
export type KeyPurpose = keyof typeof KEYS;

export function hmac(purpose: KeyPurpose, data: string): string {
  return crypto.createHmac('sha256', KEYS[purpose]).update(data).digest('base64url');
}

export function safeEqual(a: string, b: string): boolean {
  const ab = Buffer.from(a);
  const bb = Buffer.from(b);
  return ab.length === bb.length && crypto.timingSafeEqual(ab, bb);
}

/** AES-256-GCM envelope for secrets at rest (e.g. TOTP seeds). Format: v1.iv.tag.ciphertext (base64url). */
export function encryptSecret(plain: string): string {
  const iv = crypto.randomBytes(12);
  const c = crypto.createCipheriv('aes-256-gcm', KEYS.data, iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return ['v1', iv.toString('base64url'), c.getAuthTag().toString('base64url'), enc.toString('base64url')].join('.');
}

export function decryptSecret(blob: string): string | null {
  try {
    const [v, iv, tag, data] = blob.split('.');
    if (v !== 'v1') return null;
    const d = crypto.createDecipheriv('aes-256-gcm', KEYS.data, Buffer.from(iv, 'base64url'));
    d.setAuthTag(Buffer.from(tag, 'base64url'));
    return Buffer.concat([d.update(Buffer.from(data, 'base64url')), d.final()]).toString('utf8');
  } catch {
    return null;
  }
}

/** Compact signed token: base64url(json).sig — used for access tokens and short-lived login challenges. */
export function signToken(purpose: 'access' | 'challenge', payload: Record<string, unknown>): string {
  const body = Buffer.from(JSON.stringify(payload)).toString('base64url');
  return `${body}.${hmac(purpose, body)}`;
}

export function verifyToken<T extends { exp: number }>(purpose: 'access' | 'challenge', token: string | undefined): T | null {
  if (!token || token.length > 2048) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  if (!safeEqual(parts[1], hmac(purpose, parts[0]))) return null;
  try {
    const decoded = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8')) as T;
    if (typeof decoded.exp !== 'number' || decoded.exp < Date.now()) return null;
    return decoded;
  } catch {
    return null;
  }
}
