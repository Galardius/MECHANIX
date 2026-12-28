import type {
  ContactPreview,
  CorrectiveActionRecord,
  CorrectiveActionStatus,
  DemoUser,
  DepartmentLocationSummary,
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
} from '@shared/schemas/batch2';
import type {
  NotificationPreferencesValues,
  TechnicalDocumentFormValues,
} from '@shared/schemas/documents';
import type {ImportEntityType, ImportValidationPreview} from '@shared/domain/dataImport';
import type {BackupRestorePreview, DemoBackupEnvelope} from '@shared/domain/demoBackup';
import {catalogSummary, lookupCode} from '@shared/domain/equipmentCatalog';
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
  readonly location: {
    readonly building: string;
    readonly floor: string | null;
    readonly department: string;
    readonly room: string | null;
  };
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
    location: {
      building: dto.location.building,
      floor: dto.location.floor ?? undefined,
      department: dto.location.department,
      room: dto.location.room ?? undefined,
    },
  };
}

function notImplementedEndpoint(name: string): never {
  throw new ApiClientError(501, 'NOT_IMPLEMENTED', `הממשק ${name} טרם חובר ל־API הייצור.`);
}

/**
 * Production API implementation of MechanixDataService.
 * Strictly isolated from DemoMechanixService: API failures NEVER fall back to demo data.
 */
export class ApiMechanixService implements MechanixDataService {
  constructor(private readonly client: MechanixApiClient) {}

  private async fetchAllEquipmentPages(query?: string): Promise<readonly EquipmentRecord[]> {
    const items: EquipmentRecord[] = [];
    const seenIds = new Set<string>();
    let page = 1;
    let totalPages = 1;

    while (page <= totalPages) {
      if (page > MAX_PAGINATION_PAGES) {
        throw new ApiClientError(
          502,
          'PAGINATION_LIMIT_EXCEEDED',
          'מספר עמודי התוצאות חרג מהמגבלה המותרת.',
        );
      }

      const res = await this.client.get<readonly ApiEquipmentRecord[]>('/equipment', {
        q: query,
        page,
        pageSize: EQUIPMENT_PAGE_SIZE,
      });

      const pagination = res.meta?.pagination;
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

      for (const dto of res.data) {
        if (!seenIds.has(dto.eqId)) {
          seenIds.add(dto.eqId);
          items.push(toEquipmentRecord(dto));
        }
      }

      totalPages = pagination.totalPages;
      if (res.data.length === 0) {
        break;
      }
      page += 1;
    }

    return items;
  }

  async getDemoUsers(): Promise<readonly DemoUser[]> {
    return notImplementedEndpoint('getDemoUsers');
  }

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

  async getEquipmentFamilies(): Promise<readonly EquipmentFamilySummary[]> {
    return catalogSummary(await this.getEquipmentList()).families;
  }

  async getDepartmentsSummary(): Promise<readonly DepartmentLocationSummary[]> {
    return catalogSummary(await this.getEquipmentList()).departments;
  }

  async getManagedLocations(): Promise<readonly ManagedLocationRecord[]> {
    return notImplementedEndpoint('getManagedLocations');
  }

  async getManagedCategories(): Promise<readonly ManagedCategoryRecord[]> {
    return notImplementedEndpoint('getManagedCategories');
  }

