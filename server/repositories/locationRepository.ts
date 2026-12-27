import {and, asc, count, eq, or, type SQL} from 'drizzle-orm';
import type {MechanixDatabase} from '../db/client';
import {locations} from '../db/schema';
import {likeContains} from './search';
import type {
  LocationDto,
  LocationListFilters,
  LocationRepository,
  PaginatedResult,
} from './types';

export class D1LocationRepository implements LocationRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async list(filters: LocationListFilters): Promise<PaginatedResult<LocationDto>> {
    const conditions: SQL[] = [eq(locations.unitId, filters.unitId)];

    if (!filters.includeInactive) {
      conditions.push(eq(locations.isActive, true));
    }
    if (filters.building) {
      conditions.push(eq(locations.building, filters.building));
    }
    if (filters.q) {
      const searchExpr = or(
        likeContains(locations.locationId, filters.q),
        likeContains(locations.building, filters.q),
        likeContains(locations.department, filters.q),
        likeContains(locations.room, filters.q),
      );
      if (searchExpr) {
        conditions.push(searchExpr);
      }
    }

    const whereClause = and(...conditions);
    const [{total}] = await this.db
      .select({total: count()})
      .from(locations)
      .where(whereClause);

    const offset = (filters.page - 1) * filters.pageSize;
    const rows = await this.db
      .select({
        locationId: locations.locationId,
        unitId: locations.unitId,
        building: locations.building,
        floor: locations.floor,
        department: locations.department,
        room: locations.room,
        isActive: locations.isActive,
        createdAt: locations.createdAt,
        updatedAt: locations.updatedAt,
      })
      .from(locations)
      .where(whereClause)
      .orderBy(asc(locations.building), asc(locations.department), asc(locations.locationId))
      .limit(filters.pageSize)
      .offset(offset);

    const totalNum = Number(total ?? 0);
    return {
      items: rows,
      total: totalNum,
      page: filters.page,
      pageSize: filters.pageSize,
      totalPages: Math.max(1, Math.ceil(totalNum / filters.pageSize)),
    };
  }
}
