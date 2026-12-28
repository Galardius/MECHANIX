import {
  addCalendarDaysIso,
  addCalendarMonthsIso,
  buildIsoDate,
  diffDaysIso,
  getDaysInMonthIso,
  getWeekdayIndexIso,
  isValidIsoDate,
} from './clock';
import type {MaintenanceFrequency, MaintenanceScheduleRecord, SchedulingPolicy} from '../types/domain';

const FREQUENCY_MONTH_STEP: Record<MaintenanceFrequency, number | null> = {
  monthly: 1,
  quarterly: 3,
  annual: 12,
  exceptional: null,
};

/**
 * Calculates the next due ISO date using true calendar months (never fixed 30-day leaps).
 * - fixed_calendar (default): advances from anchor/due date so overdue execution never shifts the fixed anchor.
 * - floating: advances from actual completion date.
 */
export function computeNextDueIso(
  frequency: MaintenanceFrequency,
  policy: SchedulingPolicy,
  anchorOrDueIso: string,
  completedIso: string,
): string | null {
  const months = FREQUENCY_MONTH_STEP[frequency];
  if (months === null) {
    return null;
  }
  const baseIso = policy === 'floating' ? completedIso : anchorOrDueIso;
  if (!isValidIsoDate(baseIso)) {
    return null;
  }
  let next = addCalendarMonthsIso(baseIso, months);
  if (policy === 'fixed_calendar') {
    // Advance in calendar steps from fixed anchor until strictly after the anchor's prior occurrence
    // while keeping the fixed calendar day/month cadence intact.
    let guard = 0;
    while (diffDaysIso(anchorOrDueIso, next) <= 0 && guard < 24) {
      next = addCalendarMonthsIso(next, months);
      guard += 1;
    }
  }
  return next;
}

/**
 * Projects all exact ISO dates (YYYY-MM-DD) inside `year` where a schedule has a planned occurrence.
 * Uses true calendar month additions via shared/domain/clock.ts.
 */
export function projectScheduleDatesForYear(
  schedule: Pick<MaintenanceScheduleRecord, 'frequency' | 'anchorIso' | 'nextDueIso'>,
  year: number,
): readonly string[] {
  const step = FREQUENCY_MONTH_STEP[schedule.frequency];
  const dates = new Set<string>();

  if (step === null) {
    if (isValidIsoDate(schedule.nextDueIso) && Number(schedule.nextDueIso.slice(0, 4)) === year) {
      dates.add(schedule.nextDueIso);
    }
    return Array.from(dates).sort();
  }

  const seedIso = isValidIsoDate(schedule.anchorIso)
    ? schedule.anchorIso
    : isValidIsoDate(schedule.nextDueIso)
      ? schedule.nextDueIso
      : null;
  if (!seedIso) {
    return [];
  }

  let cursor = seedIso;
  let guard = 0;
  while (Number(cursor.slice(0, 4)) > year && guard < 120) {
    cursor = addCalendarMonthsIso(cursor, -step);
    guard += 1;
  }
  while (Number(cursor.slice(0, 4)) < year && guard < 240) {
    cursor = addCalendarMonthsIso(cursor, step);
    guard += 1;
  }

  while (guard < 300) {
    const prev = addCalendarMonthsIso(cursor, -step);
    if (Number(prev.slice(0, 4)) === year) {
      cursor = prev;
      guard += 1;
    } else {
      break;
    }
  }

  while (Number(cursor.slice(0, 4)) === year && guard < 360) {
    dates.add(cursor);
    cursor = addCalendarMonthsIso(cursor, step);
    guard += 1;
  }

  return Array.from(dates).sort();
}

/**
 * Projects all 0-based months (0..11) in `year` where a schedule has a planned occurrence.
 * Uses true calendar month additions via shared/domain/clock.ts.
 */
export function projectScheduleMonthsForYear(
  schedule: Pick<MaintenanceScheduleRecord, 'frequency' | 'anchorIso' | 'nextDueIso'>,
  year: number,
): readonly number[] {
  const months = new Set<number>();
  for (const iso of projectScheduleDatesForYear(schedule, year)) {
    const monthIndex = Number(iso.slice(5, 7)) - 1;
    if (monthIndex >= 0 && monthIndex <= 11) {
      months.add(monthIndex);
    }
  }
  return Array.from(months).sort((a, b) => a - b);
}

/**
 * Projects all exact ISO dates (YYYY-MM-DD) inside a specific (year, 0-based monthIndex).
 */
export function projectScheduleDatesForMonth(
  schedule: Pick<MaintenanceScheduleRecord, 'frequency' | 'anchorIso' | 'nextDueIso'>,
  year: number,
  monthIndex: number,
): readonly string[] {
  const targetPrefix = `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-`;
  return projectScheduleDatesForYear(schedule, year).filter((iso) => iso.startsWith(targetPrefix));
}

export interface MonthlyCalendarCell {
  readonly dateIso: string;
  readonly dayOfMonth: number;
  readonly inCurrentMonth: boolean;
  readonly weekdayIndex: number;
}

/**
 * Builds a complete Sunday..Saturday calendar grid (multiple of 7 cells) for a Hebrew RTL monthly calendar.
 */
export function buildMonthlyCalendarCells(
  year: number,
  monthIndex: number,
): readonly MonthlyCalendarCell[] {
  const firstIso = buildIsoDate(year, monthIndex, 1);
  const leadingDays = getWeekdayIndexIso(firstIso);
  const daysInMonth = getDaysInMonthIso(year, monthIndex);
  const totalSlots = Math.ceil((leadingDays + daysInMonth) / 7) * 7;

  const cells: MonthlyCalendarCell[] = [];
  for (let i = 0; i < totalSlots; i += 1) {
    const offset = i - leadingDays;
    const dateIso = addCalendarDaysIso(firstIso, offset);
    const inCurrentMonth = offset >= 0 && offset < daysInMonth;
    cells.push({
      dateIso,
      dayOfMonth: Number(dateIso.slice(8, 10)),
      inCurrentMonth,
      weekdayIndex: i % 7,
    });
  }
  return cells;
}
