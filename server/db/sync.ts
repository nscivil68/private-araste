/**
 * MySQL persistence + multi-instance coherence (phase 2).
 *
 *  - EVERY collection of the application state lives in managed MySQL: hot aggregates (users, bookings, payments,
 *    audit, security) in typed tables, everything else in `platform_documents` (collection,id,data,version).
 *  - Handlers keep using the in-memory read model. Local changes are written incrementally (changed rows only,
 *    batched) with OPTIMISTIC VERSIONS: a stale writer never silently overwrites a newer row — the remote row wins
 *    and is reloaded into memory.
 *  - Every committed change is published through the shared Redis change channel; each instance subscribes and applies other instances'
 *    changes IN PLACE (object identity is preserved so cached references stay valid).
 *  - Booking creation / payment settlement stay write-through and DB-authoritative (resource lock, atomic claim).
 */
import crypto from 'node:crypto';
import type { AuditLogEntry, Booking, User } from '../../src/shared/types.ts';
import type { DatabaseState, PaymentRecord, UserSecurity } from '../store.ts';
import { createRedisSubscriber, publishRedis } from '../core/redis.ts';
import { getPool, type DbClient, type DbPool, type DbResult } from './pool.ts';

const CHANNEL = 'arasteh_changes';
const SINGLES = new Set(['settings', 'cmsHome', 'studio', 'systemClock']);
const KEY_FN: Record<string, (x: any) => string> = {
  favorites: (x) => `${x.userId}|${x.targetType}|${x.targetId}`,
  adDailyStats: (x) => `${x.campaignId}|${x.day}`,
};

type Row = { id: string; version: number; data: any };
const ts = (v: unknown): string | null => {
  const d = new Date(String(v ?? ''));
  return Number.isNaN(d.getTime()) ? null : d.toISOString();
};
const j = (v: unknown) => JSON.stringify(v);
const parsed = <T = any>(v: T | string): T => {
  if (typeof v !== 'string') return v;
  try { return JSON.parse(v) as T; } catch { return v as T; }
};

// ------------------------------------------------------------------ typed tables
interface Typed {
  table: string;
  key: string;
  cols: string[]; // all writable columns (incl. key)
  keep?: string[]; // never overwritten by incremental updates
  touch?: boolean;
  immutable?: boolean;
  row(item: any, extra?: { legacy?: string; idem?: string | null }): unknown[];
  fromRow(r: any): any;
  loadOrder: string;
  limit?: number;
}

export const bookingValues = (b: Booking, legacy = '', idem: string | null = null): unknown[] => [
  b.id, b.customerId, b.providerId, b.staffId ?? null, `${b.staffId || b.providerId}${legacy}`, b.serviceId,
  ts(b.startsAt), ts(b.endsAt), b.status, idem, ts(b.createdAt) ?? new Date().toISOString(), j(b),
];

