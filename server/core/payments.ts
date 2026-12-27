import { config } from './config.ts';

export interface PaymentInit {
  authority: string;
  redirectUrl: string;
}
export interface PaymentPort {
  readonly name: string;
  /** amount in Toman */
  create(args: { amount: number; description: string; callbackUrl: string; mobile?: string }): Promise<PaymentInit>;
  verify(args: { amount: number; authority: string }): Promise<{ ok: boolean; refId?: string }>;
}

/** Zarinpal v4 REST. Requires ZARINPAL_MERCHANT_ID. Responses are strictly shape-checked (OWASP API10). */
class ZarinpalPort implements PaymentPort {
  readonly name = 'zarinpal';
  private base = 'https://payment.zarinpal.com/pg/v4/payment';
  private async post(path: string, body: Record<string, unknown>): Promise<Record<string, unknown>> {
    const r = await fetch(`${this.base}/${path}.json`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ merchant_id: config.payment.zarinpalMerchantId, currency: 'IRT', ...body }),
      signal: AbortSignal.timeout(10_000),
    });
    const j = (await r.json().catch(() => ({}))) as Record<string, unknown>;
    return (j && typeof j === 'object' ? j : {}) as Record<string, unknown>;
  }
  async create(a: { amount: number; description: string; callbackUrl: string; mobile?: string }) {
    const j = await this.post('request', {
      amount: a.amount,
      description: a.description.slice(0, 200),
      callback_url: a.callbackUrl,
      metadata: a.mobile ? { mobile: a.mobile } : undefined,
    });
    const d = j.data as { code?: number; authority?: string } | undefined;
    if (!d || d.code !== 100 || typeof d.authority !== 'string' || !/^[A-Za-z0-9]{20,64}$/.test(d.authority)) {
      throw new Error('gateway_request_failed');
    }
    return { authority: d.authority, redirectUrl: `https://payment.zarinpal.com/pg/StartPay/${d.authority}` };
  }
  async verify(a: { amount: number; authority: string }) {
    const j = await this.post('verify', { amount: a.amount, authority: a.authority });
    const d = j.data as { code?: number; ref_id?: number } | undefined;
    const ok = Boolean(d && (d.code === 100 || d.code === 101));
    return { ok, refId: ok && d?.ref_id !== undefined ? String(d.ref_id) : undefined };
  }
}

/** Dev-only: pays instantly. Refused in production by config validation. */
class SandboxPort implements PaymentPort {
  readonly name = 'sandbox';
  async create(a: { callbackUrl: string }) {
    const authority = `SBX${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`.padEnd(24, '0');
    return { authority, redirectUrl: `${a.callbackUrl}&Authority=${authority}&Status=OK` };
  }
  async verify() {
    return { ok: true, refId: 'sandbox' };
  }
}

export function getPaymentPort(): PaymentPort | null {
  if (config.payment.provider === 'zarinpal' && config.payment.zarinpalMerchantId) return new ZarinpalPort();
  if (config.payment.provider === 'sandbox') return new SandboxPort();
  return null;
}
export const paymentsAreReal = () => config.payment.provider === 'zarinpal';
