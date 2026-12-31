// @vitest-environment node
import {readdirSync, readFileSync} from 'node:fs';
import path from 'node:path';
import {DatabaseSync, type SQLInputValue} from 'node:sqlite';
import type {D1Database} from '@cloudflare/workers-types';
import {afterEach, beforeEach, describe, expect, it} from 'vitest';
import {setClockProvider} from '../../shared/domain/clock';
import {getPermissionsForRole} from '../../shared/domain/permissions';
import type {DemoUser, TechnicalDocumentRecord, UserRole} from '../../shared/types/domain';
import {DEFAULT_SESSION_IDLE_TIMEOUT_MS, hashOpaqueToken} from '../../server/auth/session';
import {apiApp} from '../../server/index';
import {MechanixApiClient} from '../../src/services/apiClient';
import {createMechanixDataService} from '../../src/services/providerFactory';

const BASE_TIME_MS = Date.parse('2026-12-27T10:00:00.000Z');
const ALL_ROLES: readonly UserRole[] = ['viewer', 'technician', 'manager', 'admin'];

const TOKENS: Record<UserRole, string> = {
  viewer: 'tok_b5c_viewer_0123456789abcdef',
  technician: 'tok_b5c_tech_0123456789abcdef',
  manager: 'tok_b5c_manager_0123456789abcdef',
  admin: 'tok_b5c_admin_0123456789abcdef',
};

const CSRF_TOKENS: Record<UserRole, string> = {
  viewer: 'csrf_b5c_viewer_0123456789abcdef',
  technician: 'csrf_b5c_tech_0123456789abcdef',
  manager: 'csrf_b5c_manager_0123456789abcdef',
  admin: 'csrf_b5c_admin_0123456789abcdef',
};

