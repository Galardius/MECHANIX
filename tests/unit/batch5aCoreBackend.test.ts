// @vitest-environment node
import {readdirSync, readFileSync} from 'node:fs';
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
import {
  createMechanixDataService,
  DataProviderConfigError,
  resolveDataProviderMode,
} from '../../src/services/providerFactory';

const BASE_TIME_MS = Date.parse('2026-12-27T10:00:00.000Z');
const ALL_ROLES: readonly UserRole[] = ['viewer', 'technician', 'manager', 'admin'];

const TOKENS: Record<UserRole, string> = {
  viewer: 'tok_b5a_viewer_0123456789abcdef',
  technician: 'tok_b5a_tech_0123456789abcdef',
  manager: 'tok_b5a_manager_0123456789abcdef',
  admin: 'tok_b5a_admin_0123456789abcdef',
};

const CSRF_TOKENS: Record<UserRole, string> = {
  viewer: 'csrf_b5a_viewer_0123456789abcdef',
  technician: 'csrf_b5a_tech_0123456789abcdef',
  manager: 'csrf_b5a_manager_0123456789abcdef',
  admin: 'csrf_b5a_admin_0123456789abcdef',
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
  insertEq.run('EQ-MNT-1', 'unit-a', 'cat-a', 'loc-a1', 'Autoclave Maint', 'Autoclaves', 'individual', 1, 'SN-A2', 'AS-A2', 'QR-A2', 'maintenance', 0, nowIso, nowIso);
  insertEq.run('EQ-DWN-1', 'unit-a', 'cat-a', 'loc-a1', 'Autoclave Down', 'Autoclaves', 'individual', 1, null, null, null, 'down', 1, nowIso, nowIso);
  insertEq.run('EQ-B-1', 'unit-b', 'cat-b', 'loc-b1', 'Unit B Chiller', 'Chillers', 'individual', 1, 'SN-B1', 'AS-B1', 'QR-B1', 'active', 1, nowIso, nowIso);

  sqlite
    .prepare(
      'INSERT INTO maintenance_schedules (sched_id, unit_id, eq_id, title, frequency, policy, is_external_vendor, anchor_iso, next_due_iso, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)',
    )
    .run('sch-a1', 'unit-a', 'EQ-ACT-1', 'Monthly PM', 'monthly', 'fixed_calendar', 0, '2026-12-27', '2026-12-27', nowIso, nowIso);
  sqlite
    .prepare(
      'INSERT INTO maintenance_schedules (sched_id, unit_id, eq_id, title, frequency, policy, is_external_vendor, anchor_iso, next_due_iso, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)',
    )
    .run('sch-a2', 'unit-a', 'EQ-MNT-1', 'Quarterly Check', 'quarterly', 'floating', 0, '2026-12-27', '2027-01-15', nowIso, nowIso);

  const tplItems = JSON.stringify({
    requireNaJustification: true,
    items: [
      {index: 0, section: 'בטיחות', label: 'בדיקת אטימות דלת', isMandatory: true, isCritical: true},
      {index: 1, section: 'תפקוד', label: 'בדיקת חיישן לחץ', isMandatory: true, isCritical: false},
    ],
  });
  sqlite
    .prepare(
      'INSERT INTO inspection_templates (template_id, unit_id, title, model, equipment_family, version, items_json, is_archived, created_at, updated_at) VALUES (?, ?, ?, ?, ?, 1, ?, 0, ?, ?)',
    )
    .run('tpl-a1', 'unit-a', 'Autoclave Template', 'single_equipment', 'Autoclaves', tplItems, nowIso, nowIso);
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

describe('Batch 5A — Core Pilot Backend, D1 Migration 0003 & ApiMechanixService', () => {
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

  it('applies migration 0003 with all 8 new tables, non-circular signed_inspections, and equipment uniqueness', () => {
    const tableRows = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type = 'table' ORDER BY name")
      .all() as {name: string}[];
    const tableNames = tableRows.map((r) => r.name);

    for (const expected of [
      'maintenance_schedules',
      'inspection_templates',
      'signed_inspections',
      'corrective_actions',
      'corrective_action_history',
      'return_to_service_logs',
      'operational_alerts',
      'alert_reads',
    ]) {
      expect(tableNames).toContain(expected);
    }

    // No circular corrective_action_id column on signed_inspections
    const cols = sqlite.prepare('PRAGMA table_info(signed_inspections)').all() as {name: string}[];
    expect(cols.map((c) => c.name)).not.toContain('corrective_action_id');

    // Multiple NULL serial/asset values allowed in same unit
    const nowIso = new Date(BASE_TIME_MS).toISOString();
    expect(() =>
      sqlite
        .prepare(
          'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, serial_number, asset_number, qr_code, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, ?, 1, 1, ?, ?)',
        )
        .run('EQ-NULL-2', 'unit-a', 'cat-a', 'loc-a1', 'Second Null', 'Autoclaves', 'individual', 1, 'active', nowIso, nowIso),
    ).not.toThrow();

    // Duplicate non-null serial_number or asset_number rejected in same unit
    expect(() =>
      sqlite
        .prepare(
          'INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, serial_number, asset_number, qr_code, status, is_unscheduled, is_active, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, 1, 1, ?, ?)',
        )
        .run('EQ-DUP-SN', 'unit-a', 'cat-a', 'loc-a1', 'Dup SN', 'Autoclaves', 'individual', 1, 'SN-A1', 'active', nowIso, nowIso),
    ).toThrow(/UNIQUE/i);
  });

  it('enforces CSRF protection on Batch 5A POST and PATCH routes', async () => {
    const noCsrfPost = await apiApp.request(
      'http://localhost/api/v1/categories',
      {
        method: 'POST',
        headers: authHeaders('admin', false),
        body: JSON.stringify({name: 'NoCsrfCat'}),
      },
      {DB: d1},
    );
    expect(noCsrfPost.status).toBe(403);

    const badOriginPatch = await apiApp.request(
      'http://localhost/api/v1/schedules/sch-a1',
      {
        method: 'PATCH',
        headers: {...authHeaders('admin'), origin: 'https://evil.example'},
        body: JSON.stringify({
          eqId: 'EQ-ACT-1',
          title: 'Hacked',
          frequency: 'monthly',
          policy: 'fixed_calendar',
          isExternalVendor: false,
          anchorIso: '2026-12-27',
          nextDueIso: '2027-01-27',
        }),
      },
      {DB: d1},
    );
    expect(badOriginPatch.status).toBe(403);

    const deniedLogs = sqlite
      .prepare("SELECT action, outcome FROM audit_logs WHERE action = 'csrf:validation' AND outcome = 'denied'")
      .all();
    expect(deniedLogs.length).toBe(2);
  });

  it('enforces RBAC and unit isolation across Batch 5A routes and logs denied attempts', async () => {
    // Viewer cannot create equipment, schedule, template, inspection, or corrective action
    const viewerEq = await apiApp.request(
      'http://localhost/api/v1/equipment',
      {
        method: 'POST',
        headers: authHeaders('viewer'),
        body: JSON.stringify({
          eqId: 'EQ-VIEWER',
          name: 'Viewer Device',
          family: 'Autoclaves',
          category: 'Sterilization',
          recordKind: 'individual',
          quantity: 1,
          building: 'Building A',
          department: 'Dept A1',
          status: 'active',
          isUnscheduled: true,
        }),
      },
      {DB: d1},
    );
    expect(viewerEq.status).toBe(403);

    // Technician cannot create schedules or templates
    const techSched = await apiApp.request(
      'http://localhost/api/v1/schedules',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({
          eqId: 'EQ-ACT-1',
          title: 'Unauthorized Sched',
          frequency: 'monthly',
          policy: 'fixed_calendar',
          isExternalVendor: false,
          anchorIso: '2026-12-27',
          nextDueIso: '2027-01-27',
        }),
      },
      {DB: d1},
    );
    expect(techSched.status).toBe(403);

    // Cross-unit query denied for non-admin
    const crossUnit = await apiApp.request(
      'http://localhost/api/v1/schedules?unitId=unit-b',
      {method: 'GET', headers: authHeaders('manager', false)},
      {DB: d1},
    );
    expect(crossUnit.status).toBe(403);

    const denials = sqlite
      .prepare("SELECT actor_user_id, action FROM audit_logs WHERE outcome = 'denied'")
      .all() as {actor_user_id: string; action: string}[];
    expect(denials.length).toBeGreaterThanOrEqual(3);
  });

  it('validates inspections atomically: passed updates schedule, passed_with_issues opens CA+alert, never changes equipment.status', async () => {
    // All-NA blocked with 400 and zero DB writes
    const allNaRes = await apiApp.request(
      'http://localhost/api/v1/inspections',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({
          eqId: 'EQ-ACT-1',
          templateId: 'tpl-a1',
          schedId: 'sch-a1',
          inspectionDate: '2026-12-27',
          signatureName: 'טכנאי חותם',
          itemsSnapshot: [
            {index: 0, label: 'בדיקת אטימות דלת', value: 'na', note: 'לא פעיל'},
            {index: 1, label: 'בדיקת חיישן לחץ', value: 'na', note: 'לא פעיל'},
          ],
        }),
      },
      {DB: d1},
    );
    expect(allNaRes.status).toBe(400);
    expect((sqlite.prepare('SELECT COUNT(*) AS c FROM signed_inspections').get() as {c: number}).c).toBe(0);

    // Missing NA justification blocked with 400
    const missingNaReason = await apiApp.request(
      'http://localhost/api/v1/inspections',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({
          eqId: 'EQ-ACT-1',
          templateId: 'tpl-a1',
          inspectionDate: '2026-12-27',
          signatureName: 'טכנאי חותם',
          itemsSnapshot: [
            {index: 0, label: 'בדיקת אטימות דלת', value: 'pass'},
            {index: 1, label: 'בדיקת חיישן לחץ', value: 'na', note: '   '},
          ],
        }),
      },
      {DB: d1},
    );
    expect(missingNaReason.status).toBe(400);

    // Mismatched schedule eqId rejected with 400
    const badSched = await apiApp.request(
      'http://localhost/api/v1/inspections',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({
          eqId: 'EQ-ACT-1',
          templateId: 'tpl-a1',
          schedId: 'sch-a2', // belongs to EQ-MNT-1
          inspectionDate: '2026-12-27',
          signatureName: 'טכנאי חותם',
          itemsSnapshot: [
            {index: 0, label: 'בדיקת אטימות דלת', value: 'pass'},
            {index: 1, label: 'בדיקת חיישן לחץ', value: 'pass'},
          ],
        }),
      },
      {DB: d1},
    );
    expect(badSched.status).toBe(400);

    // Valid passed inspection updates linked schedule cleanly
    const passRes = await apiApp.request(
      'http://localhost/api/v1/inspections',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({
          eqId: 'EQ-ACT-1',
          templateId: 'tpl-a1',
          schedId: 'sch-a1',
          inspectionDate: '2026-12-27',
          signatureName: 'טכנאי חותם',
          itemsSnapshot: [
            {index: 0, label: 'בדיקת אטימות דלת', value: 'pass'},
            {index: 1, label: 'בדיקת חיישן לחץ', value: 'pass'},
          ],
        }),
      },
      {DB: d1},
    );
    expect(passRes.status).toBe(201);
    const schedRow = sqlite
      .prepare('SELECT last_completed_iso, next_due_iso FROM maintenance_schedules WHERE sched_id = ?')
      .get('sch-a1') as {last_completed_iso: string; next_due_iso: string};
    expect(schedRow.last_completed_iso).toBe('2026-12-27');
    expect(schedRow.next_due_iso).toBe('2027-01-27');

    // passed_with_issues on DOWN equipment MUST open CA + history + alert and NEVER set equipment active
    const issuesRes = await apiApp.request(
      'http://localhost/api/v1/inspections',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({
          eqId: 'EQ-DWN-1',
          templateId: 'tpl-a1',
          inspectionDate: '2026-12-27',
          signatureName: 'טכנאי חותם',
          itemsSnapshot: [
            {index: 0, label: 'בדיקת אטימות דלת', value: 'fail', note: 'אטם קרוע'},
            {index: 1, label: 'בדיקת חיישן לחץ', value: 'pass'},
          ],
        }),
      },
      {DB: d1},
    );
    expect(issuesRes.status).toBe(201);
    const issuesBody = (await issuesRes.json()) as {data: {result: string; correctiveActionId: string}};
    expect(issuesBody.data.result).toBe('passed_with_issues');
    expect(issuesBody.data.correctiveActionId).toBeTruthy();

    const downEq = sqlite.prepare('SELECT status FROM equipment WHERE eq_id = ?').get('EQ-DWN-1') as {
      status: string;
    };
    expect(downEq.status).toBe('down');
    expect((sqlite.prepare('SELECT COUNT(*) AS c FROM corrective_actions').get() as {c: number}).c).toBe(1);
    expect((sqlite.prepare('SELECT COUNT(*) AS c FROM corrective_action_history').get() as {c: number}).c).toBe(1);
    expect((sqlite.prepare('SELECT COUNT(*) AS c FROM operational_alerts WHERE is_resolved = 0').get() as {c: number}).c).toBe(1);
  });

  it('keeps alert reads separate from resolution, restricts CA closure, and enforces RTS RBAC', async () => {
    // Open corrective action via API
    const createCa = await apiApp.request(
      'http://localhost/api/v1/corrective-actions',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({
          eqId: 'EQ-ACT-1',
          title: 'דליפת לחץ',
          description: 'נדרשת החלפת אטם',
          severity: 'high',
          dueIso: '2027-01-03',
        }),
      },
      {DB: d1},
    );
    expect(createCa.status).toBe(201);
    const caId = ((await createCa.json()) as {data: {actionId: string}}).data.actionId;

    // Fetch alerts and mark read -> alert_reads populated, is_resolved MUST remain 0
    const alertsRes = await apiApp.request(
      'http://localhost/api/v1/alerts',
      {method: 'GET', headers: authHeaders('technician', false)},
      {DB: d1},
    );
    const alertId = ((await alertsRes.json()) as {data: {alertId: string; unread: boolean}[]}).data[0].alertId;
    const readRes = await apiApp.request(
      `http://localhost/api/v1/alerts/${alertId}/read`,
      {method: 'POST', headers: authHeaders('technician')},
      {DB: d1},
    );
    expect(readRes.status).toBe(200);
    const readBody = (await readRes.json()) as {data: {alertId: string; unread: boolean}[]};
    expect(readBody.data[0].unread).toBe(false);
    expect(
      (sqlite.prepare('SELECT is_resolved FROM operational_alerts WHERE alert_id = ?').get(alertId) as {
        is_resolved: number;
      }).is_resolved,
    ).toBe(0);

    // Technician cannot close corrective action
    const techClose = await apiApp.request(
      `http://localhost/api/v1/corrective-actions/${caId}/close`,
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({closureNote: 'ניסיון סגירה לא מורשה'}),
      },
      {DB: d1},
    );
    expect(techClose.status).toBe(403);

    // Manager closes corrective action atomically -> resolves alert too
    const mgrClose = await apiApp.request(
      `http://localhost/api/v1/corrective-actions/${caId}/close`,
      {
        method: 'POST',
        headers: authHeaders('manager'),
        body: JSON.stringify({closureNote: 'אושר לאחר בדיקה'}),
      },
      {DB: d1},
    );
    expect(mgrClose.status).toBe(200);
    expect(
      (sqlite.prepare('SELECT is_resolved FROM operational_alerts WHERE alert_id = ?').get(alertId) as {
        is_resolved: number;
      }).is_resolved,
    ).toBe(1);

    // Return to Service: technician CANNOT return 'down', CAN return 'maintenance'
    const techDownRts = await apiApp.request(
      'http://localhost/api/v1/return-to-service',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({eqId: 'EQ-DWN-1', reason: 'ניסיון החזרה לא מורשה'}),
      },
      {DB: d1},
    );
    expect(techDownRts.status).toBe(403);

    const techMaintRts = await apiApp.request(
      'http://localhost/api/v1/return-to-service',
      {
        method: 'POST',
        headers: authHeaders('technician'),
        body: JSON.stringify({eqId: 'EQ-MNT-1', reason: 'הטיפול הסתיים ונבדק תקין'}),
      },
      {DB: d1},
    );
    expect(techMaintRts.status).toBe(201);
    expect(
      (sqlite.prepare('SELECT status FROM equipment WHERE eq_id = ?').get('EQ-MNT-1') as {status: string}).status,
    ).toBe('active');

    // Manager CAN return 'down' with rationale
    const mgrDownRts = await apiApp.request(
      'http://localhost/api/v1/return-to-service',
      {
        method: 'POST',
        headers: authHeaders('manager'),
        body: JSON.stringify({eqId: 'EQ-DWN-1', reason: 'תיקון מאושר ע״י מנהל תחום'}),
      },
      {DB: d1},
    );
    expect(mgrDownRts.status).toBe(201);
    expect(
      (sqlite.prepare('SELECT status FROM equipment WHERE eq_id = ?').get('EQ-DWN-1') as {status: string}).status,
    ).toBe('active');
    expect((sqlite.prepare('SELECT COUNT(*) AS c FROM return_to_service_logs').get() as {c: number}).c).toBe(2);
  });

  it('wires ApiMechanixService and providerFactory end-to-end with CSRF and zero demo fallback', async () => {
    expect(resolveDataProviderMode({})).toBe('demo');
    expect(resolveDataProviderMode({VITE_DATA_MODE: 'api'})).toBe('api');
    expect(() => resolveDataProviderMode({VITE_DATA_MODE: 'invalid'})).toThrow(DataProviderConfigError);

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

    // QR lookup via /api/v1/equipment/by-qr/:code
    const qrExact = await service.findEquipmentByQrCode('QR-A1');
    expect(qrExact.map((e) => e.eqId)).toEqual(['EQ-ACT-1']);
    expect(await service.findEquipmentByQrCode('MISSING-999')).toEqual([]);

    // Empty strings normalized to NULL on createEquipment
    const createdEq = await service.createEquipment(ACTOR_PLACEHOLDER, {
      eqId: 'EQ-NEW-1',
      name: 'New Sterilizer',
      family: 'Autoclaves',
      category: 'Sterilization',
      recordKind: 'individual',
      quantity: 1,
      serialNumber: '   ',
      assetNumber: '',
      qrCode: '',
      building: 'Building A',
      department: 'Dept A1',
      status: 'active',
      isUnscheduled: true,
    });
    expect(createdEq.ok).toBe(true);
    const dbNewRow = sqlite
      .prepare('SELECT serial_number, asset_number, qr_code FROM equipment WHERE eq_id = ?')
      .get('EQ-NEW-1') as {serial_number: string | null; asset_number: string | null; qr_code: string | null};
    expect(dbNewRow).toEqual({serial_number: null, asset_number: null, qr_code: null});

    // Schedules, templates, tasks, alerts, and RTS all work over HTTP
    const schedules = await service.getMaintenanceSchedules({includeArchived: false});
    expect(schedules.length).toBe(2);
    const tasksToday = await service.getTasksByRange('today');
    expect(tasksToday.some((t) => t.eqId === 'EQ-ACT-1')).toBe(true);
    const templates = await service.getDemoInspectionTemplates();
    expect(templates[0].templateId).toBe('tpl-a1');

    // Batch 5B endpoints are now wired; Batch 5C endpoints explicitly return 501 NOT_IMPLEMENTED
    expect(await service.getKnowledgeEntries()).toEqual([]);
    await expect(service.getTechnicalDocuments()).rejects.toSatisfy(
      (err: unknown) => err instanceof ApiClientError && err.status === 501,
    );
    await expect(service.getNotificationPreferences()).rejects.toSatisfy(
      (err: unknown) => err instanceof ApiClientError && err.status === 501,
    );
  });

  it('serves consolidated /dashboard/summary and /equipment/:id/summary with unit scoping', async () => {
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

    const dashboardSummary = await service.getDashboardSummary();
    expect(dashboardSummary.activeEquipmentCount).toBe(3);
    expect(dashboardSummary.activeUnitsTotal).toBeGreaterThanOrEqual(3);
    expect(dashboardSummary.upcomingInspections.length).toBe(2);
    expect(dashboardSummary.upcomingInspections.every((u) => u.eqId.startsWith('EQ-'))).toBe(true);
    expect(dashboardSummary.todayTasksCount).toBeGreaterThanOrEqual(1);
    expect(dashboardSummary.weekTasksCount).toBeGreaterThanOrEqual(dashboardSummary.todayTasksCount);
    expect(dashboardSummary.monthTasksCount).toBeGreaterThanOrEqual(dashboardSummary.weekTasksCount);

    const eqSummary = await service.getEquipmentDetailSummary('EQ-ACT-1');
    expect(eqSummary).not.toBeNull();
    expect(eqSummary?.equipment.eqId).toBe('EQ-ACT-1');
    expect(eqSummary?.schedules.every((s) => s.eqId === 'EQ-ACT-1')).toBe(true);
    expect(eqSummary?.schedules.length).toBe(1);

    // Missing or cross-unit equipment returns 404 over HTTP and null via ApiMechanixService
    const missingHttp = await apiApp.request(
      'http://localhost/api/v1/equipment/EQ-DOES-NOT-EXIST/summary',
      {method: 'GET', headers: authHeaders('viewer')},
      {DB: d1},
    );
    expect(missingHttp.status).toBe(404);
    expect(await service.getEquipmentDetailSummary('EQ-DOES-NOT-EXIST')).toBeNull();
  });
});
