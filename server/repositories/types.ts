import type {EquipmentOperationalStatus} from '../../shared/types/domain';

export interface PaginatedResult<T> {
  readonly items: readonly T[];
  readonly total: number;
  readonly page: number;
  readonly pageSize: number;
  readonly totalPages: number;
}

export interface EquipmentListFilters {
  readonly unitId: string;
  readonly q?: string;
  readonly categoryId?: string;
  readonly locationId?: string;
  readonly status?: EquipmentOperationalStatus;
  readonly includeInactive?: boolean;
  readonly page: number;
  readonly pageSize: number;
}

export interface EquipmentDto {
  readonly eqId: string;
  readonly unitId: string;
  readonly categoryId: string;
  readonly categoryName: string;
  readonly locationId: string;
  readonly name: string;
  readonly family: string;
  readonly recordKind: 'individual' | 'group';
  readonly quantity: number;
  readonly manufacturer: string | null;
  readonly model: string | null;
  readonly serialNumber: string | null;
  readonly assetNumber: string | null;
  readonly qrCode: string | null;
  readonly status: EquipmentOperationalStatus;
  readonly isUnscheduled: boolean;
  readonly unscheduledReason: string | null;
  readonly serviceVendor?: string | null;
  readonly technicalSpec?: string | null;
  readonly coverageStatus?: string | null;
  readonly formCode?: string | null;
  readonly maintenancePolicy?: string | null;
  readonly notes?: string | null;
  readonly isActive: boolean;
  readonly location: {
    readonly building: string;
    readonly floor: string | null;
    readonly department: string;
    readonly room: string | null;
  };
  readonly createdAt: string;
  readonly updatedAt: string;
}

export interface LocationListFilters {
  readonly unitId: string;
  readonly q?: string;
  readonly building?: string;
  readonly includeInactive?: boolean;
  readonly page: number;
  readonly pageSize: number;
}

export interface LocationDto {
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

export interface AuditLogInput {
  readonly actorUserId: string | null;
  readonly actorUnitId: string | null;
  readonly requestId: string;
  readonly action: string;
  readonly resourceType: string;
  readonly resourceId?: string | null;
  readonly outcome: 'allowed' | 'denied' | 'success' | 'error';
  readonly metadata?: Record<string, unknown>;
}

export interface EquipmentRepository {
  list(filters: EquipmentListFilters): Promise<PaginatedResult<EquipmentDto>>;
  findById(unitId: string, eqId: string): Promise<EquipmentDto | null>;
}

export interface LocationRepository {
  list(filters: LocationListFilters): Promise<PaginatedResult<LocationDto>>;
}

export interface AuditRepository {
  append(entry: AuditLogInput): Promise<void>;
}
