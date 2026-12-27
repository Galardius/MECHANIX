import type {
  ContactPreview,
  DemoUser,
  DepartmentLocationSummary,
  EquipmentFamilySummary,
  EquipmentRecord,
  GlobalSearchResultGroup,
  InspectionTemplate,
  OperationalAlert,
  OperationalTask,
  TaskTimeRange,
  UpcomingInspectionPreview,
} from '@shared/types/domain';

/**
 * Clean service contract prepared for future Cloudflare Workers / Hono / D1 / R2 integration.
 * Current milestone provides an isolated, read-only/in-memory demonstration implementation.
 */
export interface MechanixDataService {
  getDemoUsers(): Promise<readonly DemoUser[]>;
  getEquipmentList(): Promise<readonly EquipmentRecord[]>;
  getEquipmentById(eqId: string): Promise<EquipmentRecord | null>;
  getEquipmentFamilies(): Promise<readonly EquipmentFamilySummary[]>;
  getDepartmentsSummary(): Promise<readonly DepartmentLocationSummary[]>;
  getTasksByRange(range: TaskTimeRange): Promise<readonly OperationalTask[]>;
  getUpcomingInspections(): Promise<readonly UpcomingInspectionPreview[]>;
  getOperationalAlerts(): Promise<readonly OperationalAlert[]>;
  getDemoInspectionTemplates(): Promise<readonly InspectionTemplate[]>;
  getContactsPreview(): Promise<readonly ContactPreview[]>;
  searchGlobal(query: string): Promise<GlobalSearchResultGroup>;
  findEquipmentByQrCode(code: string): Promise<readonly EquipmentRecord[]>;
}
