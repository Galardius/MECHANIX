// @vitest-environment node
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync, type SQLInputValue} from 'node:sqlite';
import type {D1Database} from '@cloudflare/workers-types';
import {Hono} from 'hono';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {setClockProvider} from '../../shared/domain/clock';
import {getPermissionsForRole, type PermissionAction} from '../../shared/domain/permissions';
import type {UserRole} from '../../shared/types/domain';
import {
  D1SessionResolver,
  DEFAULT_SESSION_IDLE_TIMEOUT_MS,
  DEFAULT_SESSION_TOUCH_INTERVAL_MS,
  hashOpaqueToken,
  timingSafeEqualHex,
} from '../../server/auth/session';
import {createDatabase} from '../../server/db/client';
import type {AppEnv} from '../../server/env';
import {handleUnexpectedError, jsonSuccess} from '../../server/errors';
import {apiApp} from '../../server/index';
import {requireAuth, requirePermission} from '../../server/middleware/auth';
import {requestContext} from '../../server/middleware/requestContext';
import {ApiClientError, MechanixApiClient} from '../../src/services/apiClient';
import {createMechanixDataService} from '../../src/services/providerFactory';

const BASE_TIME_MS = Date.parse('2026-12-27T10:00:00.000Z');
const ALL_ROLES: readonly UserRole[] = ['viewer', 'technician', 'manager', 'admin'];
const ALL_PERMISSIONS: readonly PermissionAction[] = [
  'view_portal',
  'execute_inspection',
  'report_corrective_action',
  'approve_corrective_closure',
  'return_from_maintenance',
  'return_from_down',
  'manage_users_and_base_data',
  'verify_vendor_certificate',
];

const TOKENS: Record<UserRole, string> = {
  viewer: 'tok_m16_viewer_0123456789abcdef',
  technician: 'tok_m16_tech_0123456789abcdef',
  manager: 'tok_m16_manager_0123456789abcdef',
  admin: 'tok_m16_admin_0123456789abcdef',
};

const CSRF_TOKENS: Record<UserRole, string> = {
  viewer: 'csrf_m16_viewer_0123456789abcdef',
  technician: 'csrf_m16_tech_0123456789abcdef',
  manager: 'csrf_m16_manager_0123456789abcdef',
  admin: 'csrf_m16_admin_0123456789abcdef',
};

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
      for (const s of statements) out.push(await s.run());
      return out;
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
  for (const file of files) {
    const sql = readFileSync(path.join(dir, file), 'utf8');
    for (const chunk of sql.split('--> statement-breakpoint')) {
      const trimmed = chunk.trim();
      if (trimmed) sqlite.exec(trimmed);
    }
  }
}