const ACTOR_PLACEHOLDER: DemoUser = {
  userId: 'u-admin',
  fullName: 'מנהל בדיקה',
  username: 'admin',
  role: 'admin',
  unit: 'Unit A',
  email: 'admin@example.test',
  phone: '050-0000000',
  isDemoAccount: true,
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
    async batch(statements: {all: () => Promise<unknown>; run: () => Promise<unknown>}[]) {
      sqlite.exec('BEGIN IMMEDIATE');
      try {
        const out = [];
        for (const s of statements) {
          // Drizzle's `.returning()` statements read rows back via `.all()` / `.raw()`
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

async function seedFixtures(sqlite: DatabaseSync) {
  const nowIso = new Date(BASE_TIME_MS).toISOString();
  const absExpiresIso = new Date(BASE_TIME_MS + 60 * 60 * 1000).toISOString();
  const idleExpiresIso = new Date(BASE_TIME_MS + DEFAULT_SESSION_IDLE_TIMEOUT_MS).toISOString();

  sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-a', 'Unit A', 'UA', nowIso, nowIso);
  sqlite.prepare('INSERT INTO units VALUES (?, ?, ?, 1, ?, ?)').run('unit-b', 'Unit B', 'UB', nowIso, nowIso);

  const labels: Record<UserRole, string> = {
    viewer: 'צופה',
    technician: 'טכנאי',
    manager: 'מנהל תחום',
    admin: 'מנהל מערכת',
  };

  for (const role of ALL_ROLES) {
    sqlite.prepare('INSERT INTO roles VALUES (?, ?, 1, ?, ?)').run(role, labels[role], nowIso, nowIso);
    for (const perm of getPermissionsForRole(role)) {
      sqlite.prepare('INSERT INTO role_permissions VALUES (?, ?, ?)').run(role, perm, nowIso);
    }
    sqlite
      .prepare('INSERT INTO users VALUES (?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .run(`u-${role}`, 'unit-a', role, `user_${role}`, labels[role], null, null, null, nowIso, nowIso);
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
    .run('loc-b1', 'unit-b', 'Building B', '1', 'Dept B1', null, nowIso, nowIso);

  sqlite
    .prepare('INSERT INTO equipment_categories VALUES (?, ?, ?, ?, 1, ?, ?)')
    .run('cat-a', 'unit-a', 'Sterilization', 'Autoclaves', nowIso, nowIso);
  sqlite
    .prepare('INSERT INTO equipment_categories VALUES (?, ?, ?, ?, 1, ?, ?)')
    .run('cat-b', 'unit-b', 'HVAC', 'Chillers', nowIso, nowIso);

  const insertEq = sqlite.prepare(
    'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, serial_number, asset_number, qr_code, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, ?, ?)',
  );
  insertEq.run('EQ-ACT-1', 'unit-a', 'cat-a', 'loc-a1', 'Autoclave Active', 'Autoclaves', 'individual', 1, 'SN-A1', 'AS-A1', 'QR-A1', 'active', 0, nowIso, nowIso);
  insertEq.run('EQ-B-1', 'unit-b', 'cat-b', 'loc-b1', 'Unit B Chiller', 'Chillers', 'individual', 1, 'SN-B1', 'AS-B1', 'QR-B1', 'active', 1, nowIso, nowIso);

  const insertContact = sqlite.prepare(
    'INSERT INTO contacts (contact_id, unit_id, name, role_title, department_or_vendor, kind, phone, email, linked_equipment_ids_json, service_agreement_start_iso, service_agreement_end_iso, notes, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)',
  );
  insertContact.run(
    'contact-a1', 'unit-a', 'Vendor Rep A', 'Service Manager', 'Acme Sterilization Ltd', 'vendor',
    '03-0000000', null, null, null, null, null, nowIso, nowIso,
  );
  insertContact.run(
    'contact-b1', 'unit-b', 'Vendor Rep B', 'Service Manager', 'Beta HVAC Ltd', 'vendor',
    '03-1111111', null, null, null, null, null, nowIso, nowIso,
  );
}

function authHeaders(role: UserRole, includeCsrf = true): Record<string, string> {
  const headers: Record<string, string> = {
    cookie: includeCsrf
      ? `mechanix_session=${TOKENS[role]}; mechanix_csrf=${CSRF_TOKENS[role]}`
      : `mechanix_session=${TOKENS[role]}`,
    'content-type': 'application/json',
  };
  if (includeCsrf) {
    headers['x-csrf-token'] = CSRF_TOKENS[role];
  }
  return headers;
}

const VALID_DOC_BODY = {
  title: 'חוברת הפעלה לאוטוקלב',
  category: 'manual',
  referenceCode: 'MAN-AUTO-01',
  version: '2.1',
  documentDateIso: '2026-11-01',
  description: 'חוברת הפעלה ותחזוקה שוטפת',
  linkedEquipmentIds: ['EQ-ACT-1'],
  linkedContactId: 'contact-a1',
};

type DocResponse = {data: TechnicalDocumentRecord};
type DocListResponse = {data: TechnicalDocumentRecord[]};
type ErrorResponse = {error: {code: string; message: string}};

describe('Batch 5C — Technical Documents Backend, D1 Migration 0005 & ApiMechanixService', () => {
  let sqlite: DatabaseSync;
  let d1: D1Database;

  beforeEach(async () => {
    setClockProvider(() => new Date(BASE_TIME_MS));
    sqlite = new DatabaseSync(':memory:');
    sqlite.exec('PRAGMA foreign_keys = ON;');
    applyLocalMigrations(sqlite);
    await seedFixtures(sqlite);
    d1 = createTransactionalSqliteD1Adapter(sqlite);
  });

  afterEach(() => {
    sqlite.close();
    setClockProvider(null);
  });

  async function createDocViaHttp(role: UserRole = 'technician'): Promise<TechnicalDocumentRecord> {
    const res = await apiApp.request(
      'http://localhost/api/v1/documents',
      {method: 'POST', headers: authHeaders(role), body: JSON.stringify(VALID_DOC_BODY)},
      {DB: d1},
    );
    expect(res.status).toBe(201);
    return ((await res.json()) as DocResponse).data;
  }

  it('applies migration 0005 creating technical_documents with the expected columns and index', () => {
    const columns = sqlite
      .prepare('PRAGMA table_info(technical_documents)')
      .all() as {name: string}[];
    expect(columns.map((c) => c.name)).toEqual([
      'doc_id',
      'unit_id',
      'title',
      'category',
      'reference_code',
      'version',
      'document_date_iso',
      'description',
      'linked_equipment_ids_json',
      'contact_id',
      'supplier_name',
      'external_url',
      'storage_provider',
      'storage_object_key',
      'file_name',
      'mime_type',
      'file_size_bytes',
      'is_archived',
      'archived_at',
      'created_at',
      'updated_at',
    ]);
    const indexes = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type = 'index' AND tbl_name = 'technical_documents'",
      )
      .all() as {name: string}[];
    expect(indexes.map((i) => i.name)).toContain('technical_documents_unit_archived_idx');
  });

  it('supports the full document lifecycle over HTTP with RBAC, derivations, archive and restore', async () => {
    // Viewer lacks report_corrective_action and cannot create
    const viewerCreate = await apiApp.request(
      'http://localhost/api/v1/documents',
      {method: 'POST', headers: authHeaders('viewer'), body: JSON.stringify(VALID_DOC_BODY)},
      {DB: d1},
    );
    expect(viewerCreate.status).toBe(403);

    // Technician creates; supplierName is derived from the linked contact and
    // storage stays 'none' without a file name
    const created = await createDocViaHttp('technician');
    expect(created.docId).toMatch(/^tdoc-/);
    expect(created.title).toBe(VALID_DOC_BODY.title);
    expect(created.supplierName).toBe('Acme Sterilization Ltd');
    expect(created.linkedEquipmentIds).toEqual(['EQ-ACT-1']);
    expect(created.linkedContactId).toBe('contact-a1');
    expect(created.storageProvider).toBe('none');
    expect(created.storageObjectKey).toBeUndefined();
    expect(created.isArchived).toBe(false);

    // List + server-side search
    const listRes = await apiApp.request(
      'http://localhost/api/v1/documents',
      {method: 'GET', headers: authHeaders('viewer')},
      {DB: d1},
    );
    expect(listRes.status).toBe(200);
    const list = ((await listRes.json()) as DocListResponse).data;
    expect(list.map((d) => d.docId)).toEqual([created.docId]);

    const searchHit = await apiApp.request(
      'http://localhost/api/v1/documents?q=MAN-AUTO',
      {method: 'GET', headers: authHeaders('viewer')},
      {DB: d1},
    );
    expect(((await searchHit.json()) as DocListResponse).data.map((d) => d.docId)).toEqual([
      created.docId,
    ]);
    const searchMiss = await apiApp.request(
      'http://localhost/api/v1/documents?q=no-such-text',
      {method: 'GET', headers: authHeaders('viewer')},
      {DB: d1},
    );
    expect(((await searchMiss.json()) as DocListResponse).data).toEqual([]);

    // Update with a file name flips storage to r2_pending with a derived object key
    const updateRes = await apiApp.request(
      `http://localhost/api/v1/documents/${created.docId}`,
      {
        method: 'PATCH',
        headers: authHeaders('technician'),
        body: JSON.stringify({
          ...VALID_DOC_BODY,
          title: 'חוברת הפעלה לאוטוקלב — מהדורה מעודכנת',
          version: '2.2',
          fileName: 'autoclave-manual.pdf',
        }),
      },
      {DB: d1},
    );
    expect(updateRes.status).toBe(200);
    const updated = ((await updateRes.json()) as DocResponse).data;
    expect(updated.version).toBe('2.2');
    expect(updated.storageProvider).toBe('r2_pending');
    expect(updated.storageObjectKey).toBe(
      `units/unit-a/documents/${created.docId}/autoclave-manual.pdf`,
    );
    expect(updated.fileName).toBe('autoclave-manual.pdf');

    // Technician cannot archive (approve_corrective_closure is manager+)
    const techArchive = await apiApp.request(
      `http://localhost/api/v1/documents/${created.docId}/archive`,
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({isArchived: true}),
      },
      {DB: d1},
    );
    expect(techArchive.status).toBe(403);

    // Manager archives; the document leaves the default list but stays with includeArchived
    const archiveRes = await apiApp.request(
      `http://localhost/api/v1/documents/${created.docId}/archive`,
      {
        method: 'POST',
        headers: authHeaders('manager'),
        body: JSON.stringify({isArchived: true}),
      },
      {DB: d1},
    );
    expect(archiveRes.status).toBe(200);
    const archived = ((await archiveRes.json()) as DocResponse).data;
    expect(archived.isArchived).toBe(true);
    expect(archived.archivedAtIso).toBeDefined();

    const activeList = await apiApp.request(
      'http://localhost/api/v1/documents',
      {method: 'GET', headers: authHeaders('viewer')},
      {DB: d1},
    );
    expect(((await activeList.json()) as DocListResponse).data).toEqual([]);
    const allList = await apiApp.request(
      'http://localhost/api/v1/documents?includeArchived=true',
      {method: 'GET', headers: authHeaders('viewer')},
      {DB: d1},
    );
    expect(((await allList.json()) as DocListResponse).data.map((d) => d.docId)).toEqual([
      created.docId,
    ]);

    // Manager restores; archivedAtIso clears
    const restoreRes = await apiApp.request(
      `http://localhost/api/v1/documents/${created.docId}/archive`,
      {
        method: 'POST',
        headers: authHeaders('manager'),
        body: JSON.stringify({isArchived: false}),
      },
      {DB: d1},
    );
    expect(restoreRes.status).toBe(200);
    const restored = ((await restoreRes.json()) as DocResponse).data;
    expect(restored.isArchived).toBe(false);
    expect(restored.archivedAtIso).toBeUndefined();
  });

  it('rejects invalid payloads and dangling references with 400 VALIDATION_ERROR', async () => {
    const post = (body: Record<string, unknown>) =>
      apiApp.request(
        'http://localhost/api/v1/documents',
        {method: 'POST', headers: authHeaders('technician'), body: JSON.stringify(body)},
        {DB: d1},
      );

    // version: undefined is dropped by JSON.stringify, so the field is missing entirely
    expect((await post({...VALID_DOC_BODY, version: undefined})).status).toBe(400);

    expect(
      (await post({...VALID_DOC_BODY, externalUrl: 'ftp://files.example/manual.pdf'})).status,
    ).toBe(400);

    const missingEq = await post({...VALID_DOC_BODY, linkedEquipmentIds: ['EQ-MISSING']});
    expect(missingEq.status).toBe(400);
    const missingEqBody = (await missingEq.json()) as ErrorResponse;
    expect(missingEqBody.error.code).toBe('VALIDATION_ERROR');
    expect(missingEqBody.error.message).toContain('הציוד המשויך');

    // Equipment from another unit is not linkable either
    expect((await post({...VALID_DOC_BODY, linkedEquipmentIds: ['EQ-B-1']})).status).toBe(400);

    const missingContact = await post({...VALID_DOC_BODY, linkedContactId: 'contact-missing'});
    expect(missingContact.status).toBe(400);
    expect(((await missingContact.json()) as ErrorResponse).error.code).toBe('VALIDATION_ERROR');

    // Control: a valid https external URL is accepted
    const okRes = await post({...VALID_DOC_BODY, externalUrl: 'https://example.com/manual.pdf'});
    expect(okRes.status).toBe(201);
    expect(((await okRes.json()) as DocResponse).data.externalUrl).toBe(
      'https://example.com/manual.pdf',
    );
  });

  it('enforces unit isolation: cross-unit writes return 404 and lists do not leak', async () => {
    const created = await createDocViaHttp('technician');

    // Admin explicitly scoping to unit-b cannot touch the unit-a document
    const crossPatch = await apiApp.request(
      `http://localhost/api/v1/documents/${created.docId}?unitId=unit-b`,
      {
        method: 'PATCH',
        headers: authHeaders('admin'),
        body: JSON.stringify({...VALID_DOC_BODY, title: 'Cross Unit Edit'}),
      },
      {DB: d1},
    );
    expect(crossPatch.status).toBe(404);

    const unitBList = await apiApp.request(
      'http://localhost/api/v1/documents?unitId=unit-b',
      {method: 'GET', headers: authHeaders('admin')},
      {DB: d1},
    );
    expect(unitBList.status).toBe(200);
    expect(((await unitBList.json()) as DocListResponse).data).toEqual([]);

    // Non-admin cross-unit access is forbidden outright
    const managerCross = await apiApp.request(
      'http://localhost/api/v1/documents?unitId=unit-b',
      {method: 'GET', headers: authHeaders('manager', false)},
      {DB: d1},
    );
    expect(managerCross.status).toBe(403);
  });

  it('enforces CSRF protection on document POST and PATCH routes', async () => {
    const noCsrfPost = await apiApp.request(
      'http://localhost/api/v1/documents',
      {
        method: 'POST',
        headers: authHeaders('technician', false),
        body: JSON.stringify(VALID_DOC_BODY),
      },
      {DB: d1},
    );
    expect(noCsrfPost.status).toBe(403);

    const created = await createDocViaHttp('technician');
    const noCsrfPatch = await apiApp.request(
      `http://localhost/api/v1/documents/${created.docId}`,
      {
        method: 'PATCH',
        headers: authHeaders('technician', false),
        body: JSON.stringify(VALID_DOC_BODY),
      },
      {DB: d1},
    );
    expect(noCsrfPatch.status).toBe(403);
  });

  it('wires ApiMechanixService documents end-to-end including global search', async () => {
    const client = new MechanixApiClient({
      baseUrl: 'http://localhost/api/v1',
      getCsrfToken: () => CSRF_TOKENS.admin,
      fetchImpl: async (input, init) => {
        const headers = new Headers(init?.headers);
        headers.set('cookie', `mechanix_session=${TOKENS.admin}; mechanix_csrf=${CSRF_TOKENS.admin}`);
        return apiApp.request(String(input), {...init, headers}, {DB: d1});
      },
    });
    const service = createMechanixDataService('api', client);

    expect(await service.getTechnicalDocuments()).toEqual([]);

    const created = await service.createTechnicalDocument(ACTOR_PLACEHOLDER, {
      ...VALID_DOC_BODY,
      category: 'manual',
    });
    expect(created.ok).toBe(true);
    if (!created.ok) throw new Error('expected create to succeed');
    expect(created.data.docId).toMatch(/^tdoc-/);
    expect(created.data.supplierName).toBe('Acme Sterilization Ltd');

    const listed = await service.getTechnicalDocuments();
    expect(listed.map((d) => d.docId)).toEqual([created.data.docId]);

    const updated = await service.updateTechnicalDocument(ACTOR_PLACEHOLDER, created.data.docId, {
      ...VALID_DOC_BODY,
      category: 'manual',
      version: '3.0',
    });
    expect(updated.ok).toBe(true);
    if (!updated.ok) throw new Error('expected update to succeed');
    expect(updated.data.version).toBe('3.0');

    const search = await service.searchGlobal('MAN-AUTO');
    expect(search.documents?.map((d) => d.docId)).toEqual([created.data.docId]);

    const archived = await service.setTechnicalDocumentArchived(
      ACTOR_PLACEHOLDER,
      created.data.docId,
      true,
    );
    expect(archived.ok).toBe(true);
    expect(await service.getTechnicalDocuments()).toEqual([]);
    const withArchived = await service.getTechnicalDocuments({includeArchived: true});
    expect(withArchived.map((d) => d.docId)).toEqual([created.data.docId]);
    expect(withArchived[0].isArchived).toBe(true);
  });
});
