import * as React from 'react';
import {useNavigate, useSearch} from '@tanstack/react-router';
import {
  Archive,
  ArchiveRestore,
  Building2,
  Eye,
  FolderKanban,
  Layers,
  Pencil,
  Plus,
  RotateCcw,
  Search,
} from 'lucide-react';
import {toast} from 'sonner';
import {EQUIPMENT_STATUS_LABELS} from '@shared/constants/labels';
import {hasPermission} from '@shared/domain/permissions';
import {catalogSummary, familyKey, locationKey, matchesEquipment} from '@shared/domain/equipmentCatalog';
import {equipmentSearch} from '@shared/schemas/equipment';
import type {
  EquipmentOperationalStatus,
  EquipmentRecord,
  ManagedCategoryRecord,
  ManagedLocationRecord,
} from '@shared/types/domain';
import {
  useCatalogActor,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useMaintenanceSchedules,
  useManagedCategories,
  useManagedLocations,
} from '@/hooks/useMechanixData';
import {getMechanixDataService} from '@/services/providerFactory';
import {useTheme, type InterfaceDensity} from '@/app/providers/ThemeProvider';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
import {PageSection} from '@/components/common/PageSection';
import {DialogLayout} from '@/components/common/DialogLayout';
import {FormField} from '@/components/forms/FormLayout';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {DataTable, type DataTableColumnDef} from '@/components/tables/DataTable';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {Input} from '@/components/ui/input';
import {Badge} from '@/components/ui/badge';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Button} from '@/components/ui/button';
import {Card, CardContent} from '@/components/ui/card';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {EquipmentDetailsDrawer} from './EquipmentDetailsDrawer';
import {EquipmentFormDialog} from './EquipmentFormDialog';
import {EquipmentMappingView} from './EquipmentMappingView';
import {EquipmentMobileBrowse} from './EquipmentMobileBrowse';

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
  const {activeUserId, preferences, updatePreferences} = useTheme();

  const {currentUser, canManage} = useCatalogActor(activeUserId);
  const {data: equipment = [], isLoading, isError, refetch} = useEquipmentList();
  const {data: activeSchedules = []} = useMaintenanceSchedules({includeArchived: false});
  const {data: managedLocations = []} = useManagedLocations();
  const {data: managedCategories = []} = useManagedCategories();
  const invalidateDemoData = useInvalidateDemoOperationalData();

  const isAdmin = canManage && currentUser ? hasPermission(currentUser.role, 'manage_users_and_base_data') : false;

  const {families, departments, units} = React.useMemo(() => catalogSummary(equipment), [equipment]);
  const familyFilter = searchParams.family ?? ALL_VALUE;

  const activeTab =
    searchParams.tab === 'mapping' ||
    searchParams.tab === 'families' ||
    searchParams.tab === 'locations'
      ? searchParams.tab
      : 'equipment';
  const query = searchParams.q ?? '';
  const categoryFilter = searchParams.category ?? ALL_VALUE;
  const locationFilter = searchParams.location ?? ALL_VALUE;
  const statusFilter = searchParams.status ?? ALL_VALUE;

  const [showArchivedEquipment, setShowArchivedEquipment] = React.useState(false);
  const [equipmentViewMode, setEquipmentViewMode] = React.useState<'list' | 'browse'>('list');
  const [selectedEqId, setSelectedEqId] = React.useState<string | null>(null);
  const [drawerOpen, setDrawerOpen] = React.useState(false);

  // Equipment form dialog state
  const [eqDialogOpen, setEqDialogOpen] = React.useState(false);
  const [eqDialogMode, setEqDialogMode] = React.useState<'create' | 'edit'>('create');
  const [editingEquipment, setEditingEquipment] = React.useState<EquipmentRecord | null>(null);

  // Location dialog state
  const [locDialogOpen, setLocDialogOpen] = React.useState(false);
  const [editingLocation, setEditingLocation] = React.useState<ManagedLocationRecord | null>(null);
  const [locBuilding, setLocBuilding] = React.useState('');
  const [locDepartment, setLocDepartment] = React.useState('');
  const [locFloor, setLocFloor] = React.useState('');
  const [locRoom, setLocRoom] = React.useState('');

  // Category dialog state
  const [catDialogOpen, setCatDialogOpen] = React.useState(false);
  const [editingCategory, setEditingCategory] = React.useState<ManagedCategoryRecord | null>(null);
  const [catName, setCatName] = React.useState('');
  const [catDefaultFamily, setCatDefaultFamily] = React.useState('');

  const selectedEquipment = React.useMemo(
    () => (selectedEqId ? equipment.find((e) => e.eqId === selectedEqId) ?? null : null),
    [equipment, selectedEqId],
  );

  const scheduleCountByEq = React.useMemo(() => {
    const map = new Map<string, number>();
    for (const s of activeSchedules) {
      map.set(s.eqId, (map.get(s.eqId) ?? 0) + 1);
    }
    return map;
  }, [activeSchedules]);

  const archivedEquipmentCount = React.useMemo(
    () => equipment.filter((e) => e.status === 'archived').length,
    [equipment],
  );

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
    const search = Object.fromEntries(
      Object.entries(next).filter(
        ([field, value]) =>
          value?.trim() && value !== ALL_VALUE && !(field === 'tab' && value === 'equipment'),
      ),
    );
    void navigate({to: '/equipment', search, replace: !drillDown});
  }

  const categories = React.useMemo(() => {
    const set = new Set<string>();
    for (const eq of equipment) set.add(eq.category);
    for (const cat of managedCategories) {
      if (!cat.isArchived) set.add(cat.name);
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'he'));
  }, [equipment, managedCategories]);

  const filteredEquipment = React.useMemo(
    () =>
      equipment.filter((item) => {
        if (
          statusFilter === ALL_VALUE &&
          !showArchivedEquipment &&
          item.status === 'archived'
        ) {
          return false;
        }
        return (
          (categoryFilter === ALL_VALUE || item.category === categoryFilter) &&
          (familyFilter === ALL_VALUE || familyKey(item) === familyFilter) &&
          (locationFilter === ALL_VALUE ||
            locationKey(item) === locationFilter ||
            item.location.department === locationFilter) &&
          (statusFilter === ALL_VALUE || item.status === statusFilter) &&
          matchesEquipment(item, query)
        );
      }),
    [
      equipment,
      query,
      categoryFilter,
      familyFilter,
      locationFilter,
      statusFilter,
      showArchivedEquipment,
    ],
  );

  const hasActiveFilters =
    familyFilter !== ALL_VALUE ||
    query.trim().length > 0 ||
    categoryFilter !== ALL_VALUE ||
    locationFilter !== ALL_VALUE ||
    statusFilter !== ALL_VALUE;

  const clearFilters = () => {
    updateSearch({
      family: undefined,
      q: undefined,
      category: undefined,
      location: undefined,
      status: undefined,
    });
  };

  const openDrawer = React.useCallback((record: EquipmentRecord) => {
    setSelectedEqId(record.eqId);
    setDrawerOpen(true);
  }, []);

  const openCreateEquipment = () => {
    setEqDialogMode('create');
    setEditingEquipment(null);
    setEqDialogOpen(true);
  };

  const openEditEquipment = React.useCallback((record: EquipmentRecord) => {
    setEqDialogMode('edit');
    setEditingEquipment(record);
    setEqDialogOpen(true);
  }, []);

  const handleToggleEquipmentArchive = React.useCallback(
    async (record: EquipmentRecord) => {
      if (!currentUser) return;
      const result =
        record.status === 'archived'
          ? await getMechanixDataService().restoreEquipment(currentUser, record.eqId)
          : await getMechanixDataService().archiveEquipment(currentUser, record.eqId);
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      invalidateDemoData();
      toast.success(
        record.status === 'archived'
          ? `הציוד ${record.eqId} שוחזר מהארכיון.`
          : `הציוד ${record.eqId} הועבר לארכיון (ללא מחיקה לצמיתות).`,
      );
    },
    [currentUser, invalidateDemoData],
  );

  // Location CRUD handlers
  const openCreateLocation = () => {
    setEditingLocation(null);
    setLocBuilding('');
    setLocDepartment('');
    setLocFloor('');
    setLocRoom('');
    setLocDialogOpen(true);
  };

  const openEditLocation = (loc: ManagedLocationRecord) => {
    setEditingLocation(loc);
    setLocBuilding(loc.building);
    setLocDepartment(loc.department);
    setLocFloor(loc.floor ?? '');
    setLocRoom(loc.room ?? '');
    setLocDialogOpen(true);
  };

  const handleSaveLocation = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const payload = {
      building: locBuilding,
      department: locDepartment,
      floor: locFloor,
      room: locRoom,
    };
    const result = editingLocation
      ? await getMechanixDataService().updateLocation(currentUser, editingLocation.locationId, payload)
      : await getMechanixDataService().createLocation(currentUser, payload);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    setLocDialogOpen(false);
    toast.success(editingLocation ? 'פרטי המיקום עודכנו.' : 'מיקום חדש נוסף בהצלחה.');
  };

  const handleToggleLocationArchive = async (loc: ManagedLocationRecord) => {
    if (!currentUser) return;
    const result = await getMechanixDataService().setLocationArchived(
      currentUser,
      loc.locationId,
      !loc.isArchived,
    );
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    toast.success(loc.isArchived ? 'המיקום שוחזר מהארכיון.' : 'המיקום הועבר לארכיון.');
  };

  // Category CRUD handlers
  const openCreateCategory = () => {
    setEditingCategory(null);
    setCatName('');
    setCatDefaultFamily('');
    setCatDialogOpen(true);
  };

  const openEditCategory = (cat: ManagedCategoryRecord) => {
    setEditingCategory(cat);
    setCatName(cat.name);
    setCatDefaultFamily(cat.defaultFamily ?? '');
    setCatDialogOpen(true);
  };

  const handleSaveCategory = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const payload = {name: catName, defaultFamily: catDefaultFamily};
    const result = editingCategory
      ? await getMechanixDataService().updateCategory(currentUser, editingCategory.categoryId, payload)
      : await getMechanixDataService().createCategory(currentUser, payload);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    setCatDialogOpen(false);
    toast.success(editingCategory ? 'הקטגוריה עודכנה.' : 'קטגוריה חדשה נוספה בהצלחה.');
  };

  const handleToggleCategoryArchive = async (cat: ManagedCategoryRecord) => {
    if (!currentUser) return;
    const result = await getMechanixDataService().setCategoryArchived(
      currentUser,
      cat.categoryId,
      !cat.isArchived,
    );
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    toast.success(cat.isArchived ? 'הקטגוריה שוחזרה מהארכיון.' : 'הקטגוריה הועברה לארכיון.');
  };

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
        cell: ({row}) => {
          const schedCount = scheduleCountByEq.get(row.original.eqId) ?? 0;
          return (
            <div className="min-w-0">
              <div className="truncate font-medium text-foreground">{row.original.name}</div>
              {row.original.scheduleSummary ? (
                <div className="mt-0.5 flex flex-wrap items-center gap-1.5">
                  <FrequencyBadge frequency={row.original.scheduleSummary.frequency} />
                  {row.original.scheduleSummary.isExternalVendor ? <ExternalVendorBadge /> : null}
                  {schedCount > 1 ? <Badge variant="info">{schedCount} תזמונים</Badge> : null}
                </div>
              ) : row.original.isUnscheduled ? (
                <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                  ללא תזמון מתוכנן
                </span>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: 'family',
        header: 'משפחה',
        meta: {className: 'hidden xl:table-cell'},
        cell: ({row}) => <span className="text-foreground">{row.original.family}</span>,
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
          <div className="flex items-center gap-1">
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
            {isAdmin ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                onClick={(e) => {
                  e.stopPropagation();
                  openEditEquipment(row.original);
                }}
                aria-label={`עריכת ${row.original.name}`}
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [openDrawer, openEditEquipment, isAdmin, scheduleCountByEq],
  );

  if (isError) {
    return (
      <PageContainer>
        <ErrorState title="לא ניתן לטעון את קטלוג הציוד" onRetry={() => void refetch()} />
      </PageContainer>
    );
  }
  const showFiltered = activeTab === 'equipment' && (hasActiveFilters || !showArchivedEquipment);
  const count = showFiltered ? filteredEquipment.length : equipment.length;
  const total = showFiltered
    ? filteredEquipment.reduce((n, item) => n + item.quantity, 0)
    : units;

  return (
    <PageContainer maxWidth="full">
      <PageHeader
        title="ציוד ומכונות"
        meta={
          <span className="tabular-nums text-[length:var(--fs-secondary)] text-muted-foreground">
            {!isLoading && formatCounts(count, total)}
          </span>
        }
        actions={
          isAdmin ? (
            <Button type="button" size="sm" onClick={openCreateEquipment}>
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>הוספת ציוד</span>
            </Button>
          ) : undefined
        }
      />

      <Tabs value={activeTab} onValueChange={(nextTab) => updateSearch({tab: nextTab})}>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList>
            <TabsTrigger value="equipment">ציוד</TabsTrigger>
            <TabsTrigger value="mapping">מיפוי ציוד</TabsTrigger>
            <TabsTrigger value="families">קטגוריות ומשפחות</TabsTrigger>
            <TabsTrigger value="locations">מחלקות ומיקומים</TabsTrigger>
          </TabsList>

          {activeTab === 'equipment' ? (
            <div className="flex flex-wrap items-center gap-2">
              {archivedEquipmentCount > 0 ? (
                <Button
                  type="button"
                  variant={showArchivedEquipment ? 'secondary' : 'ghost'}
                  size="xs"
                  onClick={() => setShowArchivedEquipment((prev) => !prev)}
                >
                  <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                  <span>
                    {showArchivedEquipment
                      ? `מציג ארכיון (${archivedEquipmentCount})`
                      : `הצגת ארכיון (${archivedEquipmentCount})`}
                  </span>
                </Button>
              ) : null}

              <span className="hidden text-[length:var(--fs-badge)] text-muted-foreground sm:inline">
                צפיפות טבלה:
              </span>
              <Select
                value={preferences.density}
                onValueChange={(val) => updatePreferences({density: val as InterfaceDensity})}
              >
                <SelectTrigger
                  className="min-h-[var(--control-h-sm)] w-[120px]"
                  aria-label="צפיפות טבלה"
                >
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
                    placeholder="חיפוש לפי שם, קוד, QR או סידורי..."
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

                <Select value={familyFilter} onValueChange={(family) => updateSearch({family})}>
                  <SelectTrigger className="w-full sm:w-[165px]" aria-label="סינון לפי משפחה">
                    <SelectValue placeholder="משפחה" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL_VALUE}>כל המשפחות</SelectItem>
                    {families.map((f) => (
                      <SelectItem key={f.filterKey} value={f.filterKey}>
                        {f.name}
                        {families.some((other) => other.name === f.name && other.category !== f.category)
                          ? ' · ' + f.category
                          : ''}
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
                    {departments.some((d) => d.department === locationFilter) && (
                      <SelectItem value={locationFilter}>
                        {locationFilter} · כל המבנים
                      </SelectItem>
                    )}
                    {departments.map((loc) => (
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
              <div className="flex flex-wrap items-center gap-2">
                <fieldset
                  className="m-0 inline-flex items-center gap-0.5 rounded-[var(--radius-btn-sm)] border border-border bg-secondary/35 p-0.5"
                  aria-label="אופן תצוגת ציוד"
                >
                  <button
                    type="button"
                    aria-pressed={equipmentViewMode === 'list'}
                    onClick={() => setEquipmentViewMode('list')}
                    className={
                      equipmentViewMode === 'list'
                        ? 'h-7 cursor-pointer whitespace-nowrap rounded-[6px] bg-card px-2.5 text-[length:var(--fs-badge)] font-semibold text-foreground shadow-[var(--shadow-xs)]'
                        : 'h-7 cursor-pointer whitespace-nowrap rounded-[6px] px-2.5 text-[length:var(--fs-badge)] font-medium text-muted-foreground hover:text-foreground'
                    }
                  >
                    רשימה
                  </button>
                  <button
                    type="button"
                    aria-pressed={equipmentViewMode === 'browse'}
                    onClick={() => setEquipmentViewMode('browse')}
                    className={
                      equipmentViewMode === 'browse'
                        ? 'h-7 cursor-pointer whitespace-nowrap rounded-[6px] bg-card px-2.5 text-[length:var(--fs-badge)] font-semibold text-foreground shadow-[var(--shadow-xs)]'
                        : 'h-7 cursor-pointer whitespace-nowrap rounded-[6px] px-2.5 text-[length:var(--fs-badge)] font-medium text-muted-foreground hover:text-foreground'
                    }
                  >
                    לפי קטגוריות
                  </button>
                </fieldset>
                {hasActiveFilters ? (
                  <Button type="button" variant="secondary" size="sm" onClick={clearFilters}>
                    <RotateCcw className="h-4 w-4" strokeWidth={1.75} />
                    <span>ניקוי סינון</span>
                  </Button>
                ) : null}
              </div>
            }
          />

          {isLoading ? (
            <Card>
              <LoadingState rows={5} />
            </Card>
          ) : equipmentViewMode === 'browse' ? (
            <EquipmentMobileBrowse
              equipment={filteredEquipment}
              onSelectEquipment={openDrawer}
            />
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
                  className="mech-card w-full cursor-pointer space-y-2.5 p-4 text-start transition-colors hover:border-input active:bg-secondary/40"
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

        {/* Tab 2: Categories & Equipment Families */}
        <TabsContent value="families" className="space-y-6">
          <PageSection
            title={`קטגוריות ציוד מנוהלות (${managedCategories.length})`}
            description={
              isAdmin
                ? 'ניהול קטגוריות הציוד במערכת (הוספה, עריכה, ארכוב ושחזור — ללא מחיקה לצמיתות).'
                : 'צפייה בקטגוריות הציוד המוגדרות במערכת (עריכה מורשית למנהל מערכת בלבד).'
            }
            actions={
              isAdmin ? (
                <Button type="button" size="sm" variant="secondary" onClick={openCreateCategory}>
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                  <span>הוספת קטגוריה</span>
                </Button>
              ) : undefined
            }
          >
            <div className="grid grid-cols-1 gap-[var(--card-gap)] sm:grid-cols-2 lg:grid-cols-3">
              {managedCategories.map((cat) => {
                const matchingEq = equipment.filter((e) => e.category === cat.name);
                const totalUnits = matchingEq.reduce((sum, e) => sum + e.quantity, 0);
                return (
                  <Card key={cat.categoryId} className={cat.isArchived ? 'opacity-70' : undefined}>
                    <CardContent className="flex items-start justify-between gap-3 p-[var(--card-padding)]">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <FolderKanban
                            className="h-4 w-4 shrink-0 text-[var(--interactive-fg)]"
                            strokeWidth={1.75}
                          />
                          <h3 className="mech-card-title text-foreground">{cat.name}</h3>
                          {cat.isArchived ? <Badge variant="neutral">בארכיון</Badge> : null}
                        </div>
                        {cat.defaultFamily ? (
                          <p className="mech-secondary text-muted-foreground">
                            משפחת ברירת מחדל: {cat.defaultFamily}
                          </p>
                        ) : null}
                        <div className="pt-1 text-[length:var(--fs-badge)] text-muted-foreground">
                          {formatCounts(matchingEq.length, totalUnits)}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          onClick={() => updateSearch({category: cat.name}, true)}
                        >
                          סינון
                        </Button>
                        {isAdmin ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              aria-label={`עריכת קטגוריה ${cat.name}`}
                              onClick={() => openEditCategory(cat)}
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              aria-label={
                                cat.isArchived
                                  ? `שחזור קטגוריה ${cat.name}`
                                  : `ארכוב קטגוריה ${cat.name}`
                              }
                              onClick={() => handleToggleCategoryArchive(cat)}
                            >
                              {cat.isArchived ? (
                                <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} />
                              ) : (
                                <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                              )}
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </PageSection>

          <PageSection title={`משפחות ציוד (${families.length})`}>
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
          </PageSection>
        </TabsContent>

        {/* Tab 3: Departments & Locations */}
        <TabsContent value="locations" className="space-y-4">
          <PageSection
            title={`מחלקות ומיקומים מנוהלים (${managedLocations.length})`}
            description={
              isAdmin
                ? 'ניהול מבנים, קומות, מחלקות וחדרים. שינוי שם מיקום מעדכן את קישורי הציוד והתזמונים.'
                : 'צפייה במחלקות ובמיקומים (ניהול מיקומים מורשה למנהל מערכת בלבד).'
            }
            actions={
              isAdmin ? (
                <Button type="button" size="sm" variant="secondary" onClick={openCreateLocation}>
                  <Plus className="h-4 w-4" strokeWidth={1.75} />
                  <span>הוספת מחלקה / מיקום</span>
                </Button>
              ) : undefined
            }
          >
            <div className="grid grid-cols-1 gap-[var(--card-gap)] sm:grid-cols-2 lg:grid-cols-3">
              {managedLocations.map((loc) => {
                const linkedEq = equipment.filter(
                  (e) =>
                    e.location.building === loc.building &&
                    e.location.department === loc.department &&
                    (e.location.floor ?? '') === (loc.floor ?? '') &&
                    (e.location.room ?? '') === (loc.room ?? ''),
                );
                const totalUnits = linkedEq.reduce((sum, e) => sum + e.quantity, 0);
                return (
                  <Card key={loc.locationId} className={loc.isArchived ? 'opacity-70' : undefined}>
                    <CardContent className="flex items-start justify-between gap-3 p-[var(--card-padding)]">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <Building2
                            className="h-4 w-4 shrink-0 text-[var(--interactive-fg)]"
                            strokeWidth={1.75}
                          />
                          <h3 className="mech-card-title text-foreground">{loc.department}</h3>
                          {loc.isArchived ? <Badge variant="neutral">בארכיון</Badge> : null}
                        </div>
                        <p className="mech-secondary text-muted-foreground">
                          {[loc.building, loc.floor, loc.room].filter(Boolean).join(' · ')}
                        </p>
                        <div className="pt-1 text-[length:var(--fs-badge)] text-muted-foreground">
                          {formatCounts(linkedEq.length, totalUnits)}
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1">
                        <Button
                          type="button"
                          variant="secondary"
                          size="xs"
                          aria-label={`הצגה של ${loc.department} · ${loc.building} ${loc.floor ?? ''}`}
                          onClick={() => updateSearch({location: locationKey({location: loc})}, true)}
                        >
                          הצגה
                        </Button>
                        {isAdmin ? (
                          <>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              aria-label={`עריכת מיקום ${loc.department}`}
                              onClick={() => openEditLocation(loc)}
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                            </Button>
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              aria-label={
                                loc.isArchived
                                  ? `שחזור מיקום ${loc.department}`
                                  : `ארכוב מיקום ${loc.department}`
                              }
                              onClick={() => handleToggleLocationArchive(loc)}
                            >
                              {loc.isArchived ? (
                                <ArchiveRestore className="h-3.5 w-3.5" strokeWidth={1.75} />
                              ) : (
                                <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                              )}
                            </Button>
                          </>
                        ) : null}
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </PageSection>
        </TabsContent>

        {/* Tab: Equipment Mapping (114 records, 14 serials, 24 departments beds/cribs) */}
        <TabsContent value="mapping" className="space-y-4">
          <EquipmentMappingView />
        </TabsContent>
      </Tabs>

      <EquipmentDetailsDrawer
        equipment={selectedEquipment}
        open={drawerOpen}
        onOpenChange={setDrawerOpen}
        canManageBaseData={isAdmin}
        onEdit={(eq) => {
          setDrawerOpen(false);
          openEditEquipment(eq);
        }}
        onToggleArchive={handleToggleEquipmentArchive}
        returnSearch={returnSearch}
      />

      {currentUser && isAdmin ? (
        <>
          <EquipmentFormDialog
            open={eqDialogOpen}
            onOpenChange={setEqDialogOpen}
            mode={eqDialogMode}
            initialEquipment={editingEquipment}
            actor={currentUser}
            categories={managedCategories}
            locations={managedLocations}
            onSaved={() => invalidateDemoData()}
          />

          <DialogLayout
            open={locDialogOpen}
            onOpenChange={setLocDialogOpen}
            title={editingLocation ? 'עריכת מחלקה ומיקום' : 'הוספת מחלקה ומיקום'}
            description="שיוך מיקומים מדויק לציוד וללוח התחזוקה (ללא מחיקה לצמיתות)."
            footer={
              <>
                <Button type="button" variant="secondary" onClick={() => setLocDialogOpen(false)}>
                  ביטול
                </Button>
                <Button type="submit" form="location-crud-form">
                  {editingLocation ? 'שמירת שינויים' : 'הוספת מיקום'}
                </Button>
              </>
            }
          >
            <form id="location-crud-form" onSubmit={handleSaveLocation} className="space-y-3.5">
              <FormField label="מחלקה" htmlFor="loc-department" required>
                <Input
                  id="loc-department"
                  value={locDepartment}
                  onChange={(e) => setLocDepartment(e.target.value)}
                  placeholder="לדוגמה: אספקה סטרילית"
                />
              </FormField>
              <FormField label="מבנה" htmlFor="loc-building" required>
                <Input
                  id="loc-building"
                  value={locBuilding}
                  onChange={(e) => setLocBuilding(e.target.value)}
                  placeholder="לדוגמה: מבנה כירורגי"
                />
              </FormField>
              <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                <FormField label="קומה" htmlFor="loc-floor">
                  <Input
                    id="loc-floor"
                    value={locFloor}
                    onChange={(e) => setLocFloor(e.target.value)}
                    placeholder="אופציונלי"
                  />
                </FormField>
                <FormField label="חדר / אזור" htmlFor="loc-room">
                  <Input
                    id="loc-room"
                    value={locRoom}
                    onChange={(e) => setLocRoom(e.target.value)}
                    placeholder="אופציונלי"
                  />
                </FormField>
              </div>
            </form>
          </DialogLayout>

          <DialogLayout
            open={catDialogOpen}
            onOpenChange={setCatDialogOpen}
            title={editingCategory ? 'עריכת קטגוריית ציוד' : 'הוספת קטגוריית ציוד'}
            description="קטגוריות מנוהלות לסיווג וסינון אחיד בקטלוג הציוד."
            footer={
              <>
                <Button type="button" variant="secondary" onClick={() => setCatDialogOpen(false)}>
                  ביטול
                </Button>
                <Button type="submit" form="category-crud-form">
                  {editingCategory ? 'שמירת שינויים' : 'הוספת קטגוריה'}
                </Button>
              </>
            }
          >
            <form id="category-crud-form" onSubmit={handleSaveCategory} className="space-y-3.5">
              <FormField label="שם קטגוריה" htmlFor="cat-name" required>
                <Input
                  id="cat-name"
                  value={catName}
                  onChange={(e) => setCatName(e.target.value)}
                  placeholder="לדוגמה: מערכות אוויר ומים"
                />
              </FormField>
              <FormField label="משפחת ברירת מחדל (אופציונלי)" htmlFor="cat-default-family">
                <Input
                  id="cat-default-family"
                  value={catDefaultFamily}
                  onChange={(e) => setCatDefaultFamily(e.target.value)}
                  placeholder="לדוגמה: אוויר דחוס"
                />
              </FormField>
            </form>
          </DialogLayout>
        </>
      ) : null}
    </PageContainer>
  );
}
