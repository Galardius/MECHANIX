import {
  addCalendarMonthsIso,
  diffDaysIso,
  getCurrentYear,
  getTodayIso,
  isValidIsoDate,
} from './clock';
import {evaluateVendorCertificate, type CertificateEvaluation} from './vendorCertificates';
import type {
  CorrectiveActionRecord,
  EquipmentOperationalStatus,
  EquipmentRecord,
  MaintenanceScheduleRecord,
  SignedInspectionLogEntry,
  VendorCertificateRecord,
} from '../types/domain';

export interface ManagementReportFilter {
  readonly fromIso?: string;
  readonly toIso?: string;
  readonly department?: string; // 'all' or department name
  readonly eqId?: string; // 'all' or specific eqId
  readonly scheduleYear?: number;
  readonly scheduleMonth?: number; // 1..12
  readonly includeArchivedEquipment?: boolean;
}

export interface DepartmentInventoryRow {
  readonly department: string;
  readonly buildings: readonly string[];
  readonly recordCount: number;
  readonly physicalUnits: number;
  readonly activeRecords: number;
  readonly maintenanceRecords: number;
  readonly downRecords: number;
  readonly unscheduledRecords: number;
}

export interface FamilyInventoryRow {
  readonly family: string;
  readonly category: string;
  readonly recordCount: number;
  readonly physicalUnits: number;
  readonly groupRecordCount: number;
  readonly individualRecordCount: number;
}

export interface PhysicalVsRecordsSummary {
  readonly totalRecords: number;
  readonly totalPhysicalUnits: number;
  readonly individualRecords: number;
  readonly individualUnits: number;
  readonly groupRecords: number;
  readonly groupUnits: number;
  readonly unitToRecordDelta: number;
}

export interface ScheduledOccurrenceRow {
  readonly schedId: string;
  readonly eqId: string;
  readonly eqName: string;
  readonly department: string;
  readonly title: string;
  readonly frequency: MaintenanceScheduleRecord['frequency'];
  readonly policy: MaintenanceScheduleRecord['policy'];
  readonly isExternalVendor: boolean;
  readonly dueIso: string;
}

export interface AnnualScheduleMatrixRow {
  readonly schedId: string;
  readonly eqId: string;
  readonly eqName: string;
  readonly department: string;
  readonly title: string;
  readonly frequency: MaintenanceScheduleRecord['frequency'];
  readonly isExternalVendor: boolean;
  readonly months: readonly number[]; // 1..12 sorted
  readonly totalOccurrencesInYear: number;
}

export interface DueMaintenanceRow {
  readonly schedule: MaintenanceScheduleRecord;
  readonly daysDelta: number; // < 0 overdue, 0 today, > 0 upcoming
  readonly bucket: 'overdue' | 'due_soon' | 'upcoming';
}

export interface StatusBreakdownRow {
  readonly status: EquipmentOperationalStatus;
  readonly recordCount: number;
  readonly physicalUnits: number;
}

export interface CertificateReportRow {
  readonly certificate: VendorCertificateRecord;
  readonly evaluation: CertificateEvaluation;
}

export interface ManagementReportBundle {
  readonly generatedAtIso: string;
  readonly scheduleYear: number;
  readonly scheduleMonth: number;
  readonly alertWindowDays: number;
  readonly scopedEquipment: readonly EquipmentRecord[];
  readonly inventoryByDepartment: readonly DepartmentInventoryRow[];
  readonly inventoryByFamily: readonly FamilyInventoryRow[];
  readonly physicalVsRecords: PhysicalVsRecordsSummary;
  readonly monthlySchedule: readonly ScheduledOccurrenceRow[];
  readonly annualSchedule: readonly AnnualScheduleMatrixRow[];
  readonly annualMonthTotals: readonly number[]; // length 12
  readonly overdueMaintenance: readonly DueMaintenanceRow[];
  readonly upcomingMaintenance: readonly DueMaintenanceRow[];
  readonly completedInspections: readonly SignedInspectionLogEntry[];
  readonly inspectionsWithDeficiencies: readonly SignedInspectionLogEntry[];
  readonly openCorrectiveActions: readonly CorrectiveActionRecord[];
  readonly closedCorrectiveActions: readonly CorrectiveActionRecord[];
  readonly operationalStatusBreakdown: readonly StatusBreakdownRow[];
  readonly certificatesAll: readonly CertificateReportRow[];
  readonly certificatesApproachingOrExpired: readonly CertificateReportRow[];
}

