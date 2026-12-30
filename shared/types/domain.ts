export type UserRole = 'admin' | 'manager' | 'technician' | 'viewer';

export type EquipmentOperationalStatus = 'active' | 'maintenance' | 'down' | 'archived';

export type MaintenanceFrequency = 'monthly' | 'quarterly' | 'annual' | 'exceptional';

export type SchedulingPolicy = 'fixed_calendar' | 'floating';

export type InspectionModel = 'single_equipment' | 'fleet_round';

export type InspectionItemValue = 'pass' | 'fail' | 'na' | '';

export type InspectionResult = 'passed' | 'passed_with_issues';

export type SignatureStatus = 'draft' | 'signed_and_filed';

export type CorrectiveActionStatus = 'open' | 'in_progress' | 'pending_approval' | 'closed';

export type TaskTimeRange = 'today' | 'week' | 'month' | 'year';

export interface DemoUser {
  readonly userId: string;
  readonly fullName: string;
  readonly username: string;
  readonly role: UserRole;
  readonly unit: string;
  readonly email: string;
  readonly phone: string;
  readonly isDemoAccount: boolean;
}

export interface TeamMemberSummary {
  readonly userId: string;
  readonly fullName: string;
  readonly role: UserRole;
}

export interface EquipmentLocation {
  readonly building: string;
  readonly floor?: string;
  readonly department: string;
  readonly room?: string;
}

export interface EquipmentRecord {
  readonly eqId: string;
  readonly name: string;
  readonly family: string;
  readonly category: string;
  readonly recordKind: 'individual' | 'group';
  readonly quantity: number;
  readonly manufacturer?: string;
  readonly model?: string;
  readonly serialNumber?: string;
  readonly assetNumber?: string;
  readonly qrCode?: string;
  readonly location: EquipmentLocation;
  readonly status: EquipmentOperationalStatus;
  readonly scheduleSummary?: {
    readonly schedId?: string;
    readonly frequency: MaintenanceFrequency;
    readonly policy: SchedulingPolicy;
    readonly isExternalVendor: boolean;
    readonly nextDueIso?: string;
  };
  readonly isUnscheduled: boolean;
  readonly unscheduledReason?: string;
  readonly templateNote?: string;
  readonly serviceVendor?: string;
  readonly technicalSpec?: string;
  readonly coverageStatus?: string;
  readonly formCode?: string;
  readonly maintenancePolicy?: string;
  readonly notes?: string;
  readonly isSyntheticDemo?: boolean;
  readonly previousStatusBeforeArchive?: Exclude<EquipmentOperationalStatus, 'archived'>;
  readonly archivedAtIso?: string;
}

export interface ManagedLocationRecord {
  readonly locationId: string;
  readonly building: string;
  readonly floor?: string;
  readonly department: string;
  readonly room?: string;
  readonly isArchived: boolean;
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
}

export interface ManagedCategoryRecord {
  readonly categoryId: string;
  readonly name: string;
  readonly defaultFamily?: string;
  readonly isArchived: boolean;
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
}

export interface EquipmentFamilySummary {
  readonly filterKey: string;
  readonly familyId: string;
  readonly name: string;
  readonly category: string;
  readonly equipmentCount: number;
  readonly totalUnits: number;
}

export interface DepartmentLocationSummary {
  readonly filterKey: string;
  readonly deptId: string;
  readonly department: string;
  readonly building: string;
  readonly floor?: string;
  readonly equipmentCount: number;
  readonly activeCount: number;
  readonly totalUnits: number;
}

export interface InspectionTemplateItem {
  readonly index: number;
  readonly section?: string;
  readonly label: string;
  readonly isMandatory: boolean;
  readonly isCritical: boolean;
}

export interface InspectionTemplate {
  readonly templateId: string;
  readonly title: string;
  readonly model: InspectionModel;
  readonly equipmentFamily?: string;
  readonly version?: number;
  readonly requireNaJustification: boolean;
  readonly mandatoryItemIndices: readonly number[];
  readonly criticalItemIndices: readonly number[];
  readonly items: readonly InspectionTemplateItem[];
  readonly isDemoTemplate?: boolean;
  readonly isArchived?: boolean;
  readonly archivedAtIso?: string;
  readonly updatedAtIso?: string;
}

