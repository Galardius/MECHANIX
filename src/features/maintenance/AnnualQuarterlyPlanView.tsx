import * as React from 'react';
import {Link} from '@tanstack/react-router';
import {FileText, RotateCcw, Search, X} from 'lucide-react';
import {
  ANNUAL_QUARTER_PLANS,
  type AnnualPlanItem,
  type AnnualQuarterPlan,
  type QuarterId,
} from '@shared/constants/annualSchedule';
import {
  MAINTENANCE_SPEC_FREQUENCY_LABELS,
  MAINTENANCE_SPEC_FREQUENCY_ORDER,
  type MaintenanceSpecFrequency,
} from '@shared/constants/maintenanceSpecs';
import {formatDisplayDate, getTodayIso} from '@shared/domain/clock';
import {EmptyState} from '@/components/feedback/EmptyState';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {cn} from '@/lib/utils';

export interface AnnualQuarterlyPlanViewProps {
  readonly selectedYear: number;
  readonly currentYear: number;
  readonly currentMonthIndex: number;
  readonly searchQuery?: string;
  readonly externalFrequencyFilter?: string;
  readonly externalExecutorFilter?: string;
}

type QuarterFilter = 'all' | QuarterId;
type FrequencyFilter = 'all' | MaintenanceSpecFrequency;

const FREQUENCY_ITEM_CLASS: Record<MaintenanceSpecFrequency, string> = {
  monthly:
    'border-[var(--freq-monthly-border)] bg-[var(--freq-monthly-bg)] text-[var(--freq-monthly-fg)]',
  quarterly:
    'border-[var(--freq-quarterly-border)] bg-[var(--freq-quarterly-bg)] text-[var(--freq-quarterly-fg)]',
  annual:
    'border-[var(--freq-annual-border)] bg-[var(--freq-annual-bg)] text-[var(--freq-annual-fg)]',
  external:
    'border-[var(--freq-vendor-border)] bg-[var(--freq-vendor-bg)] text-[var(--freq-vendor-fg)]',
};

const FREQUENCY_DOT_CLASS: Record<MaintenanceSpecFrequency, string> = {
  monthly: 'bg-[var(--freq-monthly)]',
  quarterly: 'bg-[var(--freq-quarterly)]',
  annual: 'bg-[var(--freq-annual)]',
  external: 'bg-[var(--freq-vendor)]',
};

const FREQUENCY_PRINT_ITEM_CLASS: Record<MaintenanceSpecFrequency, string> = {
  monthly: 'print-quarter-item print-quarter-item-monthly',
  quarterly: 'print-quarter-item print-quarter-item-quarterly',
  annual: 'print-quarter-item print-quarter-item-annual',
  external: 'print-quarter-item print-quarter-item-external',
};

function mapExternalFrequency(raw?: string): FrequencyFilter {
  if (raw === 'monthly' || raw === 'quarterly' || raw === 'annual') {
    return raw;
  }
  return 'all';
}

function filterMonthItems(
  items: readonly AnnualPlanItem[],
  freqFilter: FrequencyFilter,
  executorFilter: string,
): readonly AnnualPlanItem[] {
  let result = items;
  if (freqFilter !== 'all') {
    result = result.filter((item) => item.frequency === freqFilter);
  }
  if (executorFilter === 'vendor') {
    result = result.filter((item) => item.frequency === 'external');
  } else if (executorFilter === 'internal') {
    result = result.filter((item) => item.frequency !== 'external');
  }
  return result;
}

function QuarterLegend() {
  return (
    <div className="flex flex-wrap items-center gap-4 text-[length:var(--fs-badge)] font-medium text-muted-foreground">
      {MAINTENANCE_SPEC_FREQUENCY_ORDER.map((freq) => (
        <span key={freq} className="inline-flex items-center gap-1.5 whitespace-nowrap">
          <span
            className={cn('h-2 w-2 shrink-0 rounded-full', FREQUENCY_DOT_CLASS[freq])}
            aria-hidden="true"
          />
          <span>
            {freq === 'external' ? 'חיצוני / בודק מוסמך' : MAINTENANCE_SPEC_FREQUENCY_LABELS[freq]}
          </span>
        </span>
      ))}
    </div>
  );
}

