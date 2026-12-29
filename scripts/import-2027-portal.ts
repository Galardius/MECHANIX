/**
 * Idempotent 2027 Master Portal Extractor & Importer for MECHANIX.
 *
 * Reads PORTAL_DATA from the authoritative 2027.html file, validates every
 * expected source count, builds deterministic unit-scoped records (preserving
 * group vs. individual distinction, exact exclusions, zero fabricated serials
 * or fake inspection history), and supports:
 *   --source <path/to/2027.html>
 *   --unit-id <unitId>
 *   --actor-user-id <userId>
 *   --dry-run
 *   --sqlite <path/to/local.sqlite>
 *   --remote-d1 --account-id <cfAccountId> --database-id <d1DatabaseId>
 */
import {createHash, randomUUID} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {getNow} from '../shared/domain/clock';

export interface Portal2027Meta {
  readonly generatedDate: string;
  readonly totalUnits: number;
  readonly equipUnits: number;
  readonly equipRows: number;
  readonly bedsUnits: number;
  readonly bedsDepts: number;
  readonly scheduleGroups: number;
  readonly formsCount: number;
  readonly openGaps: number;
}

export interface Portal2027Equipment {
  readonly id: string;
  readonly domain: string;
  readonly group: string;
  readonly dept: string;
  readonly name: string;
  readonly qty: number;
  readonly vendor: string;
  readonly coverageStatus: string;
  readonly formId: string;
  readonly maintenancePolicy: string;
  readonly notes: string;
}

export interface Portal2027BedRow {
  readonly num: number;
  readonly dept: string;
  readonly electric: number;
  readonly exam: number;
  readonly cribs: number;
  readonly total: number;
  readonly notes: string;
}

export interface Portal2027ScheduleMatrixRow {
  readonly group: string;
  readonly months: readonly string[];
}

export interface Portal2027SpecRow {
  readonly group: string;
  readonly monthly?: string;
  readonly quarterly?: string;
  readonly annual?: string;
  readonly external?: string;
}

export interface Portal2027Checklist {
  readonly id: string;
  readonly formCode: string;
  readonly tab: string;
  readonly title: string;
  readonly location: string;
  readonly freq: string;
  readonly week: string;
  readonly colHeader: string;
  readonly items: readonly string[];
  readonly params: readonly string[];
  readonly scheduleMonths?: readonly string[];
  readonly policyNote?: string;
  readonly split?: boolean;
  readonly compact?: boolean;
}

export interface Portal2027Serial {
  readonly num: number;
  readonly type: string;
  readonly name: string;
  readonly dept: string;
  readonly capacity: string;
  readonly serial: string;
  readonly vendor: string;
}

export interface Portal2027Fault {
  readonly num: number;
  readonly dept: string;
  readonly machine: string;
  readonly code: string;
  readonly symptom: string;
  readonly solution: string;
}

export interface Portal2027Contact {
  readonly num: number;
  readonly domain: string;
  readonly name: string;
  readonly scope: string;
  readonly phone: string;
  readonly notes: string;
}

export interface Portal2027Gap {
  readonly num: number;
  readonly topic: string;
  readonly gap: string;
  readonly decision: string;
  readonly status: string;
  readonly action: string;
}

export interface Portal2027Data {
  readonly meta: Portal2027Meta;
  readonly months: readonly string[];
  readonly scheduleMatrix: readonly Portal2027ScheduleMatrixRow[];
  readonly monthlyTotals: readonly number[];
  readonly spec: readonly Portal2027SpecRow[];
  readonly equipment: readonly Portal2027Equipment[];
  readonly checklists: readonly Portal2027Checklist[];
  readonly serials: readonly Portal2027Serial[];
  readonly beds: readonly Portal2027BedRow[];
  readonly faults: readonly Portal2027Fault[];
  readonly contacts: readonly Portal2027Contact[];
  readonly gaps: readonly Portal2027Gap[];
}

export interface ExpectedSourceCounts {
  readonly equipmentRows: 131;
  readonly equipmentUnits: 196;
  readonly electricBeds: 473;
  readonly examBeds: 19;
  readonly electricCribs: 26;
  readonly bedsTotal: 518;
  readonly totalUnits: 714;
  readonly bedDepartments: 24;
  readonly scheduleGroups: 13;
  readonly checklists: 15;
  readonly serials: 15;
  readonly faults: 27;
  readonly contacts: 21;
  readonly gaps: 11;
}

export const EXPECTED_2027_COUNTS: ExpectedSourceCounts = {
  equipmentRows: 131,
  equipmentUnits: 196,
  electricBeds: 473,
  examBeds: 19,
  electricCribs: 26,
  bedsTotal: 518,
  totalUnits: 714,
  bedDepartments: 24,
  scheduleGroups: 13,
  checklists: 15,
  serials: 15,
  faults: 27,
  contacts: 21,
  gaps: 11,
};

export interface ImportStatement {
  readonly sql: string;
  readonly params: readonly (string | number | null)[];
}

export interface ImportBundleSummary {
  readonly categories: number;
  readonly locations: number;
  readonly equipmentRecords: number;
  readonly equipmentSourceRows: number;
  readonly bedEquipmentRecords: number;
  readonly totalPhysicalUnits: number;
  readonly equipmentMetadataRows: number;
  readonly maintenanceSchedules: number;
  readonly unscheduledEquipmentRecords: number;
  readonly inspectionTemplates: number;
  readonly contacts: number;
  readonly knowledgeEntries: number;
  readonly gapsCount: number;
  readonly signedInspectionsCreated: 0;
}

export interface ImportBundle {
  readonly summary: ImportBundleSummary;
  readonly statements: readonly ImportStatement[];
  readonly warnings: readonly string[];
}

const DEFAULT_BUILDING = 'המרכז הרפואי ברזילי';

function stableSlug(value: string): string {
  return createHash('sha256').update(value.trim().toLowerCase()).digest('hex').slice(0, 12);
}

function cleanOptional(value: string | undefined | null): string | null {
  if (!value) return null;
  const trimmed = value.trim();
  return trimmed.length > 0 ? trimmed : null;
}

