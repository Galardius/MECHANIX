import {and, asc, count, eq} from 'drizzle-orm';
import type {
  MaintenanceFrequency,
  MaintenanceScheduleRecord,
  SchedulingPolicy,
} from '../../shared/types/domain';
import type {MechanixDatabase} from '../db/client';
import {auditLogs, equipment, locations, maintenanceSchedules} from '../db/schema';
import {buildAuditLogInsertValues} from './auditRepository';
import {normalizeOptionalText} from './normalize';
import type {AuditLogInput} from './types';

function mapScheduleRow(row: {
  schedId: string;
  eqId: string;
  eqName: string;
  department: string;
  building: string;
  title: string;
  frequency: string;
  policy: string;
  isExternalVendor: boolean;
  anchorIso: string;
  nextDueIso: string;
  lastCompletedIso: string | null;
  templateNote: string | null;
  isArchived: boolean;
  updatedAt: string;
}): MaintenanceScheduleRecord {
  return {
    schedId: row.schedId,
    eqId: row.eqId,
    eqName: row.eqName,
    department: row.department,
    building: row.building,
    title: row.title,
    frequency: row.frequency as MaintenanceFrequency,
    policy: row.policy === 'floating' ? 'floating' : 'fixed_calendar',
    isExternalVendor: row.isExternalVendor,
    anchorIso: row.anchorIso,
    nextDueIso: row.nextDueIso,
    lastCompletedIso: row.lastCompletedIso ?? undefined,
    templateNote: row.templateNote ?? undefined,
    isArchived: row.isArchived,
    archivedAtIso: row.isArchived ? row.updatedAt : undefined,
  };
}

export class D1MaintenanceRepository {
  constructor(private readonly db: MechanixDatabase) {}

  async list(unitId: string, includeArchived = false): Promise<readonly MaintenanceScheduleRecord[]> {
    const conditions = [eq(maintenanceSchedules.unitId, unitId)];
    if (!includeArchived) {
      conditions.push(eq(maintenanceSchedules.isArchived, false));
    }
    const rows = await this.db
      .select({
        schedId: maintenanceSchedules.schedId,
        eqId: maintenanceSchedules.eqId,
        eqName: equipment.name,
        department: locations.department,
        building: locations.building,
        title: maintenanceSchedules.title,
        frequency: maintenanceSchedules.frequency,
        policy: maintenanceSchedules.policy,
        isExternalVendor: maintenanceSchedules.isExternalVendor,
        anchorIso: maintenanceSchedules.anchorIso,
        nextDueIso: maintenanceSchedules.nextDueIso,
        lastCompletedIso: maintenanceSchedules.lastCompletedIso,
        templateNote: maintenanceSchedules.templateNote,
        isArchived: maintenanceSchedules.isArchived,
        updatedAt: maintenanceSchedules.updatedAt,
      })
      .from(maintenanceSchedules)
      .innerJoin(
        equipment,
        and(
          eq(maintenanceSchedules.eqId, equipment.eqId),
          eq(maintenanceSchedules.unitId, equipment.unitId),
        ),
      )
      .innerJoin(
        locations,
        and(eq(equipment.locationId, locations.locationId), eq(equipment.unitId, locations.unitId)),
      )
      .where(and(...conditions))
      .orderBy(asc(maintenanceSchedules.nextDueIso), asc(maintenanceSchedules.schedId));

    return rows.map(mapScheduleRow);
  }

  async findById(unitId: string, schedId: string): Promise<MaintenanceScheduleRecord | null> {
    const rows = await this.db
      .select({
        schedId: maintenanceSchedules.schedId,
        eqId: maintenanceSchedules.eqId,
        eqName: equipment.name,
        department: locations.department,
        building: locations.building,
        title: maintenanceSchedules.title,
        frequency: maintenanceSchedules.frequency,
        policy: maintenanceSchedules.policy,
        isExternalVendor: maintenanceSchedules.isExternalVendor,
        anchorIso: maintenanceSchedules.anchorIso,
        nextDueIso: maintenanceSchedules.nextDueIso,
        lastCompletedIso: maintenanceSchedules.lastCompletedIso,
        templateNote: maintenanceSchedules.templateNote,
        isArchived: maintenanceSchedules.isArchived,
        updatedAt: maintenanceSchedules.updatedAt,
      })
      .from(maintenanceSchedules)
      .innerJoin(
        equipment,
        and(
          eq(maintenanceSchedules.eqId, equipment.eqId),
          eq(maintenanceSchedules.unitId, equipment.unitId),
        ),
      )
      .innerJoin(
        locations,
        and(eq(equipment.locationId, locations.locationId), eq(equipment.unitId, locations.unitId)),
      )
      .where(and(eq(maintenanceSchedules.unitId, unitId), eq(maintenanceSchedules.schedId, schedId)))
      .limit(1);

    return rows[0] ? mapScheduleRow(rows[0]) : null;
  }

