import {isValidIsoDate} from './clock';
import {buildCsvContent} from './spreadsheetExport';
import type {
  ContactKind,
  ContactPreview,
  EquipmentOperationalStatus,
  EquipmentRecord,
  MaintenanceFrequency,
  MaintenanceScheduleRecord,
  ManagedCategoryRecord,
  ManagedLocationRecord,
  SchedulingPolicy,
} from '../types/domain';

export type ImportEntityType =
  | 'equipment'
  | 'departments'
  | 'locations'
  | 'categories'
  | 'maintenance_schedules'
  | 'contacts';

export interface ImportFieldSpec {
  readonly key: string;
  readonly labelHe: string;
  readonly required: boolean;
  readonly aliases: readonly string[];
  readonly example: string;
}

export const IMPORT_FIELD_SPECS: Record<ImportEntityType, readonly ImportFieldSpec[]> = {
  equipment: [
    {key: 'eqId', labelHe: 'מזהה ציוד', required: true, aliases: ['eqid', 'eq_id', 'id', 'מזהה', 'מזהה ציוד'], example: 'DEMO-IMP-01'},
    {key: 'name', labelHe: 'שם ציוד', required: true, aliases: ['name', 'שם', 'שם ציוד'], example: 'מדחס אוויר רפואי גיבוי'},
    {key: 'family', labelHe: 'משפחת ציוד', required: true, aliases: ['family', 'משפחה', 'משפחת ציוד'], example: 'מדחסים'},
    {key: 'category', labelHe: 'קטגוריה', required: true, aliases: ['category', 'קטגוריה'], example: 'גזים רפואיים ואוויר'},
    {key: 'recordKind', labelHe: 'סוג רשומה', required: false, aliases: ['recordkind', 'record_kind', 'סוג רשומה', 'סוג'], example: 'individual'},
    {key: 'quantity', labelHe: 'כמות פיזית', required: false, aliases: ['quantity', 'qty', 'כמות', 'כמות פיזית'], example: '1'},
    {key: 'building', labelHe: 'מבנה', required: true, aliases: ['building', 'מבנה', 'בניין'], example: 'בניין מרכזי'},
    {key: 'department', labelHe: 'מחלקה', required: true, aliases: ['department', 'מחלקה'], example: 'חדר מכונות'},
    {key: 'floor', labelHe: 'קומה', required: false, aliases: ['floor', 'קומה'], example: 'קומה -1'},
    {key: 'room', labelHe: 'חדר / אזור', required: false, aliases: ['room', 'חדר', 'חדר / אזור'], example: 'אזור דחוסים'},
    {key: 'status', labelHe: 'סטטוס תפעולי', required: false, aliases: ['status', 'סטטוס', 'סטטוס תפעולי'], example: 'active'},
    {key: 'manufacturer', labelHe: 'יצרן', required: false, aliases: ['manufacturer', 'יצרן'], example: 'DemoAir'},
    {key: 'model', labelHe: 'דגם', required: false, aliases: ['model', 'דגם'], example: 'DA-400'},
    {key: 'serialNumber', labelHe: 'מספר סידורי', required: false, aliases: ['serialnumber', 'serial_number', 'serial', 'מספר סידורי'], example: 'SN-IMP-4001'},
    {key: 'assetNumber', labelHe: 'מספר נכס', required: false, aliases: ['assetnumber', 'asset_number', 'asset', 'מספר נכס'], example: 'AST-IMP-4001'},
    {key: 'qrCode', labelHe: 'קוד QR', required: false, aliases: ['qrcode', 'qr_code', 'qr', 'קוד qr'], example: 'MECH:DEMO-IMP-01'},
    {key: 'unscheduledReason', labelHe: 'סיבת אי-תזמון', required: false, aliases: ['unscheduledreason', 'unscheduled_reason', 'סיבת אי-תזמון'], example: 'ממתין לשיוך תוכנית מונעת'},
  ],
  departments: [
    {key: 'building', labelHe: 'מבנה', required: true, aliases: ['building', 'מבנה', 'בניין'], example: 'בניין אשפוז מערבי'},
    {key: 'department', labelHe: 'שם מחלקה', required: true, aliases: ['department', 'dept', 'מחלקה', 'שם מחלקה'], example: 'טיפול נמרץ לב'},
    {key: 'floor', labelHe: 'קומה', required: false, aliases: ['floor', 'קומה'], example: 'קומה 3'},
  ],
  locations: [
    {key: 'building', labelHe: 'מבנה', required: true, aliases: ['building', 'מבנה', 'בניין'], example: 'בניין כירורגי'},
    {key: 'department', labelHe: 'מחלקה', required: true, aliases: ['department', 'מחלקה'], example: 'חדרי ניתוח'},
    {key: 'floor', labelHe: 'קומה', required: false, aliases: ['floor', 'קומה'], example: 'קומה 2'},
    {key: 'room', labelHe: 'חדר / אזור', required: false, aliases: ['room', 'חדר', 'חדר / אזור'], example: 'חדר מכונות 4'},
  ],
  categories: [
    {key: 'name', labelHe: 'שם קטגוריה', required: true, aliases: ['name', 'category', 'שם קטגוריה', 'קטגוריה'], example: 'מערכות ואקום רפואי'},
    {key: 'defaultFamily', labelHe: 'משפחת ברירת מחדל', required: false, aliases: ['defaultfamily', 'default_family', 'family', 'משפחה', 'משפחת ברירת מחדל'], example: 'משאבות ואקום'},
  ],
  maintenance_schedules: [
    {key: 'schedId', labelHe: 'מזהה תזמון', required: false, aliases: ['schedid', 'sched_id', 'מזהה תזמון'], example: 'SCH-IMP-01'},
    {key: 'eqId', labelHe: 'מזהה ציוד משויך', required: true, aliases: ['eqid', 'eq_id', 'ציוד', 'מזהה ציוד', 'מזהה ציוד משויך'], example: 'AC-OR-01'},
    {key: 'title', labelHe: 'כותרת טיפול', required: true, aliases: ['title', 'כותרת', 'כותרת טיפול'], example: 'בדיקת שסתומי ביטחון שנתית'},
    {key: 'frequency', labelHe: 'תדירות', required: true, aliases: ['frequency', 'תדירות'], example: 'annual'},
    {key: 'policy', labelHe: 'מדיניות תזמון', required: false, aliases: ['policy', 'מדיניות', 'מדיניות תזמון'], example: 'fixed_calendar'},
    {key: 'isExternalVendor', labelHe: 'גורם חוץ', required: false, aliases: ['isexternalvendor', 'external', 'גורם חוץ'], example: 'false'},
    {key: 'anchorIso', labelHe: 'תאריך עוגן', required: true, aliases: ['anchoriso', 'anchor', 'תאריך עוגן'], example: '2026-06-01'},
    {key: 'nextDueIso', labelHe: 'מועד יעד הבא', required: true, aliases: ['nextdueiso', 'due', 'next_due', 'מועד יעד', 'מועד יעד הבא'], example: '2026-06-01'},
    {key: 'templateNote', labelHe: 'הערת תבנית', required: false, aliases: ['templatenote', 'note', 'הערה', 'הערת תבנית'], example: ''},
  ],
  contacts: [
    {key: 'name', labelHe: 'שם איש קשר / מוקד', required: true, aliases: ['name', 'שם', 'שם איש קשר', 'שם איש קשר / מוקד'], example: 'רועי לוי'},
    {key: 'roleTitle', labelHe: 'תפקיד', required: true, aliases: ['roletitle', 'role_title', 'role', 'תפקיד'], example: 'מהנדס שירות בכיר'},
    {key: 'departmentOrVendor', labelHe: 'מחלקה או שם ספק', required: true, aliases: ['departmentorvendor', 'vendor', 'company', 'department', 'מחלקה או שם ספק', 'ספק'], example: 'ספק דחסנים הדגמה בע״מ'},
    {key: 'phone', labelHe: 'טלפון', required: true, aliases: ['phone', 'tel', 'טלפון'], example: '050-6000123'},
    {key: 'email', labelHe: 'דוא״ל', required: false, aliases: ['email', 'דוא״ל', 'אימייל'], example: 'service@demo.local'},
    {key: 'kind', labelHe: 'סוג', required: false, aliases: ['kind', 'type', 'סוג'], example: 'service_provider'},
    {key: 'linkedEquipmentIds', labelHe: 'מזהי ציוד משויך (מופרד ב-;)', required: false, aliases: ['linkedequipmentids', 'equipment', 'ציוד משויך', 'מזהי ציוד משויך (מופרד ב-;)'], example: 'AC-OR-01'},
    {key: 'serviceAgreementStartIso', labelHe: 'תחילת הסכם', required: false, aliases: ['serviceagreementstartiso', 'start', 'תחילת הסכם'], example: '2026-01-01'},
    {key: 'serviceAgreementEndIso', labelHe: 'תוקף הסכם', required: false, aliases: ['serviceagreementendiso', 'end', 'תוקף הסכם'], example: '2026-12-31'},
    {key: 'notes', labelHe: 'הערות', required: false, aliases: ['notes', 'הערות'], example: 'מענה 24/7'},
  ],
};