const TYPED: Record<string, Typed> = {
  users: {
    table: 'identity_users', key: 'id', touch: true, loadOrder: 'created_at',
    cols: ['id', 'mobile', 'first_name', 'last_name', 'gender', 'city_id', 'roles', 'profile_verified', 'status', 'points_balance', 'created_at', 'data'],
    row: (u: User) => [u.id, u.mobile, u.firstName ?? '', u.lastName ?? '', u.gender ?? null, u.cityId ?? null, j(u.roles ?? ['customer']), Boolean(u.profileVerified), u.status ?? 'active', Math.max(0, Math.round(Number(u.pointsBalance) || 0)), ts(u.createdAt) ?? new Date().toISOString(), j(u)],
    fromRow: (r) => parsed(r.data),
  },
  security: {
    table: 'identity_user_security', key: 'user_id', touch: true, loadOrder: 'user_id',
    cols: ['user_id', 'totp_secret_enc', 'totp_enabled_at', 'totp_last_step'],
    row: (x: { userId: string } & UserSecurity) => [x.userId, x.totpSecretEnc ?? null, ts(x.totpEnabledAt), x.totpLastStep ?? null],
    fromRow: (r) => ({ totpSecretEnc: r.totp_secret_enc ?? undefined, totpEnabledAt: r.totp_enabled_at ? new Date(r.totp_enabled_at).toISOString() : undefined, totpLastStep: r.totp_last_step === null ? undefined : Number(r.totp_last_step) }),
  },
  bookings: {
    table: 'booking_bookings', key: 'id', touch: true, keep: ['idempotency_key'], loadOrder: 'created_at DESC',
    cols: ['id', 'customer_id', 'provider_id', 'staff_id', 'resource_id', 'service_id', 'starts_at', 'ends_at', 'status', 'idempotency_key', 'created_at', 'data'],
    row: (b: Booking, x) => bookingValues(b, x?.legacy ?? '', x?.idem ?? null),
    fromRow: (r) => parsed(r.data),
  },
  payments: {
    table: 'billing_payments', key: 'id', touch: true, loadOrder: 'created_at',
    cols: ['id', 'purpose', 'user_id', 'amount', 'gateway', 'authority', 'gateway_ref', 'status', 'payload', 'created_at', 'paid_at', 'data'],
    row: (p: PaymentRecord) => [p.id, p.purpose, p.userId, Math.round(p.amount), p.gateway, p.authority ?? null, p.gatewayRef ?? null, p.status, j(p.payload ?? {}), ts(p.createdAt) ?? new Date().toISOString(), ts(p.paidAt), j(p)],
    fromRow: (r) => ({ ...parsed(r.data), status: r.status, gatewayRef: r.gateway_ref ?? undefined, paidAt: r.paid_at ? new Date(r.paid_at).toISOString() : undefined }),
  },
  audit: {
    table: 'platform_audit_logs', key: 'id', immutable: true, loadOrder: 'seq DESC', limit: 5000,
    cols: ['id', 'actor_id', 'actor_role', 'action', 'target_type', 'target_id', 'meta', 'request_id', 'created_at'],
    row: (a: AuditLogEntry) => [a.id, a.actorId ?? null, a.actorRole ?? null, a.action, a.targetType ?? null, a.targetId ?? null, j(a.meta ?? {}), a.requestId ?? null, ts(a.createdAt) ?? new Date().toISOString()],
    fromRow: (r) => ({ id: r.id, actorId: r.actor_id, actorRole: r.actor_role, action: r.action, targetType: r.target_type, targetId: r.target_id, meta: parsed(r.meta), requestId: r.request_id, createdAt: new Date(r.created_at).toISOString() }),
  },
};
const TABLE_TO_COLL: Record<string, string> = Object.fromEntries(Object.entries(TYPED).map(([n, t]) => [t.table, n]));

interface Coll {
  name: string;
  /** property name on DatabaseState */
  key: string;
  kind: 'array' | 'map' | 'single';
  typed?: Typed;
  hashes: Map<string, string>;
  versions: Map<string, number>;
  index: Map<string, any>;
  order: 'asc' | 'desc' | 'none';
}

let activeSync: DbSync | null = null;

async function inTx<T>(pool: DbPool, _instance: string, fn: (c: DbClient) => Promise<T>): Promise<T> {
  const c = await pool.connect();
  try {
    await c.query('BEGIN');
    const out = await fn(c);
    await c.query('COMMIT');
    return out;
  } catch (e) {
    await c.query('ROLLBACK').catch(() => {});
    throw e;
  } finally {
    c.release();
  }
}

function replaceInPlace(target: any, src: any) {
  if (Array.isArray(target) && Array.isArray(src)) {
    target.length = 0;
    target.push(...src);
    return;
  }
  for (const k of Object.keys(target)) if (!(k in src)) delete target[k];
  Object.assign(target, src);
}

export class DbSync {
  readonly instanceId = crypto.randomUUID().slice(0, 12);
  private colls = new Map<string, Coll>();
  private running = false;
  private again = false;
  private importing = false;
  private timer: NodeJS.Timeout | null = null;
  private failures = new Map<string, number>();
  private listener: any = null;
  private applyChain: Promise<void> = Promise.resolve();
  private closed = false;
  conflicts = 0;

  constructor(private readonly getState: () => DatabaseState, private readonly pool: DbPool = getPool(), private readonly log: (m: string) => void = console.error) {
    activeSync = this;
    const s = getState() as unknown as Record<string, unknown>;
    for (const name of Object.keys(TYPED)) this.addColl(name, name === 'security' ? 'map' : 'array', TYPED[name]);
    for (const [k, v] of Object.entries(s)) {
      if (this.colls.has(k) || k === 'userSecurity' || k === 'auditLogs') continue;
      if (Array.isArray(v)) this.addColl(k, 'array');
      else if (v && typeof v === 'object') this.addColl(k, SINGLES.has(k) ? 'single' : 'map');
    }
  }

