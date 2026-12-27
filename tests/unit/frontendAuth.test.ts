// @vitest-environment node
import fs from 'node:fs';
import path from 'node:path';
import {DatabaseSync} from 'node:sqlite';
import {describe, expect, it} from 'vitest';
import {
  mapLocalIdentity,
  parseMappingArgs,
  validateIssuerUrl,
} from '../../scripts/map-local-identity.mjs';
import {ApiClientError} from '../../src/services/apiClient';
import {classifyAuthError, sanitizeReturnTo} from '../../src/services/authClient';
import {
  loginCredentialsSchema,
  mapClerkErrorToHebrew,
  passwordResetNewPasswordSchema,
  passwordResetRequestSchema,
  verificationCodeSchema,
} from '../../src/features/auth/loginValidation';

function createMigratedSqliteDb(): DatabaseSync {
  const db = new DatabaseSync(':memory:');
  db.exec('PRAGMA foreign_keys = ON;');
  const drizzleDir = path.resolve(process.cwd(), 'drizzle');
  const migrations = fs
    .readdirSync(drizzleDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  for (const file of migrations) {
    const sql = fs.readFileSync(path.join(drizzleDir, file), 'utf8');
    const statements = sql
      .split('--> statement-breakpoint')
      .map((s) => s.trim())
      .filter(Boolean);
    for (const stmt of statements) {
      db.exec(stmt);
    }
  }
  const now = '2026-12-27T10:00:00.000Z';
  db.prepare(
    `INSERT INTO units (unit_id, name, code, is_active, created_at, updated_at)
     VALUES ('unit-em', 'אלקטרו־מכניקה', 'EM', 1, ?, ?)`,
  ).run(now, now);
  db.prepare(
    `INSERT INTO roles (role_id, label, is_active, created_at, updated_at)
     VALUES ('admin', 'מנהל מערכת', 1, ?, ?), ('technician', 'טכנאי', 1, ?, ?)`,
  ).run(now, now, now, now);
  db.prepare(
    `INSERT INTO users (user_id, unit_id, role_id, username, full_name, email, is_active, created_at, updated_at)
     VALUES
       ('usr-admin', 'unit-em', 'admin', 'syn.admin', 'מנהל בדיקה', 'admin@example.test', 1, ?, ?),
       ('usr-tech', 'unit-em', 'technician', 'syn.tech', 'טכנאי בדיקה', 'tech@example.test', 1, ?, ?),
       ('usr-disabled', 'unit-em', 'technician', 'syn.off', 'משתמש מושבת', 'off@example.test', 0, ?, ?)`,
  ).run(now, now, now, now, now, now);
  return db;
}

describe('frontend auth helpers', () => {
  it('sanitizes internal returnTo destinations and blocks open redirects or login loops', () => {
    expect(sanitizeReturnTo('/equipment?status=down')).toBe('/equipment?status=down');
    expect(sanitizeReturnTo('/inspections?eqId=AC-OR-01#notes')).toBe('/inspections?eqId=AC-OR-01#notes');
    expect(sanitizeReturnTo('')).toBe('/');
    expect(sanitizeReturnTo(undefined)).toBe('/');
    expect(sanitizeReturnTo('/login')).toBe('/');
    expect(sanitizeReturnTo('/login?returnTo=/equipment')).toBe('/');
    expect(sanitizeReturnTo('https://evil.example/steal')).toBe('/');
    expect(sanitizeReturnTo('//evil.example/steal')).toBe('/');
    expect(sanitizeReturnTo('/\\evil.example')).toBe('/');
    expect(sanitizeReturnTo('javascript:alert(1)')).toBe('/');
    expect(sanitizeReturnTo('/equipment\nheader:bad')).toBe('/');
  });

  it('classifies auth API failures into safe non-enumerating Hebrew messages', () => {
    const unmapped = classifyAuthError(new ApiClientError(401, 'UNAUTHORIZED', 'אימות הזהות נכשל.'));
    expect(unmapped.kind).toBe('unauthorized');
    expect(unmapped.canRetry).toBe(false);

    const revoked = classifyAuthError(
      new ApiClientError(401, 'UNAUTHORIZED', 'המושב בוטל ונדרשת התחברות מחדש.'),
    );
    expect(revoked.kind).toBe('revoked');
    expect(revoked.canRetry).toBe(false);

    const csrf = classifyAuthError(new ApiClientError(403, 'CSRF_INVALID', 'מקור הבקשה אינו מאושר.'));
    expect(csrf.kind).toBe('forbidden_origin');
    expect(csrf.canRetry).toBe(true);

    const unavailable = classifyAuthError(new ApiClientError(503, 'INTERNAL_ERROR', 'down'));
    expect(unavailable.kind).toBe('unavailable');
    expect(unavailable.canRetry).toBe(true);

    const network = classifyAuthError(new TypeError('Failed to fetch'));
    expect(network.kind).toBe('network');
    expect(network.canRetry).toBe(true);
  });

  it('validates login, verification code, and password reset forms in Hebrew', () => {
    const emptyLogin = loginCredentialsSchema.safeParse({email: '', password: ''});
    expect(emptyLogin.success).toBe(false);
    if (!emptyLogin.success) {
      expect(emptyLogin.error.flatten().fieldErrors.email?.[0]).toBe('יש להזין כתובת דוא״ל.');
      expect(emptyLogin.error.flatten().fieldErrors.password?.[0]).toBe('יש להזין סיסמה.');
    }

    const badEmail = loginCredentialsSchema.safeParse({email: 'not-an-email', password: 'secret'});
    expect(badEmail.success).toBe(false);

    expect(loginCredentialsSchema.safeParse({email: 'tech@example.test', password: 'pw'}).success).toBe(true);
    expect(verificationCodeSchema.safeParse({code: '12'}).success).toBe(false);
    expect(verificationCodeSchema.safeParse({code: '424242'}).success).toBe(true);
    expect(passwordResetRequestSchema.safeParse({email: 'bad'}).success).toBe(false);

    const mismatch = passwordResetNewPasswordSchema.safeParse({
      password: 'LongEnoughPassword1',
      confirmPassword: 'DifferentPassword1',
    });
    expect(mismatch.success).toBe(false);
    if (!mismatch.success) {
      expect(mismatch.error.flatten().fieldErrors.confirmPassword?.[0]).toBe('הסיסמאות אינן תואמות.');
    }
  });

  it('maps Clerk error codes to non-enumerating Hebrew messages', () => {
    const notFound = mapClerkErrorToHebrew({code: 'form_identifier_not_found'});
    const wrongPass = mapClerkErrorToHebrew({code: 'form_password_incorrect'});
    expect(notFound).toBe(wrongPass);
    expect(mapClerkErrorToHebrew({code: 'too_many_requests'})).toContain('יותר מדי ניסיונות');
    expect(mapClerkErrorToHebrew({code: 'unknown_code', message: 'internal detail'})).not.toContain(
      'internal detail',
    );
  });
});

describe('map-local-identity.mjs local-only CLI utility', () => {
  it('refuses remote flags, URL db paths, and non-https issuers', () => {
    expect(() =>
      parseMappingArgs([
        '--remote',
        '--db',
        'local.sqlite',
        '--issuer',
        'https://syn.clerk.accounts.dev',
        '--subject',
        'user_syn_1',
        '--user-id',
        'usr-tech',
        '--mapped-by',
        'usr-admin',
      ]),
    ).toThrow(/--remote/);

    expect(() =>
      parseMappingArgs([
        '--db',
        'https://example.com/db.sqlite',
        '--issuer',
        'https://syn.clerk.accounts.dev',
        '--subject',
        'user_syn_1',
        '--user-id',
        'usr-tech',
        '--mapped-by',
        'usr-admin',
      ]),
    ).toThrow(/local filesystem path/);

    expect(() => validateIssuerUrl('http://insecure.clerk.accounts.dev')).toThrow(/https:\/\//);
    expect(validateIssuerUrl('https://syn.clerk.accounts.dev///')).toBe('https://syn.clerk.accounts.dev');
  });

  it('enforces active admin actor, active target user, idempotency, dry-run, conflict rejection, and audit logging', () => {
    const db = createMigratedSqliteDb();
    try {
      // Non-admin actor rejected
      expect(() =>
        mapLocalIdentity(db, {
          provider: 'clerk',
          issuer: 'https://syn.clerk.accounts.dev/',
          subject: 'user_syn_tech_1',
          userId: 'usr-tech',
          mappedBy: 'usr-tech',
        }),
      ).toThrow(/admin/);

      // Inactive target rejected
      expect(() =>
        mapLocalIdentity(db, {
          provider: 'clerk',
          issuer: 'https://syn.clerk.accounts.dev',
          subject: 'user_syn_off_1',
          userId: 'usr-disabled',
          mappedBy: 'usr-admin',
        }),
      ).toThrow(/active/);

      // Missing user rejected (never auto-creates)
      expect(() =>
        mapLocalIdentity(db, {
          provider: 'clerk',
          issuer: 'https://syn.clerk.accounts.dev',
          subject: 'user_syn_missing',
          userId: 'usr-does-not-exist',
          mappedBy: 'usr-admin',
        }),
      ).toThrow(/active/);

      // Dry-run does not mutate DB
      const dry = mapLocalIdentity(db, {
        provider: 'clerk',
        issuer: 'https://syn.clerk.accounts.dev/',
        subject: 'user_syn_tech_1',
        userId: 'usr-tech',
        mappedBy: 'usr-admin',
        dryRun: true,
      });
      expect(dry.status).toBe('would_map');
      expect(db.prepare('SELECT COUNT(*) AS c FROM user_identities').get()?.c).toBe(0);

      // Explicit mapping inserts normalized issuer and audit row
      const created = mapLocalIdentity(db, {
        provider: 'clerk',
        issuer: 'https://syn.clerk.accounts.dev/',
        subject: 'user_syn_tech_1',
        userId: 'usr-tech',
        mappedBy: 'usr-admin',
      });
      expect(created.status).toBe('mapped');
      expect(created.issuer).toBe('https://syn.clerk.accounts.dev');

      const auditRow = db
        .prepare("SELECT action, outcome, resource_id FROM audit_logs WHERE action = 'identity:mapped'")
        .get() as {action: string; outcome: string; resource_id: string} | undefined;
      expect(auditRow?.outcome).toBe('success');
      expect(auditRow?.resource_id).toBe(created.identityId);

      // Idempotent re-run returns already_mapped without creating duplicates
      const repeat = mapLocalIdentity(db, {
        provider: 'clerk',
        issuer: 'https://syn.clerk.accounts.dev',
        subject: 'user_syn_tech_1',
        userId: 'usr-tech',
        mappedBy: 'usr-admin',
      });
      expect(repeat.status).toBe('already_mapped');
      expect(repeat.identityId).toBe(created.identityId);
      expect(db.prepare('SELECT COUNT(*) AS c FROM user_identities').get()?.c).toBe(1);

      // Conflict with a different user is refused loudly
      expect(() =>
        mapLocalIdentity(db, {
          provider: 'clerk',
          issuer: 'https://syn.clerk.accounts.dev',
          subject: 'user_syn_tech_1',
          userId: 'usr-admin',
          mappedBy: 'usr-admin',
        }),
      ).toThrow(/Conflict/);
    } finally {
      db.close();
    }
  });
});
