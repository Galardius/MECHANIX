import {describe, expect, it} from 'vitest';
import {
  addCalendarMonthsIso,
  diffDaysIso,
  formatDisplayDate,
  getTodayIso,
  isValidIsoDate,
  setClockProvider,
} from '@shared/domain/clock';
import {
  canAuthorizeReturnToService,
  evaluateInspectionCompletion,
} from '@shared/domain/inspectionRules';
import {hasPermission} from '@shared/domain/permissions';
import {DEMO_INSPECTION_TEMPLATES} from '@/services/demoFixtures';

describe('clock domain utilities (Asia/Jerusalem)', () => {
  it('supports deterministic clock injection', () => {
    setClockProvider(() => new Date('2026-06-15T10:00:00.000Z'));
    expect(getTodayIso()).toBe('2026-06-15');
    expect(formatDisplayDate(getTodayIso())).toBe('15/06/2026');
  });

  it('uses exact calendar month intervals rather than 30-day leaps', () => {
    expect(addCalendarMonthsIso('2026-01-31', 1)).toBe('2026-02-28');
    expect(addCalendarMonthsIso('2026-03-15', 3)).toBe('2026-06-15');
    expect(diffDaysIso('2026-03-01', '2026-03-10')).toBe(9);
  });

  it('validates ISO date strings strictly', () => {
    expect(isValidIsoDate('2026-02-28')).toBe(true);
    expect(isValidIsoDate('2026-02-30')).toBe(false);
    expect(isValidIsoDate('not-a-date')).toBe(false);
  });
});

describe('inspection domain rules', () => {
  const singleTemplate = DEMO_INSPECTION_TEMPLATES[0];

  it('blocks completion when all items are marked NA', () => {
    const result = evaluateInspectionCompletion(
      singleTemplate,
      singleTemplate.items.map((item) => ({
        index: item.index,
        value: 'na',
        note: 'נימוק לדוגמה',
      })),
    );
    expect(result.canComplete).toBe(false);
    expect(result.result).toBeNull();
    expect(result.blockingReasons.some((r) => r.includes('NA'))).toBe(true);
  });

  it('blocks completion when mandatory template items are missing', () => {
    const result = evaluateInspectionCompletion(singleTemplate, [
      {index: 0, value: '', note: ''},
      {index: 1, value: 'pass', note: ''},
      {index: 2, value: 'pass', note: ''},
      {index: 3, value: 'pass', note: ''},
    ]);
    expect(result.canComplete).toBe(false);
    expect(result.missingRequiredIndices).toContain(0);
  });

  it('blocks completion when NA lacks justification under requireNaJustification', () => {
    const result = evaluateInspectionCompletion(singleTemplate, [
      {index: 0, value: 'pass', note: ''},
      {index: 1, value: 'pass', note: ''},
      {index: 2, value: 'na', note: ''},
      {index: 3, value: 'pass', note: ''},
    ]);
    expect(result.canComplete).toBe(false);
    expect(result.missingNaJustificationIndices).toContain(2);
  });

  it('produces passed_with_issues and requires CorrectiveAction on any failed item', () => {
    const result = evaluateInspectionCompletion(singleTemplate, [
      {index: 0, value: 'pass', note: ''},
      {index: 1, value: 'fail', note: 'ליקוי הדגמה'},
      {index: 2, value: 'pass', note: ''},
      {index: 3, value: 'pass', note: ''},
    ]);
    expect(result.canComplete).toBe(true);
    expect(result.result).toBe('passed_with_issues');
    expect(result.requiresCorrectiveAction).toBe(true);
    expect(result.failedIndices).toEqual([1]);
  });

  it('produces passed when all required items pass and no failures exist', () => {
    const result = evaluateInspectionCompletion(singleTemplate, [
      {index: 0, value: 'pass', note: ''},
      {index: 1, value: 'pass', note: ''},
      {index: 2, value: 'na', note: 'לא נדרש בהדגמה'},
      {index: 3, value: 'pass', note: ''},
    ]);
    expect(result.canComplete).toBe(true);
    expect(result.result).toBe('passed');
    expect(result.requiresCorrectiveAction).toBe(false);
  });
});

describe('Return to Service & RBAC permissions', () => {
  it('restricts return from down equipment to manager and admin only', () => {
    expect(canAuthorizeReturnToService('viewer', 'down')).toBe(false);
    expect(canAuthorizeReturnToService('technician', 'down')).toBe(false);
    expect(canAuthorizeReturnToService('manager', 'down')).toBe(true);
    expect(canAuthorizeReturnToService('admin', 'down')).toBe(true);
  });

  it('allows technician, manager, and admin to authorize return from maintenance', () => {
    expect(canAuthorizeReturnToService('viewer', 'maintenance')).toBe(false);
    expect(canAuthorizeReturnToService('technician', 'maintenance')).toBe(true);
    expect(canAuthorizeReturnToService('manager', 'maintenance')).toBe(true);
    expect(canAuthorizeReturnToService('admin', 'maintenance')).toBe(true);
  });

  it('separates admin base-data management from manager professional approval', () => {
    expect(hasPermission('manager', 'approve_corrective_closure')).toBe(true);
    expect(hasPermission('manager', 'manage_users_and_base_data')).toBe(false);
    expect(hasPermission('admin', 'manage_users_and_base_data')).toBe(true);
  });
});
