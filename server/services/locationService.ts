import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {ManagedLocationFormValues} from '../../shared/schemas/equipment';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1LocationRepository} from '../repositories/locationRepository';
import {normalizeOptionalText} from '../repositories/normalize';
import type {LocationDto, PaginatedResult} from '../repositories/types';

export interface LocationQueryInput {
  readonly page: number;
  readonly pageSize: number;
  readonly q?: string;
  readonly building?: string;
  readonly unitId?: string;
  readonly includeInactive?: boolean;
}

export class LocationService {
  constructor(private readonly repository: D1LocationRepository) {}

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

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: ManagedLocationFormValues,
    requestedUnitId?: string,
  ): Promise<LocationDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const floor = normalizeOptionalText(input.floor);
    const room = normalizeOptionalText(input.room);
    const duplicate = await this.repository.findBySignature(
      unitId,
      input.building,
      input.department,
      floor,
      room,
    );
    if (duplicate) {
      throw new ApiError(409, 'CONFLICT', 'מיקום זהה (מבנה, מחלקה, קומה וחדר) כבר קיים ביחידה.');
    }
    const locationId = `loc-${crypto.randomUUID().slice(0, 8)}`;
    return this.repository.createWithAudit(
      {
        locationId,
        unitId,
        building: input.building,
        department: input.department,
        floor: input.floor,
        room: input.room,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'location:create',
        resourceType: 'location',
        resourceId: locationId,
        outcome: 'success',
        metadata: {unitId, building: input.building, department: input.department},
      },
    );
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    locationId: string,
    input: ManagedLocationFormValues,
    requestedUnitId?: string,
  ): Promise<LocationDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findById(unitId, locationId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'המיקום המבוקש לא נמצא.');
    }
    const duplicate = await this.repository.findBySignature(
      unitId,
      input.building,
      input.department,
      normalizeOptionalText(input.floor),
      normalizeOptionalText(input.room),
    );
    if (duplicate && duplicate.locationId !== locationId) {
      throw new ApiError(409, 'CONFLICT', 'מיקום זהה (מבנה, מחלקה, קומה וחדר) כבר קיים ביחידה.');
    }
    const updated = await this.repository.updateWithAudit(
      {
        unitId,
        locationId,
        building: input.building,
        department: input.department,
        floor: input.floor,
        room: input.room,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'location:update',
        resourceType: 'location',
        resourceId: locationId,
        outcome: 'success',
        metadata: {unitId, building: input.building, department: input.department},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'המיקום המבוקש לא נמצא.');
    }
    return updated;
  }

  async setArchived(
    principal: AuthenticatedPrincipal,
    requestId: string,
    locationId: string,
    isArchived: boolean,
    requestedUnitId?: string,
  ): Promise<LocationDto> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findById(unitId, locationId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'המיקום המבוקש לא נמצא.');
    }
    const updated = await this.repository.setArchivedWithAudit(
      {unitId, locationId, isArchived, nowIso: getNow().toISOString()},
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: isArchived ? 'location:archive' : 'location:restore',
        resourceType: 'location',
        resourceId: locationId,
        outcome: 'success',
        metadata: {unitId, isArchived},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'המיקום המבוקש לא נמצא.');
    }
    return updated;
  }
}