interface FilteredQuarterResult {
  readonly quarter: AnnualQuarterPlan;
  readonly rows: readonly {
    readonly groupId: string;
    readonly order: number;
    readonly groupName: string;
    readonly searchKeyword: string;
    readonly months: readonly [
      readonly AnnualPlanItem[],
      readonly AnnualPlanItem[],
      readonly AnnualPlanItem[],
    ];
  }[];
}

export function AnnualQuarterlyPlanView({
  selectedYear,
  currentYear,
  currentMonthIndex,
  searchQuery = '',
  externalFrequencyFilter,
  externalExecutorFilter = 'all',
}: AnnualQuarterlyPlanViewProps) {
  const [quarterFilter, setQuarterFilter] = React.useState<QuarterFilter>('all');
  const [localQuery, setLocalQuery] = React.useState('');
  const [localFreqFilter, setLocalFreqFilter] = React.useState<FrequencyFilter>('all');

  const effectiveFreqFilter: FrequencyFilter =
    localFreqFilter !== 'all' ? localFreqFilter : mapExternalFrequency(externalFrequencyFilter);
  const effectiveQuery = (localQuery.trim() || searchQuery.trim()).toLowerCase();
  const todayDisplay = React.useMemo(() => formatDisplayDate(getTodayIso()), []);

  const currentQuarterId: QuarterId =
    currentMonthIndex <= 2
      ? 'q1'
      : currentMonthIndex <= 5
        ? 'q2'
        : currentMonthIndex <= 8
          ? 'q3'
          : 'q4';

  const visibleQuarters = React.useMemo<FilteredQuarterResult[]>(() => {
    const baseQuarters =
      quarterFilter === 'all'
        ? ANNUAL_QUARTER_PLANS
        : ANNUAL_QUARTER_PLANS.filter((q) => q.id === quarterFilter);

    return baseQuarters.map((quarter) => {
      const rows = quarter.rows
        .map((row) => {
          const m0 = filterMonthItems(row.months[0], effectiveFreqFilter, externalExecutorFilter);
          const m1 = filterMonthItems(row.months[1], effectiveFreqFilter, externalExecutorFilter);
          const m2 = filterMonthItems(row.months[2], effectiveFreqFilter, externalExecutorFilter);
          return {
            ...row,
            months: [m0, m1, m2] as const,
          };
        })
        .filter((row) => {
          const hasAnyItem =
            row.months[0].length > 0 || row.months[1].length > 0 || row.months[2].length > 0;
          if ((effectiveFreqFilter !== 'all' || externalExecutorFilter !== 'all') && !hasAnyItem) {
            return false;
          }
          if (!effectiveQuery) return true;
          const groupMatches =
            row.groupName.toLowerCase().includes(effectiveQuery) ||
            row.searchKeyword.toLowerCase().includes(effectiveQuery);
          if (groupMatches) return true;
          return row.months.some((monthItems) =>
            monthItems.some((item) => item.label.toLowerCase().includes(effectiveQuery)),
          );
        });

      return {quarter, rows};
    });
  }, [quarterFilter, effectiveFreqFilter, externalExecutorFilter, effectiveQuery]);

  const totalMatchingRows = visibleQuarters.reduce((sum, entry) => sum + entry.rows.length, 0);
  const hasLocalFilters =
    quarterFilter !== 'all' || localQuery.trim().length > 0 || localFreqFilter !== 'all';

  const resetLocalFilters = () => {
    setQuarterFilter('all');
    setLocalQuery('');
    setLocalFreqFilter('all');
  };

  return (
    <div className="space-y-4">
      {/* Interactive Screen Controls */}
      <div className="space-y-3 print:hidden">
        <div className="flex flex-col gap-2.5 lg:flex-row lg:items-center lg:justify-between">
          <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
            <legend className="sr-only">בחירת רבעון</legend>
            <button
              type="button"
              onClick={() => setQuarterFilter('all')}
              aria-pressed={quarterFilter === 'all'}
              className={cn(
                'inline-flex h-8 cursor-pointer items-center whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-3 text-[length:var(--fs-badge)] font-medium transition-colors',
                quarterFilter === 'all'
                  ? 'border-[var(--interactive-fg)]/45 bg-secondary text-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              )}
            >
              כל השנה (4 רבעונים)
            </button>
            {ANNUAL_QUARTER_PLANS.map((q) => {
              const active = quarterFilter === q.id;
              const isCurrentQ = selectedYear === currentYear && q.id === currentQuarterId;
              return (
                <button
                  key={q.id}
                  type="button"
                  onClick={() => setQuarterFilter(active ? 'all' : q.id)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-3 text-[length:var(--fs-badge)] font-medium transition-colors',
                    active
                      ? 'border-[var(--interactive-fg)]/45 bg-secondary text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  <span>{q.tabLabel}</span>
                  {isCurrentQ ? (
                    <span className="text-[10px] font-semibold text-[var(--interactive-fg)]">
                      נוכחי
                    </span>
                  ) : null}
                </button>
              );
            })}
          </fieldset>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative min-w-[200px] flex-1 sm:w-[230px] sm:flex-initial">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={localQuery}
                onChange={(e) => setLocalQuery(e.target.value)}
                placeholder="חיפוש קבוצת ציוד או טיפול..."
                aria-label="חיפוש בלוח השנתי הרבעוני"
                className="h-8 pe-8 ps-9 text-[length:var(--fs-secondary)]"
              />
              {localQuery ? (
                <button
                  type="button"
                  onClick={() => setLocalQuery('')}
                  aria-label="ניקוי חיפוש בלוח השנתי"
                  className="absolute end-1.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              ) : null}
            </div>
            {hasLocalFilters ? (
              <Button type="button" variant="ghost" size="xs" onClick={resetLocalFilters}>
                <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>איפוס</span>
              </Button>
            ) : null}
          </div>
        </div>

        <div className="flex flex-col gap-2 rounded-[var(--radius-card)] border border-[var(--border-subtle)] bg-secondary/20 px-3.5 py-2 sm:flex-row sm:items-center sm:justify-between">
          <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
            <legend className="sr-only">סינון לפי תדירות</legend>
            <button
              type="button"
              onClick={() => setLocalFreqFilter('all')}
              aria-pressed={localFreqFilter === 'all'}
              className={cn(
                'inline-flex h-7 cursor-pointer items-center whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-2.5 text-[length:var(--fs-badge)] font-medium transition-colors',
                localFreqFilter === 'all'
                  ? 'border-[var(--interactive-fg)]/45 bg-card text-foreground'
                  : 'border-transparent bg-transparent text-muted-foreground hover:bg-card hover:text-foreground',
              )}
            >
              כל התדירויות
            </button>
            {MAINTENANCE_SPEC_FREQUENCY_ORDER.map((freq) => {
              const active = localFreqFilter === freq;
              return (
                <button
                  key={freq}
                  type="button"
                  onClick={() => setLocalFreqFilter(active ? 'all' : freq)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-2.5 text-[length:var(--fs-badge)] font-medium transition-colors',
                    active
                      ? FREQUENCY_ITEM_CLASS[freq]
                      : 'border-transparent bg-transparent text-muted-foreground hover:bg-card hover:text-foreground',
                  )}
                >
                  <span
                    className={cn('h-1.5 w-1.5 shrink-0 rounded-full', FREQUENCY_DOT_CLASS[freq])}
                    aria-hidden="true"
                  />
                  <span>
                    {freq === 'external'
                      ? 'חיצוני / בודק מוסמך'
                      : MAINTENANCE_SPEC_FREQUENCY_LABELS[freq]}
                  </span>
                </button>
              );
            })}
          </fieldset>

          <Link
            to="/maintenance/specs"
            className="inline-flex shrink-0 items-center gap-1.5 self-start text-[length:var(--fs-badge)] font-medium text-[var(--interactive-fg)] hover:underline sm:self-auto"
          >
            <FileText className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
            <span>למפרט הטיפולים המלא</span>
          </Link>
        </div>

        {totalMatchingRows === 0 ? (
          <Card>
            <EmptyState
              icon={Search}
              title="לא נמצאו קבוצות ציוד תואמות"
              description="נסו לשנות את החיפוש, התדירות או הרבעון שנבחרו."
              action={
                <Button type="button" variant="secondary" size="sm" onClick={resetLocalFilters}>
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                  <span>הצגת כל השנה</span>
                </Button>
              }
            />
          </Card>
        ) : (
          visibleQuarters.map(({quarter, rows}) => {
            if (rows.length === 0) return null;
            const isCurrentQuarter = selectedYear === currentYear && quarter.id === currentQuarterId;
            return (
              <Card key={quarter.id} className="overflow-hidden">
                <div className="h-1 w-full bg-[var(--interactive-fg)]" aria-hidden="true" />
                <CardHeader className="flex flex-col gap-2 border-b border-[var(--border-subtle)] bg-secondary/25 px-4 py-3 sm:flex-row sm:items-center sm:justify-between">
                  <div className="space-y-0.5">
                    <CardTitle className="flex flex-wrap items-center gap-2 text-[length:var(--fs-card-title)]">
                      <span>{quarter.title}</span>
                      <span className="mech-code text-[length:var(--fs-badge)] font-medium text-muted-foreground tabular-nums">
                        {selectedYear}
                      </span>
                      {isCurrentQuarter ? (
                        <span className="text-[length:var(--fs-badge)] font-semibold text-[var(--interactive-fg)]">
                          · רבעון נוכחי
                        </span>
                      ) : null}
                    </CardTitle>
                  </div>
                  <QuarterLegend />
                </CardHeader>
                <CardContent className="p-0">
                  <div className="overflow-x-auto">
                    <table className="w-full min-w-[680px] border-collapse text-start text-[length:var(--fs-secondary)]">
                      <caption className="sr-only">
                        {quarter.title} לשנת {selectedYear}
                      </caption>
                      <thead className="border-b border-[var(--border-subtle)] bg-secondary/45 text-[length:var(--fs-badge)] text-muted-foreground">
                        <tr>
                          <th scope="col" className="w-12 px-3 py-2.5 text-center font-semibold">
                            #
                          </th>
                          <th scope="col" className="w-[22%] px-3 py-2.5 text-start font-semibold">
                            קבוצת ציוד
                          </th>
                          {quarter.monthNames.map((monthName, idx) => {
                            const isCurrentMonth =
                              selectedYear === currentYear &&
                              quarter.monthIndices[idx] === currentMonthIndex;
                            return (
                              <th
                                key={monthName}
                                scope="col"
                                className={cn(
                                  'w-[24%] border-s border-[var(--border-subtle)] px-3 py-2.5 text-start font-semibold',
                                  isCurrentMonth && 'bg-accent/40 text-[var(--interactive-fg)]',
                                )}
                              >
                                {monthName}
                                {isCurrentMonth ? (
                                  <span className="ms-1.5 text-[10px] font-medium">(החודש)</span>
                                ) : null}
                              </th>
                            );
                          })}
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[var(--border-subtle)]">
                        {rows.map((row) => (
                          <tr key={`${quarter.id}-${row.groupId}`} className="hover:bg-secondary/20">
                            <td className="px-3 py-2.5 text-center">
                              <span className="mech-code text-[length:var(--fs-badge)] text-muted-foreground tabular-nums">
                                {String(row.order).padStart(2, '0')}
                              </span>
                            </td>
                            <td className="px-3 py-2.5 font-semibold text-foreground">
                              <Link
                                to="/equipment"
                                search={{q: row.searchKeyword}}
                                className="hover:text-[var(--interactive-fg)] hover:underline"
                              >
                                {row.groupName}
                              </Link>
                            </td>
                            {row.months.map((items, monthOffset) => {
                              const isCurrentMonth =
                                selectedYear === currentYear &&
                                quarter.monthIndices[monthOffset] === currentMonthIndex;
                              return (
                                <td
                                  key={`${quarter.id}-${row.groupId}-m${monthOffset}`}
                                  className={cn(
                                    'border-s border-[var(--border-subtle)] px-2.5 py-2 align-middle',
                                    isCurrentMonth && 'bg-accent/15',
                                  )}
                                >
                                  {items.length === 0 ? (
                                    <div
                                      className="text-center text-muted-foreground/45"
                                      aria-label="אין טיפול מתוכנן"
                                    >
                                      —
                                    </div>
                                  ) : (
                                    <div className="flex flex-col gap-1">
                                      {items.map((item, itemIdx) => (
                                        <span
                                          key={`${quarter.id}-${row.groupId}-m${monthOffset}-${itemIdx}`}
                                          className={cn(
                                            'inline-flex items-center gap-1.5 rounded-[var(--radius-nav)] border px-2 py-1 text-[length:var(--fs-badge)] font-medium leading-snug',
                                            FREQUENCY_ITEM_CLASS[item.frequency],
                                          )}
                                        >
                                          <span
                                            className={cn(
                                              'h-1.5 w-1.5 shrink-0 rounded-full',
                                              FREQUENCY_DOT_CLASS[item.frequency],
                                            )}
                                            aria-hidden="true"
                                          />
                                          <span>{item.label}</span>
                                        </span>
                                      ))}
                                    </div>
                                  )}
                                </td>
                              );
                            })}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </CardContent>
              </Card>
            );
          })
        )}
      </div>

      {/* Dedicated A4 Landscape Print View (1 clean page per visible quarter) */}
      <div className="print-quarter-sheet hidden print:block">
        {visibleQuarters
          .filter((entry) => entry.rows.length > 0)
          .map(({quarter, rows}, idx) => (
            <section
              key={`print-q-${quarter.id}`}
              className={cn('print-quarter-page', idx > 0 && 'print-quarter-page-break')}
            >
              <header className="print-quarter-header">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <div className="text-[11px] font-medium">
                      מרכז רפואי ברזילי · מחלקת הנדסה ואחזקה · יחידת אלקטרו־מכניקה
                    </div>
                    <h2 className="text-[17px] font-bold">
                      {quarter.title} — {selectedYear}
                    </h2>
                  </div>
                  <div className="text-end text-[11px] font-semibold tabular-nums">
                    {quarter.tabLabel}
                  </div>
                </div>
                <div className="print-quarter-legend">
                  {MAINTENANCE_SPEC_FREQUENCY_ORDER.map((freq) => (
                    <span key={freq} className="inline-flex items-center gap-1.5">
                      <span
                        className={cn('h-2 w-2 rounded-full', FREQUENCY_DOT_CLASS[freq])}
                        aria-hidden="true"
                      />
                      <span>
                        {freq === 'external'
                          ? 'חיצוני / בודק מוסמך'
                          : MAINTENANCE_SPEC_FREQUENCY_LABELS[freq]}
                      </span>
                    </span>
                  ))}
                </div>
              </header>

              <table className="print-quarter-table">
                <thead>
                  <tr>
                    <th className="w-[34px] text-center">#</th>
                    <th className="w-[22%] text-start">קבוצת ציוד</th>
                    <th className="w-[24%] text-start">{quarter.monthNames[0]}</th>
                    <th className="w-[24%] text-start">{quarter.monthNames[1]}</th>
                    <th className="w-[24%] text-start">{quarter.monthNames[2]}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={`print-row-${quarter.id}-${row.groupId}`}>
                      <td className="text-center tabular-nums">
                        {String(row.order).padStart(2, '0')}
                      </td>
                      <td className="font-bold">{row.groupName}</td>
                      {row.months.map((items, monthOffset) => (
                        <td key={`print-cell-${quarter.id}-${row.groupId}-${monthOffset}`}>
                          {items.length === 0 ? (
                            <span className="print-quarter-dash">—</span>
                          ) : (
                            <div className="flex flex-col gap-1">
                              {items.map((item, itemIdx) => (
                                <span
                                  key={`print-item-${quarter.id}-${row.groupId}-${monthOffset}-${itemIdx}`}
                                  className={FREQUENCY_PRINT_ITEM_CLASS[item.frequency]}
                                >
                                  {item.label}
                                </span>
                              ))}
                            </div>
                          )}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>

              <footer className="print-quarter-footer">
                <span>יחידת אלקטרו־מכניקה · תוכנית תחזוקה שנתית ({quarter.shortLabel})</span>
                <span className="tabular-nums">תאריך הפקה: {todayDisplay}</span>
              </footer>
            </section>
          ))}
      </div>
    </div>
  );
}
