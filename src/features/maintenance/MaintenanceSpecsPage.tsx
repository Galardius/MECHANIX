import * as React from 'react';
import {Link} from '@tanstack/react-router';
import {ArrowUpLeft, Calendar, Printer, RotateCcw, Search, X} from 'lucide-react';
import {
  MAINTENANCE_SPECS,
  MAINTENANCE_SPEC_FREQUENCY_LABELS,
  MAINTENANCE_SPEC_FREQUENCY_ORDER,
  type MaintenanceSpecFrequency,
  type MaintenanceSpecGroup,
} from '@shared/constants/maintenanceSpecs';
import {formatDisplayDate, getTodayIso} from '@shared/domain/clock';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
import {EmptyState} from '@/components/feedback/EmptyState';
import {Badge, type BadgeProps} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {cn} from '@/lib/utils';

type FrequencyFilter = 'all' | MaintenanceSpecFrequency;

const FREQUENCY_BADGE_VARIANT: Record<MaintenanceSpecFrequency, BadgeProps['variant']> = {
  monthly: 'freq-monthly',
  quarterly: 'freq-quarterly',
  annual: 'freq-annual',
  external: 'freq-vendor',
};

const FREQUENCY_DOT_CLASS: Record<MaintenanceSpecFrequency, string> = {
  monthly: 'bg-[var(--freq-monthly)]',
  quarterly: 'bg-[var(--freq-quarterly)]',
  annual: 'bg-[var(--freq-annual)]',
  external: 'bg-[var(--freq-vendor)]',
};

const FREQUENCY_ACTIVE_BUTTON_CLASS: Record<MaintenanceSpecFrequency, string> = {
  monthly:
    'border-[var(--freq-monthly-border)] bg-[var(--freq-monthly-bg)] text-[var(--freq-monthly-fg)]',
  quarterly:
    'border-[var(--freq-quarterly-border)] bg-[var(--freq-quarterly-bg)] text-[var(--freq-quarterly-fg)]',
  annual:
    'border-[var(--freq-annual-border)] bg-[var(--freq-annual-bg)] text-[var(--freq-annual-fg)]',
  external:
    'border-[var(--freq-vendor-border)] bg-[var(--freq-vendor-bg)] text-[var(--freq-vendor-fg)]',
};

const FREQUENCY_PRINT_BADGE_CLASS: Record<MaintenanceSpecFrequency, string> = {
  monthly: 'print-spec-freq print-spec-freq-monthly',
  quarterly: 'print-spec-freq print-spec-freq-quarterly',
  annual: 'print-spec-freq print-spec-freq-annual',
  external: 'print-spec-freq print-spec-freq-external',
};

const PAGE_ONE_MAX_ORDER = 7;

function formatGroupOrder(order: number): string {
  return String(order).padStart(2, '0');
}

interface FilteredSpecGroup {
  readonly group: MaintenanceSpecGroup;
  readonly visibleDuties: MaintenanceSpecGroup['duties'];
}

function PrintSpecHeader({
  pageNumber,
  totalPages,
  filterSummary,
}: {
  readonly pageNumber: number;
  readonly totalPages: number;
  readonly filterSummary: string | null;
}) {
  return (
    <header className="print-spec-header">
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-0.5">
          <div className="text-[11px] font-medium text-muted-foreground">
            מרכז רפואי ברזילי · מחלקת הנדסה ואחזקה · יחידת אלקטרו־מכניקה
          </div>
          <h1 className="text-lg font-bold tracking-tight text-foreground">
            מפרט טיפולים ותחזוקה מונעת לפי קבוצת ציוד
          </h1>
        </div>
        <div className="text-end text-[11px] text-muted-foreground">
          <div className="font-semibold text-foreground tabular-nums">
            עמוד {pageNumber} מתוך {totalPages}
          </div>
          {filterSummary ? <div>{filterSummary}</div> : <div>13 קבוצות ציוד</div>}
        </div>
      </div>

      <div className="print-spec-legend">
        {MAINTENANCE_SPEC_FREQUENCY_ORDER.map((freq) => (
          <span key={freq} className="inline-flex items-center gap-1.5">
            <span className={cn('h-2 w-2 rounded-full', FREQUENCY_DOT_CLASS[freq])} aria-hidden="true" />
            <span>
              {freq === 'external' ? 'חיצוני / בודק מוסמך' : MAINTENANCE_SPEC_FREQUENCY_LABELS[freq]}
            </span>
          </span>
        ))}
      </div>
    </header>
  );
}

