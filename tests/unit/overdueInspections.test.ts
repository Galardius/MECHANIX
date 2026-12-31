import {describe, expect, it} from 'vitest';
import {getOverdueInspections} from '@shared/domain/overdueInspections';
import type {MaintenanceScheduleRecord} from '@shared/types/domain';

const TODAY = '2026-06-15';

function buildSchedule(
  overrides: Partial<MaintenanceScheduleRecord> & Pick<MaintenanceScheduleRecord, 'schedId'>,
): MaintenanceScheduleRecord {
  return {
    eqId: 'BZ-EQ-001',
    eqName: 'מזגן חדר ניתוח',
    department: 'חדרי ניתוח',
    building: 'בניין ראשי',
    title: 'ביקורת תקופתית',
    frequency: 'monthly',
    policy: 'fixed_calendar',
    isExternalVendor: false,
    anchorIso: '2026-01-01',
    nextDueIso: TODAY,
    ...overrides,
  };
}

describe('getOverdueInspections', () => {
  it('returns an empty list when there are no schedules', () => {
    expect(getOverdueInspections([], TODAY)).toEqual([]);
  });

  it('includes a schedule whose due date has passed, with exact overdue days', () => {
    const items = getOverdueInspections(
      [buildSchedule({schedId: 's1', nextDueIso: '2026-06-05'})],
      TODAY,
    );
    expect(items).toHaveLength(1);
    expect(items[0]).toMatchObject({
      schedId: 's1',
      eqId: 'BZ-EQ-001',
      eqName: 'מזגן חדר ניתוח',
      locationLabel: 'בניין ראשי · חדרי ניתוח',
      dueIso: '2026-06-05',
      daysOverdue: 10,
    });
  });

  it('excludes a schedule due today', () => {
    expect(
      getOverdueInspections([buildSchedule({schedId: 's1', nextDueIso: TODAY})], TODAY),
    ).toEqual([]);
  });

  it('excludes a schedule due in the future (e.g. after a signed inspection advanced it)', () => {
    expect(
      getOverdueInspections([buildSchedule({schedId: 's1', nextDueIso: '2026-07-15'})], TODAY),
    ).toEqual([]);
  });

  it('excludes archived schedules even when overdue', () => {
    expect(
      getOverdueInspections(
        [buildSchedule({schedId: 's1', nextDueIso: '2026-06-01', isArchived: true})],
        TODAY,
      ),
    ).toEqual([]);
  });

  it('sorts by overdue days descending', () => {
    const items = getOverdueInspections(
      [
        buildSchedule({schedId: 'recent', eqId: 'BZ-EQ-002', nextDueIso: '2026-06-12'}),
        buildSchedule({schedId: 'oldest', eqId: 'BZ-EQ-003', nextDueIso: '2026-05-16'}),
        buildSchedule({schedId: 'middle', eqId: 'BZ-EQ-004', nextDueIso: '2026-06-01'}),
      ],
      TODAY,
    );
    expect(items.map((item) => item.schedId)).toEqual(['oldest', 'middle', 'recent']);
    expect(items.map((item) => item.daysOverdue)).toEqual([30, 14, 3]);
  });
});
