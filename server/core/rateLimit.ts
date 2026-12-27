/**
 * Fixed-window rate limiter with a pluggable backing store.
 *  - MemoryStore: bounded (hard cap + periodic sweep) so an attacker cannot exhaust RAM with unique keys.
 *  - RedisStore: used automatically when REDIS_URL is set (shared by every API instance / pod).
 * Limiter failures never take the API down: store errors FAIL OPEN for general traffic and
 * FAIL CLOSED for security-sensitive buckets (OTP/login) via the `failClosed` option.
 */
import type { NextFunction, Request, Response } from 'express';

export interface RateStore {
  /** Atomically increments the counter for key and returns {count, resetAtMs}. */
  hit(key: string, windowMs: number): Promise<{ count: number; resetAt: number }>;
}

export class MemoryRateStore implements RateStore {
  private buckets = new Map<string, { count: number; resetAt: number }>();
  private readonly maxKeys: number;
  private sweeper: NodeJS.Timeout;

  constructor(maxKeys = 200_000) {
    this.maxKeys = maxKeys;
    this.sweeper = setInterval(() => this.sweep(), 30_000);
    this.sweeper.unref?.();
  }

  private sweep() {
    const now = Date.now();
    for (const [k, v] of this.buckets) if (v.resetAt <= now) this.buckets.delete(k);
    // Hard cap: drop the oldest entries first (Map keeps insertion order).
    while (this.buckets.size > this.maxKeys) {
      const first = this.buckets.keys().next().value;
      if (first === undefined) break;
      this.buckets.delete(first);
    }
  }

  async hit(key: string, windowMs: number) {
    const now = Date.now();
    const cur = this.buckets.get(key);
    if (!cur || cur.resetAt <= now) {
      if (this.buckets.size >= this.maxKeys) this.sweep();
      const fresh = { count: 1, resetAt: now + windowMs };
      this.buckets.set(key, fresh);
      return fresh;
    }
    cur.count += 1;
    return cur;
  }
}

export interface RedisLike {
  multi(): {
    incr(key: string): unknown;
    pttl(key: string): unknown;
    exec(): Promise<Array<[Error | null, unknown]> | null>;
  };
  pexpire(key: string, ms: number): Promise<unknown>;
}

export class RedisRateStore implements RateStore {
  constructor(private readonly redis: RedisLike, private readonly prefix = 'rl:') {}

  async hit(key: string, windowMs: number) {
    const k = this.prefix + key;
    const pipe = this.redis.multi();
    pipe.incr(k);
    pipe.pttl(k);
    const out = await pipe.exec();
    if (!out) throw new Error('redis pipeline failed');
    const count = Number(out[0]?.[1] ?? 1);
    let ttl = Number(out[1]?.[1] ?? -1);
    if (count === 1 || ttl < 0) {
      await this.redis.pexpire(k, windowMs);
      ttl = windowMs;
    }
    return { count, resetAt: Date.now() + ttl };
  }
}

let activeStore: RateStore = new MemoryRateStore();
export function setRateStore(store: RateStore) {
  activeStore = store;
}
export function getRateStore(): RateStore {
  return activeStore;
}

export interface LimitOptions {
  name: string;
  windowMs: number;
  max: number;
  /** Derives the bucket key. Defaults to the client IP. */
  key?: (req: Request) => string | undefined;
  failClosed?: boolean;
  message?: string;
}

export async function consume(name: string, key: string, windowMs: number, max: number, failClosed = false) {
  try {
    const { count, resetAt } = await activeStore.hit(`${name}:${key}`, windowMs);
    return { allowed: count <= max, remaining: Math.max(0, max - count), retryAfterSec: Math.max(1, Math.ceil((resetAt - Date.now()) / 1000)) };
  } catch {
    return { allowed: !failClosed, remaining: 0, retryAfterSec: 30 };
  }
}

export function clientIp(req: Request): string {
  return (req.ip || req.socket.remoteAddress || 'unknown').replace(/^::ffff:/, '');
}

export function rateLimit(opts: LimitOptions) {
  return async (req: Request, res: Response, next: NextFunction) => {
    const key = opts.key?.(req) ?? clientIp(req);
    if (!key) return next();
    const r = await consume(opts.name, key, opts.windowMs, opts.max, opts.failClosed);
    res.setHeader('X-RateLimit-Limit', String(opts.max));
    res.setHeader('X-RateLimit-Remaining', String(r.remaining));
    if (!r.allowed) {
      res.setHeader('Retry-After', String(r.retryAfterSec));
      return res.status(429).json({
        code: 'RATE_LIMITED',
        message: opts.message || 'تعداد درخواست‌های شما بیش از حد مجاز است. کمی بعد دوباره تلاش کنید.',
        requestId: (req as unknown as { requestId?: string }).requestId,
      });
    }
    next();
  };
}
