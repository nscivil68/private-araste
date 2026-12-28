import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { translatePlaceholders } from '../server/db/pool.ts';

const root = path.resolve(process.cwd());

// Database writes and migration replay run through manus-webdev-test in CI or locally.
// These tests stay destructive-free so a plain `npm test` never touches the shared managed DB.
test('MySQL adapter translates PostgreSQL-style placeholders in order', () => {
  const translated = translatePlaceholders(
    'UPDATE platform_documents SET data=$3, version=version+1 WHERE collection=$1 AND id=$2 AND version=$4',
    ['providers', 'p-1', '{"name":"x"}', 7],
  );
  assert.equal(translated.sql, 'UPDATE platform_documents SET data=?, version=version+1 WHERE collection=? AND id=? AND version=?');
  assert.deepEqual(translated.params, ['{\"name\":\"x\"}', 'providers', 'p-1', 7]);
});

test('committed migrations use flattened MySQL tables and avoid PostgreSQL-only DDL', () => {
  const migrationDir = path.join(root, 'db', 'migrations');
  const sql = fs.readdirSync(migrationDir).sort().map((file) => fs.readFileSync(path.join(migrationDir, file), 'utf8')).join('\n');
  const runner = fs.readFileSync(path.join(root, 'server', 'db', 'migrate.ts'), 'utf8');
  assert.match(sql, /CREATE TABLE IF NOT EXISTS identity_users/);
  assert.match(sql, /CREATE TABLE IF NOT EXISTS platform_documents/);
  assert.match(runner, /CREATE TABLE IF NOT EXISTS platform_schema_migrations/);
  assert.doesNotMatch(sql, /CREATE SCHEMA|JSONB|EXCLUDE USING gist|LISTEN|NOTIFY|RETURNING/i);
  assert.doesNotMatch(sql, /CREATE TRIGGER|DROP TRIGGER/i);
});

test('route manifest is direct JSON and lists the stable CMS entry point', () => {
  const manifest = JSON.parse(fs.readFileSync(path.join(root, 'public', 'manus-routes.json'), 'utf8')) as { routes?: Array<{ path?: string }> };
  assert.ok(Array.isArray(manifest.routes));
  assert.ok(manifest.routes.some((route) => route.path === '/'));
  assert.ok(manifest.routes.some((route) => route.path === '/map'));
  assert.ok(manifest.routes.some((route) => route.path === '/?view=map'));
  assert.ok(manifest.routes.some((route) => route.path === '/?page=:slug'));
});
