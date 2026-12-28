import {
  addMonths,
  differenceInCalendarDays,
  format,
  getDay,
  getDaysInMonth,
  isValid,
  parseISO,
} from 'date-fns';

export const APP_TIMEZONE = 'Asia/Jerusalem';

type ClockProvider = () => Date;

let activeClockProvider: ClockProvider = () => new Date();

/**
 * Allows deterministic clock injection in automated unit, component and E2E tests.
 */
export function setClockProvider(provider: ClockProvider | null): void {
  activeClockProvider = provider ?? (() => new Date());
}

export function getNow(): Date {
  return activeClockProvider();
}

/**
 * Returns the current date in YYYY-MM-DD formatted in Asia/Jerusalem timezone.
 */
export function getTodayIso(): string {
  const now = getNow();
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: APP_TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);

  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function getCurrentYear(): number {
  return Number(getTodayIso().slice(0, 4));
}

export function getCurrentMonthIndex(): number {
  return Number(getTodayIso().slice(5, 7)) - 1;
}

export function buildIsoDate(year: number, monthIndex: number, day: number): string {
  return `${String(year).padStart(4, '0')}-${String(monthIndex + 1).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

export function getDaysInMonthIso(year: number, monthIndex: number): number {
  const first = parseISO(buildIsoDate(year, monthIndex, 1));
  return isValid(first) ? getDaysInMonth(first) : 30;
}

/**
 * Returns 0 = Sunday .. 6 = Saturday for a valid YYYY-MM-DD date string.
 */
export function getWeekdayIndexIso(iso: string): number {
  const parsed = parseISO(iso);
  return isValid(parsed) ? getDay(parsed) : 0;
}

export function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) {
    return false;
  }
  const parsed = parseISO(iso);
  return isValid(parsed) && format(parsed, 'yyyy-MM-dd') === iso;
}

export function diffDaysIso(fromIso: string, toIso: string): number {
  const from = parseISO(fromIso);
  const to = parseISO(toIso);
  return differenceInCalendarDays(to, from);
}

/**
 * Adds exact calendar months (used for fixed_calendar & floating policies, never 30-day leaps).
 */
export function addCalendarMonthsIso(iso: string, months: number): string {
  const parsed = parseISO(iso);
  if (!isValid(parsed)) {
    throw new Error(`Invalid ISO date: ${iso}`);
  }
  return format(addMonths(parsed, months), 'yyyy-MM-dd');
}

/**
 * Adds calendar days to an ISO date string.
 */
export function addCalendarDaysIso(iso: string, days: number): string {
  const [y, m, d] = iso.split('-').map(Number);
  const utc = new Date(Date.UTC(y, m - 1, d + days));
  return utc.toISOString().slice(0, 10);
}

/**
 * Formats YYYY-MM-DD as DD/MM/YYYY for Hebrew technical display (always wrap in .mech-code).
 */
export function formatDisplayDate(iso: string): string {
  if (!isValidIsoDate(iso)) {
    return '—';
  }
  const [year, month, day] = iso.split('-');
  return `${day}/${month}/${year}`;
}

export function getRelativeDueLabel(dueIso: string, referenceIso = getTodayIso()): string {
  const diff = diffDaysIso(referenceIso, dueIso);
  if (diff < 0) {
    return `באיחור של ${Math.abs(diff)} ימים`;
  }
  if (diff === 0) {
    return 'להיום';
  }
  if (diff === 1) {
    return 'מחר';
  }
  return `בעוד ${diff} ימים`;
}
