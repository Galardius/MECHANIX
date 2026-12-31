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
  InspectionResponseSnapshot,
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

export type ServiceActionResult<T> =
  | {readonly ok: true; readonly data: T}
  | {readonly ok: false; readonly error: string};

export interface SubmitSignedInspectionInput {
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
}

export interface CreateCorrectiveActionInput {
  readonly eqId: string;
  readonly title: string;
  readonly description: string;
  readonly severity: 'high' | 'medium' | 'low';
  readonly dueIso: string;
  readonly assigneeName?: string;
  readonly setEquipmentStatus?: 'unchanged' | 'maintenance' | 'down';
}

export interface VendorCertificateInput {
  readonly vendorName: string;
  readonly contactId?: string;
  readonly linkedEquipmentIds?: readonly string[];
  readonly certificateType: string;
  readonly certificateNumber: string;
  readonly issuedIso: string;
  readonly expiresIso: string;
  readonly notes?: string;
}

/**
 * Unified replaceable service contract prepared for Cloudflare Workers / Hono / D1 / R2 integration.
 * All UI screens access operational reads and mutations exclusively through this interface.
 */
export interface MechanixDataService {
  // --- Read Queries ---
  getDashboardSummary(): Promise<DashboardSummary>;
  getDemoUsers(): Promise<readonly DemoUser[]>;
  getTeamMembers(): Promise<readonly TeamMemberSummary[]>;
  getEquipmentList(): Promise<readonly EquipmentRecord[]>;
  getEquipmentById(eqId: string): Promise<EquipmentRecord | null>;
  getEquipmentDetailSummary(eqId: string): Promise<EquipmentDetailSummary | null>;
  getEquipmentFamilies(): Promise<readonly EquipmentFamilySummary[]>;
  getDepartmentsSummary(): Promise<readonly DepartmentLocationSummary[]>;
  getManagedLocations(): Promise<readonly ManagedLocationRecord[]>;
  getManagedCategories(): Promise<readonly ManagedCategoryRecord[]>;
  getMaintenanceSchedules(options?: {readonly includeArchived?: boolean}): Promise<readonly MaintenanceScheduleRecord[]>;
  getTasksByRange(range: TaskTimeRange): Promise<readonly OperationalTask[]>;
  getCorrectiveActions(): Promise<readonly CorrectiveActionRecord[]>;
  getReturnToServiceLog(): Promise<readonly ReturnToServiceRecord[]>;
  getUpcomingInspections(): Promise<readonly UpcomingInspectionPreview[]>;
  getOperationalAlerts(): Promise<readonly OperationalAlert[]>;
  getDemoInspectionTemplates(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly InspectionTemplate[]>;
  getSignedInspections(): Promise<readonly SignedInspectionLogEntry[]>;
  getKnowledgeEntries(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly KnowledgeEntry[]>;
  getContactsPreview(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly ContactPreview[]>;
  getVendorCertificates(options?: {readonly includeArchived?: boolean}): Promise<{
    readonly alertWindowDays: number;
    readonly items: readonly VendorCertificateRecord[];
  }>;
  getTechnicalDocuments(options?: {
    readonly includeArchived?: boolean;
  }): Promise<readonly TechnicalDocumentRecord[]>;
  getNotificationPreferences(): Promise<NotificationPreferences>;
  searchGlobal(query: string): Promise<GlobalSearchResultGroup>;
  findEquipmentByQrCode(code: string): Promise<readonly EquipmentRecord[]>;

  // --- Equipment, Locations & Categories Mutations ---
  createEquipment(actor: DemoUser, input: EquipmentFormValues): Promise<ServiceActionResult<EquipmentRecord>>;
  updateEquipment(
    actor: DemoUser,
    eqId: string,
    input: EquipmentFormValues,
  ): Promise<ServiceActionResult<EquipmentRecord>>;
  archiveEquipment(actor: DemoUser, eqId: string): Promise<ServiceActionResult<EquipmentRecord>>;
  restoreEquipment(actor: DemoUser, eqId: string): Promise<ServiceActionResult<EquipmentRecord>>;
  createLocation(
    actor: DemoUser,
    input: ManagedLocationFormValues,
  ): Promise<ServiceActionResult<ManagedLocationRecord>>;
  updateLocation(
    actor: DemoUser,
    locationId: string,
    input: ManagedLocationFormValues,
  ): Promise<ServiceActionResult<ManagedLocationRecord>>;
  setLocationArchived(
    actor: DemoUser,
    locationId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ManagedLocationRecord>>;
  createCategory(
    actor: DemoUser,
    input: ManagedCategoryFormValues,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>>;
  updateCategory(
    actor: DemoUser,
    categoryId: string,
    input: ManagedCategoryFormValues,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>>;
  setCategoryArchived(
    actor: DemoUser,
    categoryId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ManagedCategoryRecord>>;

  // --- Maintenance Schedules & Inspection Templates / Execution ---
  createMaintenanceSchedule(
    actor: DemoUser,
    input: MaintenanceScheduleFormValues,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>>;
  updateMaintenanceSchedule(
    actor: DemoUser,
    schedId: string,
    input: MaintenanceScheduleFormValues,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>>;
  setMaintenanceScheduleArchived(
    actor: DemoUser,
    schedId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<MaintenanceScheduleRecord>>;
  createInspectionTemplate(
    actor: DemoUser,
    input: InspectionTemplateFormValues,
  ): Promise<ServiceActionResult<InspectionTemplate>>;
  updateInspectionTemplate(
    actor: DemoUser,
    templateId: string,
    input: InspectionTemplateFormValues,
  ): Promise<ServiceActionResult<InspectionTemplate>>;
  setInspectionTemplateArchived(
    actor: DemoUser,
    templateId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<InspectionTemplate>>;
  submitSignedInspection(
    input: SubmitSignedInspectionInput,
  ): Promise<ServiceActionResult<SignedInspectionLogEntry>>;

  // --- Corrective Actions, Alerts & Return to Service ---
  createCorrectiveAction(
    actor: DemoUser,
    input: CreateCorrectiveActionInput,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>>;
  updateCorrectiveAction(
    actor: DemoUser,
    actionId: string,
    input: CorrectiveActionUpdateValues,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>>;
  advanceCorrectiveActionStatus(
    actor: DemoUser,
    actionId: string,
    nextStatus: Exclude<CorrectiveActionStatus, 'closed'>,
    note?: string,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>>;
  approveCorrectiveActionClosure(
    actor: DemoUser,
    actionId: string,
    closureNote: string,
  ): Promise<ServiceActionResult<CorrectiveActionRecord>>;
  authorizeReturnToService(
    actor: DemoUser,
    eqId: string,
    rationale: string,
  ): Promise<ServiceActionResult<ReturnToServiceRecord>>;
  markAlertRead(alertId: string): Promise<readonly OperationalAlert[]>;
  markAllAlertsRead(): Promise<void>;

  // --- Knowledge, Contacts, Certificates & Documents ---
  addKnowledgeEntry(
    actor: DemoUser,
    input: KnowledgeEntryFormValues,
  ): Promise<ServiceActionResult<KnowledgeEntry>>;
  updateKnowledgeEntry(
    actor: DemoUser,
    docId: string,
    input: KnowledgeEntryFormValues,
  ): Promise<ServiceActionResult<KnowledgeEntry>>;
  setKnowledgeEntryArchived(
    actor: DemoUser,
    docId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<KnowledgeEntry>>;
  createContact(
    actor: DemoUser,
    input: ContactFormValues,
  ): Promise<ServiceActionResult<ContactPreview>>;
  updateContact(
    actor: DemoUser,
    contactId: string,
    input: ContactFormValues,
  ): Promise<ServiceActionResult<ContactPreview>>;
  setContactArchived(
    actor: DemoUser,
    contactId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<ContactPreview>>;
  setCertificateAlertDays(days: number): Promise<number>;
  addVendorCertificate(
    actor: DemoUser,
    input: VendorCertificateInput,
  ): Promise<ServiceActionResult<VendorCertificateRecord>>;
  updateVendorCertificate(
    actor: DemoUser,
    certId: string,
    input: VendorCertificateInput,
  ): Promise<ServiceActionResult<VendorCertificateRecord>>;
  setVendorCertificateArchived(
    actor: DemoUser,
    certId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<VendorCertificateRecord>>;
  verifyVendorCertificate(
    actor: DemoUser,
    certId: string,
  ): Promise<ServiceActionResult<VendorCertificateRecord>>;
  createTechnicalDocument(
    actor: DemoUser,
    input: TechnicalDocumentFormValues,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>>;
  updateTechnicalDocument(
    actor: DemoUser,
    docId: string,
    input: TechnicalDocumentFormValues,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>>;
  setTechnicalDocumentArchived(
    actor: DemoUser,
    docId: string,
    isArchived: boolean,
  ): Promise<ServiceActionResult<TechnicalDocumentRecord>>;

  // --- Administration, Notification Preferences, Data Import & Local Demo Backup ---
  updateNotificationPreferences(
    actor: DemoUser,
    input: NotificationPreferencesValues,
  ): Promise<ServiceActionResult<NotificationPreferences>>;
  executeAtomicImport(
    actor: DemoUser,
    preview: ImportValidationPreview,
  ): Promise<
    ServiceActionResult<{
      readonly entity: ImportEntityType;
      readonly importedCount: number;
      readonly executedAtIso: string;
    }>
  >;
  exportDemoBackup(actor: DemoUser): Promise<ServiceActionResult<DemoBackupEnvelope>>;
  previewDemoBackupRestore(
    actor: DemoUser,
    rawJson: string,
  ): Promise<ServiceActionResult<BackupRestorePreview>>;
  restoreDemoBackupAtomic(
    actor: DemoUser,
    rawJson: string,
  ): Promise<
    ServiceActionResult<{
      readonly preRestoreBackup: DemoBackupEnvelope;
      readonly restoredEnvelope: DemoBackupEnvelope;
    }>
  >;
  resetDemoDataAuthorized(actor: DemoUser): Promise<
    ServiceActionResult<{
      readonly preResetBackup: DemoBackupEnvelope;
    }>
  >;
}
