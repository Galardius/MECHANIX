// @vitest-environment node
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync, type SQLInputValue} from 'node:sqlite';
import type {D1Database} from '@cloudflare/workers-types';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {setClockProvider} from '../../shared/domain/clock';
import {getPermissionsForRole} from '../../shared/domain/permissions';
import type {UserRole} from '../../shared/types/domain';
import type {IdentityProvider} from '../../server/auth/identityProvider';
import {
  D1SessionResolver,
  DEFAULT_SESSION_ABSOLUTE_TIMEOUT_MS,
  DEFAULT_SESSION_IDLE_TIMEOUT_MS,
  generateOpaqueToken,
  hashOpaqueToken,
} from '../../server/auth/session';
import {createTestIdentityProvider} from '../../server/auth/testIdentityProvider';
import {createDatabase} from '../../server/db/client';
import {ApiError} from '../../server/errors';
import {apiApp} from '../../server/index';
import {D1AuditRepository} from '../../server/repositories/auditRepository';
import {D1SessionRepository} from '../../server/repositories/sessionRepository';
import {AuditService} from '../../server/services/auditService';
import {AuthService} from '../../server/services/authService';

const BASE_TIME_MS = Date.parse('2026-12-27T12:00:00.000Z');
const ALL_ROLES: readonly UserRole[] = ['viewer', 'technician', 'manager', 'admin'];
const SYNTHETIC_SECRETS: Record<string, string> = {
  viewer: 'synth_secret_viewer_only_0001',
  technician: 'synth_secret_tech_only_0002',
  manager: 'synth_secret_manager_only_0003',
  admin: 'synth_secret_admin_only_0004',
  unmapped: 'synth_secret_unmapped_only_0005',
};

