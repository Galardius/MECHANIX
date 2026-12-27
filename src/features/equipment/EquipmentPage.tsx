import * as React from 'react';
import {useNavigate, useSearch} from '@tanstack/react-router';
import {Building2, Eye, Layers, RotateCcw, Search} from 'lucide-react';
import {EQUIPMENT_STATUS_LABELS} from '@shared/constants/labels';
import type {EquipmentOperationalStatus, EquipmentRecord} from '@shared/types/domain';
import {useEquipmentList} from '@/hooks/useDemoData';
import {ErrorState} from '@/components/feedback/ErrorState';
import {catalogSummary, familyKey, locationKey, matchesEquipment} from '@shared/domain/equipmentCatalog';
import {equipmentSearch} from '@shared/schemas/equipment';
import {useTheme, type InterfaceDensity} from '@/app/providers/ThemeProvider';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {DataTable, type DataTableColumnDef} from '@/components/tables/DataTable';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {LoadingState} from '@/components/feedback/LoadingState';
import {EquipmentDetailsDrawer} from './EquipmentDetailsDrawer';

export interface EquipmentSearchParams {
  family?: string;
  q?: string;
  tab?: string;
  category?: string;
  location?: string;
  status?: string;
}

const ALL_VALUE = '__all__';

function formatCounts(count: number, total: number) {
  return `${count === 1 ? 'רשומה אחת' : count + ' רשומות'} · ${total === 1 ? 'יחידה אחת' : total + ' יחידות'}`;
}