  private addColl(name: string, kind: Coll['kind'], typed?: Typed) {
    const key = name === 'security' ? 'userSecurity' : name === 'audit' ? 'auditLogs' : name;
    this.colls.set(name, { name, key, kind, typed, hashes: new Map(), versions: new Map(), index: new Map(), order: 'none' });
  }

  private idOf(c: Coll, item: any): string {
    const fn = KEY_FN[c.name];
    if (fn) return fn(item);
    return String(item.id);
  }

  // ---- reading the in-memory model
  private entries(c: Coll): [string, any][] {
    const st = this.getState() as any;
    const v = st[c.key];
    if (c.kind === 'array') return (v as any[]).filter((x) => x && (x.id !== undefined || KEY_FN[c.name])).map((x) => [this.idOf(c, x), x]);
    if (c.kind === 'single') return [[c.name, v]];
    if (c.name === 'security') return Object.entries(v as Record<string, UserSecurity>).map(([k, x]) => [k, { userId: k, ...x }]);
    return Object.entries(v as Record<string, unknown>);
  }

  // ---- scheduling
  schedule(): void {
    if (this.timer || this.closed) return;
    this.timer = setTimeout(() => {
      this.timer = null;
      void this.syncNow();
    }, 600);
    this.timer.unref?.();
  }

  async importAll(): Promise<void> {
    this.importing = true;
    try {
      await this.syncNow();
    } finally {
      this.importing = false;
    }
  }

  async syncNow(): Promise<void> {
    if (this.running) {
      this.again = true;
      return;
    }
    this.running = true;
    try {
      do {
        this.again = false;
        for (const c of this.colls.values()) await this.syncColl(c);
      } while (this.again);
    } catch (e) {
      this.log(`[db-sync] ${(e as Error).message}`);
    } finally {
      this.running = false;
    }
  }

  async flush(): Promise<void> {
    if (this.timer) {
      clearTimeout(this.timer);
      this.timer = null;
    }
    while (this.running) await new Promise((r) => setTimeout(r, 20));
    await this.syncNow();
  }

  async close(): Promise<void> {
    this.closed = true;
    await this.flush();
    const l = this.listener;
    this.listener = null;
    if (l) {
      await l.close().catch(() => {});
    }
    if (activeSync === this) activeSync = null;
  }

  // ---- local -> database
  private async syncColl(c: Coll): Promise<void> {
    const current = this.entries(c);
    const toInsert: [string, any, string][] = [];
    const toUpdate: [string, any, string][] = [];
    const seen = new Set<string>();
    for (const [id, item] of current) {
      seen.add(id);
      if (c.typed?.immutable) {
        if (!c.versions.has(id)) toInsert.push([id, item, '1']);
        continue;
      }
      const hash = j(item);
      if (!c.versions.has(id)) {
        if ((this.failures.get(`${c.name}:${id}`) || 0) < 5) toInsert.push([id, item, hash]);
      } else if (c.hashes.get(id) !== hash) toUpdate.push([id, item, hash]);
    }
    const toDelete = c.typed?.immutable ? [] : [...c.versions.keys()].filter((id) => !seen.has(id));
    if (!toInsert.length && !toUpdate.length && !toDelete.length) return;

    const conflicted = new Set<string>();
    const events: string[] = [];
    await inTx(this.pool, this.instanceId, async (client) => {
      for (let i = 0; i < toInsert.length; i += 200) await this.insertBatch(client, c, toInsert.slice(i, i + 200), conflicted, events);
      for (const [id, item, hash] of toUpdate) {
        const v = await this.updateOne(client, c, id, item, c.versions.get(id)!);
        if (v === null) conflicted.add(id);
        else {
          c.versions.set(id, v);
          c.hashes.set(id, hash);
          events.push(JSON.stringify({ t: c.typed?.table ?? 'platform_documents', c: c.typed ? null : c.name, id, op: 'UPDATE', v, i: this.instanceId }));
        }
      }
      for (const id of toDelete) {
        const ok = await this.deleteOne(client, c, id, c.versions.get(id)!);
        if (ok) {
          c.versions.delete(id);
          c.hashes.delete(id);
          c.index.delete(id);
          events.push(JSON.stringify({ t: c.typed?.table ?? 'platform_documents', c: c.typed ? null : c.name, id, op: 'DELETE', v: null, i: this.instanceId }));
        } else conflicted.add(id);
      }
    });
    await Promise.all(events.map((event) => publishRedis(CHANNEL, event)));
    // Lost an optimistic race (or id already exists remotely): the database row wins.
    for (const id of conflicted) {
      this.conflicts += 1;
      await this.reloadRemote(c, id);
    }
  }

