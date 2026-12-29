import {Calendar, ChevronLeft, ChevronRight} from 'lucide-react';
import {
  FREQUENCY_LABELS,
  HEBREW_MONTH_NAMES,
  HEBREW_WEEKDAY_SHORT,
} from '@shared/constants/labels';
import {
  projectScheduleMonthsForYear,
  type MonthlyCalendarCell,
} from '@shared/domain/maintenanceSchedule';
import type {MaintenanceFrequency, MaintenanceScheduleRecord} from '@shared/types/domain';
import {
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {EmptyState} from '@/components/feedback/EmptyState';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {cn} from '@/lib/utils';

const FREQUENCY_SHORT_MARKER: Record<MaintenanceFrequency, string> = {
  monthly: 'ח',
  quarterly: 'ר',
  annual: 'ש',
  exceptional: 'ח׳',
};

const FREQUENCY_CELL_CLASS: Record<MaintenanceFrequency, string> = {
  monthly:
    'border-[var(--freq-monthly-border)] bg-[var(--freq-monthly-bg)] text-[var(--freq-monthly-fg)]',
  quarterly:
    'border-[var(--freq-quarterly-border)] bg-[var(--freq-quarterly-bg)] text-[var(--freq-quarterly-fg)]',
  annual:
    'border-[var(--freq-annual-border)] bg-[var(--freq-annual-bg)] text-[var(--freq-annual-fg)]',
  exceptional:
    'border-[var(--freq-exceptional-border)] bg-[var(--freq-exceptional-bg)] text-[var(--freq-exceptional-fg)]',
};

const FREQUENCY_DOT_CLASS: Record<MaintenanceFrequency, string> = {
  monthly: 'bg-[var(--freq-monthly)]',
  quarterly: 'bg-[var(--freq-quarterly)]',
  annual: 'bg-[var(--freq-annual)]',
  exceptional: 'bg-[var(--freq-exceptional)]',
};

export interface MaintenanceMonthlyCalendarViewProps {
  readonly selectedMonth: number;
  readonly selectedYear: number;
  readonly isViewingCurrentMonth: boolean;
  readonly todayIso: string;
  readonly selectedDayIso: string | null;
  readonly monthlyWeeks: readonly (readonly MonthlyCalendarCell[])[];
  readonly monthlyOccurrencesByDate: ReadonlyMap<string, readonly MaintenanceScheduleRecord[]>;
  readonly onPrevMonth: () => void;
  readonly onNextMonth: () => void;
  readonly onGoToday: () => void;
  readonly onSelectDay: (dateIso: string) => void;
}

export function MaintenanceMonthlyCalendarView({
  selectedMonth,
  selectedYear,
  isViewingCurrentMonth,
  todayIso,
  selectedDayIso,
  monthlyWeeks,
  monthlyOccurrencesByDate,
  onPrevMonth,
  onNextMonth,
  onGoToday,
  onSelectDay,
}: MaintenanceMonthlyCalendarViewProps) {
  return (
    <>
      <Card className="flex flex-1 flex-col overflow-hidden min-h-0">
        {/* Symmetrical Bar: Centered ‹ Month Year › with Today button balanced on end */}
        <div className="grid shrink-0 grid-cols-3 items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-2.5 sm:px-5">
          <div className="flex items-center justify-start" aria-hidden="true" />

          <div className="flex items-center justify-center gap-2 sm:gap-3">
            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onPrevMonth}
              aria-label="חודש קודם"
              className="no-print shrink-0"
            >
              <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
            </Button>

            <h2 className="min-w-[116px] text-center text-[length:var(--fs-card-title)] font-bold whitespace-nowrap text-foreground sm:min-w-[140px] sm:text-[length:var(--fs-section-title)]">
              {HEBREW_MONTH_NAMES[selectedMonth]} <TechCode>{selectedYear}</TechCode>
            </h2>

            <Button
              type="button"
              variant="ghost"
              size="icon-sm"
              onClick={onNextMonth}
              aria-label="חודש הבא"
              className="no-print shrink-0"
            >
              <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
            </Button>
          </div>

          <div className="flex items-center justify-end">
            <Button
              type="button"
              variant={isViewingCurrentMonth ? 'ghost' : 'secondary'}
              size="sm"
              onClick={onGoToday}
              className={cn('no-print h-8', isViewingCurrentMonth && 'text-muted-foreground')}
            >
              היום
            </Button>
          </div>
        </div>

        {/* Weekday Headers (RTL: Sun on right ... Sat on left) */}
        <div className="grid shrink-0 grid-cols-7 border-b border-[var(--border-subtle)] bg-secondary/35 text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
          {HEBREW_WEEKDAY_SHORT.map((dayLabel, idx) => (
            <div
              key={dayLabel}
              className={cn(
                'py-2 text-center',
                idx > 0 && 'border-s border-[var(--border-subtle)]',
              )}
            >
              {dayLabel}
            </div>
          ))}
        </div>

        {/* Weeks Grid — stretches evenly to fill remaining card height without scrolling */}
        <div className="grid flex-1 min-h-0 w-full auto-rows-fr">
          {monthlyWeeks.map((week, wi) => (
            <div key={week[0]?.dateIso ?? wi} className="grid grid-cols-7 min-h-0">
              {week.map((cell, di) => {
                const allDayItems = cell.inCurrentMonth
                  ? (monthlyOccurrencesByDate.get(cell.dateIso) ?? [])
                  : [];
                const isShabbat = cell.weekdayIndex === 6;
                const isToday = cell.dateIso === todayIso;
                const isSelected = cell.dateIso === selectedDayIso;

                const mobileDots: string[] = [];
                const seenDots = new Set<string>();
                for (const sched of allDayItems) {
                  const key = sched.isExternalVendor ? 'vendor' : sched.frequency;
                  if (!seenDots.has(key)) {
                    seenDots.add(key);
                    mobileDots.push(
                      sched.isExternalVendor
                        ? 'bg-[var(--freq-vendor)]'
                        : FREQUENCY_DOT_CLASS[sched.frequency],
                    );
                  }
                }

                return (
                  <button
                    key={cell.dateIso}
                    type="button"
                    onClick={() => onSelectDay(cell.dateIso)}
                    aria-label={`${cell.dayOfMonth} ב${HEBREW_MONTH_NAMES[Number(cell.dateIso.slice(5, 7)) - 1] ?? HEBREW_MONTH_NAMES[selectedMonth]}${
                      allDayItems.length > 0 ? `, ${allDayItems.length} טיפולים` : ''
                    }`}
                    className={cn(
                      'flex min-h-[56px] min-w-0 cursor-pointer flex-col overflow-hidden border-t border-[var(--border-subtle)] text-start transition-colors hover:bg-secondary/30 md:min-h-0',
                      di > 0 && 'border-s border-[var(--border-subtle)]',
                      'items-center justify-start px-0.5 py-2 md:items-stretch md:p-2',
                      !cell.inCurrentMonth && 'bg-secondary/20 opacity-40',
                      cell.inCurrentMonth && isShabbat && 'bg-secondary/25',
                      isSelected && 'md:ring-1 md:ring-inset md:ring-ring',
                    )}
                  >
                    <div className="flex w-full shrink-0 items-center justify-center md:mb-1 md:justify-start">
                      <span
                        className={cn(
                          'mech-code inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full text-[length:var(--fs-secondary)] font-semibold md:h-7 md:w-7',
                          isToday || isSelected
                            ? 'bg-primary text-primary-foreground'
                            : 'text-foreground',
                        )}
                      >
                        {cell.dayOfMonth}
                      </span>
                    </div>

                    <div className="mt-1 flex min-h-[8px] items-center justify-center gap-1 md:hidden">
                      {mobileDots.slice(0, 3).map((dotClass, idx) => (
                        <span
                          key={`${cell.dateIso}-dot-${idx}`}
                          className={cn('h-1.5 w-1.5 rounded-full', dotClass)}
                          aria-hidden="true"
                        />
                      ))}
                    </div>

                    <div className="hidden w-full min-h-0 flex-col gap-1 overflow-hidden md:flex">
                      {allDayItems.slice(0, 2).map((sched) => (
                        <span
                          key={`${cell.dateIso}-${sched.schedId}`}
                          className={cn(
                            'block w-full min-w-0 truncate rounded-[var(--radius-tooltip)] border px-2 py-0.5 text-[length:var(--fs-badge)] font-medium',
                            sched.isExternalVendor
                              ? 'border-[var(--freq-vendor-border)] bg-[var(--freq-vendor-bg)] text-[var(--freq-vendor-fg)]'
                              : FREQUENCY_CELL_CLASS[sched.frequency],
                          )}
                        >
                          {sched.eqName}
                        </span>
                      ))}
                      {allDayItems.length > 2 ? (
                        <span className="px-1 text-[length:var(--fs-badge)] font-medium text-muted-foreground">
                          +{allDayItems.length - 2}
                        </span>
                      ) : null}
                    </div>
                  </button>
                );
              })}
            </div>
          ))}
        </div>
      </Card>

      {/* Minimal 4-color legend — always visible inside the viewport */}
      <div className="flex shrink-0 flex-wrap items-center justify-center gap-5 py-0.5 text-[length:var(--fs-badge)] font-medium text-muted-foreground">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--freq-monthly)]" aria-hidden="true" />
          <span>חודשי</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span
            className="h-2.5 w-2.5 rounded-full bg-[var(--freq-quarterly)]"
            aria-hidden="true"
          />
          <span>רבעוני</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--freq-annual)]" aria-hidden="true" />
          <span>שנתי</span>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-full bg-[var(--freq-vendor)]" aria-hidden="true" />
          <span>חיצוני</span>
        </span>
      </div>
    </>
  );
}

