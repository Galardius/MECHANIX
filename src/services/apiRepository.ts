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
import {catalogSummary, lookupCode} from '@shared/domain/equipmentCatalog';
import {ApiClientError, MechanixApiClient} from './apiClient';
import type {MechanixDataService} from './types';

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

  async getTasksByRange(_range: TaskTimeRange): Promise<readonly OperationalTask[]> {
    return notImplementedEndpoint('getTasksByRange');
  }

  async getUpcomingInspections(): Promise<readonly UpcomingInspectionPreview[]> {
    return notImplementedEndpoint('getUpcomingInspections');
  }

  async getOperationalAlerts(): Promise<readonly OperationalAlert[]> {
    return notImplementedEndpoint('getOperationalAlerts');
  }

  async getDemoInspectionTemplates(): Promise<readonly InspectionTemplate[]> {
    return notImplementedEndpoint('getDemoInspectionTemplates');
  }

  async getContactsPreview(): Promise<readonly ContactPreview[]> {
    return notImplementedEndpoint('getContactsPreview');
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
}