  async getMaintenanceSchedules(_options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly MaintenanceScheduleRecord[]> {
    return notImplementedEndpoint('getMaintenanceSchedules');
  }

  async getTasksByRange(_range: TaskTimeRange): Promise<readonly OperationalTask[]> {
    return notImplementedEndpoint('getTasksByRange');
  }

  async getCorrectiveActions(): Promise<readonly CorrectiveActionRecord[]> {
    return notImplementedEndpoint('getCorrectiveActions');
  }

  async getReturnToServiceLog(): Promise<readonly ReturnToServiceRecord[]> {
    return notImplementedEndpoint('getReturnToServiceLog');
  }

  async getUpcomingInspections(): Promise<readonly UpcomingInspectionPreview[]> {
    return notImplementedEndpoint('getUpcomingInspections');
  }

  async getOperationalAlerts(): Promise<readonly OperationalAlert[]> {
    return notImplementedEndpoint('getOperationalAlerts');
  }

  async getDemoInspectionTemplates(_options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly InspectionTemplate[]> {
    return notImplementedEndpoint('getDemoInspectionTemplates');
  }

  async getSignedInspections(): Promise<readonly SignedInspectionLogEntry[]> {
    return notImplementedEndpoint('getSignedInspections');
  }

  async getKnowledgeEntries(_options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly KnowledgeEntry[]> {
    return notImplementedEndpoint('getKnowledgeEntries');
  }

  async getContactsPreview(_options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly ContactPreview[]> {
    return notImplementedEndpoint('getContactsPreview');
  }

  async getVendorCertificates(_options?: {readonly includeArchived?: boolean}): Promise<{
    readonly alertWindowDays: number;
    readonly items: readonly VendorCertificateRecord[];
  }> {
    return notImplementedEndpoint('getVendorCertificates');
  }

  async getTechnicalDocuments(_options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly TechnicalDocumentRecord[]> {
    return notImplementedEndpoint('getTechnicalDocuments');
  }

  async getNotificationPreferences(): Promise<NotificationPreferences> {
    return notImplementedEndpoint('getNotificationPreferences');
  }

  async searchGlobal(query: string): Promise<GlobalSearchResultGroup> {
    const trimmed = query.trim();
    if (!trimmed) {
      return {equipment: [], knowledge: [], contacts: []};
    }
    const equipment = await this.fetchAllEquipmentPages(trimmed);
    return {
      equipment,
      knowledge: [],
      contacts: [],
    };
  }

  async findEquipmentByQrCode(code: string): Promise<readonly EquipmentRecord[]> {
    const trimmed = code.trim();
    if (!trimmed) {
      return [];
    }
    const candidates = await this.fetchAllEquipmentPages(trimmed);
    return lookupCode(candidates, trimmed);
  }

  async createEquipment(
    _actor: DemoUser,
    _input: EquipmentFormValues,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return notImplementedEndpoint('createEquipment');
  }

  async updateEquipment(
    _actor: DemoUser,
    _eqId: string,
    _input: EquipmentFormValues,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return notImplementedEndpoint('updateEquipment');
  }

  async archiveEquipment(
    _actor: DemoUser,
    _eqId: string,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return notImplementedEndpoint('archiveEquipment');
  }

  async restoreEquipment(
    _actor: DemoUser,
    _eqId: string,
  ): Promise<ServiceActionResult<EquipmentRecord>> {
    return notImplementedEndpoint('restoreEquipment');
  }

  async createLocation(
    _actor: DemoUser,
    _input: ManagedLocationFormValues,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return notImplementedEndpoint('createLocation');
  }

  async updateLocation(
    _actor: DemoUser,
    _locationId: string,
    _input: ManagedLocationFormValues,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return notImplementedEndpoint('updateLocation');
  }

  async setLocationArchived(
    _actor: DemoUser,
    _locationId: string,
    _isArchived: boolean,
  ): Promise<ServiceActionResult<ManagedLocationRecord>> {
    return notImplementedEndpoint('setLocationArchived');
  }

  async createCategory(
    _actor: DemoUser,
    _input: ManagedCategoryFormValues,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return notImplementedEndpoint('createCategory');
  }

  async updateCategory(
    _actor: DemoUser,
    _categoryId: string,
    _input: ManagedCategoryFormValues,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return notImplementedEndpoint('updateCategory');
  }

  async setCategoryArchived(
    _actor: DemoUser,
    _categoryId: string,
    _isArchived: boolean,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>> {
    return notImplementedEndpoint('setCategoryArchived');
  }

  async createMaintenanceSchedule(
    _actor: DemoUser,
    _input: MaintenanceScheduleFormValues,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return notImplementedEndpoint('createMaintenanceSchedule');
  }

  async updateMaintenanceSchedule(
    _actor: DemoUser,
    _schedId: string,
    _input: MaintenanceScheduleFormValues,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return notImplementedEndpoint('updateMaintenanceSchedule');
  }

  async setMaintenanceScheduleArchived(
    _actor: DemoUser,
    _schedId: string,
    _isArchived: boolean,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>> {
    return notImplementedEndpoint('setMaintenanceScheduleArchived');
  }

  async createInspectionTemplate(
    _actor: DemoUser,
    _input: InspectionTemplateFormValues,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return notImplementedEndpoint('createInspectionTemplate');
  }

  async updateInspectionTemplate(
    _actor: DemoUser,
    _templateId: string,
    _input: InspectionTemplateFormValues,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return notImplementedEndpoint('updateInspectionTemplate');
  }

  async setInspectionTemplateArchived(
    _actor: DemoUser,
    _templateId: string,
    _isArchived: boolean,
  ): Promise<ServiceActionResult<InspectionTemplate>> {
    return notImplementedEndpoint('setInspectionTemplateArchived');
  }

  async submitSignedInspection(
    _input: SubmitSignedInspectionInput,
  ): Promise<ServiceActionResult<SignedInspectionLogEntry>> {
    return notImplementedEndpoint('submitSignedInspection');
  }

  async createCorrectiveAction(
    _actor: DemoUser,
    _input: CreateCorrectiveActionInput,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return notImplementedEndpoint('createCorrectiveAction');
  }

  async updateCorrectiveAction(
    _actor: DemoUser,
    _actionId: string,
    _input: CorrectiveActionUpdateValues,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return notImplementedEndpoint('updateCorrectiveAction');
  }

  async advanceCorrectiveActionStatus(
    _actor: DemoUser,
    _actionId: string,
    _nextStatus: Exclude<CorrectiveActionStatus, 'closed'>,
    _note?: string,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return notImplementedEndpoint('advanceCorrectiveActionStatus');
  }

  async approveCorrectiveActionClosure(
    _actor: DemoUser,
    _actionId: string,
    _closureNote: string,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>> {
    return notImplementedEndpoint('approveCorrectiveActionClosure');
  }

  async authorizeReturnToService(
    _actor: DemoUser,
    _eqId: string,
    _rationale: string,
  ): Promise<ServiceActionResult<ReturnToServiceRecord>> {
    return notImplementedEndpoint('authorizeReturnToService');
  }

  async markAlertRead(_alertId: string): Promise<readonly OperationalAlert[]> {
    return notImplementedEndpoint('markAlertRead');
  }

  async markAllAlertsRead(): Promise<void> {
    return notImplementedEndpoint('markAllAlertsRead');
  }

  async addKnowledgeEntry(
    _actor: DemoUser,
    _input: KnowledgeEntryFormValues,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return notImplementedEndpoint('addKnowledgeEntry');
  }

  async updateKnowledgeEntry(
    _actor: DemoUser,
    _docId: string,
    _input: KnowledgeEntryFormValues,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return notImplementedEndpoint('updateKnowledgeEntry');
  }

  async setKnowledgeEntryArchived(
    _actor: DemoUser,
    _docId: string,
    _isArchived: boolean,
  ): Promise<ServiceActionResult<KnowledgeEntry>> {
    return notImplementedEndpoint('setKnowledgeEntryArchived');
  }

  async createContact(
    _actor: DemoUser,
    _input: ContactFormValues,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return notImplementedEndpoint('createContact');
  }

  async updateContact(
    _actor: DemoUser,
    _contactId: string,
    _input: ContactFormValues,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return notImplementedEndpoint('updateContact');
  }

  async setContactArchived(
    _actor: DemoUser,
    _contactId: string,
    _isArchived: boolean,
  ): Promise<ServiceActionResult<ContactPreview>> {
    return notImplementedEndpoint('setContactArchived');
  }

  async setCertificateAlertDays(_days: number): Promise<number> {
    return notImplementedEndpoint('setCertificateAlertDays');
  }

  async addVendorCertificate(
    _actor: DemoUser,
    _input: VendorCertificateInput,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return notImplementedEndpoint('addVendorCertificate');
  }

  async updateVendorCertificate(
    _actor: DemoUser,
    _certId: string,
    _input: VendorCertificateInput,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return notImplementedEndpoint('updateVendorCertificate');
  }

  async setVendorCertificateArchived(
    _actor: DemoUser,
    _certId: string,
    _isArchived: boolean,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return notImplementedEndpoint('setVendorCertificateArchived');
  }

  async verifyVendorCertificate(
    _actor: DemoUser,
    _certId: string,
  ): Promise<ServiceActionResult<VendorCertificateRecord>> {
    return notImplementedEndpoint('verifyVendorCertificate');
  }

  async createTechnicalDocument(
    _actor: DemoUser,
    _input: TechnicalDocumentFormValues,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return notImplementedEndpoint('createTechnicalDocument');
  }

  async updateTechnicalDocument(
    _actor: DemoUser,
    _docId: string,
    _input: TechnicalDocumentFormValues,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return notImplementedEndpoint('updateTechnicalDocument');
  }

  async setTechnicalDocumentArchived(
    _actor: DemoUser,
    _docId: string,
    _isArchived: boolean,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>> {
    return notImplementedEndpoint('setTechnicalDocumentArchived');
  }

  async updateNotificationPreferences(
    _actor: DemoUser,
    _input: NotificationPreferencesValues,
  ): Promise<ServiceActionResult<NotificationPreferences>> {
    return notImplementedEndpoint('updateNotificationPreferences');
  }

  async executeAtomicImport(
    _actor: DemoUser,
    _preview: ImportValidationPreview,
  ): Promise<
    ServiceActionResult<{
      readonly entity: ImportEntityType;
      readonly importedCount: number;
      readonly executedAtIso: string;
    }>
  > {
    return notImplementedEndpoint('executeAtomicImport');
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
