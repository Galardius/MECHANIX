// @vitest-environment node
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync, type SQLInputValue} from 'node:sqlite';
import type {D1Database} from '@cloudflare/workers-types';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {setClockProvider} from '../../shared/domain/clock';
import {apiApp} from '../../server/index';
import {hashOpaqueToken} from '../../server/auth/session';
import {createDatabase} from '../../server/db/client';
import {D1AuditRepository} from '../../server/repositories/auditRepository';
import {auditLogs} from '../../server/db/schema';
import {ApiClientError, MechanixApiClient} from '../../src/services/apiClient';
import {createMechanixDataService} from '../../src/services/providerFactory';

const FIXED_NOW = new Date('2026-12-27T10:00:00.000Z');
const TOKEN_TECH_A = 'tok_tech_unit_a_0123456789abcdef';
const TOKEN_ADMIN_A = 'tok_admin_unit_a_0123456789abcdef';
const TOKEN_EXPIRED = 'tok_expired_unit_a_0123456789abcdef';
const TOKEN_REVOKED = 'tok_revoked_unit_a_0123456789abcdef';

/**
 * Minimal in-memory D1Database adapter backed by Node 22 built-in SQLite.
 * Executes the genuine Drizzle SQL migrations and enforces foreign keys.
 */
function createSqliteD1Adapter(sqlite: DatabaseSync): D1Database {
  function bindValues(values: unknown[]): SQLInputValue[] {
    return values.map((v) => {
      if (v === undefined || v === null) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint') return v;
      if (v instanceof Uint8Array) return v;
      return String(v);
    });
  }

  function makeStatement(sql: string, params: unknown[] = []) {
    return {
      bind(...nextParams: unknown[]) {
        return makeStatement(sql, nextParams);
      },
      async all<T = Record<string, unknown>>() {
        const stmt = sqlite.prepare(sql);
        const results = stmt.all(...bindValues(params)) as T[];
        return {results, success: true, meta: {}};
      },
      async raw<T = unknown[]>() {
        const stmt = sqlite.prepare(sql);
        stmt.setReturnArrays(true);
        return stmt.all(...bindValues(params)) as unknown as T[];
      },
      async first<T = Record<string, unknown>>(col?: string) {
        const stmt = sqlite.prepare(sql);
        const row = stmt.get(...bindValues(params)) as Record<string, unknown> | undefined;
        if (!row) return null;
        return (col ? row[col] : row) as T;
      },
      async run() {
        const stmt = sqlite.prepare(sql);
        const info = stmt.run(...bindValues(params));
        return {
          results: [],
          success: true,
          meta: {changes: info.changes, last_row_id: Number(info.lastInsertRowid)},
        };
      },
    };
  }

  return {
    prepare(sql: string) {
      return makeStatement(sql);
    },
    async batch(statements: {run: () => Promise<unknown>}[]) {
      const out = [];
      sqlite.exec('BEGIN');
      try {
        for (const s of statements) out.push(await s.run());
        sqlite.exec('COMMIT');
        return out;
      } catch (error) {
        sqlite.exec('ROLLBACK');
        throw error;
      }
    },
    async exec(sql: string) {
      sqlite.exec(sql);
      return {count: 0, duration: 0};
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;
}

function applyLocalMigrations(sqlite: DatabaseSync) {
  const dir = path.resolve('drizzle');
  const files = readdirSync(dir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  expect(files.length).toBeGreaterThan(0);
  for (const file of files) {
    const sql = readFileSync(path.join(dir, file), 'utf8');
    for (const chunk of sql.split('--> statement-breakpoint')) {
      const trimmed = chunk.trim();
      if (trimmed) sqlite.exec(trimmed);
    }
  }
}

async function seedIsolatedFixtures(sqlite: DatabaseSync) {
  const now = FIXED_NOW.toISOString();
  const future = '2026-12-28T10:00:00.000Z';
  const past = '2026-12-26T10:00:00.000Z';

  sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-a', 'Unit A', 'UA', now, now);
  sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-b', 'Unit B', 'UB', now, now);

  sqlite.prepare('INSERT INTO roles VALUES (?, ?, 1, ?, ?)').run('technician', 'טכנאי', now, now);
  sqlite.prepare('INSERT INTO roles VALUES (?, ?, 1, ?, ?)').run('admin', 'מנהל מערכת', now, now);
  sqlite.prepare('INSERT INTO role_permissions VALUES (?, ?, ?)').run('technician', 'view_portal', now);
  sqlite.prepare('INSERT INTO role_permissions VALUES (?, ?, ?)').run('admin', 'view_portal', now);

  sqlite
    .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('u-tech-a', 'unit-a', 'technician', 'tech_a', 'Tech A', null, null, null, now, now);
  sqlite
    .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('u-admin-a', 'unit-a', 'admin', 'admin_a', 'Admin A', null, null, null, now, now);

  const insertSession = sqlite.prepare(
    'INSERT INTO sessions (session_id, user_id, unit_id, token_hash, csrf_token_hash, expires_at, idle_expires_at, revoked_at, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
  );
  insertSession.run('s-tech-a', 'u-tech-a', 'unit-a', await hashOpaqueToken(TOKEN_TECH_A), 'csrf', future, future, null, now, now);
  insertSession.run('s-admin-a', 'u-admin-a', 'unit-a', await hashOpaqueToken(TOKEN_ADMIN_A), 'csrf', future, future, null, now, now);
  insertSession.run('s-expired', 'u-tech-a', 'unit-a', await hashOpaqueToken(TOKEN_EXPIRED), 'csrf', past, past, null, now, now);
  insertSession.run('s-revoked', 'u-tech-a', 'unit-a', await hashOpaqueToken(TOKEN_REVOKED), 'csrf', future, future, now, now, now);

  sqlite
    .prepare('INSERT INTO locations VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('loc-a1', 'unit-a', 'Building A', '1', 'Dept A1', 'Room 101', now, now);
  sqlite
    .prepare('INSERT INTO locations VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('loc-a2', 'unit-a', 'Building A', '2', 'Dept A2', null, now, now);
  sqlite
    .prepare('INSERT INTO locations VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('loc-b1', 'unit-b', 'Building B', '1', 'Dept B1', null, now, now);

  sqlite
    .prepare('INSERT INTO equipment_categories VALUES (?, ?, ?, ?, 1, ?, ?)')
    .run('cat-a', 'unit-a', 'Sterilization', null, now, now);
  sqlite
    .prepare('INSERT INTO equipment_categories VALUES (?, ?, ?, ?, 1, ?, ?)')
    .run('cat-b', 'unit-b', 'HVAC', null, now, now);

  const insertEq = sqlite.prepare(
    'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, qr_code, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
  );
  insertEq.run('TEST-A-01', 'unit-a', 'cat-a', 'loc-a1', 'Unit A Device 1', 'Family 1', 'individual', 1, 'QR-A1', 'active', 0, now, now);
  insertEq.run('TEST-A-02', 'unit-a', 'cat-a', 'loc-a2', 'Unit A Device 2', 'Family 1', 'group', 3, 'QR-A2', 'maintenance', 1, now, now);
  insertEq.run('TEST-B-01', 'unit-b', 'cat-b', 'loc-b1', 'Unit B Device 1', 'Family 2', 'individual', 1, 'QR-B1', 'active', 0, now, now);
}

describe('Stage 3 backend foundation (Hono + Drizzle D1 + RBAC + Unit Isolation)', () => {
  let sqlite: DatabaseSync;
  let d1: D1Database;

  beforeEach(async () => {
    setClockProvider(() => FIXED_NOW);
    sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON;');
    applyLocalMigrations(sqlite);
    await seedIsolatedFixtures(sqlite);
    d1 = createSqliteD1Adapter(sqlite);
  });

  afterEach(() => {
    sqlite.close();
    setClockProvider(null);
  });

  it('imports equipment atomically for an authorized session, then reads it in another session', async () => {
    const csrf = 'csrf-test-only-0123456789abcdef';
    sqlite.prepare('UPDATE sessions SET csrf_token_hash = ?').run(await hashOpaqueToken(csrf));
    sqlite.prepare('INSERT INTO role_permissions VALUES (?, ?, ?)').run(
      'admin', 'manage_users_and_base_data', FIXED_NOW.toISOString(),
    );
    const post = (token: string, rows: unknown[]) => apiApp.request(
      'http://localhost/api/v1/equipment/import',
      {method: 'POST', body: JSON.stringify(rows), headers: {
        'content-type': 'application/json', origin: 'http://localhost',
        cookie: 'mechanix_session=' + token + '; mechanix_csrf=' + csrf, 'x-csrf-token': csrf,
      }},
      {DB: d1, ALLOWED_ORIGINS: 'http://localhost'},
    );
    const row = {eqId: 'IMPORT-01', name: 'Test item', category: 'New category', family: 'Testing',
      building: 'New building', department: 'New department', status: 'active', unitId: 'unit-b',
      recordKind: 'individual', quantity: 1, isUnscheduled: true};
    expect((await post(TOKEN_TECH_A, [row])).status).toBe(403);
    const rows = [row, {...row, eqId: 'IMPORT-02'}];
    expect((await post(TOKEN_ADMIN_A, rows)).status).toBe(201);
    expect((await post(TOKEN_ADMIN_A, rows)).status).toBe(409);
    const result = await apiApp.request('/api/v1/equipment/IMPORT-02',
      {headers: {cookie: 'mechanix_session=' + TOKEN_TECH_A}}, {DB: d1});
    expect(result.status).toBe(200);
    expect(sqlite.prepare("SELECT count(*) AS n, count(DISTINCT location_id) AS places, count(DISTINCT category_id) AS cats FROM equipment WHERE unit_id='unit-a' AND eq_id LIKE 'IMPORT-%' AND is_unscheduled=1").get())
      .toMatchObject({n: 2, places: 1, cats: 1});
    expect(sqlite.prepare("SELECT count(*) AS n FROM audit_logs WHERE action='equipment:import'").get()).toMatchObject({n: 1});
    // A global primary-key collision from another unit must roll back new references too.
    expect((await post(TOKEN_ADMIN_A, [{...row, eqId: 'TEST-B-01', category: 'Rollback category'}])).status).toBe(409);
    expect(sqlite.prepare("SELECT count(*) AS n FROM equipment_categories WHERE name='Rollback category'").get()).toMatchObject({n: 0});
  });

  it('applies local Drizzle migration with all 9 foundation tables', () => {
    const tables = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as {name: string}[];
    const names = tables.map((t) => t.name);
    for (const expected of [
      'units',
      'roles',
      'role_permissions',
      'users',
      'sessions',
      'audit_logs',
      'locations',
      'equipment_categories',
      'equipment',
    ]) {
      expect(names).toContain(expected);
    }
  });

  it('exposes public /api/v1/health with request ID and security headers', async () => {
    const res = await apiApp.request('/api/v1/health', {method: 'GET'}, {DB: d1});
    expect(res.status).toBe(200);
    expect(res.headers.get('X-Request-Id')).toBeTruthy();
    expect(res.headers.get('X-Content-Type-Options')).toBe('nosniff');
    const body = (await res.json()) as {ok: boolean; data: {status: string; database: string; storage: string}};
    expect(body.ok).toBe(true);
    expect(body.data.status).toBe('ok');
    expect(body.data.database).toBe('configured');
    expect(body.data.storage).toBe('not_configured');
  });

  it('denies unauthenticated, expired, and revoked sessions across all protected endpoints', async () => {
    for (const pathName of ['/api/v1/me', '/api/v1/equipment', '/api/v1/equipment/TEST-A-01', '/api/v1/locations']) {
      const noAuth = await apiApp.request(pathName, {method: 'GET'}, {DB: d1});
      expect(noAuth.status).toBe(401);

      const expired = await apiApp.request(
        pathName,
        {method: 'GET', headers: {cookie: `mechanix_session=${TOKEN_EXPIRED}`}},
        {DB: d1},
      );
      expect(expired.status).toBe(401);

      const revoked = await apiApp.request(
        pathName,
        {method: 'GET', headers: {cookie: `mechanix_session=${TOKEN_REVOKED}`}},
        {DB: d1},
      );
      expect(revoked.status).toBe(401);

      const malformed = await apiApp.request(
        pathName,
        {method: 'GET', headers: {cookie: 'mechanix_session=%E0%A4%A'}},
        {DB: d1},
      );
      expect(malformed.status).toBe(401);
    }
  });

  it('hydrates /api/v1/me and isolates equipment and locations by unit', async () => {
    const cookie = `mechanix_session=${TOKEN_TECH_A}`;

    const meRes = await apiApp.request('/api/v1/me', {headers: {cookie}}, {DB: d1});
    expect(meRes.status).toBe(200);
    const me = (await meRes.json()) as {data: {userId: string; unitId: string; role: string}};
    expect(me.data.userId).toBe('u-tech-a');
    expect(me.data.unitId).toBe('unit-a');
    expect(me.data.role).toBe('technician');

    // List equipment: only unit-a returned, pagination works
    const eqRes = await apiApp.request('/api/v1/equipment?page=1&pageSize=1', {headers: {cookie}}, {DB: d1});
    expect(eqRes.status).toBe(200);
    const eqBody = (await eqRes.json()) as {
      data: {eqId: string}[];
      meta: {pagination: {total: number; totalPages: number}};
    };
    expect(eqBody.data).toHaveLength(1);
    expect(eqBody.data[0].eqId).toBe('TEST-A-01');
    expect(eqBody.meta.pagination.total).toBe(2);
    expect(eqBody.meta.pagination.totalPages).toBe(2);

    // Search + status filter
    const filtered = await apiApp.request('/api/v1/equipment?q=Device%202&status=maintenance', {headers: {cookie}}, {DB: d1});
    const filteredBody = (await filtered.json()) as {data: {eqId: string}[]};
    expect(filteredBody.data.map((r) => r.eqId)).toEqual(['TEST-A-02']);

    // Cross-unit explicit request is forbidden for technician
    const crossUnit = await apiApp.request('/api/v1/equipment?unitId=unit-b', {headers: {cookie}}, {DB: d1});
    expect(crossUnit.status).toBe(403);

    // Cross-unit direct ID lookup returns 404 (no existence leak)
    const crossId = await apiApp.request('/api/v1/equipment/TEST-B-01', {headers: {cookie}}, {DB: d1});
    expect(crossId.status).toBe(404);

    // Locations scoped to unit-a only
    const locRes = await apiApp.request('/api/v1/locations?building=Building%20A', {headers: {cookie}}, {DB: d1});
    const locBody = (await locRes.json()) as {data: {locationId: string}[]};
    expect(locBody.data.map((l) => l.locationId)).toEqual(['loc-a1', 'loc-a2']);

    // Admin may explicitly query unit-b
    const adminRes = await apiApp.request(
      '/api/v1/equipment?unitId=unit-b',
      {headers: {cookie: `mechanix_session=${TOKEN_ADMIN_A}`}},
      {DB: d1},
    );
    expect(adminRes.status).toBe(200);
    const adminBody = (await adminRes.json()) as {data: {eqId: string}[]};
    expect(adminBody.data.map((r) => r.eqId)).toEqual(['TEST-B-01']);
  });

  it('rejects mutating requests without matching CSRF token or approved Origin', async () => {
    const missingCsrf = await apiApp.request(
      'http://localhost/api/v1/equipment',
      {method: 'POST', headers: {cookie: `mechanix_session=${TOKEN_TECH_A}`}},
      {DB: d1},
    );
    expect(missingCsrf.status).toBe(403);

    const badOrigin = await apiApp.request(
      'http://localhost/api/v1/equipment',
      {
        method: 'POST',
        headers: {
          origin: 'https://evil.example',
          cookie: `mechanix_session=${TOKEN_TECH_A}; mechanix_csrf=abc123`,
          'x-csrf-token': 'abc123',
        },
      },
      {DB: d1},
    );
    expect(badOrigin.status).toBe(403);
  });

  it('redacts sensitive fields in append-only audit logs', async () => {
    const db = createDatabase(d1);
    const repo = new D1AuditRepository(db);
    await repo.append({
      actorUserId: 'u-tech-a',
      actorUnitId: 'unit-a',
      requestId: 'req-audit-1',
      action: 'session:check',
      resourceType: 'session',
      resourceId: 's-tech-a',
      outcome: 'success',
      metadata: {
        note: 'ok',
        rawToken: 'super-secret',
        password: 'pw',
        csrfToken: 'c',
        nested: {cookie: 'session=abc', authorization: 'Bearer xyz', safe: 1},
        items: [{secret: 'hidden', label: 'visible'}],
      },
    });

    const rows = await db.select().from(auditLogs);
    expect(rows).toHaveLength(1);
    const meta = JSON.parse(rows[0].metadataJson ?? '{}') as {
      note: string;
      rawToken: string;
      password: string;
      csrfToken: string;
      nested: {cookie: string; authorization: string; safe: number};
      items: {secret: string; label: string}[];
    };
    expect(meta.note).toBe('ok');
    expect(meta.rawToken).toBe('[REDACTED]');
    expect(meta.password).toBe('[REDACTED]');
    expect(meta.csrfToken).toBe('[REDACTED]');
    expect(meta.nested.cookie).toBe('[REDACTED]');
    expect(meta.nested.authorization).toBe('[REDACTED]');
    expect(meta.nested.safe).toBe(1);
    expect(meta.items[0].secret).toBe('[REDACTED]');
    expect(meta.items[0].label).toBe('visible');
  });

  it('validates invalid query params and enforces loud errors without demo fallback in ApiMechanixService', async () => {
    const badQuery = await apiApp.request(
      '/api/v1/equipment?page=0&pageSize=500',
      {headers: {cookie: `mechanix_session=${TOKEN_TECH_A}`}},
      {DB: d1},
    );
    expect(badQuery.status).toBe(400);

    const failingClient = new MechanixApiClient({
      baseUrl: '/api/v1',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            ok: false,
            error: {code: 'INTERNAL_ERROR', message: 'db down'},
            meta: {requestId: 'r-err', timestampIso: FIXED_NOW.toISOString()},
          }),
          {status: 500, headers: {'content-type': 'application/json'}},
        ),
    });
    const apiService = createMechanixDataService('api', failingClient);
    await expect(apiService.getEquipmentList()).rejects.toBeInstanceOf(ApiClientError);

    const notFoundClient = new MechanixApiClient({
      baseUrl: '/api/v1',
      fetchImpl: async () =>
        new Response(
          JSON.stringify({
            ok: false,
            error: {code: 'NOT_FOUND', message: 'missing'},
            meta: {requestId: 'r-404', timestampIso: FIXED_NOW.toISOString()},
          }),
          {status: 404, headers: {'content-type': 'application/json'}},
        ),
    });
    const nfService = createMechanixDataService('api', notFoundClient);
    expect(await nfService.getEquipmentById('NOPE')).toBeNull();
  });

  it('uses DB role_permissions exclusively: removing permissions or empty role denies access with 403 and logs audit denial', async () => {
    // Delete explicit view_portal permission from technician
    sqlite.prepare("DELETE FROM role_permissions WHERE role_id = 'technician' AND permission_key = 'view_portal'").run();

    const techRes = await apiApp.request(
      '/api/v1/equipment',
      {headers: {cookie: `mechanix_session=${TOKEN_TECH_A}`}},
      {DB: d1},
    );
    expect(techRes.status).toBe(403);

    // Even admin role with zero rows in role_permissions gets zero effective permissions (no static fallback)
    sqlite.prepare("DELETE FROM role_permissions WHERE role_id = 'admin'").run();
    const adminRes = await apiApp.request(
      '/api/v1/me',
      {headers: {cookie: `mechanix_session=${TOKEN_ADMIN_A}`}},
      {DB: d1},
    );
    expect(adminRes.status).toBe(403);

    // Verify denied access was recorded in audit_logs
    const deniedLogs = sqlite
      .prepare("SELECT actor_user_id, action, outcome FROM audit_logs WHERE outcome = 'denied'")
      .all() as {actor_user_id: string; action: string; outcome: string}[];
    expect(deniedLogs.length).toBe(2);
    expect(deniedLogs.map((r) => r.actor_user_id)).toEqual(['u-tech-a', 'u-admin-a']);
  });

  it('enforces composite unitId foreign keys across equipment, locations, and categories', () => {
    const now = FIXED_NOW.toISOString();
    // Cross-unit location reference (unit-a equipment -> unit-b location) must fail
    expect(() => {
      sqlite
        .prepare(
          'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
        )
        .run('BAD-LOC', 'unit-a', 'cat-a', 'loc-b1', 'Bad Loc', 'Fam', 'individual', 1, 'active', 1, now, now);
    }).toThrow(/FOREIGN KEY/i);

    // Cross-unit category reference (unit-a equipment -> unit-b category) must fail
    expect(() => {
      sqlite
        .prepare(
          'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
        )
        .run('BAD-CAT', 'unit-a', 'cat-b', 'loc-a1', 'Bad Cat', 'Fam', 'individual', 1, 'active', 1, now, now);
    }).toThrow(/FOREIGN KEY/i);
  });
});
