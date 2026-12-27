import mysql, { type Pool as MysqlPoolType, type PoolConnection, type ResultSetHeader } from 'mysql2/promise';
import { config } from '../core/config.ts';

export type DbRow = Record<string, any>;
export type DbResult<T extends DbRow = DbRow> = {
  rows: T[];
  rowCount: number;
  affectedRows?: number;
  insertId?: number;
};

export type DbClient = {
  query<T extends DbRow = DbRow>(sql: string, params?: unknown[]): Promise<DbResult<T>>;
  release(): void;
};

export type DbPool = {
  query<T extends DbRow = DbRow>(sql: string, params?: unknown[]): Promise<DbResult<T>>;
  connect(): Promise<DbClient>;
  end(): Promise<void>;
};

export function translatePlaceholders(sql: string, params: unknown[] = []): { sql: string; params: unknown[] } {
  const values: unknown[] = [];
  const translated = sql.replace(/\$(\d+)/g, (_match, n: string) => {
    values.push(params[Number(n) - 1]);
    return '?';
  });
  return { sql: translated, params: values.length ? values : params };
}

function controlStatement(sql: string): 'begin' | 'commit' | 'rollback' | 'savepoint' | 'release' | 'rollback-to' | 'noop' | null {
  const normalized = sql.trim().toUpperCase();
  if (normalized === 'BEGIN' || normalized === 'START TRANSACTION') return 'begin';
  if (normalized === 'COMMIT') return 'commit';
  if (normalized === 'ROLLBACK') return 'rollback';
  if (/^SAVEPOINT\s+/.test(normalized)) return 'savepoint';
  if (/^RELEASE SAVEPOINT\s+/.test(normalized)) return 'release';
  if (/^ROLLBACK TO SAVEPOINT\s+/.test(normalized)) return 'rollback-to';
  return null;
}

class MysqlClient implements DbClient {
  constructor(private readonly connection: PoolConnection) {}

  async query<T extends DbRow = DbRow>(sql: string, params: unknown[] = []): Promise<DbResult<T>> {
    const translated = translatePlaceholders(sql, params);
    const control = controlStatement(sql);
    if (control === 'begin') await this.connection.beginTransaction();
    else if (control === 'commit') await this.connection.commit();
    else if (control === 'rollback') await this.connection.rollback();
    else if (control === 'savepoint' || control === 'release' || control === 'rollback-to') await this.connection.query(translated.sql);
    else if (control === 'noop') return { rows: [], rowCount: 0 };
    else {
      const [raw] = await this.connection.query(translated.sql, translated.params as any[]);
      if (Array.isArray(raw)) return { rows: raw as T[], rowCount: raw.length };
      const result = raw as ResultSetHeader;
      return { rows: [], rowCount: result.affectedRows ?? 0, affectedRows: result.affectedRows ?? 0, insertId: result.insertId };
    }
    return { rows: [], rowCount: 0 };
  }

  release(): void {
    this.connection.release();
  }
}

class CompatPool implements DbPool {
  constructor(private readonly pool: MysqlPoolType) {}

  async query<T extends DbRow = DbRow>(sql: string, params: unknown[] = []): Promise<DbResult<T>> {
    const connection = await this.pool.getConnection();
    try {
      return await new MysqlClient(connection).query<T>(sql, params);
    } finally {
      connection.release();
    }
  }

  async connect(): Promise<DbClient> {
    return new MysqlClient(await this.pool.getConnection());
  }

  async end(): Promise<void> {
    await this.pool.end();
  }
}

let pool: DbPool | null = null;

export function dbEnabled(): boolean {
  return Boolean(config.databaseUrl);
}

export function getPool(): DbPool {
  if (!pool) {
    if (!config.databaseUrl) throw new Error('DATABASE_URL is not configured');
    const url = new URL(config.databaseUrl);
    const raw = mysql.createPool({
      host: url.hostname,
      port: Number(url.port || 3306),
      user: decodeURIComponent(url.username),
      password: decodeURIComponent(url.password),
      database: decodeURIComponent(url.pathname.replace(/^\//, '')),
      waitForConnections: true,
      connectionLimit: config.databasePoolMax,
      maxIdle: Math.max(1, Math.min(config.databasePoolMax - 1, 10)),
      idleTimeout: 240_000,
      queueLimit: 0,
      enableKeepAlive: true,
      timezone: 'Z',
      ssl: config.databaseSsl ? { rejectUnauthorized: true } : undefined,
    });
    pool = new CompatPool(raw);
  }
  return pool;
}

export async function closePool(): Promise<void> {
  const p = pool;
  pool = null;
  await p?.end().catch(() => {});
}
