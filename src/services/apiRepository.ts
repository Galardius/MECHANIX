import type {
  ContactPreview,
  CorrectiveActionRecord,
  CorrectiveActionStatus,
  DashboardSummary,
  DemoUser,
  DepartmentLocationSummary,
  EquipmentDetailSummary,
  EquipmentFamilySummary,
  EquipmentRecord,
  GlobalSearchResultGroup,
  InspectionTemplate,
  KnowledgeEntry,
  MaintenanceScheduleRecord,
  ManagedCategoryRecord,
  ManagedLocationRecord,
  NotificationPreferences,
  OperationalAlert,
  OperationalTask,
  ReturnToServiceRecord,
  SignedInspectionLogEntry,
  TaskTimeRange,
  TechnicalDocumentRecord,
  TeamMemberSummary,
  UpcomingInspectionPreview,
  VendorCertificateRecord,
} from '@shared/types/domain';
import type {
  EquipmentFormValues,
  ManagedCategoryFormValues,
  ManagedLocationFormValues,
} from '@shared/schemas/equipment';
import type {MaintenanceScheduleFormValues} from '@shared/schemas/maintenance';
import type {
  ContactFormValues,
  CorrectiveActionUpdateValues,
  InspectionTemplateFormValues,
  KnowledgeEntryFormValues,
} from '@shared/schemas/operations';
import type {
  NotificationPreferencesValues,
  TechnicalDocumentFormValues,
} from '@shared/schemas/documents';
import type {ImportEntityType, ImportValidationPreview} from '@shared/domain/dataImport';
import type {BackupRestorePreview, DemoBackupEnvelope} from '@shared/domain/demoBackup';
import {catalogSummary} from '@shared/domain/equipmentCatalog';
import type {ApiSuccessEnvelope} from '@shared/schemas/api';
import {ApiClientError, MechanixApiClient} from './apiClient';
import type {
  CreateCorrectiveActionInput,
  MechanixDataService,
  ServiceActionResult,
  SubmitSignedInspectionInput,
  VendorCertificateInput,
} from './types';

const EQUIPMENT_PAGE_SIZE = 100;
const MAX_PAGINATION_PAGES = 1000;
const MAX_PAGINATION_CONCURRENCY = 4;

interface ApiEquipmentRecord {
  readonly eqId: string;
  readonly name: string;
  readonly family: string;
  readonly categoryName: string;
  readonly recordKind: 'individual' | 'group';
  readonly quantity: number;
  readonly manufacturer: string | null;
  readonly model: string | null;
  readonly serialNumber: string | null;
  readonly assetNumber: string | null;
  readonly qrCode: string | null;
  readonly status: EquipmentRecord['status'];
  readonly isUnscheduled: boolean;
  readonly unscheduledReason: string | null;
  readonly serviceVendor?: string | null;
  readonly technicalSpec?: string | null;
  readonly coverageStatus?: string | null;
  readonly formCode?: string | null;
  readonly maintenancePolicy?: string | null;
  readonly notes?: string | null;
  readonly location: {
    readonly building: string;
    readonly floor: string | null;
    readonly department: string;
    readonly room: string | null;
  };
}

interface ApiLocationRecord {
  readonly locationId: string;
  readonly unitId: string;
  readonly building: string;
  readonly floor: string | null;
  readonly department: string;
  readonly room: string | null;
  readonly isActive: boolean;
  readonly createdAt: string;
  readonly updatedAt: string;
}

