import { migrate } from '../server/db/migrate.ts';
import { closePool, getPool } from '../server/db/pool.ts';

const applied = await migrate(getPool());
console.log(applied.length ? `applied: ${applied.join(', ')}` : 'database is up to date');
await closePool();
