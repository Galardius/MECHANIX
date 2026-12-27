import {and, asc, count, eq, or, type SQL} from 'drizzle-orm';
import type {EquipmentOperationalStatus} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {equipment, equipmentCategories, locations} from '../db/schema';
import {likeContains} from './search';
import type {
  EquipmentDto,
  EquipmentListFilters,
  EquipmentRepository,
  PaginatedResult,
} from './types';

function mapRow(row: {
  eqId: string;
  unitId: string;
  categoryId: string;
  categoryName: string;
  locationId: string;
  name: string;
  family: string;
  recordKind: string;
  quantity: number;
  manufacturer: string | null;
  model: string | null;
  serialNumber: string | null;
  assetNumber: string | null;
  qrCode: string | null;
  status: string;
  isUnscheduled: boolean;
  unscheduledReason: string | null;
  isActive: boolean;
  building: string;
  floor: string | null;
  department: string;
  room: string | null;
  createdAt: string;
  updatedAt: string;
}): EquipmentDto {
  return {
    eqId: row.eqId,
    unitId: row.unitId,
    categoryId: row.categoryId,
    categoryName: row.categoryName,
    locationId: row.locationId,
    name: row.name,
    family: row.family,
    recordKind: row.recordKind === 'group' ? 'group' : 'individual',
    quantity: row.quantity,
    manufacturer: row.manufacturer,
    model: row.model,
    serialNumber: row.serialNumber,
    assetNumber: row.assetNumber,
    qrCode: row.qrCode,
    status: row.status as EquipmentOperationalStatus,
    isUnscheduled: row.isUnscheduled,
    unscheduledReason: row.unscheduledReason,
    isActive: row.isActive,
    location: {
      building: row.building,
      floor: row.floor,
      department: row.department,
      room: row.room,
    },
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export class D1EquipmentRepository implements EquipmentRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async list(filters: EquipmentListFilters): Promise<PaginatedResult<EquipmentDto>> {
    const conditions: SQL[] = [eq(equipment.unitId, filters.unitId)];

    if (!filters.includeInactive) {
      conditions.push(eq(equipment.isActive, true));
    }
    if (filters.categoryId) {
      conditions.push(eq(equipment.categoryId, filters.categoryId));
    }
    if (filters.locationId) {
      conditions.push(eq(equipment.locationId, filters.locationId));
    }
    if (filters.status) {
      conditions.push(eq(equipment.status, filters.status));
    }
    if (filters.q) {
      const searchExpr = or(
        likeContains(equipment.eqId, filters.q),
        likeContains(equipment.name, filters.q),
        likeContains(equipment.family, filters.q),
        likeContains(equipment.serialNumber, filters.q),
        likeContains(equipment.qrCode, filters.q),
        likeContains(equipment.assetNumber, filters.q),
      );
      if (searchExpr) {
        conditions.push(searchExpr);
      }
    }

    const whereClause = and(...conditions);
    const [{total}] = await this.db
      .select({total: count()})
      .from(equipment)
      .innerJoin(
        equipmentCategories,
        and(
          eq(equipment.categoryId, equipmentCategories.categoryId),
          eq(equipment.unitId, equipmentCategories.unitId),
        ),
      )
      .innerJoin(
        locations,
        and(
          eq(equipment.locationId, locations.locationId),
          eq(equipment.unitId, locations.unitId),
        ),
      )
      .where(whereClause);

    const offset = (filters.page - 1) * filters.pageSize;
    const rows = await this.db
      .select({
        eqId: equipment.eqId,
        unitId: equipment.unitId,
        categoryId: equipment.categoryId,
        categoryName: equipmentCategories.name,
        locationId: equipment.locationId,
        name: equipment.name,
        family: equipment.family,
        recordKind: equipment.recordKind,
        quantity: equipment.quantity,
        manufacturer: equipment.manufacturer,
        model: equipment.model,
        serialNumber: equipment.serialNumber,
        assetNumber: equipment.assetNumber,
        qrCode: equipment.qrCode,
        status: equipment.status,
        isUnscheduled: equipment.isUnscheduled,
        unscheduledReason: equipment.unscheduledReason,
        isActive: equipment.isActive,
        building: locations.building,
        floor: locations.floor,
        department: locations.department,
        room: locations.room,
        createdAt: equipment.createdAt,
        updatedAt: equipment.updatedAt,
      })
      .from(equipment)
      .innerJoin(
        equipmentCategories,
        and(
          eq(equipment.categoryId, equipmentCategories.categoryId),
          eq(equipment.unitId, equipmentCategories.unitId),
        ),
      )
      .innerJoin(
        locations,
        and(
          eq(equipment.locationId, locations.locationId),
          eq(equipment.unitId, locations.unitId),
        ),
      )
      .where(whereClause)
      .orderBy(asc(equipment.eqId))
      .limit(filters.pageSize)
      .offset(offset);

    const totalNum = Number(total ?? 0);
    return {
      items: rows.map(mapRow),
      total: totalNum,
      page: filters.page,
      pageSize: filters.pageSize,
      totalPages: Math.max(1, Math.ceil(totalNum / filters.pageSize)),
    };
  }

  async findById(unitId: string, eqId: string): Promise<EquipmentDto | null> {
    const rows = await this.db
      .select({
        eqId: equipment.eqId,
        unitId: equipment.unitId,
        categoryId: equipment.categoryId,
        categoryName: equipmentCategories.name,
        locationId: equipment.locationId,
        name: equipment.name,
        family: equipment.family,
        recordKind: equipment.recordKind,
        quantity: equipment.quantity,
        manufacturer: equipment.manufacturer,
        model: equipment.model,
        serialNumber: equipment.serialNumber,
        assetNumber: equipment.assetNumber,
        qrCode: equipment.qrCode,
        status: equipment.status,
        isUnscheduled: equipment.isUnscheduled,
        unscheduledReason: equipment.unscheduledReason,
        isActive: equipment.isActive,
        building: locations.building,
        floor: locations.floor,
        department: locations.department,
        room: locations.room,
        createdAt: equipment.createdAt,
        updatedAt: equipment.updatedAt,
      })
      .from(equipment)
      .innerJoin(
        equipmentCategories,
        and(
          eq(equipment.categoryId, equipmentCategories.categoryId),
          eq(equipment.unitId, equipmentCategories.unitId),
        ),
      )
      .innerJoin(
        locations,
        and(
          eq(equipment.locationId, locations.locationId),
          eq(equipment.unitId, locations.unitId),
        ),
      )
      .where(and(eq(equipment.unitId, unitId), eq(equipment.eqId, eqId)))
      .limit(1);

    return rows[0] ? mapRow(rows[0]) : null;
  }
}
