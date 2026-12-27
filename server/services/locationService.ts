import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import {resolveScopedUnitId} from '../middleware/auth';
import type {LocationDto, LocationRepository, PaginatedResult} from '../repositories/types';

export interface LocationQueryInput {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly building?: string;
  readonly unitId?: string;
  readonly includeInactive?: boolean;
}

export class LocationService {
  constructor(private readonly repository: LocationRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    query: LocationQueryInput,
  ): Promise<PaginatedResult<LocationDto>> {
    const unitId = resolveScopedUnitId(principal, query.unitId);
    return this.repository.list({
      unitId,
      q: query.q,
      building: query.building,
      includeInactive: query.includeInactive,
      page: query.page,
      pageSize: query.pageSize,
    });
  }
}
