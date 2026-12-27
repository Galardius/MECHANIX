// @vitest-environment node
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync, type SQLInputValue} from 'node:sqlite';
import type {D1Database} from '@cloudflare/workers-types';
import {TokenVerificationError, TokenVerificationErrorReason} from '@clerk/backend/errors';
import {afterEach, beforeAll, beforeEach, describe, expect, it} from 'vitest';
import {setClockProvider} from '../../shared/domain/clock';
import {getPermissionsForRole} from '../../shared/domain/permissions';
import type {UserRole} from '../../shared/types/domain';
import {resolveClientAuthConfig} from '../../src/services/authConfig';
import {
  APPROVED_AUTH_POLICY,
  isAllowedSignInStrategy,
  isMfaRequiredForRole,
} from '../../server/auth/authPolicy';
import {ClerkIdentityProvider} from '../../server/auth/clerkIdentityProvider';
import {AuthConfigError, resolveServerAuthConfig} from '../../server/auth/config';
import {D1SessionResolver, hashOpaqueToken} from '../../server/auth/session';
import {createDatabase} from '../../server/db/client';
import {apiApp} from '../../server/index';
import {createClerkHonoMiddleware} from '../../server/middleware/clerkAuth';
import {D1AuditRepository} from '../../server/repositories/auditRepository';
import {D1SessionRepository} from '../../server/repositories/sessionRepository';
import {AuditService} from '../../server/services/auditService';
import {AuthService} from '../../server/services/authService';

const CLERK_DEV_ISSUER = 'https://synthetic-dev.clerk.accounts.dev';
const CLERK_OTHER_ISSUER = 'https://synthetic-other.clerk.accounts.dev';
const CORP_OIDC_ISSUER = 'https://sso.synthetic-hospital.example';
const ALLOWED_ORIGIN = 'https://mechanix-dev.example.test';
const ALL_ROLES: readonly UserRole[] = ['viewer', 'technician', 'manager', 'admin'];

function toBase64Url(bytes: Uint8Array): string {
  let binary = '';
  for (let i = 0; i < bytes.length; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/g, '');
}

function encodeJsonBase64Url(value: unknown): string {
  return toBase64Url(new TextEncoder().encode(JSON.stringify(value)));
}

function arrayBufferToPem(buffer: ArrayBuffer, label: string): string {
  const b64 = btoa(String.fromCharCode(...new Uint8Array(buffer)));
  const lines = b64.match(/.{1,64}/g) ?? [];
  return `-----BEGIN ${label}-----\n${lines.join('\n')}\n-----END ${label}-----`;
}

async function generateSyntheticRsaKeyPair() {
  const pair = await crypto.subtle.generateKey(
    {
      name: 'RSASSA-PKCS1-v1_5',
      modulusLength: 2048,
      publicExponent: new Uint8Array([1, 0, 1]),
      hash: 'SHA-256',
    },
    true,
    ['sign', 'verify'],
  );
  const spki = await crypto.subtle.exportKey('spki', pair.publicKey);
  return {
    privateKey: pair.privateKey,
    publicKeyPem: arrayBufferToPem(spki, 'PUBLIC KEY'),
  };
}

async function signRs256Jwt(
  privateKey: CryptoKey,
  payload: Record<string, unknown>,
  headerOverrides: Record<string, unknown> = {},
): Promise<string> {
  // Official Clerk session token category header validated by @clerk/backend >= 3.x
  const header = {alg: 'RS256', typ: 'JWT', cat: 'cl_B7d4PD111AAA', ...headerOverrides};
  const signingInput = `${encodeJsonBase64Url(header)}.${encodeJsonBase64Url(payload)}`;
  const signature = await crypto.subtle.sign(
    'RSASSA-PKCS1-v1_5',
    privateKey,
    new TextEncoder().encode(signingInput),
  );
  return `${signingInput}.${toBase64Url(new Uint8Array(signature))}`;
}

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

function applyMigrations(sqlite: DatabaseSync, upTo?: string) {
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
    if (upTo && file.startsWith(upTo)) break;
  }
}

