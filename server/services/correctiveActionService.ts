import {getNow} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {
  CorrectiveActionRecord,
  CorrectiveActionStatus,
  ReturnToServiceRecord,
} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {AuditService} from './auditService';
import {D1CorrectiveActionRepository} from '../repositories/correctiveActionRepository';

export class CorrectiveActionService {
  constructor(
    private readonly repository: D1CorrectiveActionRepository,
    private readonly audit: AuditService,
  ) {}

  async list(
    principal: AuthenticatedPrincipal,
    requestedUnitId?: string,
  ): Promise<readonly CorrectiveActionRecord[]> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    return this.repository.list(unitId);
  }

  async create(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: {
      readonly eqId: string;
      readonly title: string;
      readonly description: string;
      readonly severity: 'high' | 'medium' | 'low';
      readonly dueIso: string;
      readonly assigneeName?: string;
      readonly setEquipmentStatus?: 'unchanged' | 'maintenance' | 'down';
    },
    requestedUnitId?: string,
  ): Promise<CorrectiveActionRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const eqCtx = await this.repository.findEquipmentContext(unitId, input.eqId);
    if (!eqCtx || !eqCtx.isActive || eqCtx.status === 'archived') {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד הפעילה ${input.eqId} לא נמצאה ביחידה.`);
    }

    const actionId = `CA-${crypto.randomUUID().slice(0, 8)}`;
    const alertId = `AL-${crypto.randomUUID().slice(0, 8)}`;
    return this.repository.createWithAudit(
      {
        actionId,
        alertId,
        unitId,
        eqId: eqCtx.eqId,
        title: input.title,
        description: input.description,
        severity: input.severity,
        dueIso: input.dueIso,
        reportedByUserId: principal.userId,
        actorRole: principal.role,
        assigneeName: input.assigneeName?.trim() || principal.fullName,
        setEquipmentStatus: input.setEquipmentStatus,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'corrective_action:create',
        resourceType: 'corrective_action',
        resourceId: actionId,
        outcome: 'success',
        metadata: {
          unitId,
          eqId: eqCtx.eqId,
          severity: input.severity,
          setEquipmentStatus: input.setEquipmentStatus ?? 'unchanged',
        },
      },
    );
  }

  async update(
    principal: AuthenticatedPrincipal,
    requestId: string,
    actionId: string,
    patch: {
      readonly title?: string;
      readonly description?: string;
      readonly severity?: 'high' | 'medium' | 'low';
      readonly assigneeName?: string;
      readonly dueIso?: string;
      readonly resolutionNotes?: string;
      readonly status?: Exclude<CorrectiveActionStatus, 'closed'>;
      readonly note?: string;
    },
    requestedUnitId?: string,
  ): Promise<CorrectiveActionRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findById(unitId, actionId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'הפעולה המתקנת לא נמצאה.');
    }
    if (current.status === 'closed') {
      throw new ApiError(409, 'CONFLICT', 'לא ניתן לערוך פעולה מתקנת שכבר נסגרה ואושרה.');
    }

    const updated = await this.repository.updateWithAudit(
      {
        unitId,
        actionId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        patch,
        historyLabel: patch.status ? `עדכון סטטוס ל־${patch.status}` : 'עדכון פרטי פעולה מתקנת',
        historyNote: patch.note ?? patch.resolutionNotes,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'corrective_action:update',
        resourceType: 'corrective_action',
        resourceId: actionId,
        outcome: 'success',
        metadata: {unitId, status: patch.status ?? current.status},
      },
    );
    if (!updated) {
      throw new ApiError(404, 'NOT_FOUND', 'הפעולה המתקנת לא נמצאה.');
    }
    return updated;
  }

  async close(
    principal: AuthenticatedPrincipal,
    requestId: string,
    actionId: string,
    closureNote: string,
    requestedUnitId?: string,
  ): Promise<CorrectiveActionRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const current = await this.repository.findById(unitId, actionId);
    if (!current) {
      throw new ApiError(404, 'NOT_FOUND', 'הפעולה המתקנת לא נמצאה.');
    }
    if (current.status === 'closed') {
      throw new ApiError(409, 'CONFLICT', 'הפעולה המתקנת כבר סגורה.');
    }
    const closed = await this.repository.closeWithAudit(
      {
        unitId,
        actionId,
        actorUserId: principal.userId,
        actorRole: principal.role,
        closureNote,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'corrective_action:close',
        resourceType: 'corrective_action',
        resourceId: actionId,
        outcome: 'success',
        metadata: {unitId, eqId: current.eqId},
      },
    );
    if (!closed) {
      throw new ApiError(404, 'NOT_FOUND', 'הפעולה המתקנת לא נמצאה.');
    }
    return closed;
  }

  async listReturnToService(
    principal: AuthenticatedPrincipal,
    requestedUnitId?: string,
  ): Promise<readonly ReturnToServiceRecord[]> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    return this.repository.listReturnToService(unitId);
  }

  async authorizeReturnToService(
    principal: AuthenticatedPrincipal,
    requestId: string,
    input: {readonly eqId: string; readonly reason: string},
    requestedUnitId?: string,
  ): Promise<ReturnToServiceRecord> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const eqCtx = await this.repository.findEquipmentContext(unitId, input.eqId);
    if (!eqCtx || !eqCtx.isActive || eqCtx.status === 'archived') {
      throw new ApiError(404, 'NOT_FOUND', `רשומת הציוד הפעילה ${input.eqId} לא נמצאה ביחידה.`);
    }

    if (eqCtx.status !== 'maintenance' && eqCtx.status !== 'down') {
      throw new ApiError(409, 'CONFLICT', 'הציוד כבר במצב פעיל ואינו נדרש להחזרה לשירות.');
    }

    const requiredPermission =
      eqCtx.status === 'down' ? 'return_from_down' : 'return_from_maintenance';

    if (!principal.permissions.includes(requiredPermission)) {
      await this.audit.record({
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: `permission:${requiredPermission}`,
        resourceType: 'equipment',
        resourceId: eqCtx.eqId,
        outcome: 'denied',
        metadata: {unitId, previousStatus: eqCtx.status},
      });
      throw new ApiError(
        403,
        'FORBIDDEN',
        eqCtx.status === 'down'
          ? 'החזרה לשירות ממצב מושבת דורשת אישור מנהל תחום או מנהל מערכת.'
          : 'אין הרשאה לבצע החזרה לשירות ממצב תחזוקה.',
      );
    }

    const rtsId = `RTS-${crypto.randomUUID().slice(0, 8)}`;
    return this.repository.returnToServiceAtomic(
      {
        rtsId,
        unitId,
        eqId: eqCtx.eqId,
        previousStatus: eqCtx.status,
        authorizedByUserId: principal.userId,
        authorizedByName: principal.fullName,
        authorizedRole: principal.role,
        reason: input.reason,
        nowIso: getNow().toISOString(),
      },
      {
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId,
        action: 'equipment:return_to_service',
        resourceType: 'equipment',
        resourceId: eqCtx.eqId,
        outcome: 'success',
        metadata: {unitId, rtsId, previousStatus: eqCtx.status, newStatus: 'active'},
      },
    );
  }
}
