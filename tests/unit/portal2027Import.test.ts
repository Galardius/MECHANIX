// @vitest-environment node
import {existsSync, readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync, type SQLInputValue} from 'node:sqlite';
import type {D1Database} from '@cloudflare/workers-types';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {setClockProvider} from '../../shared/domain/clock';
import {getPermissionsForRole} from '../../shared/domain/permissions';
import type {DemoUser, UserRole} from '../../shared/types/domain';
import {DEFAULT_SESSION_IDLE_TIMEOUT_MS, hashOpaqueToken} from '../../server/auth/session';
import {apiApp} from '../../server/index';
import {ApiClientError, MechanixApiClient} from '../../src/services/apiClient';
import {createMechanixDataService} from '../../src/services/providerFactory';
import {parsePhoneNumbers, toTelHref} from '../../src/lib/phoneLinks';
import {
  applyBundleToSqlite,
  build2027ImportBundle,
  extractPortal2027Data,
  verifyPortal2027Counts,
  type Portal2027Data,
  type SqliteLike,
} from '../../scripts/import-2027-portal';

const BASE_TIME_MS = Date.parse('2026-12-27T10:00:00.000Z');
const ALL_ROLES: readonly UserRole[] = ['viewer', 'technician', 'manager', 'admin'];
const SCRATCH_2027_PATH =
  '/home/antigravity/.gemini/jetski/brain/v1/default/jetski_remote_agents_3p_devbox/d4ea441c-6fcd-4cf4-ae78-ef9eb861af3b/scratch/2027.html';

const TOKENS: Record<UserRole, string> = {
  viewer: 'tok_b5b_viewer_0123456789abcdef',
  technician: 'tok_b5b_tech_0123456789abcdef',
  manager: 'tok_b5b_manager_0123456789abcdef',
  admin: 'tok_b5b_admin_0123456789abcdef',
};

const CSRF_TOKENS: Record<UserRole, string> = {
  viewer: 'csrf_b5b_viewer_0123456789abcdef',
  technician: 'csrf_b5b_tech_0123456789abcdef',
  manager: 'csrf_b5b_manager_0123456789abcdef',
  admin: 'csrf_b5b_admin_0123456789abcdef',
};

const ACTOR: DemoUser = {
  userId: 'u-admin',
  fullName: 'מנהל בדיקה',
  username: 'admin',
  role: 'admin',
  unit: 'Unit A',
  email: 'admin@example.test',
  phone: '050-0000000',
  isDemoAccount: false,
};

function createD1Adapter(sqlite: DatabaseSync): D1Database {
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
    async exec(sql: string) {
      sqlite.exec(sql);
      return {count: 0, duration: 0};
    },
    async dump() {
      return new ArrayBuffer(0);
    },
  } as unknown as D1Database;
}

