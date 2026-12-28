import {z} from 'zod';
import {getNow, getTodayIso} from './clock';
import {clampCertificateAlertDays, DEFAULT_CERTIFICATE_ALERT_DAYS} from './vendorCertificates';
import type {
  ContactPreview,
  CorrectiveActionRecord,
  EquipmentOperationalStatus,
  EquipmentRecord,
  InspectionTemplate,
  KnowledgeEntry,
  MaintenanceScheduleRecord,
  ManagedCategoryRecord,
  ManagedLocationRecord,
  NotificationPreferences,
  OperationalAlert,
  ReturnToServiceRecord,
  SignedInspectionLogEntry,
  TechnicalDocumentRecord,
  VendorCertificateRecord,
} from '../types/domain';

export const DEMO_BACKUP_SCHEMA_VERSION = 3 as const;
export const DEMO_BACKUP_SCOPE = 'mechanix_demo_local_only' as const;

export const DEFAULT_NOTIFICATION_PREFS: NotificationPreferences = {
  overdueMaintenanceAlerts: true,
  inspectionDeficiencyAlerts: true,
  certificateExpiryAlerts: true,
  returnToServiceNotifications: true,
};

export interface DemoBackupStateData {
  readonly equipment: readonly EquipmentRecord[];
  readonly locations: readonly ManagedLocationRecord[];
  readonly categories: readonly ManagedCategoryRecord[];
  readonly maintenanceSchedules: readonly MaintenanceScheduleRecord[];
  readonly inspectionTemplates: readonly InspectionTemplate[];
  readonly contacts: readonly ContactPreview[];
  readonly equipmentStatusOverrides: Readonly<Record<string, EquipmentOperationalStatus>>;
  readonly correctiveActions: readonly CorrectiveActionRecord[];
  readonly returnToServiceLog: readonly ReturnToServiceRecord[];
  readonly alerts: readonly OperationalAlert[];
  readonly knowledgeEntries: readonly KnowledgeEntry[];
  readonly vendorCertificates: readonly VendorCertificateRecord[];
  readonly certificateAlertDays: number;
  readonly signedInspections: readonly SignedInspectionLogEntry[];
  readonly technicalDocuments: readonly TechnicalDocumentRecord[];
  readonly notificationPreferences: NotificationPreferences;
}

export interface DemoBackupEntityCounts {
  readonly equipment: number;
  readonly physicalUnits: number;
  readonly locations: number;
  readonly categories: number;
  readonly maintenanceSchedules: number;
  readonly inspectionTemplates: number;
  readonly signedInspections: number;
  readonly correctiveActions: number;
  readonly returnToServiceLog: number;
  readonly alerts: number;
  readonly knowledgeEntries: number;
  readonly contacts: number;
  readonly vendorCertificates: number;
  readonly technicalDocuments: number;
}

export interface DemoBackupEnvelope {
  readonly format: 'MECHANIX_DEMO_BACKUP';
  readonly schemaVersion: typeof DEMO_BACKUP_SCHEMA_VERSION;
  readonly scope: typeof DEMO_BACKUP_SCOPE;
  readonly exportedAtIso: string;
  readonly includesSecrets: false;
  readonly counts: DemoBackupEntityCounts;
  readonly integrityChecksum: string;
  readonly data: DemoBackupStateData;
}

const SENSITIVE_FIELD_NAMES = new Set([
  'password',
  'passwd',
  'secret',
  'token',
  'accesstoken',
  'access_token',
  'refreshtoken',
  'refresh_token',
  'idtoken',
  'id_token',
  'apikey',
  'api_key',
  'authorization',
  'cookie',
  'sessionid',
  'session_id',
  'clerksecretkey',
  'clerk_secret_key',
  'jwt',
  'credentials',
  'privatekey',
  'private_key',
]);

const SENSITIVE_VALUE_PREFIX = /^(?:sk_live_|sk_test_|whsec_|Bearer\s+|eyJ[A-Za-z0-9_-]+\.eyJ)/;

/**
 * Recursively strips any credential, token, or secret keys/values so backups never leak sensitive data.
 */
export function stripSensitiveFields<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (SENSITIVE_VALUE_PREFIX.test(value.trim())) {
      return '[REDACTED]' as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripSensitiveFields(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [key, val] of Object.entries(value as Record<string, unknown>)) {
      if (SENSITIVE_FIELD_NAMES.has(key.toLowerCase())) {
        continue;
      }
      out[key] = stripSensitiveFields(val);
    }
    return out as T;
  }
  return value;
}

