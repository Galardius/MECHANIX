import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {EquipmentOperationalStatus} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import type {EquipmentDto, EquipmentRepository, PaginatedResult} from '../repositories/types';

export interface EquipmentQueryInput {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly categoryId?: string;
  readonly locationId?: string;
  readonly status?: EquipmentOperationalStatus;
  readonly unitId?: string;
  readonly includeInactive?: boolean;
}

export class EquipmentService {
  constructor(private readonly repository: EquipmentRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    query: EquipmentQueryInput,
  ): Promise<PaginatedResult<EquipmentDto>> {
    const unitId = resolveScopedUnitId(principal, query.unitId);
    return this.repository.list({
      unitId,
      q: query.q,
      categoryId: query.categoryId,
      locationId: query.locationId,
      status: query.status,
      includeInactive: query.includeInactive,
      page: query.page,
      pageSize: query.pageSize,
    });
  }

  async getById(
    principal: AuthenticatedPrincipal,
    eqId: string,
    requestedUnitId?: string,
  ): Promise<EquipmentDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const record = await this.repository.findById(unitId, eqId);
    if (!record) {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד ${eqId} לא נמצאה.`);
    }
    return record;
  }
}