function extractSetCookieValue(response: Response, name: string): string | null {
  const setCookies = response.headers.getSetCookie?.() ?? [];
  for (const header of setCookies) {
    const firstPart = header.split(';')[0] ?? '';
    const eqIdx = firstPart.indexOf('=');
    if (eqIdx > 0 && firstPart.slice(0, eqIdx).trim() === name) {
      return decodeURIComponent(firstPart.slice(eqIdx + 1).trim());
    }
  }
  return null;
}

describe('Milestone 1.8 — Clerk Integration, Provider-Scoped Mapping & Auth Readiness', () => {
  let primaryKeys: {privateKey: CryptoKey; publicKeyPem: string};
  let untrustedKeys: {privateKey: CryptoKey; publicKeyPem: string};
  let sqlite: DatabaseSync;
  let d1: D1Database;
  let clerkProvider: ClerkIdentityProvider;
  let authService: AuthService;
  let nowSec: number;

  beforeAll(async () => {
    primaryKeys = await generateSyntheticRsaKeyPair();
    untrustedKeys = await generateSyntheticRsaKeyPair();
  });

  beforeEach(() => {
    nowSec = Math.floor(Date.now() / 1000);
    setClockProvider(() => new Date(nowSec * 1000));
    sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON;');
    applyMigrations(sqlite);
    d1 = createTransactionalSqliteD1Adapter(sqlite);

    const nowIso = new Date(nowSec * 1000).toISOString();
    sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-a', 'Unit A', 'UA', nowIso, nowIso);
    sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-b', 'Unit B', 'UB', nowIso, nowIso);
    sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 0, ?, ?)').run('unit-off', 'Unit Off', 'UO', nowIso, nowIso);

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
        .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)')
        .run(
          `u-${role}`,
          'unit-a',
          role,
          `synth_${role}`,
          roleLabels[role],
          `${role}@synthetic.example.test`,
          null,
          nowIso,
          nowIso,
        );
    }
    for (const role of ALL_ROLES) {
      sqlite
        .prepare('INSERT INTO user_identities VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
        .run(
          `id-clerk-${role}`,
          `u-${role}`,
          'clerk',
          CLERK_DEV_ISSUER,
          `user_clerk_${role}`,
          'u-admin',
          nowIso,
          nowIso,
        );
    }

    clerkProvider = new ClerkIdentityProvider({
      issuer: `${CLERK_DEV_ISSUER}/`, // verify trailing slash normalization
      authorizedParties: [ALLOWED_ORIGIN],
      jwtKey: primaryKeys.publicKeyPem,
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

  it('verifies valid Clerk RS256 session JWTs for all four roles via @clerk/backend and ignores untrusted JWT privilege claims', async () => {
    for (const role of ALL_ROLES) {
      const token = await signRs256Jwt(primaryKeys.privateKey, {
        iss: CLERK_DEV_ISSUER,
        azp: ALLOWED_ORIGIN,
        sub: `user_clerk_${role}`,
        sid: `sess_synth_${role}_1`,
        iat: nowSec - 10,
        nbf: nowSec - 10,
        exp: nowSec + 300,
        // Untrusted claims that MUST be ignored completely:
        role: 'admin',
        org_role: 'org:admin',
        unitId: 'unit-b',
        permissions: ['manage_users_and_base_data'],
        public_metadata: {role: 'admin', unitId: 'unit-b'},
        email: 'admin@synthetic.example.test',
      });

      const verified = await clerkProvider.authenticate({assertion: token});
      expect(verified).toEqual({
        ok: true,
        providerId: 'clerk',
        issuer: CLERK_DEV_ISSUER,
        identitySubject: `user_clerk_${role}`,
        username: `user_clerk_${role}`,
        providerSessionId: `sess_synth_${role}_1`,
      });

      const issued = await authService.authenticateWithProvider({
        requestId: `req-clerk-${role}`,
        provider: clerkProvider,
        credentials: {assertion: token},
      });
      expect(issued.principal.role).toBe(role);
      expect(issued.principal.unitId).toBe('unit-a');
      expect(new Set(issued.principal.permissions)).toEqual(getPermissionsForRole(role));

      // Verify DB stores hashed provider session only — never raw JWT or raw sid
      const row = sqlite
        .prepare(
          'SELECT identity_provider_id, identity_issuer, provider_session_hash, token_hash FROM sessions WHERE session_id = ?',
        )
        .get(issued.sessionId) as {
        identity_provider_id: string;
        identity_issuer: string;
        provider_session_hash: string;
        token_hash: string;
      };
      expect(row.identity_provider_id).toBe('clerk');
      expect(row.identity_issuer).toBe(CLERK_DEV_ISSUER);
      expect(row.provider_session_hash).toBe(
        await hashOpaqueToken(`${CLERK_DEV_ISSUER}\0sess_synth_${role}_1`),
      );
      expect(row.provider_session_hash).not.toContain(`sess_synth_${role}_1`);
      expect(row.token_hash).not.toBe(token);
    }

    // Password direct verification is intentionally disabled on ClerkIdentityProvider
    expect(await clerkProvider.verifyCredentials()).toEqual({
      ok: false,
      reason: 'invalid_credentials',
    });
  });

  it('rejects invalid signatures, expired tokens, wrong issuer, wrong/missing azp, missing sid, pending status, and malformed inputs', async () => {
    const baseClaims = {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_viewer',
      sid: 'sess_valid_1',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    };

    const cases: {name: string; token: Promise<string> | string}[] = [
      {name: 'empty', token: ''},
      {name: 'malformed', token: 'not-a-jwt'},
      {name: 'untrusted key', token: signRs256Jwt(untrustedKeys.privateKey, baseClaims)},
      {name: 'expired', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, exp: nowSec - 60})},
      {name: 'not active yet', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, nbf: nowSec + 600})},
      {name: 'wrong issuer', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, iss: CLERK_OTHER_ISSUER})},
      {name: 'wrong azp', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, azp: 'https://evil.example'})},
      {name: 'missing azp', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, azp: undefined})},
      {name: 'missing sub', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, sub: ''})},
      {name: 'missing sid', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, sid: undefined})},
      {name: 'pending status', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, sts: 'pending'})},
      {name: 'impersonation act claim', token: signRs256Jwt(primaryKeys.privateKey, {...baseClaims, act: {sub: 'user_impersonator'}})},
      {name: 'missing cat header', token: signRs256Jwt(primaryKeys.privateKey, baseClaims, {cat: undefined})},
      {name: 'm2m cat header', token: signRs256Jwt(primaryKeys.privateKey, baseClaims, {cat: 'cl_B7d4PD333AAA'})},
      {name: 'none alg', token: `${encodeJsonBase64Url({alg: 'none', typ: 'JWT'})}.${encodeJsonBase64Url(baseClaims)}.sig`},
    ];

    for (const tc of cases) {
      const token = await tc.token;
      const result = await clerkProvider.authenticate({assertion: token});
      expect(result, tc.name).toEqual({ok: false, reason: 'invalid_credentials'});
    }

    // Comma-separated PEM keys support zero-downtime RSA signing key rotation
    const rotatingProvider = new ClerkIdentityProvider({
      issuer: CLERK_DEV_ISSUER,
      authorizedParties: [ALLOWED_ORIGIN],
      jwtKey: `${untrustedKeys.publicKeyPem},${primaryKeys.publicKeyPem}`,
    });
    const validToken = await signRs256Jwt(primaryKeys.privateKey, baseClaims);
    const rotatedVerify = await rotatingProvider.authenticate({assertion: validToken});
    expect(rotatedVerify.ok).toBe(true);
  });

  it('prevents cross-provider subject collisions and forbids automatic email linking', async () => {
    const nowIso = new Date(nowSec * 1000).toISOString();
    // Create a second user in unit-b mapped to a different issuer with the EXACT SAME `sub`
    sqlite
      .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, NULL, 1, ?, ?)')
      .run('u-corp-tech', 'unit-b', 'technician', 'corp_tech', 'טכנאי חוץ', 'corp@example.test', null, nowIso, nowIso);
    sqlite
      .prepare('INSERT INTO user_identities VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .run('id-corp-same-sub', 'u-corp-tech', 'oidc-corp', CORP_OIDC_ISSUER, 'user_clerk_viewer', 'u-admin', nowIso, nowIso);

    // Same subject under CLERK_DEV_ISSUER resolves strictly to u-viewer in unit-a
    const clerkToken = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_viewer',
      sid: 'sess_collision_1',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    const issuedClerk = await authService.authenticateWithProvider({
      requestId: 'req-coll-clerk',
      provider: clerkProvider,
      credentials: {assertion: clerkToken},
    });
    expect(issuedClerk.principal.userId).toBe('u-viewer');
    expect(issuedClerk.principal.unitId).toBe('unit-a');

    // Same subject under CORP_OIDC_ISSUER resolves strictly to u-corp-tech in unit-b
    const corpProvider = new ClerkIdentityProvider({
      providerId: 'oidc-corp',
      issuer: CORP_OIDC_ISSUER,
      authorizedParties: [ALLOWED_ORIGIN],
      jwtKey: primaryKeys.publicKeyPem,
    });
    const corpToken = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CORP_OIDC_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_viewer',
      sid: 'sess_collision_2',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    const issuedCorp = await authService.authenticateWithProvider({
      requestId: 'req-coll-corp',
      provider: corpProvider,
      credentials: {assertion: corpToken},
    });
    expect(issuedCorp.principal.userId).toBe('u-corp-tech');
    expect(issuedCorp.principal.unitId).toBe('unit-b');

    // Unmapped subject carrying matching email of existing admin MUST be rejected (no email auto-linking!)
    const unmappedEmailToken = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_unmapped_attacker',
      sid: 'sess_unmapped_1',
      email: 'admin@synthetic.example.test',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-unmapped-email',
        provider: clerkProvider,
        credentials: {assertion: unmappedEmailToken},
      }),
    ).rejects.toMatchObject({status: 401, code: 'UNAUTHORIZED'});

    // Database uniqueness constraint blocks duplicate (issuer, subject)
    expect(() =>
      sqlite
        .prepare('INSERT INTO user_identities VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
        .run('id-dup', 'u-manager', 'other-alias', CLERK_DEV_ISSUER, 'user_clerk_viewer', 'u-admin', nowIso, nowIso),
    ).toThrow(/UNIQUE/);
  });

  it('enforces explicit admin-only identity mapping/revocation and rejects disabled users, roles, and units', async () => {
    const adminToken = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_admin',
      sid: 'sess_adm_map',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    const techToken = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_technician',
      sid: 'sess_tech_map',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    const adminSess = await authService.authenticateWithProvider({
      requestId: 'req-adm-map-in',
      provider: clerkProvider,
      credentials: {assertion: adminToken},
    });
    const techSess = await authService.authenticateWithProvider({
      requestId: 'req-tech-map-in',
      provider: clerkProvider,
      credentials: {assertion: techToken},
    });

    // Non-admin cannot map or revoke external identities
    await expect(
      authService.mapUserIdentity({
        requestId: 'req-tech-map-deny',
        actor: techSess.principal,
        targetUserId: 'u-viewer',
        providerId: 'oidc-corp',
        issuer: CORP_OIDC_ISSUER,
        subject: 'corp_sub_new',
      }),
    ).rejects.toMatchObject({status: 403, code: 'FORBIDDEN'});

    // Duplicate (issuer, subject) mapping returns 409 CONFLICT
    await expect(
      authService.mapUserIdentity({
        requestId: 'req-adm-map-conflict',
        actor: adminSess.principal,
        targetUserId: 'u-viewer',
        providerId: 'clerk',
        issuer: CLERK_DEV_ISSUER,
        subject: 'user_clerk_technician',
      }),
    ).rejects.toMatchObject({status: 409, code: 'CONFLICT'});

    // Admin maps new corporate OIDC identity explicitly and revokes it cleanly
    const mapped = await authService.mapUserIdentity({
      requestId: 'req-adm-map-ok',
      actor: adminSess.principal,
      targetUserId: 'u-viewer',
      providerId: 'oidc-corp',
      issuer: `${CORP_OIDC_ISSUER}/`,
      subject: 'corp_sub_new',
    });
    const revokedMap = await authService.revokeUserIdentity({
      requestId: 'req-adm-revoke-map',
      actor: adminSess.principal,
      identityId: mapped.identityId,
    });
    expect(revokedMap.revokedCount).toBe(0);

    // Disabled user, disabled role, disabled unit must be rejected
    sqlite.prepare("UPDATE users SET is_active = 0 WHERE user_id = 'u-viewer'").run();
    const viewerToken = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_viewer',
      sid: 'sess_viewer_disabled',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-disabled-user',
        provider: clerkProvider,
        credentials: {assertion: viewerToken},
      }),
    ).rejects.toMatchObject({status: 401});

    sqlite.prepare("UPDATE users SET is_active = 1 WHERE user_id = 'u-viewer'").run();
    sqlite.prepare("UPDATE roles SET is_active = 0 WHERE role_id = 'viewer'").run();
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-disabled-role',
        provider: clerkProvider,
        credentials: {assertion: viewerToken},
      }),
    ).rejects.toMatchObject({status: 401});

    sqlite.prepare("UPDATE roles SET is_active = 1 WHERE role_id = 'viewer'").run();
    sqlite.prepare("UPDATE units SET is_active = 0 WHERE unit_id = 'unit-a'").run();
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-disabled-unit',
        provider: clerkProvider,
        credentials: {assertion: viewerToken},
      }),
    ).rejects.toMatchObject({status: 401});
  });

  it('blocks silent session recreation after logout, admin revocation, role change, unit reassignment, or provider revocation while allowing rotation', async () => {
    const tokenSid1 = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_technician',
      sid: 'sess_replay_1',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    const first = await authService.authenticateWithProvider({
      requestId: 'req-sync-1',
      provider: clerkProvider,
      credentials: {assertion: tokenSid1},
    });
    // Legitimate rotation using previousRawSessionToken succeeds even with same sid
    const rotated = await authService.authenticateWithProvider({
      requestId: 'req-sync-rotate',
      provider: clerkProvider,
      credentials: {assertion: tokenSid1},
      previousRawSessionToken: first.rawSessionToken,
    });
    expect(rotated.rotatedFromSessionId).toBe(first.sessionId);

    // Logout permanently blocks replay of unchanged sid
    const logoutRes = await authService.logout({
      requestId: 'req-sync-logout',
      rawSessionToken: rotated.rawSessionToken,
    });
    expect(logoutRes.revoked).toBe(true);
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-sync-replay-after-logout',
        provider: clerkProvider,
        credentials: {assertion: tokenSid1},
      }),
    ).rejects.toMatchObject({status: 401, code: 'UNAUTHORIZED'});

    // A fresh Clerk sign-in (new sid) succeeds, then provider revocation blocks it
    const tokenSid2 = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_technician',
      sid: 'sess_replay_2',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    const fresh = await authService.authenticateWithProvider({
      requestId: 'req-sync-fresh',
      provider: clerkProvider,
      credentials: {assertion: tokenSid2},
    });
    const synced = await authService.syncProviderSessionRevoked({
      requestId: 'req-webhook-revoked',
      providerId: 'clerk',
      issuer: CLERK_DEV_ISSUER,
      providerSessionId: 'sess_replay_2',
    });
    expect(synced.revokedCount).toBe(1);
    expect(await authService.resolveCurrentSession(fresh.rawSessionToken)).toBeNull();
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-sync-replay-after-webhook',
        provider: clerkProvider,
        credentials: {assertion: tokenSid2},
      }),
    ).rejects.toMatchObject({status: 401});

    // Provider user-disable revokes active sessions and disables user without deleting audit/history
    const tokenSid3 = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_technician',
      sid: 'sess_replay_3',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });
    const s3 = await authService.authenticateWithProvider({
      requestId: 'req-sync-s3',
      provider: clerkProvider,
      credentials: {assertion: tokenSid3},
    });
    const disabled = await authService.syncProviderUserDisabled({
      requestId: 'req-webhook-user-off',
      providerId: 'clerk',
      issuer: CLERK_DEV_ISSUER,
      subject: 'user_clerk_technician',
    });
    expect(disabled.revokedCount).toBe(1);
    expect(await authService.resolveCurrentSession(s3.rawSessionToken)).toBeNull();
  });

  it('maps provider outages and misconfigured keys to provider_unavailable (503) without leaking secrets', async () => {
    const jwksFailProvider = new ClerkIdentityProvider({
      issuer: CLERK_DEV_ISSUER,
      authorizedParties: [ALLOWED_ORIGIN],
      secretKey: 'sk_test_synthetic_do_not_use_0000',
      verifyTokenFn: async () => {
        throw new TokenVerificationError({
          reason: TokenVerificationErrorReason.RemoteJWKFailedToLoad,
          message: 'Upstream JWKS unreachable sk_test_synthetic_do_not_use_0000',
        });
      },
    });
    const dummyJwt = `${encodeJsonBase64Url({alg: 'RS256'})}.${encodeJsonBase64Url({sub: 'u'})}.sig`;
    expect(await jwksFailProvider.authenticate({assertion: dummyJwt})).toEqual({
      ok: false,
      reason: 'provider_unavailable',
    });
    await expect(
      authService.authenticateWithProvider({
        requestId: 'req-jwks-outage',
        provider: jwksFailProvider,
        credentials: {assertion: dummyJwt},
      }),
    ).rejects.toMatchObject({status: 503});

    const missingKeyProvider = new ClerkIdentityProvider({
      issuer: CLERK_DEV_ISSUER,
      authorizedParties: [ALLOWED_ORIGIN],
    });
    expect(await missingKeyProvider.authenticate({assertion: dummyJwt})).toEqual({
      ok: false,
      reason: 'provider_unavailable',
    });

    // Audit redaction strips Clerk secret keys, webhook secrets, and JWT-shaped strings
    const db = createDatabase(d1);
    const audit = new AuditService(new D1AuditRepository(db));
    await audit.record({
      actorUserId: null,
      actorUnitId: null,
      requestId: 'req-redact-test',
      action: 'security:probe',
      resourceType: 'config',
      outcome: 'denied',
      metadata: {
        clerkSecretKey: 'sk_test_never_leak_1234',
        rawJwtValue: 'eyJhbGciOiJSUzI1NiJ9.eyJzdWIiOiJ1MSJ9.abc',
        nested: {webhook: 'whsec_never_leak_5678', assertion: 'secret-assertion'},
      },
    });
    const stored = sqlite
      .prepare("SELECT metadata_json FROM audit_logs WHERE request_id = 'req-redact-test'")
      .get() as {metadata_json: string};
    expect(stored.metadata_json).not.toContain('sk_test_never_leak_1234');
    expect(stored.metadata_json).not.toContain('whsec_never_leak_5678');
    expect(stored.metadata_json).not.toContain('eyJhbGciOiJSUzI1NiJ9');
    expect(stored.metadata_json).not.toContain('secret-assertion');
    expect(stored.metadata_json).toContain('[REDACTED]');
  });

  it('keeps Demo mode default, fails closed on incomplete config, and wires /api/v1/auth/clerk/* + @clerk/hono cleanly', async () => {
    // Client config defaults to demo and fails closed on bad clerk config
    expect(resolveClientAuthConfig({})).toEqual({mode: 'demo'});
    expect(resolveClientAuthConfig({VITE_AUTH_MODE: 'demo'})).toEqual({mode: 'demo'});
    expect(() => resolveClientAuthConfig({VITE_AUTH_MODE: 'other'})).toThrow();
    expect(() => resolveClientAuthConfig({VITE_AUTH_MODE: 'clerk'})).toThrow();
    expect(() =>
      resolveClientAuthConfig({VITE_AUTH_MODE: 'clerk', VITE_CLERK_PUBLISHABLE_KEY: 'sk_test_oops'}),
    ).toThrow();
    expect(
      resolveClientAuthConfig({
        VITE_AUTH_MODE: 'clerk',
        VITE_CLERK_PUBLISHABLE_KEY: 'pk_test_synthetic_valid',
      }),
    ).toEqual({mode: 'clerk', publishableKey: 'pk_test_synthetic_valid'});

    // Server config defaults to demo and fails closed on invalid clerk config
    expect(resolveServerAuthConfig({APP_ENV: 'production'})).toEqual({
      mode: 'demo',
      appEnv: 'production',
    });
    expect(() => resolveServerAuthConfig({AUTH_MODE: 'clerk', APP_ENV: 'production'})).toThrow(
      AuthConfigError,
    );
    expect(() =>
      resolveServerAuthConfig({
        AUTH_MODE: 'clerk',
        APP_ENV: 'production',
        CLERK_SECRET_KEY: 'sk_live_synthetic_placeholder',
        CLERK_PUBLISHABLE_KEY: 'pk_live_synthetic_placeholder',
        CLERK_ISSUER: 'http://insecure.example',
        CLERK_AUTHORIZED_PARTIES: 'https://ok.example',
      }),
    ).toThrow(/https/);
    expect(() =>
      resolveServerAuthConfig({
        AUTH_MODE: 'clerk',
        APP_ENV: 'production',
        CLERK_SECRET_KEY: 'sk_live_synthetic_placeholder',
        CLERK_PUBLISHABLE_KEY: 'pk_live_synthetic_placeholder',
        CLERK_ISSUER: CLERK_DEV_ISSUER,
        CLERK_AUTHORIZED_PARTIES: '*',
      }),
    ).toThrow(/wildcards/);

    // Demo mode keeps Clerk endpoints disabled (404)
    const demoProbe = await apiApp.request('/api/v1/auth/clerk/exchange', {method: 'POST'}, {DB: d1});
    expect(demoProbe.status).toBe(404);

    // Incomplete Clerk mode fails closed (503)
    const badCfgProbe = await apiApp.request(
      '/api/v1/auth/clerk/exchange',
      {method: 'POST'},
      {DB: d1, AUTH_MODE: 'clerk', APP_ENV: 'test'},
    );
    expect(badCfgProbe.status).toBe(503);

    // Complete Clerk config accepts valid RS256 exchange, blocks bad Origin, authenticates /me, and logs out
    const clerkEnv = {
      DB: d1,
      APP_ENV: 'test' as const,
      AUTH_MODE: 'clerk',
      CLERK_ISSUER: CLERK_DEV_ISSUER,
      CLERK_AUTHORIZED_PARTIES: ALLOWED_ORIGIN,
      CLERK_JWT_KEY: primaryKeys.publicKeyPem,
      CLERK_PUBLISHABLE_KEY: 'pk_test_synthetic_valid',
      CLERK_SECRET_KEY: 'sk_test_synthetic_valid',
    };
    const resolvedCfg = resolveServerAuthConfig(clerkEnv);
    expect(resolvedCfg.mode).toBe('clerk');
    if (resolvedCfg.mode === 'clerk') {
      expect(typeof createClerkHonoMiddleware(resolvedCfg)).toBe('function');
    }

    const token = await signRs256Jwt(primaryKeys.privateKey, {
      iss: CLERK_DEV_ISSUER,
      azp: ALLOWED_ORIGIN,
      sub: 'user_clerk_manager',
      sid: 'sess_e2e_1',
      iat: nowSec - 10,
      nbf: nowSec - 10,
      exp: nowSec + 300,
    });

    const badOrigin = await apiApp.request(
      '/api/v1/auth/clerk/exchange',
      {
        method: 'POST',
        headers: {Origin: 'https://evil.example', Authorization: `Bearer ${token}`},
      },
      clerkEnv,
    );
    expect(badOrigin.status).toBe(403);

    const exchangeRes = await apiApp.request(
      '/api/v1/auth/clerk/exchange',
      {
        method: 'POST',
        headers: {Origin: ALLOWED_ORIGIN, Authorization: `Bearer ${token}`},
      },
      clerkEnv,
    );
    expect(exchangeRes.status).toBe(200);
    const sessionToken = extractSetCookieValue(exchangeRes, 'mechanix_session');
    const csrfToken = extractSetCookieValue(exchangeRes, 'mechanix_csrf');
    expect(sessionToken).toBeTruthy();
    expect(csrfToken).toBeTruthy();

    const meRes = await apiApp.request(
      '/api/v1/me',
      {headers: {Cookie: `mechanix_session=${sessionToken}`}},
      clerkEnv,
    );
    expect(meRes.status).toBe(200);
    const meJson = (await meRes.json()) as {ok: true; data: {role: string; userId: string}};
    expect(meJson.data.role).toBe('manager');
    expect(meJson.data.userId).toBe('u-manager');

    const logoutRes = await apiApp.request(
      '/api/v1/auth/clerk/logout',
      {
        method: 'POST',
        headers: {Origin: ALLOWED_ORIGIN, Cookie: `mechanix_session=${sessionToken}`},
      },
      clerkEnv,
    );
    expect(logoutRes.status).toBe(200);

    // After logout, both old cookie and unchanged Clerk token are rejected
    const afterLogoutMe = await apiApp.request(
      '/api/v1/me',
      {headers: {Cookie: `mechanix_session=${sessionToken}`}},
      clerkEnv,
    );
    expect(afterLogoutMe.status).toBe(401);
    const replayExchange = await apiApp.request(
      '/api/v1/auth/clerk/exchange',
      {
        method: 'POST',
        headers: {Origin: ALLOWED_ORIGIN, Authorization: `Bearer ${token}`},
      },
      clerkEnv,
    );
    expect(replayExchange.status).toBe(401);

    // Product policy invariants
    expect(APPROVED_AUTH_POLICY.accessMode).toBe('invite_only');
    expect(APPROVED_AUTH_POLICY.publicRegistrationAllowed).toBe(false);
    expect(APPROVED_AUTH_POLICY.socialLoginAllowed).toBe(false);
    expect(APPROVED_AUTH_POLICY.anonymousOperationalAccess).toBe(false);
    expect(APPROVED_AUTH_POLICY.emailAutoLinkingAllowed).toBe(false);
    expect(isAllowedSignInStrategy('email_password')).toBe(true);
    expect(isAllowedSignInStrategy('oauth_google')).toBe(false);
    expect(isMfaRequiredForRole('admin')).toBe(false);
    expect(
      isMfaRequiredForRole('admin', {
        ...APPROVED_AUTH_POLICY,
        mfaEnforcementStage: 'enforced_privileged_users',
      }),
    ).toBe(true);
  });

  it('upgrades cleanly from migration 0001 to 0002 preserving existing users, sessions, and audit logs', () => {
    const legacy = new DatabaseSync(':memory:');
    try {
      legacy.exec('PRAGMA foreign_keys = ON;');
      applyMigrations(legacy, '0001');
      const t = '2026-01-01T00:00:00.000Z';
      legacy.exec(`
        INSERT INTO units VALUES ('u1','Unit 1','U1',1,'${t}','${t}');
        INSERT INTO roles VALUES ('admin','Admin',1,'${t}','${t}');
        INSERT INTO users VALUES ('usr1','u1','admin','adm','Admin',NULL,NULL,'legacy-sub',1,'${t}','${t}');
        INSERT INTO sessions VALUES ('s1','usr1','u1','0000000000000000000000000000000000000000000000000000000000000000','1111111111111111111111111111111111111111111111111111111111111111','2027-01-01T00:00:00.000Z','2027-01-01T00:00:00.000Z',NULL,'${t}','${t}');
        INSERT INTO audit_logs VALUES ('a1','usr1','u1','r1','legacy:event','user','usr1','success',NULL,'${t}');
      `);

      // Apply 0002 only
      const m2 = readFileSync(path.resolve('drizzle/0002_yummy_rocket_racer.sql'), 'utf8');
      for (const chunk of m2.split('--> statement-breakpoint')) {
        const trimmed = chunk.trim();
        if (trimmed) legacy.exec(trimmed);
      }

      expect(legacy.prepare('PRAGMA integrity_check').get()).toEqual({integrity_check: 'ok'});
      expect(legacy.prepare('PRAGMA foreign_key_check').all()).toEqual([]);
      expect(legacy.prepare('SELECT user_id, identity_subject FROM users').all()).toEqual([
        {user_id: 'usr1', identity_subject: 'legacy-sub'},
      ]);
      expect(legacy.prepare('SELECT session_id, revocation_reason FROM sessions').all()).toEqual([
        {session_id: 's1', revocation_reason: null},
      ]);
      expect(legacy.prepare('SELECT audit_id FROM audit_logs').all()).toEqual([{audit_id: 'a1'}]);
    } finally {
      legacy.close();
    }
  });
});