  private cols(c: Coll) {
    return c.typed ?? { table: 'platform_documents', key: 'id', cols: [], row: () => [], fromRow: () => null, loadOrder: 'seq' };
  }

  private async insertBatch(client: DbClient, c: Coll, batch: [string, any, string][], conflicted: Set<string>, events: string[]) {
    const table = c.typed ? c.typed.table : 'platform_documents';
    const cols = c.typed ? c.typed.cols : ['collection', 'id', 'data'];
    for (const [id, item, hash] of batch) {
      const vals = c.typed ? c.typed.row(item) : [c.name, id, j(item)];
      try {
        const placeholders = vals.map(() => '?').join(',');
        const res = await client.query(`INSERT IGNORE INTO ${table} (${cols.join(',')}) VALUES (${placeholders})`, vals);
        if ((res.affectedRows ?? res.rowCount) === 1) {
          c.versions.set(id, c.typed?.immutable ? 1 : 1);
          c.hashes.set(id, hash);
          events.push(JSON.stringify({ t: table, c: c.typed ? null : c.name, id, op: 'INSERT', v: 1, i: this.instanceId }));
        } else conflicted.add(id);
      } catch (e) {
        const err = e as { code?: string; message: string };
        const fk = `${c.name}:${id}`;
        this.failures.set(fk, (this.failures.get(fk) || 0) + 1);
        this.log(`[db-sync] ${c.name} ${id}: ${err.code || ''} ${err.message}`);
      }
    }
  }

  private async updateOne(client: DbClient, c: Coll, id: string, item: any, base: number): Promise<number | null> {
    try {
      await client.query('SAVEPOINT upd');
      let res: DbResult;
      if (c.typed) {
        const t = c.typed;
        const vals = t.row(item);
        const sets: string[] = [];
        const params: unknown[] = [];
        t.cols.forEach((col, i) => {
          if (col === t.key || (t.keep || []).includes(col)) return;
          params.push(vals[i]);
          sets.push(`${col}=$${params.length}`);
        });
        if (t.touch) sets.push('updated_at=now()');
        params.push(id, base);
        res = await client.query(`UPDATE ${t.table} SET ${sets.join(',')}, version=version+1 WHERE ${t.key}=$${params.length - 1} AND version=$${params.length}`, params);
      } else {
        res = await client.query('UPDATE platform_documents SET data=$3, version=version+1, updated_at=CURRENT_TIMESTAMP(3) WHERE collection=$1 AND id=$2 AND version=$4', [c.name, id, j(item), base]);
      }
      await client.query('RELEASE SAVEPOINT upd');
      return (res.affectedRows ?? res.rowCount) === 1 ? base + 1 : null;
    } catch (e) {
      await client.query('ROLLBACK TO SAVEPOINT upd');
      await client.query('RELEASE SAVEPOINT upd');
      this.log(`[db-sync] update ${c.name} ${id}: ${(e as Error).message}`);
      return null;
    }
  }

  private async deleteOne(client: DbClient, c: Coll, id: string, base: number): Promise<boolean> {
    const res = c.typed
      ? await client.query(`DELETE FROM ${c.typed.table} WHERE ${c.typed.key}=$1 AND version=$2`, [id, base])
      : await client.query('DELETE FROM platform_documents WHERE collection=$1 AND id=$2 AND version=$3', [c.name, id, base]);
    return (res.rowCount ?? 0) === 1;
  }

  // ---- database -> memory
  private async loadAll(c: Coll): Promise<Row[]> {
    if (c.typed) {
      const t = c.typed;
      const r = await this.pool.query(`SELECT * FROM ${t.table} ORDER BY ${t.loadOrder}${t.limit ? ` LIMIT ${t.limit}` : ''}`);
      return r.rows.map((x) => ({ id: String(x[t.key]), version: Number(x.version ?? 1), data: t.fromRow(x) }));
    }
    const r = await this.pool.query('SELECT id, version, data FROM platform_documents WHERE collection=$1 ORDER BY seq', [c.name]);
    return r.rows.map((x) => ({ id: String(x.id), version: Number(x.version), data: parsed(x.data) }));
  }