export interface MaintenanceAnnualMatrixViewProps {
  readonly filteredSchedules: readonly MaintenanceScheduleRecord[];
  readonly selectedYear: number;
  readonly currentYear: number;
  readonly currentMonthIndex: number;
  readonly scheduleCountByEquipment: ReadonlyMap<string, number>;
  readonly onSelectSchedule: (schedId: string) => void;
}

export function MaintenanceAnnualMatrixView({
  filteredSchedules,
  selectedYear,
  currentYear,
  currentMonthIndex,
  scheduleCountByEquipment,
  onSelectSchedule,
}: MaintenanceAnnualMatrixViewProps) {
  const activeSchedules = filteredSchedules.filter((s) => !s.isArchived);
  if (activeSchedules.length === 0) {
    return (
      <Card>
        <EmptyState
          icon={Calendar}
          title="אין תזמונים פעילים להצגה במטריצה השנתית"
          description="שנו את תנאי הסינון או הוסיפו תזמון חדש כדי לצפות בפריסה השנתית."
        />
      </Card>
    );
  }

  return (
    <Card className="overflow-hidden">
      <CardHeader className="flex flex-col gap-2 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
        <CardTitle>
          פריסת טיפולים שנתית — <TechCode>{selectedYear}</TechCode>
        </CardTitle>
        <div className="flex flex-wrap items-center gap-1.5">
          <FrequencyBadge frequency="monthly" />
          <FrequencyBadge frequency="quarterly" />
          <FrequencyBadge frequency="annual" />
          <FrequencyBadge frequency="exceptional" />
        </div>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
            <caption className="sr-only">מטריצת תחזוקה מונעת שנתית לשנת {selectedYear}</caption>
            <thead className="border-b border-border bg-secondary/60 text-[length:var(--fs-badge)] text-muted-foreground">
              <tr>
                <th scope="col" className="min-w-[210px] px-3 py-2.5 text-start font-semibold">
                  ציוד ותזמון
                </th>
                <th
                  scope="col"
                  className="whitespace-nowrap px-2.5 py-2.5 text-start font-semibold"
                >
                  גורם
                </th>
                {HEBREW_MONTH_NAMES.map((monthName, monthIdx) => {
                  const isCurrentCol =
                    selectedYear === currentYear && monthIdx === currentMonthIndex;
                  return (
                    <th
                      key={monthName}
                      scope="col"
                      className={cn(
                        'min-w-[54px] px-1.5 py-2.5 text-center font-semibold',
                        isCurrentCol && 'bg-accent/40 text-[var(--interactive-fg)]',
                      )}
                    >
                      {monthName.slice(0, 4)}
                    </th>
                  );
                })}
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {activeSchedules.map((schedule) => {
                const activeMonths = new Set(projectScheduleMonthsForYear(schedule, selectedYear));
                const multiCount = scheduleCountByEquipment.get(schedule.eqId) ?? 1;
                return (
                  <tr key={schedule.schedId} className="hover:bg-secondary/35">
                    <td className="px-3 py-2.5">
                      <button
                        type="button"
                        onClick={() => onSelectSchedule(schedule.schedId)}
                        aria-label={`פרטי תזמון ${schedule.title} עבור ${schedule.eqName}`}
                        className="cursor-pointer text-start hover:underline"
                      >
                        <div className="flex flex-wrap items-center gap-1.5 font-medium text-foreground">
                          <span>{schedule.eqName}</span>
                          {multiCount > 1 ? (
                            <Badge variant="info">{multiCount} תזמונים</Badge>
                          ) : null}
                        </div>
                        <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                          <TechCode>{schedule.eqId}</TechCode> · {schedule.department} ·{' '}
                          {schedule.title}
                        </div>
                      </button>
                    </td>
                    <td className="whitespace-nowrap px-2.5 py-2.5">
                      {schedule.isExternalVendor ? (
                        <ExternalVendorBadge />
                      ) : (
                        <Badge variant="neutral">פנימי</Badge>
                      )}
                    </td>
                    {HEBREW_MONTH_NAMES.map((monthName, monthIdx) => {
                      const scheduled = activeMonths.has(monthIdx);
                      const isCurrentCol =
                        selectedYear === currentYear && monthIdx === currentMonthIndex;
                      return (
                        <td
                          key={monthName}
                          className={cn('px-1 py-2 text-center', isCurrentCol && 'bg-accent/20')}
                        >
                          {scheduled ? (
                            <button
                              type="button"
                              onClick={() => onSelectSchedule(schedule.schedId)}
                              title={`${schedule.eqName} — ${FREQUENCY_LABELS[schedule.frequency]} (${monthName} ${selectedYear})`}
                              aria-label={`${schedule.eqName} — ${FREQUENCY_LABELS[schedule.frequency]} בחודש ${monthName}`}
                              className={cn(
                                'inline-flex h-7 w-7 cursor-pointer items-center justify-center rounded-[var(--radius-nav)] border text-[length:var(--fs-badge)] font-semibold transition-transform hover:scale-105',
                                FREQUENCY_CELL_CLASS[schedule.frequency],
                              )}
                            >
                              {FREQUENCY_SHORT_MARKER[schedule.frequency]}
                            </button>
                          ) : (
                            <span className="text-muted-foreground/40" aria-hidden="true">
                              ·
                            </span>
                          )}
                        </td>
                      );
                    })}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}
