import {addCalendarDaysIso, getNow, getTodayIso} from '@shared/domain/clock';
import {canAuthorizeReturnToService} from '@shared/domain/inspectionRules';
import {hasPermission} from '@shared/domain/permissions';
import {
  DEFAULT_CERTIFICATE_ALERT_DAYS,
  canVerifyVendorCertificate,
  clampCertificateAlertDays,
} from '@shared/domain/vendorCertificates';
import {
  equipmentFormSchema,
  managedCategoryFormSchema,
  managedLocationFormSchema,
  type EquipmentFormValues,
  type ManagedCategoryFormValues,
  type ManagedLocationFormValues,
} from '@shared/schemas/equipment';
import {
  maintenanceScheduleFormSchema,
  type MaintenanceScheduleFormValues,
} from '@shared/schemas/maintenance';
import {
  contactFormSchema,
  correctiveActionUpdateSchema,
  inspectionTemplateFormSchema,
  knowledgeEntryFormSchema,
  type ContactFormValues,
  type CorrectiveActionUpdateValues,
  type InspectionTemplateFormValues,
  type KnowledgeEntryFormValues,
} from '@shared/schemas/operations';
import {
  notificationPreferencesSchema,
  technicalDocumentFormSchema,
  type NotificationPreferencesValues,
  type TechnicalDocumentFormValues,
} from '@shared/schemas/documents';
import type {ImportEntityType, ImportValidationPreview} from '@shared/domain/dataImport';
import {
  DEFAULT_NOTIFICATION_PREFS,
  createDemoBackupEnvelope,
  validateAndPreviewDemoBackup,
  type BackupRestorePreview,
  type DemoBackupEnvelope,
} from '@shared/domain/demoBackup';
import {documentStorageAdapter} from './documentStorage';
import type {
  ContactPreview,
  CorrectiveActionHistoryEntry,
  CorrectiveActionRecord,
  CorrectiveActionStatus,
  DemoUser,
  EquipmentOperationalStatus,
  EquipmentRecord,
  InspectionResponseSnapshot,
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
} from '@shared/types/domain';
import {
  DEMO_CONTACTS,
  DEMO_INSPECTION_TEMPLATES,
  buildDemoAlerts,
  buildDemoCorrectiveActions,
  buildDemoEquipment,
  buildDemoKnowledgeEntries,
  buildDemoMaintenanceSchedules,
  buildDemoTechnicalDocuments,
  buildDemoVendorCertificates,
} from './demoFixtures';

/**
 * Dedicated isolated storage key for Demo operational state.
 * Completely separate from mechanix_2_ui_prefs_v1 and mechanix_2_demo_inspection_drafts_v1.
 */
export const DEMO_OPS_STORAGE_KEY = 'mechanix_2_demo_ops_v1';

