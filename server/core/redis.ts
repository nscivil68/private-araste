import { config } from './config.ts';
import { RedisKV } from './kv.ts';
import { setKV } from './kv.ts';
import { RedisRateStore, setRateStore } from './rateLimit.ts';

let client: any = null;
const subscribers = new Set<any>();

/** Connects to Redis when REDIS_URL is set and swaps the in-memory stores for shared ones. */
export async function initRedis(log: (msg: string) => void = console.log): Promise<void> {
  if (!config.redisUrl) {
    if (config.isProd) {
      log('[redis] REDIS_URL not set: sessions/rate-limits are per-process. Set REDIS_URL before running more than one instance.');
    }
    return;
  }
  const { default: IORedis } = await import('ioredis');
  const redis = new IORedis(config.redisUrl, {
    maxRetriesPerRequest: 2,
    enableOfflineQueue: false,
    connectTimeout: 5000,
    lazyConnect: false,
  });
  redis.on('error', (e: Error) => log(`[redis] ${e.message}`));
  // Commands are rejected while connecting (offline queue is off on purpose), so wait for 'ready' first.
  await new Promise<void>((resolve, reject) => {
    if (redis.status === 'ready') return resolve();
    const timer = setTimeout(() => reject(new Error('Redis connection timeout')), 8000);
    redis.once('ready', () => {
      clearTimeout(timer);
      resolve();
    });
  });
  await redis.ping();
  setKV(new RedisKV(redis as never));
  setRateStore(new RedisRateStore(redis as never));
  client = redis;
  log('[redis] connected: shared sessions + rate limiting enabled');
}

export function getRedisClient(): any {
  return client;
}

export async function publishRedis(channel: string, payload: string): Promise<void> {
  if (!client || client.status !== 'ready') return;
  await client.publish(channel, payload).catch(() => {});
}

export async function createRedisSubscriber(channel: string, onMessage: (payload: string) => void): Promise<{ close(): Promise<void> } | null> {
  if (!client) return null;
  const sub = client.duplicate();
  subscribers.add(sub);
  await new Promise<void>((resolve, reject) => {
    if (sub.status === 'ready') return resolve();
    const timer = setTimeout(() => reject(new Error('Redis subscriber connection timeout')), 8000);
    sub.once('ready', () => {
      clearTimeout(timer);
      resolve();
    });
    sub.once('error', (error: Error) => {
      clearTimeout(timer);
      reject(error);
    });
  });
  await sub.subscribe(channel);
  sub.on('message', (_name: string, payload: string) => onMessage(payload));
  return {
    async close() {
      subscribers.delete(sub);
      await sub.quit().catch(() => {});
    },
  };
}

export async function closeRedis() {
  for (const sub of subscribers) await sub.quit().catch(() => {});
  subscribers.clear();
  try {
    await client?.quit();
  } catch {
    /* ignore */
  }
}