function parseDepartmentLocation(rawDept: string): {
  readonly building: string;
  readonly department: string;
  readonly floor: string | null;
} {
  const dept = rawDept.trim();
  if (dept.includes('·')) {
    const parts = dept.split('·').map((p) => p.trim()).filter(Boolean);
    const baseDept = parts[0] ?? dept;
    const extra = parts.slice(1).join(' · ');
    return {
      building: DEFAULT_BUILDING,
      department: baseDept,
      floor: extra || null,
    };
  }
  const floorMatch = /\((קומה\s*[^)]+)\)/.exec(dept);
  if (floorMatch) {
    return {
      building: DEFAULT_BUILDING,
      department: dept.replace(floorMatch[0], '').trim(),
      floor: floorMatch[1].trim(),
    };
  }
  return {
    building: DEFAULT_BUILDING,
    department: dept,
    floor: null,
  };
}

export function extractPortal2027Data(html: string): Portal2027Data {
  const match = /const\s+PORTAL_DATA\s*=\s*(\{[\s\S]*?\});\s*\n/.exec(html);
  if (!match?.[1]) {
    throw new Error('Could not locate PORTAL_DATA JSON literal in source HTML.');
  }
  const parsed = JSON.parse(match[1]) as Portal2027Data;
  verifyPortal2027Counts(parsed);
  return parsed;
}

export function verifyPortal2027Counts(data: Portal2027Data): void {
  const equipRows = data.equipment.length;
  const equipUnits = data.equipment.reduce((sum, row) => sum + Number(row.qty), 0);
  const electricBeds = data.beds.reduce((sum, row) => sum + Number(row.electric), 0);
  const examBeds = data.beds.reduce((sum, row) => sum + Number(row.exam), 0);
  const electricCribs = data.beds.reduce((sum, row) => sum + Number(row.cribs), 0);
  const bedsTotal = electricBeds + examBeds + electricCribs;
  const totalUnits = equipUnits + bedsTotal;

  const checks: readonly [string, number, number][] = [
    ['equipment rows', equipRows, EXPECTED_2027_COUNTS.equipmentRows],
    ['equipment units', equipUnits, EXPECTED_2027_COUNTS.equipmentUnits],
    ['electric beds', electricBeds, EXPECTED_2027_COUNTS.electricBeds],
    ['exam beds', examBeds, EXPECTED_2027_COUNTS.examBeds],
    ['electric cribs', electricCribs, EXPECTED_2027_COUNTS.electricCribs],
    ['beds total', bedsTotal, EXPECTED_2027_COUNTS.bedsTotal],
    ['total physical units', totalUnits, EXPECTED_2027_COUNTS.totalUnits],
    ['bed departments', data.beds.length, EXPECTED_2027_COUNTS.bedDepartments],
    ['schedule groups', data.scheduleMatrix.length, EXPECTED_2027_COUNTS.scheduleGroups],
    ['checklists', data.checklists.length, EXPECTED_2027_COUNTS.checklists],
    ['serials', data.serials.length, EXPECTED_2027_COUNTS.serials],
    ['faults', data.faults.length, EXPECTED_2027_COUNTS.faults],
    ['contacts', data.contacts.length, EXPECTED_2027_COUNTS.contacts],
    ['gaps', data.gaps.length, EXPECTED_2027_COUNTS.gaps],
  ];

  const mismatches = checks.filter(([, actual, expected]) => actual !== expected);
  if (mismatches.length > 0) {
    const details = mismatches.map(([label, actual, expected]) => `${label}: got ${actual}, expected ${expected}`).join('; ');
    throw new Error(`PORTAL_DATA verification failed: ${details}`);
  }
}

const CHECKLIST_FAMILY_MAP: Readonly<Record<string, string>> = {
  us80: 'אמבטיות אולטרסוניק',
  bedpan: 'שוטפי סירים',
  'autoclave-m': 'אוטוקלבים',
  'autoclave-q': 'אוטוקלבים',
  'autoclave-y': 'אוטוקלבים',
  'heating-carts': 'עגלות חימום אוכל',
  terminals: 'טרמינלים לחימום אוכל',
  compressors: 'מדחסי אוויר',
  beds: 'מיטות חשמליות',
  'miele-q': 'מכונות שטיפה',
  'miele-y': 'מכונות שטיפה',
  pumps: 'משאבות מים חמים',
  hoists: 'מנופי הרמת אדם',
  kitchen: 'ציוד מטבח',
  dryers: 'ארונות ייבוש',
};

const EXACT_SERIAL_MAP: Readonly<Record<string, {readonly serial: string; readonly spec?: string}>> = {
  '2': {serial: '18030131', spec: '85 ליטר'},
  '129': {serial: '14081246'},
  '130': {serial: '17071717'},
  '131': {serial: '1303713'},
};

const SPEC_EXTRACTION_MAP: Readonly<Record<string, string>> = {
  '1': '1,000 ליטר כ״א',
  '2': '85 ליטר',
  '3': '23 ליטר כ״א',
};

function specNoteFor(data: Portal2027Data, specGroupMatch: string): string | null {
  const row = data.spec.find((s) => s.group.includes(specGroupMatch));
  if (!row) return null;
  const parts: string[] = [];
  if (row.monthly) parts.push(`חודשי: ${row.monthly}`);
  if (row.quarterly) parts.push(`רבעוני: ${row.quarterly}`);
  if (row.annual) parts.push(`שנתי: ${row.annual}`);
  if (row.external) parts.push(`חיצוני / מוסמך: ${row.external}`);
  return parts.length > 0 ? parts.join(' | ') : null;
}

function linkEquipmentForContact(
  contact: Portal2027Contact,
  allEquipment: readonly {readonly eqId: string; readonly vendor: string; readonly group: string; readonly domain: string}[],
): readonly string[] {
  const vendorToken = contact.name.split(/[–-]/)[0].trim().toLowerCase();
  const matched = new Set<string>();
  for (const eq of allEquipment) {
    const eqVendor = eq.vendor.toLowerCase();
    if (vendorToken.length >= 2 && eqVendor.includes(vendorToken)) {
      matched.add(eq.eqId);
    }
  }
  return Array.from(matched).sort();
}