export interface DemoOperationalState {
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

export type DemoActionResult<T> =
  | {readonly ok: true; readonly data: T}
  | {readonly ok: false; readonly error: string};

function norm(value?: string | null): string {
  return (value ?? '').trim().normalize('NFC').toLowerCase();
}

function locationTupleKey(loc: {
  readonly building: string;
  readonly department: string;
  readonly floor?: string;
  readonly room?: string;
}): string {
  return [norm(loc.building), norm(loc.department), norm(loc.floor), norm(loc.room)].join('::');
}

function seedLocationsFromEquipment(
  equipment: readonly EquipmentRecord[],
): readonly ManagedLocationRecord[] {
  const today = getTodayIso();
  const seen = new Map<string, ManagedLocationRecord>();
  let idx = 1;
  for (const eq of equipment) {
    const key = locationTupleKey(eq.location);
    if (!seen.has(key)) {
      seen.set(key, {
        locationId: `LOC-BZ-${String(idx).padStart(2, '0')}`,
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

function seedCategoriesFromEquipment(
  equipment: readonly EquipmentRecord[],
): readonly ManagedCategoryRecord[] {
  const today = getTodayIso();
  const seen = new Map<string, ManagedCategoryRecord>();
  let idx = 1;
  for (const eq of equipment) {
    const key = norm(eq.category);
    if (!seen.has(key)) {
      seen.set(key, {
        categoryId: `CAT-BZ-${String(idx).padStart(2, '0')}`,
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

function buildInitialState(): DemoOperationalState {
  const equipment = buildDemoEquipment();
  const today = getTodayIso();
  return {
    equipment,
    locations: seedLocationsFromEquipment(equipment),
    categories: seedCategoriesFromEquipment(equipment),
    maintenanceSchedules: buildDemoMaintenanceSchedules().map((s) => ({
      ...s,
      isArchived: s.isArchived ?? false,
    })),
    inspectionTemplates: DEMO_INSPECTION_TEMPLATES.map((tpl) => ({
      ...tpl,
      version: tpl.version ?? 1,
      isArchived: tpl.isArchived ?? false,
      updatedAtIso: tpl.updatedAtIso ?? today,
    })),
    contacts: DEMO_CONTACTS.map((c) => ({
      ...c,
      isArchived: c.isArchived ?? false,
      updatedAtIso: c.updatedAtIso ?? today,
    })),
    equipmentStatusOverrides: {},
    correctiveActions: buildDemoCorrectiveActions(),
    returnToServiceLog: [],
    alerts: buildDemoAlerts(),
    knowledgeEntries: buildDemoKnowledgeEntries(),
    vendorCertificates: buildDemoVendorCertificates(),
    certificateAlertDays: DEFAULT_CERTIFICATE_ALERT_DAYS,
    signedInspections: [],
    technicalDocuments: buildDemoTechnicalDocuments(),
    notificationPreferences: DEFAULT_NOTIFICATION_PREFS,
  };
}

function getStorage(): Storage | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    return null;
  }
  return null;
}

function readState(): DemoOperationalState {
  const storage = getStorage();
  if (!storage) {
    return buildInitialState();
  }
  try {
    const raw = storage.getItem(DEMO_OPS_STORAGE_KEY);
    if (!raw) {
      return buildInitialState();
    }
    const parsed = JSON.parse(raw) as Partial<DemoOperationalState>;
    const initial = buildInitialState();

    // Auto-upgrade stale localStorage snapshots seeded with legacy synthetic DEMO-* fixtures
    const hasLegacyDemoEquipment =
      Array.isArray(parsed.equipment) &&
      parsed.equipment.some(
        (eq) =>
          eq.eqId.startsWith('DEMO-') ||
          eq.eqId === 'AC-OR-01' ||
          eq.eqId === 'US-80-1' ||
          eq.eqId === 'ELV-MAIN' ||
          eq.isSyntheticDemo === true,
      );
    if (hasLegacyDemoEquipment) {
      const upgraded: DemoOperationalState = {
        ...initial,
        signedInspections: Array.isArray(parsed.signedInspections)
          ? parsed.signedInspections.filter((s) => !s.eqId.startsWith('DEMO-'))
          : [],
        notificationPreferences:
          parsed.notificationPreferences && typeof parsed.notificationPreferences === 'object'
            ? {
                overdueMaintenanceAlerts:
                  typeof parsed.notificationPreferences.overdueMaintenanceAlerts === 'boolean'
                    ? parsed.notificationPreferences.overdueMaintenanceAlerts
                    : DEFAULT_NOTIFICATION_PREFS.overdueMaintenanceAlerts,
                inspectionDeficiencyAlerts:
                  typeof parsed.notificationPreferences.inspectionDeficiencyAlerts === 'boolean'
                    ? parsed.notificationPreferences.inspectionDeficiencyAlerts
                    : DEFAULT_NOTIFICATION_PREFS.inspectionDeficiencyAlerts,
                certificateExpiryAlerts:
                  typeof parsed.notificationPreferences.certificateExpiryAlerts === 'boolean'
                    ? parsed.notificationPreferences.certificateExpiryAlerts
                    : DEFAULT_NOTIFICATION_PREFS.certificateExpiryAlerts,
                returnToServiceNotifications:
                  typeof parsed.notificationPreferences.returnToServiceNotifications === 'boolean'
                    ? parsed.notificationPreferences.returnToServiceNotifications
                    : DEFAULT_NOTIFICATION_PREFS.returnToServiceNotifications,
              }
            : initial.notificationPreferences,
      };
      try {
        storage.setItem(DEMO_OPS_STORAGE_KEY, JSON.stringify(upgraded));
      } catch {
        // best effort
      }
      return upgraded;
    }

    const equipment =
      Array.isArray(parsed.equipment) && parsed.equipment.length > 0
        ? parsed.equipment
        : initial.equipment;
    return {
      equipment,
      locations:
        Array.isArray(parsed.locations) && parsed.locations.length > 0
          ? parsed.locations
          : seedLocationsFromEquipment(equipment),
      categories:
        Array.isArray(parsed.categories) && parsed.categories.length > 0
          ? parsed.categories
          : seedCategoriesFromEquipment(equipment),
      maintenanceSchedules: Array.isArray(parsed.maintenanceSchedules)
        ? parsed.maintenanceSchedules
        : initial.maintenanceSchedules,
      inspectionTemplates:
        Array.isArray(parsed.inspectionTemplates) &&
        parsed.inspectionTemplates.length > 0 &&
        !parsed.inspectionTemplates.some((tpl) => tpl.templateId.startsWith('demo-tpl-'))
          ? parsed.inspectionTemplates.map((tpl) => ({
              ...tpl,
              version: tpl.version ?? 1,
              isArchived: tpl.isArchived ?? false,
            }))
          : initial.inspectionTemplates,
      contacts:
        Array.isArray(parsed.contacts) &&
        parsed.contacts.length > 0 &&
        !parsed.contacts.some((c) => c.contactId.startsWith('CNT-DEMO-'))
          ? parsed.contacts.map((c) => ({
              ...c,
              isArchived: c.isArchived ?? false,
            }))
          : initial.contacts,
      equipmentStatusOverrides:
        parsed.equipmentStatusOverrides && typeof parsed.equipmentStatusOverrides === 'object'
          ? parsed.equipmentStatusOverrides
          : initial.equipmentStatusOverrides,
      correctiveActions: Array.isArray(parsed.correctiveActions)
        ? parsed.correctiveActions
        : initial.correctiveActions,
      returnToServiceLog: Array.isArray(parsed.returnToServiceLog)
        ? parsed.returnToServiceLog
        : initial.returnToServiceLog,
      alerts: Array.isArray(parsed.alerts) ? parsed.alerts : initial.alerts,
      knowledgeEntries: Array.isArray(parsed.knowledgeEntries)
        ? parsed.knowledgeEntries.map((k) => ({
            ...k,
            isArchived: k.isArchived ?? false,
          }))
        : initial.knowledgeEntries,
      vendorCertificates: Array.isArray(parsed.vendorCertificates)
        ? parsed.vendorCertificates.map((v) => ({
            ...v,
            isArchived: v.isArchived ?? false,
          }))
        : initial.vendorCertificates,
      certificateAlertDays:
        typeof parsed.certificateAlertDays === 'number'
          ? clampCertificateAlertDays(parsed.certificateAlertDays)
          : initial.certificateAlertDays,
      signedInspections: Array.isArray(parsed.signedInspections)
        ? parsed.signedInspections
        : initial.signedInspections,
      technicalDocuments: Array.isArray(parsed.technicalDocuments)
        ? parsed.technicalDocuments.map((doc) => ({
            ...doc,
            isArchived: doc.isArchived ?? false,
          }))
        : initial.technicalDocuments,
      notificationPreferences:
        parsed.notificationPreferences &&
        typeof parsed.notificationPreferences === 'object'
          ? {
              overdueMaintenanceAlerts:
                typeof parsed.notificationPreferences.overdueMaintenanceAlerts === 'boolean'
                  ? parsed.notificationPreferences.overdueMaintenanceAlerts
                  : DEFAULT_NOTIFICATION_PREFS.overdueMaintenanceAlerts,
              inspectionDeficiencyAlerts:
                typeof parsed.notificationPreferences.inspectionDeficiencyAlerts === 'boolean'
                  ? parsed.notificationPreferences.inspectionDeficiencyAlerts
                  : DEFAULT_NOTIFICATION_PREFS.inspectionDeficiencyAlerts,
              certificateExpiryAlerts:
                typeof parsed.notificationPreferences.certificateExpiryAlerts === 'boolean'
                  ? parsed.notificationPreferences.certificateExpiryAlerts
                  : DEFAULT_NOTIFICATION_PREFS.certificateExpiryAlerts,
              returnToServiceNotifications:
                typeof parsed.notificationPreferences.returnToServiceNotifications === 'boolean'
                  ? parsed.notificationPreferences.returnToServiceNotifications
                  : DEFAULT_NOTIFICATION_PREFS.returnToServiceNotifications,
            }
          : initial.notificationPreferences,
    };
  } catch {
    return buildInitialState();
  }
}

function writeState(next: DemoOperationalState): void {
  const storage = getStorage();
  if (!storage) {
    return;
  }
  try {
    storage.setItem(DEMO_OPS_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // Isolated demo persistence best-effort
  }
}

function writeStateStrict(next: DemoOperationalState): boolean {
  const storage = getStorage();
  if (!storage) {
    return true;
  }
  try {
    storage.setItem(DEMO_OPS_STORAGE_KEY, JSON.stringify(next));
    return true;
  } catch {
    return false;
  }
}

function nextId(prefix: string, existingCount: number): string {
  const stamp = getNow().getTime().toString(36).slice(-4).toUpperCase();
  return `${prefix}-${existingCount + 1}-${stamp}`;
}

function requireAdminBaseDataAccess(actor: DemoUser): string | null {
  if (!hasPermission(actor.role, 'manage_users_and_base_data')) {
    return 'פעולה זו מורשית למנהל מערכת (Admin) בלבד בהתאם למדיניות ההרשאות.';
  }
  return null;
}

/**
 * Reconciles each equipment item with live status overrides and active maintenance schedules.
 * Preserves Rule 6: unscheduled equipment without active schedules remains explicitly unscheduled.
 */
function hydrateEquipmentList(state: DemoOperationalState): readonly EquipmentRecord[] {
  const activeSchedulesByEq = new Map<string, MaintenanceScheduleRecord[]>();
  for (const sched of state.maintenanceSchedules) {
    if (sched.isArchived) {
      continue;
    }
    const list = activeSchedulesByEq.get(sched.eqId) ?? [];
    list.push(sched);
    activeSchedulesByEq.set(sched.eqId, list);
  }

  return state.equipment.map((item) => {
    const statusOverride = state.equipmentStatusOverrides[item.eqId];
    const effectiveStatus = statusOverride ?? item.status;
    const linked = activeSchedulesByEq.get(item.eqId) ?? [];

    if (linked.length === 0) {
      return {
        ...item,
        status: effectiveStatus,
        isUnscheduled: true,
        scheduleSummary: undefined,
      };
    }

    const matchingExisting = item.scheduleSummary
      ? linked.find(
          (s) =>
            s.frequency === item.scheduleSummary?.frequency &&
            s.policy === item.scheduleSummary?.policy &&
            s.isExternalVendor === item.scheduleSummary?.isExternalVendor &&
            s.nextDueIso === item.scheduleSummary?.nextDueIso,
        )
      : undefined;
    const sorted = [...linked].sort((a, b) => a.nextDueIso.localeCompare(b.nextDueIso));
    const primary = matchingExisting ?? sorted[0];
    return {
      ...item,
      status: effectiveStatus,
      isUnscheduled: false,
      scheduleSummary: {
        schedId: primary.schedId,
        frequency: primary.frequency,
        policy: primary.policy,
        isExternalVendor: primary.isExternalVendor,
        nextDueIso: primary.nextDueIso,
      },
    };
  });
}

function findEquipmentDuplicateError(
  existing: readonly EquipmentRecord[],
  candidate: {
    readonly eqId: string;
    readonly qrCode?: string;
    readonly serialNumber?: string;
    readonly assetNumber?: string;
  },
  excludeEqId?: string,
): string | null {
  const excluded = excludeEqId ? norm(excludeEqId) : null;
  const targetId = norm(candidate.eqId);
  const targetQr = norm(candidate.qrCode);
  const targetSerial = norm(candidate.serialNumber);
  const targetAsset = norm(candidate.assetNumber);

  for (const row of existing) {
    if (excluded && norm(row.eqId) === excluded) {
      continue;
    }
    if (norm(row.eqId) === targetId) {
      return `מזהה הציוד ״${candidate.eqId}״ כבר קיים במערכת.`;
    }
    if (targetQr && norm(row.qrCode) === targetQr) {
      return `קוד QR ״${candidate.qrCode}״ כבר משויך לציוד ${row.eqId}.`;
    }
    if (targetSerial && norm(row.serialNumber) === targetSerial) {
      return `מספר סידורי ״${candidate.serialNumber}״ כבר משויך לציוד ${row.eqId}.`;
    }
    if (targetAsset && norm(row.assetNumber) === targetAsset) {
      return `מספר נכס ״${candidate.assetNumber}״ כבר משויך לציוד ${row.eqId}.`;
    }
  }
  return null;
}

export const demoOperationalStore = {
  getState(): DemoOperationalState {
    return readState();
  },

  reset(): DemoOperationalState {
    const storage = getStorage();
    if (storage) {
      try {
        storage.removeItem(DEMO_OPS_STORAGE_KEY);
      } catch {
        // ignore
      }
    }
    return buildInitialState();
  },

  getEquipmentWithOverrides(): readonly EquipmentRecord[] {
    return hydrateEquipmentList(readState());
  },

  getManagedLocations(): readonly ManagedLocationRecord[] {
    return readState().locations;
  },

  getManagedCategories(): readonly ManagedCategoryRecord[] {
    return readState().categories;
  },

  getMaintenanceSchedules(options?: {readonly includeArchived?: boolean}): readonly MaintenanceScheduleRecord[] {
    const state = readState();
    const eqById = new Map(hydrateEquipmentList(state).map((eq) => [eq.eqId, eq]));
    const rows = state.maintenanceSchedules.map((sched) => {
      const eq = eqById.get(sched.eqId);
      if (!eq) return sched;
      return {
        ...sched,
        eqName: eq.name,
        department: eq.location.department,
        building: eq.location.building,
      };
    });
    if (options?.includeArchived) {
      return rows;
    }
    return rows.filter((s) => !s.isArchived);
  },

  /**
   * Admin-only equipment creation (no automatic scheduling; duplicate-checked).
   */
  createEquipment(
    actor: DemoUser,
    rawInput: EquipmentFormValues,
  ): DemoActionResult<EquipmentRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const parsed = equipmentFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני הציוד אינם תקינים.'};
    }
    const input = parsed.data;
    const state = readState();

    const dupError = findEquipmentDuplicateError(state.equipment, input);
    if (dupError) {
      return {ok: false, error: dupError};
    }

    const today = getTodayIso();
    const record: EquipmentRecord = {
      eqId: input.eqId,
      name: input.name,
      family: input.family,
      category: input.category,
      recordKind: input.recordKind,
      quantity: input.recordKind === 'individual' ? 1 : input.quantity,
      manufacturer: input.manufacturer,
      model: input.model,
      serialNumber: input.serialNumber,
      assetNumber: input.assetNumber,
      qrCode: input.qrCode ?? `MECH:${input.eqId}`,
      location: {
        building: input.building,
        floor: input.floor,
        department: input.department,
        room: input.room,
      },
      status: input.status,
      // New equipment never auto-creates a schedule (AGENTS.md Rule 6)
      isUnscheduled: true,
      unscheduledReason:
        input.unscheduledReason ?? 'לא הוגדר תזמון תחזוקה מונעת — ניתן להוסיף תזמון במפורש.',
      templateNote: input.templateNote,
    };

    // Ensure location and category are registered if new
    const locKey = locationTupleKey(record.location);
    const nextLocations = state.locations.some((l) => locationTupleKey(l) === locKey)
      ? state.locations
      : [
          ...state.locations,
          {
            locationId: nextId('LOC-BZ', state.locations.length),
            building: record.location.building,
            floor: record.location.floor,
            department: record.location.department,
            room: record.location.room,
            isArchived: false,
            createdAtIso: today,
            updatedAtIso: today,
          },
        ];

    const catKey = norm(record.category);
    const nextCategories = state.categories.some((c) => norm(c.name) === catKey)
      ? state.categories
      : [
          ...state.categories,
          {
            categoryId: nextId('CAT-BZ', state.categories.length),
            name: record.category,
            defaultFamily: record.family,
            isArchived: false,
            createdAtIso: today,
            updatedAtIso: today,
          },
        ];

    const nextState: DemoOperationalState = {
      ...state,
      equipment: [record, ...state.equipment],
      locations: nextLocations,
      categories: nextCategories,
    };
    writeState(nextState);
    const hydrated = hydrateEquipmentList(nextState).find((e) => e.eqId === record.eqId) ?? record;
    return {ok: true, data: hydrated};
  },

  /**
   * Admin-only equipment edit. Keeps eqId stable and updates linked schedules' display metadata.
   */
  updateEquipment(
    actor: DemoUser,
    eqId: string,
    rawInput: EquipmentFormValues,
  ): DemoActionResult<EquipmentRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const parsed = equipmentFormSchema.safeParse({...rawInput, eqId});
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני העריכה אינם תקינים.'};
    }
    const input = parsed.data;
    const state = readState();
    const existing = state.equipment.find((e) => e.eqId === eqId);
    if (!existing) {
      return {ok: false, error: 'רשומת הציוד לא נמצאה.'};
    }

    const dupError = findEquipmentDuplicateError(state.equipment, input, eqId);
    if (dupError) {
      return {ok: false, error: dupError};
    }

    const today = getTodayIso();
    const updated: EquipmentRecord = {
      ...existing,
      name: input.name,
      family: input.family,
      category: input.category,
      recordKind: input.recordKind,
      quantity: input.recordKind === 'individual' ? 1 : input.quantity,
      manufacturer: input.manufacturer,
      model: input.model,
      serialNumber: input.serialNumber,
      assetNumber: input.assetNumber,
      qrCode: input.qrCode,
      location: {
        building: input.building,
        floor: input.floor,
        department: input.department,
        room: input.room,
      },
      status: input.status,
      unscheduledReason: input.unscheduledReason,
      templateNote: input.templateNote,
      archivedAtIso: input.status === 'archived' ? (existing.archivedAtIso ?? today) : undefined,
    };

    const nextOverrides = {...state.equipmentStatusOverrides};
    delete nextOverrides[eqId];

    const nextSchedules = state.maintenanceSchedules.map((s) =>
      s.eqId === eqId
        ? {
            ...s,
            eqName: updated.name,
            department: updated.location.department,
            building: updated.location.building,
          }
        : s,
    );

    const locKey = locationTupleKey(updated.location);
    const nextLocations = state.locations.some((l) => locationTupleKey(l) === locKey)
      ? state.locations
      : [
          ...state.locations,
          {
            locationId: nextId('LOC-BZ', state.locations.length),
            building: updated.location.building,
            floor: updated.location.floor,
            department: updated.location.department,
            room: updated.location.room,
            isArchived: false,
            createdAtIso: today,
            updatedAtIso: today,
          },
        ];

    const catKey = norm(updated.category);
    const nextCategories = state.categories.some((c) => norm(c.name) === catKey)
      ? state.categories
      : [
          ...state.categories,
          {
            categoryId: nextId('CAT-BZ', state.categories.length),
            name: updated.category,
            defaultFamily: updated.family,
            isArchived: false,
            createdAtIso: today,
            updatedAtIso: today,
          },
        ];

    const nextState: DemoOperationalState = {
      ...state,
      equipment: state.equipment.map((e) => (e.eqId === eqId ? updated : e)),
      equipmentStatusOverrides: nextOverrides,
      maintenanceSchedules: nextSchedules,
      locations: nextLocations,
      categories: nextCategories,
    };
    writeState(nextState);
    const hydrated = hydrateEquipmentList(nextState).find((e) => e.eqId === eqId) ?? updated;
    return {ok: true, data: hydrated};
  },

  /**
   * Admin-only soft archive (never permanent deletion).
   */
  archiveEquipment(actor: DemoUser, eqId: string): DemoActionResult<EquipmentRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const state = readState();
    const hydrated = hydrateEquipmentList(state).find((e) => e.eqId === eqId);
    const raw = state.equipment.find((e) => e.eqId === eqId);
    if (!hydrated || !raw) {
      return {ok: false, error: 'רשומת הציוד לא נמצאה.'};
    }
    if (hydrated.status === 'archived') {
      return {ok: false, error: 'הציוד כבר נמצא בארכיון.'};
    }

    const prevStatus = hydrated.status;
    const updated: EquipmentRecord = {
      ...raw,
      status: 'archived',
      previousStatusBeforeArchive: prevStatus,
      archivedAtIso: getTodayIso(),
    };

    const nextOverrides = {...state.equipmentStatusOverrides};
    delete nextOverrides[eqId];

    const nextState: DemoOperationalState = {
      ...state,
      equipment: state.equipment.map((e) => (e.eqId === eqId ? updated : e)),
      equipmentStatusOverrides: nextOverrides,
    };
    writeState(nextState);
    return {
      ok: true,
      data: hydrateEquipmentList(nextState).find((e) => e.eqId === eqId) ?? updated,
    };
  },

  /**
   * Admin-only restore from archive.
   */
  restoreEquipment(actor: DemoUser, eqId: string): DemoActionResult<EquipmentRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const state = readState();
    const raw = state.equipment.find((e) => e.eqId === eqId);
    const hydrated = hydrateEquipmentList(state).find((e) => e.eqId === eqId);
    if (!raw || !hydrated) {
      return {ok: false, error: 'רשומת הציוד לא נמצאה.'};
    }
    if (hydrated.status !== 'archived') {
      return {ok: false, error: 'הציוד אינו נמצא בארכיון.'};
    }

    const restoredStatus = raw.previousStatusBeforeArchive ?? 'active';
    const updated: EquipmentRecord = {
      ...raw,
      status: restoredStatus,
      previousStatusBeforeArchive: undefined,
      archivedAtIso: undefined,
    };

    const nextOverrides = {...state.equipmentStatusOverrides};
    delete nextOverrides[eqId];

    const nextState: DemoOperationalState = {
      ...state,
      equipment: state.equipment.map((e) => (e.eqId === eqId ? updated : e)),
      equipmentStatusOverrides: nextOverrides,
    };
    writeState(nextState);
    return {
      ok: true,
      data: hydrateEquipmentList(nextState).find((e) => e.eqId === eqId) ?? updated,
    };
  },

  /**
   * Admin-only managed location CRUD (archive/restore only).
   */
  createLocation(
    actor: DemoUser,
    rawInput: ManagedLocationFormValues,
  ): DemoActionResult<ManagedLocationRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const parsed = managedLocationFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני המיקום אינם תקינים.'};
    }
    const state = readState();
    const key = locationTupleKey(parsed.data);
    if (state.locations.some((loc) => locationTupleKey(loc) === key)) {
      return {ok: false, error: 'מיקום זה (מבנה, מחלקה, קומה וחדר) כבר קיים במערכת.'};
    }

    const today = getTodayIso();
    const record: ManagedLocationRecord = {
      locationId: nextId('LOC-BZ', state.locations.length),
      building: parsed.data.building,
      department: parsed.data.department,
      floor: parsed.data.floor,
      room: parsed.data.room,
      isArchived: false,
      createdAtIso: today,
      updatedAtIso: today,
    };

    writeState({...state, locations: [record, ...state.locations]});
    return {ok: true, data: record};
  },

  updateLocation(
    actor: DemoUser,
    locationId: string,
    rawInput: ManagedLocationFormValues,
  ): DemoActionResult<ManagedLocationRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const parsed = managedLocationFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני המיקום אינם תקינים.'};
    }
    const state = readState();
    const existing = state.locations.find((loc) => loc.locationId === locationId);
    if (!existing) {
      return {ok: false, error: 'המיקום המבוקש לא נמצא.'};
    }
    const nextKey = locationTupleKey(parsed.data);
    if (state.locations.some((loc) => loc.locationId !== locationId && locationTupleKey(loc) === nextKey)) {
      return {ok: false, error: 'מיקום זהה כבר קיים במערכת.'};
    }

    const prevKey = locationTupleKey(existing);
    const updated: ManagedLocationRecord = {
      ...existing,
      building: parsed.data.building,
      department: parsed.data.department,
      floor: parsed.data.floor,
      room: parsed.data.room,
      updatedAtIso: getTodayIso(),
    };

    const nextEquipment = state.equipment.map((eq) =>
      locationTupleKey(eq.location) === prevKey
        ? {
            ...eq,
            location: {
              building: updated.building,
              department: updated.department,
              floor: updated.floor,
              room: updated.room,
            },
          }
        : eq,
    );

    const eqIdsUpdated = new Set(
      state.equipment.filter((eq) => locationTupleKey(eq.location) === prevKey).map((eq) => eq.eqId),
    );
    const nextSchedules = state.maintenanceSchedules.map((sched) =>
      eqIdsUpdated.has(sched.eqId)
        ? {
            ...sched,
            building: updated.building,
            department: updated.department,
          }
        : sched,
    );

    writeState({
      ...state,
      locations: state.locations.map((loc) => (loc.locationId === locationId ? updated : loc)),
      equipment: nextEquipment,
      maintenanceSchedules: nextSchedules,
    });
    return {ok: true, data: updated};
  },

