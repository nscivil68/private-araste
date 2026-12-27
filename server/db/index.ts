import { config } from '../core/config.ts';
import type { DatabaseState } from '../store.ts';
import { store } from '../store.ts';
import { migrate } from './migrate.ts';
import { closePool, dbEnabled, getPool } from './pool.ts';
import { attachDatabase, type DbSync } from './sync.ts';

let activeSync: DbSync | null = null;
export const getDbSync = () => activeSync;

export async function initDatabase(log: (m: string) => void = console.log): Promise<void> {
  if (!dbEnabled()) {
    if (config.isProd) log('[db] DATABASE_URL not set: using single-node file storage');
    return;
  }
  const pool = getPool();
  await pool.query('SELECT 1');
  const applied = await migrate(pool);
  if (applied.length) log(`[db] applied migrations: ${applied.join(', ')}`);
  const { sync, result } = await attachDatabase(store.data as DatabaseState, pool);
  if (config.isProd && !config.redisUrl) log('[db] WARNING: running without REDIS_URL — sessions/rate-limits are per-instance; required before running more than one API instance');
  activeSync = sync;
  store.attachExternal(sync);
  log(`[db] MySQL ${result.mode}: ${JSON.stringify(result.counts)}`);
}

export async function shutdownDatabase(): Promise<void> {
  await activeSync?.close();
  await closePool();
}