export interface ParsedCsvTable {
  readonly headers: readonly string[];
  readonly rows: readonly (readonly string[])[];
}

/**
 * RFC 4180 CSV parser supporting UTF-8 BOM, Hebrew text, quoted fields, and escaped quotes.
 */
export function parseCsvText(rawText: string): ParsedCsvTable {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  if (!cleaned.trim()) {
    return {headers: [], rows: []};
  }

  const parsedRows: string[][] = [];
  let currentRow: string[] = [];
  let currentField = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i++) {
    const ch = cleaned[i];
    if (inQuotes) {
      if (ch === '"') {
        if (cleaned[i + 1] === '"') {
          currentField += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        currentField += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      currentRow.push(currentField.trim());
      currentField = '';
    } else if (ch === '\r') {
      if (cleaned[i + 1] === '\n') {
        i += 1;
      }
      currentRow.push(currentField.trim());
      parsedRows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else if (ch === '\n') {
      currentRow.push(currentField.trim());
      parsedRows.push(currentRow);
      currentRow = [];
      currentField = '';
    } else {
      currentField += ch;
    }
  }

  if (currentField.length > 0 || currentRow.length > 0) {
    currentRow.push(currentField.trim());
    parsedRows.push(currentRow);
  }

  const nonEmptyRows = parsedRows.filter((row) => row.some((cell) => cell.trim().length > 0));
  if (nonEmptyRows.length === 0) {
    return {headers: [], rows: []};
  }

  const headers = nonEmptyRows[0];
  const rows = nonEmptyRows.slice(1);
  return {headers, rows};
}

/**
 * Generates a downloadable Hebrew-compatible CSV template with headers and a synthetic example row.
 */
export function buildImportTemplateCsv(entity: ImportEntityType): string {
  const specs = IMPORT_FIELD_SPECS[entity];
  const headers = specs.map((s) => s.labelHe);
  const exampleRow = specs.map((s) => s.example);
  return buildCsvContent(headers, [exampleRow]);
}

function norm(value?: string | null): string {
  return (value ?? '').trim().normalize('NFC').toLowerCase();
}

/**
 * Automatically maps CSV column headers to entity field keys using Hebrew & English aliases.
 */
export function inferColumnMapping(
  entity: ImportEntityType,
  csvHeaders: readonly string[],
): Record<string, string> {
  const specs = IMPORT_FIELD_SPECS[entity];
  const mapping: Record<string, string> = {};
  const normalizedHeaders = csvHeaders.map((h) => ({raw: h, normalized: norm(h)}));

  for (const spec of specs) {
    const aliasSet = new Set([norm(spec.key), norm(spec.labelHe), ...spec.aliases.map(norm)]);
    const match = normalizedHeaders.find((h) => aliasSet.has(h.normalized));
    if (match) {
      mapping[spec.key] = match.raw;
    }
  }
  return mapping;
}

export interface ImportExistingSnapshot {
  readonly equipment: readonly EquipmentRecord[];
  readonly locations: readonly ManagedLocationRecord[];
  readonly categories: readonly ManagedCategoryRecord[];
  readonly maintenanceSchedules: readonly MaintenanceScheduleRecord[];
  readonly contacts: readonly ContactPreview[];
}

export type ImportNormalizedRow =
  | {
      readonly kind: 'equipment';
      readonly data: {
        readonly eqId: string;
        readonly name: string;
        readonly family: string;
        readonly category: string;
        readonly recordKind: 'individual' | 'group';
        readonly quantity: number;
        readonly building: string;
        readonly department: string;
        readonly floor?: string;
        readonly room?: string;
        readonly status: Exclude<EquipmentOperationalStatus, 'archived'>;
        readonly manufacturer?: string;
        readonly model?: string;
        readonly serialNumber?: string;
        readonly assetNumber?: string;
        readonly qrCode?: string;
        readonly unscheduledReason?: string;
      };
    }
  | {
      readonly kind: 'departments' | 'locations';
      readonly data: {
        readonly building: string;
        readonly department: string;
        readonly floor?: string;
        readonly room?: string;
      };
    }
  | {
      readonly kind: 'categories';
      readonly data: {
        readonly name: string;
        readonly defaultFamily?: string;
      };
    }
  | {
      readonly kind: 'maintenance_schedules';
      readonly data: {
        readonly schedId?: string;
        readonly eqId: string;
        readonly title: string;
        readonly frequency: MaintenanceFrequency;
        readonly policy: SchedulingPolicy;
        readonly isExternalVendor: boolean;
        readonly anchorIso: string;
        readonly nextDueIso: string;
        readonly templateNote?: string;
      };
    }
  | {
      readonly kind: 'contacts';
      readonly data: {
        readonly name: string;
        readonly roleTitle: string;
        readonly departmentOrVendor: string;
        readonly phone: string;
        readonly email?: string;
        readonly kind: ContactKind;
        readonly linkedEquipmentIds?: readonly string[];
        readonly serviceAgreementStartIso?: string;
        readonly serviceAgreementEndIso?: string;
        readonly notes?: string;
      };
    };

export interface ImportRowValidationResult {
  readonly rowNumber: number; // 1-based data row (CSV line = rowNumber + 1)
  readonly status: 'valid' | 'duplicate' | 'missing_relation' | 'error';
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly summaryLabel: string;
  readonly normalized?: ImportNormalizedRow;
}

export interface ImportValidationPreview {
  readonly entity: ImportEntityType;
  readonly totalRows: number;
  readonly validRows: readonly ImportRowValidationResult[];
  readonly invalidRows: readonly ImportRowValidationResult[];
  readonly duplicateCount: number;
  readonly missingRelationCount: number;
  readonly errorCount: number;
  readonly missingRequiredMappings: readonly string[];
  readonly canImport: boolean;
}

function parseBool(raw: string, fallback = false): boolean {
  const n = norm(raw);
  if (!n) return fallback;
  if (['true', '1', 'yes', 'כן', 'חיצוני', 'גורם חוץ'].includes(n)) return true;
  if (['false', '0', 'no', 'לא', 'פנימי', 'צוות פנימי'].includes(n)) return false;
  return fallback;
}

function parseRecordKind(raw: string): 'individual' | 'group' | null {
  const n = norm(raw);
  if (!n || n === 'individual' || n === 'יחידה' || n === 'יחידה בודדת' || n === 'בודד') {
    return 'individual';
  }
  if (n === 'group' || n === 'קבוצה' || n === 'קבוצת ציוד') {
    return 'group';
  }
  return null;
}

function parseEquipmentStatus(raw: string): Exclude<EquipmentOperationalStatus, 'archived'> | null {
  const n = norm(raw);
  if (!n || n === 'active' || n === 'תקין' || n === 'תקין ופעיל' || n === 'פעיל') return 'active';
  if (n === 'maintenance' || n === 'בתחזוקה' || n === 'תחזוקה') return 'maintenance';
  if (n === 'down' || n === 'מושבת') return 'down';
  return null;
}

function parseFrequency(raw: string): MaintenanceFrequency | null {
  const n = norm(raw);
  if (n === 'monthly' || n === 'חודשי') return 'monthly';
  if (n === 'quarterly' || n === 'תלת-חודשי' || n === 'תלת־חודשי' || n === 'רבעוני') return 'quarterly';
  if (n === 'annual' || n === 'שנתי') return 'annual';
  if (n === 'exceptional' || n === 'חריג') return 'exceptional';
  return null;
}

function parsePolicy(raw: string): SchedulingPolicy | null {
  const n = norm(raw);
  if (!n || n === 'fixed_calendar' || n === 'קבוע' || n === 'לוח שנה קבוע') return 'fixed_calendar';
  if (n === 'floating' || n === 'צף') return 'floating';
  return null;
}

function parseContactKind(raw: string): ContactKind | null {
  const n = norm(raw);
  if (!n || n === 'service_provider' || n === 'ספק שירות') return 'service_provider';
  if (n === 'department' || n === 'מחלקה' || n === 'מחלקה פנימית') return 'department';
  if (n === 'vendor' || n === 'ספק' || n === 'ספק חוץ') return 'vendor';
  return null;
}

function locationTupleKey(loc: {
  readonly building: string;
  readonly department: string;
  readonly floor?: string;
  readonly room?: string;
}): string {
  return [norm(loc.building), norm(loc.department), norm(loc.floor), norm(loc.room)].join('::');
}

/**
 * Validates every CSV row against schema rules, duplicate constraints, and cross-entity relationships.
 * Never silently overwrites existing records; never auto-creates maintenance schedules.
 */
export function validateImportRows(
  entity: ImportEntityType,
  table: ParsedCsvTable,
  columnMapping: Readonly<Record<string, string>>,
  existing: ImportExistingSnapshot,
): ImportValidationPreview {
  const specs = IMPORT_FIELD_SPECS[entity];
  const headerIndex = new Map<string, number>();
  table.headers.forEach((h, i) => headerIndex.set(h, i));

  const missingRequiredMappings = specs
    .filter((spec) => spec.required && (!columnMapping[spec.key] || !headerIndex.has(columnMapping[spec.key])))
    .map((spec) => spec.labelHe);

  const getVal = (row: readonly string[], fieldKey: string): string => {
    const colName = columnMapping[fieldKey];
    if (!colName) return '';
    const idx = headerIndex.get(colName);
    if (idx === undefined) return '';
    return (row[idx] ?? '').trim();
  };

  // Existing uniqueness sets
  const seenEqIds = new Set(existing.equipment.map((e) => norm(e.eqId)));
  const seenQrCodes = new Set(existing.equipment.map((e) => norm(e.qrCode)).filter(Boolean));
  const seenSerials = new Set(existing.equipment.map((e) => norm(e.serialNumber)).filter(Boolean));
  const seenAssets = new Set(existing.equipment.map((e) => norm(e.assetNumber)).filter(Boolean));
  const seenLocations = new Set(existing.locations.map((l) => locationTupleKey(l)));
  const seenCategories = new Set(existing.categories.map((c) => norm(c.name)));
  const seenSchedIds = new Set(existing.maintenanceSchedules.map((s) => norm(s.schedId)));
  const seenContacts = new Set(
    existing.contacts.map((c) => `${norm(c.name)}::${norm(c.phone)}`),
  );

  const existingEquipmentMap = new Map(existing.equipment.map((e) => [e.eqId, e]));
  const existingDeptNames = new Set(existing.locations.filter((l) => !l.isArchived).map((l) => norm(l.department)));
  const existingCatNames = new Set(existing.categories.filter((c) => !c.isArchived).map((c) => norm(c.name)));

  const validRows: ImportRowValidationResult[] = [];
  const invalidRows: ImportRowValidationResult[] = [];
  let duplicateCount = 0;
  let missingRelationCount = 0;
  let errorCount = 0;

  if (missingRequiredMappings.length > 0) {
    return {
      entity,
      totalRows: table.rows.length,
      validRows: [],
      invalidRows: [],
      duplicateCount: 0,
      missingRelationCount: 0,
      errorCount: 0,
      missingRequiredMappings,
      canImport: false,
    };
  }

  table.rows.forEach((row, idx) => {
    const rowNumber = idx + 1;
    const errors: string[] = [];
    const warnings: string[] = [];
    let isDuplicate = false;
    let isMissingRelation = false;
    let summaryLabel = `שורה ${rowNumber}`;
    let normalized: ImportNormalizedRow | undefined;

    if (entity === 'equipment') {
      const eqId = getVal(row, 'eqId');
      const name = getVal(row, 'name');
      const family = getVal(row, 'family');
      const category = getVal(row, 'category');
      const building = getVal(row, 'building');
      const department = getVal(row, 'department');
      const floor = getVal(row, 'floor') || undefined;
      const room = getVal(row, 'room') || undefined;
      const recordKindRaw = getVal(row, 'recordKind');
      const quantityRaw = getVal(row, 'quantity');
      const statusRaw = getVal(row, 'status');
      const manufacturer = getVal(row, 'manufacturer') || undefined;
      const model = getVal(row, 'model') || undefined;
      const serialNumber = getVal(row, 'serialNumber') || undefined;
      const assetNumber = getVal(row, 'assetNumber') || undefined;
      const qrCode = getVal(row, 'qrCode') || `MECH:${eqId}`;
      const unscheduledReason = getVal(row, 'unscheduledReason') || undefined;

      summaryLabel = eqId && name ? `${eqId} — ${name}` : eqId || name || summaryLabel;

      if (!eqId || eqId.length < 2) errors.push('מזהה ציוד חסר או קצר מדי (לפחות 2 תווים).');
      if (eqId && !/^[A-Za-z0-9._:-]+$/.test(eqId)) {
        errors.push('מזהה ציוד יכול להכיל אותיות אנגליות, ספרות והתווים - _ . : בלבד.');
      }
      if (!name || name.length < 2) errors.push('שם הציוד חסר או קצר מדי.');
      if (!family) errors.push('משפחת ציוד חסרה.');
      if (!category) errors.push('קטגוריה חסרה.');
      if (!building) errors.push('מבנה חסר.');
      if (!department) errors.push('מחלקה חסרה.');

      const recordKind = parseRecordKind(recordKindRaw);
      if (!recordKind) {
        errors.push(`סוג רשומה אינו תקין (״${recordKindRaw}״). השתמשו ב־individual או group.`);
      }

      const quantity = quantityRaw ? Number(quantityRaw) : 1;
      if (!Number.isInteger(quantity) || quantity < 1 || quantity > 999) {
        errors.push('כמות פיזית חייבת להיות מספר שלם בין 1 ל־999.');
      } else if (recordKind === 'individual' && quantity !== 1) {
        errors.push('עבור יחידה בודדת (individual) הכמות הפיזית חייבת להיות 1.');
      } else if (recordKind === 'group' && quantity < 2) {
        errors.push('עבור קבוצת ציוד (group) נדרשת כמות פיזית של 2 לפחות.');
      }

      const status = parseEquipmentStatus(statusRaw);
      if (!status) {
        errors.push(`סטטוס תפעולי אינו תקין (״${statusRaw}״). ערכים מותרים: active, maintenance, down.`);
      }

      // Duplicate checks (existing + intra-batch)
      if (eqId && seenEqIds.has(norm(eqId))) {
        isDuplicate = true;
        errors.push(`כפילות: מזהה הציוד ${eqId} כבר קיים (לא תתבצע דריסה שקטה).`);
      }
      if (qrCode && seenQrCodes.has(norm(qrCode))) {
        isDuplicate = true;
        errors.push(`כפילות: קוד QR ״${qrCode}״ כבר קיים במאגר או בקובץ.`);
      }
      if (serialNumber && seenSerials.has(norm(serialNumber))) {
        isDuplicate = true;
        errors.push(`כפילות: מספר סידורי ״${serialNumber}״ כבר קיים במאגר או בקובץ.`);
      }
      if (assetNumber && seenAssets.has(norm(assetNumber))) {
        isDuplicate = true;
        errors.push(`כפילות: מספר נכס ״${assetNumber}״ כבר קיים במאגר או בקובץ.`);
      }

      if (department && !existingDeptNames.has(norm(department))) {
        warnings.push(`המחלקה ״${department}״ תירשם כמיקום חדש בייבוא.`);
      }
      if (category && !existingCatNames.has(norm(category))) {
        warnings.push(`הקטגוריה ״${category}״ תירשם כקטגוריה חדשה בייבוא.`);
      }

      if (errors.length === 0 && recordKind && status) {
        seenEqIds.add(norm(eqId));
        if (qrCode) seenQrCodes.add(norm(qrCode));
        if (serialNumber) seenSerials.add(norm(serialNumber));
        if (assetNumber) seenAssets.add(norm(assetNumber));

        normalized = {
          kind: 'equipment',
          data: {
            eqId,
            name,
            family,
            category,
            recordKind,
            quantity,
            building,
            department,
            floor,
            room,
            status,
            manufacturer,
            model,
            serialNumber,
            assetNumber,
            qrCode,
            unscheduledReason,
          },
        };
      }
    } else if (entity === 'departments' || entity === 'locations') {
      const building = getVal(row, 'building');
      const department = getVal(row, 'department');
      const floor = getVal(row, 'floor') || undefined;
      const room = entity === 'locations' ? getVal(row, 'room') || undefined : undefined;
      summaryLabel = [building, department, floor, room].filter(Boolean).join(' · ') || summaryLabel;

      if (!building || building.length < 2) errors.push('שם מבנה חסר או קצר מדי.');
      if (!department || department.length < 2) errors.push('שם מחלקה חסר או קצר מדי.');

      const tupleKey = locationTupleKey({building, department, floor, room});
      if (building && department && seenLocations.has(tupleKey)) {
        isDuplicate = true;
        errors.push('כפילות: שילוב מבנה/מחלקה/קומה/חדר זה כבר קיים במערכת.');
      }

      if (errors.length === 0) {
        seenLocations.add(tupleKey);
        normalized = {
          kind: entity,
          data: {building, department, floor, room},
        };
      }
    } else if (entity === 'categories') {
      const name = getVal(row, 'name');
      const defaultFamily = getVal(row, 'defaultFamily') || undefined;
      summaryLabel = name || summaryLabel;

      if (!name || name.length < 2) errors.push('שם הקטגוריה חסר או קצר מדי.');
      if (name && seenCategories.has(norm(name))) {
        isDuplicate = true;
        errors.push(`כפילות: הקטגוריה ״${name}״ כבר קיימת.`);
      }

      if (errors.length === 0) {
        seenCategories.add(norm(name));
        normalized = {
          kind: 'categories',
          data: {name, defaultFamily},
        };
      }
    } else if (entity === 'maintenance_schedules') {
      const schedId = getVal(row, 'schedId') || undefined;
      const eqId = getVal(row, 'eqId');
      const title = getVal(row, 'title');
      const frequencyRaw = getVal(row, 'frequency');
      const policyRaw = getVal(row, 'policy');
      const isExternalVendor = parseBool(getVal(row, 'isExternalVendor'), false);
      const anchorIso = getVal(row, 'anchorIso');
      const nextDueIso = getVal(row, 'nextDueIso');
      const templateNote = getVal(row, 'templateNote') || undefined;

      summaryLabel = `${eqId || 'ללא ציוד'} — ${title || 'ללא כותרת'}`;

      if (!eqId) {
        errors.push('מזהה ציוד משויך חסר.');
      } else {
        const linkedEq = existingEquipmentMap.get(eqId);
        if (!linkedEq) {
          isMissingRelation = true;
          errors.push(`קשר חסר: הציוד ״${eqId}״ אינו קיים בקטלוג — יש לייבא ציוד לפני ייבוא תזמונים.`);
        } else if (linkedEq.status === 'archived') {
          isMissingRelation = true;
          errors.push(`קשר לא תקין: הציוד ״${eqId}״ נמצא בארכיון ואינו יכול לקבל תזמון פעיל.`);
        }
      }

      if (schedId && seenSchedIds.has(norm(schedId))) {
        isDuplicate = true;
        errors.push(`כפילות: מזהה התזמון ״${schedId}״ כבר קיים.`);
      }

      if (!title || title.length < 3) errors.push('כותרת הטיפול חסרה או קצרה מדי (לפחות 3 תווים).');

      const frequency = parseFrequency(frequencyRaw);
      if (!frequency) {
        errors.push(`תדירות אינה תקינה (״${frequencyRaw}״). ערכים מותרים: monthly, quarterly, annual, exceptional.`);
      }

      const policy = parsePolicy(policyRaw);
      if (!policy) {
        errors.push(`מדיניות תזמון אינה תקינה (״${policyRaw}״). ערכים מותרים: fixed_calendar, floating.`);
      }

      if (!isValidIsoDate(anchorIso)) {
        errors.push(`תאריך עוגן אינו תקין (״${anchorIso}״). נדרש פורמט YYYY-MM-DD.`);
      }
      if (!isValidIsoDate(nextDueIso)) {
        errors.push(`מועד יעד הבא אינו תקין (״${nextDueIso}״). נדרש פורמט YYYY-MM-DD.`);
      }

      if (errors.length === 0 && frequency && policy) {
        if (schedId) seenSchedIds.add(norm(schedId));
        normalized = {
          kind: 'maintenance_schedules',
          data: {
            schedId,
            eqId,
            title,
            frequency,
            policy,
            isExternalVendor,
            anchorIso,
            nextDueIso,
            templateNote,
          },
        };
      }
    } else if (entity === 'contacts') {
      const name = getVal(row, 'name');
      const roleTitle = getVal(row, 'roleTitle');
      const departmentOrVendor = getVal(row, 'departmentOrVendor');
      const phone = getVal(row, 'phone');
      const email = getVal(row, 'email') || undefined;
      const kindRaw = getVal(row, 'kind');
      const linkedRaw = getVal(row, 'linkedEquipmentIds');
      const startIso = getVal(row, 'serviceAgreementStartIso') || undefined;
      const endIso = getVal(row, 'serviceAgreementEndIso') || undefined;
      const notes = getVal(row, 'notes') || undefined;

      summaryLabel = name && departmentOrVendor ? `${name} (${departmentOrVendor})` : name || summaryLabel;

      if (!name || name.length < 2) errors.push('שם איש הקשר חסר או קצר מדי.');
      if (!roleTitle || roleTitle.length < 2) errors.push('תפקיד חסר.');
      if (!departmentOrVendor || departmentOrVendor.length < 2) errors.push('מחלקה או שם ספק חסר.');
      if (!phone || phone.length < 4) errors.push('מספר טלפון חסר או קצר מדי.');
      if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
        errors.push(`כתובת דוא״ל אינה תקינה (״${email}״).`);
      }

      const kind = parseContactKind(kindRaw);
      if (!kind) {
        errors.push(`סוג איש קשר אינו תקין (״${kindRaw}״). ערכים מותרים: department, service_provider, vendor.`);
      }

      if (startIso && !isValidIsoDate(startIso)) {
        errors.push(`תאריך תחילת הסכם אינו תקין (״${startIso}״).`);
      }
      if (endIso && !isValidIsoDate(endIso)) {
        errors.push(`תאריך תוקף הסכם אינו תקין (״${endIso}״).`);
      }

      const linkedEquipmentIds = linkedRaw
        ? Array.from(new Set(linkedRaw.split(/[;|]/).map((s) => s.trim()).filter(Boolean)))
        : [];
      for (const linkedId of linkedEquipmentIds) {
        if (!existingEquipmentMap.has(linkedId)) {
          isMissingRelation = true;
          errors.push(`קשר חסר: הציוד המשויך ״${linkedId}״ אינו קיים בקטלוג.`);
        }
      }

      const contactKey = `${norm(name)}::${norm(phone)}`;
      if (name && phone && seenContacts.has(contactKey)) {
        isDuplicate = true;
        errors.push(`כפילות: איש הקשר ״${name}״ עם הטלפון ${phone} כבר קיים.`);
      }

      if (errors.length === 0 && kind) {
        seenContacts.add(contactKey);
        normalized = {
          kind: 'contacts',
          data: {
            name,
            roleTitle,
            departmentOrVendor,
            phone,
            email,
            kind,
            linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
            serviceAgreementStartIso: startIso,
            serviceAgreementEndIso: endIso,
            notes,
          },
        };
      }
    }

    if (errors.length === 0 && normalized) {
      validRows.push({
        rowNumber,
        status: 'valid',
        errors: [],
        warnings,
        summaryLabel,
        normalized,
      });
    } else {
      const status: ImportRowValidationResult['status'] = isDuplicate
        ? 'duplicate'
        : isMissingRelation
          ? 'missing_relation'
          : 'error';
      if (isDuplicate) duplicateCount += 1;
      if (isMissingRelation) missingRelationCount += 1;
      errorCount += 1;
      invalidRows.push({
        rowNumber,
        status,
        errors,
        warnings,
        summaryLabel,
      });
    }
  });

  return {
    entity,
    totalRows: table.rows.length,
    validRows,
    invalidRows,
    duplicateCount,
    missingRelationCount,
    errorCount,
    missingRequiredMappings,
    // Strict atomic batch rule: import is allowed only when at least 1 valid row exists AND zero invalid rows
    canImport: validRows.length > 0 && invalidRows.length === 0,
  };
}
