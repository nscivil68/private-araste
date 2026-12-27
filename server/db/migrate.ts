import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import type { DbPool } from './pool.ts';

const LOCK_NAME = 'arasteh:migrations';

function splitSql(sql: string): string[] {
  return sql
    .split(/;\s*(?:\r?\n|$)/)
    .map((statement) => statement.trim())
    .filter(Boolean);
}

/** Forward-only, checksummed migrations serialized with MySQL's named lock. */
export async function migrate(pool: DbPool, dir = path.resolve(process.cwd(), 'db', 'migrations')): Promise<string[]> {
  const client = await pool.connect();
  const applied: string[] = [];
  try {
    const lock = await client.query<{ locked: number }>('SELECT GET_LOCK($1, 30) AS locked', [LOCK_NAME]);
    if (Number(lock.rows[0]?.locked) !== 1) throw new Error('Could not acquire migration lock');
    try {
      await client.query(`CREATE TABLE IF NOT EXISTS platform_schema_migrations (
        version INT PRIMARY KEY,
        name VARCHAR(255) NOT NULL,
        checksum CHAR(64) NOT NULL,
        applied_at DATETIME(3) NOT NULL DEFAULT CURRENT_TIMESTAMP(3)
      )`);
      const done = new Map<number, string>();
      for (const r of (await client.query<{ version: number; checksum: string }>('SELECT version, checksum FROM platform_schema_migrations')).rows) {
        done.set(Number(r.version), String(r.checksum));
      }
      const files = fs.readdirSync(dir).filter((f) => /^\d{4}_.+\.sql$/.test(f)).sort();
      for (const file of files) {
        const version = Number(file.slice(0, 4));
        const sql = fs.readFileSync(path.join(dir, file), 'utf8');
        const checksum = crypto.createHash('sha256').update(sql).digest('hex');
        if (done.has(version)) {
          if (done.get(version) !== checksum) throw new Error(`Migration ${file} was modified after being applied`);
          continue;
        }
        await client.query('BEGIN');
        try {
          for (const statement of splitSql(sql)) await client.query(statement);
          await client.query('INSERT INTO platform_schema_migrations (version, name, checksum) VALUES ($1,$2,$3)', [version, file, checksum]);
          await client.query('COMMIT');
          applied.push(file);
        } catch (e) {
          await client.query('ROLLBACK');
          throw new Error(`Migration ${file} failed: ${(e as Error).message}`);
        }
      }
    } finally {
      await client.query('SELECT RELEASE_LOCK($1)', [LOCK_NAME]).catch(() => {});
    }
  } finally {
    client.release();
  }
  return applied;
}