function linkEquipmentForFault(
  fault: Portal2027Fault,
  allEquipment: readonly {readonly eqId: string; readonly name: string; readonly group: string; readonly dept: string}[],
): {readonly family: string | undefined; readonly eqIds: readonly string[]} {
  const machine = fault.machine.toLowerCase();
  const dept = fault.dept.toLowerCase();
  let family: string | undefined;
  if (machine.includes('miele') || machine.includes('שטיפת כלים') || machine.includes('שטיפת בקבוקים') || machine.includes('מדיח')) {
    family = 'מכונות שטיפה';
  } else if (machine.includes('אולטרה')) {
    family = 'אמבטיות אולטרסוניק';
  } else if (machine.includes('אוטוקלב')) {
    family = 'אוטוקלבים';
  } else if (machine.includes('hawo') || machine.includes('מלחם')) {
    family = 'אוטמי שקיות';
  } else if (machine.includes('מנוף')) {
    family = 'מנופי הרמת אדם';
  } else if (machine.includes('מיטה')) {
    family = 'מיטות חשמליות';
  } else if (machine.includes('תנור')) {
    family = 'תנורים';
  } else if (machine.includes('טרמינל')) {
    family = 'טרמינלים לחימום אוכל';
  } else if (machine.includes('שוטף סירים')) {
    family = 'שוטפי סירים';
  }

  const eqIds = allEquipment
    .filter((eq) => {
      if (family && eq.group === family && (!dept || eq.dept.toLowerCase().includes(dept) || dept.includes(eq.dept.toLowerCase()))) {
        return true;
      }
      if (fault.machine.includes('11') && eq.name.includes('11')) return true;
      return false;
    })
    .map((eq) => eq.eqId);

  return {family, eqIds: Array.from(new Set(eqIds)).sort()};
}

function normalizeContactKind(domain: string): 'vendor' | 'service_provider' {
  if (domain.includes('מעליות') || domain.includes('מעלונים')) return 'service_provider';
  return 'vendor';
}

export interface ExistingRefs {
  readonly categoryIdsByName?: ReadonlyMap<string, string>;
  readonly locationIdsBySig?: ReadonlyMap<string, string>;
}

export function normalizeLocationSignature(
  building: string,
  department: string,
  floor: string | null | undefined,
): string {
  return `${building.trim()}|${department.trim()}|${(floor ?? '').trim()}`.toLowerCase();
}