function toEquipmentRecord(dto: ApiEquipmentRecord): EquipmentRecord {
  return {
    eqId: dto.eqId,
    name: dto.name,
    family: dto.family,
    category: dto.categoryName,
    recordKind: dto.recordKind,
    quantity: dto.quantity,
    manufacturer: dto.manufacturer ?? undefined,
    model: dto.model ?? undefined,
    serialNumber: dto.serialNumber ?? undefined,
    assetNumber: dto.assetNumber ?? undefined,
    qrCode: dto.qrCode ?? undefined,
    status: dto.status,
    isUnscheduled: dto.isUnscheduled,
    unscheduledReason: dto.unscheduledReason ?? undefined,
    serviceVendor: dto.serviceVendor ?? undefined,
    technicalSpec: dto.technicalSpec ?? undefined,
    coverageStatus: dto.coverageStatus ?? undefined,
    formCode: dto.formCode ?? undefined,
    maintenancePolicy: dto.maintenancePolicy ?? undefined,
    notes: dto.notes ?? undefined,
    location: {
      building: dto.location.building,
      floor: dto.location.floor ?? undefined,
      department: dto.location.department,
      room: dto.location.room ?? undefined,
    },
  };
}

function toManagedLocationRecord(dto: ApiLocationRecord): ManagedLocationRecord {
  return {
    locationId: dto.locationId,
    building: dto.building,
    floor: dto.floor ?? undefined,
    department: dto.department,
    room: dto.room ?? undefined,
    isArchived: !dto.isActive,
    createdAtIso: dto.createdAt,
    updatedAtIso: dto.updatedAt,
  };
}

function notImplementedEndpoint(name: string): never {
  throw new ApiClientError(501, 'NOT_IMPLEMENTED', `הממשק ${name} טרם חובר ל־API.`);
}

/**
 * Converts client-handled 4xx domain/validation/RBAC/conflict errors into ServiceActionResult.
 * Server 5xx, auth outages (401/503), and network failures propagate loudly without demo fallback.
 */
async function executeAction<T>(fn: () => Promise<T>): Promise<ServiceActionResult<T>> {
  try {
    const data = await fn();
    return {ok: true, data};
  } catch (err) {
    if (
      err instanceof ApiClientError &&
      (err.status === 400 || err.status === 403 || err.status === 404 || err.status === 409)
    ) {
      return {ok: false, error: err.message};
    }
    throw err;
  }
}

/**
 * Production API implementation of MechanixDataService (Batch 5A Core Pilot endpoints wired).
 * Strictly isolated from DemoMechanixService: API failures NEVER fall back to demo data.
 */
export class ApiMechanixService implements MechanixDataService {
  constructor(private readonly client: MechanixApiClient) {}

