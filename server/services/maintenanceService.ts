import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {MaintenanceScheduleFormValues} from '../../shared/schemas/maintenance';
import type {MaintenanceScheduleRecord} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1MaintenanceRepository} from '../repositories/maintenanceRepository';

export class MaintenanceService {
  constructor(private readonly repository: D1MaintenanceRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    options?: {readonly unitId?: string; readonly includeArchived?: boolean},
  ): Promise<readonly MaintenanceScheduleRecord[]> {
    const unitId = resolveScopedUnitId(principal, options?.unitId);
    return this.repository.list(unitId, options?.includeArchived ?? false);
  }

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: MaintenanceScheduleFormValues,
    requestedUnitId?: string,
  ): Promise<MaintenanceScheduleRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const eqRow = await this.repository.findEquipmentInUnit(unitId, input.eqId);
    if (!eqRow || !eqRow.isActive || eqRow.status === 'archived') {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד הפעילה ${input.eqId} לא נמצאה ביחידה.`);
    }
    const schedId = `sch-${crypto.randomUUID().slice(0, 8)}`;
    return this.repository.createWithAudit(
      {
        schedId,
        unitId,
        eqId: input.eqId,
        title: input.title,
        frequency: input.frequency,
        policy: input.policy,
        isExternalVendor: input.isExternalVendor,
        anchorIso: input.anchorIso,
        nextDueIso: input.nextDueIso,
        templateNote: input.templateNote,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'schedule:create',
        resourceType: 'maintenance_schedule',
        resourceId: schedId,
        outcome: 'success',
        metadata: {unitId, eqId: input.eqId, frequency: input.frequency, policy: input.policy},
      },
    );
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    schedId: string,
    input: MaintenanceScheduleFormValues,
    requestedUnitId?: string,
  ): Promise<MaintenanceScheduleRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findById(unitId, schedId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'תזמון התחזוקה המבוקש לא נמצא.');
    }
    const eqRow = await this.repository.findEquipmentInUnit(unitId, input.eqId);
    if (!eqRow || !eqRow.isActive || eqRow.status === 'archived') {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד הפעילה ${input.eqId} לא נמצאה ביחידה.`);
    }
    const prevCount =
      current.eqId !== input.eqId && !current.isArchived
        ? Math.max(0, (await this.repository.countActiveForEquipment(unitId, current.eqId)) - 1)
        : 1;
    const updated = await this.repository.updateWithAudit(
      {
        unitId,
        schedId,
        eqId: input.eqId,
        previousEqId: current.eqId,
        previousEqRemainingActive: prevCount,
        title: input.title,
        frequency: input.frequency,
        policy: input.policy,
        isExternalVendor: input.isExternalVendor,
        anchorIso: input.anchorIso,
        nextDueIso: input.nextDueIso,
        templateNote: input.templateNote,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'schedule:update',
        resourceType: 'maintenance_schedule',
        resourceId: schedId,
        outcome: 'success',
        metadata: {unitId, eqId: input.eqId, frequency: input.frequency, policy: input.policy},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'תזמון התחזוקה המבוקש לא נמצא.');
    }
    return updated;
  }

  async setArchived(
    principal: AuthenticatedPrincipal,
    requestId: string,
    schedId: string,
    isArchived: boolean,
    requestedUnitId?: string,
  ): Promise<MaintenanceScheduleRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findById(unitId, schedId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'תזמון התחזוקה המבוקש לא נמצא.');
    }
    const currentActiveCount = await this.repository.countActiveForEquipment(unitId, current.eqId);
    const activeAfter = isArchived
      ? current.isArchived
        ? currentActiveCount > 0
        : currentActiveCount - 1 > 0
      : true;

    const updated = await this.repository.setArchivedWithAudit(
      {
        unitId,
        schedId,
        eqId: current.eqId,
        isArchived,
        equipmentHasActiveAfter: activeAfter,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: isArchived ? 'schedule:archive' : 'schedule:restore',
        resourceType: 'maintenance_schedule',
        resourceId: schedId,
        outcome: 'success',
        metadata: {unitId, eqId: current.eqId, isArchived},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'תזמון התחזוקה המבוקש לא נמצא.');
    }
    return updated;
  }
}