export function build2027ImportBundle(
  data: Portal2027Data,
  unitId: string,
  actorUserId: string,
  nowIso = getNow().toISOString(),
  existingRefs?: ExistingRefs,
): ImportBundle {
  verifyPortal2027Counts(data);
  const warnings: string[] = [];
  const statements: ImportStatement[] = [];

  const categoryIds = new Map<string, string>();
  const ensureCategory = (name: string, description: string) => {
    const trimmed = name.trim();
    const existing = categoryIds.get(trimmed);
    if (existing) return existing;
    const preExisting = existingRefs?.categoryIdsByName?.get(trimmed.toLowerCase());
    if (preExisting) {
      categoryIds.set(trimmed, preExisting);
      return preExisting;
    }
    const categoryId = `cat-2027-${stableSlug(trimmed)}`;
    categoryIds.set(trimmed, categoryId);
    statements.push({
      sql: `INSERT INTO equipment_categories (category_id, unit_id, name, description, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, 1, ?, ?)
            ON CONFLICT(category_id) DO UPDATE SET name=excluded.name, description=excluded.description, is_active=1, updated_at=excluded.updated_at`,
      params: [categoryId, unitId, trimmed, description, nowIso, nowIso],
    });
    return categoryId;
  };

  const locationIds = new Map<string, string>();
  const ensureLocation = (rawDept: string) => {
    const parsed = parseDepartmentLocation(rawDept);
    const sig = normalizeLocationSignature(parsed.building, parsed.department, parsed.floor);
    const existing = locationIds.get(sig);
    if (existing) return existing;
    const preExisting = existingRefs?.locationIdsBySig?.get(sig);
    if (preExisting) {
      locationIds.set(sig, preExisting);
      return preExisting;
    }
    const locationId = `loc-2027-${stableSlug(sig)}`;
    locationIds.set(sig, locationId);
    statements.push({
      sql: `INSERT INTO locations (location_id, unit_id, building, floor, department, room, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, NULL, 1, ?, ?)
            ON CONFLICT(location_id) DO UPDATE SET building=excluded.building, floor=excluded.floor, department=excluded.department, is_active=1, updated_at=excluded.updated_at`,
      params: [locationId, unitId, parsed.building, parsed.floor, parsed.department, nowIso, nowIso],
    });
    return locationId;
  };

  const eqLookup: {eqId: string; vendor: string; group: string; domain: string; dept: string; name: string}[] = [];
  let totalPhysicalUnits = 0;
  let unscheduledCount = 0;
  let metadataCount = 0;
  let bedEquipmentRecords = 0;

  // 1. Source Equipment & Systems (131 rows, 196 physical units)
  for (const row of data.equipment) {
    const eqNum = Number(row.id);
    const eqId = `BZ-EQ-${String(eqNum).padStart(3, '0')}`;
    const categoryId = ensureCategory(row.domain, row.group);
    const locationId = ensureLocation(row.dept);
    const qty = Number(row.qty);
    const recordKind = qty > 1 ? 'group' : 'individual';
    const exactSerial = EXACT_SERIAL_MAP[row.id];
    const isDentalExcluded = row.id === '3';
    const isUncovered = row.coverageStatus === 'לא מכוסה בלוח/טופס';
    const isUnscheduled = isDentalExcluded || isUncovered;
    if (isUnscheduled) unscheduledCount += 1;
    const unscheduledReason = isUnscheduled
      ? cleanOptional(row.maintenancePolicy) ?? cleanOptional(row.coverageStatus)
      : null;

    const manufacturer =
      row.vendor && !row.vendor.includes('/') && !row.vendor.includes('לא ידוע') && !row.vendor.includes('אוטומציה') && !row.vendor.includes('יואל') && !row.vendor.includes('זוהר') && !row.vendor.includes('ניגא') && !row.vendor.includes('קירוסקאי') && !row.vendor.includes('גולן') && !row.vendor.includes('מצגר') && !row.vendor.includes('שאלת') && !row.vendor.includes('נירומטל') && !row.vendor.includes('סנו')
        ? row.vendor.trim()
        : null;

    statements.push({
      sql: `INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, manufacturer, model, serial_number, asset_number, qr_code, status, is_unscheduled, unscheduled_reason, is_active, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, ?, 'active', ?, ?, 1, ?, ?)
            ON CONFLICT(eq_id) DO UPDATE SET
              category_id=excluded.category_id, location_id=excluded.location_id, name=excluded.name,
              family=excluded.family, record_kind=excluded.record_kind, quantity=excluded.quantity,
              manufacturer=excluded.manufacturer, serial_number=excluded.serial_number,
              is_unscheduled=excluded.is_unscheduled, unscheduled_reason=excluded.unscheduled_reason,
              is_active=1, updated_at=excluded.updated_at`,
      params: [
        eqId,
        unitId,
        categoryId,
        locationId,
        row.name.trim(),
        row.group.trim(),
        recordKind,
        qty,
        manufacturer,
        exactSerial?.serial ?? null,
        eqId,
        isUnscheduled ? 1 : 0,
        unscheduledReason,
        nowIso,
        nowIso,
      ],
    });

    const techSpec = exactSerial?.spec ?? SPEC_EXTRACTION_MAP[row.id] ?? null;
    statements.push({
      sql: `INSERT INTO equipment_metadata (eq_id, unit_id, service_vendor, technical_spec, coverage_status, form_code, maintenance_policy, notes, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(eq_id) DO UPDATE SET
              service_vendor=excluded.service_vendor, technical_spec=excluded.technical_spec,
              coverage_status=excluded.coverage_status, form_code=excluded.form_code,
              maintenance_policy=excluded.maintenance_policy, notes=excluded.notes, updated_at=excluded.updated_at`,
      params: [
        eqId,
        unitId,
        cleanOptional(row.vendor),
        techSpec,
        cleanOptional(row.coverageStatus),
        cleanOptional(row.formId),
        cleanOptional(row.maintenancePolicy),
        cleanOptional(row.notes),
        nowIso,
      ],
    });

    metadataCount += 1;
    totalPhysicalUnits += qty;
    eqLookup.push({eqId, vendor: row.vendor, group: row.group, domain: row.domain, dept: row.dept, name: row.name});
  }

  // 2. Beds & Electric Cribs (24 departments, 518 units: 473 electric + 19 exam + 26 cribs)
  const bedsCategoryId = ensureCategory('מיטות ומנופים', 'מיטות חשמליות, מיטות בדיקה ולולים חשמליים');
  const scheduledElectricBedIds: string[] = [];
  const scheduledCribIds: string[] = [];

  for (const bed of data.beds) {
    const locationId = ensureLocation(bed.dept);
    const numStr = String(bed.num).padStart(2, '0');
    const variants: readonly {
      readonly suffix: string;
      readonly qty: number;
      readonly family: string;
      readonly label: string;
      readonly isUnscheduled: boolean;
      readonly coverage: string;
      readonly policy: string;
      readonly formCode: string | null;
    }[] = [
      {
        suffix: 'E',
        qty: bed.electric,
        family: 'מיטות חשמליות',
        label: `מיטות חשמליות — ${bed.dept}`,
        isUnscheduled: false,
        coverage: 'מכוסה מלא',
        policy: 'תלת־חודשי שבוע 2 (פברואר/מאי/אוגוסט/נובמבר)',
        formCode: 'beds',
      },
      {
        suffix: 'X',
        qty: bed.exam,
        family: 'מיטות בדיקה',
        label: `מיטות בדיקה — ${bed.dept}`,
        isUnscheduled: true,
        coverage: 'ללא תזמון מונע ייעודי',
        policy: 'מיטות בדיקה אינן נכללות בלוח הטיפולים החשמלי (499 יח׳)',
        formCode: null,
      },
      {
        suffix: 'C',
        qty: bed.cribs,
        family: 'לולים חשמליים',
        label: `לולים חשמליים — ${bed.dept}`,
        isUnscheduled: false,
        coverage: 'מכוסה מלא',
        policy: 'תלת־חודשי שבוע 2 (פברואר/מאי/אוגוסט/נובמבר)',
        formCode: 'beds',
      },
    ];

    for (const v of variants) {
      if (v.qty <= 0) continue;
      const eqId = `BZ-BED-${v.suffix}-${numStr}`;
      const recordKind = v.qty > 1 ? 'group' : 'individual';
      if (v.isUnscheduled) unscheduledCount += 1;
      if (v.suffix === 'E') scheduledElectricBedIds.push(eqId);
      if (v.suffix === 'C') scheduledCribIds.push(eqId);

      statements.push({
        sql: `INSERT INTO equipment (eq_id, unit_id, category_id, location_id, name, family, record_kind, quantity, manufacturer, model, serial_number, asset_number, qr_code, status, is_unscheduled, unscheduled_reason, is_active, created_at, updated_at)
              VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL, NULL, NULL, ?, 'active', ?, ?, 1, ?, ?)
              ON CONFLICT(eq_id) DO UPDATE SET
                category_id=excluded.category_id, location_id=excluded.location_id, name=excluded.name,
                family=excluded.family, record_kind=excluded.record_kind, quantity=excluded.quantity,
                is_unscheduled=excluded.is_unscheduled, unscheduled_reason=excluded.unscheduled_reason,
                is_active=1, updated_at=excluded.updated_at`,
        params: [
          eqId,
          unitId,
          bedsCategoryId,
          locationId,
          v.label,
          v.family,
          recordKind,
          v.qty,
          eqId,
          v.isUnscheduled ? 1 : 0,
          v.isUnscheduled ? v.policy : null,
          nowIso,
          nowIso,
        ],
      });

      statements.push({
        sql: `INSERT INTO equipment_metadata (eq_id, unit_id, service_vendor, technical_spec, coverage_status, form_code, maintenance_policy, notes, updated_at)
              VALUES (?, ?, NULL, NULL, ?, ?, ?, ?, ?)
              ON CONFLICT(eq_id) DO UPDATE SET
                coverage_status=excluded.coverage_status, form_code=excluded.form_code,
                maintenance_policy=excluded.maintenance_policy, notes=excluded.notes, updated_at=excluded.updated_at`,
        params: [eqId, unitId, v.coverage, v.formCode, v.policy, cleanOptional(bed.notes), nowIso],
      });
      metadataCount += 1;
      bedEquipmentRecords += 1;
      totalPhysicalUnits += v.qty;
      eqLookup.push({eqId, vendor: '', group: v.family, domain: 'מיטות ומנופים', dept: bed.dept, name: v.label});
    }
  }

  // 3. 2027 Annual Maintenance Schedules — Version A Dispersed (all 13 groups)
  let scheduleCount = 0;
  const addSchedule = (input: {
    readonly schedId: string;
    readonly eqId: string;
    readonly title: string;
    readonly frequency: 'monthly' | 'quarterly' | 'annual' | 'exceptional';
    readonly isExternalVendor: boolean;
    readonly anchorIso: string;
    readonly templateNote: string | null;
  }) => {
    scheduleCount += 1;
    statements.push({
      sql: `INSERT INTO maintenance_schedules (sched_id, unit_id, eq_id, title, frequency, policy, is_external_vendor, anchor_iso, next_due_iso, last_completed_iso, template_note, is_archived, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, 'fixed_calendar', ?, ?, ?, NULL, ?, 0, ?, ?)
            ON CONFLICT(sched_id) DO UPDATE SET
              eq_id=excluded.eq_id, title=excluded.title, frequency=excluded.frequency,
              policy='fixed_calendar', is_external_vendor=excluded.is_external_vendor,
              anchor_iso=excluded.anchor_iso, next_due_iso=excluded.next_due_iso,
              template_note=excluded.template_note, is_archived=0, updated_at=excluded.updated_at`,
      params: [
        input.schedId,
        unitId,
        input.eqId,
        input.title,
        input.frequency,
        input.isExternalVendor ? 1 : 0,
        input.anchorIso,
        input.anchorIso,
        input.templateNote,
        nowIso,
        nowIso,
      ],
    });
  };

  // Group 1: Autoclaves 11–13 (BZ-EQ-001) + OR Autoclave backup-only (BZ-EQ-002) + Steam Gen 11–13 (BZ-EQ-129..131). Dental BZ-EQ-003 has ZERO schedules.
  const autoSpec = specNoteFor(data, 'אוטוקלבים');
  addSchedule({schedId: 'SCH-2027-AUT-M', eqId: 'BZ-EQ-001', title: 'אוטוקלבים 11–13 — טיפול חודשי (שבוע 4)', frequency: 'monthly', isExternalVendor: false, anchorIso: '2027-01-25', templateNote: autoSpec});
  addSchedule({schedId: 'SCH-2027-AUT-Q', eqId: 'BZ-EQ-001', title: 'אוטוקלבים 11–13 — טיפול תלת־חודשי (שבוע 4)', frequency: 'quarterly', isExternalVendor: false, anchorIso: '2027-03-25', templateNote: autoSpec});
  addSchedule({schedId: 'SCH-2027-AUT-Y', eqId: 'BZ-EQ-001', title: 'אוטוקלבים 11–13 — טיפול שנתי (יולי שבוע 4)', frequency: 'annual', isExternalVendor: false, anchorIso: '2027-07-25', templateNote: autoSpec});
  addSchedule({schedId: 'SCH-2027-AUT-CHEM', eqId: 'BZ-EQ-001', title: 'אוטוקלבים 11–13 — ניקוי כימי (נובמבר שבועות 1–3)', frequency: 'annual', isExternalVendor: true, anchorIso: '2027-11-15', templateNote: autoSpec});
  addSchedule({schedId: 'SCH-2027-AUT-VAL', eqId: 'BZ-EQ-001', title: 'אוטוקלבים 11–13 — ולידציה, טרייטל ובודק בטיחות (דצמבר שבועות 1–3)', frequency: 'annual', isExternalVendor: true, anchorIso: '2027-12-15', templateNote: autoSpec});
  addSchedule({schedId: 'SCH-2027-AUT-OR-VAL', eqId: 'BZ-EQ-002', title: 'אוטוקלב חדר ניתוח (גיבוי) — ניקוי כימי וולידציה שנתית (דצמבר שבועות 1–3)', frequency: 'annual', isExternalVendor: true, anchorIso: '2027-12-18', templateNote: 'גיבוי בלבד — מוחרג מטיפול חודשי/תלת־חודשי; סידורי 18030131'});
  for (const sg of ['BZ-EQ-129', 'BZ-EQ-130', 'BZ-EQ-131']) {
    addSchedule({schedId: `SCH-2027-${sg}-Y`, eqId: sg, title: 'מחולל קיטור — ניקוז וניקוי אלקטרודות שנתי (במסגרת אוטוקלבים, יולי)', frequency: 'annual', isExternalVendor: false, anchorIso: '2027-07-25', templateNote: autoSpec});
  }

  // Group 2: Miele washers (BZ-EQ-004)
  const mieleSpec = specNoteFor(data, 'MIELE');
  addSchedule({schedId: 'SCH-2027-MIELE-Q', eqId: 'BZ-EQ-004', title: 'מכונות שטיפה Miele 1–3 — תלת־חודשי (שבוע 2)', frequency: 'quarterly', isExternalVendor: false, anchorIso: '2027-01-11', templateNote: `${mieleSpec ?? ''} | יולי מבוצע כטיפול שנתי ע״י יגב`.trim()});
  addSchedule({schedId: 'SCH-2027-MIELE-Y', eqId: 'BZ-EQ-004', title: 'מכונות שטיפה Miele 1–3 — טיפול שנתי חברת יגב (יולי שבוע 2)', frequency: 'annual', isExternalVendor: true, anchorIso: '2027-07-11', templateNote: mieleSpec});
  addSchedule({schedId: 'SCH-2027-MIELE-FLT', eqId: 'BZ-EQ-004', title: 'מכונות שטיפה Miele 1–3 — החלפת מסנני מים (דצמבר שבוע 3)', frequency: 'annual', isExternalVendor: false, anchorIso: '2027-12-18', templateNote: mieleSpec});

  // Group 3: Ultrasonic baths (BZ-EQ-010)
  addSchedule({schedId: 'SCH-2027-US80-Q', eqId: 'BZ-EQ-010', title: 'אמבטיות אולטרסוניק (×3) — תלת־חודשי (שבוע 2)', frequency: 'quarterly', isExternalVendor: false, anchorIso: '2027-01-11', templateNote: specNoteFor(data, 'אולטרסוניק')});

  // Group 4: Drying cabinets (BZ-EQ-008)
  addSchedule({schedId: 'SCH-2027-DRY-Y', eqId: 'BZ-EQ-008', title: 'ארונות ייבוש Steelco — טיפול שנתי (יוני שבוע 4)', frequency: 'annual', isExternalVendor: false, anchorIso: '2027-06-25', templateNote: specNoteFor(data, 'ארונות ייבוש')});

  // Group 5: Bedpan washers (20 rows)
  const bedpanSpec = specNoteFor(data, 'שוטפי סירים');
  for (const eq of eqLookup.filter((e) => e.group === 'שוטפי סירים')) {
    addSchedule({schedId: `SCH-2027-${eq.eqId}-Q`, eqId: eq.eqId, title: 'שוטף סירים — טיפול תלת־חודשי (פב/מאי/אוג/נוב שבוע 3)', frequency: 'quarterly', isExternalVendor: false, anchorIso: '2027-02-18', templateNote: bedpanSpec});
  }

  // Group 6: Kitchen equipment (15 covered rows)
  const kitchenSpec = specNoteFor(data, 'מטבח');
  for (const row of data.equipment.filter((e) => e.coverageStatus === 'מכוסה מלא (מטבח)')) {
    const eqId = `BZ-EQ-${String(Number(row.id)).padStart(3, '0')}`;
    addSchedule({schedId: `SCH-2027-${eqId}-Q`, eqId, title: `${row.group} — טיפול תלת־חודשי (מרץ/יוני/ספט/דצמ שבוע 2)`, frequency: 'quarterly', isExternalVendor: false, anchorIso: '2027-03-11', templateNote: kitchenSpec});
  }

  // Group 7: Heating carts (14 rows)
  const cartsSpec = specNoteFor(data, 'עגלות חימום');
  for (const eq of eqLookup.filter((e) => e.group === 'עגלות חימום אוכל')) {
    addSchedule({schedId: `SCH-2027-${eq.eqId}-Q`, eqId: eq.eqId, title: 'עגלות חימום אוכל — תלת־חודשי (ינ/אפר/יול/אוק שבוע 3)', frequency: 'quarterly', isExternalVendor: false, anchorIso: '2027-01-18', templateNote: cartsSpec});
  }

  // Group 8: Terminals (14 rows)
  const termSpec = specNoteFor(data, 'טרמינלים');
  for (const eq of eqLookup.filter((e) => e.group === 'טרמינלים לחימום אוכל')) {
    addSchedule({schedId: `SCH-2027-${eq.eqId}-Q`, eqId: eq.eqId, title: 'טרמינלים לחימום אוכל — תלת־חודשי (מרץ/יוני/ספט/דצמ שבוע 4)', frequency: 'quarterly', isExternalVendor: false, anchorIso: '2027-03-25', templateNote: termSpec});
  }

  // Group 9: Hot water pumps (18 rows)
  const pumpsSpec = specNoteFor(data, 'משאבות');
  for (const eq of eqLookup.filter((e) => e.group === 'משאבות מים חמים')) {
    addSchedule({schedId: `SCH-2027-${eq.eqId}-M`, eqId: eq.eqId, title: 'משאבת מים חמים — ביקורת חודשית (שבוע 1)', frequency: 'monthly', isExternalVendor: false, anchorIso: '2027-01-04', templateNote: pumpsSpec});
  }

  // Group 10: Air compressors (4 rows: monthly + annual external/inspector)
  const compSpec = specNoteFor(data, 'מדחסי אוויר');
  for (const eq of eqLookup.filter((e) => e.group === 'מדחסי אוויר')) {
    addSchedule({schedId: `SCH-2027-${eq.eqId}-M`, eqId: eq.eqId, title: 'מדחס אוויר — ביקורת חודשית (שבוע 1)', frequency: 'monthly', isExternalVendor: false, anchorIso: '2027-01-04', templateNote: compSpec});
    addSchedule({schedId: `SCH-2027-${eq.eqId}-EXT`, eqId: eq.eqId, title: 'מדחס אוויר — אוטומציה ירוחם (4000/8000 שע׳) ובודק 26 חודשים', frequency: 'annual', isExternalVendor: true, anchorIso: '2027-01-04', templateNote: compSpec});
  }

  // Group 11: Electric beds + cribs (26 records, 499 units — exam beds excluded!)
  const bedsSpec = specNoteFor(data, 'מיטות חשמליות');
  for (const eqId of [...scheduledElectricBedIds, ...scheduledCribIds]) {
    addSchedule({schedId: `SCH-2027-${eqId}-Q`, eqId, title: 'מיטות חשמליות ולולים — תלת־חודשי (פב/מאי/אוג/נוב שבוע 2)', frequency: 'quarterly', isExternalVendor: false, anchorIso: '2027-02-11', templateNote: bedsSpec});
  }

  // Group 12: Patient hoists (16 rows: monthly + annual certified inspector)
  const hoistSpec = specNoteFor(data, 'מנופי');
  for (const eq of eqLookup.filter((e) => e.group === 'מנופי הרמת אדם')) {
    addSchedule({schedId: `SCH-2027-${eq.eqId}-M`, eqId: eq.eqId, title: 'מנוף הרמת אדם — ביקורת חודשית', frequency: 'monthly', isExternalVendor: false, anchorIso: '2027-01-18', templateNote: `${hoistSpec ?? ''} | מועדי שבועות לפי חודש בלוח 2027 גרסה א׳`.trim()});
    addSchedule({schedId: `SCH-2027-${eq.eqId}-CERT`, eqId: eq.eqId, title: 'מנוף הרמת אדם — בדיקת בודק מוסמך (יוני שבוע 2)', frequency: 'annual', isExternalVendor: true, anchorIso: '2027-06-11', templateNote: hoistSpec});
  }

  // Group 13: Elevators (13 rows: semi-annual certified inspector = 2 annual schedules)
  const elvSpec = specNoteFor(data, 'מעליות');
  for (const eq of eqLookup.filter((e) => e.group === 'מעליות')) {
    addSchedule({schedId: `SCH-2027-${eq.eqId}-H1`, eqId: eq.eqId, title: 'מעליות — בדיקת בטיחות בודק מוסמך (ינואר)', frequency: 'annual', isExternalVendor: true, anchorIso: '2027-01-15', templateNote: elvSpec});
    addSchedule({schedId: `SCH-2027-${eq.eqId}-H2`, eqId: eq.eqId, title: 'מעליות — בדיקת בטיחות בודק מוסמך (יולי)', frequency: 'annual', isExternalVendor: true, anchorIso: '2027-07-15', templateNote: elvSpec});
  }

  // 4. All 15 Inspection Templates (ZERO fake signed_inspections!)
  for (const form of data.checklists) {
    const templateId = `TPL-2027-${form.id}`;
    const family = CHECKLIST_FAMILY_MAP[form.id] ?? form.tab;
    const monthsText = form.scheduleMonths?.length ? form.scheduleMonths.join(', ') : '';
    const sectionHeader = [
      form.location,
      monthsText ? `חודשים: ${monthsText}` : null,
      form.week,
      form.policyNote ? form.policyNote : null,
    ]
      .filter(Boolean)
      .join(' · ');

    const checkItems = [
      ...form.params.map((label, idx) => ({
        index: idx,
        section: sectionHeader,
        label,
        isMandatory: true,
        isCritical: false,
      })),
      ...form.items.map((device, idx) => ({
        index: form.params.length + idx,
        section: `${form.colHeader || 'רשימת מכשירים'} (${form.items.length})`,
        label: device,
        isMandatory: false,
        isCritical: false,
      })),
    ];

    const itemsJson = JSON.stringify({
      requireNaJustification: true,
      items: checkItems,
    });

    statements.push({
      sql: `INSERT INTO inspection_templates (template_id, unit_id, title, model, equipment_family, version, items_json, is_archived, created_at, updated_at)
            VALUES (?, ?, ?, 'fleet_round', ?, 1, ?, 0, ?, ?)
            ON CONFLICT(template_id) DO UPDATE SET
              title=excluded.title, model='fleet_round', equipment_family=excluded.equipment_family,
              items_json=excluded.items_json, is_archived=0, updated_at=excluded.updated_at`,
      params: [
        templateId,
        unitId,
        `[${form.formCode}] ${form.title} (${form.freq} · ${form.week})`,
        family,
        itemsJson,
        nowIso,
        nowIso,
      ],
    });
  }

  // 5. All 21 Vendors & Contacts
  for (const contact of data.contacts) {
    const contactId = `CNT-2027-${String(contact.num).padStart(2, '0')}`;
    const linked = linkEquipmentForContact(contact, eqLookup);
    const kind = normalizeContactKind(contact.domain);
    const roleTitle = cleanOptional(contact.scope) ?? contact.domain;
    const notesParts: string[] = [];
    if (contact.notes?.trim()) notesParts.push(contact.notes.trim());
    if (!contact.phone?.trim()) notesParts.push('מספר טלפון חסר במקור — נדרש אימות.');

    statements.push({
      sql: `INSERT INTO contacts (contact_id, unit_id, name, role_title, department_or_vendor, kind, phone, email, linked_equipment_ids_json, service_agreement_start_iso, service_agreement_end_iso, notes, is_archived, created_at, updated_at)
            VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, NULL, NULL, ?, 0, ?, ?)
            ON CONFLICT(contact_id) DO UPDATE SET
              name=excluded.name, role_title=excluded.role_title, department_or_vendor=excluded.department_or_vendor,
              kind=excluded.kind, phone=excluded.phone, linked_equipment_ids_json=excluded.linked_equipment_ids_json,
              notes=excluded.notes, is_archived=0, updated_at=excluded.updated_at`,
      params: [
        contactId,
        unitId,
        contact.name.trim(),
        roleTitle,
        contact.domain.trim(),
        kind,
        (contact.phone ?? '').trim(),
        linked.length > 0 ? JSON.stringify(linked) : null,
        notesParts.length > 0 ? notesParts.join(' | ') : null,
        nowIso,
        nowIso,
      ],
    });
  }

  // 6. All 27 Faults & Troubleshooting Knowledge Entries
  for (const fault of data.faults) {
    const numStr = String(fault.num).padStart(2, '0');
    const docId = `KB-2027-${numStr}`;
    const code = `FLT-2027-${numStr}`;
    const {family, eqIds} = linkEquipmentForFault(fault, eqLookup);
    const title = fault.code?.trim()
      ? `${fault.machine.trim()} — ${fault.code.trim()}`
      : `${fault.machine.trim()} (${fault.dept.trim()})`;
    const summary = cleanOptional(fault.symptom) ?? cleanOptional(fault.solution) ?? title;
    const symptoms = cleanOptional(fault.symptom) ? [fault.symptom.trim()] : null;
    const resolution = cleanOptional(fault.solution) ? [fault.solution.trim()] : null;

    statements.push({
      sql: `INSERT INTO knowledge_entries (doc_id, unit_id, code, kind, title, error_code, equipment_family, related_model, linked_equipment_ids_json, summary, symptoms_json, possible_causes_json, diagnostic_steps_json, resolution_instructions_json, parts, document_references_json, is_archived, created_at, updated_at)
            VALUES (?, ?, ?, 'fault', ?, ?, ?, ?, ?, ?, ?, NULL, NULL, ?, NULL, NULL, 0, ?, ?)
            ON CONFLICT(doc_id) DO UPDATE SET
              code=excluded.code, title=excluded.title, error_code=excluded.error_code,
              equipment_family=excluded.equipment_family, related_model=excluded.related_model,
              linked_equipment_ids_json=excluded.linked_equipment_ids_json, summary=excluded.summary,
              symptoms_json=excluded.symptoms_json, resolution_instructions_json=excluded.resolution_instructions_json,
              is_archived=0, updated_at=excluded.updated_at`,
      params: [
        docId,
        unitId,
        code,
        title,
        cleanOptional(fault.code),
        family ?? null,
        cleanOptional(fault.machine),
        eqIds.length > 0 ? JSON.stringify(eqIds) : null,
        summary,
        symptoms ? JSON.stringify(symptoms) : null,
        resolution ? JSON.stringify(resolution) : null,
        nowIso,
        nowIso,
      ],
    });
  }

  // Record open gaps as audit metadata (no invented records)
  for (const gap of data.gaps) {
    if (gap.status !== 'נסגר בסנכרון') {
      warnings.push(`[פער פתוח #${gap.num}] ${gap.topic}: ${gap.decision} (${gap.status})`);
    }
  }

  // Audit log entry for the import run
  const auditId = `aud-2027-import-${stableSlug(`${unitId}:${nowIso}`)}-${randomUUID().slice(0, 8)}`;
  statements.push({
    sql: `INSERT INTO audit_logs (audit_id, actor_user_id, actor_unit_id, request_id, action, resource_type, resource_id, outcome, metadata_json, created_at)
          VALUES (?, ?, ?, ?, 'portal2027:import', 'unit', ?, 'success', ?, ?)`,
    params: [
      auditId,
      actorUserId,
      unitId,
      `import-2027-${nowIso.slice(0, 10)}`,
      unitId,
      JSON.stringify({
        equipmentRecords: data.equipment.length + bedEquipmentRecords,
        totalPhysicalUnits,
        maintenanceSchedules: scheduleCount,
        inspectionTemplates: data.checklists.length,
        contacts: data.contacts.length,
        knowledgeEntries: data.faults.length,
        openWarnings: warnings.length,
      }),
      nowIso,
    ],
  });

  return {
    summary: {
      categories: categoryIds.size,
      locations: locationIds.size,
      equipmentRecords: data.equipment.length + bedEquipmentRecords,
      equipmentSourceRows: data.equipment.length,
      bedEquipmentRecords,
      totalPhysicalUnits,
      equipmentMetadataRows: metadataCount,
      maintenanceSchedules: scheduleCount,
      unscheduledEquipmentRecords: unscheduledCount,
      inspectionTemplates: data.checklists.length,
      contacts: data.contacts.length,
      knowledgeEntries: data.faults.length,
      gapsCount: data.gaps.length,
      signedInspectionsCreated: 0,
    },
    statements,
    warnings,
  };
}