  private async fetchAllPages<TDto, TItem>(options: {
    readonly fetchPage: (page: number) => Promise<ApiSuccessEnvelope<readonly TDto[]>>;
    readonly getId: (dto: TDto) => string;
    readonly mapItem: (dto: TDto) => TItem;
    readonly strictPagination: boolean;
  }): Promise<readonly TItem[]> {
    const {fetchPage, getId, mapItem, strictPagination} = options;

    const validatePagination = (res: ApiSuccessEnvelope<readonly TDto[]>, page: number) => {
      const pagination = res.meta?.pagination;
      if (strictPagination) {
        if (
          !pagination ||
          !Number.isInteger(pagination.page) ||
          pagination.page !== page ||
          !Number.isInteger(pagination.totalPages) ||
          pagination.totalPages < 1 ||
          !Number.isInteger(pagination.pageSize) ||
          pagination.pageSize < 1
        ) {
          throw new ApiClientError(
            502,
            'INVALID_RESPONSE',
            'תגובת השרת אינה כוללת נתוני עימוד תקינים.',
            res.meta?.requestId,
          );
        }
      }
      return pagination;
    };

    const throwLimitExceeded = () => {
      throw new ApiClientError(
        502,
        'PAGINATION_LIMIT_EXCEEDED',
        'מספר עמודי התוצאות חרג מהמגבלה המותרת.',
      );
    };

    const firstRes = await fetchPage(1);
    const firstPagination = validatePagination(firstRes, 1);

    const pages = new Map<number, ApiSuccessEnvelope<readonly TDto[]>>();
    pages.set(1, firstRes);

    const shouldFetchMore =
      firstRes.data.length > 0 && firstPagination !== undefined && firstPagination.totalPages > 1;

    if (shouldFetchMore) {
      let targetTotalPages = firstPagination.totalPages;
      if (targetTotalPages > MAX_PAGINATION_PAGES) {
        throwLimitExceeded();
      }

      let nextPage = 2;
      let firstError: unknown = null;
      let hasError = false;

      const workerCount = Math.min(MAX_PAGINATION_CONCURRENCY, targetTotalPages - 1);
      const workers = Array.from({length: workerCount}, async () => {
        while (!hasError) {
          if (nextPage > targetTotalPages) {
            break;
          }
          const page = nextPage;
          nextPage += 1;

          if (page > MAX_PAGINATION_PAGES) {
            if (!hasError) {
              hasError = true;
              firstError = new ApiClientError(
                502,
                'PAGINATION_LIMIT_EXCEEDED',
                'מספר עמודי התוצאות חרג מהמגבלה המותרת.',
              );
            }
            break;
          }

          try {
            const res = await fetchPage(page);
            const pagination = validatePagination(res, page);
            pages.set(page, res);

            if (pagination && pagination.totalPages > targetTotalPages) {
              if (pagination.totalPages > MAX_PAGINATION_PAGES) {
                throwLimitExceeded();
              }
              targetTotalPages = pagination.totalPages;
            }
          } catch (err) {
            if (!hasError) {
              hasError = true;
              firstError = err;
            }
            break;
          }
        }
      });

      await Promise.all(workers);

      if (hasError) {
        throw firstError;
      }
    }

    // Assemble in strict page order so dedupe and output order match sequential pagination exactly.
    const items: TItem[] = [];
    const seenIds = new Set<string>();
    let effectiveTotalPages = firstPagination?.totalPages ?? 1;

    for (let page = 1; page <= effectiveTotalPages; page += 1) {
      const res = pages.get(page);
      if (!res) {
        break;
      }

      for (const dto of res.data) {
        const id = getId(dto);
        if (!seenIds.has(id)) {
          seenIds.add(id);
          items.push(mapItem(dto));
        }
      }

      const pagination = res.meta?.pagination;
      if (!pagination || res.data.length === 0) {
        break;
      }
      effectiveTotalPages = pagination.totalPages;
    }

    return items;
  }

  private async fetchAllEquipmentPages(query?: string): Promise<readonly EquipmentRecord[]> {
    return this.fetchAllPages({
      fetchPage: (page) =>
        this.client.get<readonly ApiEquipmentRecord[]>('/equipment', {
          q: query,
          page,
          pageSize: EQUIPMENT_PAGE_SIZE,
        }),
      getId: (dto) => dto.eqId,
      mapItem: toEquipmentRecord,
      strictPagination: true,
    });
  }

  private async fetchAllLocationPages(includeInactive = true): Promise<readonly ManagedLocationRecord[]> {
    return this.fetchAllPages({
      fetchPage: (page) =>
        this.client.get<readonly ApiLocationRecord[]>('/locations', {
          includeInactive,
          page,
          pageSize: EQUIPMENT_PAGE_SIZE,
        }),
      getId: (dto) => dto.locationId,
      mapItem: toManagedLocationRecord,
      strictPagination: false,
    });
  }

  // --- Consolidated Summary Reads ---
  async getDashboardSummary(): Promise<DashboardSummary> {
    const res = await this.client.get<DashboardSummary>('/dashboard/summary');
    return res.data;
  }

  // --- Batch 5B deferred read ---
  async getDemoUsers(): Promise<readonly DemoUser[]> {
    return notImplementedEndpoint('getDemoUsers');
  }

  async getTeamMembers(): Promise<readonly TeamMemberSummary[]> {
    const res = await this.client.get<readonly TeamMemberSummary[]>('/team');
    return res.data;
  }

  // --- Batch 5A Core Pilot reads ---
  async getEquipmentList(): Promise<readonly EquipmentRecord[]> {
    return this.fetchAllEquipmentPages();
  }

