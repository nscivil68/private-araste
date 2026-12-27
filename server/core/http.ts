import type { Request, Response } from 'express';
import { config } from './config.ts';

export const REFRESH_COOKIE = 'arasteh_rt';
const COOKIE_PATH = '/api/v1/auth';

export function parseCookies(header: string | undefined): Record<string, string> {
  const out: Record<string, string> = {};
  if (!header || header.length > 4096) return out;
  for (const part of header.split(';')) {
    const i = part.indexOf('=');
    if (i < 1) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    try {
      out[k] = decodeURIComponent(v);
    } catch {
      /* ignore malformed cookie */
    }
  }
  return out;
}

export function setRefreshCookie(res: Response, token: string, maxAgeSec: number) {
  const attrs = [`${REFRESH_COOKIE}=${encodeURIComponent(token)}`, `Path=${COOKIE_PATH}`, `Max-Age=${maxAgeSec}`, 'HttpOnly'];
  appendCookieTransportAttrs(res, attrs);
  res.append('Set-Cookie', attrs.join('; '));
}

export function clearRefreshCookie(res: Response) {
  const attrs = [`${REFRESH_COOKIE}=`, `Path=${COOKIE_PATH}`, 'Max-Age=0', 'HttpOnly'];
  appendCookieTransportAttrs(res, attrs);
  res.append('Set-Cookie', attrs.join('; '));
}

/** The public WebDev Preview is HTTPS even when the app process receives HTTP internally. */
function appendCookieTransportAttrs(res: Response, attrs: string[]) {
  const forwardedProto = res.req.header('x-forwarded-proto')?.split(',')[0]?.trim().toLowerCase();
  if (config.isProd || forwardedProto === 'https') attrs.push('SameSite=None', 'Secure');
  else attrs.push('SameSite=Lax');
}

/**
 * CSRF defence for cookie-authenticated endpoints (refresh/logout):
 *  1. custom header (cannot be set cross-site without a CORS preflight, which we never allow), and
 *  2. Origin must match an allowed origin or the request host.
 */
export function isTrustedBrowserRequest(req: Request): boolean {
  if (req.header('x-arasteh-client') !== 'web') return false;
  const origin = req.header('origin');
  if (!origin) return true; // same-origin navigations/fetches from older browsers omit Origin on GET only
  try {
    const o = new URL(origin);
    if (config.allowedOrigins.includes(o.origin)) return true;
    const host = req.header('host');
    return Boolean(host) && o.host === host;
  } catch {
    return false;
  }
}
