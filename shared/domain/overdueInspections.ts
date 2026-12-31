import {diffDaysIso} from './clock';
import type {MaintenanceScheduleRecord} from '../types/domain';

/**
 * A scheduled inspection whose due date has passed without a signed
 * inspection being filed. Signing an inspection advances the schedule's
 * `nextDueIso`, so an item disappears from this list on its own once the
 * inspection is signed and filed.
 */
export interface OverdueInspectionItem {
  readonly schedId: string;
  readonly eqId: string;
  readonly eqName: string;
  readonly locationLabel: string;
  readonly dueIso: string;
  readonly daysOverdue: number;
}

export function getOverdueInspections(
  schedules: readonly MaintenanceScheduleRecord[],
  todayIso: string,
): readonly OverdueInspectionItem[] {
  return schedules
    .filter((schedule) => !schedule.isArchived)
    .map((schedule) => ({
      schedId: schedule.schedId,
      eqId: schedule.eqId,
      eqName: schedule.eqName,
      locationLabel: [schedule.building, schedule.department]
        .filter((part) => part.trim().length > 0)
        .join(' · '),
      dueIso: schedule.nextDueIso,
      daysOverdue: diffDaysIso(schedule.nextDueIso, todayIso),
    }))
    .filter((item) => item.daysOverdue > 0)
    .sort((a, b) => b.daysOverdue - a.daysOverdue || a.eqId.localeCompare(b.eqId));
}
