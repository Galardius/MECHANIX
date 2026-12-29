import type {BatchItem} from 'drizzle-orm/batch';
import {and, asc, count, eq, isNull, or, type SQL} from 'drizzle-orm';
import {lookupCode} from '../../shared/domain/equipmentCatalog';
import type {EquipmentOperationalStatus, EquipmentRecord} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, equipment, equipmentCategories, equipmentMetadata, locations} from '../db/schema';
import {buildAuditLogInsertValues} from './auditRepository';
import {executeBatch, normalizeOptionalText} from './normalize';
import {likeContains} from './search';
import type {
  AuditLogInput,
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
  serviceVendor: string | null;
  technicalSpec: string | null;
  coverageStatus: string | null;
  formCode: string | null;
  maintenancePolicy: string | null;
  notes: string | null;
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
    serviceVendor: row.serviceVendor,
    technicalSpec: row.technicalSpec,
    coverageStatus: row.coverageStatus,
    formCode: row.formCode,
    maintenancePolicy: row.maintenancePolicy,
    notes: row.notes,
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

function dtoToLookupRecord(dto: EquipmentDto): EquipmentRecord {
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
    serviceVendor: dto.serviceVendor ?? undefined,
    technicalSpec: dto.technicalSpec ?? undefined,
    coverageStatus: dto.coverageStatus ?? undefined,
    formCode: dto.formCode ?? undefined,
    maintenancePolicy: dto.maintenancePolicy ?? undefined,
    notes: dto.notes ?? undefined,
    location: {
      building: dto.location.building,
      floor: dto.location.floor ?? undefined,
      department: dto.location.department,
      room: dto.location.room ?? undefined,
    },
  };
}

export interface EquipmentWriteData {
  readonly unitId: string;
  readonly eqId: string;
  readonly categoryId: string;
  readonly createCategory?: {readonly name: string; readonly defaultFamily: string | null};
  readonly locationId: string;
  readonly createLocation?: {
    readonly building: string;
    readonly department: string;
    readonly floor: string | null;
    readonly room: string | null;
  };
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
  readonly nowIso: string;
}

export class D1EquipmentRepository implements EquipmentRepository {
  constructor(private readonly db: MechanixDatabase) {}

  private baseSelect() {
    return this.db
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
        serviceVendor: equipmentMetadata.serviceVendor,
        technicalSpec: equipmentMetadata.technicalSpec,
        coverageStatus: equipmentMetadata.coverageStatus,
        formCode: equipmentMetadata.formCode,
        maintenancePolicy: equipmentMetadata.maintenancePolicy,
        notes: equipmentMetadata.notes,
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
      .leftJoin(
        equipmentMetadata,
        and(
          eq(equipment.eqId, equipmentMetadata.eqId),
          eq(equipment.unitId, equipmentMetadata.unitId),
        ),
      );
  }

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
        likeContains(equipment.manufacturer, filters.q),
        likeContains(equipment.model, filters.q),
        likeContains(equipment.serialNumber, filters.q),
        likeContains(equipment.qrCode, filters.q),
        likeContains(equipment.assetNumber, filters.q),
        likeContains(equipmentCategories.name, filters.q),
        likeContains(locations.department, filters.q),
        likeContains(locations.building, filters.q),
        likeContains(equipmentMetadata.serviceVendor, filters.q),
        likeContains(equipmentMetadata.notes, filters.q),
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
      .leftJoin(
        equipmentMetadata,
        and(
          eq(equipment.eqId, equipmentMetadata.eqId),
          eq(equipment.unitId, equipmentMetadata.unitId),
        ),
      )
      .where(whereClause);

    const offset = (filters.page - 1) * filters.pageSize;
    const rows = await this.baseSelect()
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
    const rows = await this.baseSelect()
      .where(and(eq(equipment.unitId, unitId), eq(equipment.eqId, eqId)))
      .limit(1);