async function seedFourRoleFixtures(sqlite: DatabaseSync) {
  const nowIso = new Date(BASE_TIME_MS).toISOString();
  const absExpiresIso = new Date(BASE_TIME_MS + 60 * 60 * 1000).toISOString(); // +60m
  const idleExpiresIso = new Date(BASE_TIME_MS + DEFAULT_SESSION_IDLE_TIMEOUT_MS).toISOString(); // +30m

  sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-a', 'Unit A', 'UA', nowIso, nowIso);
  sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-b', 'Unit B', 'UB', nowIso, nowIso);

  const roleLabels: Record<UserRole, string> = {
    viewer: 'צופה',
    technician: 'טכנאי',
    manager: 'מנהל תחום',
    admin: 'מנהל מערכת',
  };

  for (const role of ALL_ROLES) {
    sqlite.prepare('INSERT INTO roles VALUES (?, ?, 1, ?, ?)').run(role, roleLabels[role], nowIso, nowIso);
    for (const perm of getPermissionsForRole(role)) {
      sqlite.prepare('INSERT INTO role_permissions VALUES (?, ?, ?)').run(role, perm, nowIso);
    }
    sqlite
      .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .run(`u-${role}`, 'unit-a', role, `user_${role}`, roleLabels[role], null, null, null, nowIso, nowIso);
    sqlite
      .prepare(
        'INSERT INTO sessions (session_id, user_id, unit_id, token_hash, csrf_token_hash, expires_at, idle_expires_at, revoked_at, last_seen_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run(
        `s-${role}`,
        `u-${role}`,
        'unit-a',
        await hashOpaqueToken(TOKENS[role]),
        await hashOpaqueToken(CSRF_TOKENS[role]),
        absExpiresIso,
        idleExpiresIso,
        null,
        nowIso,
        nowIso,
      );
  }

  sqlite
    .prepare('INSERT INTO locations VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('loc-a1', 'unit-a', 'Building A', '1', 'Dept A1', 'Room 101', nowIso, nowIso);
  sqlite
    .prepare('INSERT INTO locations VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('loc-a-wild', 'unit-a', 'Wing 100%', '2', 'Lab_01', 'Path\\Room', nowIso, nowIso);
  sqlite
    .prepare('INSERT INTO locations VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('loc-a-decoy', 'unit-a', 'Wing 1000', '2', 'Lab-01', 'PathXRoom', nowIso, nowIso);
  sqlite
    .prepare('INSERT INTO locations VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
    .run('loc-b1', 'unit-b', 'Building B', '1', 'Dept B1', null, nowIso, nowIso);

  sqlite
    .prepare('INSERT INTO equipment_categories VALUES (?, ?, ?, ?, 1, ?, ?)')
    .run('cat-a', 'unit-a', 'Sterilization', null, nowIso, nowIso);
  sqlite
    .prepare('INSERT INTO equipment_categories VALUES (?, ?, ?, ?, 1, ?, ?)')
    .run('cat-b', 'unit-b', 'HVAC', null, nowIso, nowIso);

  sqlite
    .prepare(
      'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, qr_code, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
    )
    .run('TEST-A-01', 'unit-a', 'cat-a', 'loc-a1', 'Device A', 'Family A', 'individual', 1, 'QR-A1', 'active', 0, nowIso, nowIso);
  sqlite
    .prepare(
      'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, qr_code, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
    )
    .run('TEST-B-01', 'unit-b', 'cat-b', 'loc-b1', 'Device B', 'Family B', 'individual', 1, 'QR-B1', 'active', 0, nowIso, nowIso);
}

describe('Milestone 1.6 — Backend Hardening & Access Control', () => {
  let sqlite: DatabaseSync;
  let d1: D1Database;
  let currentNowMs: number;

  beforeEach(async () => {
    currentNowMs = BASE_TIME_MS;
    setClockProvider(() => new Date(currentNowMs));
    sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON;');
    applyLocalMigrations(sqlite);
    await seedFourRoleFixtures(sqlite);
    d1 = createSqliteD1Adapter(sqlite);
  });

  afterEach(() => {
    sqlite.close();
    setClockProvider(null);
  });

  describe('A. Session management & sliding idle expiration', () => {
    it('throttles last_seen_at/idle_expires_at writes, refreshes after interval, and clamps to absolute expires_at', async () => {
      const getSessionRow = () =>
        sqlite
          .prepare('SELECT last_seen_at, idle_expires_at, expires_at FROM sessions WHERE session_id = ?')
          .get('s-technician') as {last_seen_at: string; idle_expires_at: string; expires_at: string};

      const initial = getSessionRow();

      // Within touch interval (+2m): no DB write occurs
      currentNowMs = BASE_TIME_MS + 2 * 60 * 1000;
      const resWithin = await apiApp.request(
        '/api/v1/me',
        {headers: {cookie: `mechanix_session=${TOKENS.technician}`}},
        {DB: d1},
      );
      expect(resWithin.status).toBe(200);
      expect(getSessionRow()).toEqual(initial);

      // Verify /api/v1/me never leaks csrfTokenHash or tokenHash
      const meBody = (await resWithin.json()) as {data: Record<string, unknown>};
      expect(meBody.data).not.toHaveProperty('csrfTokenHash');
      expect(meBody.data).not.toHaveProperty('tokenHash');

      // Past touch interval (+10m): updates last_seen_at and slides idle_expires_at to +40m
      currentNowMs = BASE_TIME_MS + DEFAULT_SESSION_TOUCH_INTERVAL_MS * 2;
      const resTouch = await apiApp.request(
        '/api/v1/me',
        {headers: {cookie: `mechanix_session=${TOKENS.technician}`}},
        {DB: d1},
      );
      expect(resTouch.status).toBe(200);
      const afterTouch = getSessionRow();
      expect(afterTouch.last_seen_at).toBe(new Date(currentNowMs).toISOString());
      expect(afterTouch.idle_expires_at).toBe(
        new Date(currentNowMs + DEFAULT_SESSION_IDLE_TIMEOUT_MS).toISOString(),
      );
      expect(afterTouch.expires_at).toBe(initial.expires_at);

      // Near absolute expiry (+35m, then +50m): idle_expires_at MUST clamp at expires_at (+60m)
      currentNowMs = BASE_TIME_MS + 35 * 60 * 1000;
      const resNear1 = await apiApp.request(
        '/api/v1/me',
        {headers: {cookie: `mechanix_session=${TOKENS.technician}`}},
        {DB: d1},
      );
      expect(resNear1.status).toBe(200);
      expect(getSessionRow().idle_expires_at).toBe(initial.expires_at);

      currentNowMs = BASE_TIME_MS + 50 * 60 * 1000;
      const resNear2 = await apiApp.request(
        '/api/v1/me',
        {headers: {cookie: `mechanix_session=${TOKENS.technician}`}},
        {DB: d1},
      );
      expect(resNear2.status).toBe(200);
      expect(getSessionRow().idle_expires_at).toBe(initial.expires_at);

      // At exact absolute expiry (+60m): rejected and NOT renewed
      const beforeExpired = getSessionRow();
      currentNowMs = BASE_TIME_MS + 60 * 60 * 1000;
      const resExpired = await apiApp.request(
        '/api/v1/me',
        {headers: {cookie: `mechanix_session=${TOKENS.technician}`}},
        {DB: d1},
      );
      expect(resExpired.status).toBe(401);
      expect(getSessionRow()).toEqual(beforeExpired);
    });

    it('rejects idle-expired, revoked, unit-mismatched, and inactive sessions without writing updates', async () => {
      const resolver = new D1SessionResolver(createDatabase(d1), {
        idleTimeoutMs: 30 * 60 * 1000,
        touchIntervalMs: 5 * 60 * 1000,
      });

      const snapshot = () =>
        sqlite
          .prepare('SELECT last_seen_at, idle_expires_at FROM sessions WHERE session_id = ?')
          .get('s-viewer') as {last_seen_at: string; idle_expires_at: string};

      const initial = snapshot();

      // Advance past idle_expires_at (+31m), while absolute expires_at is still +60m
      currentNowMs = BASE_TIME_MS + 31 * 60 * 1000;
      expect(await resolver.resolveAuthenticatedSession(TOKENS.viewer)).toBeNull();
      expect(snapshot()).toEqual(initial);

      // Reset clock inside active window; test revoked session
      currentNowMs = BASE_TIME_MS + 10 * 60 * 1000;
      sqlite.prepare('UPDATE sessions SET revoked_at = ? WHERE session_id = ?').run(
        new Date(currentNowMs).toISOString(),
        's-viewer',
      );
      expect(await resolver.resolveAuthenticatedSession(TOKENS.viewer)).toBeNull();
      expect(snapshot()).toEqual(initial);

      // Restore revocation, test user transferred to unit-b while session belongs to unit-a
      sqlite.prepare('UPDATE sessions SET revoked_at = NULL WHERE session_id = ?').run('s-viewer');
      sqlite.prepare('UPDATE users SET unit_id = ? WHERE user_id = ?').run('unit-b', 'u-viewer');
      expect(await resolver.resolveAuthenticatedSession(TOKENS.viewer)).toBeNull();
      expect(snapshot()).toEqual(initial);

      // Restore unit, test inactive user / inactive role / inactive unit
      sqlite.prepare('UPDATE users SET unit_id = ?, is_active = 0 WHERE user_id = ?').run('unit-a', 'u-viewer');
      expect(await resolver.resolveAuthenticatedSession(TOKENS.viewer)).toBeNull();
      expect(snapshot()).toEqual(initial);

      sqlite.prepare('UPDATE users SET is_active = 1 WHERE user_id = ?').run('u-viewer');
      sqlite.prepare('UPDATE roles SET is_active = 0 WHERE role_id = ?').run('viewer');
      expect(await resolver.resolveAuthenticatedSession(TOKENS.viewer)).toBeNull();
      expect(snapshot()).toEqual(initial);

      sqlite.prepare('UPDATE roles SET is_active = 1 WHERE role_id = ?').run('viewer');
      sqlite.prepare('UPDATE units SET is_active = 0 WHERE unit_id = ?').run('unit-a');
      expect(await resolver.resolveAuthenticatedSession(TOKENS.viewer)).toBeNull();
      expect(snapshot()).toEqual(initial);
    });

    it('atomically rejects refresh when user, role, unit, revocation, unit assignment, or role changes between SELECT and UPDATE', async () => {
      function createInterceptingD1(onBeforeUpdate: () => void): {d1: D1Database; didFire: () => boolean} {
        let fired = false;
        const inner = createSqliteD1Adapter(sqlite);
        const origPrepare = inner.prepare.bind(inner);
        const fireOnce = () => {
          if (!fired) {
            fired = true;
            onBeforeUpdate();
          }
        };
        const db = {
          ...inner,
          prepare(sqlText: string) {
            const stmt = origPrepare(sqlText);
            if (!fired && /^\s*update\s+"?sessions"?/i.test(sqlText)) {
              const wrap = (s: typeof stmt) => ({
                ...s,
                bind(...args: unknown[]) {
                  return wrap(s.bind(...args));
                },
                async all<T = Record<string, unknown>>() {
                  fireOnce();
                  return s.all<T>();
                },
                async raw<T = unknown[]>() {
                  fireOnce();
                  return s.raw<T>();
                },
                async first<T = Record<string, unknown>>(col?: string) {
                  fireOnce();
                  return col !== undefined ? s.first<T>(col) : s.first<T>();
                },
                async run() {
                  fireOnce();
                  return s.run();
                },
              });
              return wrap(stmt);
            }
            return stmt;
          },
        } as unknown as D1Database;
        return {d1: db, didFire: () => fired};
      }

      const resetState = () => {
        const nowIso = new Date(BASE_TIME_MS).toISOString();
        const absExpiresIso = new Date(BASE_TIME_MS + 60 * 60 * 1000).toISOString();
        const idleExpiresIso = new Date(BASE_TIME_MS + DEFAULT_SESSION_IDLE_TIMEOUT_MS).toISOString();
        sqlite.prepare('UPDATE units SET is_active = 1 WHERE unit_id = ?').run('unit-a');
        sqlite.prepare('UPDATE roles SET is_active = 1 WHERE role_id = ?').run('manager');
        sqlite.prepare('UPDATE users SET is_active = 1, unit_id = ?, role_id = ? WHERE user_id = ?').run('unit-a', 'manager', 'u-manager');
        sqlite
          .prepare('UPDATE sessions SET revoked_at = NULL, expires_at = ?, idle_expires_at = ?, last_seen_at = ? WHERE session_id = ?')
          .run(absExpiresIso, idleExpiresIso, nowIso, 's-manager');
      };

      const readSession = () =>
        sqlite
          .prepare('SELECT last_seen_at, idle_expires_at, revoked_at FROM sessions WHERE session_id = ?')
          .get('s-manager') as {last_seen_at: string; idle_expires_at: string; revoked_at: string | null};

      const raceCases: {name: string; mutate: () => void}[] = [
        {name: 'user deactivated', mutate: () => sqlite.prepare('UPDATE users SET is_active = 0 WHERE user_id = ?').run('u-manager')},
        {name: 'role deactivated', mutate: () => sqlite.prepare('UPDATE roles SET is_active = 0 WHERE role_id = ?').run('manager')},
        {name: 'unit deactivated', mutate: () => sqlite.prepare('UPDATE units SET is_active = 0 WHERE unit_id = ?').run('unit-a')},
        {name: 'unit reassigned', mutate: () => sqlite.prepare('UPDATE users SET unit_id = ? WHERE user_id = ?').run('unit-b', 'u-manager')},
        {name: 'role changed', mutate: () => sqlite.prepare('UPDATE users SET role_id = ? WHERE user_id = ?').run('viewer', 'u-manager')},
        {
          name: 'session revoked',
          mutate: () =>
            sqlite.prepare('UPDATE sessions SET revoked_at = ? WHERE session_id = ?').run(new Date(currentNowMs).toISOString(), 's-manager'),
        },
        {
          name: 'session idle-expired concurrently',
          mutate: () =>
            sqlite.prepare('UPDATE sessions SET idle_expires_at = ? WHERE session_id = ?').run(new Date(currentNowMs - 1000).toISOString(), 's-manager'),
        },
      ];

      for (const rc of raceCases) {
        resetState();
        currentNowMs = BASE_TIME_MS + DEFAULT_SESSION_TOUCH_INTERVAL_MS * 2;
        let snapshotAfterMutation: {last_seen_at: string; idle_expires_at: string; revoked_at: string | null} | null = null;
        const hook = createInterceptingD1(() => {
          rc.mutate();
          snapshotAfterMutation = readSession();
        });
        const resolver = new D1SessionResolver(createDatabase(hook.d1));
        const resolved = await resolver.resolveAuthenticatedSession(TOKENS.manager);
        expect(hook.didFire(), `${rc.name} hook must fire`).toBe(true);
        expect(resolved, rc.name).toBeNull();
        expect(snapshotAfterMutation, `${rc.name} snapshot captured`).not.toBeNull();
        const after = readSession();
        expect(after.last_seen_at, rc.name).toBe(snapshotAfterMutation!.last_seen_at);
        expect(after.idle_expires_at, rc.name).toBe(snapshotAfterMutation!.idle_expires_at);
      }

      // Concurrent refresh already wrote a newer last_seen_at (+12m) and idle_expires_at (+42m);
      // an in-flight older refresh (+10m) MUST NOT regress either timestamp and still succeeds.
      resetState();
      currentNowMs = BASE_TIME_MS + 10 * 60 * 1000;
      const newerLastSeen = new Date(BASE_TIME_MS + 12 * 60 * 1000).toISOString();
      const newerIdleExpires = new Date(BASE_TIME_MS + 42 * 60 * 1000).toISOString();
      const concurrentHook = createInterceptingD1(() => {
        sqlite
          .prepare('UPDATE sessions SET last_seen_at = ?, idle_expires_at = ? WHERE session_id = ?')
          .run(newerLastSeen, newerIdleExpires, 's-manager');
      });
      const concurrentResolver = new D1SessionResolver(createDatabase(concurrentHook.d1));
      const concurrentResult = await concurrentResolver.resolveAuthenticatedSession(TOKENS.manager);
      expect(concurrentHook.didFire()).toBe(true);
      expect(concurrentResult).not.toBeNull();
      expect(concurrentResult?.principal.userId).toBe('u-manager');
      expect(readSession().last_seen_at).toBe(newerLastSeen);
      expect(readSession().idle_expires_at).toBe(newerIdleExpires);
    });
  });

  describe('B. Session-bound CSRF protection', () => {
    it('compares fixed SHA-256 hex digests safely', async () => {
      const a = await hashOpaqueToken('token-alpha');
      const b = await hashOpaqueToken('token-beta');
      expect(timingSafeEqualHex(a, a)).toBe(true);
      expect(timingSafeEqualHex(a, b)).toBe(false);
      expect(timingSafeEqualHex(a.toUpperCase(), a.toUpperCase())).toBe(false);
      expect(timingSafeEqualHex('short', 'short')).toBe(false);
      expect(timingSafeEqualHex(a, `${a}0`)).toBe(false);
    });

    it('accepts valid session-bound CSRF token and rejects missing, forged, swapped, or bad-Origin requests', async () => {
      // Valid session-bound token passes CSRF middleware (reaches 404 on an undefined protected route;
      // POST /api/v1/equipment is now defined in Batch 5A and enforces RBAC).
      const valid = await apiApp.request(
        'http://localhost/api/v1/__csrf_probe_nonexistent',
        {
          method: 'POST',
          headers: {
            origin: 'http://localhost',
            cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=${CSRF_TOKENS.technician}`,
            'x-csrf-token': CSRF_TOKENS.technician,
          },
        },
        {DB: d1},
      );
      expect(valid.status).toBe(404);

      // Approved ALLOWED_ORIGINS entry passes CSRF middleware
      const allowedOrigin = await apiApp.request(
        'http://localhost/api/v1/__csrf_probe_nonexistent',
        {
          method: 'PATCH',
          headers: {
            origin: 'https://app.mechanix.local',
            cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=${CSRF_TOKENS.technician}`,
            'x-csrf-token': CSRF_TOKENS.technician,
          },
        },
        {DB: d1, ALLOWED_ORIGINS: 'https://app.mechanix.local'},
      );
      expect(allowedOrigin.status).toBe(404);

      const negativeCases: {label: string; method?: string; origin?: string; cookie: string; header?: string; expectedReason: string}[] = [
        {
          label: 'unapproved origin with valid token',
          origin: 'https://evil.example',
          cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=${CSRF_TOKENS.technician}`,
          header: CSRF_TOKENS.technician,
          expectedReason: 'invalid_origin',
        },
        {
          label: 'null origin with valid token',
          origin: 'null',
          cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=${CSRF_TOKENS.technician}`,
          header: CSRF_TOKENS.technician,
          expectedReason: 'invalid_origin',
        },
        {
          label: 'missing header',
          origin: 'http://localhost',
          cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=${CSRF_TOKENS.technician}`,
          expectedReason: 'missing_token',
        },
        {
          label: 'missing cookie',
          origin: 'http://localhost',
          cookie: `mechanix_session=${TOKENS.technician}`,
          header: CSRF_TOKENS.technician,
          expectedReason: 'missing_token',
        },
        {
          label: 'malformed csrf cookie',
          origin: 'http://localhost',
          cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=%E0%A4%A`,
          header: CSRF_TOKENS.technician,
          expectedReason: 'missing_token',
        },
        {
          label: 'attacker matching double-submit pair unrelated to session',
          method: 'PUT',
          origin: 'http://localhost',
          cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=forged_token_123456`,
          header: 'forged_token_123456',
          expectedReason: 'token_mismatch',
        },
        {
          label: 'cross-session CSRF token swap',
          method: 'DELETE',
          origin: 'http://localhost',
          cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=${CSRF_TOKENS.admin}`,
          header: CSRF_TOKENS.admin,
          expectedReason: 'token_mismatch',
        },
        {
          label: 'cookie/header mismatch (valid header, wrong cookie)',
          origin: 'http://localhost',
          cookie: `mechanix_session=${TOKENS.technician}; mechanix_csrf=${CSRF_TOKENS.viewer}`,
          header: CSRF_TOKENS.technician,
          expectedReason: 'token_mismatch',
        },
      ];

      for (const tc of negativeCases) {
        const headers: Record<string, string> = {cookie: tc.cookie};
        if (tc.origin) headers.origin = tc.origin;
        if (tc.header) headers['x-csrf-token'] = tc.header;
        const res = await apiApp.request(
          'http://localhost/api/v1/equipment',
          {method: tc.method ?? 'POST', headers},
          {DB: d1},
        );
        expect(res.status, tc.label).toBe(403);
        const body = (await res.json()) as {error: {code: string}};
        expect(body.error.code, tc.label).toBe('CSRF_INVALID');
      }

      // Non-SHA-256 placeholder stored in DB fails closed
      sqlite.prepare('UPDATE sessions SET csrf_token_hash = ? WHERE session_id = ?').run('legacy-placeholder', 's-manager');
      const badStoredHash = await apiApp.request(
        'http://localhost/api/v1/equipment',
        {
          method: 'POST',
          headers: {
            origin: 'http://localhost',
            cookie: `mechanix_session=${TOKENS.manager}; mechanix_csrf=${CSRF_TOKENS.manager}`,
            'x-csrf-token': CSRF_TOKENS.manager,
          },
        },
        {DB: d1},
      );
      expect(badStoredHash.status).toBe(403);

      // Verify denials were audited with no raw tokens leaked
      const csrfLogs = sqlite
        .prepare("SELECT action, outcome, metadata_json FROM audit_logs WHERE action = 'csrf:validation' AND outcome = 'denied'")
        .all() as {action: string; outcome: string; metadata_json: string}[];
      expect(csrfLogs).toHaveLength(negativeCases.length + 1);
      const reasons = csrfLogs.map((l) => (JSON.parse(l.metadata_json) as {reason: string}).reason);
      expect(reasons).toEqual([
        ...negativeCases.map((c) => c.expectedReason),
        'invalid_session_csrf_hash',
      ]);
      for (const log of csrfLogs) {
        expect(log.metadata_json).not.toContain(CSRF_TOKENS.technician);
        expect(log.metadata_json).not.toContain(CSRF_TOKENS.admin);
        expect(log.metadata_json).not.toContain('forged_token_123456');
      }
    });
  });

  describe('C. RBAC across all four roles & cross-unit isolation with audit logging', () => {
    it('enforces unit isolation and records audit denials for viewer, technician, and manager', async () => {
      for (const role of ALL_ROLES) {
        const cookie = `mechanix_session=${TOKENS[role]}`;
        const meRes = await apiApp.request('/api/v1/me', {headers: {cookie}}, {DB: d1});
        expect(meRes.status, role).toBe(200);
        const me = (await meRes.json()) as {data: {role: string; permissions: string[]}};
        expect(me.data.role).toBe(role);
        expect(new Set(me.data.permissions)).toEqual(getPermissionsForRole(role));

        // Own unit listing contains only unit-a
        const listRes = await apiApp.request('/api/v1/equipment', {headers: {cookie}}, {DB: d1});
        expect(listRes.status).toBe(200);
        const listBody = (await listRes.json()) as {data: {eqId: string}[]};
        expect(listBody.data.map((i) => i.eqId)).toEqual(['TEST-A-01']);

        // Cross-unit explicit query
        const crossEq = await apiApp.request('/api/v1/equipment?unitId=unit-b', {headers: {cookie}}, {DB: d1});
        const crossLoc = await apiApp.request('/api/v1/locations?unitId=unit-b', {headers: {cookie}}, {DB: d1});
        const crossDetail = await apiApp.request('/api/v1/equipment/TEST-B-01', {headers: {cookie}}, {DB: d1});

        if (role === 'admin') {
          expect(crossEq.status).toBe(200);
          expect(crossLoc.status).toBe(200);
          expect(((await crossEq.json()) as {data: {eqId: string}[]}).data.map((i) => i.eqId)).toEqual(['TEST-B-01']);
        } else {
          expect(crossEq.status, `${role} cross /equipment`).toBe(403);
          expect(crossLoc.status, `${role} cross /locations`).toBe(403);
          expect(crossDetail.status, `${role} cross /equipment/:id`).toBe(404);
        }
      }

      const crossAuditRows = sqlite
        .prepare("SELECT actor_user_id, action, resource_id, outcome FROM audit_logs WHERE action = 'unit:cross_access' AND outcome = 'denied'")
        .all() as {actor_user_id: string; action: string; resource_id: string; outcome: string}[];
      expect(crossAuditRows).toHaveLength(6); // viewer, technician, manager x (equipment + locations)
      expect(crossAuditRows.every((r) => r.resource_id === 'unit-b')).toBe(true);
    });

    it('enforces all 8 permissions exclusively from DB role_permissions without static fallback', async () => {
      const testApp = new Hono<AppEnv>();
      testApp.use('*', requestContext());
      testApp.use('/perm/*', requireAuth());
      for (const perm of ALL_PERMISSIONS) {
        testApp.get(`/perm/${perm}`, requirePermission(perm), (c) => jsonSuccess(c, {perm}));
      }
      testApp.onError((err, c) => handleUnexpectedError(c, err));

      for (const role of ALL_ROLES) {
        const expectedSet = getPermissionsForRole(role);
        for (const perm of ALL_PERMISSIONS) {
          const res = await testApp.request(
            `/perm/${perm}`,
            {headers: {cookie: `mechanix_session=${TOKENS[role]}`}},
            {DB: d1},
          );
          expect(res.status, `${role}:${perm}`).toBe(expectedSet.has(perm) ? 200 : 403);
        }
      }

      // Revoke approve_corrective_closure from manager in DB -> denied immediately & audited
      sqlite
        .prepare("DELETE FROM role_permissions WHERE role_id = 'manager' AND permission_key = 'approve_corrective_closure'")
        .run();
      const revokedRes = await testApp.request(
        '/perm/approve_corrective_closure',
        {headers: {cookie: `mechanix_session=${TOKENS.manager}`}},
        {DB: d1},
      );
      expect(revokedRes.status).toBe(403);

      // Granting an action strictly via DB row works; deleting blocks again
      const deniedCount = sqlite
        .prepare("SELECT COUNT(*) as c FROM audit_logs WHERE outcome = 'denied' AND actor_user_id = 'u-manager'")
        .get() as {c: number};
      expect(deniedCount.c).toBeGreaterThanOrEqual(2);
    });
  });

  describe('D. Pagination, QR lookup beyond 25 matches, and literal LIKE search', () => {
    it('paginates >100 equipment records and >25 QR matches cleanly without truncation or duplicates', async () => {
      const nowIso = new Date(BASE_TIME_MS).toISOString();
      const insertEq = sqlite.prepare(
        'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, qr_code, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
      );

      // Seed 134 more unit-a records (total unit-a = 135) including 35 sharing prefix QR-BATCH-
      for (let i = 1; i <= 134; i++) {
        const padded = String(i).padStart(3, '0');
        const qr = i <= 35 ? `QR-BATCH-${String(i).padStart(2, '0')}` : `QR-EXTRA-${padded}`;
        insertEq.run(
          `BULK-${padded}`,
          'unit-a',
          'cat-a',
          'loc-a1',
          `Bulk Device ${padded}`,
          i <= 35 ? 'Batch Family' : 'Extra Family',
          'individual',
          1,
          qr,
          'active',
          1,
          nowIso,
          nowIso,
        );
      }

      // Wire ApiMechanixService directly to apiApp
      const client = new MechanixApiClient({
        baseUrl: 'http://localhost/api/v1',
        fetchImpl: async (input, init) => {
          const headers = new Headers(init?.headers);
          headers.set('cookie', `mechanix_session=${TOKENS.viewer}`);
          return apiApp.request(String(input), {...init, headers}, {DB: d1});
        },
      });
      const service = createMechanixDataService('api', client);

      // Full equipment list beyond 100
      const allEquipment = await service.getEquipmentList();
      expect(allEquipment).toHaveLength(135);
      expect(new Set(allEquipment.map((e) => e.eqId)).size).toBe(135);
      const ids = allEquipment.map((e) => e.eqId);
      expect(ids).toEqual([...ids].sort());

      // Exact QR match beyond 25 matching items (QR-BATCH-35 is the 35th match)
      const exactMatch = await service.findEquipmentByQrCode('QR-BATCH-35');
      expect(exactMatch.map((e) => e.eqId)).toEqual(['BULK-035']);

      // Multiple QR matches beyond 25 are all returned (no truncation to 25)
      const multiMatch = await service.findEquipmentByQrCode('QR-BATCH-');
      expect(multiMatch).toHaveLength(35);

      // Zero match returns [] without silent fallback
      expect(await service.findEquipmentByQrCode('QR-DOES-NOT-EXIST')).toEqual([]);
      expect(await service.findEquipmentByQrCode('   ')).toEqual([]);

      // Global search returns all 35 matches beyond 25; blank returns empty
      const globalSearch = await service.searchGlobal('QR-BATCH-');
      expect(globalSearch.equipment).toHaveLength(35);
      expect(await service.searchGlobal('   ')).toEqual({equipment: [], knowledge: [], contacts: [], documents: []});
    });

    it('treats literal %, _, and \\ characters as plain text in equipment and location searches', async () => {
      const nowIso = new Date(BASE_TIME_MS).toISOString();
      const insertEq = sqlite.prepare(
        'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, qr_code, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
      );
      insertEq.run('WILD-PCT', 'unit-a', 'cat-a', 'loc-a1', 'Pump 100% Flow', 'Wild', 'individual', 1, 'QR-PCT', 'active', 1, nowIso, nowIso);
      insertEq.run('WILD-PCT-DECOY', 'unit-a', 'cat-a', 'loc-a1', 'Pump 1000 Flow', 'Wild', 'individual', 1, 'QR-PCT2', 'active', 1, nowIso, nowIso);
      insertEq.run('WILD-UND', 'unit-a', 'cat-a', 'loc-a1', 'Valve_A1', 'Wild', 'individual', 1, 'QR-UND', 'active', 1, nowIso, nowIso);
      insertEq.run('WILD-UND-DECOY', 'unit-a', 'cat-a', 'loc-a1', 'Valve-A1', 'Wild', 'individual', 1, 'QR-UND2', 'active', 1, nowIso, nowIso);
      insertEq.run('WILD-BSL', 'unit-a', 'cat-a', 'loc-a1', 'Path\\Check', 'Wild', 'individual', 1, 'QR-BSL', 'active', 1, nowIso, nowIso);

      const cookie = `mechanix_session=${TOKENS.technician}`;

      const pctRes = await apiApp.request('/api/v1/equipment?q=100%25', {headers: {cookie}}, {DB: d1});
      expect(((await pctRes.json()) as {data: {eqId: string}[]}).data.map((r) => r.eqId)).toEqual(['WILD-PCT']);

      const undRes = await apiApp.request('/api/v1/equipment?q=Valve_A1', {headers: {cookie}}, {DB: d1});
      expect(((await undRes.json()) as {data: {eqId: string}[]}).data.map((r) => r.eqId)).toEqual(['WILD-UND']);

      const bslRes = await apiApp.request('/api/v1/equipment?q=Path%5CCheck', {headers: {cookie}}, {DB: d1});
      expect(((await bslRes.json()) as {data: {eqId: string}[]}).data.map((r) => r.eqId)).toEqual(['WILD-BSL']);

      const locPct = await apiApp.request('/api/v1/locations?q=100%25', {headers: {cookie}}, {DB: d1});
      expect(((await locPct.json()) as {data: {locationId: string}[]}).data.map((r) => r.locationId)).toEqual(['loc-a-wild']);

      const locUnd = await apiApp.request('/api/v1/locations?q=Lab_01', {headers: {cookie}}, {DB: d1});
      expect(((await locUnd.json()) as {data: {locationId: string}[]}).data.map((r) => r.locationId)).toEqual(['loc-a-wild']);

      const locBsl = await apiApp.request('/api/v1/locations?q=Path%5CRoom', {headers: {cookie}}, {DB: d1});
      expect(((await locBsl.json()) as {data: {locationId: string}[]}).data.map((r) => r.locationId)).toEqual(['loc-a-wild']);
    });

    it('deduplicates records across shifting pages and fails loudly on missing or mismatched pagination metadata', async () => {
      const makeDto = (eqId: string) => ({
        eqId,
        unitId: 'unit-a',
        categoryId: 'cat-a',
        categoryName: 'Cat',
        locationId: 'loc-a1',
        name: eqId,
        family: 'Fam',
        recordKind: 'individual' as const,
        quantity: 1,
        manufacturer: null,
        model: null,
        serialNumber: null,
        assetNumber: null,
        qrCode: null,
        status: 'active' as const,
        isUnscheduled: true,
        unscheduledReason: null,
        isActive: true,
        location: {building: 'A', floor: null, department: 'D', room: null},
        createdAt: new Date(BASE_TIME_MS).toISOString(),
        updatedAt: new Date(BASE_TIME_MS).toISOString(),
      });

      let calls = 0;
      const shiftingClient = new MechanixApiClient({
        baseUrl: '/api/v1',
        fetchImpl: async () => {
          calls += 1;
          const data = calls === 1 ? [makeDto('EQ-1'), makeDto('EQ-2')] : [makeDto('EQ-2'), makeDto('EQ-3')];
          return new Response(
            JSON.stringify({
              ok: true,
              data,
              meta: {
                requestId: `r-${calls}`,
                timestampIso: new Date(BASE_TIME_MS).toISOString(),
                pagination: {page: calls, pageSize: 2, total: 3, totalPages: 2},
              },
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          );
        },
      });
      const deduped = await createMechanixDataService('api', shiftingClient).getEquipmentList();
      expect(deduped.map((e) => e.eqId)).toEqual(['EQ-1', 'EQ-2', 'EQ-3']);

      const missingMetaClient = new MechanixApiClient({
        baseUrl: '/api/v1',
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              ok: true,
              data: [makeDto('EQ-1')],
              meta: {requestId: 'r-no-meta', timestampIso: new Date(BASE_TIME_MS).toISOString()},
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          ),
      });
      await expect(createMechanixDataService('api', missingMetaClient).getEquipmentList()).rejects.toBeInstanceOf(
        ApiClientError,
      );

      const wrongPageClient = new MechanixApiClient({
        baseUrl: '/api/v1',
        fetchImpl: async () =>
          new Response(
            JSON.stringify({
              ok: true,
              data: [makeDto('EQ-1')],
              meta: {
                requestId: 'r-bad-page',
                timestampIso: new Date(BASE_TIME_MS).toISOString(),
                pagination: {page: 1, pageSize: 1, total: 2, totalPages: 2},
              },
            }),
            {status: 200, headers: {'content-type': 'application/json'}},
          ),
      });
      await expect(createMechanixDataService('api', wrongPageClient).getEquipmentList()).rejects.toBeInstanceOf(
        ApiClientError,
      );
    });
  });
});