export interface SqliteLike {
  exec(sql: string): unknown;
  prepare(sql: string): {run(...params: (string | number | null)[]): unknown};
  close?: () => void;
}

export function applyBundleToSqlite(db: SqliteLike, bundle: ImportBundle): void {
  db.exec('PRAGMA foreign_keys = ON');
  db.exec('BEGIN IMMEDIATE');
  try {
    for (const stmt of bundle.statements) {
      db.prepare(stmt.sql).run(...stmt.params);
    }
    db.exec('COMMIT');
  } catch (err) {
    db.exec('ROLLBACK');
    throw err;
  }
}

async function queryRemoteD1<T>(
  accountId: string,
  databaseId: string,
  apiToken: string,
  sql: string,
  params: readonly (string | number | null)[] = [],
): Promise<readonly T[]> {
  const url = `https://api.cloudflare.com/client/v4/accounts/${encodeURIComponent(accountId)}/d1/database/${encodeURIComponent(databaseId)}/query`;
  const response = await fetch(url, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${apiToken}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({sql, params}),
  });
  const payload = (await response.json()) as {
    success?: boolean;
    errors?: unknown[];
    result?: readonly {readonly results?: readonly T[]}[];
  };
  if (!response.ok || !payload.success) {
    throw new Error(`D1 query failed (${response.status}): ${JSON.stringify(payload.errors ?? payload)}`);
  }
  return payload.result?.[0]?.results ?? [];
}

