/**
 * Tiny key/value abstraction with TTL for ephemeral security state (sessions, OTP hashes, revocations).
 * Memory implementation for single node / dev; Redis implementation when REDIS_URL is configured,
 * so every API instance shares the same sessions and OTP state.
 */
export interface KV {
  get(key: string): Promise<string | null>;
  set(key: string, value: string, ttlSec: number): Promise<void>;
  del(key: string): Promise<void>;
  incr(key: string): Promise<number>;
}

export class MemoryKV implements KV {
  private map = new Map<string, { v: string; exp: number }>();
  private sweeper: NodeJS.Timeout;
  constructor(private readonly maxKeys = 500_000) {
    this.sweeper = setInterval(() => this.sweep(), 60_000);
    this.sweeper.unref?.();
  }
  private sweep() {
    const now = Date.now();
    for (const [k, e] of this.map) if (e.exp <= now) this.map.delete(k);
    while (this.map.size > this.maxKeys) {
      const first = this.map.keys().next().value;
      if (first === undefined) break;
      this.map.delete(first);
    }
  }
  async get(key: string) {
    const e = this.map.get(key);
    if (!e) return null;
    if (e.exp <= Date.now()) {
      this.map.delete(key);
      return null;
    }
    return e.v;
  }
  async set(key: string, value: string, ttlSec: number) {
    this.map.set(key, { v: value, exp: Date.now() + ttlSec * 1000 });
    if (this.map.size > this.maxKeys) this.sweep();
  }
  async del(key: string) {
    this.map.delete(key);
  }
  async incr(key: string) {
    const cur = Number((await this.get(key)) ?? 0) + 1;
    const e = this.map.get(key);
    this.map.set(key, { v: String(cur), exp: e?.exp ?? Date.now() + 365 * 86400_000 });
    return cur;
  }
}

export interface RedisCmd {
  get(k: string): Promise<string | null>;
  set(k: string, v: string, mode: 'EX', ttl: number): Promise<unknown>;
  del(k: string): Promise<unknown>;
  incr(k: string): Promise<number>;
}

export class RedisKV implements KV {
  constructor(private readonly r: RedisCmd, private readonly prefix = 'kv:') {}
  get(key: string) {
    return this.r.get(this.prefix + key);
  }
  async set(key: string, value: string, ttlSec: number) {
    await this.r.set(this.prefix + key, value, 'EX', Math.max(1, Math.round(ttlSec)));
  }
  async del(key: string) {
    await this.r.del(this.prefix + key);
  }
  incr(key: string) {
    return this.r.incr(this.prefix + key);
  }
}

let kv: KV = new MemoryKV();
export function setKV(next: KV) {
  kv = next;
}
export function getKV(): KV {
  return kv;
}