function inDateRange(isoDate: string, fromIso?: string, toIso?: string): boolean {
  if (!isValidIsoDate(isoDate)) return false;
  if (fromIso && isValidIsoDate(fromIso) && isoDate < fromIso) return false;
  if (toIso && isValidIsoDate(toIso) && isoDate > toIso) return false;
  return true;
}

function getScheduleOccurrencesInYear(
  schedule: MaintenanceScheduleRecord,
  targetYear: number,
): readonly string[] {
  const yearStart = `${targetYear}-01-01`;
  const yearEnd = `${targetYear}-12-31`;
  const results = new Set<string>();

  if (schedule.frequency === 'exceptional') {
    if (schedule.nextDueIso >= yearStart && schedule.nextDueIso <= yearEnd) {
      results.add(schedule.nextDueIso);
    }
    return Array.from(results).sort();
  }

  const stepMonths =
    schedule.frequency === 'monthly' ? 1 : schedule.frequency === 'quarterly' ? 3 : 12;

  const baseAnchor =
    schedule.policy === 'fixed_calendar'
      ? isValidIsoDate(schedule.anchorIso)
        ? schedule.anchorIso
        : schedule.nextDueIso
      : schedule.nextDueIso;

  if (!isValidIsoDate(baseAnchor)) {
    return [];
  }

  // Project backward and forward across targetYear safely using calendar months
  const anchorYear = Number(baseAnchor.slice(0, 4));
  const yearDiff = targetYear - anchorYear;
  const startStep = Math.floor((yearDiff * 12) / stepMonths) - Math.ceil(12 / stepMonths) - 2;
  const endStep = startStep + Math.ceil(36 / stepMonths) + 4;

  for (let k = startStep; k <= endStep; k++) {
    const candidate = addCalendarMonthsIso(baseAnchor, k * stepMonths);
    if (candidate >= yearStart && candidate <= yearEnd) {
      results.add(candidate);
    }
  }

  return Array.from(results).sort();
}

/**
 * Builds all 11 management reports purely from existing operational records.
 * Never fabricates data or synthetic completion percentages.
 */