function applyMigrations(sqlite: DatabaseSync) {
  sqlite.exec('PRAGMA foreign_keys = ON');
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

async function seedUnitsAndUsers(sqlite: DatabaseSync) {
  const nowIso = new Date(BASE_TIME_MS).toISOString();
  const absExpiresIso = new Date(BASE_TIME_MS + 60 * 60 * 1000).toISOString();
  const idleExpiresIso = new Date(BASE_TIME_MS + DEFAULT_SESSION_IDLE_TIMEOUT_MS).toISOString();

  sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-a', 'Unit A', 'UA', nowIso, nowIso);
  sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-b', 'Unit B', 'UB', nowIso, nowIso);

  for (const role of ALL_ROLES) {
    sqlite.prepare('INSERT INTO roles VALUES (?, ?, 1, ?, ?)').run(role, role, nowIso, nowIso);
    for (const perm of getPermissionsForRole(role)) {
      sqlite.prepare('INSERT INTO role_permissions VALUES (?, ?, ?)').run(role, perm, nowIso);
    }
    sqlite
      .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .run(`u-${role}`, 'unit-a', role, `user_${role}`, role, null, null, null, nowIso, nowIso);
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
}

describe('parsePhoneNumbers & toTelHref', () => {
  it('splits multi-phone vendor entries into separate valid tel: links', () => {
    expect(parsePhoneNumbers('02-9904603 / 02-9904690')).toEqual(['02-9904603', '02-9904690']);
    expect(parsePhoneNumbers('09-8654545 / 054-6860902')).toEqual(['09-8654545', '054-6860902']);
    expect(toTelHref('02-9904603')).toBe('tel:02-9904603');
    expect(toTelHref('054-6860902')).toBe('tel:054-6860902');
    expect(parsePhoneNumbers('1-800-43-43-43')).toEqual(['1-800-43-43-43']);
    expect(parsePhoneNumbers('')).toEqual([]);
    expect(parsePhoneNumbers('   ')).toEqual([]);
  });
});

describe('Batch 5B API routes, RBAC, metadata, global search & unit isolation', () => {
  let sqlite: DatabaseSync;
  let d1: D1Database;

  beforeEach(async () => {
    setClockProvider(() => new Date(BASE_TIME_MS));
    sqlite = new DatabaseSync(':memory:');
    applyMigrations(sqlite);
    await seedUnitsAndUsers(sqlite);
    const nowIso = new Date(BASE_TIME_MS).toISOString();
    sqlite
      .prepare('INSERT INTO locations VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .run('loc-a1', 'unit-a', 'מבנה ראשי', null, 'אספקה סטרילית', null, nowIso, nowIso);
    sqlite
      .prepare('INSERT INTO equipment_categories VALUES (?, ?, ?, ?, 1, ?, ?)')
      .run('cat-a1', 'unit-a', 'עיקור ושטיפה', 'אוטוקלבים', nowIso, nowIso);
    sqlite
      .prepare(
        'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, manufacturer, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
      )
      .run('EQ-META-1', 'unit-a', 'cat-a1', 'loc-a1', 'אוטוקלב ראשי', 'אוטוקלבים', 'individual', 1, 'Tuttnauer', 'active', 0, nowIso, nowIso);
    sqlite
      .prepare(
        'INSERT INTO equipment_metadata (eq_id, unit_id, service_vendor, technical_spec, coverage_status, form_code, maintenance_policy, notes, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)',
      )
      .run('EQ-META-1', 'unit-a', 'Tuttnauer', '1,000 ליטר', 'מכוסה מלא', 'autoclaves', 'חודשי', 'הערת מקור בדיקה', nowIso);
    sqlite
      .prepare(
        'INSERT INTO contacts (contact_id, unit_id, name, role_title, department_or_vendor, kind, phone, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, 0, ?, ?)',
      )
      .run('cnt-b1', 'unit-b', 'Unit B Secret Vendor', 'Private', 'Other', 'vendor', '03-9999999', nowIso, nowIso);
    d1 = createD1Adapter(sqlite);
  });

  afterEach(() => {
    setClockProvider(null);
    sqlite.close();
  });

  function makeService(role: UserRole) {
    const client = new MechanixApiClient({
      baseUrl: 'https://mechanix.test/api/v1',
      getCsrfToken: () => CSRF_TOKENS[role],
      fetchImpl: (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set('cookie', `mechanix_session=${TOKENS[role]}; mechanix_csrf=${CSRF_TOKENS[role]}`);
        headers.set('origin', 'https://mechanix.test');
        return Promise.resolve(apiApp.request(String(input), {...init, headers}, {DB: d1, APP_ENV: 'test'}));
      },
    });
    return createMechanixDataService('api', client);
  }

  it('supports contacts CRUD with empty/multi-phone values, RBAC, and unit isolation', async () => {
    const viewerSvc = makeService('viewer');
    const techSvc = makeService('technician');
    const adminSvc = makeService('admin');

    const createdNoPhone = await adminSvc.createContact(ACTOR, {
      name: 'שינדלר',
      roleTitle: '3 מעליות — פגייה',
      departmentOrVendor: 'מעליות',
      kind: 'service_provider',
      phone: '',
    });
    expect(createdNoPhone.ok).toBe(true);
    if (!createdNoPhone.ok) return;
    expect(createdNoPhone.data.phone).toBe('');

    const createdMultiPhone = await adminSvc.createContact(ACTOR, {
      name: 'Tuttnauer',
      roleTitle: 'אוטוקלבים',
      departmentOrVendor: 'עיקור ושטיפה',
      kind: 'vendor',
      phone: '02-9904603 / 02-9904690',
    });
    expect(createdMultiPhone.ok).toBe(true);

    // Technician cannot create contacts
    const techDenied = await techSvc.createContact(ACTOR, {
      name: 'Blocked',
      roleTitle: 'Test',
      departmentOrVendor: 'Test',
      kind: 'vendor',
      phone: '03-1111111',
    });
    expect(techDenied.ok).toBe(false);

    // Viewer sees unit-a contacts only (never unit-b)
    const list = await viewerSvc.getContactsPreview({includeArchived: false});
    expect(list.map((c) => c.name)).toContain('שינדלר');
    expect(list.map((c) => c.name)).not.toContain('Unit B Secret Vendor');

    // Archive and restore
    const archived = await adminSvc.setContactArchived(ACTOR, createdNoPhone.data.contactId, true);
    expect(archived.ok).toBe(true);
    expect((await viewerSvc.getContactsPreview({includeArchived: false})).some((c) => c.name === 'שינדלר')).toBe(false);
    expect((await viewerSvc.getContactsPreview({includeArchived: true})).some((c) => c.name === 'שינדלר')).toBe(true);
  });

  it('supports knowledge entries CRUD (preserving parts) and RBAC', async () => {
    const techSvc = makeService('technician');
    const adminSvc = makeService('admin');
    const viewerSvc = makeService('viewer');

    const created = await techSvc.addKnowledgeEntry(ACTOR, {
      kind: 'fault',
      title: 'Miele — F2082',
      errorCode: 'F2082',
      equipmentFamily: 'מכונות שטיפה',
      summary: 'המכונה מפסיקה באמצע',
      parts: 'מסנן גס G-100',
      resolutionInstructions: ['איפוס טיימר פילטרים'],
    });
    expect(created.ok).toBe(true);
    if (!created.ok) return;
    expect(created.data.parts).toBe('מסנן גס G-100');

    // Technician cannot archive
    const archDenied = await techSvc.setKnowledgeEntryArchived(ACTOR, created.data.docId, true);
    expect(archDenied.ok).toBe(false);

    const archived = await adminSvc.setKnowledgeEntryArchived(ACTOR, created.data.docId, true);
    expect(archived.ok).toBe(true);
    expect(await viewerSvc.getKnowledgeEntries({includeArchived: false})).toHaveLength(0);
    expect(await viewerSvc.getKnowledgeEntries({includeArchived: true})).toHaveLength(1);
  });

  it('enforces pending_verification default and RBAC for vendor certificates and alert window', async () => {
    const techSvc = makeService('technician');
    const managerSvc = makeService('manager');
    const adminSvc = makeService('admin');

    const added = await techSvc.addVendorCertificate(ACTOR, {
      vendorName: 'יגב',
      certificateType: 'אישור שירות שנתי',
      certificateNumber: 'CERT-2027-01',
      issuedIso: '2026-12-01',
      expiresIso: '2027-12-01',
    });
    expect(added.ok).toBe(true);
    if (!added.ok) return;
    expect(added.data.verificationStatus).toBe('pending_verification');

    const techVerify = await techSvc.verifyVendorCertificate(ACTOR, added.data.certId);
    expect(techVerify.ok).toBe(false);

    const mgrVerify = await managerSvc.verifyVendorCertificate(ACTOR, added.data.certId);
    expect(mgrVerify.ok).toBe(true);
    if (!mgrVerify.ok) return;
    expect(mgrVerify.data.verificationStatus).toBe('verified');

    expect(await adminSvc.setCertificateAlertDays(60)).toBe(60);
    const fetched = await techSvc.getVendorCertificates({includeArchived: false});
    expect(fetched.alertWindowDays).toBe(60);
    expect(fetched.items).toHaveLength(1);

    await expect(adminSvc.setCertificateAlertDays(400)).rejects.toBeInstanceOf(ApiClientError);
  });

  it('returns equipment_metadata fields and searches globally across equipment, knowledge, and contacts', async () => {
    const adminSvc = makeService('admin');
    await adminSvc.createContact(ACTOR, {
      name: 'Tuttnauer',
      roleTitle: 'שירות',
      departmentOrVendor: 'עיקור ושטיפה',
      kind: 'vendor',
      phone: '02-9904603 / 02-9904690',
    });
    await adminSvc.addKnowledgeEntry(ACTOR, {
      kind: 'fault',
      title: 'תקלת Tuttnauer',
      summary: 'בדיקת לחץ',
    });

    const eq = await adminSvc.getEquipmentById('EQ-META-1');
    expect(eq?.serviceVendor).toBe('Tuttnauer');
    expect(eq?.technicalSpec).toBe('1,000 ליטר');
    expect(eq?.notes).toBe('הערת מקור בדיקה');

    const global = await adminSvc.searchGlobal('Tuttnauer');
    expect(global.equipment.map((e) => e.eqId)).toContain('EQ-META-1');
    expect(global.contacts.map((c) => c.name)).toContain('Tuttnauer');
    expect(global.knowledge.map((k) => k.title)).toContain('תקלת Tuttnauer');
  });
});

describe('2027 Master Portal extractor & idempotent SQLite importer', () => {
  it('rejects corrupted source counts', () => {
    const bad = {
      meta: {generatedDate: '', totalUnits: 0, equipUnits: 0, equipRows: 0, bedsUnits: 0, bedsDepts: 0, scheduleGroups: 0, formsCount: 0, openGaps: 0},
      months: [],
      scheduleMatrix: [],
      monthlyTotals: [],
      spec: [],
      equipment: [],
      checklists: [],
      serials: [],
      beds: [],
      faults: [],
      contacts: [],
      gaps: [],
    } satisfies Portal2027Data;
    expect(() => verifyPortal2027Counts(bad)).toThrow(/PORTAL_DATA verification failed/);
  });

  const hasSource = existsSync(SCRATCH_2027_PATH);
  it.skipIf(!hasSource)(
    'extracts all 14 source counts, reuses pre-existing categories, and imports idempotently with zero duplicates',
    () => {
      const html = readFileSync(SCRATCH_2027_PATH, 'utf8');
      const data = extractPortal2027Data(html);

      const sqlite = new DatabaseSync(':memory:');
      try {
        applyMigrations(sqlite);
        const nowIso = '2026-12-29T04:00:00.000Z';
        sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-bz', 'ברזילי', 'BZ', nowIso, nowIso);
        sqlite.prepare('INSERT INTO roles VALUES (?, ?, 1, ?, ?)').run('admin', 'מנהל', nowIso, nowIso);
        sqlite
          .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
          .run('u-admin', 'unit-bz', 'admin', 'admin', 'מנהל', null, null, null, nowIso, nowIso);
        // Pre-existing category should be reused rather than colliding on (unit_id, name) unique constraint
        sqlite
          .prepare('INSERT INTO equipment_categories VALUES (?, ?, ?, ?, 1, ?, ?)')
          .run('cat-existing-sterile', 'unit-bz', 'עיקור ושטיפה', 'קיים', nowIso, nowIso);

        const existingRefs = {
          categoryIdsByName: new Map([['עיקור ושטיפה', 'cat-existing-sterile']]),
        };

        const run1 = build2027ImportBundle(data, 'unit-bz', 'u-admin', nowIso, existingRefs);
        applyBundleToSqlite(sqlite as unknown as SqliteLike, run1);

        const countOf = (table: string) =>
          Number((sqlite.prepare(`SELECT COUNT(*) AS c FROM ${table}`).get() as {c: number}).c);
        const unitSum = Number(
          (sqlite.prepare('SELECT SUM(quantity) AS s FROM equipment').get() as {s: number}).s,
        );

        expect(countOf('equipment')).toBe(161);
        expect(unitSum).toBe(714);
        expect(countOf('equipment_metadata')).toBe(161);
        expect(countOf('inspection_templates')).toBe(15);
        expect(countOf('contacts')).toBe(21);
        expect(countOf('knowledge_entries')).toBe(27);
        expect(countOf('signed_inspections')).toBe(0);
        expect(countOf('equipment_categories')).toBe(6);
        expect(sqlite.prepare('PRAGMA foreign_key_check').all()).toEqual([]);

        // Verify reused category ID
        const eq1 = sqlite.prepare("SELECT category_id, serial_number, is_unscheduled FROM equipment WHERE eq_id = 'BZ-EQ-001'").get() as {
          category_id: string;
          serial_number: string | null;
          is_unscheduled: number;
        };
        expect(eq1.category_id).toBe('cat-existing-sterile');
        expect(eq1.serial_number).toBeNull();
        expect(eq1.is_unscheduled).toBe(0);

        // Verify dental autoclaves & 11 uncovered units & exam beds have 0 schedules
        const dental = sqlite.prepare("SELECT is_unscheduled FROM equipment WHERE eq_id = 'BZ-EQ-003'").get() as {is_unscheduled: number};
        expect(dental.is_unscheduled).toBe(1);
        const dentalSched = Number((sqlite.prepare("SELECT COUNT(*) AS c FROM maintenance_schedules WHERE eq_id = 'BZ-EQ-003'").get() as {c: number}).c);
        expect(dentalSched).toBe(0);

        const orSched = Number((sqlite.prepare("SELECT COUNT(*) AS c FROM maintenance_schedules WHERE eq_id = 'BZ-EQ-002'").get() as {c: number}).c);
        expect(orSched).toBe(1);

        const uncoveredSched = Number(
          (sqlite.prepare(
            "SELECT COUNT(*) AS c FROM maintenance_schedules WHERE eq_id IN ('BZ-EQ-005','BZ-EQ-006','BZ-EQ-007','BZ-EQ-009','BZ-EQ-011','BZ-EQ-110','BZ-EQ-111','BZ-EQ-112')",
          ).get() as {c: number}).c,
        );
        expect(uncoveredSched).toBe(0);

        const examSched = Number(
          (sqlite.prepare("SELECT COUNT(*) AS c FROM maintenance_schedules WHERE eq_id LIKE 'BZ-BED-X-%'").get() as {c: number}).c,
        );
        expect(examSched).toBe(0);

        const beforeRun2 = {
          equipment: countOf('equipment'),
          schedules: countOf('maintenance_schedules'),
          templates: countOf('inspection_templates'),
          contacts: countOf('contacts'),
          knowledge: countOf('knowledge_entries'),
          categories: countOf('equipment_categories'),
          locations: countOf('locations'),
          metadata: countOf('equipment_metadata'),
        };

        // Second idempotent run
        const run2 = build2027ImportBundle(data, 'unit-bz', 'u-admin', '2026-12-29T04:05:00.000Z', existingRefs);
        applyBundleToSqlite(sqlite as unknown as SqliteLike, run2);

        expect({
          equipment: countOf('equipment'),
          schedules: countOf('maintenance_schedules'),
          templates: countOf('inspection_templates'),
          contacts: countOf('contacts'),
          knowledge: countOf('knowledge_entries'),
          categories: countOf('equipment_categories'),
          locations: countOf('locations'),
          metadata: countOf('equipment_metadata'),
        }).toEqual(beforeRun2);
        expect(countOf('audit_logs')).toBe(2);
      } finally {
        sqlite.close();
      }
    },
  );
});
