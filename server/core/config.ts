/**
 * Central, validated runtime configuration.
 * The process FAILS FAST in production when a security-critical value is missing or weak,
 * instead of silently falling back to an insecure default.
 */
import crypto from 'node:crypto';

const env = process.env;
const isProd = env.NODE_ENV === 'production';

function bool(name: string, fallback: boolean): boolean {
  const v = (env[name] ?? '').trim().toLowerCase();
  if (!v) return fallback;
  return v === '1' || v === 'true' || v === 'yes';
}

function int(name: string, fallback: number, min: number, max: number): number {
  const n = Number(env[name]);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, Math.round(n)));
}

function list(name: string): string[] {
  return (env[name] || '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
}

const problems: string[] = [];
const warnings: string[] = [];

let sessionSecret = (env.SESSION_SECRET || '').trim();
if (!sessionSecret) {
  if (isProd) problems.push('SESSION_SECRET is required in production (min 32 chars).');
  // Dev only: ephemeral secret (tokens die on restart, never reused across processes).
  sessionSecret = crypto.randomBytes(48).toString('hex');
} else if (isProd && sessionSecret.length < 32) {
  problems.push('SESSION_SECRET must be at least 32 characters.');
}

const appUrl = (env.APP_URL || '').trim().replace(/\/+$/, '');
const databaseUrl = (env.DATABASE_URL || '').trim();
const databaseSsl = bool('DATABASE_SSL', databaseUrl.startsWith('mysql:'));
if (isProd && !/^https:\/\//i.test(appUrl)) {
  problems.push('APP_URL must be set to the public https:// origin in production.');
}

const paymentProvider = (env.PAYMENT_PROVIDER || (isProd ? '' : 'sandbox')).trim().toLowerCase();
if (isProd && paymentProvider === 'sandbox' && !bool('ALLOW_SANDBOX_PAYMENTS_IN_PROD', false)) {
  problems.push('PAYMENT_PROVIDER=sandbox is not allowed in production (set a real gateway).');
}

const seedDemoData = bool('SEED_DEMO_DATA', !isProd);
if (isProd && seedDemoData && !bool('I_UNDERSTAND_DEMO_DATA_IN_PROD', false)) {
  problems.push('SEED_DEMO_DATA=true is forbidden in production (demo users/admins would be created).');
}

if (isProd && (!(env.SMS_PROVIDER_URL || '').trim() || !(env.SMS_API_KEY || '').trim())) {
  warnings.push('SMS_PROVIDER_URL / SMS_API_KEY are not configured; OTP login is disabled until the SMS provider is added.');
}
if (isProd && paymentProvider === 'zarinpal' && !(env.ZARINPAL_MERCHANT_ID || '').trim()) {
  problems.push('ZARINPAL_MERCHANT_ID is required when PAYMENT_PROVIDER=zarinpal.');
}

if (isProd && !(env.DATABASE_URL || '').trim() && !bool('ALLOW_FILE_STORE_IN_PROD', false)) {
  problems.push('DATABASE_URL (managed MySQL-compatible database) is required in production. File storage is single-node only (ALLOW_FILE_STORE_IN_PROD=true to override).');
}

if (problems.length > 0) {
  // eslint-disable-next-line no-console
  console.error(`\n[config] Refusing to start:\n - ${problems.join('\n - ')}\n`);
  process.exit(1);
}

if (warnings.length > 0) {
  // SMS is an optional integration: the storefront and non-OTP flows remain available.
  console.warn(`[config] Warnings:\n - ${warnings.join('\n - ')}\n`);
}

export const config = {
  isProd,
  port: int('PORT', 3000, 1, 65535),
  appUrl,
  allowedOrigins: Array.from(new Set([appUrl, ...list('ALLOWED_ORIGINS')].filter(Boolean))),
  trustProxyHops: int('TRUST_PROXY_HOPS', 1, 0, 5),
  sessionSecret,
  /** Access tokens are short-lived; the HttpOnly refresh cookie keeps the user signed in. */
  accessTtlSec: int('ACCESS_TTL_SEC', 15 * 60, 60, 3600),
  refreshTtlSec: int('REFRESH_TTL_SEC', 30 * 24 * 3600, 3600, 90 * 24 * 3600),
  adminSessionTtlSec: int('ADMIN_SESSION_TTL_SEC', 8 * 3600, 600, 24 * 3600),
  redisUrl: (env.REDIS_URL || '').trim(),
  databaseUrl,
  databaseSsl,
  databasePoolMax: int('DATABASE_POOL_MAX', 20, 2, 200),
  dataDir: (env.DATA_DIR || '').trim(),
  seedDemoData,
  bootstrapAdminMobile: (env.BOOTSTRAP_ADMIN_MOBILE || '').trim(),
  require2faForStaffRoles: bool('REQUIRE_2FA_PRIVILEGED', isProd),
  enableProjectExport: bool('ENABLE_PROJECT_EXPORT', false) && !isProd,
  exposeOtpInResponse: !isProd && bool('SANDBOX_OTP_IN_RESPONSE', true),
  smsConfigured: Boolean((env.SMS_PROVIDER_URL || '').trim() && (env.SMS_API_KEY || '').trim()),
  push: {
    publicKey: (env.VAPID_PUBLIC_KEY || '').trim(),
    privateKey: (env.VAPID_PRIVATE_KEY || '').trim(),
    subject: (env.VAPID_SUBJECT || '').trim(),
  },
  payment: {
    provider: paymentProvider as '' | 'sandbox' | 'zarinpal',
    zarinpalMerchantId: (env.ZARINPAL_MERCHANT_ID || '').trim(),
  },
  limits: {
    jsonBodyBytes: int('JSON_BODY_LIMIT_BYTES', 256 * 1024, 16 * 1024, 5 * 1024 * 1024),
    requestTimeoutMs: int('REQUEST_TIMEOUT_MS', 30_000, 5_000, 120_000),
  },
} as const;

export type AppConfig = typeof config;