function createTransactionalSqliteD1Adapter(sqlite: DatabaseSync): D1Database {
  function bindValues(values: unknown[]): SQLInputValue[] {
    return values.map((v) => {
      if (v === undefined || v === null) return null;
      if (typeof v === 'boolean') return v ? 1 : 0;
      if (typeof v === 'string' || typeof v === 'number' || typeof v === 'bigint') return v;
      if (v instanceof Uint8Array) return v;
      return String(v);
    });
  }

  function makeStatement(sqlText: string, params: unknown[] = []) {
    return {
      bind(...nextParams: unknown[]) {
        return makeStatement(sqlText, nextParams);
      },
      async all<T = Record<string, unknown>>() {
        const stmt = sqlite.prepare(sqlText);
        const results = stmt.all(...bindValues(params)) as T[];
        return {results, success: true, meta: {}};
      },
      async raw<T = unknown[]>() {
        const stmt = sqlite.prepare(sqlText);
        stmt.setReturnArrays(true);
        return stmt.all(...bindValues(params)) as unknown as T[];
      },
      async first<T = Record<string, unknown>>(col?: string) {
        const stmt = sqlite.prepare(sqlText);
        const row = stmt.get(...bindValues(params)) as Record<string, unknown> | undefined;
        if (!row) return null;
        return (col !== undefined ? row[col] : row) as T;
      },
      async run() {
        const stmt = sqlite.prepare(sqlText);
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
    prepare(sqlText: string) {
      return makeStatement(sqlText);
    },
    async batch(statements: {all: () => Promise<unknown>}[]) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const out = [];
        for (const s of statements) {
          out.push(await s.all());
        }
        sqlite.exec('COMMIT');
        return out;
      } catch (err) {
        sqlite.exec('ROLLBACK');
        throw err;
      }
    },
    async exec(sqlText: string) {
      sqlite.exec(sqlText);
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

describe('Milestone 1.7 — Provider-Independent Authentication Foundation', () => {
  let sqlite: DatabaseSync;
  let d1: D1Database;
  let currentNowMs: number;
  let provider: IdentityProvider;
  let authService: AuthService;

  beforeEach(async () => {
    currentNowMs = BASE_TIME_MS;
    setClockProvider(() => new Date(currentNowMs));
    sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON;');
    applyLocalMigrations(sqlite);
    d1 = createTransactionalSqliteD1Adapter(sqlite);

    const nowIso = new Date(BASE_TIME_MS).toISOString();
    sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-a', 'Unit A', 'UA', nowIso, nowIso);
    sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-b', 'Unit B', 'UB', nowIso, nowIso);
    sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 0, ?, ?)').run('unit-disabled', 'Unit Off', 'UD', nowIso, nowIso);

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
        .run(
          `u-${role}`,
          'unit-a',
          role,
          `user_${role}`,
          roleLabels[role],
          null,
          null,
          null,
          nowIso,
          nowIso,
        );
    }

    for (const role of ALL_ROLES) {
      sqlite
        .prepare('INSERT INTO user_identities VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
        .run(
          `id-synth-${role}`,
          `u-${role}`,
          'test-synthetic',
          'https://test-idp.mechanix.local',
          `idp-sub-${role}`,
          'u-admin',
          nowIso,
          nowIso,
        );
      if (role === 'technician') {
        sqlite
          .prepare('INSERT INTO user_identities VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
          .run(
            'id-oidc-stub-tech',
            `u-${role}`,
            'oidc-stub',
            'https://oidc-stub.mechanix.local',
            `idp-sub-${role}`,
            'u-admin',
            nowIso,
            nowIso,
          );
      }
    }

    provider = createTestIdentityProvider({
      appEnv: 'test',
      identities: [
        ...ALL_ROLES.map((role) => ({
          identitySubject: `idp-sub-${role}`,
          username: `user_${role}`,
          syntheticSecretHash: '',
        })),
        {
          identitySubject: 'idp-sub-unmapped',
          username: 'user_unmapped',
          syntheticSecretHash: '',
        },
      ],
    });
    // Build provider with genuine SHA-256 hashes of synthetic test secrets
    provider = createTestIdentityProvider({
      appEnv: 'test',
      identities: await Promise.all([
        ...ALL_ROLES.map(async (role) => ({
          identitySubject: `idp-sub-${role}`,
          username: `user_${role}`,
          syntheticSecretHash: await hashOpaqueToken(SYNTHETIC_SECRETS[role]),
        })),
        (async () => ({
          identitySubject: 'idp-sub-unmapped',
          username: 'user_unmapped',
          syntheticSecretHash: await hashOpaqueToken(SYNTHETIC_SECRETS.unmapped),
        }))(),
      ]),
    });

    const db = createDatabase(d1);
    authService = new AuthService(
      new D1SessionRepository(db),
      new D1SessionResolver(db),
      new AuditService(new D1AuditRepository(db)),
      {appEnv: 'test'},
    );
  });

  afterEach(() => {
    sqlite.close();
    setClockProvider(null);
  });

  it('refuses to instantiate or invoke the test identity provider outside appEnv="test"', async () => {
    for (const env of ['development', 'staging', 'production'] as const) {
      expect(() =>
        createTestIdentityProvider({appEnv: env, identities: []}),
      ).toThrow(/strictly forbidden/i);

      const db = createDatabase(d1);
      const nonTestAuth = new AuthService(
        new D1SessionRepository(db),
        new D1SessionResolver(db),
        new AuditService(new D1AuditRepository(db)),
        {appEnv: env},
      );
      await expect(
        nonTestAuth.authenticateWithProvider({
          requestId: `req-forbid-${env}`,
          provider,
          credentials: {username: 'user_admin', secret: SYNTHETIC_SECRETS.admin},
        }),
      ).rejects.toMatchObject({status: 403, code: 'FORBIDDEN'});
    }

    // Also assert public runtime routes never expose testIdentityProvider or a public login endpoint
    const serverIndex = readFileSync(path.resolve('server/index.ts'), 'utf8');
    const v1Routes = readFileSync(path.resolve('server/routes/v1.ts'), 'utf8');
    expect(serverIndex).not.toContain('testIdentityProvider');
    expect(v1Routes).not.toContain('testIdentityProvider');
    const loginProbe = await apiApp.request('/api/v1/auth/login', {method: 'POST'}, {DB: d1});
    expect(loginProbe.status).toBe(401);
  });

  it('generates CSPRNG opaque tokens and sets Secure/HttpOnly/SameSite cookies by default in staging/production', async () => {
    const t1 = generateOpaqueToken(32);
    const t2 = generateOpaqueToken(32);
    expect(t1).not.toBe(t2);
    expect(t1.length).toBeGreaterThanOrEqual(40);
    expect(() => generateOpaqueToken(8)).toThrow(RangeError);

    const db = createDatabase(d1);
    const prodAuth = new AuthService(
      new D1SessionRepository(db),
      new D1SessionResolver(db),
      new AuditService(new D1AuditRepository(db)),
      {appEnv: 'production'},
    );

    const oidcStub: IdentityProvider = {
      providerId: 'oidc-stub',
      issuer: 'https://oidc-stub.mechanix.local',
      kind: 'oidc',
      verifyCredentials: async () => ({ok: false, reason: 'invalid_credentials'}),
      authenticate: async (req) =>
        req.assertion === 'valid-oidc-code'
          ? {
              ok: true,
              identitySubject: 'idp-sub-technician',
              username: 'user_technician',
              providerId: 'oidc-stub',
              issuer: 'https://oidc-stub.mechanix.local',
            }
          : {ok: false, reason: 'invalid_credentials'},
    };

    const issued = await prodAuth.authenticateWithProvider({
      requestId: 'req-prod-cookie',
      provider: oidcStub,
      credentials: {assertion: 'valid-oidc-code'},
    });
    expect(issued.cookies.sessionCookie).toContain('HttpOnly');
    expect(issued.cookies.sessionCookie).toContain('SameSite=Lax');
    expect(issued.cookies.sessionCookie).toContain('Secure');
    expect(issued.cookies.csrfCookie).toContain('SameSite=Lax');
    expect(issued.cookies.csrfCookie).toContain('Secure');
    expect(issued.cookies.csrfCookie).not.toContain('HttpOnly');

    const logoutRes = await prodAuth.logout({
      requestId: 'req-prod-logout',
      rawSessionToken: issued.rawSessionToken,
    });
    expect(logoutRes.revoked).toBe(true);
    expect(logoutRes.clearCookies[0]).toContain('Max-Age=0');
    expect(logoutRes.clearCookies[0]).toContain('HttpOnly');
    expect(logoutRes.clearCookies[0]).toContain('Secure');
    expect(logoutRes.clearCookies[1]).toContain('Max-Age=0');
    expect(logoutRes.clearCookies[1]).toContain('Secure');
  });

  it('authenticates all four roles from DB permissions, rotates prior sessions, works with apiApp CSRF, and never persists raw secrets', async () => {
    for (const role of ALL_ROLES) {
      const issued = await authService.authenticateWithProvider({
        requestId: `req-login-${role}`,
        provider,
        credentials: {username: `user_${role}`, secret: SYNTHETIC_SECRETS[role]},
      });

      expect(issued.principal.role).toBe(role);
      expect(issued.principal.unitId).toBe('unit-a');
      expect(new Set(issued.principal.permissions)).toEqual(getPermissionsForRole(role));
      expect(issued.expiresAt).toBe(new Date(BASE_TIME_MS + DEFAULT_SESSION_ABSOLUTE_TIMEOUT_MS).toISOString());
      expect(issued.idleExpiresAt).toBe(new Date(BASE_TIME_MS + DEFAULT_SESSION_IDLE_TIMEOUT_MS).toISOString());

      // DB stores hashes only, never raw session or CSRF token
      const row = sqlite
        .prepare('SELECT token_hash, csrf_token_hash FROM sessions WHERE session_id = ?')
        .get(issued.sessionId) as {token_hash: string; csrf_token_hash: string};
      expect(row.token_hash).toBe(await hashOpaqueToken(issued.rawSessionToken));
      expect(row.csrf_token_hash).toBe(await hashOpaqueToken(issued.rawCsrfToken));
      expect(row.token_hash).not.toBe(issued.rawSessionToken);
      expect(row.csrf_token_hash).not.toBe(issued.rawCsrfToken);

      // Works seamlessly with apiApp /api/v1/me and session-bound CSRF validation
      const cookieHeader = `mechanix_session=${issued.rawSessionToken}; mechanix_csrf=${issued.rawCsrfToken}`;
      const meRes = await apiApp.request('/api/v1/me', {headers: {cookie: cookieHeader}}, {DB: d1});
      expect(meRes.status).toBe(200);

      // Use an undefined protected route to verify auth + CSRF pass-through (POST /equipment now enforces RBAC).
      const csrfOk = await apiApp.request(
        'http://localhost/api/v1/__csrf_probe_nonexistent',
        {
          method: 'POST',
          headers: {origin: 'http://localhost', cookie: cookieHeader, 'x-csrf-token': issued.rawCsrfToken},
        },
        {DB: d1},
      );
      expect(csrfOk.status).toBe(404); // passed auth + CSRF

      const csrfBad = await apiApp.request(
        'http://localhost/api/v1/__csrf_probe_nonexistent',
        {
          method: 'POST',
          headers: {origin: 'http://localhost', cookie: cookieHeader, 'x-csrf-token': 'forged-value'},
        },
        {DB: d1},
      );
      expect(csrfBad.status).toBe(403);

      // Session fixation prevention: re-authenticating with prior token rotates atomically
      const rotated = await authService.authenticateWithProvider({
        requestId: `req-rotate-${role}`,
        provider,
        credentials: {username: `user_${role}`, secret: SYNTHETIC_SECRETS[role]},
        previousRawSessionToken: issued.rawSessionToken,
      });
      expect(rotated.rotatedFromSessionId).toBe(issued.sessionId);
      expect(rotated.rawSessionToken).not.toBe(issued.rawSessionToken);
      expect(rotated.rawCsrfToken).not.toBe(issued.rawCsrfToken);
      expect(await authService.resolveCurrentSession(issued.rawSessionToken)).toBeNull();
      expect((await authService.resolveCurrentSession(rotated.rawSessionToken))?.principal.sessionId).toBe(
        rotated.sessionId,
      );

      // Verify no raw secrets or tokens leaked into audit_logs
      const auditDump = JSON.stringify(sqlite.prepare('SELECT * FROM audit_logs').all());
      expect(auditDump).not.toContain(SYNTHETIC_SECRETS[role]);
      expect(auditDump).not.toContain(issued.rawSessionToken);
      expect(auditDump).not.toContain(issued.rawCsrfToken);
      expect(auditDump).not.toContain(rotated.rawSessionToken);
      expect(auditDump).not.toContain(rotated.rawCsrfToken);
    }
  });

  it('rejects invalid credentials, unmapped identities (no auto-provisioning), disabled entities, and provider errors loudly', async () => {
    // Wrong secret
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-bad-secret',
        provider,
        credentials: {username: 'user_viewer', secret: 'wrong-secret-value'},
      }),
    ).rejects.toMatchObject({status: 401, code: 'UNAUTHORIZED'});

    // Unmapped identity -> denied, NO user row created automatically
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-unmapped',
        provider,
        credentials: {username: 'user_unmapped', secret: SYNTHETIC_SECRETS.unmapped},
      }),
    ).rejects.toMatchObject({status: 401, code: 'UNAUTHORIZED'});
    const userCount = (sqlite.prepare('SELECT COUNT(*) as c FROM users').get() as {c: number}).c;
    expect(userCount).toBe(4);

    // Disabled user / role / unit
    sqlite.prepare("UPDATE users SET is_active = 0 WHERE user_id = 'u-viewer'").run();
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-user-disabled',
        provider,
        credentials: {username: 'user_viewer', secret: SYNTHETIC_SECRETS.viewer},
      }),
    ).rejects.toMatchObject({status: 401});
    sqlite.prepare("UPDATE users SET is_active = 1 WHERE user_id = 'u-viewer'").run();

    sqlite.prepare("UPDATE roles SET is_active = 0 WHERE role_id = 'viewer'").run();
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-role-disabled',
        provider,
        credentials: {username: 'user_viewer', secret: SYNTHETIC_SECRETS.viewer},
      }),
    ).rejects.toMatchObject({status: 401});
    sqlite.prepare("UPDATE roles SET is_active = 1 WHERE role_id = 'viewer'").run();

    sqlite.prepare("UPDATE units SET is_active = 0 WHERE unit_id = 'unit-a'").run();
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-unit-disabled',
        provider,
        credentials: {username: 'user_viewer', secret: SYNTHETIC_SECRETS.viewer},
      }),
    ).rejects.toMatchObject({status: 401});
    sqlite.prepare("UPDATE units SET is_active = 1 WHERE unit_id = 'unit-a'").run();

    // Unavailable provider & throwing provider fail loudly with 503 (never fallback to demo/bypass)
    const unavailableProvider = createTestIdentityProvider({
      appEnv: 'test',
      identities: [],
      simulateUnavailable: true,
    });
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-prov-down',
        provider: unavailableProvider,
        credentials: {username: 'user_admin', secret: SYNTHETIC_SECRETS.admin},
      }),
    ).rejects.toMatchObject({status: 503});

    const throwingProvider: IdentityProvider = {
      providerId: 'throwing-idp',
      kind: 'oidc',
      verifyCredentials: async () => {
        throw new Error('upstream timeout');
      },
    };
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-prov-throw',
        provider: throwingProvider,
        credentials: {username: 'user_admin', secret: SYNTHETIC_SECRETS.admin},
      }),
    ).rejects.toMatchObject({status: 503});

    const errorLogs = sqlite
      .prepare("SELECT action, outcome, metadata_json FROM audit_logs WHERE action = 'auth:login' AND outcome IN ('denied', 'error')")
      .all() as {action: string; outcome: string; metadata_json: string}[];
    expect(errorLogs.length).toBeGreaterThanOrEqual(7);
  });

  it('handles logout, single/all revocation, and atomic user deactivation, unit reassignment, and role change preserving history', async () => {
    const adminSession = await authService.authenticateWithProvider({
      requestId: 'req-admin-in',
      provider,
      credentials: {username: 'user_admin', secret: SYNTHETIC_SECRETS.admin},
    });
    const managerSession = await authService.authenticateWithProvider({
      requestId: 'req-mgr-in',
      provider,
      credentials: {username: 'user_manager', secret: SYNTHETIC_SECRETS.manager},
    });
    const techS1 = await authService.authenticateWithProvider({
      requestId: 'req-tech-1',
      provider,
      credentials: {username: 'user_technician', secret: SYNTHETIC_SECRETS.technician},
    });
    const techS2 = await authService.authenticateWithProvider({
      requestId: 'req-tech-2',
      provider,
      credentials: {username: 'user_technician', secret: SYNTHETIC_SECRETS.technician},
    });

    // Manager lacks manage_users_and_base_data -> cannot revoke/deactivate/reassign/change role
    await expect(
      authService.revokeSession({
        requestId: 'req-mgr-revoke',
        actor: managerSession.principal,
        targetSessionId: techS1.sessionId,
      }),
    ).rejects.toBeInstanceOf(ApiError);
    await expect(
      authService.reassignUserUnit({
        requestId: 'req-mgr-reassign',
        actor: managerSession.principal,
        targetUserId: 'u-technician',
        newUnitId: 'unit-b',
      }),
    ).rejects.toMatchObject({status: 403});

    // Revoke single session (admin) & idempotent logout
    expect(
      (
        await authService.revokeSession({
          requestId: 'req-adm-revoke-1',
          actor: adminSession.principal,
          targetSessionId: techS1.sessionId,
        })
      ).revoked,
    ).toBe(true);
    expect(await authService.resolveCurrentSession(techS1.rawSessionToken)).toBeNull();
    expect(await authService.resolveCurrentSession(techS2.rawSessionToken)).not.toBeNull();

    const logoutAgain = await authService.logout({
      requestId: 'req-logout-repeat',
      rawSessionToken: techS1.rawSessionToken,
    });
    expect(logoutAgain.revoked).toBe(false);

    // Role change revokes remaining active sessions atomically; new login reflects new DB role permissions
    const roleChanged = await authService.changeUserRole({
      requestId: 'req-role-chg',
      actor: adminSession.principal,
      targetUserId: 'u-technician',
      newRoleId: 'viewer',
    });
    expect(roleChanged.revokedCount).toBe(1);
    expect(await authService.resolveCurrentSession(techS2.rawSessionToken)).toBeNull();

    const techAsViewer = await authService.authenticateWithProvider({
      requestId: 'req-tech-relogin-viewer',
      provider,
      credentials: {username: 'user_technician', secret: SYNTHETIC_SECRETS.technician},
    });
    expect(techAsViewer.principal.role).toBe('viewer');
    expect(new Set(techAsViewer.principal.permissions)).toEqual(getPermissionsForRole('viewer'));

    // Unit reassignment rejects disabled target unit, succeeds on active unit-b, preserves historical sessions.unit_id
    await expect(
      authService.reassignUserUnit({
        requestId: 'req-reassign-disabled',
        actor: adminSession.principal,
        targetUserId: 'u-technician',
        newUnitId: 'unit-disabled',
      }),
    ).rejects.toMatchObject({status: 400});

    const reassigned = await authService.reassignUserUnit({
      requestId: 'req-reassign-ok',
      actor: adminSession.principal,
      targetUserId: 'u-technician',
      newUnitId: 'unit-b',
    });
    expect(reassigned.revokedCount).toBe(1);
    expect(await authService.resolveCurrentSession(techAsViewer.rawSessionToken)).toBeNull();

    const historicalSession = sqlite
      .prepare('SELECT unit_id, revoked_at FROM sessions WHERE session_id = ?')
      .get(techAsViewer.sessionId) as {unit_id: string; revoked_at: string | null};
    expect(historicalSession.unit_id).toBe('unit-a'); // historical row untouched!
    expect(historicalSession.revoked_at).not.toBeNull();

    const techInUnitB = await authService.authenticateWithProvider({
      requestId: 'req-tech-in-b',
      provider,
      credentials: {username: 'user_technician', secret: SYNTHETIC_SECRETS.technician},
    });
    expect(techInUnitB.principal.unitId).toBe('unit-b');

    // User deactivation atomically disables user and revokes all active sessions while preserving audit history
    const deactivated = await authService.deactivateUser({
      requestId: 'req-deact',
      actor: adminSession.principal,
      targetUserId: 'u-technician',
    });
    expect(deactivated.revokedCount).toBe(1);
    expect(await authService.resolveCurrentSession(techInUnitB.rawSessionToken)).toBeNull();

    // Verify full lifecycle audit trail exists
    const actions = (
      sqlite.prepare('SELECT DISTINCT action FROM audit_logs ORDER BY action').all() as {action: string}[]
    ).map((r) => r.action);
    for (const expectedAction of [
      'auth:login',
      'auth:logout',
      'session:created',
      'session:invalidated',
      'session:revoked',
      'user:deactivated',
      'user:role_changed',
      'user:unit_reassigned',
    ]) {
      expect(actions).toContain(expectedAction);
    }

    // Revoke-all on manager's multiple sessions
    const m2 = await authService.authenticateWithProvider({
      requestId: 'req-mgr-2',
      provider,
      credentials: {username: 'user_manager', secret: SYNTHETIC_SECRETS.manager},
    });
    const revokeAllRes = await authService.revokeAllUserSessions({
      requestId: 'req-revoke-all-mgr',
      actor: adminSession.principal,
      targetUserId: 'u-manager',
    });
    expect(revokeAllRes.revokedCount).toBe(2);
    expect(await authService.resolveCurrentSession(managerSession.rawSessionToken)).toBeNull();
    expect(await authService.resolveCurrentSession(m2.rawSessionToken)).toBeNull();
  });

  it('enforces idle and absolute expiration on sessions issued by AuthService', async () => {
    const issued = await authService.authenticateWithProvider({
      requestId: 'req-exp',
      provider,
      credentials: {username: 'user_viewer', secret: SYNTHETIC_SECRETS.viewer},
    });

    // Advance past idle window (+31m) without activity -> rejected
    currentNowMs = BASE_TIME_MS + DEFAULT_SESSION_IDLE_TIMEOUT_MS + 60_000;
    expect(await authService.resolveCurrentSession(issued.rawSessionToken)).toBeNull();

    // Issue fresh session and keep refreshing past absolute window (+8h) -> rejected at exact expiry
    currentNowMs = BASE_TIME_MS;
    const active = await authService.authenticateWithProvider({
      requestId: 'req-abs',
      provider,
      credentials: {username: 'user_viewer', secret: SYNTHETIC_SECRETS.viewer},
    });
    for (let m = 20; m < 8 * 60; m += 20) {
      currentNowMs = BASE_TIME_MS + m * 60 * 1000;
      expect(await authService.resolveCurrentSession(active.rawSessionToken)).not.toBeNull();
    }
    currentNowMs = BASE_TIME_MS + DEFAULT_SESSION_ABSOLUTE_TIMEOUT_MS;
    expect(await authService.resolveCurrentSession(active.rawSessionToken)).toBeNull();
  });
});