export interface InspectionResponseSnapshot {
  readonly index: number;
  readonly section?: string;
  readonly label: string;
  readonly isMandatory: boolean;
  readonly isCritical: boolean;
  readonly value: InspectionItemValue;
  readonly note?: string;
}

export interface CorrectiveActionPreview {
  readonly actionId: string;
  readonly sourceInspectionId: string;
  readonly eqId: string;
  readonly summary: string;
  readonly status: CorrectiveActionStatus;
  readonly createdIso: string;
}

export interface ReturnToServiceRecord {
  readonly rtsId: string;
  readonly eqId: string;
  readonly previousStatus: EquipmentOperationalStatus;
  readonly authorizedBy: string;
  readonly authorizedRole: UserRole;
  readonly rationale: string;
  readonly timestampIso: string;
}

export interface OperationalTask {
  readonly taskId: string;
  readonly title: string;
  readonly eqId?: string;
  readonly eqName?: string;
  readonly locationLabel: string;
  readonly dueIso: string;
  readonly status: CorrectiveActionStatus;
  readonly frequency?: MaintenanceFrequency;
  readonly isExternalVendor?: boolean;
  readonly assigneeName: string;
  readonly source: 'corrective_action' | 'maintenance_plan' | 'inspection_followup';
}

export interface UpcomingInspectionPreview {
  readonly schedId: string;
  readonly eqId: string;
  readonly eqName: string;
  readonly locationLabel: string;
  readonly dueIso: string;
  readonly frequency: MaintenanceFrequency;
  readonly isExternalVendor: boolean;
  readonly policy: SchedulingPolicy;
}

export interface OperationalAlert {
  readonly alertId: string;
  readonly severity: 'error' | 'warning' | 'info';
  readonly title: string;
  readonly detail: string;
  readonly targetRoute: string;
  readonly eqId?: string;
  readonly createdIso: string;
  readonly unread: boolean;
}

export type ContactKind = 'department' | 'vendor' | 'service_provider';

export interface ContactPreview {
  readonly contactId: string;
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
  readonly isArchived?: boolean;
  readonly archivedAtIso?: string;
  readonly updatedAtIso?: string;
}

export interface KnowledgePreview {
  readonly docId: string;
  readonly code: string;
  readonly errorCode?: string;
  readonly title: string;
  readonly relatedModel?: string;
  readonly parts?: string;
  readonly partsNote?: string;
  readonly kind: 'fault' | 'guide';
}

export interface KnowledgeEntry extends KnowledgePreview {
  readonly equipmentFamily?: string;
  readonly linkedEquipmentIds?: readonly string[];
  readonly summary: string;
  readonly symptoms?: readonly string[];
  readonly possibleCauses?: readonly string[];
  readonly diagnosticSteps?: readonly string[];
  readonly resolutionInstructions?: readonly string[];
  readonly parts?: string;
  readonly documentReferences?: readonly string[];
  readonly updatedIso: string;
  readonly isSyntheticDemo?: boolean;
  readonly isArchived?: boolean;
  readonly archivedAtIso?: string;
}

export interface MaintenanceScheduleRecord {
  readonly schedId: string;
  readonly eqId: string;
  readonly eqName: string;
  readonly department: string;
  readonly building: string;
  readonly title: string;
  readonly frequency: MaintenanceFrequency;
  readonly policy: SchedulingPolicy;
  readonly isExternalVendor: boolean;
  readonly anchorIso: string;
  readonly nextDueIso: string;
  readonly lastCompletedIso?: string;
  readonly templateNote?: string;
  readonly isSyntheticDemo?: boolean;
  readonly isArchived?: boolean;
  readonly archivedAtIso?: string;
}

export interface CorrectiveActionHistoryEntry {
  readonly timestampIso: string;
  readonly actorName: string;
  readonly actorRole: UserRole;
  readonly action: string;
  readonly note?: string;
}

export interface CorrectiveActionRecord {
  readonly actionId: string;
  readonly sourceInspectionId?: string;
  readonly eqId: string;
  readonly eqName: string;
  readonly locationLabel: string;
  readonly title: string;
  readonly description: string;
  readonly severity: 'high' | 'medium' | 'low';
  readonly status: CorrectiveActionStatus;
  readonly createdIso: string;
  readonly dueIso: string;
  readonly reportedBy: string;
  readonly assigneeName: string;
  readonly linkedAlertId?: string;
  readonly resolutionNotes?: string;
  readonly history?: readonly CorrectiveActionHistoryEntry[];
  readonly closureApprovedBy?: string;
  readonly closureApprovedRole?: UserRole;
  readonly closureNote?: string;
  readonly closedAtIso?: string;
}