  private async loadOne(c: Coll, id: string): Promise<Row | null> {
    if (c.typed) {
      const t = c.typed;
      const r = await this.pool.query(`SELECT * FROM ${t.table} WHERE ${t.key}=$1`, [id]);
      return r.rows[0] ? { id, version: Number(r.rows[0].version ?? 1), data: t.fromRow(r.rows[0]) } : null;
    }
    const r = await this.pool.query('SELECT version, data FROM platform_documents WHERE collection=$1 AND id=$2', [c.name, id]);
    return r.rows[0] ? { id, version: Number(r.rows[0].version), data: parsed(r.rows[0].data) } : null;
  }

  private putLocal(c: Coll, row: Row): void {
    const st = this.getState() as any;
    c.versions.set(row.id, row.version);
    if (c.kind === 'single') {
      replaceInPlace(st[c.key], row.data);
      c.hashes.set(row.id, j(st[c.key]));
      return;
    }
    if (c.kind === 'map') {
      const target = st[c.key];
      const cur = target[row.id];
      if (cur && typeof cur === 'object' && typeof row.data === 'object') replaceInPlace(cur, row.data);
      else target[row.id] = row.data;
      c.hashes.set(row.id, j(c.name === 'security' ? { userId: row.id, ...target[row.id] } : target[row.id]));
      return;
    }
    const arr: any[] = st[c.key];
    const existing = c.index.get(row.id);
    if (existing) {
      replaceInPlace(existing, row.data);
      c.hashes.set(row.id, j(existing));
      return;
    }
    const first = arr[0]?.createdAt;
    const mine = row.data?.createdAt;
    if (c.order === 'desc' || (c.order === 'none' && first && mine && String(mine) >= String(first))) arr.unshift(row.data);
    else arr.push(row.data);
    c.index.set(row.id, row.data);
    c.hashes.set(row.id, j(row.data));
  }

  private removeLocal(c: Coll, id: string): void {
    const st = this.getState() as any;
    c.versions.delete(id);
    c.hashes.delete(id);
    if (c.kind === 'map') {
      delete st[c.key][id];
    } else if (c.kind === 'array') {
      const obj = c.index.get(id);
      c.index.delete(id);
      if (obj) {
        const i = (st[c.key] as any[]).indexOf(obj);
        if (i >= 0) st[c.key].splice(i, 1);
      }
    }
  }

  private async reloadRemote(c: Coll, id: string): Promise<void> {
    const row = await this.loadOne(c, id);
    if (row) this.putLocal(c, row);
    else this.removeLocal(c, id);
  }

  /** Full reconcile of memory with the database after boot or a lost Redis subscription. */
  async hydrate(): Promise<Record<string, number>> {
    const st = this.getState() as any;
    const counts: Record<string, number> = {};
    for (const c of this.colls.values()) {
      const rows = await this.loadAll(c);
      counts[c.name] = rows.length;
      const ids = new Set(rows.map((r) => r.id));
      if (c.kind === 'array') {
        // identity-preserving: reuse existing objects when ids match, otherwise adopt DB objects
        const arr: any[] = st[c.key];
        const byId = new Map<string, any>();
        for (const x of arr) if (x && (x.id !== undefined || KEY_FN[c.name])) byId.set(this.idOf(c, x), x);
        const next: any[] = [];
        c.index = new Map();
        c.versions = new Map();
        c.hashes = new Map();
        let ordered = rows;
        const order = await this.readOrder(c.name);
        c.order = order;
        if (order !== 'none' && rows.every((r) => r.data?.createdAt)) {
          ordered = [...rows].sort((a, b) => (order === 'desc' ? String(b.data.createdAt).localeCompare(String(a.data.createdAt)) : String(a.data.createdAt).localeCompare(String(b.data.createdAt))));
        }
        for (const r of ordered) {
          let obj = byId.get(r.id);
          if (obj) replaceInPlace(obj, r.data);
          else obj = r.data;
          next.push(obj);
          c.index.set(r.id, obj);
          c.versions.set(r.id, r.version);
          c.hashes.set(r.id, j(obj));
        }
        arr.length = 0;
        arr.push(...next);
      } else {
        c.versions = new Map();
        c.hashes = new Map();
        for (const r of rows) this.putLocal(c, r);
        if (c.kind === 'map') {
          const target = st[c.key];
          for (const k of Object.keys(target)) if (!ids.has(k)) delete target[k];
        }
      }
    }
    return counts;
  }

