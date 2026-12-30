import * as React from 'react';
import {Printer, RotateCcw, Search, X} from 'lucide-react';
import {
  DEPARTMENT_BEDS_RECORDS,
  EQUIPMENT_MAPPING_DOMAINS,
  EQUIPMENT_MAPPING_RECORDS,
  EQUIPMENT_SERIAL_RECORDS,
  type DepartmentBedsRecord,
  type EquipmentMappingRecord,
  type EquipmentSerialRecord,
} from '@shared/constants/equipmentMapping';
import {formatDisplayDate, getTodayIso} from '@shared/domain/clock';
import {PageToolbar} from '@/components/common/PageToolbar';
import {EmptyState} from '@/components/feedback/EmptyState';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {cn} from '@/lib/utils';

type MappingSubView = 'all' | 'equip' | 'serials' | 'beds';

const SUB_VIEW_OPTIONS: readonly {readonly id: MappingSubView; readonly label: string}[] = [
  {id: 'all', label: 'מיפוי מלא'},
  {id: 'equip', label: 'מערכות וציוד'},
  {id: 'serials', label: 'מספרים סידוריים'},
  {id: 'beds', label: 'מיטות ולולים'},
];

function computeTotals() {
  const totalEquipUnits = EQUIPMENT_MAPPING_RECORDS.reduce((sum, row) => sum + row.qty, 0);
  const totalBedsElec = DEPARTMENT_BEDS_RECORDS.reduce((sum, row) => sum + row.electric, 0);
  const totalBedsExam = DEPARTMENT_BEDS_RECORDS.reduce((sum, row) => sum + row.exam, 0);
  const totalBedsCribs = DEPARTMENT_BEDS_RECORDS.reduce((sum, row) => sum + row.cribs, 0);
  const totalBedsAll = DEPARTMENT_BEDS_RECORDS.reduce((sum, row) => sum + row.total, 0);
  const domainUnitTotals = new Map<string, number>();
  for (const row of EQUIPMENT_MAPPING_RECORDS) {
    domainUnitTotals.set(row.domain, (domainUnitTotals.get(row.domain) ?? 0) + row.qty);
  }
  return {
    totalEquipUnits,
    totalBedsElec,
    totalBedsExam,
    totalBedsCribs,
    totalBedsAll,
    grandTotal: totalEquipUnits + totalBedsAll,
    domainUnitTotals,
  };
}

function KpiCard({
  label,
  value,
  subtext,
}: {
  readonly label: string;
  readonly value: number;
  readonly subtext: string;
}) {
  return (
    <Card className="p-4">
      <div className="text-[length:var(--fs-badge)] font-medium text-muted-foreground">{label}</div>
      <div className="mech-code mt-1.5 text-[1.65rem] font-bold leading-none text-foreground tabular-nums">
        {value.toLocaleString('he-IL')}
      </div>
      <div className="mt-1.5 text-[length:var(--fs-badge)] text-muted-foreground">{subtext}</div>
    </Card>
  );
}