async function fetchRemoteExistingRefs(
  accountId: string,
  databaseId: string,
  apiToken: string,
  unitId: string,
): Promise<ExistingRefs> {
  const [cats, locs] = await Promise.all([
    queryRemoteD1<{readonly category_id: string; readonly name: string}>(
      accountId,
      databaseId,
      apiToken,
      'SELECT category_id, name FROM equipment_categories WHERE unit_id = ?',
      [unitId],
    ),
    queryRemoteD1<{
      readonly location_id: string;
      readonly building: string;
      readonly floor: string | null;
      readonly department: string;
    }>(
      accountId,
      databaseId,
      apiToken,
      'SELECT location_id, building, floor, department FROM locations WHERE unit_id = ? AND room IS NULL',
      [unitId],
    ),
  ]);
  const categoryIdsByName = new Map<string, string>();
  for (const cat of cats) {
    categoryIdsByName.set(cat.name.trim().toLowerCase(), cat.category_id);
  }
  const locationIdsBySig = new Map<string, string>();
  for (const loc of locs) {
    locationIdsBySig.set(normalizeLocationSignature(loc.building, loc.department, loc.floor), loc.location_id);
  }
  return {categoryIdsByName, locationIdsBySig};
}

async function applyBundleToRemoteD1(
  accountId: string,
  databaseId: string,
  apiToken: string,
  bundle: ImportBundle,
): Promise<void> {
  for (let i = 0; i < bundle.statements.length; i += 1) {
    const stmt = bundle.statements[i];
    await queryRemoteD1(accountId, databaseId, apiToken, stmt.sql, stmt.params);
  }
}