  /** Pre-existing in-memory data (legacy JSON) when the database is empty; also records array ordering. */
  async importIfEmpty(): Promise<boolean> {
    const n = (t: string) => this.pool.query(`SELECT count(*) AS n FROM ${t}`).then((r) => Number(r.rows[0].n));
    const [u, b, d] = await Promise.all([n('identity_users'), n('booking_bookings'), this.pool.query("SELECT count(*) AS n FROM platform_documents WHERE collection <> '_meta'").then((r) => Number(r.rows[0].n))]);
    const st = this.getState();
    if (u === 0 && b === 0 && d === 0) {
      await this.recordOrders();
      await this.importAll();
      return true;
    }
    if (d === 0) {
      // phase-1 database: typed rows exist, generic collections are still only in memory
      await this.recordOrders();
      await this.importAll();
    }
    void st;
    return false;
  }

  private async recordOrders() {
    const st = this.getState() as any;
    for (const c of this.colls.values()) {
      if (c.kind !== 'array') continue;
      const arr: any[] = st[c.key];
      let order: Coll['order'] = 'none';
      if (arr.length > 1 && arr[0]?.createdAt && arr[arr.length - 1]?.createdAt) order = String(arr[0].createdAt) >= String(arr[arr.length - 1].createdAt) ? 'desc' : 'asc';
      c.order = order;
      await this.pool.query("INSERT INTO platform_documents (collection,id,data) VALUES ('_meta',$1,$2) ON DUPLICATE KEY UPDATE collection=collection", [c.name, j({ order })]);
    }
  }

  private async readOrder(name: string): Promise<Coll['order']> {
    const r = await this.pool.query("SELECT data FROM platform_documents WHERE collection='_meta' AND id=$1", [name]);
    const o = parsed(r.rows[0]?.data)?.order;
    return o === 'asc' || o === 'desc' ? o : 'none';
  }

  /** Called by write-through paths so the next incremental sync UPDATEs instead of re-inserting. */
  noteInserted(name: string, id: string, version: number, item: unknown): void {
    const c = this.colls.get(name);
    if (!c) return;
    c.versions.set(id, version);
    c.hashes.set(id, j(item));
  }

  // ---- change feed
  async listen(): Promise<void> {
    const subscriber = await createRedisSubscriber(CHANNEL, (payload) => {
      this.applyChain = this.applyChain.then(() => this.onNotify(payload)).catch((e) => this.log(`[db-listen] ${(e as Error).message}`));
    });
    this.listener = subscriber;
  }

  private async relisten() {
    if (this.closed) return;
    try {
      await this.listen();
      await this.hydrate(); // we may have missed notifications while disconnected
    } catch (e) {
      this.log(`[db-listen] reconnect failed: ${(e as Error).message}`);
      setTimeout(() => void this.relisten(), 3000).unref?.();
    }
  }

  private async onNotify(raw: string): Promise<void> {
    let m: { t: string; c: string | null; id: string; op: string; v: number | null; i: string | null };
    try {
      m = JSON.parse(raw);
    } catch {
      return;
    }
    if (m.i === this.instanceId) return;
    const name = m.t === 'platform_documents' ? m.c : TABLE_TO_COLL[m.t];
    const c = name ? this.colls.get(name) : undefined;
    if (!c) return;
    if (m.op === 'DELETE') return this.removeLocal(c, m.id);
    if (c.typed?.immutable) {
      if (!c.versions.has(m.id)) await this.reloadRemote(c, m.id);
      return;
    }
    if (m.v !== null && (c.versions.get(m.id) ?? 0) >= Number(m.v)) return;
    await this.reloadRemote(c, m.id);
  }
}

// ------------------------------------------------------------------ public API
export interface HydrateResult {
  mode: 'imported' | 'hydrated';
  counts: Record<string, number>;
}

export async function attachDatabase(state: DatabaseState, pool: DbPool = getPool(), opts: { listen?: boolean } = {}): Promise<{ sync: DbSync; result: HydrateResult }> {
  const sync = new DbSync(() => state, pool);
  const imported = await sync.importIfEmpty();
  const counts = await sync.hydrate();
  if (opts.listen !== false) await sync.listen();
  return { sync, result: { mode: imported ? 'imported' : 'hydrated', counts } };
}