  setLocationArchived(
    actor: DemoUser,
    locationId: string,
    isArchived: boolean,
  ): DemoActionResult<ManagedLocationRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const state = readState();
    const existing = state.locations.find((loc) => loc.locationId === locationId);
    if (!existing) {
      return {ok: false, error: 'המיקום המבוקש לא נמצא.'};
    }
    const updated: ManagedLocationRecord = {
      ...existing,
      isArchived,
      updatedAtIso: getTodayIso(),
    };
    writeState({
      ...state,
      locations: state.locations.map((loc) => (loc.locationId === locationId ? updated : loc)),
    });
    return {ok: true, data: updated};
  },

  /**
   * Admin-only managed category CRUD (archive/restore only).
   */
  createCategory(
    actor: DemoUser,
    rawInput: ManagedCategoryFormValues,
  ): DemoActionResult<ManagedCategoryRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const parsed = managedCategoryFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני הקטגוריה אינם תקינים.'};
    }
    const state = readState();
    if (state.categories.some((c) => norm(c.name) === norm(parsed.data.name))) {
      return {ok: false, error: `הקטגוריה ״${parsed.data.name}״ כבר קיימת במערכת.`};
    }

    const today = getTodayIso();
    const record: ManagedCategoryRecord = {
      categoryId: nextId('CAT-BZ', state.categories.length),
      name: parsed.data.name,
      defaultFamily: parsed.data.defaultFamily,
      isArchived: false,
      createdAtIso: today,
      updatedAtIso: today,
    };

    writeState({...state, categories: [record, ...state.categories]});
    return {ok: true, data: record};
  },

  updateCategory(
    actor: DemoUser,
    categoryId: string,
    rawInput: ManagedCategoryFormValues,
  ): DemoActionResult<ManagedCategoryRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const parsed = managedCategoryFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני הקטגוריה אינם תקינים.'};
    }
    const state = readState();
    const existing = state.categories.find((c) => c.categoryId === categoryId);
    if (!existing) {
      return {ok: false, error: 'הקטגוריה לא נמצאה.'};
    }
    if (
      state.categories.some(
        (c) => c.categoryId !== categoryId && norm(c.name) === norm(parsed.data.name),
      )
    ) {
      return {ok: false, error: `הקטגוריה ״${parsed.data.name}״ כבר קיימת במערכת.`};
    }

    const prevNameNorm = norm(existing.name);
    const updated: ManagedCategoryRecord = {
      ...existing,
      name: parsed.data.name,
      defaultFamily: parsed.data.defaultFamily,
      updatedAtIso: getTodayIso(),
    };

    const nextEquipment = state.equipment.map((eq) =>
      norm(eq.category) === prevNameNorm ? {...eq, category: updated.name} : eq,
    );

    writeState({
      ...state,
      categories: state.categories.map((c) => (c.categoryId === categoryId ? updated : c)),
      equipment: nextEquipment,
    });
    return {ok: true, data: updated};
  },

  setCategoryArchived(
    actor: DemoUser,
    categoryId: string,
    isArchived: boolean,
  ): DemoActionResult<ManagedCategoryRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const state = readState();
    const existing = state.categories.find((c) => c.categoryId === categoryId);
    if (!existing) {
      return {ok: false, error: 'הקטגוריה לא נמצאה.'};
    }
    const updated: ManagedCategoryRecord = {
      ...existing,
      isArchived,
      updatedAtIso: getTodayIso(),
    };
    writeState({
      ...state,
      categories: state.categories.map((c) => (c.categoryId === categoryId ? updated : c)),
    });
    return {ok: true, data: updated};
  },

  /**
   * Admin-only Maintenance Schedule CRUD. Supports multiple schedules per equipment record.
   * Strictly separated from inspection execution and operational status.
   */
  createMaintenanceSchedule(
    actor: DemoUser,
    rawInput: MaintenanceScheduleFormValues,
  ): DemoActionResult<MaintenanceScheduleRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const parsed = maintenanceScheduleFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני התזמון אינם תקינים.'};
    }
    const input = parsed.data;
    const state = readState();
    const eq = hydrateEquipmentList(state).find((e) => e.eqId === input.eqId);
    if (!eq) {
      return {ok: false, error: 'הציוד שנבחר לא נמצא בקטלוג.'};
    }
    if (eq.status === 'archived') {
      return {ok: false, error: 'לא ניתן להוסיף תזמון פעיל לציוד הנמצא בארכיון.'};
    }

    const duplicate = state.maintenanceSchedules.some(
      (s) =>
        !s.isArchived &&
        s.eqId === eq.eqId &&
        norm(s.title) === norm(input.title) &&
        s.frequency === input.frequency,
    );
    if (duplicate) {
      return {ok: false, error: 'תזמון פעיל זהה כבר קיים עבור ציוד זה.'};
    }

    const record: MaintenanceScheduleRecord = {
      schedId: nextId('SCH-DEMO', state.maintenanceSchedules.length),
      eqId: eq.eqId,
      eqName: eq.name,
      department: eq.location.department,
      building: eq.location.building,
      title: input.title,
      frequency: input.frequency,
      policy: input.policy,
      isExternalVendor: input.isExternalVendor,
      anchorIso: input.anchorIso,
      nextDueIso: input.nextDueIso,
      templateNote: input.templateNote,
      isArchived: false,
    };

    writeState({
      ...state,
      maintenanceSchedules: [record, ...state.maintenanceSchedules],
    });
    return {ok: true, data: record};
  },

  updateMaintenanceSchedule(
    actor: DemoUser,
    schedId: string,
    rawInput: MaintenanceScheduleFormValues,
  ): DemoActionResult<MaintenanceScheduleRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const parsed = maintenanceScheduleFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני התזמון אינם תקינים.'};
    }
    const input = parsed.data;
    const state = readState();
    const existing = state.maintenanceSchedules.find((s) => s.schedId === schedId);
    if (!existing) {
      return {ok: false, error: 'התזמון המבוקש לא נמצא.'};
    }
    const eq = hydrateEquipmentList(state).find((e) => e.eqId === input.eqId);
    if (!eq) {
      return {ok: false, error: 'הציוד שנבחר לא נמצא בקטלוג.'};
    }

    const duplicate = state.maintenanceSchedules.some(
      (s) =>
        s.schedId !== schedId &&
        !s.isArchived &&
        s.eqId === eq.eqId &&
        norm(s.title) === norm(input.title) &&
        s.frequency === input.frequency,
    );
    if (duplicate) {
      return {ok: false, error: 'תזמון פעיל זהה כבר קיים עבור ציוד זה.'};
    }

    const updated: MaintenanceScheduleRecord = {
      ...existing,
      eqId: eq.eqId,
      eqName: eq.name,
      department: eq.location.department,
      building: eq.location.building,
      title: input.title,
      frequency: input.frequency,
      policy: input.policy,
      isExternalVendor: input.isExternalVendor,
      anchorIso: input.anchorIso,
      nextDueIso: input.nextDueIso,
      templateNote: input.templateNote,
    };

    writeState({
      ...state,
      maintenanceSchedules: state.maintenanceSchedules.map((s) =>
        s.schedId === schedId ? updated : s,
      ),
    });
    return {ok: true, data: updated};
  },

  setMaintenanceScheduleArchived(
    actor: DemoUser,
    schedId: string,
    isArchived: boolean,
  ): DemoActionResult<MaintenanceScheduleRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const state = readState();
    const existing = state.maintenanceSchedules.find((s) => s.schedId === schedId);
    if (!existing) {
      return {ok: false, error: 'התזמון המבוקש לא נמצא.'};
    }

    const updated: MaintenanceScheduleRecord = {
      ...existing,
      isArchived,
      archivedAtIso: isArchived ? getTodayIso() : undefined,
    };

    writeState({
      ...state,
      maintenanceSchedules: state.maintenanceSchedules.map((s) =>
        s.schedId === schedId ? updated : s,
      ),
    });
    return {ok: true, data: updated};
  },

  /* ------------------------------------------------------------------------
   * INSPECTION TEMPLATES CRUD & VERSIONING (Admin only)
   * ----------------------------------------------------------------------*/

  getInspectionTemplates(options?: {
    readonly includeArchived?: boolean;
  }): readonly InspectionTemplate[] {
    const list = readState().inspectionTemplates;
    return options?.includeArchived ? list : list.filter((t) => !t.isArchived);
  },

  createInspectionTemplate(
    actor: DemoUser,
    rawInput: InspectionTemplateFormValues,
  ): DemoActionResult<InspectionTemplate> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const parsed = inspectionTemplateFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני התבנית אינם תקינים.'};
    }

    const input = parsed.data;
    const state = readState();
    const duplicateTitle = state.inspectionTemplates.some(
      (t) => !t.isArchived && norm(t.title) === norm(input.title),
    );
    if (duplicateTitle) {
      return {ok: false, error: `תבנית ביקורת פעילה בשם ״${input.title}״ כבר קיימת במערכת.`};
    }

    const normalizedItems = input.items.map((item, idx) => ({
      index: idx,
      section: item.section?.trim() || undefined,
      label: item.label.trim(),
      isMandatory: item.isMandatory,
      isCritical: item.isCritical,
    }));

    const template: InspectionTemplate = {
      templateId: nextId('TPL-BZ', state.inspectionTemplates.length),
      title: input.title,
      model: input.model,
      equipmentFamily: input.equipmentFamily?.trim() || undefined,
      version: 1,
      requireNaJustification: input.requireNaJustification,
      mandatoryItemIndices: normalizedItems.filter((i) => i.isMandatory).map((i) => i.index),
      criticalItemIndices: normalizedItems.filter((i) => i.isCritical).map((i) => i.index),
      items: normalizedItems,
      isDemoTemplate: false,
      isArchived: false,
      updatedAtIso: getTodayIso(),
    };

    writeState({
      ...state,
      inspectionTemplates: [...state.inspectionTemplates, template],
    });
    return {ok: true, data: template};
  },

  /**
   * Updates an inspection template and increments its version.
   * NEVER modifies existing historical SignedInspectionLogEntry snapshots.
   */
  updateInspectionTemplate(
    actor: DemoUser,
    templateId: string,
    rawInput: InspectionTemplateFormValues,
  ): DemoActionResult<InspectionTemplate> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const parsed = inspectionTemplateFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני התבנית אינם תקינים.'};
    }

    const input = parsed.data;
    const state = readState();
    const existing = state.inspectionTemplates.find((t) => t.templateId === templateId);
    if (!existing) {
      return {ok: false, error: 'תבנית הביקורת המבוקשת לא נמצאה.'};
    }

    const duplicateTitle = state.inspectionTemplates.some(
      (t) => t.templateId !== templateId && !t.isArchived && norm(t.title) === norm(input.title),
    );
    if (duplicateTitle) {
      return {ok: false, error: `תבנית ביקורת פעילה בשם ״${input.title}״ כבר קיימת במערכת.`};
    }

    const normalizedItems = input.items.map((item, idx) => ({
      index: idx,
      section: item.section?.trim() || undefined,
      label: item.label.trim(),
      isMandatory: item.isMandatory,
      isCritical: item.isCritical,
    }));

    const updated: InspectionTemplate = {
      ...existing,
      title: input.title,
      model: input.model,
      equipmentFamily: input.equipmentFamily?.trim() || undefined,
      version: (existing.version ?? 1) + 1,
      requireNaJustification: input.requireNaJustification,
      mandatoryItemIndices: normalizedItems.filter((i) => i.isMandatory).map((i) => i.index),
      criticalItemIndices: normalizedItems.filter((i) => i.isCritical).map((i) => i.index),
      items: normalizedItems,
      updatedAtIso: getTodayIso(),
    };

    writeState({
      ...state,
      inspectionTemplates: state.inspectionTemplates.map((t) =>
        t.templateId === templateId ? updated : t,
      ),
    });
    return {ok: true, data: updated};
  },

  setInspectionTemplateArchived(
    actor: DemoUser,
    templateId: string,
    isArchived: boolean,
  ): DemoActionResult<InspectionTemplate> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const state = readState();
    const existing = state.inspectionTemplates.find((t) => t.templateId === templateId);
    if (!existing) {
      return {ok: false, error: 'תבנית הביקורת המבוקשת לא נמצאה.'};
    }

    if (isArchived) {
      const activeRemaining = state.inspectionTemplates.filter(
        (t) => !t.isArchived && t.templateId !== templateId,
      );
      if (activeRemaining.length === 0) {
        return {ok: false, error: 'חייבת להישאר לפחות תבנית ביקורת פעילה אחת במערכת.'};
      }
    }

    const updated: InspectionTemplate = {
      ...existing,
      isArchived,
      archivedAtIso: isArchived ? getTodayIso() : undefined,
      updatedAtIso: getTodayIso(),
    };

    writeState({
      ...state,
      inspectionTemplates: state.inspectionTemplates.map((t) =>
        t.templateId === templateId ? updated : t,
      ),
    });
    return {ok: true, data: updated};
  },

  /**
   * Reading an alert only marks it read — NEVER closes the underlying defect or corrective action (AGENTS.md Rule 2).
   */
  markAlertRead(alertId: string): readonly OperationalAlert[] {
    const state = readState();
    const alerts = state.alerts.map((a) => (a.alertId === alertId ? {...a, unread: false} : a));
    writeState({...state, alerts});
    return alerts;
  },

  /**
   * Atomically validates equipment, template, and optional schedule linkage BEFORE saving a signed inspection.
   * Rejects invalid associations with zero partial state updates.
   * NEVER changes equipment operational status automatically (AGENTS.md Rule 3).
   * If result === 'passed_with_issues', opens a separate Corrective Action and active operational alert (AGENTS.md Rule 2).
   */
  submitSignedInspection(input: {
    readonly eqId: string;
    readonly eqName: string;
    readonly locationLabel: string;
    readonly templateId: string;
    readonly schedId?: string;
    readonly inspectionDate: string;
    readonly technicianName: string;
    readonly signatureName: string;
    readonly result: 'passed' | 'passed_with_issues';
    readonly failedItemsCount: number;
    readonly failedSummary?: string;
    readonly generalNotes?: string;
    readonly itemsSnapshot?: readonly InspectionResponseSnapshot[];
  }): DemoActionResult<SignedInspectionLogEntry> {
    const state = readState();
    const equipmentList = hydrateEquipmentList(state);

    const eq = equipmentList.find((e) => e.eqId === input.eqId);
    if (!eq) {
      return {ok: false, error: `הציוד ${input.eqId} לא נמצא בקטלוג. השמירה בוטלה.`};
    }
    if (eq.status === 'archived') {
      return {ok: false, error: 'לא ניתן לחתום על ביקורת עבור ציוד הנמצא בארכיון.'};
    }

    const template = state.inspectionTemplates.find((t) => t.templateId === input.templateId);
    if (!template) {
      return {ok: false, error: `תבנית הביקורת ${input.templateId} אינה קיימת במערכת.`};
    }

    if (!input.signatureName.trim()) {
      return {ok: false, error: 'נדרשת חתימה מפורשת לפני שמירת הביקורת.'};
    }

    const cleanSchedId = input.schedId?.trim() || undefined;
    if (cleanSchedId) {
      const matchedSchedule = state.maintenanceSchedules.find((s) => s.schedId === cleanSchedId);
      if (!matchedSchedule) {
        return {
          ok: false,
          error: `התזמון המשויך (${cleanSchedId}) אינו קיים במערכת. הביקורת לא נשמרה.`,
        };
      }
      if (matchedSchedule.isArchived) {
        return {
          ok: false,
          error: `התזמון המשויך (${cleanSchedId}) נמצא בארכיון ואינו פעיל. הביקורת לא נשמרה.`,
        };
      }
      if (matchedSchedule.eqId !== eq.eqId) {
        return {
          ok: false,
          error: `התזמון ${cleanSchedId} אינו משויך לציוד ${eq.eqId}. הביקורת לא נשמרה.`,
        };
      }
    }

    const today = getTodayIso();
    const inspectionId = nextId('INSP-DEMO', state.signedInspections.length);

    let correctiveActionId: string | undefined;
    let nextActions = state.correctiveActions;
    let nextAlerts = state.alerts;

    if (input.result === 'passed_with_issues') {
      const actionId = nextId('CA-BZ', state.correctiveActions.length);
      const alertId = nextId('ALRT-BZ', state.alerts.length);
      correctiveActionId = actionId;

      const summaryDescription =
        input.failedSummary?.trim() ||
        `נמצאו ${input.failedItemsCount} סעיפי ליקוי בביקורת מיום ${input.inspectionDate}. נדרש טיפול ואישור סגירה מורשה.`;

      const newAction: CorrectiveActionRecord = {
        actionId,
        sourceInspectionId: inspectionId,
        eqId: eq.eqId,
        eqName: eq.name,
        locationLabel: input.locationLabel,
        title: `טיפול מתקן בעקבות ביקורת עם ליקויים — ${eq.name}`,
        description: summaryDescription,
        severity: input.failedItemsCount >= 2 ? 'high' : 'medium',
        status: 'open',
        createdIso: today,
        dueIso: addCalendarDaysIso(today, 3),
        reportedBy: input.technicianName,
        assigneeName: input.technicianName,
        linkedAlertId: alertId,
        history: [
          {
            timestampIso: today,
            actorName: input.technicianName,
            actorRole: 'technician',
            action: 'פתיחה אוטומטית מביקורת עם ליקויים',
            note: `מקור ביקורת: ${inspectionId}`,
          },
        ],
      };

      const newAlert: OperationalAlert = {
        alertId,
        severity: 'warning',
        title: `ליקוי פתוח מביקורת (${eq.eqId})`,
        detail: `נפתחה פעולה מתקנת ${actionId} בעקבות ביקורת עם ליקויים. התראה זו נשארת פעילה עד לאישור סגירה מורשה.`,
        targetRoute: '/tasks',
        eqId: eq.eqId,
        createdIso: today,
        unread: true,
      };

      nextActions = [newAction, ...state.correctiveActions];
      nextAlerts = [newAlert, ...state.alerts];
    }

    const frozenItemsSnapshot = input.itemsSnapshot
      ? input.itemsSnapshot.map((item) => ({
          index: item.index,
          section: item.section,
          label: item.label,
          isMandatory: item.isMandatory,
          isCritical: item.isCritical,
          value: item.value,
          note: item.note?.trim() || undefined,
        }))
      : undefined;

    const logEntry: SignedInspectionLogEntry = {
      inspectionId,
      eqId: eq.eqId,
      eqName: eq.name,
      locationLabel: input.locationLabel,
      templateId: template.templateId,
      templateTitle: template.title,
      templateVersion: template.version ?? 1,
      schedId: cleanSchedId,
      inspectionDate: input.inspectionDate,
      technicianName: input.technicianName,
      signatureName: input.signatureName.trim(),
      result: input.result,
      signatureStatus: 'signed_and_filed',
      failedItemsCount: input.failedItemsCount,
      generalNotes: input.generalNotes?.trim() || undefined,
      itemsSnapshot: frozenItemsSnapshot,
      correctiveActionId,
      signedAtIso: getNow().toISOString(),
    };

    const nextSchedules = cleanSchedId
      ? state.maintenanceSchedules.map((s) =>
          s.schedId === cleanSchedId ? {...s, lastCompletedIso: input.inspectionDate} : s,
        )
      : state.maintenanceSchedules;

    writeState({
      ...state,
      maintenanceSchedules: nextSchedules,
      correctiveActions: nextActions,
      alerts: nextAlerts,
      signedInspections: [logEntry, ...state.signedInspections],
    });

    return {ok: true, data: logEntry};
  },

  /**
   * Backward-compatible wrapper around submitSignedInspection.
   * Rejects invalid equipment/template/schedule associations by throwing before any state mutation.
   */
  recordSignedInspection(input: {
    readonly eqId: string;
    readonly eqName: string;
    readonly locationLabel: string;
    readonly templateId: string;
    readonly schedId?: string;
    readonly inspectionDate: string;
    readonly technicianName: string;
    readonly signatureName: string;
    readonly result: 'passed' | 'passed_with_issues';
    readonly failedItemsCount: number;
    readonly failedSummary?: string;
    readonly generalNotes?: string;
    readonly itemsSnapshot?: readonly InspectionResponseSnapshot[];
  }): SignedInspectionLogEntry {
    const result = this.submitSignedInspection(input);
    if (!result.ok) {
      throw new Error(result.error);
    }
    return result.data;
  },

  createCorrectiveAction(
    actor: DemoUser,
    input: {
      readonly eqId: string;
      readonly title: string;
      readonly description: string;
      readonly severity: 'high' | 'medium' | 'low';
      readonly dueIso: string;
      readonly assigneeName?: string;
      readonly setEquipmentStatus?: 'unchanged' | 'maintenance' | 'down';
    },
  ): DemoActionResult<CorrectiveActionRecord> {
    if (!hasPermission(actor.role, 'report_corrective_action')) {
      return {ok: false, error: 'לתפקיד הפעיל אין הרשאה לפתיחת פעולה מתקנת.'};
    }

    const equipment = this.getEquipmentWithOverrides().find((e) => e.eqId === input.eqId);
    if (!equipment) {
      return {ok: false, error: 'הציוד שנבחר לא נמצא בקטלוג.'};
    }
    if (equipment.status === 'archived') {
      return {ok: false, error: 'לא ניתן לפתוח פעולה מתקנת עבור ציוד בארכיון.'};
    }

    const title = input.title.trim();
    const description = input.description.trim();
    if (title.length < 3) {
      return {ok: false, error: 'יש להזין כותרת תיאורית לפעולה המתקנת (לפחות 3 תווים).'};
    }

    const state = readState();
    const today = getTodayIso();
    const actionId = nextId('CA-BZ', state.correctiveActions.length);
    const alertId = nextId('ALRT-BZ', state.alerts.length);

    const locationLabel = [equipment.location.building, equipment.location.department]
      .filter(Boolean)
      .join(' · ');

    const assignee = input.assigneeName?.trim() || actor.fullName;

    const record: CorrectiveActionRecord = {
      actionId,
      eqId: equipment.eqId,
      eqName: equipment.name,
      locationLabel,
      title,
      description: description || title,
      severity: input.severity,
      status: 'open',
      createdIso: today,
      dueIso: input.dueIso || addCalendarDaysIso(today, 3),
      reportedBy: actor.fullName,
      assigneeName: assignee,
      linkedAlertId: alertId,
      history: [
        {
          timestampIso: today,
          actorName: actor.fullName,
          actorRole: actor.role,
          action: 'פתיחת פעולה מתקנת',
          note:
            input.setEquipmentStatus === 'down'
              ? 'הציוד סומן כמושבת (down).'
              : input.setEquipmentStatus === 'maintenance'
                ? 'הציוד הועבר למצב בתחזוקה (maintenance).'
                : undefined,
        },
      ],
    };

    const nextOverrides = {...state.equipmentStatusOverrides};
    if (input.setEquipmentStatus === 'maintenance' || input.setEquipmentStatus === 'down') {
      nextOverrides[equipment.eqId] = input.setEquipmentStatus;
    }

    const newAlert: OperationalAlert = {
      alertId,
      severity: input.severity === 'high' || input.setEquipmentStatus === 'down' ? 'error' : 'warning',
      title: `פעולה מתקנת פתוחה (${equipment.eqId})`,
      detail: `${title} — התראת ליקוי פעילה עד לאישור סגירה מורשה.`,
      targetRoute: '/tasks',
      eqId: equipment.eqId,
      createdIso: today,
      unread: true,
    };

    writeState({
      ...state,
      equipmentStatusOverrides: nextOverrides,
      correctiveActions: [record, ...state.correctiveActions],
      alerts: [newAlert, ...state.alerts],
    });

    return {ok: true, data: record};
  },

  updateCorrectiveAction(
    actor: DemoUser,
    actionId: string,
    rawInput: CorrectiveActionUpdateValues,
  ): DemoActionResult<CorrectiveActionRecord> {
    if (!hasPermission(actor.role, 'report_corrective_action')) {
      return {ok: false, error: 'לתפקיד הפעיל אין הרשאה לעריכת פרטי פעולה מתקנת.'};
    }

    const parsed = correctiveActionUpdateSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני הפעולה המתקנת אינם תקינים.'};
    }

    const state = readState();
    const existing = state.correctiveActions.find((a) => a.actionId === actionId);
    if (!existing) {
      return {ok: false, error: 'הפעולה המתקנת לא נמצאה.'};
    }
    if (existing.status === 'closed') {
      return {ok: false, error: 'לא ניתן לערוך פעולה מתקנת שכבר נסגרה באישור.'};
    }

    const input = parsed.data;
    const historyEntry: CorrectiveActionHistoryEntry = {
      timestampIso: getTodayIso(),
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'עדכון פרטי משימה והערות טיפול',
      note: input.resolutionNotes?.trim() || undefined,
    };

    const updated: CorrectiveActionRecord = {
      ...existing,
      title: input.title,
      description: input.description,
      severity: input.severity,
      assigneeName: input.assigneeName,
      dueIso: input.dueIso,
      resolutionNotes: input.resolutionNotes?.trim() || undefined,
      history: [...(existing.history ?? []), historyEntry],
    };

    writeState({
      ...state,
      correctiveActions: state.correctiveActions.map((a) => (a.actionId === actionId ? updated : a)),
    });
    return {ok: true, data: updated};
  },

  advanceCorrectiveActionStatus(
    actor: DemoUser,
    actionId: string,
    nextStatus: Exclude<CorrectiveActionStatus, 'closed'>,
    note?: string,
  ): DemoActionResult<CorrectiveActionRecord> {
    if (!hasPermission(actor.role, 'report_corrective_action')) {
      return {ok: false, error: 'לתפקיד הפעיל אין הרשאה לעדכון סטטוס פעולה מתקנת.'};
    }

    const state = readState();
    const existing = state.correctiveActions.find((a) => a.actionId === actionId);
    if (!existing) {
      return {ok: false, error: 'הפעולה המתקנת לא נמצאה.'};
    }
    if (existing.status === 'closed') {
      return {ok: false, error: 'לא ניתן לעדכן פעולה מתקנת שכבר נסגרה באישור.'};
    }

    const statusActionLabel =
      nextStatus === 'in_progress'
        ? 'העברה לטיפול שוטף'
        : nextStatus === 'pending_approval'
          ? 'שליחה לאישור סגירה'
          : 'החזרה לסטטוס פתוח';

    const trimmedNote = note?.trim() || undefined;
    const historyEntry: CorrectiveActionHistoryEntry = {
      timestampIso: getTodayIso(),
      actorName: actor.fullName,
      actorRole: actor.role,
      action: statusActionLabel,
      note: trimmedNote,
    };

    const updated: CorrectiveActionRecord = {
      ...existing,
      status: nextStatus,
      resolutionNotes: trimmedNote ?? existing.resolutionNotes,
      history: [...(existing.history ?? []), historyEntry],
    };
    writeState({
      ...state,
      correctiveActions: state.correctiveActions.map((a) => (a.actionId === actionId ? updated : a)),
    });
    return {ok: true, data: updated};
  },

  /**
   * Authorized closure approval of a Corrective Action (AGENTS.md Rule 2 & Rule 7).
   * Strictly gated by 'approve_corrective_closure' (manager / admin only).
   * Resolves any linked defect alert upon approved closure, but NEVER auto-returns equipment to 'active'.
   */
  approveCorrectiveActionClosure(
    actor: DemoUser,
    actionId: string,
    closureNote: string,
  ): DemoActionResult<CorrectiveActionRecord> {
    if (!hasPermission(actor.role, 'approve_corrective_closure')) {
      return {
        ok: false,
        error: 'אישור סגירת פעולה מתקנת מורשה אך ורק למנהל תחום או מנהל מערכת.',
      };
    }

    const note = closureNote.trim();
    if (note.length < 3) {
      return {ok: false, error: 'נדרש תיעוד נימוק/סיכום סגירה לפני אישור הסגירה.'};
    }

    const state = readState();
    const existing = state.correctiveActions.find((a) => a.actionId === actionId);
    if (!existing) {
      return {ok: false, error: 'הפעולה המתקנת לא נמצאה.'};
    }

    const today = getTodayIso();
    const historyEntry: CorrectiveActionHistoryEntry = {
      timestampIso: today,
      actorName: actor.fullName,
      actorRole: actor.role,
      action: 'אישור סגירת פעולה מתקנת',
      note,
    };

    const updated: CorrectiveActionRecord = {
      ...existing,
      status: 'closed',
      closureApprovedBy: actor.fullName,
      closureApprovedRole: actor.role,
      closureNote: note,
      closedAtIso: today,
      history: [...(existing.history ?? []), historyEntry],
    };

    const nextAlerts = existing.linkedAlertId
      ? state.alerts.filter((a) => a.alertId !== existing.linkedAlertId)
      : state.alerts;

    writeState({
      ...state,
      correctiveActions: state.correctiveActions.map((a) => (a.actionId === actionId ? updated : a)),
      alerts: nextAlerts,
    });

    return {ok: true, data: updated};
  },

  /**
   * Separate, explicit, authorized Return to Service action (AGENTS.md Rule 3).
   * - 'down' requires manager or admin + rationale.
   * - 'maintenance' requires technician, manager, or admin + rationale.
   */
  authorizeReturnToService(
    actor: DemoUser,
    eqId: string,
    rationale: string,
  ): DemoActionResult<ReturnToServiceRecord> {
    const equipment = this.getEquipmentWithOverrides().find((e) => e.eqId === eqId);
    if (!equipment) {
      return {ok: false, error: 'הציוד לא נמצא בקטלוג.'};
    }

    if (equipment.status !== 'down' && equipment.status !== 'maintenance') {
      return {ok: false, error: 'הציוד כבר פעיל או בארכיון ואינו ממתין להחזרה לשירות.'};
    }

    if (!canAuthorizeReturnToService(actor.role, equipment.status)) {
      return {
        ok: false,
        error:
          equipment.status === 'down'
            ? 'החזרה לשירות ממצב מושבת (down) מחייבת אישור מפורש של מנהל תחום או מנהל מערכת.'
            : 'לתפקיד הפעיל אין הרשאה לאשר החזרה לשירות.',
      };
    }

    const trimmedRationale = rationale.trim();
    if (trimmedRationale.length < 5) {
      return {ok: false, error: 'יש להזין נימוק מפורט להחזרה לשירות (לפחות 5 תווים).'};
    }

    const state = readState();
    const record: ReturnToServiceRecord = {
      rtsId: nextId('RTS-DEMO', state.returnToServiceLog.length),
      eqId: equipment.eqId,
      previousStatus: equipment.status,
      authorizedBy: actor.fullName,
      authorizedRole: actor.role,
      rationale: trimmedRationale,
      timestampIso: getNow().toISOString(),
    };

    const nextOverrides: Record<string, EquipmentOperationalStatus> = {
      ...state.equipmentStatusOverrides,
      [equipment.eqId]: 'active',
    };

    const nextAlerts = state.alerts.filter(
      (a) => a.eqId !== equipment.eqId,
    );

    writeState({
      ...state,
      equipmentStatusOverrides: nextOverrides,
      returnToServiceLog: [record, ...state.returnToServiceLog],
      alerts: nextAlerts,
    });

    return {ok: true, data: record};
  },

  /* ------------------------------------------------------------------------
   * KNOWLEDGE BASE CRUD (Create / Edit / Archive / Restore)
   * ----------------------------------------------------------------------*/

  getKnowledgeEntries(options?: {readonly includeArchived?: boolean}): readonly KnowledgeEntry[] {
    const list = readState().knowledgeEntries;
    return options?.includeArchived ? list : list.filter((e) => !e.isArchived);
  },

  addKnowledgeEntry(
    actor: DemoUser,
    input: KnowledgeEntryFormValues,
  ): DemoActionResult<KnowledgeEntry> {
    if (!hasPermission(actor.role, 'report_corrective_action')) {
      return {ok: false, error: 'לתפקיד הפעיל אין הרשאה להוספת רשומה למאגר הידע.'};
    }

    const parsed = knowledgeEntryFormSchema.safeParse(input);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'יש להזין כותרת ותקציר לרשומה.'};
    }

    const data = parsed.data;
    const state = readState();
    const validEqIds = new Set(state.equipment.map((e) => e.eqId));
    const linkedEquipmentIds = Array.from(
      new Set((data.linkedEquipmentIds ?? []).map((id) => id.trim()).filter(Boolean)),
    );
    const invalidEq = linkedEquipmentIds.find((id) => !validEqIds.has(id));
    if (invalidEq) {
      return {ok: false, error: `הציוד המשויך (${invalidEq}) אינו קיים בקטלוג.`};
    }

    const cleanList = (items?: readonly string[]) => {
      const filtered = (items ?? []).map((s) => s.trim()).filter(Boolean);
      return filtered.length > 0 ? filtered : undefined;
    };

    const parts = data.parts?.trim() || undefined;
    const entry: KnowledgeEntry = {
      docId: nextId('KNW-DEMO', state.knowledgeEntries.length),
      code: nextId(data.kind === 'fault' ? 'FLT-DEMO' : 'DOC-DEMO', state.knowledgeEntries.length),
      errorCode: data.errorCode?.trim() || undefined,
      kind: data.kind,
      title: data.title,
      equipmentFamily: data.equipmentFamily?.trim() || undefined,
      relatedModel: data.relatedModel?.trim() || undefined,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      summary: data.summary,
      symptoms: cleanList(data.symptoms),
      possibleCauses: cleanList(data.possibleCauses),
      diagnosticSteps: cleanList(data.diagnosticSteps),
      resolutionInstructions: cleanList(data.resolutionInstructions),
      parts,
      partsNote: parts,
      documentReferences: cleanList(data.documentReferences),
      updatedIso: getTodayIso(),
      isArchived: false,
    };

    writeState({
      ...state,
      knowledgeEntries: [entry, ...state.knowledgeEntries],
    });
    return {ok: true, data: entry};
  },

  updateKnowledgeEntry(
    actor: DemoUser,
    docId: string,
    input: KnowledgeEntryFormValues,
  ): DemoActionResult<KnowledgeEntry> {
    if (!hasPermission(actor.role, 'report_corrective_action')) {
      return {ok: false, error: 'לתפקיד הפעיל אין הרשאה לעריכת רשומה במאגר הידע.'};
    }

    const parsed = knowledgeEntryFormSchema.safeParse(input);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני הרשומה אינם תקינים.'};
    }

    const data = parsed.data;
    const state = readState();
    const existing = state.knowledgeEntries.find((k) => k.docId === docId);
    if (!existing) {
      return {ok: false, error: 'רשומת הידע המבוקשת לא נמצאה.'};
    }

    const validEqIds = new Set(state.equipment.map((e) => e.eqId));
    const linkedEquipmentIds = Array.from(
      new Set((data.linkedEquipmentIds ?? []).map((id) => id.trim()).filter(Boolean)),
    );
    const invalidEq = linkedEquipmentIds.find((id) => !validEqIds.has(id));
    if (invalidEq) {
      return {ok: false, error: `הציוד המשויך (${invalidEq}) אינו קיים בקטלוג.`};
    }

    const cleanList = (items?: readonly string[]) => {
      const filtered = (items ?? []).map((s) => s.trim()).filter(Boolean);
      return filtered.length > 0 ? filtered : undefined;
    };

    const parts = data.parts?.trim() || undefined;
    const updated: KnowledgeEntry = {
      ...existing,
      kind: data.kind,
      title: data.title,
      errorCode: data.errorCode?.trim() || undefined,
      equipmentFamily: data.equipmentFamily?.trim() || undefined,
      relatedModel: data.relatedModel?.trim() || undefined,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      summary: data.summary,
      symptoms: cleanList(data.symptoms),
      possibleCauses: cleanList(data.possibleCauses),
      diagnosticSteps: cleanList(data.diagnosticSteps),
      resolutionInstructions: cleanList(data.resolutionInstructions),
      parts,
      partsNote: parts,
      documentReferences: cleanList(data.documentReferences),
      updatedIso: getTodayIso(),
    };

    writeState({
      ...state,
      knowledgeEntries: state.knowledgeEntries.map((k) => (k.docId === docId ? updated : k)),
    });
    return {ok: true, data: updated};
  },

  setKnowledgeEntryArchived(
    actor: DemoUser,
    docId: string,
    isArchived: boolean,
  ): DemoActionResult<KnowledgeEntry> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const state = readState();
    const existing = state.knowledgeEntries.find((k) => k.docId === docId);
    if (!existing) {
      return {ok: false, error: 'רשומת הידע המבוקשת לא נמצאה.'};
    }

    const updated: KnowledgeEntry = {
      ...existing,
      isArchived,
      archivedAtIso: isArchived ? getTodayIso() : undefined,
      updatedIso: getTodayIso(),
    };

    writeState({
      ...state,
      knowledgeEntries: state.knowledgeEntries.map((k) => (k.docId === docId ? updated : k)),
    });
    return {ok: true, data: updated};
  },

  /* ------------------------------------------------------------------------
   * CONTACTS & SUPPLIERS CRUD (Admin only for create/edit/archive/restore)
   * ----------------------------------------------------------------------*/

  getContacts(options?: {readonly includeArchived?: boolean}): readonly ContactPreview[] {
    const list = readState().contacts;
    return options?.includeArchived ? list : list.filter((c) => !c.isArchived);
  },

  createContact(actor: DemoUser, rawInput: ContactFormValues): DemoActionResult<ContactPreview> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const parsed = contactFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני איש הקשר אינם תקינים.'};
    }

    const data = parsed.data;
    const state = readState();
    const duplicate = state.contacts.some(
      (c) =>
        !c.isArchived &&
        norm(c.name) === norm(data.name) &&
        norm(c.departmentOrVendor) === norm(data.departmentOrVendor),
    );
    if (duplicate) {
      return {ok: false, error: `איש קשר פעיל בשם ״${data.name}״ כבר קיים תחת ${data.departmentOrVendor}.`};
    }

    const validEqIds = new Set(state.equipment.map((e) => e.eqId));
    const linkedEquipmentIds = Array.from(
      new Set((data.linkedEquipmentIds ?? []).map((id) => id.trim()).filter(Boolean)),
    );
    const invalidEq = linkedEquipmentIds.find((id) => !validEqIds.has(id));
    if (invalidEq) {
      return {ok: false, error: `הציוד המשויך (${invalidEq}) אינו קיים בקטלוג.`};
    }

    const today = getTodayIso();
    const record: ContactPreview = {
      contactId: nextId('CNT-BZ', state.contacts.length),
      name: data.name,
      roleTitle: data.roleTitle,
      departmentOrVendor: data.departmentOrVendor,
      kind: data.kind,
      phone: data.phone,
      email: data.email?.trim() || undefined,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      serviceAgreementStartIso: data.serviceAgreementStartIso?.trim() || undefined,
      serviceAgreementEndIso: data.serviceAgreementEndIso?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      isArchived: false,
      updatedAtIso: today,
    };

    writeState({
      ...state,
      contacts: [record, ...state.contacts],
    });
    return {ok: true, data: record};
  },

  updateContact(
    actor: DemoUser,
    contactId: string,
    rawInput: ContactFormValues,
  ): DemoActionResult<ContactPreview> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const parsed = contactFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני איש הקשר אינם תקינים.'};
    }

    const data = parsed.data;
    const state = readState();
    const existing = state.contacts.find((c) => c.contactId === contactId);
    if (!existing) {
      return {ok: false, error: 'איש הקשר המבוקש לא נמצא.'};
    }

    const duplicate = state.contacts.some(
      (c) =>
        c.contactId !== contactId &&
        !c.isArchived &&
        norm(c.name) === norm(data.name) &&
        norm(c.departmentOrVendor) === norm(data.departmentOrVendor),
    );
    if (duplicate) {
      return {ok: false, error: `איש קשר פעיל בשם ״${data.name}״ כבר קיים תחת ${data.departmentOrVendor}.`};
    }

    const validEqIds = new Set(state.equipment.map((e) => e.eqId));
    const linkedEquipmentIds = Array.from(
      new Set((data.linkedEquipmentIds ?? []).map((id) => id.trim()).filter(Boolean)),
    );
    const invalidEq = linkedEquipmentIds.find((id) => !validEqIds.has(id));
    if (invalidEq) {
      return {ok: false, error: `הציוד המשויך (${invalidEq}) אינו קיים בקטלוג.`};
    }

    const updated: ContactPreview = {
      ...existing,
      name: data.name,
      roleTitle: data.roleTitle,
      departmentOrVendor: data.departmentOrVendor,
      kind: data.kind,
      phone: data.phone,
      email: data.email?.trim() || undefined,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      serviceAgreementStartIso: data.serviceAgreementStartIso?.trim() || undefined,
      serviceAgreementEndIso: data.serviceAgreementEndIso?.trim() || undefined,
      notes: data.notes?.trim() || undefined,
      updatedAtIso: getTodayIso(),
    };

    // Keep linked certificates synchronized with renamed vendor name
    const nextCerts = state.vendorCertificates.map((cert) =>
      cert.contactId === contactId ? {...cert, vendorName: updated.departmentOrVendor} : cert,
    );

    writeState({
      ...state,
      contacts: state.contacts.map((c) => (c.contactId === contactId ? updated : c)),
      vendorCertificates: nextCerts,
    });
    return {ok: true, data: updated};
  },

  setContactArchived(
    actor: DemoUser,
    contactId: string,
    isArchived: boolean,
  ): DemoActionResult<ContactPreview> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const state = readState();
    const existing = state.contacts.find((c) => c.contactId === contactId);
    if (!existing) {
      return {ok: false, error: 'איש הקשר המבוקש לא נמצא.'};
    }

    const updated: ContactPreview = {
      ...existing,
      isArchived,
      archivedAtIso: isArchived ? getTodayIso() : undefined,
      updatedAtIso: getTodayIso(),
    };

    writeState({
      ...state,
      contacts: state.contacts.map((c) => (c.contactId === contactId ? updated : c)),
    });
    return {ok: true, data: updated};
  },

  /* ------------------------------------------------------------------------
   * VENDOR CERTIFICATES (45-day default alert window, explicit verification)
   * ----------------------------------------------------------------------*/

  getVendorCertificates(options?: {readonly includeArchived?: boolean}): {
    readonly alertWindowDays: number;
    readonly items: readonly VendorCertificateRecord[];
  } {
    const state = readState();
    return {
      alertWindowDays: state.certificateAlertDays,
      items: options?.includeArchived
        ? state.vendorCertificates
        : state.vendorCertificates.filter((c) => !c.isArchived),
    };
  },

  setCertificateAlertDays(days: number): number {
    const clamped = clampCertificateAlertDays(days);
    const state = readState();
    writeState({...state, certificateAlertDays: clamped});
    return clamped;
  },

  /**
   * Adds a new vendor certificate.
   * NEVER marks a new certificate as 'verified' automatically (AGENTS.md Rule 8).
   */
  addVendorCertificate(
    actor: DemoUser,
    input: {
      readonly vendorName: string;
      readonly contactId?: string;
      readonly linkedEquipmentIds?: readonly string[];
      readonly certificateType: string;
      readonly certificateNumber: string;
      readonly issuedIso: string;
      readonly expiresIso: string;
      readonly notes?: string;
    },
  ): DemoActionResult<VendorCertificateRecord> {
    if (!hasPermission(actor.role, 'report_corrective_action')) {
      return {ok: false, error: 'לתפקיד הפעיל אין הרשאה להוספת אישור ספק.'};
    }

    if (!input.vendorName.trim() || !input.certificateType.trim() || !input.certificateNumber.trim()) {
      return {ok: false, error: 'יש למלא שם ספק, סוג אישור ומספר אישור.'};
    }

    const state = readState();
    const validEqIds = new Set(state.equipment.map((e) => e.eqId));
    const linkedEquipmentIds = Array.from(
      new Set((input.linkedEquipmentIds ?? []).map((id) => id.trim()).filter(Boolean)),
    );
    const invalidEq = linkedEquipmentIds.find((id) => !validEqIds.has(id));
    if (invalidEq) {
      return {ok: false, error: `הציוד המשויך (${invalidEq}) אינו קיים בקטלוג.`};
    }

    const cert: VendorCertificateRecord = {
      certId: nextId('CERT-DEMO', state.vendorCertificates.length),
      vendorName: input.vendorName.trim(),
      contactId: input.contactId?.trim() || undefined,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      certificateType: input.certificateType.trim(),
      certificateNumber: input.certificateNumber.trim(),
      issuedIso: input.issuedIso || getTodayIso(),
      expiresIso: input.expiresIso,
      verificationStatus: 'pending_verification',
      notes: input.notes?.trim() || undefined,
      isArchived: false,
    };

    writeState({
      ...state,
      vendorCertificates: [cert, ...state.vendorCertificates],
    });
    return {ok: true, data: cert};
  },

  updateVendorCertificate(
    actor: DemoUser,
    certId: string,
    input: {
      readonly vendorName: string;
      readonly contactId?: string;
      readonly linkedEquipmentIds?: readonly string[];
      readonly certificateType: string;
      readonly certificateNumber: string;
      readonly issuedIso: string;
      readonly expiresIso: string;
      readonly notes?: string;
    },
  ): DemoActionResult<VendorCertificateRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    if (!input.vendorName.trim() || !input.certificateType.trim() || !input.certificateNumber.trim()) {
      return {ok: false, error: 'יש למלא שם ספק, סוג אישור ומספר אישור.'};
    }

    const state = readState();
    const existing = state.vendorCertificates.find((c) => c.certId === certId);
    if (!existing) {
      return {ok: false, error: 'אישור הספק לא נמצא.'};
    }

    const validEqIds = new Set(state.equipment.map((e) => e.eqId));
    const linkedEquipmentIds = Array.from(
      new Set((input.linkedEquipmentIds ?? []).map((id) => id.trim()).filter(Boolean)),
    );
    const invalidEq = linkedEquipmentIds.find((id) => !validEqIds.has(id));
    if (invalidEq) {
      return {ok: false, error: `הציוד המשויך (${invalidEq}) אינו קיים בקטלוג.`};
    }

    const updated: VendorCertificateRecord = {
      ...existing,
      vendorName: input.vendorName.trim(),
      contactId: input.contactId?.trim() || undefined,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      certificateType: input.certificateType.trim(),
      certificateNumber: input.certificateNumber.trim(),
      issuedIso: input.issuedIso || existing.issuedIso,
      expiresIso: input.expiresIso || existing.expiresIso,
      notes: input.notes?.trim() || undefined,
    };

    writeState({
      ...state,
      vendorCertificates: state.vendorCertificates.map((c) => (c.certId === certId ? updated : c)),
    });
    return {ok: true, data: updated};
  },

  setVendorCertificateArchived(
    actor: DemoUser,
    certId: string,
    isArchived: boolean,
  ): DemoActionResult<VendorCertificateRecord> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const state = readState();
    const existing = state.vendorCertificates.find((c) => c.certId === certId);
    if (!existing) {
      return {ok: false, error: 'אישור הספק לא נמצא.'};
    }

    const updated: VendorCertificateRecord = {
      ...existing,
      isArchived,
      archivedAtIso: isArchived ? getTodayIso() : undefined,
    };

    writeState({
      ...state,
      vendorCertificates: state.vendorCertificates.map((c) => (c.certId === certId ? updated : c)),
    });
    return {ok: true, data: updated};
  },

  verifyVendorCertificate(
    actor: DemoUser,
    certId: string,
  ): DemoActionResult<VendorCertificateRecord> {
    if (!canVerifyVendorCertificate(actor.role)) {
      return {
        ok: false,
        error: 'אימות אישור ספק מורשה אך ורק למנהל תחום או מנהל מערכת.',
      };
    }

    const state = readState();
    const existing = state.vendorCertificates.find((c) => c.certId === certId);
    if (!existing) {
      return {ok: false, error: 'אישור הספק לא נמצא.'};
    }

    const updated: VendorCertificateRecord = {
      ...existing,
      verificationStatus: 'verified',
      verifiedBy: actor.fullName,
      verifiedRole: actor.role,
      verifiedAtIso: getTodayIso(),
    };

    writeState({
      ...state,
      vendorCertificates: state.vendorCertificates.map((c) => (c.certId === certId ? updated : c)),
    });
    return {ok: true, data: updated};
  },

  /* ------------------------------------------------------------------------
   * TECHNICAL DOCUMENTS (Metadata Foundation — R2-Ready, No Binary in localStorage)
   * ----------------------------------------------------------------------*/

  getTechnicalDocuments(options?: {readonly includeArchived?: boolean}): readonly TechnicalDocumentRecord[] {
    const state = readState();
    return options?.includeArchived
      ? state.technicalDocuments
      : state.technicalDocuments.filter((doc) => !doc.isArchived);
  },

  createTechnicalDocument(
    actor: DemoUser,
    rawInput: TechnicalDocumentFormValues,
  ): DemoActionResult<TechnicalDocumentRecord> {
    if (!hasPermission(actor.role, 'report_corrective_action')) {
      return {ok: false, error: 'לתפקיד הפעיל אין הרשאה ליצירת רשומת מסמך טכני.'};
    }

    const parsed = technicalDocumentFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני המסמך אינם תקינים.'};
    }
    const input = parsed.data;
    const state = readState();

    const validEqIds = new Set(state.equipment.map((e) => e.eqId));
    const linkedEquipmentIds = Array.from(new Set(input.linkedEquipmentIds));
    const missingEq = linkedEquipmentIds.find((id) => !validEqIds.has(id));
    if (missingEq) {
      return {ok: false, error: `הציוד המשויך (${missingEq}) אינו קיים בקטלוג.`};
    }

    if (input.linkedContactId && !state.contacts.some((c) => c.contactId === input.linkedContactId)) {
      return {ok: false, error: 'הספק / איש הקשר המשויך אינו קיים במאגר.'};
    }

    const linkedContact = input.linkedContactId
      ? state.contacts.find((c) => c.contactId === input.linkedContactId)
      : undefined;

    const today = getTodayIso();
    const docId = nextId('TDOC-DEMO', state.technicalDocuments.length);
    const record: TechnicalDocumentRecord = {
      docId,
      title: input.title,
      category: input.category,
      referenceCode: input.referenceCode,
      version: input.version,
      documentDateIso: input.documentDateIso,
      description: input.description,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      linkedContactId: input.linkedContactId,
      supplierName: input.supplierName ?? linkedContact?.departmentOrVendor,
      externalUrl: input.externalUrl,
      storageProvider: input.fileName ? 'r2_pending' : 'none',
      storageObjectKey: input.fileName
        ? documentStorageAdapter.buildObjectKey({
            unitId: 'demo-unit',
            docId,
            fileName: input.fileName,
          })
        : undefined,
      fileName: input.fileName,
      isArchived: false,
      createdAtIso: today,
      updatedAtIso: today,
    };

    writeState({
      ...state,
      technicalDocuments: [record, ...state.technicalDocuments],
    });
    return {ok: true, data: record};
  },

  updateTechnicalDocument(
    actor: DemoUser,
    docId: string,
    rawInput: TechnicalDocumentFormValues,
  ): DemoActionResult<TechnicalDocumentRecord> {
    if (!hasPermission(actor.role, 'report_corrective_action')) {
      return {ok: false, error: 'לתפקיד הפעיל אין הרשאה לעריכת רשומת מסמך טכני.'};
    }

    const parsed = technicalDocumentFormSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: parsed.error.issues[0]?.message ?? 'נתוני המסמך אינם תקינים.'};
    }
    const input = parsed.data;
    const state = readState();
    const existing = state.technicalDocuments.find((d) => d.docId === docId);
    if (!existing) {
      return {ok: false, error: 'המסמך הטכני המבוקש לא נמצא.'};
    }

    const validEqIds = new Set(state.equipment.map((e) => e.eqId));
    const linkedEquipmentIds = Array.from(new Set(input.linkedEquipmentIds));
    const missingEq = linkedEquipmentIds.find((id) => !validEqIds.has(id));
    if (missingEq) {
      return {ok: false, error: `הציוד המשויך (${missingEq}) אינו קיים בקטלוג.`};
    }

    if (input.linkedContactId && !state.contacts.some((c) => c.contactId === input.linkedContactId)) {
      return {ok: false, error: 'הספק / איש הקשר המשויך אינו קיים במאגר.'};
    }

    const linkedContact = input.linkedContactId
      ? state.contacts.find((c) => c.contactId === input.linkedContactId)
      : undefined;

    const updated: TechnicalDocumentRecord = {
      ...existing,
      title: input.title,
      category: input.category,
      referenceCode: input.referenceCode,
      version: input.version,
      documentDateIso: input.documentDateIso,
      description: input.description,
      linkedEquipmentIds: linkedEquipmentIds.length > 0 ? linkedEquipmentIds : undefined,
      linkedContactId: input.linkedContactId,
      supplierName: input.supplierName ?? linkedContact?.departmentOrVendor,
      externalUrl: input.externalUrl,
      storageProvider: input.fileName
        ? existing.storageProvider === 'r2'
          ? 'r2'
          : 'r2_pending'
        : 'none',
      storageObjectKey: input.fileName
        ? (existing.storageObjectKey ??
          documentStorageAdapter.buildObjectKey({
            unitId: 'demo-unit',
            docId: existing.docId,
            fileName: input.fileName,
          }))
        : undefined,
      fileName: input.fileName,
      updatedAtIso: getTodayIso(),
    };

    writeState({
      ...state,
      technicalDocuments: state.technicalDocuments.map((d) => (d.docId === docId ? updated : d)),
    });
    return {ok: true, data: updated};
  },

  setTechnicalDocumentArchived(
    actor: DemoUser,
    docId: string,
    isArchived: boolean,
  ): DemoActionResult<TechnicalDocumentRecord> {
    if (!hasPermission(actor.role, 'approve_corrective_closure')) {
      return {ok: false, error: 'ארכוב או שחזור מסמכים מורשה למנהל תחום או מנהל מערכת בלבד.'};
    }

    const state = readState();
    const existing = state.technicalDocuments.find((d) => d.docId === docId);
    if (!existing) {
      return {ok: false, error: 'המסמך הטכני המבוקש לא נמצא.'};
    }

    const updated: TechnicalDocumentRecord = {
      ...existing,
      isArchived,
      archivedAtIso: isArchived ? getTodayIso() : undefined,
      updatedAtIso: getTodayIso(),
    };

    writeState({
      ...state,
      technicalDocuments: state.technicalDocuments.map((d) => (d.docId === docId ? updated : d)),
    });
    return {ok: true, data: updated};
  },

  /* ------------------------------------------------------------------------
   * NOTIFICATION PREFERENCES & ALERT MANAGEMENT
   * ----------------------------------------------------------------------*/

  getNotificationPreferences(): NotificationPreferences {
    return readState().notificationPreferences;
  },

  updateNotificationPreferences(
    actor: DemoUser,
    rawInput: NotificationPreferencesValues,
  ): DemoActionResult<NotificationPreferences> {
    if (!hasPermission(actor.role, 'approve_corrective_closure')) {
      return {ok: false, error: 'עדכון העדפות התראה מורשה למנהל תחום או מנהל מערכת בלבד.'};
    }
    const parsed = notificationPreferencesSchema.safeParse(rawInput);
    if (!parsed.success) {
      return {ok: false, error: 'ערכי העדפות ההתראות אינם תקינים.'};
    }
    const state = readState();
    writeState({
      ...state,
      notificationPreferences: parsed.data,
    });
    return {ok: true, data: parsed.data};
  },

  markAllAlertsRead(): void {
    const state = readState();
    writeState({
      ...state,
      alerts: state.alerts.map((a) => ({...a, unread: false})),
    });
  },

  /* ------------------------------------------------------------------------
   * ADMIN-ONLY CONTROLLED ATOMIC DATA IMPORT (No silent overwrite, no auto-schedule)
   * ----------------------------------------------------------------------*/

  executeAtomicImport(
    actor: DemoUser,
    preview: ImportValidationPreview,
  ): DemoActionResult<{
    readonly entity: ImportEntityType;
    readonly importedCount: number;
    readonly executedAtIso: string;
  }> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    if (!preview.canImport || preview.invalidRows.length > 0 || preview.validRows.length === 0) {
      return {
        ok: false,
        error:
          'לא ניתן להשלים ייבוא אטומי כאשר קיימות שגיאות, כפילויות או קשרים חסרים בתצוגה המקדימה.',
      };
    }

    const previousState = readState();
    const today = getTodayIso();

    try {
      let nextEquipment = [...previousState.equipment];
      let nextLocations = [...previousState.locations];
      let nextCategories = [...previousState.categories];
      let nextSchedules = [...previousState.maintenanceSchedules];
      let nextContacts = [...previousState.contacts];

      for (const row of preview.validRows) {
        const item = row.normalized;
        if (!item) {
          throw new Error(`שורה ${row.rowNumber} אינה מכילה נתונים מאומתים.`);
        }

        if (item.kind === 'equipment') {
          const dupError = findEquipmentDuplicateError(nextEquipment, item.data);
          if (dupError) {
            throw new Error(`שורה ${row.rowNumber}: ${dupError}`);
          }
          const eqRecord: EquipmentRecord = {
            eqId: item.data.eqId,
            name: item.data.name,
            family: item.data.family,
            category: item.data.category,
            recordKind: item.data.recordKind,
            quantity: item.data.recordKind === 'individual' ? 1 : item.data.quantity,
            manufacturer: item.data.manufacturer,
            model: item.data.model,
            serialNumber: item.data.serialNumber,
            assetNumber: item.data.assetNumber,
            qrCode: item.data.qrCode ?? `MECH:${item.data.eqId}`,
            location: {
              building: item.data.building,
              floor: item.data.floor,
              department: item.data.department,
              room: item.data.room,
            },
            status: item.data.status,
            // Approved Rule 6: NEVER auto-create maintenance schedules on import
            isUnscheduled: true,
            unscheduledReason:
              item.data.unscheduledReason ??
              'יובא ללא תזמון אוטומטי — יש לשייך תוכנית תחזוקה במפורש.',
          };
          nextEquipment = [eqRecord, ...nextEquipment];

          const locKey = locationTupleKey(eqRecord.location);
          if (!nextLocations.some((l) => locationTupleKey(l) === locKey)) {
            nextLocations = [
              ...nextLocations,
              {
                locationId: nextId('LOC-IMP', nextLocations.length),
                building: eqRecord.location.building,
                floor: eqRecord.location.floor,
                department: eqRecord.location.department,
                room: eqRecord.location.room,
                isArchived: false,
                createdAtIso: today,
                updatedAtIso: today,
              },
            ];
          }

          if (!nextCategories.some((c) => norm(c.name) === norm(eqRecord.category))) {
            nextCategories = [
              ...nextCategories,
              {
                categoryId: nextId('CAT-IMP', nextCategories.length),
                name: eqRecord.category,
                defaultFamily: eqRecord.family,
                isArchived: false,
                createdAtIso: today,
                updatedAtIso: today,
              },
            ];
          }
        } else if (item.kind === 'departments' || item.kind === 'locations') {
          const locKey = locationTupleKey(item.data);
          if (nextLocations.some((l) => locationTupleKey(l) === locKey)) {
            throw new Error(`שורה ${row.rowNumber}: המיקום כבר קיים במאגר.`);
          }
          nextLocations = [
            ...nextLocations,
            {
              locationId: nextId('LOC-IMP', nextLocations.length),
              building: item.data.building,
              floor: item.data.floor,
              department: item.data.department,
              room: item.data.room,
              isArchived: false,
              createdAtIso: today,
              updatedAtIso: today,
            },
          ];
        } else if (item.kind === 'categories') {
          if (nextCategories.some((c) => norm(c.name) === norm(item.data.name))) {
            throw new Error(`שורה ${row.rowNumber}: הקטגוריה ${item.data.name} כבר קיימת.`);
          }
          nextCategories = [
            ...nextCategories,
            {
              categoryId: nextId('CAT-IMP', nextCategories.length),
              name: item.data.name,
              defaultFamily: item.data.defaultFamily,
              isArchived: false,
              createdAtIso: today,
              updatedAtIso: today,
            },
          ];
        } else if (item.kind === 'maintenance_schedules') {
          const linkedEq = nextEquipment.find((e) => e.eqId === item.data.eqId);
          if (!linkedEq || linkedEq.status === 'archived') {
            throw new Error(`שורה ${row.rowNumber}: הציוד ${item.data.eqId} אינו קיים או נמצא בארכיון.`);
          }
          const schedId = item.data.schedId ?? nextId('SCH-IMP', nextSchedules.length);
          if (nextSchedules.some((s) => norm(s.schedId) === norm(schedId))) {
            throw new Error(`שורה ${row.rowNumber}: מזהה התזמון ${schedId} כבר קיים.`);
          }
          const schedRecord: MaintenanceScheduleRecord = {
            schedId,
            eqId: linkedEq.eqId,
            eqName: linkedEq.name,
            department: linkedEq.location.department,
            building: linkedEq.location.building,
            title: item.data.title,
            frequency: item.data.frequency,
            policy: item.data.policy,
            isExternalVendor: item.data.isExternalVendor,
            anchorIso: item.data.anchorIso,
            nextDueIso: item.data.nextDueIso,
            templateNote: item.data.templateNote,
            isArchived: false,
          };
          nextSchedules = [schedRecord, ...nextSchedules];
        } else if (item.kind === 'contacts') {
          const contactKey = `${norm(item.data.name)}::${norm(item.data.phone)}`;
          if (nextContacts.some((c) => `${norm(c.name)}::${norm(c.phone)}` === contactKey)) {
            throw new Error(`שורה ${row.rowNumber}: איש הקשר כבר קיים במאגר.`);
          }
          for (const linkedEqId of item.data.linkedEquipmentIds ?? []) {
            if (!nextEquipment.some((e) => e.eqId === linkedEqId)) {
              throw new Error(`שורה ${row.rowNumber}: הציוד המשויך ${linkedEqId} אינו קיים.`);
            }
          }
          const contactRecord: ContactPreview = {
            contactId: nextId('CNT-IMP', nextContacts.length),
            name: item.data.name,
            roleTitle: item.data.roleTitle,
            departmentOrVendor: item.data.departmentOrVendor,
            phone: item.data.phone,
            email: item.data.email,
            kind: item.data.kind,
            linkedEquipmentIds: item.data.linkedEquipmentIds,
            serviceAgreementStartIso: item.data.serviceAgreementStartIso,
            serviceAgreementEndIso: item.data.serviceAgreementEndIso,
            notes: item.data.notes,
            isArchived: false,
            updatedAtIso: today,
          };
          nextContacts = [contactRecord, ...nextContacts];
        }
      }

      const nextState: DemoOperationalState = {
        ...previousState,
        equipment: nextEquipment,
        locations: nextLocations,
        categories: nextCategories,
        maintenanceSchedules: nextSchedules,
        contacts: nextContacts,
      };

      const persisted = writeStateStrict(nextState);
      if (!persisted) {
        // Explicit rollback on storage write failure
        writeState(previousState);
        return {
          ok: false,
          error: 'שמירת נתוני הייבוא לאחסון המקומי נכשלה — בוצע ביטול מלא (Rollback) ללא שינוי במאגר.',
        };
      }

      return {
        ok: true,
        data: {
          entity: preview.entity,
          importedCount: preview.validRows.length,
          executedAtIso: getNow().toISOString(),
        },
      };
    } catch (err) {
      // Atomic rollback: restore previousState untouched
      writeState(previousState);
      return {
        ok: false,
        error:
          err instanceof Error
            ? `הייבוא בוטל באופן אטומי (Rollback): ${err.message}`
            : 'הייבוא נכשל ובוטל באופן אטומי ללא שינוי נתונים.',
      };
    }
  },

  /* ------------------------------------------------------------------------
   * ADMIN-ONLY LOCAL DEMO BACKUP & ATOMIC RESTORE (Batch 1/2/3 compatible)
   * ----------------------------------------------------------------------*/

  exportDemoBackup(actor: DemoUser): DemoActionResult<DemoBackupEnvelope> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const state = readState();
    return {ok: true, data: createDemoBackupEnvelope(state)};
  },

  previewDemoBackupRestore(actor: DemoUser, rawJson: string): DemoActionResult<BackupRestorePreview> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const preview = validateAndPreviewDemoBackup(rawJson, {
      defaultTemplates: DEMO_INSPECTION_TEMPLATES,
      defaultContacts: DEMO_CONTACTS,
    });
    return {ok: true, data: preview};
  },

  restoreDemoBackupAtomic(
    actor: DemoUser,
    rawJson: string,
  ): DemoActionResult<{
    readonly preRestoreBackup: DemoBackupEnvelope;
    readonly restoredEnvelope: DemoBackupEnvelope;
  }> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }

    const preview = validateAndPreviewDemoBackup(rawJson, {
      defaultTemplates: DEMO_INSPECTION_TEMPLATES,
      defaultContacts: DEMO_CONTACTS,
    });

    if (!preview.ok || !preview.normalizedState) {
      return {
        ok: false,
        error: preview.errors[0] ?? 'קובץ הגיבוי נכשל בבדיקת תקינות ושלמות.',
      };
    }

    const previousState = readState();
    const preRestoreBackup = createDemoBackupEnvelope(previousState);

    const persisted = writeStateStrict(preview.normalizedState);
    if (!persisted) {
      writeState(previousState);
      return {
        ok: false,
        error: 'השחזור לאחסון המקומי נכשל — המצב הקודם נשמר במלואו (Rollback).',
      };
    }

    return {
      ok: true,
      data: {
        preRestoreBackup,
        restoredEnvelope: createDemoBackupEnvelope(preview.normalizedState),
      },
    };
  },

  resetDemoDataAuthorized(actor: DemoUser): DemoActionResult<{
    readonly preResetBackup: DemoBackupEnvelope;
  }> {
    const denied = requireAdminBaseDataAccess(actor);
    if (denied) {
      return {ok: false, error: denied};
    }
    const preResetBackup = createDemoBackupEnvelope(readState());
    this.reset();
    return {ok: true, data: {preResetBackup}};
  },
};
