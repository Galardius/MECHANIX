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
  readonly isDemoAccount: true;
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
  readonly isSyntheticDemo?: boolean;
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
  readonly label: string;
  readonly isMandatory: boolean;
  readonly isCritical: boolean;
}

export interface InspectionTemplate {
  readonly templateId: string;
  readonly title: string;
  readonly model: InspectionModel;
  readonly requireNaJustification: boolean;
  readonly mandatoryItemIndices: readonly number[];
  readonly criticalItemIndices: readonly number[];
  readonly items: readonly InspectionTemplateItem[];
  readonly isDemoTemplate: true;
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

export interface ContactPreview {
  readonly contactId: string;
  readonly name: string;
  readonly roleTitle: string;
  readonly departmentOrVendor: string;
  readonly phone: string;
  readonly kind: 'department' | 'vendor';
}

export interface KnowledgePreview {
  readonly docId: string;
  readonly code: string;
  readonly title: string;
  readonly relatedModel?: string;
  readonly partsNote?: string;
  readonly kind: 'fault' | 'guide';
}

export interface GlobalSearchResultGroup {
  readonly equipment: readonly EquipmentRecord[];
  readonly knowledge: readonly KnowledgePreview[];
  readonly contacts: readonly ContactPreview[];
}