function PrintSpecCard({item}: {readonly item: FilteredSpecGroup}) {
  const {group, visibleDuties} = item;
  return (
    <section className="print-spec-card">
      <div className="print-spec-card-head">
        <div className="flex items-center gap-2">
          <span className="mech-code text-[11px] font-semibold tabular-nums">
            {formatGroupOrder(group.order)}
          </span>
          <h2 className="text-[13px] font-bold">{group.name}</h2>
        </div>
        <span className="text-[11px]">{group.domain}</span>
      </div>
      <div className="print-spec-card-body">
        {visibleDuties.map((duty, idx) => (
          <div key={`${group.id}-${duty.frequency}-${idx}`} className="print-spec-duty-row">
            <span className={FREQUENCY_PRINT_BADGE_CLASS[duty.frequency]}>
              {MAINTENANCE_SPEC_FREQUENCY_LABELS[duty.frequency]}
            </span>
            <p className="text-[11.5px] leading-[1.45]">{duty.text}</p>
          </div>
        ))}
      </div>
    </section>
  );
}

function PrintSpecFooter({printedDate}: {readonly printedDate: string}) {
  return (
    <footer className="print-spec-footer">
      <span>יחידת אלקטרו־מכניקה · מפרט טיפולים מאוחד</span>
      <span className="tabular-nums">תאריך הפקה: {printedDate}</span>
    </footer>
  );
}