export function EquipmentPage() {
  const navigate = useNavigate();
  const searchParams = equipmentSearch.parse(useSearch({strict: false}));
  const {preferences, updatePreferences} = useTheme();

  const {data: equipment = [], isLoading, isError, refetch} = useEquipmentList();
  const {families, departments, units} = React.useMemo(() => catalogSummary(equipment), [equipment]);
  const familyFilter = searchParams.family ?? ALL_VALUE;

  const activeTab =
    searchParams.tab === 'families' || searchParams.tab === 'locations'
      ? searchParams.tab
      : 'equipment';
  const query = searchParams.q ?? '';
  const categoryFilter = searchParams.category ?? ALL_VALUE;
  const locationFilter = searchParams.location ?? ALL_VALUE;
  const statusFilter = searchParams.status ?? ALL_VALUE;

  const [selectedEquipment, setSelectedEquipment] = React.useState<EquipmentRecord | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  const returnSearch: EquipmentSearchParams = {
    q: query || undefined,
    tab: activeTab === 'equipment' ? undefined : activeTab,
    category: searchParams.category,
    location: searchParams.location,
    status: searchParams.status,
    family: searchParams.family,
  };

  function updateSearch(patch: Partial<EquipmentSearchParams>, drillDown = false) {
    const next = drillDown ? patch : {...returnSearch, ...patch};
    const search = Object.fromEntries(Object.entries(next).filter(([field, value]) =>
      value?.trim() && value !== ALL_VALUE && !(field === 'tab' && value === 'equipment')));
    void navigate({to: '/equipment', search, replace: !drillDown});
  }

  const categories = React.useMemo(
    () => Array.from(new Set(equipment.map((e) => e.category))).sort(),
    [equipment],
  );

  const filteredEquipment = React.useMemo(() => equipment.filter(item =>
    (categoryFilter === ALL_VALUE || item.category === categoryFilter) &&
    (familyFilter === ALL_VALUE || familyKey(item) === familyFilter) &&
    (locationFilter === ALL_VALUE || locationKey(item) === locationFilter ||
      item.location.department === locationFilter) &&
    (statusFilter === ALL_VALUE || item.status === statusFilter) &&
    matchesEquipment(item, query)
  ), [equipment, query, categoryFilter, familyFilter, locationFilter, statusFilter]);

  const hasActiveFilters =
    familyFilter !== ALL_VALUE ||
    query.trim().length > 0 ||
    categoryFilter !== ALL_VALUE ||
    locationFilter !== ALL_VALUE ||
    statusFilter !== ALL_VALUE;

  const clearFilters = () => {
    updateSearch({family: undefined, q: undefined, category: undefined, location: undefined, status: undefined});
  };

  const openDrawer = React.useCallback((record: EquipmentRecord) => {
    setSelectedEquipment(record);
    setDrawerOpen(true);
  }, []);

  const columns = React.useMemo<DataTableColumnDef<EquipmentRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'eqId',
        header: 'קוד ציוד',
        cell: ({row}) => (
          <TechCode className="font-semibold text-foreground">{row.original.eqId}</TechCode>
        ),
      },
      {
        accessorKey: 'name',
        header: 'שם הציוד',
        cell: ({row}) => (
          <div className="min-w-0">
            <div className="truncate font-medium text-foreground">{row.original.name}</div>
            {row.original.scheduleSummary ? (
              <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                <FrequencyBadge frequency={row.original.scheduleSummary.frequency} />
                {row.original.scheduleSummary.isExternalVendor ? <ExternalVendorBadge /> : null}
              </div>
            ) : row.original.isUnscheduled ? (
              <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                ללא תזמון מתוכנן
              </span>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: 'family',
        header: 'משפחה',
        meta: {className: 'hidden xl:table-cell'},
        cell: ({row}) => (
          <span className="text-foreground">{row.original.family}</span>
        ),
      },
      {
        id: 'location',
        accessorFn: (row) => `${row.location.department} · ${row.location.building}`,
        header: 'מיקום',
        meta: {className: 'hidden lg:table-cell'},
        cell: ({row}) => (
          <div className="min-w-0">
            <div className="truncate text-foreground">{row.original.location.department}</div>
            <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
              {row.original.location.building}
              {row.original.location.floor ? ` · ${row.original.location.floor}` : ''}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'quantity',
        header: 'כמות',
        meta: {className: 'hidden xl:table-cell'},
        cell: ({row}) => (
          <div className="flex items-center gap-1.5">
            <TechCode className="font-medium text-foreground">{row.original.quantity}</TechCode>
            {row.original.recordKind === 'group' ? (
              <span className="text-[length:var(--fs-badge)] text-muted-foreground">(קבוצה)</span>
            ) : null}
          </div>
        ),
      },
      {
        accessorKey: 'status',
        header: 'סטטוס',
        cell: ({row}) => <EquipmentStatusBadge status={row.original.status} />,
      },
      {
        id: 'actions',
        header: 'פעולות',
        enableSorting: false,
        cell: ({row}) => (
          <Button
            type="button"
            variant="ghost"
            size="xs"
            onClick={(e) => {
              e.stopPropagation();
              openDrawer(row.original);
            }}
            aria-label={`פרטים עבור ${row.original.name}`}
          >
            <Eye className="h-4 w-4" strokeWidth={1.75} />
            <span>פרטים</span>
          </Button>
        ),
      },
    ],
    [openDrawer],
  );

  if (isError) {
    return <PageContainer><ErrorState title="לא ניתן לטעון את קטלוג הציוד" onRetry={() => void refetch()} /></PageContainer>;
  }
  const showFiltered = activeTab === 'equipment' && hasActiveFilters;
  const count = showFiltered ? filteredEquipment.length : equipment.length;
  const total = showFiltered ? filteredEquipment.reduce((n, item) => n + item.quantity, 0) : units;

  return (
    <PageContainer maxWidth="full">
      <PageHeader
        title="ציוד ומכונות"
        meta={
          <span className="tabular-nums text-[length:var(--fs-secondary)] text-muted-foreground">
            {!isLoading && formatCounts(count, total)}
          </span>
        }
      />

      <Tabs
        value={activeTab}
        onValueChange={(nextTab) => updateSearch({tab: nextTab})}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="equipment">ציוד</TabsTrigger>
            <TabsTrigger value="families">משפחות ציוד</TabsTrigger>
            <TabsTrigger value="locations">מחלקות ומיקומים</TabsTrigger>
          </TabsList>

          {activeTab === 'equipment' ? (
            <div className="flex items-center gap-2">
              <span className="hidden text-[length:var(--fs-badge)] text-muted-foreground sm:inline">
                צפיפות טבלה:
              </span>
              <Select
                value={preferences.density}
                onValueChange={(val) => updatePreferences({density: val as InterfaceDensity})}
              >
                <SelectTrigger className="w-[120px] min-h-[var(--control-h-sm)]" aria-label="צפיפות טבלה">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="compact">צפוף</SelectItem>
                  <SelectItem value="default">רגיל</SelectItem>
                  <SelectItem value="comfortable">מרווח</SelectItem>
                </SelectContent>
              </Select>
            </div>
          ) : null}
        </div>

        {/* Tab 1: Equipment List */}
        <TabsContent value="equipment" className="space-y-4">
          <PageToolbar
            start={
              <>
                <div className="relative w-full sm:max-w-xs">
                  <Search
                    className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                  />
                  <Input
                    value={query}
                    onChange={(e) => updateSearch({q: e.target.value})}
                    placeholder="חיפוש לפי שם, קוד או סידורי..."
                    className="ps-9"
                    aria-label="סינון רשימת ציוד"
                  />
                </div>

                <Select
                  value={categoryFilter}
                  onValueChange={(val) => updateSearch({category: val})}
                >
                  <SelectTrigger className="w-full sm:w-[165px]" aria-label="סינון לפי קטגוריה">
                    <SelectValue placeholder="קטגוריה" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>כל הקטגוריות</SelectItem>
                    {categories.map((cat) => (
                      <SelectItem key={cat} value={cat}>
                        {cat}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select value={familyFilter} onValueChange={family => updateSearch({family})}>
                  <SelectTrigger className="w-full sm:w-[165px]" aria-label="סינון לפי משפחה">
                    <SelectValue placeholder="משפחה" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>כל המשפחות</SelectItem>
                    {families.map(f => (
                      <SelectItem key={f.filterKey} value={f.filterKey}>
                        {f.name}{families.some(other => other.name === f.name && other.category !== f.category) ? ' · ' + f.category : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={locationFilter}
                  onValueChange={(val) => updateSearch({location: val})}
                >
                  <SelectTrigger className="w-full sm:w-[165px]" aria-label="סינון לפי מיקום">
                    <SelectValue placeholder="מיקום" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>כל המחלקות</SelectItem>
                    {departments.some(d => d.department === locationFilter) && (
                      <SelectItem value={locationFilter}>{locationFilter} · כל המבנים</SelectItem>
                    )}
                    {departments.map(loc => (
                      <SelectItem key={loc.filterKey} value={loc.filterKey}>
                        {[loc.department, loc.building, loc.floor].filter(Boolean).join(' · ')}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <Select
                  value={statusFilter}
                  onValueChange={(val) => updateSearch({status: val})}
                >
                  <SelectTrigger className="w-full sm:w-[155px]" aria-label="סינון לפי סטטוס תפעולי">
                    <SelectValue placeholder="סטטוס תפעולי" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>כל הסטטוסים</SelectItem>
                    {(Object.keys(EQUIPMENT_STATUS_LABELS) as EquipmentOperationalStatus[]).map(
                      (statusKey) => (
                        <SelectItem key={statusKey} value={statusKey}>
                          {EQUIPMENT_STATUS_LABELS[statusKey]}
                        </SelectItem>
                      ),
                    )}
                  </SelectContent>
                </Select>
              </>
            }
            end={
              hasActiveFilters ? (
                <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
                  <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                  <span>ניקוי סינון</span>
                </Button>
              ) : null
            }
          />

          {isLoading ? (
            <Card>
              <LoadingState rows={5} />
            </Card>
          ) : (
            <DataTable
              columns={columns}
              data={filteredEquipment}
              getRowId={(row) => row.eqId}
              onRowClick={openDrawer}
              caption="רשימת ציוד ומכונות"
              emptyTitle="לא נמצא ציוד תואם לסינון"
              emptyDescription="נסו לשנות את מילות החיפוש או לאפס את המסננים."
              emptyAction={
                hasActiveFilters ? (
                  <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
                    ניקוי סינון
                  </Button>
                ) : null
              }
              renderMobileRecord={(item) => (
                <button
                  type="button"
                  onClick={() => openDrawer(item)}
                  className="mech-card w-full space-y-2.5 p-4 text-start transition-colors hover:border-input active:bg-secondary/40 cursor-pointer"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <TechCode className="text-[length:var(--fs-badge)] font-semibold text-[var(--interactive-fg)]">
                        {item.eqId}
                      </TechCode>
                      <div className="mt-0.5 text-[length:var(--fs-body)] font-semibold text-foreground">
                        {item.name}
                      </div>
                    </div>
                    <EquipmentStatusBadge status={item.status} className="shrink-0" />
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[length:var(--fs-badge)] text-muted-foreground">
                    <span>{item.family}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.location.department}</span>
                    <span aria-hidden="true">·</span>
                    <span>כמות: {item.quantity}</span>
                  </div>
                  {item.scheduleSummary ? (
                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                      <FrequencyBadge frequency={item.scheduleSummary.frequency} />
                      {item.scheduleSummary.isExternalVendor ? <ExternalVendorBadge /> : null}
                    </div>
                  ) : item.isUnscheduled ? (
                    <span className="mech-secondary text-muted-foreground">ללא תזמון מתוכנן</span>
                  ) : null}
                </button>
              )}
            />
          )}
        </TabsContent>

        {/* Tab 2: Equipment Families */}
        <TabsContent value="families">
          <div className="grid grid-cols-1 gap-[var(--card-gap)] sm:grid-cols-2 lg:grid-cols-3">
            {families.map((fam) => (
              <Card key={fam.filterKey}>
                <CardContent className="flex items-start justify-between gap-3 p-[var(--card-padding)]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Layers className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                      <h3 className="mech-card-title text-foreground">{fam.name}</h3>
                    </div>
                    <p className="mech-secondary text-muted-foreground">{fam.category}</p>
                    <div className="pt-1 text-[length:var(--fs-badge)] text-muted-foreground">
                      {formatCounts(fam.equipmentCount, fam.totalUnits)}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    aria-label={`סינון לפי משפחת ${fam.name}`}
                    onClick={() => updateSearch({family: fam.filterKey}, true)}
                  >
                    סינון
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>

        {/* Tab 3: Departments & Locations */}
        <TabsContent value="locations">
          <div className="grid grid-cols-1 gap-[var(--card-gap)] sm:grid-cols-2 lg:grid-cols-3">
            {departments.map((dept) => (
              <Card key={dept.filterKey}>
                <CardContent className="flex items-start justify-between gap-3 p-[var(--card-padding)]">
                  <div className="space-y-1">
                    <div className="flex items-center gap-2">
                      <Building2 className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                      <h3 className="mech-card-title text-foreground">{dept.department}</h3>
                    </div>
                    <p className="mech-secondary text-muted-foreground">
                      {dept.building}
                      {dept.floor ? ` · ${dept.floor}` : ''}
                    </p>
                    <div className="pt-1 text-[length:var(--fs-badge)] text-muted-foreground">
                      {formatCounts(dept.equipmentCount, dept.totalUnits)}
                    </div>
                  </div>
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    aria-label={`הצגה של ${dept.department} · ${dept.building} ${dept.floor ?? ''}`}
                    onClick={() => updateSearch({location: dept.filterKey}, true)}
                  >
                    הצגה
                  </Button>
                </CardContent>
              </Card>
            ))}
          </div>
        </TabsContent>
      </Tabs>

      <EquipmentDetailsDrawer
        equipment={selectedEquipment}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        returnSearch={returnSearch}
      />
    </PageContainer>
  );
}