    return rows[0] ? mapRow(rows[0]) : null;
  }

  /**
   * Server-side exact/partial QR lookup using shared lookupCode().
   * Exact matches take precedence over partial matches; zero matches return [].
   */
  async findByQrCode(unitId: string, code: string): Promise<readonly EquipmentDto[]> {
    const trimmed = code.trim();
    if (!trimmed) return [];

    const searchExpr = or(
      likeContains(equipment.eqId, trimmed),
      likeContains(equipment.qrCode, trimmed),
      likeContains(equipment.serialNumber, trimmed),
      likeContains(equipment.assetNumber, trimmed),
    );
    if (!searchExpr) return [];

    const rows = await this.baseSelect()
      .where(and(eq(equipment.unitId, unitId), eq(equipment.isActive, true), searchExpr))
      .orderBy(asc(equipment.eqId));

    const dtos = rows.map(mapRow);
    const matchedIds = new Set(lookupCode(dtos.map(dtoToLookupRecord), trimmed).map((r) => r.eqId));
    return dtos.filter((dto) => matchedIds.has(dto.eqId));
  }

  async findIdentifierConflicts(
    unitId: string,
    identifiers: {
      readonly qrCode: string | null;
      readonly serialNumber: string | null;
      readonly assetNumber: string | null;
    },
    excludeEqId?: string,
  ): Promise<'qrCode' | 'serialNumber' | 'assetNumber' | null> {
    const checks: Array<['qrCode' | 'serialNumber' | 'assetNumber', SQL]> = [];
    if (identifiers.qrCode) {
      checks.push(['qrCode', eq(equipment.qrCode, identifiers.qrCode)]);
    }
    if (identifiers.serialNumber) {
      checks.push(['serialNumber', eq(equipment.serialNumber, identifiers.serialNumber)]);
    }
    if (identifiers.assetNumber) {
      checks.push(['assetNumber', eq(equipment.assetNumber, identifiers.assetNumber)]);
    }
    for (const [field, condition] of checks) {
      const rows = await this.db
        .select({eqId: equipment.eqId})
        .from(equipment)
        .where(and(eq(equipment.unitId, unitId), condition))
        .limit(2);
      if (rows.some((r) => r.eqId !== excludeEqId)) {
        return field;
      }
    }
    return null;
  }

  async resolveCategoryIdByName(unitId: string, name: string): Promise<string | null> {
    const rows = await this.db
      .select({categoryId: equipmentCategories.categoryId})
      .from(equipmentCategories)
      .where(and(eq(equipmentCategories.unitId, unitId), eq(equipmentCategories.name, name.trim())))
      .limit(1);
    return rows[0]?.categoryId ?? null;
  }

  async findCategoryById(unitId: string, categoryId: string): Promise<boolean> {
    const rows = await this.db
      .select({categoryId: equipmentCategories.categoryId})
      .from(equipmentCategories)
      .where(
        and(eq(equipmentCategories.unitId, unitId), eq(equipmentCategories.categoryId, categoryId)),
      )
      .limit(1);
    return rows.length > 0;
  }

  async resolveLocationIdBySignature(
    unitId: string,
    building: string,
    department: string,
    floor: string | null,
    room: string | null,
  ): Promise<string | null> {
    const rows = await this.db
      .select({locationId: locations.locationId})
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
    return rows[0]?.locationId ?? null;
  }

  async findLocationById(unitId: string, locationId: string): Promise<boolean> {
    const rows = await this.db
      .select({locationId: locations.locationId})
      .from(locations)
      .where(and(eq(locations.unitId, unitId), eq(locations.locationId, locationId)))
      .limit(1);
    return rows.length > 0;
  }

  async createWithAudit(data: EquipmentWriteData, audit: AuditLogInput): Promise<EquipmentDto> {
    const batchOps: BatchItem<'sqlite'>[] = [];
    if (data.createCategory) {
      batchOps.push(
        this.db.insert(equipmentCategories).values({
          categoryId: data.categoryId,
          unitId: data.unitId,
          name: data.createCategory.name.trim(),
          description: normalizeOptionalText(data.createCategory.defaultFamily),
          isActive: true,
          createdAt: data.nowIso,
          updatedAt: data.nowIso,
        }),
      );
    }
    if (data.createLocation) {
      batchOps.push(
        this.db.insert(locations).values({
          locationId: data.locationId,
          unitId: data.unitId,
          building: data.createLocation.building.trim(),
          department: data.createLocation.department.trim(),
          floor: normalizeOptionalText(data.createLocation.floor),
          room: normalizeOptionalText(data.createLocation.room),
          isActive: true,
          createdAt: data.nowIso,
          updatedAt: data.nowIso,
        }),
      );
    }
    batchOps.push(
      this.db.insert(equipment).values({
        eqId: data.eqId,
        unitId: data.unitId,
        categoryId: data.categoryId,
        locationId: data.locationId,
        name: data.name.trim(),
        family: data.family.trim(),
        recordKind: data.recordKind,
        quantity: data.quantity,
        manufacturer: data.manufacturer,
        model: data.model,
        serialNumber: data.serialNumber,
        assetNumber: data.assetNumber,
        qrCode: data.qrCode,
        status: data.status,
        isUnscheduled: data.isUnscheduled,
        unscheduledReason: data.unscheduledReason,
        isActive: data.status !== 'archived',
        createdAt: data.nowIso,
        updatedAt: data.nowIso,
      }),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    );
    await executeBatch(this.db, batchOps);
    const created = await this.findById(data.unitId, data.eqId);
    if (!created) {
      throw new Error('Failed to load created equipment record');
    }
    return created;
  }

  async updateWithAudit(
    targetEqId: string,
    data: EquipmentWriteData,
    audit: AuditLogInput,
  ): Promise<EquipmentDto | null> {
    const batchOps: BatchItem<'sqlite'>[] = [];
    if (data.createCategory) {
      batchOps.push(
        this.db.insert(equipmentCategories).values({
          categoryId: data.categoryId,
          unitId: data.unitId,
          name: data.createCategory.name.trim(),
          description: normalizeOptionalText(data.createCategory.defaultFamily),
          isActive: true,
          createdAt: data.nowIso,
          updatedAt: data.nowIso,
        }),
      );
    }
    if (data.createLocation) {
      batchOps.push(
        this.db.insert(locations).values({
          locationId: data.locationId,
          unitId: data.unitId,
          building: data.createLocation.building.trim(),
          department: data.createLocation.department.trim(),
          floor: normalizeOptionalText(data.createLocation.floor),
          room: normalizeOptionalText(data.createLocation.room),
          isActive: true,
          createdAt: data.nowIso,
          updatedAt: data.nowIso,
        }),
      );
    }
    batchOps.push(
      this.db
        .update(equipment)
        .set({
          categoryId: data.categoryId,
          locationId: data.locationId,
          name: data.name.trim(),
          family: data.family.trim(),
          recordKind: data.recordKind,
          quantity: data.quantity,
          manufacturer: data.manufacturer,
          model: data.model,
          serialNumber: data.serialNumber,
          assetNumber: data.assetNumber,
          qrCode: data.qrCode,
          status: data.status,
          isUnscheduled: data.isUnscheduled,
          unscheduledReason: data.unscheduledReason,
          isActive: data.status !== 'archived',
          updatedAt: data.nowIso,
        })
        .where(and(eq(equipment.unitId, data.unitId), eq(equipment.eqId, targetEqId))),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    );
    await executeBatch(this.db, batchOps);
    return this.findById(data.unitId, targetEqId);
  }

  async setArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly eqId: string;
      readonly status: EquipmentOperationalStatus;
      readonly isActive: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<EquipmentDto | null> {
    await this.db.batch([
      this.db
        .update(equipment)
        .set({
          status: input.status,
          isActive: input.isActive,
          updatedAt: input.nowIso,
        })
        .where(and(eq(equipment.unitId, input.unitId), eq(equipment.eqId, input.eqId))),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return this.findById(input.unitId, input.eqId);
  }
}