  async getEquipmentById(eqId: string): Promise<EquipmentRecord | null> {
    try {
      const res = await this.client.get<ApiEquipmentRecord>(
        `/equipment/${encodeURIComponent(eqId)}`,
      );
      return toEquipmentRecord(res.data);
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        return null;
      }
      throw err;
    }
  }

  async getEquipmentDetailSummary(eqId: string): Promise<EquipmentDetailSummary | null> {
    try {
      const res = await this.client.get<{
        readonly equipment: ApiEquipmentRecord;
        readonly schedules: readonly MaintenanceScheduleRecord[];
        readonly signedInspections: readonly SignedInspectionLogEntry[];
        readonly correctiveActions: readonly CorrectiveActionRecord[];
        readonly returnToServiceLog: readonly ReturnToServiceRecord[];
        readonly knowledgeEntries: readonly KnowledgeEntry[];
        readonly contacts: readonly ContactPreview[];
      }>(`/equipment/${encodeURIComponent(eqId)}/summary`);
      return {
        ...res.data,
        equipment: toEquipmentRecord(res.data.equipment),
      };
    } catch (err) {
      if (err instanceof ApiClientError && err.status === 404) {
        return null;
      }
      throw err;
    }
  }

  async getEquipmentFamilies(): Promise<readonly EquipmentFamilySummary[]> {
    return catalogSummary(await this.getEquipmentList()).families;
  }

  async getDepartmentsSummary(): Promise<readonly DepartmentLocationSummary[]> {
    return catalogSummary(await this.getEquipmentList()).departments;
  }

  async getManagedLocations(): Promise<readonly ManagedLocationRecord[]> {
    return this.fetchAllLocationPages(true);
  }

  async getManagedCategories(): Promise<readonly ManagedCategoryRecord[]> {
    const res = await this.client.get<readonly ManagedCategoryRecord[]>('/categories', {
      includeArchived: true,
    });
    return res.data;
  }

  async getMaintenanceSchedules(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly MaintenanceScheduleRecord[]> {
    const res = await this.client.get<readonly MaintenanceScheduleRecord[]>('/schedules', {
      includeArchived: Boolean(options?.includeArchived),
    });
    return res.data;
  }

  async getTasksByRange(range: TaskTimeRange): Promise<readonly OperationalTask[]> {
    const res = await this.client.get<readonly OperationalTask[]>('/tasks', {range});
    return res.data;
  }

  async getCorrectiveActions(): Promise<readonly CorrectiveActionRecord[]> {
    const res = await this.client.get<readonly CorrectiveActionRecord[]>('/corrective-actions');
    return res.data;
  }

  async getReturnToServiceLog(): Promise<readonly ReturnToServiceRecord[]> {
    const res = await this.client.get<readonly ReturnToServiceRecord[]>('/return-to-service');
    return res.data;
  }

  async getUpcomingInspections(): Promise<readonly UpcomingInspectionPreview[]> {
    const schedules = await this.getMaintenanceSchedules({includeArchived: false});
    return [...schedules]
      .sort((a, b) => a.nextDueIso.localeCompare(b.nextDueIso))
      .map((sched) => ({
        schedId: sched.schedId,
        eqId: sched.eqId,
        eqName: sched.eqName,
        locationLabel: [sched.building, sched.department].filter(Boolean).join(' · '),
        dueIso: sched.nextDueIso,
        frequency: sched.frequency,
        isExternalVendor: sched.isExternalVendor,
        policy: sched.policy,
      }));
  }

  async getOperationalAlerts(): Promise<readonly OperationalAlert[]> {
    const res = await this.client.get<readonly OperationalAlert[]>('/alerts');
    return res.data;
  }

  async getDemoInspectionTemplates(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly InspectionTemplate[]> {
    const res = await this.client.get<readonly InspectionTemplate[]>('/inspection-templates', {
      includeArchived: Boolean(options?.includeArchived),
    });
    return res.data;
  }

  async getSignedInspections(): Promise<readonly SignedInspectionLogEntry[]> {
    const res = await this.client.get<readonly SignedInspectionLogEntry[]>('/inspections');
    return res.data;
  }

  async searchGlobal(query: string): Promise<GlobalSearchResultGroup> {
    const trimmed = query.trim();
    if (!trimmed) {
      return {equipment: [], knowledge: [], contacts: [], documents: []};
    }
    const [equipment, knowledgeRes, contactsRes, documentsRes] = await Promise.all([
      this.fetchAllEquipmentPages(trimmed),
      this.client.get<readonly KnowledgeEntry[]>('/knowledge', {q: trimmed, includeArchived: false}),
      this.client.get<readonly ContactPreview[]>('/contacts', {q: trimmed, includeArchived: false}),
      this.client.get<readonly TechnicalDocumentRecord[]>('/documents', {
        q: trimmed,
        includeArchived: false,
      }),
    ]);
    return {
      equipment,
      knowledge: knowledgeRes.data,
      contacts: contactsRes.data,
      documents: documentsRes.data,
    };
  }

  async findEquipmentByQrCode(code: string): Promise<readonly EquipmentRecord[]> {
    const trimmed = code.trim();
    if (!trimmed) {
      return [];
    }
    const res = await this.client.get<readonly ApiEquipmentRecord[]>(
      `/equipment/by-qr/${encodeURIComponent(trimmed)}`,
    );
    return res.data.map(toEquipmentRecord);
  }

  // --- Batch 5A Equipment, Locations & Categories Mutations ---
  async createEquipment(
    _actor: DemoUser,
    input: EquipmentFormValues,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<ApiEquipmentRecord>('/equipment', {body: input});
      return toEquipmentRecord(res.data);
    });
  }

  async updateEquipment(
    _actor: DemoUser,
    eqId: string,
    input: EquipmentFormValues,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return executeAction(async () => {
      const res = await this.client.patch<ApiEquipmentRecord>(
        `/equipment/${encodeURIComponent(eqId)}`,
        {body: input},
      );
      return toEquipmentRecord(res.data);
    });
  }

  async archiveEquipment(
    _actor: DemoUser,
    eqId: string,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<ApiEquipmentRecord>(
        `/equipment/${encodeURIComponent(eqId)}/archive`,
      );
      return toEquipmentRecord(res.data);
    });
  }

  async restoreEquipment(
    _actor: DemoUser,
    eqId: string,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<ApiEquipmentRecord>(
        `/equipment/${encodeURIComponent(eqId)}/restore`,
      );
      return toEquipmentRecord(res.data);
    });
  }

  async createLocation(
    _actor: DemoUser,
    input: ManagedLocationFormValues,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<ApiLocationRecord>('/locations', {body: input});
      return toManagedLocationRecord(res.data);
    });
  }

  async updateLocation(
    _actor: DemoUser,
    locationId: string,
    input: ManagedLocationFormValues,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return executeAction(async () => {
      const res = await this.client.patch<ApiLocationRecord>(
        `/locations/${encodeURIComponent(locationId)}`,
        {body: input},
      );
      return toManagedLocationRecord(res.data);
    });
  }

  async setLocationArchived(
    _actor: DemoUser,
    locationId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<ApiLocationRecord>(
        `/locations/${encodeURIComponent(locationId)}/archive`,
        {body: {isArchived}},
      );
      return toManagedLocationRecord(res.data);
    });
  }

  async createCategory(
    _actor: DemoUser,
    input: ManagedCategoryFormValues,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<ManagedCategoryRecord>('/categories', {body: input});
      return res.data;
    });
  }

  async updateCategory(
    _actor: DemoUser,
    categoryId: string,
    input: ManagedCategoryFormValues,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return executeAction(async () => {
      const res = await this.client.patch<ManagedCategoryRecord>(
        `/categories/${encodeURIComponent(categoryId)}`,
        {body: input},
      );
      return res.data;
    });
  }

  async setCategoryArchived(
    _actor: DemoUser,
    categoryId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<ManagedCategoryRecord>(
        `/categories/${encodeURIComponent(categoryId)}/archive`,
        {body: {isArchived}},
      );
      return res.data;
    });
  }

  // --- Batch 5A Maintenance Schedules & Inspections ---
  async createMaintenanceSchedule(
    _actor: DemoUser,
    input: MaintenanceScheduleFormValues,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<MaintenanceScheduleRecord>('/schedules', {body: input});
      return res.data;
    });
  }

  async updateMaintenanceSchedule(
    _actor: DemoUser,
    schedId: string,
    input: MaintenanceScheduleFormValues,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return executeAction(async () => {
      const res = await this.client.patch<MaintenanceScheduleRecord>(
        `/schedules/${encodeURIComponent(schedId)}`,
        {body: input},
      );
      return res.data;
    });
  }

  async setMaintenanceScheduleArchived(
    _actor: DemoUser,
    schedId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<MaintenanceScheduleRecord>(
        `/schedules/${encodeURIComponent(schedId)}/archive`,
        {body: {isArchived}},
      );
      return res.data;
    });
  }

  async createInspectionTemplate(
    _actor: DemoUser,
    input: InspectionTemplateFormValues,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return executeAction(async () => {
      const res = await this.client.post<InspectionTemplate>('/inspection-templates', {
        body: input,
      });
      return res.data;
    });
  }

  async updateInspectionTemplate(
    _actor: DemoUser,
    templateId: string,
    input: InspectionTemplateFormValues,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return executeAction(async () => {
      const res = await this.client.patch<InspectionTemplate>(
        `/inspection-templates/${encodeURIComponent(templateId)}`,
        {body: input},
      );
      return res.data;
    });
  }

  async setInspectionTemplateArchived(
    _actor: DemoUser,
    templateId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return executeAction(async () => {
      const res = await this.client.post<InspectionTemplate>(
        `/inspection-templates/${encodeURIComponent(templateId)}/archive`,
        {body: {isArchived}},
      );
      return res.data;
    });
  }

  async submitSignedInspection(
    input: SubmitSignedInspectionInput,
  ): Promise<ServiceActionResult<SignedInspectionLogEntry>> {
    return executeAction(async () => {
      const res = await this.client.post<SignedInspectionLogEntry>('/inspections', {
        body: {
          eqId: input.eqId,
          templateId: input.templateId,
          schedId: input.schedId,
          inspectionDate: input.inspectionDate,
          technicianName: input.technicianName,
          signatureName: input.signatureName,
          generalNotes: input.generalNotes,
          itemsSnapshot: input.itemsSnapshot ?? [],
        },
      });
      return res.data;
    });
  }

  // --- Batch 5A Corrective Actions, Alerts & Return to Service ---
  async createCorrectiveAction(
    _actor: DemoUser,
    input: CreateCorrectiveActionInput,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<CorrectiveActionRecord>('/corrective-actions', {
        body: input,
      });
      return res.data;
    });
  }

  async updateCorrectiveAction(
    _actor: DemoUser,
    actionId: string,
    input: CorrectiveActionUpdateValues,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return executeAction(async () => {
      const res = await this.client.patch<CorrectiveActionRecord>(
        `/corrective-actions/${encodeURIComponent(actionId)}`,
        {body: input},
      );
      return res.data;
    });
  }

  async advanceCorrectiveActionStatus(
    _actor: DemoUser,
    actionId: string,
    nextStatus: Exclude<CorrectiveActionStatus, 'closed'>,
    note?: string,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return executeAction(async () => {
      const res = await this.client.patch<CorrectiveActionRecord>(
        `/corrective-actions/${encodeURIComponent(actionId)}`,
        {body: {status: nextStatus, note}},
      );
      return res.data;
    });
  }

  async approveCorrectiveActionClosure(
    _actor: DemoUser,
    actionId: string,
    closureNote: string,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<CorrectiveActionRecord>(
        `/corrective-actions/${encodeURIComponent(actionId)}/close`,
        {body: {closureNote}},
      );
      return res.data;
    });
  }

  async authorizeReturnToService(
    _actor: DemoUser,
    eqId: string,
    rationale: string,
  ): Promise<ServiceActionResult<ReturnToServiceRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<ReturnToServiceRecord>('/return-to-service', {
        body: {eqId, reason: rationale},
      });
      return res.data;
    });
  }

  async markAlertRead(alertId: string): Promise<readonly OperationalAlert[]> {
    const res = await this.client.post<readonly OperationalAlert[]>(
      `/alerts/${encodeURIComponent(alertId)}/read`,
    );
    return res.data;
  }

  async markAllAlertsRead(): Promise<void> {
    await this.client.post<{readonly markedAllRead: boolean}>('/alerts/read-all');
  }

  // --- Batch 5B/5C Wired Modules (Knowledge, Contacts, Vendor Certificates, Documents) ---
  async getKnowledgeEntries(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly KnowledgeEntry[]> {
    const res = await this.client.get<readonly KnowledgeEntry[]>('/knowledge', {
      includeArchived: Boolean(options?.includeArchived),
    });
    return res.data;
  }

  async getContactsPreview(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly ContactPreview[]> {
    const res = await this.client.get<readonly ContactPreview[]>('/contacts', {
      includeArchived: Boolean(options?.includeArchived),
    });
    return res.data;
  }

  async getVendorCertificates(options?: {readonly includeArchived?: boolean}): Promise<{
    readonly alertWindowDays: number;
    readonly items: readonly VendorCertificateRecord[];
  }> {
    const res = await this.client.get<{
      readonly alertWindowDays: number;
      readonly items: readonly VendorCertificateRecord[];
    }>('/vendor-certificates', {
      includeArchived: Boolean(options?.includeArchived),
    });
    return res.data;
  }

  async getTechnicalDocuments(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly TechnicalDocumentRecord[]> {
    const res = await this.client.get<readonly TechnicalDocumentRecord[]>('/documents', {
      includeArchived: Boolean(options?.includeArchived),
    });
    return res.data;
  }

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    return notImplementedEndpoint('getNotificationPreferences');
  }

  async addKnowledgeEntry(
    _actor: DemoUser,
    input: KnowledgeEntryFormValues,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return executeAction(async () => {
      const res = await this.client.post<KnowledgeEntry>('/knowledge', {body: input});
      return res.data;
    });
  }

  async updateKnowledgeEntry(
    _actor: DemoUser,
    docId: string,
    input: KnowledgeEntryFormValues,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return executeAction(async () => {
      const res = await this.client.patch<KnowledgeEntry>(
        `/knowledge/${encodeURIComponent(docId)}`,
        {body: input},
      );
      return res.data;
    });
  }

  async setKnowledgeEntryArchived(
    _actor: DemoUser,
    docId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return executeAction(async () => {
      const res = await this.client.post<KnowledgeEntry>(
        `/knowledge/${encodeURIComponent(docId)}/archive`,
        {body: {isArchived}},
      );
      return res.data;
    });
  }

  async createContact(
    _actor: DemoUser,
    input: ContactFormValues,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return executeAction(async () => {
      const res = await this.client.post<ContactPreview>('/contacts', {body: input});
      return res.data;
    });
  }

  async updateContact(
    _actor: DemoUser,
    contactId: string,
    input: ContactFormValues,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return executeAction(async () => {
      const res = await this.client.patch<ContactPreview>(
        `/contacts/${encodeURIComponent(contactId)}`,
        {body: input},
      );
      return res.data;
    });
  }

  async setContactArchived(
    _actor: DemoUser,
    contactId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return executeAction(async () => {
      const res = await this.client.post<ContactPreview>(
        `/contacts/${encodeURIComponent(contactId)}/archive`,
        {body: {isArchived}},
      );
      return res.data;
    });
  }

  async setCertificateAlertDays(days: number): Promise<number> {
    const res = await this.client.put<{readonly alertWindowDays: number}>(
      '/vendor-certificates/alert-window',
      {body: {alertWindowDays: Math.round(days)}},
    );
    return res.data.alertWindowDays;
  }

  async addVendorCertificate(
    _actor: DemoUser,
    input: VendorCertificateInput,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<VendorCertificateRecord>('/vendor-certificates', {
        body: input,
      });
      return res.data;
    });
  }

  async updateVendorCertificate(
    _actor: DemoUser,
    certId: string,
    input: VendorCertificateInput,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return executeAction(async () => {
      const res = await this.client.patch<VendorCertificateRecord>(
        `/vendor-certificates/${encodeURIComponent(certId)}`,
        {body: input},
      );
      return res.data;
    });
  }

  async setVendorCertificateArchived(
    _actor: DemoUser,
    certId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<VendorCertificateRecord>(
        `/vendor-certificates/${encodeURIComponent(certId)}/archive`,
        {body: {isArchived}},
      );
      return res.data;
    });
  }

  async verifyVendorCertificate(
    _actor: DemoUser,
    certId: string,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<VendorCertificateRecord>(
        `/vendor-certificates/${encodeURIComponent(certId)}/verify`,
      );
      return res.data;
    });
  }

  async createTechnicalDocument(
    _actor: DemoUser,
    input: TechnicalDocumentFormValues,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<TechnicalDocumentRecord>('/documents', {body: input});
      return res.data;
    });
  }

  async updateTechnicalDocument(
    _actor: DemoUser,
    docId: string,
    input: TechnicalDocumentFormValues,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return executeAction(async () => {
      const res = await this.client.patch<TechnicalDocumentRecord>(
        `/documents/${encodeURIComponent(docId)}`,
        {body: input},
      );
      return res.data;
    });
  }

  async setTechnicalDocumentArchived(
    _actor: DemoUser,
    docId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return executeAction(async () => {
      const res = await this.client.post<TechnicalDocumentRecord>(
        `/documents/${encodeURIComponent(docId)}/archive`,
        {body: {isArchived}},
      );
      return res.data;
    });
  }

  async updateNotificationPreferences(
    _actor: DemoUser,
    _input: NotificationPreferencesValues,
  ): Promise<ServiceActionResult<NotificationPreferences>> {
    return notImplementedEndpoint('updateNotificationPreferences');
  }

  async executeAtomicImport(
    _actor: DemoUser,
    preview: ImportValidationPreview,
  ): Promise<
    ServiceActionResult<{
      readonly entity: ImportEntityType;
      readonly importedCount: number;
      readonly executedAtIso: string;
    }>
  > {
    if (preview.entity !== 'equipment' || !preview.canImport || !preview.validRows.length ||
        preview.totalRows !== preview.validRows.length || preview.invalidRows.length) {
      return {ok: false, error: 'נדרש קובץ ציוד תקין ללא שורות חסומות.'};
    }
    return executeAction(async () => {
      const rows = preview.validRows.map(({normalized}) => {
        if (normalized?.kind !== 'equipment') {
          throw new ApiClientError(400, 'VALIDATION_ERROR', 'שורת ציוד לא תקינה.');
        }
        return {...normalized.data, isUnscheduled: true};
      });
      const result = await this.client.post<{
        entity: 'equipment'; importedCount: number; executedAtIso: string;
      }>('/equipment/import', {body: rows});
      return result.data;
    });
  }

  async exportDemoBackup(_actor: DemoUser): Promise<ServiceActionResult<DemoBackupEnvelope>> {
    return notImplementedEndpoint('exportDemoBackup');
  }

  async previewDemoBackupRestore(
    _actor: DemoUser,
    _rawJson: string,
  ): Promise<ServiceActionResult<BackupRestorePreview>> {
    return notImplementedEndpoint('previewDemoBackupRestore');
  }

  async restoreDemoBackupAtomic(
    _actor: DemoUser,
    _rawJson: string,
  ): Promise<
    ServiceActionResult<{
      readonly preRestoreBackup: DemoBackupEnvelope;
      readonly restoredEnvelope: DemoBackupEnvelope;
    }>
  > {
    return notImplementedEndpoint('restoreDemoBackupAtomic');
  }

  async resetDemoDataAuthorized(_actor: DemoUser): Promise<
    ServiceActionResult<{
      readonly preResetBackup: DemoBackupEnvelope;
    }>
  > {
    return notImplementedEndpoint('resetDemoDataAuthorized');
  }
}
