import {getWeekdayIndexIso, isValidIsoDate} from './clock';

export type IsraeliCalendarDayKind = 'holiday' | 'fast' | 'note';

export interface IsraeliCalendarDay {
  readonly name: string;
  readonly kind: IsraeliCalendarDayKind;
  /** True when routine preventive maintenance should not be scheduled on this day. */
  readonly isBlocked: boolean;
}

/**
 * Verified Israeli holidays, fast days, and notable observances (Israel calendar).
 * Pure static reference table — no runtime network dependency.
 */
const ISRAELI_CALENDAR_DAYS: Readonly<Record<string, IsraeliCalendarDay>> = {
  // Dec 2026 (5787)
  '2026-12-20': {name: 'עשרה בטבת', kind: 'fast', isBlocked: true},

  // 2027 (5787–5788)
  '2027-01-23': {name: 'ט״ו בשבט', kind: 'note', isBlocked: false},
  '2027-03-22': {name: 'תענית אסתר', kind: 'fast', isBlocked: true},
  '2027-03-23': {name: 'פורים', kind: 'fast', isBlocked: true},
  '2027-03-24': {name: 'שושן פורים', kind: 'note', isBlocked: false},
  '2027-04-21': {name: 'ערב פסח', kind: 'fast', isBlocked: true},
  '2027-04-22': {name: 'פסח א׳', kind: 'holiday', isBlocked: true},
  '2027-04-23': {name: 'חוה״מ פסח', kind: 'note', isBlocked: false},
  '2027-04-24': {name: 'שבת חוה״מ פסח', kind: 'holiday', isBlocked: true},
  '2027-04-25': {name: 'חוה״מ פסח', kind: 'note', isBlocked: false},
  '2027-04-26': {name: 'חוה״מ פסח', kind: 'note', isBlocked: false},
  '2027-04-27': {name: 'ערב שביעי של פסח', kind: 'note', isBlocked: false},
  '2027-04-28': {name: 'שביעי של פסח', kind: 'holiday', isBlocked: true},
  '2027-05-04': {name: 'יום השואה', kind: 'fast', isBlocked: true},
  '2027-05-11': {name: 'יום הזיכרון', kind: 'fast', isBlocked: true},
  '2027-05-12': {name: 'יום העצמאות', kind: 'holiday', isBlocked: true},
  '2027-05-25': {name: 'ל״ג בעומר', kind: 'note', isBlocked: false},
  '2027-06-10': {name: 'ערב שבועות', kind: 'note', isBlocked: false},
  '2027-06-11': {name: 'שבועות', kind: 'holiday', isBlocked: true},
  '2027-07-22': {name: 'י״ז בתמוז', kind: 'fast', isBlocked: true},
  '2027-08-12': {name: 'תשעה באב', kind: 'fast', isBlocked: true},
  '2027-08-18': {name: 'ט״ו באב', kind: 'note', isBlocked: false},
  '2027-10-01': {name: 'ערב ראש השנה', kind: 'note', isBlocked: false},
  '2027-10-02': {name: 'ראש השנה א׳', kind: 'holiday', isBlocked: true},
  '2027-10-03': {name: 'ראש השנה ב׳', kind: 'holiday', isBlocked: true},
  '2027-10-04': {name: 'צום גדליה', kind: 'fast', isBlocked: true},
  '2027-10-10': {name: 'ערב יום כיפור', kind: 'fast', isBlocked: true},
  '2027-10-11': {name: 'יום כיפור', kind: 'holiday', isBlocked: true},
  '2027-10-15': {name: 'ערב סוכות', kind: 'note', isBlocked: false},
  '2027-10-16': {name: 'סוכות א׳', kind: 'holiday', isBlocked: true},
  '2027-10-17': {name: 'חוה״מ סוכות', kind: 'note', isBlocked: false},
  '2027-10-18': {name: 'חוה״מ סוכות', kind: 'note', isBlocked: false},
  '2027-10-19': {name: 'חוה״מ סוכות', kind: 'note', isBlocked: false},
  '2027-10-20': {name: 'חוה״מ סוכות', kind: 'note', isBlocked: false},
  '2027-10-21': {name: 'חוה״מ סוכות', kind: 'note', isBlocked: false},
  '2027-10-22': {name: 'הושענא רבה', kind: 'note', isBlocked: false},
  '2027-10-23': {name: 'שמחת תורה', kind: 'holiday', isBlocked: true},
  '2027-12-25': {name: 'חנוכה', kind: 'note', isBlocked: false},
  '2027-12-26': {name: 'חנוכה', kind: 'note', isBlocked: false},
  '2027-12-27': {name: 'חנוכה', kind: 'note', isBlocked: false},
  '2027-12-28': {name: 'חנוכה', kind: 'note', isBlocked: false},
  '2027-12-29': {name: 'חנוכה', kind: 'note', isBlocked: false},
  '2027-12-30': {name: 'חנוכה', kind: 'note', isBlocked: false},
  '2027-12-31': {name: 'חנוכה', kind: 'note', isBlocked: false},
};

export function getIsraeliCalendarDay(isoDate: string): IsraeliCalendarDay | null {
  if (!isValidIsoDate(isoDate)) {
    return null;
  }
  return ISRAELI_CALENDAR_DAYS[isoDate] ?? null;
}

/**
 * Returns a short Hebrew reason when routine maintenance should not be scheduled on `isoDate`
 * (Shabbat, Friday, Jewish holidays, fast days), or `null` for standard working days (Sun–Thu).
 */
export function getSchedulingBlockReason(isoDate: string): string | null {
  if (!isValidIsoDate(isoDate)) {
    return null;
  }
  const holiday = ISRAELI_CALENDAR_DAYS[isoDate];
  if (holiday?.isBlocked) {
    return holiday.name;
  }
  const weekday = getWeekdayIndexIso(isoDate);
  if (weekday === 6) {
    return 'שבת';
  }
  if (weekday === 5) {
    return 'יום שישי';
  }
  return null;
}
