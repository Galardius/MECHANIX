import {diffDaysIso, getNow, getTodayIso} from '../../shared/domain/clock';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import type {OperationalAlert, OperationalTask, TaskTimeRange} from '../../shared/types/domain';
import {ApiError} from '../errors';
import {resolveScopedUnitId} from '../middleware/auth';
import {D1AlertRepository} from '../repositories/alertRepository';
import {D1CorrectiveActionRepository} from '../repositories/correctiveActionRepository';
import {D1MaintenanceRepository} from '../repositories/maintenanceRepository';

function matchesTaskRange(dueIso: string, range: TaskTimeRange, todayIso: string): boolean {
  const diff = diffDaysIso(todayIso, dueIso);
  switch (range) {
    case 'today':
      return diff <= 0;
    case 'week':
      return diff <= 7;
    case 'month':
      return diff <= 31;
    case 'year':
      return diff <= 365;
  }
}

export class AlertService {
  constructor(private readonly repository: D1AlertRepository) {}

  async list(
    principal: AuthenticatedPrincipal,
    requestedUnitId?: string,
  ): Promise<readonly OperationalAlert[]> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    return this.repository.listUnresolvedForUser(unitId, principal.userId);
  }

  async markRead(
    principal: AuthenticatedPrincipal,
    alertId: string,
    requestedUnitId?: string,
  ): Promise<readonly OperationalAlert[]> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const exists = await this.repository.existsInUnit(unitId, alertId);
    if (!exists) {
      throw new ApiError(404, 'NOT_FOUND', 'ההתראה המבוקשת לא נמצאה.');
    }
    await this.repository.markRead(alertId, principal.userId, getNow().toISOString());
    return this.repository.listUnresolvedForUser(unitId, principal.userId);
  }

  async markAllRead(
    principal: AuthenticatedPrincipal,
    requestedUnitId?: string,
  ): Promise<void> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    await this.repository.markAllReadInUnit(unitId, principal.userId, getNow().toISOString());
  }
}

export class TaskService {
  constructor(
    private readonly maintenanceRepo: D1MaintenanceRepository,
    private readonly correctiveActionRepo: D1CorrectiveActionRepository,
  ) {}

  async listByRange(
    principal: AuthenticatedPrincipal,
    range: TaskTimeRange,
    requestedUnitId?: string,
  ): Promise<readonly OperationalTask[]> {
    const unitId = resolveScopedUnitId(principal, requestedUnitId);
    const todayIso = getTodayIso();

    const [schedules, actions] = await Promise.all([
      this.maintenanceRepo.list(unitId, false),
      this.correctiveActionRepo.list(unitId),
    ]);

    const activeActionTasks: OperationalTask[] = actions
      .filter((action) => action.status !== 'closed')
      .map((action) => ({
        taskId: action.actionId,
        title: action.title,
        eqId: action.eqId,
        eqName: action.eqName,
        locationLabel: action.locationLabel,
        dueIso: action.dueIso,
        status: action.status,
        assigneeName: action.assigneeName,
        source: 'corrective_action',
      }));

    const plannedTasks: OperationalTask[] = schedules.map((sched) => ({
      taskId: `PLAN-${sched.schedId}`,
      title: sched.title,
      eqId: sched.eqId,
      eqName: sched.eqName,
      locationLabel: [sched.building, sched.department].filter(Boolean).join(' · '),
      dueIso: sched.nextDueIso,
      status: 'open',
      frequency: sched.frequency,
      isExternalVendor: sched.isExternalVendor,
      assigneeName: sched.isExternalVendor ? 'גורם חוץ' : 'צוות פנימי',
      source: 'maintenance_plan',
    }));

    return [...activeActionTasks, ...plannedTasks]
      .filter((task) => matchesTaskRange(task.dueIso, range, todayIso))
      .sort((a, b) => a.dueIso.localeCompare(b.dueIso));
  }
}
