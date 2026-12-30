import * as React from 'react';
import {Check, Printer, RotateCcw, Search, X} from 'lucide-react';
import {
  PRINTABLE_FORM_FREQUENCY_LABELS,
  PRINTABLE_FORM_FREQUENCY_ORDER,
  PRINTABLE_INSPECTION_FORMS,
  type PrintableFormFrequency,
  type PrintableFormItem,
  type PrintableInspectionForm,
} from '@shared/constants/printableForms';
import {formatDisplayDate, getTodayIso} from '@shared/domain/clock';
import {PageToolbar} from '@/components/common/PageToolbar';
import {EmptyState} from '@/components/feedback/EmptyState';
import {Badge, type BadgeProps} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {cn} from '@/lib/utils';

type FrequencyFilter = 'all' | PrintableFormFrequency;

const FREQUENCY_BADGE_VARIANT: Record<PrintableFormFrequency, BadgeProps['variant']> = {
  monthly: 'freq-monthly',
  quarterly: 'freq-quarterly',
  annual: 'freq-annual',
};

const FREQUENCY_DOT_CLASS: Record<PrintableFormFrequency, string> = {
  monthly: 'bg-[var(--freq-monthly)]',
  quarterly: 'bg-[var(--freq-quarterly)]',
  annual: 'bg-[var(--freq-annual)]',
};

const FREQUENCY_TOP_BAR_CLASS: Record<PrintableFormFrequency, string> = {
  monthly: 'bg-[var(--freq-monthly)]',
  quarterly: 'bg-[var(--freq-quarterly)]',
  annual: 'bg-[var(--freq-annual)]',
};

const FREQUENCY_ACTIVE_BTN_CLASS: Record<PrintableFormFrequency, string> = {
  monthly:
    'border-[var(--freq-monthly-border)] bg-[var(--freq-monthly-bg)] text-[var(--freq-monthly-fg)]',
  quarterly:
    'border-[var(--freq-quarterly-border)] bg-[var(--freq-quarterly-bg)] text-[var(--freq-quarterly-fg)]',
  annual:
    'border-[var(--freq-annual-border)] bg-[var(--freq-annual-bg)] text-[var(--freq-annual-fg)]',
};

const PRINT_TOP_BAR_CLASS: Record<PrintableFormFrequency, string> = {
  monthly: 'print-form-bar print-form-bar-monthly',
  quarterly: 'print-form-bar print-form-bar-quarterly',
  annual: 'print-form-bar print-form-bar-annual',
};

