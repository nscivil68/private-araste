import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';

const root = path.resolve(process.cwd());

test('ordinary sync mutations publish all three change operations', () => {
  const source = fs.readFileSync(path.join(root, 'server', 'db', 'sync.ts'), 'utf8');
  assert.match(source, /op: 'INSERT'/);
  assert.match(source, /op: 'UPDATE'/);
  assert.match(source, /op: 'DELETE'/);
  assert.match(source, /publishRedis\(CHANNEL/);
  assert.match(source, /platform_documents/);
});

test('production persistence names are MySQL-compatible and flattened', () => {
  const source = fs.readFileSync(path.join(root, 'server', 'db', 'sync.ts'), 'utf8');
  for (const table of ['identity_users', 'booking_bookings', 'billing_payments', 'platform_documents']) {
    assert.match(source, new RegExp(table));
  }
  assert.doesNotMatch(source, /\b(?:identity|booking|billing|platform)\.(?:users|user_security|bookings|payments|documents|audit_logs|schema_migrations)\b/i);
  assert.doesNotMatch(source, /["'`]\s*(?:LISTEN|NOTIFY)\s+|pg_advisory_lock|\bRETURNING\b/i);
});