export function MaintenanceSpecsPage() {
  const [query, setQuery] = React.useState('');
  const [frequencyFilter, setFrequencyFilter] = React.useState<FrequencyFilter>('all');

  const todayDisplay = React.useMemo(() => formatDisplayDate(getTodayIso()), []);

  const countsByFrequency = React.useMemo(() => {
    const counts: Record<MaintenanceSpecFrequency, number> = {
      monthly: 0,
      quarterly: 0,
      annual: 0,
      external: 0,
    };
    for (const group of MAINTENANCE_SPECS) {
      for (const freq of MAINTENANCE_SPEC_FREQUENCY_ORDER) {
        if (group.duties.some((duty) => duty.frequency === freq)) {
          counts[freq] += 1;
        }
      }
    }
    return counts;
  }, []);

  const filteredGroups = React.useMemo<FilteredSpecGroup[]>(() => {
    const normalized = query.trim().toLowerCase();
    const results: FilteredSpecGroup[] = [];

    for (const group of MAINTENANCE_SPECS) {
      const dutiesByFreq =
        frequencyFilter === 'all'
          ? group.duties
          : group.duties.filter((duty) => duty.frequency === frequencyFilter);

      if (dutiesByFreq.length === 0) {
        continue;
      }

      if (normalized) {
        const groupMatches =
          group.name.toLowerCase().includes(normalized) ||
          group.domain.toLowerCase().includes(normalized) ||
          group.searchKeyword.toLowerCase().includes(normalized);
        const matchingDuties = dutiesByFreq.filter((duty) =>
          duty.text.toLowerCase().includes(normalized),
        );

        if (!groupMatches && matchingDuties.length === 0) {
          continue;
        }

        results.push({
          group,
          visibleDuties: groupMatches ? dutiesByFreq : matchingDuties,
        });
      } else {
        results.push({
          group,
          visibleDuties: dutiesByFreq,
        });
      }
    }

    return results;
  }, [query, frequencyFilter]);

  const totalVisibleDuties = React.useMemo(
    () => filteredGroups.reduce((sum, item) => sum + item.visibleDuties.length, 0),
    [filteredGroups],
  );

  const hasFilters = query.trim().length > 0 || frequencyFilter !== 'all';

  const resetFilters = () => {
    setQuery('');
    setFrequencyFilter('all');
  };

  // Unfiltered full specification splits cleanly into 2 balanced A4 portrait pages (01–07 and 08–13)
  const printPages = React.useMemo<FilteredSpecGroup[][]>(() => {
    if (filteredGroups.length === 0) return [];
    if (!hasFilters) {
      const firstPage = filteredGroups.filter((item) => item.group.order <= PAGE_ONE_MAX_ORDER);
      const secondPage = filteredGroups.filter((item) => item.group.order > PAGE_ONE_MAX_ORDER);
      return secondPage.length > 0 ? [firstPage, secondPage] : [firstPage];
    }
    return [filteredGroups];
  }, [filteredGroups, hasFilters]);

  const printFilterSummary = React.useMemo(() => {
    if (!hasFilters) return null;
    const parts: string[] = [];
    if (frequencyFilter !== 'all') {
      parts.push(`תדירות: ${MAINTENANCE_SPEC_FREQUENCY_LABELS[frequencyFilter]}`);
    }
    if (query.trim()) {
      parts.push(`חיפוש: "${query.trim()}"`);
    }
    return parts.join(' · ');
  }, [hasFilters, frequencyFilter, query]);

  return (
    <PageContainer maxWidth="dashboard">
      {/* Interactive Screen Experience */}
      <div className="space-y-4 print:hidden">
        <PageHeader
          title="מפרט טיפולים"
          description="מפרט תחזוקה מונעת מאוחד לפי קבוצת ציוד ותדירות (חודשי, תלת־חודשי, שנתי וגורם חיצוני)."
          actions={
            <>
              <Button asChild variant="secondary" size="sm">
                <Link to="/maintenance">
                  <Calendar className="h-4 w-4" strokeWidth={1.75} />
                  <span>לוח טיפולים</span>
                </Link>
              </Button>
              <Button type="button" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" strokeWidth={1.75} />
                <span>הדפסה / PDF (A4)</span>
              </Button>
            </>
          }
        />

        <PageToolbar
          start={
            <div className="relative min-w-[220px] flex-1 sm:max-w-sm">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חיפוש קבוצת ציוד, פעולת טיפול או ספק..."
                aria-label="חיפוש במפרט הטיפולים"
                className="pe-9 ps-9"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="ניקוי חיפוש"
                  className="absolute end-2.5 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              ) : null}
            </div>
          }
          end={
            <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
              <legend className="sr-only">סינון לפי תדירות טיפול</legend>
              <button
                type="button"
                onClick={() => setFrequencyFilter('all')}
                aria-pressed={frequencyFilter === 'all'}
                className={cn(
                  'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-3 text-[length:var(--fs-badge)] font-medium transition-colors',
                  frequencyFilter === 'all'
                    ? 'border-[var(--interactive-fg)]/45 bg-secondary text-foreground'
                    : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                )}
              >
                <span>הכל</span>
                <span className="mech-code text-[length:var(--fs-badge)] tabular-nums opacity-75">
                  {MAINTENANCE_SPECS.length}
                </span>
              </button>

              {MAINTENANCE_SPEC_FREQUENCY_ORDER.map((freq) => {
                const active = frequencyFilter === freq;
                return (
                  <button
                    key={freq}
                    type="button"
                    onClick={() => setFrequencyFilter(active ? 'all' : freq)}
                    aria-pressed={active}
                    className={cn(
                      'inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-3 text-[length:var(--fs-badge)] font-medium transition-colors',
                      active
                        ? FREQUENCY_ACTIVE_BUTTON_CLASS[freq]
                        : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                    )}
                  >
                    <span
                      className={cn('h-2 w-2 shrink-0 rounded-full', FREQUENCY_DOT_CLASS[freq])}
                      aria-hidden="true"
                    />
                    <span>{MAINTENANCE_SPEC_FREQUENCY_LABELS[freq]}</span>
                    <span className="mech-code text-[length:var(--fs-badge)] tabular-nums opacity-75">
                      {countsByFrequency[freq]}
                    </span>
                  </button>
                );
              })}
            </fieldset>
          }
        />

        {/* Quiet unboxed summary line */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-0.5 text-[length:var(--fs-badge)] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-2 tabular-nums">
            <span>
              מציג <strong className="font-semibold text-foreground">{filteredGroups.length}</strong>{' '}
              מתוך {MAINTENANCE_SPECS.length} קבוצות ציוד
            </span>
            <span aria-hidden="true">·</span>
            <span>
              <strong className="font-semibold text-foreground">{totalVisibleDuties}</strong> סעיפי
              תחזוקה
            </span>
          </div>
          {hasFilters ? (
            <Button type="button" variant="ghost" size="xs" onClick={resetFilters}>
              <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>איפוס סינון</span>
            </Button>
          ) : null}
        </div>

        {/* Specification Cards Grid */}
        {filteredGroups.length === 0 ? (
          <Card>
            <EmptyState
              icon={Search}
              title="לא נמצאו סעיפי מפרט תואמים"
              description="נסו לשנות את מילות החיפוש או לאפס את סינון התדירות כדי לראות את כל 13 קבוצות הציוד."
              action={
                <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                  <span>הצגת כל המפרט</span>
                </Button>
              }
            />
          </Card>
        ) : (
          <div className="grid grid-cols-1 gap-4 xl:grid-cols-2">
            {filteredGroups.map(({group, visibleDuties}) => {
              const cardAccentFreq =
                visibleDuties.every((d) => d.frequency === 'external')
                  ? 'external'
                  : (visibleDuties[0]?.frequency ?? 'monthly');
              return (
              <Card key={group.id} className="flex flex-col overflow-hidden">
                <div
                  className={cn('h-1 w-full', FREQUENCY_DOT_CLASS[cardAccentFreq])}
                  aria-hidden="true"
                />
                <CardHeader className="flex-row items-center justify-between gap-3 space-y-0 border-b border-[var(--border-subtle)] bg-secondary/30 px-4 py-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className="mech-code inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-[var(--radius-btn-sm)] border border-border bg-card text-[length:var(--fs-badge)] font-semibold text-muted-foreground tabular-nums"
                      aria-hidden="true"
                    >
                      {formatGroupOrder(group.order)}
                    </span>
                    <div className="min-w-0">
                      <CardTitle className="truncate text-[length:var(--fs-card-title)]">
                        {group.name}
                      </CardTitle>
                      <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                        {group.domain}
                      </div>
                    </div>
                  </div>

                  <Link
                    to="/equipment"
                    search={{q: group.searchKeyword}}
                    className="inline-flex shrink-0 items-center gap-1 whitespace-nowrap rounded-[var(--radius-btn-sm)] border border-border bg-card px-2.5 py-1 text-[length:var(--fs-badge)] font-medium text-muted-foreground transition-colors hover:border-[var(--interactive-fg)]/45 hover:text-foreground"
                  >
                    <span>לציוד</span>
                    <ArrowUpLeft className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden="true" />
                  </Link>
                </CardHeader>

                <CardContent className="flex-1 p-0">
                  <ul className="divide-y divide-[var(--border-subtle)]">
                    {visibleDuties.map((duty, idx) => (
                      <li
                        key={`${group.id}-${duty.frequency}-${idx}`}
                        className="grid grid-cols-1 items-start gap-2 px-4 py-3 sm:grid-cols-[6.25rem_minmax(0,1fr)] sm:gap-3.5"
                      >
                        <div className="pt-0.5">
                          <Badge
                            variant={FREQUENCY_BADGE_VARIANT[duty.frequency]}
                            className="w-fit justify-center sm:w-full"
                          >
                            <span
                              className={cn(
                                'h-1.5 w-1.5 shrink-0 rounded-full',
                                FREQUENCY_DOT_CLASS[duty.frequency],
                              )}
                              aria-hidden="true"
                            />
                            <span>{MAINTENANCE_SPEC_FREQUENCY_LABELS[duty.frequency]}</span>
                          </Badge>
                        </div>
                        <p className="text-[length:var(--fs-secondary)] leading-relaxed text-foreground">
                          {duty.text}
                        </p>
                      </li>
                    ))}
                  </ul>
                </CardContent>
              </Card>
              );
            })}
          </div>
        )}
      </div>

      {/* Dedicated A4 Portrait Print Layout */}
      <div className="print-spec-sheet hidden print:block">
        {printPages.map((pageGroups, pageIdx) => (
          <div
            key={`print-page-${pageIdx}`}
            className={cn('print-spec-page', pageIdx > 0 && 'print-spec-page-break')}
          >
            <PrintSpecHeader
              pageNumber={pageIdx + 1}
              totalPages={printPages.length}
              filterSummary={printFilterSummary}
            />
            <div className="print-spec-stack">
              {pageGroups.map((item) => (
                <PrintSpecCard key={`print-${item.group.id}`} item={item} />
              ))}
            </div>
            <PrintSpecFooter printedDate={todayDisplay} />
          </div>
        ))}
      </div>
    </PageContainer>
  );
}
