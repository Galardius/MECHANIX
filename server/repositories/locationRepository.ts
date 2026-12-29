import {and, asc, count, eq, isNull, or, type SQL} from 'drizzle-orm';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, locations} from '../db/schema';
import {buildAuditLogInsertValues} from './auditRepository';
import {normalizeOptionalText} from './normalize';
import {likeContains} from './search';
import type {
  AuditLogInput,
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

  async findById(unitId: string, locationId: string): Promise<LocationDto | null> {
    const rows = await this.db
      .select()
      .from(locations)
      .where(and(eq(locations.unitId, unitId), eq(locations.locationId, locationId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async findBySignature(
    unitId: string,
    building: string,
    department: string,
    floor: string | null,
    room: string | null,
  ): Promise<LocationDto | null> {
    const rows = await this.db
      .select()
      .from(locations)
      .where(
        and(
          eq(locations.unitId, unitId),
          eq(locations.building, building.trim()),
          eq(locations.department, department.trim()),
          floor === null ? isNull(locations.floor) : eq(locations.floor, floor),
          room === null ? isNull(locations.room) : eq(locations.room, room),
        ),
      )
      .limit(1);
    return rows[0] ?? null;
  }

  async createWithAudit(
    input: {
      readonly locationId: string;
      readonly unitId: string;
      readonly building: string;
      readonly department: string;
      readonly floor?: string;
      readonly room?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<LocationDto> {
    const values = {
      locationId: input.locationId,
      unitId: input.unitId,
      building: input.building.trim(),
      department: input.department.trim(),
      floor: normalizeOptionalText(input.floor),
      room: normalizeOptionalText(input.room),
      isActive: true,
      createdAt: input.nowIso,
      updatedAt: input.nowIso,
    };
    await this.db.batch([
      this.db.insert(locations).values(values),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return values;
  }

  async updateWithAudit(
    input: {
      readonly unitId: string;
      readonly locationId: string;
      readonly building: string;
      readonly department: string;
      readonly floor?: string;
      readonly room?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<LocationDto | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(locations)
        .set({
          building: input.building.trim(),
          department: input.department.trim(),
          floor: normalizeOptionalText(input.floor),
          room: normalizeOptionalText(input.room),
          updatedAt: input.nowIso,
        })
        .where(and(eq(locations.unitId, input.unitId), eq(locations.locationId, input.locationId)))
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ?? null;
  }

  async setArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly locationId: string;
      readonly isArchived: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<LocationDto | null> {
    const [updated] = await this.db.batch([
      this.db
        .update(locations)
        .set({isActive: !input.isArchived, updatedAt: input.nowIso})
        .where(and(eq(locations.unitId, input.unitId), eq(locations.locationId, input.locationId)))
        .returning(),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return updated[0] ?? null;
  }
}