export type CertificateVerificationStatus = 'pending_verification' | 'verified';

export type CertificateComputedStatus =
  | 'expired'
  | 'expiring_soon'
  | 'pending_verification'
  | 'verified';

export interface VendorCertificateRecord {
  readonly certId: string;
  readonly vendorName: string;
  readonly contactId?: string;
  readonly linkedEquipmentIds?: readonly string[];
  readonly certificateType: string;
  readonly certificateNumber: string;
  readonly issuedIso: string;
  readonly expiresIso: string;
  readonly verificationStatus: CertificateVerificationStatus;
  readonly verifiedBy?: string;
  readonly verifiedRole?: UserRole;
  readonly verifiedAtIso?: string;
  readonly notes?: string;
  readonly isArchived?: boolean;
  readonly archivedAtIso?: string;
}

export interface SignedInspectionLogEntry {
  readonly inspectionId: string;
  readonly eqId: string;
  readonly eqName: string;
  readonly locationLabel?: string;
  readonly templateId: string;
  readonly templateTitle?: string;
  readonly templateVersion?: number;
  readonly schedId?: string;
  readonly inspectionDate: string;
  readonly technicianName: string;
  readonly signatureName: string;
  readonly result: InspectionResult;
  readonly signatureStatus: SignatureStatus;
  readonly failedItemsCount: number;
  readonly generalNotes?: string;
  readonly itemsSnapshot?: readonly InspectionResponseSnapshot[];
  readonly correctiveActionId?: string;
  readonly signedAtIso: string;
}

export type DocumentCategory =
  | 'manual'
  | 'schematic'
  | 'safety_procedure'
  | 'calibration_cert'
  | 'service_report'
  | 'warranty'
  | 'other';

export interface TechnicalDocumentRecord {
  readonly docId: string;
  readonly title: string;
  readonly category: DocumentCategory;
  readonly referenceCode?: string;
  readonly version: string;
  readonly documentDateIso: string;
  readonly description?: string;
  readonly linkedEquipmentIds?: readonly string[];
  readonly linkedContactId?: string;
  readonly supplierName?: string;
  readonly externalUrl?: string;
  readonly storageProvider: 'none' | 'r2_pending' | 'r2';
  readonly storageObjectKey?: string;
  readonly fileName?: string;
  readonly mimeType?: string;
  readonly fileSizeBytes?: number;
  readonly isArchived?: boolean;
  readonly archivedAtIso?: string;
  readonly createdAtIso: string;
  readonly updatedAtIso: string;
  readonly isSyntheticDemo?: boolean;
}

export interface NotificationPreferences {
  readonly overdueMaintenanceAlerts: boolean;
  readonly inspectionDeficiencyAlerts: boolean;
  readonly certificateExpiryAlerts: boolean;
  readonly returnToServiceNotifications: boolean;
}

export interface GlobalSearchResultGroup {
  readonly equipment: readonly EquipmentRecord[];
  readonly knowledge: readonly KnowledgePreview[];
  readonly contacts: readonly ContactPreview[];
  readonly documents?: readonly TechnicalDocumentRecord[];
}

export interface DashboardSummary {
  readonly todayTasksCount: number;
  readonly weekTasksCount: number;
  readonly monthTasksCount: number;
  readonly activeEquipmentCount: number;
  readonly activeUnitsTotal: number;
  readonly signedInspectionsCount: number;
  readonly certAttentionCount: number;
  readonly upcomingInspections: readonly UpcomingInspectionPreview[];
  readonly operationalAlerts: readonly OperationalAlert[];
}

export interface EquipmentDetailSummary {
  readonly equipment: EquipmentRecord;
  readonly schedules: readonly MaintenanceScheduleRecord[];
  readonly signedInspections: readonly SignedInspectionLogEntry[];
  readonly correctiveActions: readonly CorrectiveActionRecord[];
  readonly returnToServiceLog: readonly ReturnToServiceRecord[];
  readonly knowledgeEntries: readonly KnowledgeEntry[];
  readonly contacts: readonly ContactPreview[];
}