export type ReserveResult = { ok: true } | { ok: false; reason: 'conflict' | 'duplicate' };

/** Write-through reservation: a MySQL named lock serializes overlap checks across instances. */
export async function reserveBooking(booking: Booking, idempotencyKey: string | null = null, pool: DbPool = getPool(), via: DbSync | null = activeSync): Promise<ReserveResult> {
  const t = TYPED.bookings;
  const resource = `${booking.staffId || booking.providerId}`;
  const lockName = `arasteh:booking:${resource}`;
  const c = await pool.connect();
  let inTransaction = false;
  try {
    await c.query('BEGIN');
    inTransaction = true;
    const lock = await c.query<{ locked: number }>('SELECT GET_LOCK($1, 10) AS locked', [lockName]);
    if (Number(lock.rows[0]?.locked) !== 1) throw new Error('Could not acquire booking resource lock');
    try {
      if (idempotencyKey) {
        const duplicate = await c.query('SELECT id FROM booking_bookings WHERE customer_id=$1 AND idempotency_key=$2 LIMIT 1', [booking.customerId, idempotencyKey]);
        if (duplicate.rows.length) {
          await c.query('ROLLBACK');
          inTransaction = false;
          return { ok: false, reason: 'duplicate' };
        }
      }
      const overlap = await c.query(
        "SELECT id FROM booking_bookings WHERE resource_id=$1 AND status IN ('pending','confirmed') AND starts_at < $2 AND ends_at > $3 LIMIT 1 FOR UPDATE",
        [resource, ts(booking.endsAt), ts(booking.startsAt)],
      );
      if (overlap.rows.length) {
        await c.query('ROLLBACK');
        inTransaction = false;
        return { ok: false, reason: 'conflict' };
      }
      await c.query(`INSERT INTO ${t.table} (${t.cols.join(',')}) VALUES (${t.cols.map(() => '?').join(',')})`, bookingValues(booking, '', idempotencyKey));
      await c.query('COMMIT');
      inTransaction = false;
      via?.noteInserted('bookings', booking.id, 1, booking);
      await publishRedis(CHANNEL, JSON.stringify({ t: t.table, id: booking.id, op: 'INSERT', v: 1, i: via?.instanceId ?? null }));
      return { ok: true };
    } finally {
      await c.query('SELECT RELEASE_LOCK($1)', [lockName]).catch(() => {});
    }
  } catch (e) {
    if (inTransaction) await c.query('ROLLBACK').catch(() => {});
    const err = e as { code?: string; errno?: number; message?: string };
    if (err.code === 'ER_DUP_ENTRY' || err.errno === 1062) return { ok: false, reason: 'duplicate' };
    throw e;
  } finally {
    c.release();
  }
}

export async function upsertPaymentNow(pay: PaymentRecord, pool: DbPool = getPool(), via: DbSync | null = activeSync): Promise<void> {
  const t = TYPED.payments;
  const res = await inTx(pool, via?.instanceId ?? 'none', (c) =>
    c.query(`INSERT IGNORE INTO ${t.table} (${t.cols.join(',')}) VALUES (${t.cols.map(() => '?').join(',')})`, t.row(pay))
  );
  if ((res.affectedRows ?? res.rowCount) === 1) {
    via?.noteInserted('payments', pay.id, 1, pay);
    await publishRedis(CHANNEL, JSON.stringify({ t: t.table, id: pay.id, op: 'INSERT', v: 1, i: via?.instanceId ?? null }));
  }
}

/** Atomically flips init -> paid. True only for the single caller that won the transition. */
export async function claimPaymentPaid(id: string, gatewayRef?: string, pool: DbPool = getPool(), via: DbSync | null = activeSync): Promise<boolean> {
  const r = await inTx(pool, via?.instanceId ?? 'none', (c) =>
    c.query("UPDATE billing_payments SET status='paid', gateway_ref=COALESCE($2, gateway_ref), paid_at=CURRENT_TIMESTAMP(3), version=version+1, updated_at=CURRENT_TIMESTAMP(3) WHERE id=$1 AND status='init'", [id, gatewayRef ?? null])
  );
  if ((r.rowCount ?? 0) === 1) await publishRedis(CHANNEL, JSON.stringify({ t: 'billing_payments', id, op: 'UPDATE', v: null, i: via?.instanceId ?? null }));
  return (r.rowCount ?? 0) === 1;
}