export function buildManagementReports(
  input: {
    readonly equipment: readonly EquipmentRecord[];
    readonly schedules: readonly MaintenanceScheduleRecord[];
    readonly inspections: readonly SignedInspectionLogEntry[];
    readonly correctiveActions: readonly CorrectiveActionRecord[];
    readonly certificates: readonly VendorCertificateRecord[];
    readonly alertWindowDays: number;
  },
  filter: ManagementReportFilter = {},
): ManagementReportBundle {
  const todayIso = getTodayIso();
  const defaultYear = getCurrentYear();
  const defaultMonth = Number(todayIso.slice(5, 7)) || 1;
  const scheduleYear = filter.scheduleYear ?? defaultYear;
  const scheduleMonth = Math.min(12, Math.max(1, filter.scheduleMonth ?? defaultMonth));
  const includeArchived = Boolean(filter.includeArchivedEquipment);

  const scopedEquipment = input.equipment.filter((eq) => {
    if (!includeArchived && eq.status === 'archived') return false;
    if (filter.department && filter.department !== 'all' && eq.location.department !== filter.department) {
      return false;
    }
    if (filter.eqId && filter.eqId !== 'all' && eq.eqId !== filter.eqId) {
      return false;
    }
    return true;
  });

  const scopedEqIds = new Set(scopedEquipment.map((eq) => eq.eqId));

  // 1. Equipment inventory by department
  const deptMap = new Map<
    string,
    {
      buildings: Set<string>;
      recordCount: number;
      physicalUnits: number;
      activeRecords: number;
      maintenanceRecords: number;
      downRecords: number;
      unscheduledRecords: number;
    }
  >();

  for (const eq of scopedEquipment) {
    const current = deptMap.get(eq.location.department) ?? {
      buildings: new Set<string>(),
      recordCount: 0,
      physicalUnits: 0,
      activeRecords: 0,
      maintenanceRecords: 0,
      downRecords: 0,
      unscheduledRecords: 0,
    };
    current.buildings.add(eq.location.building);
    current.recordCount += 1;
    current.physicalUnits += eq.quantity;
    if (eq.status === 'active') current.activeRecords += 1;
    if (eq.status === 'maintenance') current.maintenanceRecords += 1;
    if (eq.status === 'down') current.downRecords += 1;
    if (eq.isUnscheduled) current.unscheduledRecords += 1;
    deptMap.set(eq.location.department, current);
  }

  const inventoryByDepartment: DepartmentInventoryRow[] = Array.from(deptMap.entries())
    .map(([department, agg]) => ({
      department,
      buildings: Array.from(agg.buildings).sort((a, b) => a.localeCompare(b, 'he')),
      recordCount: agg.recordCount,
      physicalUnits: agg.physicalUnits,
      activeRecords: agg.activeRecords,
      maintenanceRecords: agg.maintenanceRecords,
      downRecords: agg.downRecords,
      unscheduledRecords: agg.unscheduledRecords,
    }))
    .sort((a, b) => a.department.localeCompare(b.department, 'he'));

  // 2. Equipment inventory by family
  const famMap = new Map<
    string,
    {
      family: string;
      category: string;
      recordCount: number;
      physicalUnits: number;
      groupRecordCount: number;
      individualRecordCount: number;
    }
  >();

  for (const eq of scopedEquipment) {
    const key = `${eq.category}::${eq.family}`;
    const current = famMap.get(key) ?? {
      family: eq.family,
      category: eq.category,
      recordCount: 0,
      physicalUnits: 0,
      groupRecordCount: 0,
      individualRecordCount: 0,
    };
    current.recordCount += 1;
    current.physicalUnits += eq.quantity;
    if (eq.recordKind === 'group') {
      current.groupRecordCount += 1;
    } else {
      current.individualRecordCount += 1;
    }
    famMap.set(key, current);
  }

  const inventoryByFamily: FamilyInventoryRow[] = Array.from(famMap.values()).sort((a, b) =>
    a.family.localeCompare(b.family, 'he'),
  );

  // 3. Physical quantities vs database record counts
  let individualRecords = 0;
  let individualUnits = 0;
  let groupRecords = 0;
  let groupUnits = 0;
  for (const eq of scopedEquipment) {
    if (eq.recordKind === 'group') {
      groupRecords += 1;
      groupUnits += eq.quantity;
    } else {
      individualRecords += 1;
      individualUnits += eq.quantity;
    }
  }
  const totalRecords = scopedEquipment.length;
  const totalPhysicalUnits = individualUnits + groupUnits;
  const physicalVsRecords: PhysicalVsRecordsSummary = {
    totalRecords,
    totalPhysicalUnits,
    individualRecords,
    individualUnits,
    groupRecords,
    groupUnits,
    unitToRecordDelta: totalPhysicalUnits - totalRecords,
  };

  // Active schedules belonging to scoped equipment
  const scopedSchedules = input.schedules.filter((s) => !s.isArchived && scopedEqIds.has(s.eqId));

  // 4 & 5. Monthly & Annual maintenance schedules
  const monthPrefix = `${scheduleYear}-${String(scheduleMonth).padStart(2, '0')}`;
  const monthlySchedule: ScheduledOccurrenceRow[] = [];
  const annualSchedule: AnnualScheduleMatrixRow[] = [];
  const annualMonthTotals = Array.from({length: 12}, () => 0);

  for (const sched of scopedSchedules) {
    const datesInYear = getScheduleOccurrencesInYear(sched, scheduleYear);
    const monthsSet = new Set<number>();

    for (const iso of datesInYear) {
      const m = Number(iso.slice(5, 7));
      if (m >= 1 && m <= 12) {
        monthsSet.add(m);
        annualMonthTotals[m - 1] += 1;
      }
      if (iso.startsWith(monthPrefix)) {
        monthlySchedule.push({
          schedId: sched.schedId,
          eqId: sched.eqId,
          eqName: sched.eqName,
          department: sched.department,
          title: sched.title,
          frequency: sched.frequency,
          policy: sched.policy,
          isExternalVendor: sched.isExternalVendor,
          dueIso: iso,
        });
      }
    }

    const months = Array.from(monthsSet).sort((a, b) => a - b);
    annualSchedule.push({
      schedId: sched.schedId,
      eqId: sched.eqId,
      eqName: sched.eqName,
      department: sched.department,
      title: sched.title,
      frequency: sched.frequency,
      isExternalVendor: sched.isExternalVendor,
      months,
      totalOccurrencesInYear: datesInYear.length,
    });
  }

  monthlySchedule.sort((a, b) => a.dueIso.localeCompare(b.dueIso));
  annualSchedule.sort((a, b) => a.eqName.localeCompare(b.eqName, 'he'));

  // 6. Upcoming and overdue maintenance
  const dueRows: DueMaintenanceRow[] = scopedSchedules
    .filter((s) =>
      filter.fromIso || filter.toIso
        ? inDateRange(s.nextDueIso, filter.fromIso, filter.toIso) || diffDaysIso(todayIso, s.nextDueIso) < 0
        : true,
    )
    .map((schedule) => {
      const daysDelta = diffDaysIso(todayIso, schedule.nextDueIso);
      const bucket: DueMaintenanceRow['bucket'] =
        daysDelta < 0 ? 'overdue' : daysDelta <= 14 ? 'due_soon' : 'upcoming';
      return {schedule, daysDelta, bucket};
    })
    .sort((a, b) => a.daysDelta - b.daysDelta);

  const overdueMaintenance = dueRows.filter((row) => row.daysDelta < 0);
  const upcomingMaintenance = dueRows.filter((row) => row.daysDelta >= 0);

  // 7 & 8. Completed inspections & inspections with deficiencies
  const completedInspections = input.inspections
    .filter(
      (insp) =>
        scopedEqIds.has(insp.eqId) && inDateRange(insp.inspectionDate, filter.fromIso, filter.toIso),
    )
    .sort((a, b) => b.inspectionDate.localeCompare(a.inspectionDate));

  const inspectionsWithDeficiencies = completedInspections.filter(
    (insp) => insp.result === 'passed_with_issues',
  );

  // 9. Open & closed corrective actions
  const scopedActions = input.correctiveActions
    .filter(
      (act) => scopedEqIds.has(act.eqId) && inDateRange(act.createdIso, filter.fromIso, filter.toIso),
    )
    .sort((a, b) => a.dueIso.localeCompare(b.dueIso));

  const openCorrectiveActions = scopedActions.filter((act) => act.status !== 'closed');
  const closedCorrectiveActions = scopedActions.filter((act) => act.status === 'closed');

  // 10. Equipment operational status breakdown (including archived if present in scoped set)
  const statuses: readonly EquipmentOperationalStatus[] = includeArchived
    ? ['active', 'maintenance', 'down', 'archived']
    : ['active', 'maintenance', 'down'];
  const operationalStatusBreakdown: StatusBreakdownRow[] = statuses.map((status) => {
    const items = scopedEquipment.filter((eq) => eq.status === status);
    return {
      status,
      recordCount: items.length,
      physicalUnits: items.reduce((sum, item) => sum + item.quantity, 0),
    };
  });

  // 11. Supplier certificates approaching expiration (scoped to selected equipment/department if linked)
  const activeCerts = input.certificates.filter((cert) => {
    if (cert.isArchived) return false;
    if (filter.eqId && filter.eqId !== 'all') {
      return Boolean(cert.linkedEquipmentIds?.includes(filter.eqId));
    }
    if (filter.department && filter.department !== 'all') {
      if (!cert.linkedEquipmentIds || cert.linkedEquipmentIds.length === 0) return true;
      return cert.linkedEquipmentIds.some((id) => scopedEqIds.has(id));
    }
    return true;
  });

  const certificatesAll: CertificateReportRow[] = activeCerts
    .map((certificate) => ({
      certificate,
      evaluation: evaluateVendorCertificate(certificate, input.alertWindowDays),
    }))
    .sort((a, b) => a.evaluation.daysUntilExpiry - b.evaluation.daysUntilExpiry);

  const certificatesApproachingOrExpired = certificatesAll.filter(
    (row) => row.evaluation.requiresAttention,
  );

  return {
    generatedAtIso: todayIso,
    scheduleYear,
    scheduleMonth,
    alertWindowDays: input.alertWindowDays,
    scopedEquipment,
    inventoryByDepartment,
    inventoryByFamily,
    physicalVsRecords,
    monthlySchedule,
    annualSchedule,
    annualMonthTotals,
    overdueMaintenance,
    upcomingMaintenance,
    completedInspections,
    inspectionsWithDeficiencies,
    openCorrectiveActions,
    closedCorrectiveActions,
    operationalStatusBreakdown,
    certificatesAll,
    certificatesApproachingOrExpired,
  };
}