/**
 * Deterministic 64-bit hex integrity checksum (dual FNV-1a) for backup tamper/corruption detection.
 */
export function computeBackupChecksum(data: DemoBackupStateData): string {
  const serialized = JSON.stringify(data);
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < serialized.length; i++) {
    const c = serialized.charCodeAt(i);
    h1 ^= c;
    h1 = Math.imul(h1, 0x01000193) >>> 0;
    h2 ^= c + (i & 0xff);
    h2 = Math.imul(h2, 0x85ebca6b) >>> 0;
  }
  return `${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}

export function countBackupEntities(data: DemoBackupStateData): DemoBackupEntityCounts {
  return {
    equipment: data.equipment.length,
    physicalUnits: data.equipment.reduce((sum, eq) => sum + (Number.isFinite(eq.quantity) ? eq.quantity : 1), 0),
    locations: data.locations.length,
    categories: data.categories.length,
    maintenanceSchedules: data.maintenanceSchedules.length,
    inspectionTemplates: data.inspectionTemplates.length,
    signedInspections: data.signedInspections.length,
    correctiveActions: data.correctiveActions.length,
    returnToServiceLog: data.returnToServiceLog.length,
    alerts: data.alerts.length,
    knowledgeEntries: data.knowledgeEntries.length,
    contacts: data.contacts.length,
    vendorCertificates: data.vendorCertificates.length,
    technicalDocuments: data.technicalDocuments.length,
  };
}

/**
 * Creates a versioned, secret-free local Demo backup JSON envelope.
 */
export function createDemoBackupEnvelope(state: DemoBackupStateData): DemoBackupEnvelope {
  const sanitizedData = stripSensitiveFields<DemoBackupStateData>({
    equipment: state.equipment,
    locations: state.locations,
    categories: state.categories,
    maintenanceSchedules: state.maintenanceSchedules,
    inspectionTemplates: state.inspectionTemplates,
    contacts: state.contacts,
    equipmentStatusOverrides: state.equipmentStatusOverrides,
    correctiveActions: state.correctiveActions,
    returnToServiceLog: state.returnToServiceLog,
    alerts: state.alerts,
    knowledgeEntries: state.knowledgeEntries,
    vendorCertificates: state.vendorCertificates,
    certificateAlertDays: clampCertificateAlertDays(state.certificateAlertDays),
    signedInspections: state.signedInspections,
    technicalDocuments: state.technicalDocuments ?? [],
    notificationPreferences: state.notificationPreferences ?? DEFAULT_NOTIFICATION_PREFS,
  });

  return {
    format: 'MECHANIX_DEMO_BACKUP',
    schemaVersion: DEMO_BACKUP_SCHEMA_VERSION,
    scope: DEMO_BACKUP_SCOPE,
    exportedAtIso: getNow().toISOString(),
    includesSecrets: false,
    counts: countBackupEntities(sanitizedData),
    integrityChecksum: computeBackupChecksum(sanitizedData),
    data: sanitizedData,
  };
}

const minimalEquipmentSchema = z.object({
  eqId: z.string().trim().min(1),
  name: z.string().trim().min(1),
  family: z.string().trim().min(1),
  category: z.string().trim().min(1),
  recordKind: z.enum(['individual', 'group']),
  quantity: z.number().int().min(1),
  status: z.enum(['active', 'maintenance', 'down', 'archived']),
  location: z.object({
    building: z.string().trim().min(1),
    department: z.string().trim().min(1),
    floor: z.string().optional(),
    room: z.string().optional(),
  }),
  isUnscheduled: z.boolean(),
}).passthrough();

const minimalScheduleSchema = z.object({
  schedId: z.string().trim().min(1),
  eqId: z.string().trim().min(1),
  title: z.string().trim().min(1),
  frequency: z.enum(['monthly', 'quarterly', 'annual', 'exceptional']),
  policy: z.enum(['fixed_calendar', 'floating']),
  isExternalVendor: z.boolean(),
  anchorIso: z.string().trim().min(1),
  nextDueIso: z.string().trim().min(1),
}).passthrough();

const rawStatePayloadSchema = z.object({
  equipment: z.array(minimalEquipmentSchema).min(1, 'גיבוי חייב לכלול לפחות רשומת ציוד אחת.'),
  locations: z.array(z.object({locationId: z.string(), building: z.string(), department: z.string()}).passthrough()).optional(),
  categories: z.array(z.object({categoryId: z.string(), name: z.string()}).passthrough()).optional(),
  maintenanceSchedules: z.array(minimalScheduleSchema).optional(),
  inspectionTemplates: z.array(z.object({templateId: z.string(), title: z.string(), items: z.array(z.unknown())}).passthrough()).optional(),
  contacts: z.array(z.object({contactId: z.string(), name: z.string()}).passthrough()).optional(),
  equipmentStatusOverrides: z.record(z.string(), z.enum(['active', 'maintenance', 'down', 'archived'])).optional(),
  correctiveActions: z.array(z.object({actionId: z.string(), eqId: z.string()}).passthrough()).optional(),
  returnToServiceLog: z.array(z.object({rtsId: z.string(), eqId: z.string()}).passthrough()).optional(),
  alerts: z.array(z.object({alertId: z.string(), title: z.string()}).passthrough()).optional(),
  knowledgeEntries: z.array(z.object({docId: z.string(), title: z.string()}).passthrough()).optional(),
  vendorCertificates: z.array(z.object({certId: z.string(), vendorName: z.string()}).passthrough()).optional(),
  certificateAlertDays: z.number().int().min(1).max(365).optional(),
  signedInspections: z.array(z.object({inspectionId: z.string(), eqId: z.string()}).passthrough()).optional(),
  technicalDocuments: z.array(z.object({docId: z.string(), title: z.string()}).passthrough()).optional(),
  notificationPreferences: z
    .object({
      overdueMaintenanceAlerts: z.boolean(),
      inspectionDeficiencyAlerts: z.boolean(),
      certificateExpiryAlerts: z.boolean(),
      returnToServiceNotifications: z.boolean(),
    })
    .optional(),
});

export interface BackupRestorePreview {
  readonly ok: boolean;
  readonly detectedVersionLabel: string;
  readonly exportedAtIso?: string;
  readonly checksumVerified: boolean | null;
  readonly errors: readonly string[];
  readonly warnings: readonly string[];
  readonly incomingCounts?: DemoBackupEntityCounts;
  readonly normalizedState?: DemoBackupStateData;
}

function norm(value?: string | null): string {
  return (value ?? '').trim().normalize('NFC').toLowerCase();
}

function deriveLocationsFromEquipment(equipment: readonly EquipmentRecord[]): readonly ManagedLocationRecord[] {
  const today = getTodayIso();
  const seen = new Map<string, ManagedLocationRecord>();
  let idx = 1;
  for (const eq of equipment) {
    const key = [norm(eq.location.building), norm(eq.location.department), norm(eq.location.floor), norm(eq.location.room)].join('::');
    if (!seen.has(key)) {
      seen.set(key, {
        locationId: `LOC-DEMO-${String(idx).padStart(2, '0')}`,
        building: eq.location.building,
        floor: eq.location.floor,
        department: eq.location.department,
        room: eq.location.room,
        isArchived: false,
        createdAtIso: today,
        updatedAtIso: today,
      });
      idx += 1;
    }
  }
  return Array.from(seen.values());
}

function deriveCategoriesFromEquipment(equipment: readonly EquipmentRecord[]): readonly ManagedCategoryRecord[] {
  const today = getTodayIso();
  const seen = new Map<string, ManagedCategoryRecord>();
  let idx = 1;
  for (const eq of equipment) {
    const key = norm(eq.category);
    if (!seen.has(key)) {
      seen.set(key, {
        categoryId: `CAT-DEMO-${String(idx).padStart(2, '0')}`,
        name: eq.category,
        defaultFamily: eq.family,
        isArchived: false,
        createdAtIso: today,
        updatedAtIso: today,
      });
      idx += 1;
    }
  }
  return Array.from(seen.values());
}

/**
 * Validates, verifies integrity, and upgrades (Batch 1 / Batch 2 / Batch 3) a Demo backup JSON string.
 */
export function validateAndPreviewDemoBackup(
  rawJson: string,
  fallbacks: {
    readonly defaultTemplates: readonly InspectionTemplate[];
    readonly defaultContacts: readonly ContactPreview[];
  },
): BackupRestorePreview {
  let parsedUnknown: unknown;
  try {
    parsedUnknown = JSON.parse(rawJson);
  } catch {
    return {
      ok: false,
      detectedVersionLabel: 'קובץ לא תקין',
      checksumVerified: null,
      errors: ['קובץ ה־JSON אינו תקין ולא ניתן לפענוח.'],
      warnings: [],
    };
  }

  if (!parsedUnknown || typeof parsedUnknown !== 'object' || Array.isArray(parsedUnknown)) {
    return {
      ok: false,
      detectedVersionLabel: 'מבנה לא תקין',
      checksumVerified: null,
      errors: ['תוכן הקובץ חייב להיות אובייקט JSON תקני של גיבוי MECHANIX.'],
      warnings: [],
    };
  }

  const obj = parsedUnknown as Record<string, unknown>;
  const errors: string[] = [];
  const warnings: string[] = [];
  let checksumVerified: boolean | null = null;
  let detectedVersionLabel = 'גיבוי ישיר (Batch 1 / Batch 2)';
  let exportedAtIso: string | undefined;
  let candidateData: unknown = obj;

  // Reject any production backup or foreign scope explicitly
  if (typeof obj.scope === 'string' && obj.scope !== DEMO_BACKUP_SCOPE) {
    return {
      ok: false,
      detectedVersionLabel: 'היקף לא תואם',
      checksumVerified: false,
      errors: [`קובץ הגיבוי שייך להיקף ״${obj.scope}״ ואינו גיבוי מקומי של נתוני הדגמה.`],
      warnings: [],
    };
  }

  if (obj.format === 'MECHANIX_DEMO_BACKUP' && obj.data && typeof obj.data === 'object') {
    const version = Number(obj.schemaVersion ?? 1);
    if (version > DEMO_BACKUP_SCHEMA_VERSION) {
      return {
        ok: false,
        detectedVersionLabel: `גרסת סכמה ${version}`,
        checksumVerified: false,
        errors: [`גרסת הגיבוי (${version}) חדשה יותר מהגרסה הנתמכת (${DEMO_BACKUP_SCHEMA_VERSION}).`],
        warnings: [],
      };
    }
    detectedVersionLabel =
      version === 3
        ? 'גיבוי MECHANIX מקומי (גרסת סכמה 3 — Batch 3)'
        : `גיבוי MECHANIX מקומי (גרסת סכמה ${version} — תאימות לאחור)`;
    exportedAtIso = typeof obj.exportedAtIso === 'string' ? obj.exportedAtIso : undefined;
    candidateData = obj.data;

    if (typeof obj.integrityChecksum === 'string' && version === 3) {
      const actualChecksum = computeBackupChecksum(obj.data as DemoBackupStateData);
      if (actualChecksum !== obj.integrityChecksum) {
        checksumVerified = false;
        errors.push('בדיקת שלמות (Checksum) נכשלה — ייתכן שהקובץ נערך ידנית או נפגם.');
      } else {
        checksumVerified = true;
      }
    }
  } else if (Array.isArray(obj.equipment)) {
    // Raw mechanix_2_demo_ops_v1 snapshot from Batch 1 or Batch 2
    const hasBatch2Entities = Array.isArray(obj.inspectionTemplates) && Array.isArray(obj.contacts);
    detectedVersionLabel = hasBatch2Entities
      ? 'תצלום מאגר הדגמה מקומי (תואם Batch 2)'
      : 'תצלום מאגר הדגמה מקומי (תואם Batch 1 — יושלמו שדות חסרים)';
    warnings.push('זוהה תצלום גולמי ללא חתימת שלמות (Checksum) — בוצעו בדיקות סכמה ותקינות קשרים.');
  } else {
    return {
      ok: false,
      detectedVersionLabel: 'פורמט לא מזוהה',
      checksumVerified: null,
      errors: ['הקובץ אינו תואם לפורמט גיבוי הדגמה של MECHANIX (חסר מערך equipment).'],
      warnings: [],
    };
  }

  const parsedData = rawStatePayloadSchema.safeParse(candidateData);
  if (!parsedData.success) {
    return {
      ok: false,
      detectedVersionLabel,
      exportedAtIso,
      checksumVerified,
      errors: [
        ...errors,
        ...parsedData.error.issues.slice(0, 8).map((i) => `שגיאת סכמה (${i.path.join('.')}): ${i.message}`),
      ],
      warnings,
    };
  }

  const sanitized = stripSensitiveFields(parsedData.data);
  const equipment = sanitized.equipment as unknown as EquipmentRecord[];
  const locations =
    sanitized.locations && sanitized.locations.length > 0
      ? (sanitized.locations as unknown as ManagedLocationRecord[])
      : deriveLocationsFromEquipment(equipment);
  const categories =
    sanitized.categories && sanitized.categories.length > 0
      ? (sanitized.categories as unknown as ManagedCategoryRecord[])
      : deriveCategoriesFromEquipment(equipment);
  const maintenanceSchedules = (sanitized.maintenanceSchedules ?? []) as unknown as MaintenanceScheduleRecord[];
  const inspectionTemplates =
    sanitized.inspectionTemplates && sanitized.inspectionTemplates.length > 0
      ? (sanitized.inspectionTemplates as unknown as InspectionTemplate[]).map((t) => ({
          ...t,
          version: t.version ?? 1,
          isArchived: t.isArchived ?? false,
        }))
      : fallbacks.defaultTemplates;
  const contacts =
    sanitized.contacts && sanitized.contacts.length > 0
      ? (sanitized.contacts as unknown as ContactPreview[]).map((c) => ({
          ...c,
          isArchived: c.isArchived ?? false,
        }))
      : fallbacks.defaultContacts;
  const correctiveActions = (sanitized.correctiveActions ?? []) as unknown as CorrectiveActionRecord[];
  const returnToServiceLog = (sanitized.returnToServiceLog ?? []) as unknown as ReturnToServiceRecord[];
  const alerts = (sanitized.alerts ?? []) as unknown as OperationalAlert[];
  const knowledgeEntries = (sanitized.knowledgeEntries ?? []) as unknown as KnowledgeEntry[];
  const vendorCertificates = (sanitized.vendorCertificates ?? []) as unknown as VendorCertificateRecord[];
  const signedInspections = (sanitized.signedInspections ?? []) as unknown as SignedInspectionLogEntry[];
  const technicalDocuments = (sanitized.technicalDocuments ?? []) as unknown as TechnicalDocumentRecord[];
  const certificateAlertDays = clampCertificateAlertDays(
    sanitized.certificateAlertDays ?? DEFAULT_CERTIFICATE_ALERT_DAYS,
  );
  const notificationPreferences: NotificationPreferences =
    sanitized.notificationPreferences ?? DEFAULT_NOTIFICATION_PREFS;

  // Referential & uniqueness integrity checks
  const eqIdSet = new Set<string>();
  for (const eq of equipment) {
    const key = norm(eq.eqId);
    if (eqIdSet.has(key)) {
      errors.push(`שגיאת שלמות: מזהה ציוד כפול בקובץ (${eq.eqId}).`);
    }
    eqIdSet.add(key);
  }

  const schedIdSet = new Set<string>();
  for (const sched of maintenanceSchedules) {
    const sKey = norm(sched.schedId);
    if (schedIdSet.has(sKey)) {
      errors.push(`שגיאת שלמות: מזהה תזמון כפול בקובץ (${sched.schedId}).`);
    }
    schedIdSet.add(sKey);
    if (!eqIdSet.has(norm(sched.eqId))) {
      errors.push(`שגיאת שלמות: תזמון ${sched.schedId} מפנה לציוד שאינו קיים בגיבוי (${sched.eqId}).`);
    }
  }

  for (const doc of technicalDocuments) {
    for (const linkedEq of doc.linkedEquipmentIds ?? []) {
      if (!eqIdSet.has(norm(linkedEq))) {
        warnings.push(`מסמך ${doc.docId} מפנה לציוד ${linkedEq} שאינו מופיע בגיבוי.`);
      }
    }
  }

  if (!sanitized.technicalDocuments) {
    warnings.push('הגיבוי אינו כולל רשימת מסמכים טכניים (Batch 3) — תאותחל רשימה ריקה ללא אובדן נתונים.');
  }

  const normalizedState: DemoBackupStateData = {
    equipment,
    locations,
    categories,
    maintenanceSchedules,
    inspectionTemplates,
    contacts,
    equipmentStatusOverrides: (sanitized.equipmentStatusOverrides ?? {}) as Readonly<
      Record<string, EquipmentOperationalStatus>
    >,
    correctiveActions,
    returnToServiceLog,
    alerts,
    knowledgeEntries,
    vendorCertificates,
    certificateAlertDays,
    signedInspections,
    technicalDocuments,
    notificationPreferences,
  };

  return {
    ok: errors.length === 0,
    detectedVersionLabel,
    exportedAtIso,
    checksumVerified,
    errors,
    warnings,
    incomingCounts: countBackupEntities(normalizedState),
    normalizedState: errors.length === 0 ? normalizedState : undefined,
  };
}