function DomainEquipmentTable({
  domain,
  rows,
}: {
  readonly domain: string;
  readonly rows: readonly EquipmentMappingRecord[];
}) {
  const domainUnits = rows.reduce((sum, row) => sum + row.qty, 0);
  return (
    <Card className="print-mapping-section overflow-hidden">
      <div className="h-1 w-full bg-[var(--interactive-fg)]" aria-hidden="true" />
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 border-b border-[var(--border-subtle)] bg-secondary/25 px-4 py-3">
        <CardTitle className="text-[length:var(--fs-card-title)]">{domain}</CardTitle>
        <span className="text-[length:var(--fs-badge)] font-medium text-muted-foreground tabular-nums">
          {rows.length} רשומות · {domainUnits} יחידות
        </span>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="print-mapping-table w-full min-w-[760px] border-collapse text-start text-[length:var(--fs-secondary)]">
            <caption className="sr-only">מיפוי ציוד — תחום {domain}</caption>
            <thead className="border-b border-[var(--border-subtle)] bg-secondary/40 text-[length:var(--fs-badge)] text-muted-foreground">
              <tr>
                <th scope="col" className="w-11 px-3 py-2 text-center font-semibold">
                  #
                </th>
                <th scope="col" className="w-[15%] px-3 py-2 text-start font-semibold">
                  קבוצת ציוד
                </th>
                <th scope="col" className="w-[16%] px-3 py-2 text-start font-semibold">
                  מיקום / מחלקה
                </th>
                <th scope="col" className="w-[24%] px-3 py-2 text-start font-semibold">
                  תיאור הציוד
                </th>
                <th scope="col" className="w-16 px-2.5 py-2 text-center font-semibold">
                  כמות
                </th>
                <th scope="col" className="w-[14%] px-3 py-2 text-start font-semibold">
                  יצרן / ספק
                </th>
                <th scope="col" className="px-3 py-2 text-start font-semibold">
                  הערות / דגם / ברקוד
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((row) => (
                <tr key={row.num} className="hover:bg-secondary/20">
                  <td className="px-3 py-2 text-center">
                    <span className="mech-code text-[length:var(--fs-badge)] text-muted-foreground tabular-nums">
                      {row.num}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-semibold text-foreground">{row.group}</td>
                  <td className="px-3 py-2 text-foreground">{row.location}</td>
                  <td className="px-3 py-2 text-foreground">{row.desc}</td>
                  <td className="px-2.5 py-2 text-center font-bold text-foreground tabular-nums">
                    {row.qty}
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{row.vendor || '—'}</td>
                  <td className="px-3 py-2 text-[length:var(--fs-badge)] text-muted-foreground">
                    {row.notes || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function SerialsTableCard({rows}: {readonly rows: readonly EquipmentSerialRecord[]}) {
  return (
    <Card className="print-mapping-section overflow-hidden">
      <div className="h-1 w-full bg-[var(--freq-annual)]" aria-hidden="true" />
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 border-b border-[var(--border-subtle)] bg-secondary/25 px-4 py-3">
        <CardTitle className="text-[length:var(--fs-card-title)]">
          מספרים סידוריים ונפחים (ציוד עיקור ושטיפה)
        </CardTitle>
        <span className="text-[length:var(--fs-badge)] font-medium text-muted-foreground tabular-nums">
          {rows.length} פריטים
        </span>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="print-mapping-table w-full min-w-[700px] border-collapse text-start text-[length:var(--fs-secondary)]">
            <caption className="sr-only">רשימת מספרים סידוריים ונפחים</caption>
            <thead className="border-b border-[var(--border-subtle)] bg-secondary/40 text-[length:var(--fs-badge)] text-muted-foreground">
              <tr>
                <th scope="col" className="w-11 px-3 py-2 text-center font-semibold">
                  #
                </th>
                <th scope="col" className="w-[14%] px-3 py-2 text-start font-semibold">
                  סוג ציוד
                </th>
                <th scope="col" className="w-[24%] px-3 py-2 text-start font-semibold">
                  שם הפריט
                </th>
                <th scope="col" className="w-[20%] px-3 py-2 text-start font-semibold">
                  מיקום / מחלקה
                </th>
                <th scope="col" className="w-[11%] px-3 py-2 text-start font-semibold">
                  נפח
                </th>
                <th scope="col" className="w-[16%] px-3 py-2 text-start font-semibold">
                  מספר סידורי
                </th>
                <th scope="col" className="px-3 py-2 text-start font-semibold">
                  יצרן / ספק
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((row) => (
                <tr key={row.num} className="hover:bg-secondary/20">
                  <td className="px-3 py-2 text-center">
                    <span className="mech-code text-[length:var(--fs-badge)] text-muted-foreground tabular-nums">
                      {row.num}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-medium text-foreground">{row.type}</td>
                  <td className="px-3 py-2 font-semibold text-foreground">{row.name}</td>
                  <td className="px-3 py-2 text-foreground">{row.location}</td>
                  <td className="px-3 py-2 text-muted-foreground tabular-nums">
                    {row.volume || '—'}
                  </td>
                  <td className="px-3 py-2">
                    <span className="mech-code font-semibold text-foreground tabular-nums">
                      {row.serial}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-muted-foreground">{row.vendor}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

function BedsTableCard({rows}: {readonly rows: readonly DepartmentBedsRecord[]}) {
  const sumElec = rows.reduce((sum, row) => sum + row.electric, 0);
  const sumExam = rows.reduce((sum, row) => sum + row.exam, 0);
  const sumCribs = rows.reduce((sum, row) => sum + row.cribs, 0);
  const sumTotal = rows.reduce((sum, row) => sum + row.total, 0);

  return (
    <Card className="print-mapping-section overflow-hidden">
      <div className="h-1 w-full bg-[var(--freq-quarterly)]" aria-hidden="true" />
      <CardHeader className="flex flex-row items-center justify-between gap-3 space-y-0 border-b border-[var(--border-subtle)] bg-secondary/25 px-4 py-3">
        <CardTitle className="text-[length:var(--fs-card-title)]">
          מיפוי מיטות ולולים לפי מחלקה
        </CardTitle>
        <span className="text-[length:var(--fs-badge)] font-medium text-muted-foreground tabular-nums">
          {rows.length} מחלקות · {sumTotal} יחידות
        </span>
      </CardHeader>
      <CardContent className="p-0">
        <div className="overflow-x-auto">
          <table className="print-mapping-table w-full min-w-[680px] border-collapse text-start text-[length:var(--fs-secondary)]">
            <caption className="sr-only">מיפוי מיטות חשמליות, מיטות בדיקה ולולים לפי מחלקה</caption>
            <thead className="border-b border-[var(--border-subtle)] bg-secondary/40 text-[length:var(--fs-badge)] text-muted-foreground">
              <tr>
                <th scope="col" className="w-11 px-3 py-2 text-center font-semibold">
                  #
                </th>
                <th scope="col" className="w-[24%] px-3 py-2 text-start font-semibold">
                  מחלקה
                </th>
                <th scope="col" className="w-24 px-3 py-2 text-center font-semibold">
                  חשמליות
                </th>
                <th scope="col" className="w-24 px-3 py-2 text-center font-semibold">
                  בדיקה
                </th>
                <th scope="col" className="w-20 px-3 py-2 text-center font-semibold">
                  לולים
                </th>
                <th scope="col" className="w-20 px-3 py-2 text-center font-semibold">
                  סה״כ
                </th>
                <th scope="col" className="px-3 py-2 text-start font-semibold">
                  הערות
                </th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[var(--border-subtle)]">
              {rows.map((row) => (
                <tr key={row.num} className="hover:bg-secondary/20">
                  <td className="px-3 py-2 text-center">
                    <span className="mech-code text-[length:var(--fs-badge)] text-muted-foreground tabular-nums">
                      {row.num}
                    </span>
                  </td>
                  <td className="px-3 py-2 font-semibold text-foreground">{row.dept}</td>
                  <td className="px-3 py-2 text-center tabular-nums text-foreground">
                    {row.electric || '—'}
                  </td>
                  <td className="px-3 py-2 text-center tabular-nums text-muted-foreground">
                    {row.exam || '—'}
                  </td>
                  <td className="px-3 py-2 text-center tabular-nums text-muted-foreground">
                    {row.cribs || '—'}
                  </td>
                  <td className="px-3 py-2 text-center font-bold tabular-nums text-foreground">
                    {row.total}
                  </td>
                  <td className="px-3 py-2 text-[length:var(--fs-badge)] text-muted-foreground">
                    {row.notes || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
            <tfoot className="border-t-2 border-border bg-secondary/45 font-bold text-foreground">
              <tr>
                <td colSpan={2} className="px-3 py-2.5">
                  סה״כ ({rows.length} מחלקות)
                </td>
                <td className="px-3 py-2.5 text-center tabular-nums">{sumElec}</td>
                <td className="px-3 py-2.5 text-center tabular-nums">{sumExam}</td>
                <td className="px-3 py-2.5 text-center tabular-nums">{sumCribs}</td>
                <td className="px-3 py-2.5 text-center tabular-nums">{sumTotal}</td>
                <td className="px-3 py-2.5 text-[length:var(--fs-badge)] font-normal text-muted-foreground">
                  —
                </td>
              </tr>
            </tfoot>
          </table>
        </div>
      </CardContent>
    </Card>
  );
}

export function EquipmentMappingView() {
  const [subView, setSubView] = React.useState<MappingSubView>('all');
  const [query, setQuery] = React.useState('');
  const [domainFilter, setDomainFilter] = React.useState<string>('all');

  const totals = React.useMemo(() => computeTotals(), []);
  const todayDisplay = React.useMemo(() => formatDisplayDate(getTodayIso()), []);
  const normalizedQuery = query.trim().toLowerCase();

  const filteredInventory = React.useMemo(() => {
    return EQUIPMENT_MAPPING_RECORDS.filter((row) => {
      if (domainFilter !== 'all' && row.domain !== domainFilter) {
        return false;
      }
      if (!normalizedQuery) return true;
      const haystack = [row.domain, row.group, row.location, row.desc, row.vendor, row.notes]
        .join(' ')
        .toLowerCase();
      return haystack.includes(normalizedQuery);
    });
  }, [domainFilter, normalizedQuery]);

  const filteredSerials = React.useMemo(() => {
    if (!normalizedQuery) return EQUIPMENT_SERIAL_RECORDS;
    return EQUIPMENT_SERIAL_RECORDS.filter((row) =>
      [row.type, row.name, row.location, row.volume, row.serial, row.vendor]
        .join(' ')
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const filteredBeds = React.useMemo(() => {
    if (!normalizedQuery) return DEPARTMENT_BEDS_RECORDS;
    return DEPARTMENT_BEDS_RECORDS.filter((row) =>
      [row.dept, row.notes].join(' ').toLowerCase().includes(normalizedQuery),
    );
  }, [normalizedQuery]);

  const groupedDomains = React.useMemo(() => {
    const map = new Map<string, EquipmentMappingRecord[]>();
    for (const row of filteredInventory) {
      const list = map.get(row.domain) ?? [];
      list.push(row);
      map.set(row.domain, list);
    }
    return EQUIPMENT_MAPPING_DOMAINS.filter((dom) => map.has(dom)).map((dom) => ({
      domain: dom,
      rows: map.get(dom) ?? [],
    }));
  }, [filteredInventory]);

  const showEquip = subView === 'all' || subView === 'equip';
  const showSerials = subView === 'all' || subView === 'serials';
  const showBeds = subView === 'all' || subView === 'beds';

  const hasAnyVisibleData =
    (showEquip && filteredInventory.length > 0) ||
    (showSerials && filteredSerials.length > 0) ||
    (showBeds && filteredBeds.length > 0);

  const hasFilters = query.trim().length > 0 || domainFilter !== 'all';

  const resetFilters = () => {
    setQuery('');
    setDomainFilter('all');
  };

  return (
    <div className="print-mapping-sheet space-y-4">
      {/* Print-only Header */}
      <header className="print-mapping-header hidden print:block">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-[11px] font-medium">
              מרכז רפואי ברזילי · מחלקת הנדסה ואחזקה · יחידת אלקטרו־מכניקה
            </div>
            <h1 className="text-[18px] font-bold">מיפוי ציוד ומערכות כללי — מלאי מאוחד</h1>
          </div>
          <div className="text-end text-[11px] tabular-nums">תאריך הפקה: {todayDisplay}</div>
        </div>
      </header>

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <KpiCard
          label="סה״כ יחידות ממופות"
          value={totals.grandTotal}
          subtext="מערכות + מיטות ולולים"
        />
        <KpiCard
          label="מערכות וציוד (ללא מיטות)"
          value={totals.totalEquipUnits}
          subtext={`${EQUIPMENT_MAPPING_RECORDS.length} רשומות מיפוי`}
        />
        <KpiCard
          label={`מיטות ולולים (${DEPARTMENT_BEDS_RECORDS.length} מחלקות)`}
          value={totals.totalBedsAll}
          subtext={`${totals.totalBedsElec} חשמליות · ${totals.totalBedsCribs} לולים · ${totals.totalBedsExam} בדיקה`}
        />
        <KpiCard
          label="פריטים עם מספר סידורי"
          value={EQUIPMENT_SERIAL_RECORDS.length}
          subtext="ציוד עיקור ושטיפה"
        />
      </div>

      {/* Controls Toolbar (hidden on print) */}
      <div className="no-print space-y-2.5">
        <PageToolbar
          start={
            <>
              <fieldset className="m-0 inline-flex flex-wrap items-center gap-1 rounded-[var(--radius-btn-sm)] border border-border bg-secondary/35 p-0.5">
                <legend className="sr-only">תצוגת מיפוי ציוד</legend>
                {SUB_VIEW_OPTIONS.map((option) => {
                  const active = subView === option.id;
                  return (
                    <button
                      key={option.id}
                      type="button"
                      onClick={() => setSubView(option.id)}
                      aria-pressed={active}
                      className={cn(
                        'h-7 cursor-pointer whitespace-nowrap rounded-[6px] px-3 text-[length:var(--fs-badge)] transition-colors',
                        active
                          ? 'bg-card font-semibold text-foreground shadow-[var(--shadow-xs)]'
                          : 'font-medium text-muted-foreground hover:text-foreground',
                      )}
                    >
                      {option.label}
                    </button>
                  );
                })}
              </fieldset>

              <div className="relative min-w-[210px] flex-1 sm:max-w-xs">
                <Search
                  className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
                <Input
                  value={query}
                  onChange={(e) => setQuery(e.target.value)}
                  placeholder="חיפוש תחום, מחלקה, ספק או מס׳ סידורי..."
                  aria-label="חיפוש במיפוי הציוד"
                  className="h-9 pe-9 ps-9"
                />
                {query ? (
                  <button
                    type="button"
                    onClick={() => setQuery('')}
                    aria-label="ניקוי חיפוש במיפוי"
                    className="absolute end-2 top-1/2 inline-flex h-6 w-6 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground hover:bg-secondary hover:text-foreground"
                  >
                    <X className="h-3.5 w-3.5" strokeWidth={1.75} />
                  </button>
                ) : null}
              </div>
            </>
          }
          end={
            <div className="flex items-center gap-1.5">
              {hasFilters ? (
                <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                  <span>איפוס</span>
                </Button>
              ) : null}
              <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
                <Printer className="h-4 w-4" strokeWidth={1.75} />
                <span>הדפסה / PDF</span>
              </Button>
            </div>
          }
        />

        {showEquip ? (
          <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
            <legend className="sr-only">סינון לפי תחום ציוד</legend>
            <button
              type="button"
              onClick={() => setDomainFilter('all')}
              aria-pressed={domainFilter === 'all'}
              className={cn(
                'inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-2.5 text-[length:var(--fs-badge)] font-medium transition-colors',
                domainFilter === 'all'
                  ? 'border-[var(--interactive-fg)]/45 bg-secondary text-foreground'
                  : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
              )}
            >
              <span>כל התחומים</span>
              <span className="mech-code tabular-nums opacity-75">{totals.totalEquipUnits}</span>
            </button>
            {EQUIPMENT_MAPPING_DOMAINS.map((domain) => {
              const active = domainFilter === domain;
              const unitCount = totals.domainUnitTotals.get(domain) ?? 0;
              return (
                <button
                  key={domain}
                  type="button"
                  onClick={() => setDomainFilter(active ? 'all' : domain)}
                  aria-pressed={active}
                  className={cn(
                    'inline-flex h-7 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-btn-sm)] border px-2.5 text-[length:var(--fs-badge)] font-medium transition-colors',
                    active
                      ? 'border-[var(--interactive-fg)]/45 bg-secondary text-foreground'
                      : 'border-border bg-card text-muted-foreground hover:bg-secondary/60 hover:text-foreground',
                  )}
                >
                  <span>{domain}</span>
                  <span className="mech-code tabular-nums opacity-75">{unitCount}</span>
                </button>
              );
            })}
          </fieldset>
        ) : null}
      </div>

      {/* Results Content */}
      {!hasAnyVisibleData ? (
        <Card>
          <EmptyState
            icon={Search}
            title="לא נמצאו רשומות מיפוי תואמות"
            description="נסו לשנות את מילות החיפוש או לאפס את סינון התחומים."
            action={
              <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                <span>הצגת כל המיפוי</span>
              </Button>
            }
          />
        </Card>
      ) : (
        <div className="space-y-4">
          {showEquip ? (
            groupedDomains.length > 0 ? (
              <div className="space-y-4">
                {groupedDomains.map(({domain, rows}) => (
                  <DomainEquipmentTable key={domain} domain={domain} rows={rows} />
                ))}
              </div>
            ) : null
          ) : null}

          {showSerials && filteredSerials.length > 0 ? (
            <div className={cn(showEquip && groupedDomains.length > 0 && 'print-mapping-break')}>
              <SerialsTableCard rows={filteredSerials} />
            </div>
          ) : null}

          {showBeds && filteredBeds.length > 0 ? (
            <div
              className={cn(
                ((showEquip && groupedDomains.length > 0) ||
                  (showSerials && filteredSerials.length > 0)) &&
                  'print-mapping-break',
              )}
            >
              <BedsTableCard rows={filteredBeds} />
            </div>
          ) : null}
        </div>
      )}

      {/* Print-only Footer */}
      <footer className="print-mapping-footer hidden print:flex">
        <span>יחידת אלקטרו־מכניקה · מיפוי ציוד ומערכות מאוחד</span>
        <span className="tabular-nums">תאריך הפקה: {todayDisplay}</span>
      </footer>
    </div>
  );
}