function FormChecklistTable({
  formId,
  items,
  colHeader,
  startIndex,
  compact,
  checkedKeys,
  onToggleKey,
  printMode = false,
}: {
  readonly formId: string;
  readonly items: readonly PrintableFormItem[];
  readonly colHeader: string;
  readonly startIndex: number;
  readonly compact?: boolean;
  readonly checkedKeys: ReadonlySet<string>;
  readonly onToggleKey: (key: string) => void;
  readonly printMode?: boolean;
}) {
  return (
    <div
      className={cn(
        printMode
          ? 'print-form-table-wrap'
          : 'overflow-hidden rounded-[var(--radius-btn-sm)] border border-border',
      )}
    >
      <table
        className={cn(
          printMode
            ? 'print-form-table'
            : 'w-full border-collapse text-start text-[length:var(--fs-secondary)]',
        )}
      >
        <thead
          className={cn(
            printMode
              ? ''
              : 'border-b border-border bg-secondary/45 text-[length:var(--fs-badge)] text-muted-foreground',
          )}
        >
          <tr>
            <th scope="col" className="w-10 px-2 py-2 text-center font-semibold">
              #
            </th>
            <th scope="col" className="px-2.5 py-2 text-start font-semibold">
              {colHeader}
            </th>
            <th scope="col" className="w-14 px-2 py-2 text-center font-semibold">
              בוצע
            </th>
          </tr>
        </thead>
        <tbody className={printMode ? '' : 'divide-y divide-[var(--border-subtle)]'}>
          {items.map((item, idx) => {
            const absoluteIdx = startIndex + idx + 1;
            const checkKey = `${formId}:${absoluteIdx}`;
            const isChecked = checkedKeys.has(checkKey);
            return (
              <tr key={checkKey} className={printMode ? '' : 'hover:bg-secondary/20'}>
                <td
                  className={cn(
                    'text-center tabular-nums',
                    printMode
                      ? ''
                      : cn('px-2 text-[length:var(--fs-badge)] text-muted-foreground', compact ? 'py-1.5' : 'py-2'),
                  )}
                >
                  {absoluteIdx}
                </td>
                <td
                  className={cn(
                    printMode ? '' : cn('px-2.5 text-foreground', compact ? 'py-1.5' : 'py-2'),
                  )}
                >
                  <span className="font-medium">{item.label}</span>
                  {item.detail ? (
                    <span
                      className={cn(
                        'ms-1.5 font-normal',
                        printMode
                          ? 'print-form-detail'
                          : 'text-[length:var(--fs-badge)] text-muted-foreground',
                      )}
                    >
                      ({item.detail})
                    </span>
                  ) : null}
                </td>
                <td
                  className={cn(
                    'text-center',
                    printMode ? '' : cn('px-2', compact ? 'py-1.5' : 'py-2'),
                  )}
                >
                  {printMode ? (
                    <span
                      className={cn('print-form-checkbox', isChecked && 'print-form-checkbox-on')}
                      aria-hidden="true"
                    >
                      {isChecked ? '✓' : ''}
                    </span>
                  ) : (
                    <label className="relative mx-auto inline-flex h-5 w-5 cursor-pointer items-center justify-center">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        aria-label={`סימון ${item.label} כבוצע בתצוגה המקדימה`}
                        onChange={() => onToggleKey(checkKey)}
                        className="peer sr-only"
                      />
                      <span
                        aria-hidden="true"
                        className={cn(
                          'inline-flex h-5 w-5 items-center justify-center rounded-[4px] border transition-colors peer-focus-visible:ring-2 peer-focus-visible:ring-ring peer-focus-visible:ring-offset-1',
                          isChecked
                            ? 'border-primary bg-primary text-primary-foreground'
                            : 'border-border bg-card hover:border-[var(--interactive-fg)]/60',
                        )}
                      >
                        {isChecked ? <Check className="h-3.5 w-3.5" strokeWidth={2.5} /> : null}
                      </span>
                    </label>
                  )}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function PrintableFormCard({
  form,
  checkedKeys,
  onToggleKey,
  showNotes,
  showSignature,
  printedDate,
  printMode = false,
  pageBreakBefore = false,
}: {
  readonly form: PrintableInspectionForm;
  readonly checkedKeys: ReadonlySet<string>;
  readonly onToggleKey: (key: string) => void;
  readonly showNotes: boolean;
  readonly showSignature: boolean;
  readonly printedDate: string;
  readonly printMode?: boolean;
  readonly pageBreakBefore?: boolean;
}) {
  const mid = form.split ? Math.ceil(form.items.length / 2) : form.items.length;

  const tablesNode = form.split ? (
    <div className={printMode ? 'print-form-grid' : 'grid grid-cols-1 gap-3 lg:grid-cols-2'}>
      <FormChecklistTable
        formId={form.id}
        items={form.items.slice(0, mid)}
        colHeader={form.colHeader}
        startIndex={0}
        compact={form.compact}
        checkedKeys={checkedKeys}
        onToggleKey={onToggleKey}
        printMode={printMode}
      />
      <FormChecklistTable
        formId={form.id}
        items={form.items.slice(mid)}
        colHeader={form.colHeader}
        startIndex={mid}
        compact={form.compact}
        checkedKeys={checkedKeys}
        onToggleKey={onToggleKey}
        printMode={printMode}
      />
    </div>
  ) : (
    <FormChecklistTable
      formId={form.id}
      items={form.items}
      colHeader={form.colHeader}
      startIndex={0}
      compact={form.compact}
      checkedKeys={checkedKeys}
      onToggleKey={onToggleKey}
      printMode={printMode}
    />
  );

  if (printMode) {
    return (
      <article className={cn('print-form-page', pageBreakBefore && 'print-form-page-break')}>
        <div className={PRINT_TOP_BAR_CLASS[form.frequency]} />
        <header className="print-form-header">
          <div className="flex items-start justify-between gap-4">
            <div className="space-y-0.5">
              <div className="text-[10.5px] font-medium">
                מרכז רפואי ברזילי · מחלקת הנדסה ואחזקה · יחידת אלקטרו־מכניקה
              </div>
              <h2 className="text-[18px] font-bold leading-tight">{form.title}</h2>
            </div>
            <div className="flex shrink-0 items-center gap-1.5">
              {form.weekLabel ? (
                <span className="print-form-tag">{form.weekLabel}</span>
              ) : null}
              <span className="print-form-tag">
                {PRINTABLE_FORM_FREQUENCY_LABELS[form.frequency]}
              </span>
            </div>
          </div>
          <div className="print-form-period">
            <span>חודש / רבעון:</span>
            <span className="print-form-period-line" />
          </div>
        </header>

        <div className="print-form-body">
          {tablesNode}

          {form.params && form.params.length > 0 ? (
            <div className="print-form-params">
              <div className="print-form-params-title">פרמטרים לבדיקה</div>
              <div className="print-form-params-list">{form.params.join('  •  ')}</div>
            </div>
          ) : null}

          {showNotes ? (
            <div className="print-form-notes">
              <div className="print-form-notes-title">הערות</div>
              <div className={cn('print-form-notes-lines', form.compact && 'print-form-notes-compact')}>
                <div className="print-form-notes-line" />
                <div className="print-form-notes-line" />
                <div className="print-form-notes-line" />
              </div>
            </div>
          ) : null}
        </div>

        <footer className="print-form-bottom">
          {showSignature ? (
            <div className="print-form-sig">
              <div>
                <div className="print-form-sig-label">שם</div>
                <div className="print-form-sig-line" />
              </div>
              <div>
                <div className="print-form-sig-label">תאריך</div>
                <div className="print-form-sig-line" />
              </div>
              <div>
                <div className="print-form-sig-label">חתימה</div>
                <div className="print-form-sig-line" />
              </div>
            </div>
          ) : null}
          <div className="print-form-footer">
            <span>יחידת אלקטרו־מכניקה · טופס ביקורת שטח</span>
            <span className="tabular-nums">הופק: {printedDate}</span>
          </div>
        </footer>
      </article>
    );
  }

  return (
    <Card className="overflow-hidden">
      <div className={cn('h-1 w-full', FREQUENCY_TOP_BAR_CLASS[form.frequency])} aria-hidden="true" />
      <div className="space-y-4 p-4 sm:p-5">
        <div className="flex flex-col gap-2 border-b border-[var(--border-subtle)] pb-3 sm:flex-row sm:items-start sm:justify-between">
          <div className="space-y-0.5">
            <div className="text-[length:var(--fs-badge)] font-medium text-muted-foreground">
              מרכז רפואי ברזילי · מחלקת הנדסה ואחזקה · יחידת אלקטרו־מכניקה
            </div>
            <h2 className="text-[length:var(--fs-section-title)] font-bold text-foreground">
              {form.title}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {form.weekLabel ? <Badge variant="outline">{form.weekLabel}</Badge> : null}
            <Badge variant={FREQUENCY_BADGE_VARIANT[form.frequency]}>
              <span
                className={cn('h-1.5 w-1.5 shrink-0 rounded-full', FREQUENCY_DOT_CLASS[form.frequency])}
                aria-hidden="true"
              />
              <span>{PRINTABLE_FORM_FREQUENCY_LABELS[form.frequency]}</span>
            </Badge>
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
          <span>{form.items.length} שורות בדיקה</span>
          <span>חודש / רבעון: ________________</span>
        </div>

        {tablesNode}

        {form.params && form.params.length > 0 ? (
          <div className="rounded-[var(--radius-btn-sm)] border border-[var(--border-subtle)] bg-secondary/30 p-3">
            <div className="text-[length:var(--fs-badge)] font-semibold text-foreground">
              פרמטרים לבדיקה
            </div>
            <div className="mt-1 text-[length:var(--fs-secondary)] leading-relaxed text-muted-foreground">
              {form.params.join('  ·  ')}
            </div>
          </div>
        ) : null}

        {showNotes ? (
          <div className="space-y-2 rounded-[var(--radius-btn-sm)] border border-[var(--border-subtle)] p-3">
            <div className="text-[length:var(--fs-badge)] font-semibold text-foreground">הערות</div>
            <div className="space-y-3 pt-1" aria-hidden="true">
              <div className="border-b border-dashed border-border" />
              <div className="border-b border-dashed border-border" />
              <div className="border-b border-dashed border-border" />
            </div>
          </div>
        ) : null}

        {showSignature ? (
          <div className="grid grid-cols-3 gap-4 border-t border-[var(--border-subtle)] pt-3 text-[length:var(--fs-badge)] text-muted-foreground">
            <div>
              <div className="font-semibold text-foreground">שם</div>
              <div className="mt-5 border-b border-border" aria-hidden="true" />
            </div>
            <div>
              <div className="font-semibold text-foreground">תאריך</div>
              <div className="mt-5 border-b border-border" aria-hidden="true" />
            </div>
            <div>
              <div className="font-semibold text-foreground">חתימה</div>
              <div className="mt-5 border-b border-border" aria-hidden="true" />
            </div>
          </div>
        ) : null}
      </div>
    </Card>
  );
}

export function PrintableFormsView() {
  const [frequencyFilter, setFrequencyFilter] = React.useState<FrequencyFilter>('all');
  const [selectedFormId, setSelectedFormId] = React.useState<string>('all');
  const [query, setQuery] = React.useState('');
  const [showNotes, setShowNotes] = React.useState(true);
  const [showSignature, setShowSignature] = React.useState(true);
  const [checkedKeys, setCheckedKeys] = React.useState<ReadonlySet<string>>(() => new Set());

  const todayDisplay = React.useMemo(() => formatDisplayDate(getTodayIso()), []);

  const countsByFrequency = React.useMemo(() => {
    const counts: Record<PrintableFormFrequency, number> = {
      monthly: 0,
      quarterly: 0,
      annual: 0,
    };
    for (const form of PRINTABLE_INSPECTION_FORMS) {
      counts[form.frequency] += 1;
    }
    return counts;
  }, []);

  const matchingForms = React.useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return PRINTABLE_INSPECTION_FORMS.filter((form) => {
      if (frequencyFilter !== 'all' && form.frequency !== frequencyFilter) {
        return false;
      }
      if (!normalized) return true;
      const haystack = [
        form.tabLabel,
        form.title,
        form.weekLabel ?? '',
        ...form.items.map((it) => `${it.label} ${it.detail ?? ''}`),
        ...(form.params ?? []),
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalized);
    });
  }, [frequencyFilter, query]);

  const displayedForms = React.useMemo(() => {
    if (selectedFormId === 'all') return matchingForms;
    const single = matchingForms.find((form) => form.id === selectedFormId);
    return single ? [single] : matchingForms;
  }, [matchingForms, selectedFormId]);

  const toggleCheckedKey = React.useCallback((key: string) => {
    setCheckedKeys((prev) => {
      const next = new Set(prev);
      if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      return next;
    });
  }, []);

  const clearFilters = () => {
    setFrequencyFilter('all');
    setSelectedFormId('all');
    setQuery('');
  };

  const hasFilters = frequencyFilter !== 'all' || selectedFormId !== 'all' || query.trim().length > 0;

  return (
    <div className="space-y-4">
      {/* Screen Toolbar & Toggles */}
      <div className="no-print space-y-3">
        <PageToolbar
          start={
            <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="חיפוש טופס, מחלקה או סעיף..."
                aria-label="חיפוש בטפסי A4 להדפסה"
                className="pe-9 ps-9"
              />
              {query ? (
                <button
                  type="button"
                  onClick={() => setQuery('')}
                  aria-label="ניקוי חיפוש בטפסי הדפסה"
                  className="absolute end-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                >
                  <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                </button>
              ) : null}
            </div>
          }
          end={
            <div className="flex flex-wrap items-center gap-2">
              <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
                <legend className="sr-only">סינון טפסים לפי תדירות</legend>
                <button
                  type="button"
                  onClick={() => {
                    setFrequencyFilter('all');
                    setSelectedFormId('all');
                  }}
                  aria-pressed={frequencyFilter === 'all'}
                  className={cn(
                    'inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-2.5 text-[length:var(--fs-badge)] font-medium transition-colors',
                    frequencyFilter === 'all'
                      ? 'border-[var(--interactive-fg)]/45 bg-secondary text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  <span>הכל</span>
                  <span className="mech-code tabular-nums opacity-75">
                    {PRINTABLE_INSPECTION_FORMS.length}
                  </span>
                </button>
                {PRINTABLE_FORM_FREQUENCY_ORDER.map((freq) => {
                  const active = frequencyFilter === freq;
                  return (
                    <button
                      key={freq}
                      type="button"
                      onClick={() => {
                        setFrequencyFilter(active ? 'all' : freq);
                        setSelectedFormId('all');
                      }}
                      aria-pressed={active}
                      className={cn(
                        'inline-flex h-8 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-2.5 text-[length:var(--fs-badge)] font-medium transition-colors',
                        active
                          ? FREQUENCY_ACTIVE_BTN_CLASS[freq]
                          : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                      )}
                    >
                      <span
                        className={cn('h-1.5 w-1.5 shrink-0 rounded-full', FREQUENCY_DOT_CLASS[freq])}
                        aria-hidden="true"
                      />
                      <span>{PRINTABLE_FORM_FREQUENCY_LABELS[freq]}</span>
                      <span className="mech-code tabular-nums opacity-75">
                        {countsByFrequency[freq]}
                      </span>
                    </button>
                  );
                })}
              </fieldset>

              <Button type="button" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" strokeWidth={1.75} />
                <span>
                  {displayedForms.length === 1
                    ? 'הדפסת טופס (A4)'
                    : `הדפסת ${displayedForms.length} טפסים (A4)`}
                </span>
              </Button>
            </div>
          }
        />

        {/* Quick selector chips for the 14 forms */}
        {matchingForms.length > 0 ? (
          <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
            <legend className="sr-only">בחירת טופס ביקורת להצגה ולהדפסה</legend>
            <button
              type="button"
              onClick={() => setSelectedFormId('all')}
              aria-pressed={selectedFormId === 'all'}
              className={cn(
                'inline-flex h-7 cursor-pointer items-center whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-2.5 text-[length:var(--fs-badge)] font-medium transition-colors',
                selectedFormId === 'all'
                  ? 'border-[var(--interactive-fg)]/45 bg-secondary text-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              )}
            >
              כל הטפסים ({matchingForms.length})
            </button>
            {matchingForms.map((form) => {
              const active = selectedFormId === form.id;
              return (
                <button
                  key={form.id}
                  type="button"
                  onClick={() => setSelectedFormId(active ? 'all' : form.id)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-2.5 text-[length:var(--fs-badge)] font-medium transition-colors',
                    active
                      ? FREQUENCY_ACTIVE_BTN_CLASS[form.frequency]
                      : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  <span
                    className={cn('h-1.5 w-1.5 shrink-0 rounded-full', FREQUENCY_DOT_CLASS[form.frequency])}
                    aria-hidden="true"
                  />
                  <span>{form.tabLabel}</span>
                </button>
              );
            })}
          </fieldset>
        ) : null}

        {/* Quiet print options strip */}
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-btn-sm)] border border-[var(--border-subtle)] bg-secondary/20 px-3 py-2 text-[length:var(--fs-badge)] text-muted-foreground">
          <div className="flex flex-wrap items-center gap-4">
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showNotes}
                onChange={(e) => setShowNotes(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--primary)]"
              />
              <span>תיבת הערות</span>
            </label>
            <label className="inline-flex cursor-pointer items-center gap-1.5">
              <input
                type="checkbox"
                checked={showSignature}
                onChange={(e) => setShowSignature(e.target.checked)}
                className="h-3.5 w-3.5 accent-[var(--primary)]"
              />
              <span>שורת שם / תאריך / חתימה</span>
            </label>
          </div>
          <div className="flex items-center gap-3">
            {checkedKeys.size > 0 ? (
              <button
                type="button"
                onClick={() => setCheckedKeys(new Set())}
                className="cursor-pointer font-medium text-[var(--interactive-fg)] hover:underline"
              >
                ניקוי סימונים ({checkedKeys.size})
              </button>
            ) : null}
            {hasFilters ? (
              <button
                type="button"
                onClick={clearFilters}
                className="cursor-pointer font-medium text-foreground hover:underline"
              >
                איפוס סינון
              </button>
            ) : null}
            <span className="hidden sm:inline">
              טפסים להדפסה בלבד — חתימה ותיעוד רשמי מבוצעים בטאב ״ביצוע ביקורת״.
            </span>
          </div>
        </div>
      </div>

      {/* Screen Preview */}
      <div className="space-y-4 print:hidden">
        {displayedForms.length === 0 ? (
          <Card>
            <EmptyState
              icon={Search}
              title="לא נמצאו טפסי ביקורת תואמים"
              description="נסו לשנות את מילות החיפוש או לבחור תדירות אחרת."
              action={
                <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                  <span>הצגת כל הטפסים</span>
                </Button>
              }
            />
          </Card>
        ) : (
          displayedForms.map((form) => (
            <PrintableFormCard
              key={form.id}
              form={form}
              checkedKeys={checkedKeys}
              onToggleKey={toggleCheckedKey}
              showNotes={showNotes}
              showSignature={showSignature}
              printedDate={todayDisplay}
            />
          ))
        )}
      </div>

      {/* Dedicated A4 Portrait Print Sheets */}
      <div className="print-form-sheet hidden print:block">
        {displayedForms.map((form, idx) => (
          <PrintableFormCard
            key={`print-${form.id}`}
            form={form}
            checkedKeys={checkedKeys}
            onToggleKey={toggleCheckedKey}
            showNotes={showNotes}
            showSignature={showSignature}
            printedDate={todayDisplay}
            printMode
            pageBreakBefore={idx > 0}
          />
        ))}
      </div>
    </div>
  );
}