  async findEquipmentInUnit(
    unitId: string,
    eqId: string,
  ): Promise<{eqId: string; status: string; isActive: boolean} | null> {
    const rows = await this.db
      .select({eqId: equipment.eqId, status: equipment.status, isActive: equipment.isActive})
      .from(equipment)
      .where(and(eq(equipment.unitId, unitId), eq(equipment.eqId, eqId)))
      .limit(1);
    return rows[0] ?? null;
  }

  async countActiveForEquipment(unitId: string, eqId: string): Promise<number> {
    const [{total}] = await this.db
      .select({total: count()})
      .from(maintenanceSchedules)
      .where(
        and(
          eq(maintenanceSchedules.unitId, unitId),
          eq(maintenanceSchedules.eqId, eqId),
          eq(maintenanceSchedules.isArchived, false),
        ),
      );
    return Number(total ?? 0);
  }

  async createWithAudit(
    input: {
      readonly schedId: string;
      readonly unitId: string;
      readonly eqId: string;
      readonly title: string;
      readonly frequency: MaintenanceFrequency;
      readonly policy: SchedulingPolicy;
      readonly isExternalVendor: boolean;
      readonly anchorIso: string;
      readonly nextDueIso: string;
      readonly templateNote?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<MaintenanceScheduleRecord> {
    await this.db.batch([
      this.db.insert(maintenanceSchedules).values({
        schedId: input.schedId,
        unitId: input.unitId,
        eqId: input.eqId,
        title: input.title.trim(),
        frequency: input.frequency,
        policy: input.policy,
        isExternalVendor: input.isExternalVendor,
        anchorIso: input.anchorIso,
        nextDueIso: input.nextDueIso,
        lastCompletedIso: null,
        templateNote: normalizeOptionalText(input.templateNote),
        isArchived: false,
        createdAt: input.nowIso,
        updatedAt: input.nowIso,
      }),
      this.db
        .update(equipment)
        .set({isUnscheduled: false, unscheduledReason: null, updatedAt: input.nowIso})
        .where(and(eq(equipment.unitId, input.unitId), eq(equipment.eqId, input.eqId))),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    const created = await this.findById(input.unitId, input.schedId);
    if (!created) {
      throw new Error('Failed to load created maintenance schedule');
    }
    return created;
  }

  async updateWithAudit(
    input: {
      readonly unitId: string;
      readonly schedId: string;
      readonly eqId: string;
      readonly previousEqId: string;
      readonly previousEqRemainingActive: number;
      readonly title: string;
      readonly frequency: MaintenanceFrequency;
      readonly policy: SchedulingPolicy;
      readonly isExternalVendor: boolean;
      readonly anchorIso: string;
      readonly nextDueIso: string;
      readonly templateNote?: string;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<MaintenanceScheduleRecord | null> {
    const statements = [
      this.db
        .update(maintenanceSchedules)
        .set({
          eqId: input.eqId,
          title: input.title.trim(),
          frequency: input.frequency,
          policy: input.policy,
          isExternalVendor: input.isExternalVendor,
          anchorIso: input.anchorIso,
          nextDueIso: input.nextDueIso,
          templateNote: normalizeOptionalText(input.templateNote),
          updatedAt: input.nowIso,
        })
        .where(
          and(
            eq(maintenanceSchedules.unitId, input.unitId),
            eq(maintenanceSchedules.schedId, input.schedId),
          ),
        ),
      this.db
        .update(equipment)
        .set({isUnscheduled: false, unscheduledReason: null, updatedAt: input.nowIso})
        .where(and(eq(equipment.unitId, input.unitId), eq(equipment.eqId, input.eqId))),
      ...(input.previousEqId !== input.eqId && input.previousEqRemainingActive === 0
        ? [
            this.db
              .update(equipment)
              .set({isUnscheduled: true, updatedAt: input.nowIso})
              .where(
                and(eq(equipment.unitId, input.unitId), eq(equipment.eqId, input.previousEqId)),
              ),
          ]
        : []),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ];
    await this.db.batch(statements as [typeof statements[0], ...typeof statements]);
    return this.findById(input.unitId, input.schedId);
  }

  async setArchivedWithAudit(
    input: {
      readonly unitId: string;
      readonly schedId: string;
      readonly eqId: string;
      readonly isArchived: boolean;
      readonly equipmentHasActiveAfter: boolean;
      readonly nowIso: string;
    },
    audit: AuditLogInput,
  ): Promise<MaintenanceScheduleRecord | null> {
    await this.db.batch([
      this.db
        .update(maintenanceSchedules)
        .set({isArchived: input.isArchived, updatedAt: input.nowIso})
        .where(
          and(
            eq(maintenanceSchedules.unitId, input.unitId),
            eq(maintenanceSchedules.schedId, input.schedId),
          ),
        ),
      this.db
        .update(equipment)
        .set({
          isUnscheduled: !input.equipmentHasActiveAfter,
          updatedAt: input.nowIso,
        })
        .where(and(eq(equipment.unitId, input.unitId), eq(equipment.eqId, input.eqId))),
      this.db.insert(auditLogs).values(buildAuditLogInsertValues(audit)),
    ]);
    return this.findById(input.unitId, input.schedId);
  }
}