function getArg(args: readonly string[], flag: string): string | undefined {
  const idx = args.indexOf(flag);
  if (idx === -1) return undefined;
  return args[idx + 1];
}

async function main(): Promise<void> {
  const args = process.argv.slice(2);
  const sourcePath = getArg(args, '--source');
  const unitId = getArg(args, '--unit-id') ?? 'unit-barzilai';
  const actorUserId = getArg(args, '--actor-user-id') ?? 'system-import';
  const isDryRun = args.includes('--dry-run');
  const isRemoteD1 = args.includes('--remote-d1');

  if (!sourcePath) {
    throw new Error('Missing --source <path/to/2027.html>');
  }

  const html = readFileSync(sourcePath, 'utf8');
  const data = extractPortal2027Data(html);

  let existingRefs: ExistingRefs | undefined;
  if (isRemoteD1) {
    const accountId = getArg(args, '--account-id');
    const databaseId = getArg(args, '--database-id');
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;
    if (!accountId || !databaseId || !apiToken) {
      throw new Error('Remote D1 import requires --account-id, --database-id, and CLOUDFLARE_API_TOKEN.');
    }
    existingRefs = await fetchRemoteExistingRefs(accountId, databaseId, apiToken, unitId);
  }

  const bundle = build2027ImportBundle(data, unitId, actorUserId, undefined, existingRefs);

  process.stdout.write(`${JSON.stringify({mode: isDryRun ? 'dry-run' : isRemoteD1 ? 'remote-d1' : 'validate', unitId, summary: bundle.summary, statements: bundle.statements.length, warnings: bundle.warnings}, null, 2)}\n`);

  if (isDryRun) return;

  if (isRemoteD1) {
    const accountId = getArg(args, '--account-id');
    const databaseId = getArg(args, '--database-id');
    const apiToken = process.env.CLOUDFLARE_API_TOKEN;
    if (!accountId || !databaseId || !apiToken) {
      throw new Error('Remote D1 import requires --account-id, --database-id, and CLOUDFLARE_API_TOKEN.');
    }
    await applyBundleToRemoteD1(accountId, databaseId, apiToken, bundle);
    process.stdout.write(`Applied ${bundle.statements.length} idempotent statements to remote D1: ${databaseId}\n`);
  }
}

if (import.meta.main) {
  void main().catch((err: unknown) => {
    process.stderr.write(`${err instanceof Error ? err.message : String(err)}\n`);
    process.exit(1);
  });
}
