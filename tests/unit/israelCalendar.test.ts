import {describe, expect, it} from 'vitest';
import {getIsraeliCalendarDay, getSchedulingBlockReason} from '@shared/domain/israelCalendar';

describe('israelCalendar domain helper', () => {
  it('identifies verified 2027 holidays and fast days', () => {
    expect(getIsraeliCalendarDay('2027-10-03')).toEqual({
      name: 'ראש השנה ב׳',
      kind: 'holiday',
      isBlocked: true,
    });
    expect(getIsraeliCalendarDay('2027-10-11')).toEqual({
      name: 'יום כיפור',
      kind: 'holiday',
      isBlocked: true,
    });
    expect(getIsraeliCalendarDay('2027-03-22')).toEqual({
      name: 'תענית אסתר',
      kind: 'fast',
      isBlocked: true,
    });
    expect(getIsraeliCalendarDay('2027-04-25')).toEqual({
      name: 'חוה״מ פסח',
      kind: 'note',
      isBlocked: false,
    });
  });

  it('blocks Shabbat, Friday, holidays, and fasts while keeping normal working days open', () => {
    expect(getSchedulingBlockReason('2027-10-09')).toBe('שבת');
    expect(getSchedulingBlockReason('2027-10-08')).toBe('יום שישי');
    expect(getSchedulingBlockReason('2027-10-03')).toBe('ראש השנה ב׳');
    expect(getSchedulingBlockReason('2027-10-04')).toBe('צום גדליה');
    expect(getSchedulingBlockReason('2027-10-05')).toBeNull();
    expect(getSchedulingBlockReason('2027-04-25')).toBeNull();
    expect(getSchedulingBlockReason('invalid-date')).toBeNull();
  });
});
