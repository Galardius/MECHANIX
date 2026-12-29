import * as React from 'react';
import {Link, useNavigate, useSearch} from '@tanstack/react-router';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Building2,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  Filter,
  Grid3X3,
  List,
  Mail,
  Pencil,
  Phone,
  Plus,
  Printer,
  Search,
  SlidersHorizontal,
} from 'lucide-react';
import {toast} from 'sonner';
import {
  FREQUENCY_LABELS,
  HEBREW_MONTH_NAMES,
  HEBREW_WEEKDAY_SHORT,
  SCHEDULING_POLICY_LABELS,
} from '@shared/constants/labels';
import {
  diffDaysIso,
  formatDisplayDate,
  getCurrentMonthIndex,
  getCurrentYear,
  getRelativeDueLabel,
  getTodayIso,
} from '@shared/domain/clock';
import {getIsraeliCalendarDay} from '@shared/domain/israelCalendar';
import {
  buildMonthlyCalendarCells,
  projectScheduleDatesForMonth,
  projectScheduleMonthsForYear,
  type MonthlyCalendarCell,
} from '@shared/domain/maintenanceSchedule';
import {hasPermission} from '@shared/domain/permissions';
import type {MaintenanceFrequency, MaintenanceScheduleRecord} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useCatalogActor,
  useContactsPreview,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useMaintenanceSchedules,
} from '@/hooks/useDemoData';
import {parsePhoneNumbers, toTelHref} from '@/lib/phoneLinks';
import {getMechanixDataService} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageToolbar} from '@/components/common/PageToolbar';
import {DialogLayout} from '@/components/common/DialogLayout';
import {
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {DataTable, type DataTableColumnDef} from '@/components/tables/DataTable';
import {Alert} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select';
import {Tabs, TabsContent, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {cn} from '@/lib/utils';
import {findVendorContactsForEquipment, MaintenanceDaySheet} from './MaintenanceDaySheet';
import {ScheduleFormDialog} from './ScheduleFormDialog';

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

function chunkWeeks(cells: readonly MonthlyCalendarCell[]): MonthlyCalendarCell[][] {
  const weeks: MonthlyCalendarCell[][] = [];
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7));
  }
  return weeks;
}

export function MaintenancePage() {
  const navigate = useNavigate();
  const routeSearch = useSearch({strict: false}) as {schedId?: string; eqId?: string; view?: string};
  const {activeUserId} = useTheme();
  const {currentUser} = useCatalogActor(activeUserId);
  const invalidateDemoData = useInvalidateDemoOperationalData();

  const [showArchived, setShowArchived] = React.useState(false);
  const {
    data: schedules = [],
    isLoading: schedulesLoading,
    isError: schedulesError,
    refetch: refetchSchedules,
  } = useMaintenanceSchedules({includeArchived: showArchived});
  const {data: allSchedulesWithArchived = []} = useMaintenanceSchedules({includeArchived: true});
  const {data: equipmentList = []} = useEquipmentList();
  const {data: contacts = []} = useContactsPreview();

  const isAdmin = currentUser ? hasPermission(currentUser.role, 'manage_users_and_base_data') : false;

  const todayIso = getTodayIso();
  const currentYear = getCurrentYear();
  const currentMonthIndex = getCurrentMonthIndex();

  const [activeTab, setActiveTab] = React.useState<'monthly' | 'annual' | 'list'>(() =>
    routeSearch.view === 'annual' || routeSearch.view === 'list' ? routeSearch.view : 'monthly',
  );
  const [query, setQuery] = React.useState('');
  const [frequencyFilter, setFrequencyFilter] = React.useState<string>('all');
  const [executorFilter, setExecutorFilter] = React.useState<'all' | 'internal' | 'vendor'>('all');
  const [departmentFilter, setDepartmentFilter] = React.useState<string>('all');
  const [equipmentFilter, setEquipmentFilter] = React.useState<string>(() => routeSearch.eqId ?? 'all');

  const [selectedYear, setSelectedYear] = React.useState<number>(currentYear);
  const [selectedMonth, setSelectedMonth] = React.useState<number>(currentMonthIndex);
  const [selectedDayIso, setSelectedDayIso] = React.useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = React.useState(false);

  // Schedule detail dialog & Admin form dialog state
  const [selectedScheduleId, setSelectedScheduleId] = React.useState<string | null>(null);
  const [dismissedRouteSchedId, setDismissedRouteSchedId] = React.useState<string | null>(null);
  const detailScheduleId =
    selectedScheduleId ??
    (routeSearch.schedId && routeSearch.schedId !== dismissedRouteSchedId
      ? routeSearch.schedId
      : null);
  const setDetailScheduleId = React.useCallback(
    (nextId: string | null) => {
      setSelectedScheduleId(nextId);
      if (nextId === null && routeSearch.schedId) {
        setDismissedRouteSchedId(routeSearch.schedId);
      }
    },
    [routeSearch.schedId],
  );
  const [scheduleDialogOpen, setScheduleDialogOpen] = React.useState(false);
  const [scheduleDialogMode, setScheduleDialogMode] = React.useState<'create' | 'edit'>('create');
  const [editingSchedule, setEditingSchedule] = React.useState<MaintenanceScheduleRecord | null>(
    null,
  );
  const [defaultCreateDateIso, setDefaultCreateDateIso] = React.useState<string | undefined>(
    undefined,
  );

  const detailSchedule = React.useMemo(
    () =>
      detailScheduleId
        ? allSchedulesWithArchived.find((s) => s.schedId === detailScheduleId) ?? null
        : null,
    [allSchedulesWithArchived, detailScheduleId],
  );

  const archivedCount = React.useMemo(
    () => allSchedulesWithArchived.filter((s) => s.isArchived).length,
    [allSchedulesWithArchived],
  );

  const activeSchedulesOnly = React.useMemo(
    () => schedules.filter((s) => !s.isArchived),
    [schedules],
  );

  const departments = React.useMemo(
    () =>
      Array.from(new Set(schedules.map((s) => s.department))).sort((a, b) =>
        a.localeCompare(b, 'he'),
      ),
    [schedules],
  );

  const equipmentFilterOptions = React.useMemo(() => {
    const map = new Map<string, string>();
    for (const s of schedules) {
      map.set(s.eqId, s.eqName);
    }
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], 'he'));
  }, [schedules]);

  const yearOptions = React.useMemo(() => {
    const years: number[] = [];
    for (let y = currentYear - 2; y <= currentYear + 3; y += 1) {
      years.push(y);
    }
    return years;
  }, [currentYear]);

  const scheduleCountByEquipment = React.useMemo(() => {
    const counts = new Map<string, number>();
    for (const s of activeSchedulesOnly) {
      counts.set(s.eqId, (counts.get(s.eqId) ?? 0) + 1);
    }
    return counts;
  }, [activeSchedulesOnly]);

  const filteredSchedules = React.useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return schedules.filter((item) => {
      if (frequencyFilter !== 'all' && item.frequency !== frequencyFilter) {
        return false;
      }
      if (executorFilter === 'vendor' && !item.isExternalVendor) {
        return false;
      }
      if (executorFilter === 'internal' && item.isExternalVendor) {
        return false;
      }
      if (departmentFilter !== 'all' && item.department !== departmentFilter) {
        return false;
      }
      if (equipmentFilter !== 'all' && item.eqId !== equipmentFilter) {
        return false;
      }
      if (normalized) {
        const haystack = [
          item.schedId,
          item.eqId,
          item.eqName,
          item.title,
          item.department,
          item.building,
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalized)) {
          return false;
        }
      }
      return true;
    });
  }, [schedules, query, frequencyFilter, executorFilter, departmentFilter, equipmentFilter]);

  // Calendar grid & projected occurrences for selectedMonth/selectedYear (active schedules only)
  const monthlyCells = React.useMemo(
    () => buildMonthlyCalendarCells(selectedYear, selectedMonth),
    [selectedYear, selectedMonth],
  );

  const monthlyWeeks = React.useMemo(() => chunkWeeks(monthlyCells), [monthlyCells]);

  const monthlyOccurrencesByDate = React.useMemo(() => {
    const byDate = new Map<string, MaintenanceScheduleRecord[]>();
    for (const sched of filteredSchedules) {
      if (sched.isArchived) continue;
      const dates = projectScheduleDatesForMonth(sched, selectedYear, selectedMonth);
      for (const iso of dates) {
        const list = byDate.get(iso) ?? [];
        list.push(sched);
        byDate.set(iso, list);
      }
    }
    return byDate;
  }, [filteredSchedules, selectedYear, selectedMonth]);

  // External vendor schedules displayed as quiet weekly spanning bars (Sun–Thu)
  const weekVendorSchedulesMap = React.useMemo(() => {
    const byWeekIndex = new Map<number, MaintenanceScheduleRecord[]>();
    monthlyWeeks.forEach((week, wi) => {
      const seen = new Set<string>();
      const items: MaintenanceScheduleRecord[] = [];
      for (const cell of week) {
        if (!cell.inCurrentMonth) continue;
        const dayItems = monthlyOccurrencesByDate.get(cell.dateIso) ?? [];
        for (const sched of dayItems) {
          if (sched.isExternalVendor && !seen.has(sched.schedId)) {
            seen.add(sched.schedId);
            items.push(sched);
          }
        }
      }
      if (items.length > 0) {
        byWeekIndex.set(wi, items);
      }
    });
    return byWeekIndex;
  }, [monthlyWeeks, monthlyOccurrencesByDate]);

  const selectedDayWeekVendors = React.useMemo(() => {
    if (!selectedDayIso) return [];
    const wi = monthlyWeeks.findIndex((week) => week.some((c) => c.dateIso === selectedDayIso));
    return wi >= 0 ? (weekVendorSchedulesMap.get(wi) ?? []) : [];
  }, [selectedDayIso, monthlyWeeks, weekVendorSchedulesMap]);

  const unscheduledEquipment = React.useMemo(
    () => equipmentList.filter((eq) => eq.isUnscheduled && eq.status !== 'archived'),
    [equipmentList],
  );

  const hasFilters =
    query.trim().length > 0 ||
    frequencyFilter !== 'all' ||
    executorFilter !== 'all' ||
    departmentFilter !== 'all' ||
    equipmentFilter !== 'all';

  const resetFilters = () => {
    setQuery('');
    setFrequencyFilter('all');
    setExecutorFilter('all');
    setDepartmentFilter('all');
    setEquipmentFilter('all');
  };

  const goPrevMonth = () => {
    setSelectedDayIso(null);
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    setSelectedDayIso(null);
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setSelectedDayIso(null);
    setSelectedYear(currentYear);
    setSelectedMonth(currentMonthIndex);
  };

  const openCreateSchedule = (dateIso?: string) => {
    setScheduleDialogMode('create');
    setEditingSchedule(null);
    setDefaultCreateDateIso(dateIso);
    setScheduleDialogOpen(true);
  };

  const openEditSchedule = React.useCallback((sched: MaintenanceScheduleRecord) => {
    setScheduleDialogMode('edit');
    setEditingSchedule(sched);
    setScheduleDialogOpen(true);
  }, []);

  const handleToggleScheduleArchive = React.useCallback(
    async (sched: MaintenanceScheduleRecord) => {
      if (!currentUser) return;
      const nextArchived = !sched.isArchived;
      const result = await getMechanixDataService().setMaintenanceScheduleArchived(
        currentUser,
        sched.schedId,
        nextArchived,
      );
      if (!result.ok) {
        toast.error(result.error);
        return;
      }
      invalidateDemoData();
      toast.success(
        nextArchived
          ? `התזמון ${sched.schedId} הועבר לארכיון (ללא מחיקה לצמיתות).`
          : `התזמון ${sched.schedId} שוחזר לפעילות.`,
      );
    },
    [currentUser, invalidateDemoData],
  );

  const columns = React.useMemo<DataTableColumnDef<MaintenanceScheduleRecord, unknown>[]>(
    () => [
      {
        accessorKey: 'eqId',
        header: 'ציוד ותזמון',
        cell: ({row}) => {
          const item = row.original;
          const multiCount = scheduleCountByEquipment.get(item.eqId) ?? 1;
          return (
            <div className="min-w-[200px] space-y-0.5">
              <div className="flex flex-wrap items-center gap-1.5">
                <Link
                  to="/equipment/$id"
                  params={{id: item.eqId}}
                  className="font-medium text-foreground hover:text-[var(--interactive-fg)] hover:underline"
                >
                  {item.eqName}
                </Link>
                <TechCode className="text-[length:var(--fs-badge)] text-muted-foreground">
                  {item.eqId}
                </TechCode>
                {multiCount > 1 && !item.isArchived ? (
                  <Badge variant="info">{multiCount} תזמונים</Badge>
                ) : null}
                {item.isArchived ? <Badge variant="neutral">בארכיון</Badge> : null}
              </div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">{item.title}</div>
              {item.templateNote ? (
                <div className="flex items-center gap-1 text-[length:var(--fs-badge)] text-[var(--status-warning-fg)]">
                  <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
                  <span>{item.templateNote}</span>
                </div>
              ) : null}
            </div>
          );
        },
      },
      {
        accessorKey: 'department',
        header: 'מחלקה ומיקום',
        cell: ({row}) => (
          <div className="text-[length:var(--fs-secondary)]">
            <div className="font-medium text-foreground">{row.original.department}</div>
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              {row.original.building}
            </div>
          </div>
        ),
      },
      {
        accessorKey: 'frequency',
        header: 'תדירות וגורם מבצע',
        cell: ({row}) => (
          <div className="flex flex-wrap items-center gap-1.5">
            <FrequencyBadge frequency={row.original.frequency} />
            {row.original.isExternalVendor ? (
              <ExternalVendorBadge />
            ) : (
              <Badge variant="neutral">צוות פנימי</Badge>
            )}
          </div>
        ),
      },
      {
        accessorKey: 'policy',
        header: 'מדיניות תזמון',
        cell: ({row}) => (
          <span className="text-[length:var(--fs-secondary)] text-muted-foreground">
            {SCHEDULING_POLICY_LABELS[row.original.policy]}
          </span>
        ),
      },
      {
        accessorKey: 'nextDueIso',
        header: 'מועד יעד',
        cell: ({row}) => {
          const dueIso = row.original.nextDueIso;
          const isOverdue = !row.original.isArchived && diffDaysIso(todayIso, dueIso) < 0;
          return (
            <div className="space-y-0.5">
              <TechCode className="font-medium text-foreground">{formatDisplayDate(dueIso)}</TechCode>
              <div>
                <Badge variant={isOverdue ? 'error' : 'neutral'}>
                  {getRelativeDueLabel(dueIso, todayIso)}
                </Badge>
              </div>
            </div>
          );
        },
      },
      {
        id: 'actions',
        header: 'פעולות',
        enableSorting: false,
        cell: ({row}) => (
          <div className="flex items-center gap-1">
            <Button
              type="button"
              variant="secondary"
              size="xs"
              onClick={() => setDetailScheduleId(row.original.schedId)}
            >
              פרטים
            </Button>
            {isAdmin ? (
              <Button
                type="button"
                variant="ghost"
                size="xs"
                aria-label={`עריכת תזמון ${row.original.schedId}`}
                onClick={() => openEditSchedule(row.original)}
              >
                <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Button>
            ) : null}
          </div>
        ),
      },
    ],
    [scheduleCountByEquipment, todayIso, isAdmin, openEditSchedule, setDetailScheduleId],
  );

  if (schedulesLoading) {
    return (
      <PageContainer maxWidth="dashboard">
        <Card>
          <LoadingState rows={5} />
        </Card>
      </PageContainer>
    );
  }

  if (schedulesError) {
    return (
      <PageContainer maxWidth="dashboard">
        <ErrorState title="טעינת לוח הטיפולים נכשלה" onRetry={() => void refetchSchedules()} />
      </PageContainer>
    );
  }

  const isViewingCurrentMonth =
    selectedYear === currentYear && selectedMonth === currentMonthIndex;

  return (
    <PageContainer maxWidth="dashboard" className="print-landscape">
      <div className="w-full space-y-4">
        <Tabs
          value={activeTab}
          onValueChange={(v) => setActiveTab(v as 'monthly' | 'annual' | 'list')}
          className="space-y-3"
        >
          {/* Quiet header: equal-height frameless tabs, symmetrical alignment */}
          <div className="flex flex-col gap-2.5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center justify-between gap-2.5 sm:justify-start">
              <h1 className="mech-page-title text-foreground">
                <span className="sr-only">לוח טיפולים ותחזוקה מונעת</span>
                <span aria-hidden="true">לוח טיפולים</span>
              </h1>
              <div className="no-print flex items-center gap-1.5 sm:hidden">
                <Button
                  type="button"
                  variant={filtersOpen || hasFilters ? 'secondary' : 'ghost'}
                  size="icon-sm"
                  className="relative"
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  aria-expanded={filtersOpen}
                  aria-label="סינון לוח טיפולים"
                >
                  <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
                  {hasFilters ? (
                    <span
                      className="absolute end-1.5 top-1.5 h-1.5 w-1.5 rounded-full bg-primary"
                      aria-label="סינון פעיל"
                    />
                  ) : null}
                </Button>
                {isAdmin ? (
                  <Button
                    type="button"
                    size="icon-sm"
                    onClick={() => openCreateSchedule()}
                    aria-label="תיאום טיפול חדש"
                  >
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                  </Button>
                ) : null}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3 sm:justify-end">
              <TabsList className="no-print h-9 w-full justify-between gap-1 rounded-none border-0 bg-transparent p-0 shadow-none sm:w-auto sm:justify-start">
                <TabsTrigger
                  value="monthly"
                  className="h-9 flex-1 gap-1.5 rounded-[var(--radius-btn-sm)] border-0 bg-transparent px-3 text-[length:var(--fs-button)] font-medium text-muted-foreground shadow-none hover:bg-secondary/60 hover:text-foreground data-[state=active]:bg-secondary data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-none sm:flex-initial"
                >
                  <CalendarDays className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>לוח שנה</span>
                </TabsTrigger>
                <TabsTrigger
                  value="annual"
                  className="h-9 flex-1 gap-1.5 rounded-[var(--radius-btn-sm)] border-0 bg-transparent px-3 text-[length:var(--fs-button)] font-medium text-muted-foreground shadow-none hover:bg-secondary/60 hover:text-foreground data-[state=active]:bg-secondary data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-none sm:flex-initial"
                >
                  <Grid3X3 className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>תצוגה שנתית</span>
                </TabsTrigger>
                <TabsTrigger
                  value="list"
                  className="h-9 flex-1 gap-1.5 rounded-[var(--radius-btn-sm)] border-0 bg-transparent px-3 text-[length:var(--fs-button)] font-medium text-muted-foreground shadow-none hover:bg-secondary/60 hover:text-foreground data-[state=active]:bg-secondary data-[state=active]:font-semibold data-[state=active]:text-foreground data-[state=active]:shadow-none sm:flex-initial"
                >
                  <List className="h-4 w-4 shrink-0" strokeWidth={1.75} />
                  <span>תצוגת רשימה</span>
                </TabsTrigger>
              </TabsList>

              <div className="no-print hidden items-center gap-1.5 sm:flex">
                <Button
                  type="button"
                  variant={filtersOpen || hasFilters ? 'secondary' : 'ghost'}
                  size="sm"
                  className="h-9"
                  onClick={() => setFiltersOpen((prev) => !prev)}
                  aria-expanded={filtersOpen}
                  aria-label="סינון לוח טיפולים"
                >
                  <SlidersHorizontal className="h-4 w-4" strokeWidth={1.75} />
                  <span>סינון</span>
                  {hasFilters ? (
                    <span
                      className="h-1.5 w-1.5 rounded-full bg-primary"
                      aria-label="סינון פעיל"
                    />
                  ) : null}
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="h-9 w-9"
                  onClick={() => window.print()}
                  aria-label="הדפסת A4 לרוחב"
                  title="הדפסת A4 לרוחב"
                >
                  <Printer className="h-4 w-4" strokeWidth={1.75} />
                </Button>
                {isAdmin ? (
                  <Button type="button" size="sm" className="h-9" onClick={() => openCreateSchedule()}>
                    <Plus className="h-4 w-4" strokeWidth={1.75} />
                    <span>תיאום</span>
                  </Button>
                ) : null}
              </div>
            </div>
          </div>

          {/* Collapsible Filters Toolbar (hidden by default for zero visual noise) */}
          {filtersOpen ? (
            <PageToolbar
              className="no-print"
              start={
                <>
                  <div className="relative min-w-[180px] flex-1 sm:max-w-xs">
                    <Search
                      className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <Input
                      value={query}
                      onChange={(e) => setQuery(e.target.value)}
                      placeholder="חיפוש ציוד, מזהה, כותרת..."
                      aria-label="סינון לוח טיפולים"
                      className="ps-9"
                    />
                  </div>

                  <Select value={departmentFilter} onValueChange={setDepartmentFilter}>
                    <SelectTrigger className="w-full sm:w-[155px]" aria-label="סינון לפי מחלקה">
                      <SelectValue placeholder="כל המחלקות" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">כל המחלקות</SelectItem>
                      {departments.map((dept) => (
                        <SelectItem key={dept} value={dept}>
                          {dept}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={equipmentFilter} onValueChange={setEquipmentFilter}>
                    <SelectTrigger className="w-full sm:w-[170px]" aria-label="סינון לפי ציוד">
                      <SelectValue placeholder="כל הציוד" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">כל הציוד</SelectItem>
                      {equipmentFilterOptions.map(([eqId, eqName]) => (
                        <SelectItem key={eqId} value={eqId}>
                          {eqName} ({eqId})
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>

                  <Select value={frequencyFilter} onValueChange={setFrequencyFilter}>
                    <SelectTrigger className="w-full sm:w-[140px]" aria-label="סינון לפי תדירות">
                      <SelectValue placeholder="כל התדירויות" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">כל התדירויות</SelectItem>
                      <SelectItem value="monthly">{FREQUENCY_LABELS.monthly}</SelectItem>
                      <SelectItem value="quarterly">{FREQUENCY_LABELS.quarterly}</SelectItem>
                      <SelectItem value="annual">{FREQUENCY_LABELS.annual}</SelectItem>
                      <SelectItem value="exceptional">{FREQUENCY_LABELS.exceptional}</SelectItem>
                    </SelectContent>
                  </Select>

                  <Select
                    value={executorFilter}
                    onValueChange={(v) => setExecutorFilter(v as 'all' | 'internal' | 'vendor')}
                  >
                    <SelectTrigger className="w-full sm:w-[135px]" aria-label="סינון לפי גורם מבצע">
                      <SelectValue placeholder="כל הגורמים" />
                    </SelectTrigger>
                    <SelectContent>
                      <SelectItem value="all">כל הגורמים</SelectItem>
                      <SelectItem value="internal">צוות פנימי</SelectItem>
                      <SelectItem value="vendor">גורם חוץ</SelectItem>
                    </SelectContent>
                  </Select>
                </>
              }
              end={
                <div className="flex flex-wrap items-center gap-1.5">
                  {archivedCount > 0 ? (
                    <Button
                      type="button"
                      variant={showArchived ? 'secondary' : 'ghost'}
                      size="xs"
                      onClick={() => setShowArchived((prev) => !prev)}
                    >
                      <Archive className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>
                        {showArchived ? `מציג ארכיון (${archivedCount})` : `ארכיון (${archivedCount})`}
                      </span>
                    </Button>
                  ) : null}
                  {hasFilters ? (
                    <Button type="button" variant="ghost" size="sm" onClick={resetFilters}>
                      <Filter className="h-4 w-4" strokeWidth={1.75} />
                      <span>ניקוי סינון</span>
                    </Button>
                  ) : null}
                </div>
              }
            />
          ) : null}

          {/* Annual view year selector */}
          {activeTab === 'annual' ? (
            <div className="no-print flex items-center justify-end gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => setSelectedYear((y) => y - 1)}
                aria-label="שנה קודמת"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </Button>
              <Select
                value={String(selectedYear)}
                onValueChange={(val) => setSelectedYear(Number(val))}
              >
                <SelectTrigger className="h-8 w-[96px]" aria-label="בחירת שנה">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {yearOptions.map((y) => (
                    <SelectItem key={y} value={String(y)}>
                      {y}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => setSelectedYear((y) => y + 1)}
                aria-label="שנה הבאה"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              </Button>
            </div>
          ) : null}

          {/* TAB 1 (DEFAULT): Minimalist Unified Monthly Calendar */}
          <TabsContent value="monthly" className="mt-0 space-y-3">
            <Card className="overflow-hidden">
              {/* Symmetrical Bar: Centered ‹ Month Year › with Today button balanced on end */}
              <div className="grid grid-cols-3 items-center gap-2 border-b border-[var(--border-subtle)] px-4 py-3 sm:px-5">
                <div className="flex items-center justify-start" aria-hidden="true" />

                <div className="flex items-center justify-center gap-2 sm:gap-3">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    onClick={goPrevMonth}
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
                    onClick={goNextMonth}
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
                    onClick={goToday}
                    className={cn('no-print h-8', isViewingCurrentMonth && 'text-muted-foreground')}
                  >
                    היום
                  </Button>
                </div>
              </div>

              {/* Weekday Headers (RTL: Sun on right ... Sat on left) */}
              <div className="grid grid-cols-7 border-b border-[var(--border-subtle)] bg-secondary/35 text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                {HEBREW_WEEKDAY_SHORT.map((dayLabel, idx) => (
                  <div
                    key={dayLabel}
                    className={cn(
                      'py-2.5 text-center',
                      idx > 0 && 'border-s border-[var(--border-subtle)]',
                    )}
                  >
                    {dayLabel}
                  </div>
                ))}
              </div>

              {/* Weeks Grid (Desktop: airy pills + Sun–Thu purple vendor bars | Mobile: dot calendar) */}
              <div className="w-full">
                {monthlyWeeks.map((week, wi) => {
                  const weekVendors = weekVendorSchedulesMap.get(wi) ?? [];
                  return (
                    <div key={week[0]?.dateIso ?? wi}>
                      {/* Continuous weekly bar for external vendor schedules (desktop/tablet) */}
                      {weekVendors.length > 0 ? (
                        <div className="hidden grid-cols-7 gap-1 border-t border-[var(--border-subtle)] bg-card px-1.5 py-1 md:grid">
                          {weekVendors.map((vendorSched) => (
                            <button
                              key={`bar-${wi}-${vendorSched.schedId}`}
                              type="button"
                              onClick={() => setDetailScheduleId(vendorSched.schedId)}
                              title={`${vendorSched.eqName} — ${vendorSched.title}`}
                              className="col-span-5 flex min-w-0 cursor-pointer items-center gap-1.5 rounded-[var(--radius-tooltip)] border border-[var(--freq-vendor-border)] bg-[var(--freq-vendor-bg)] px-2 py-0.5 text-start text-[length:var(--fs-badge)] font-medium text-[var(--freq-vendor-fg)] transition-opacity hover:opacity-85"
                            >
                              <Building2
                                className="h-3.5 w-3.5 shrink-0 text-[var(--freq-vendor)]"
                                strokeWidth={1.75}
                                aria-hidden="true"
                              />
                              <span className="truncate">{vendorSched.eqName}</span>
                            </button>
                          ))}
                        </div>
                      ) : null}

                      {/* 7 Day Cells */}
                      <div className="grid grid-cols-7">
                        {week.map((cell, di) => {
                          const allDayItems = cell.inCurrentMonth
                            ? (monthlyOccurrencesByDate.get(cell.dateIso) ?? [])
                            : [];
                          const internalOrDirectDesktopItems = allDayItems.filter(
                            (s) => !s.isExternalVendor,
                          );
                          const holiday = cell.inCurrentMonth
                            ? getIsraeliCalendarDay(cell.dateIso)
                            : null;
                          const isBlockedHoliday = Boolean(holiday?.isBlocked);
                          const isShabbat = cell.weekdayIndex === 6;
                          const isToday = cell.dateIso === todayIso;
                          const isSelected = cell.dateIso === selectedDayIso;

                          // Collect up to 3 distinct dot colors for mobile dot calendar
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
                          if (
                            weekVendors.length > 0 &&
                            cell.weekdayIndex >= 0 &&
                            cell.weekdayIndex <= 4 &&
                            !seenDots.has('vendor')
                          ) {
                            seenDots.add('vendor');
                            mobileDots.push('bg-[var(--freq-vendor)]');
                          }
                          if (isBlockedHoliday && !seenDots.has('holiday')) {
                            seenDots.add('holiday');
                            mobileDots.push('bg-[var(--status-error)]');
                          }

                          return (
                            <button
                              key={cell.dateIso}
                              type="button"
                              onClick={() => setSelectedDayIso(cell.dateIso)}
                              aria-label={`${cell.dayOfMonth} ב${HEBREW_MONTH_NAMES[Number(cell.dateIso.slice(5, 7)) - 1] ?? HEBREW_MONTH_NAMES[selectedMonth]}${
                                isBlockedHoliday && holiday ? `, ${holiday.name}` : ''
                              }${allDayItems.length > 0 ? `, ${allDayItems.length} טיפולים` : ''}`}
                              className={cn(
                                'flex min-w-0 cursor-pointer flex-col border-t border-[var(--border-subtle)] text-start transition-colors hover:bg-secondary/30',
                                di > 0 && 'border-s border-[var(--border-subtle)]',
                                'min-h-[60px] items-center justify-start px-0.5 py-2 md:min-h-[118px] md:items-stretch md:p-2.5 lg:min-h-[128px]',
                                !cell.inCurrentMonth && 'bg-secondary/20 opacity-40',
                                cell.inCurrentMonth && isShabbat && 'bg-secondary/25',
                                cell.inCurrentMonth && isBlockedHoliday && 'bg-[var(--status-error-bg)]/60',
                                isSelected && 'md:ring-1 md:ring-inset md:ring-ring',
                              )}
                            >
                              {/* Number row */}
                              <div className="flex w-full items-center justify-center md:mb-1.5 md:justify-between md:gap-1">
                                <span
                                  className={cn(
                                    'mech-code inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full text-[length:var(--fs-secondary)] font-semibold',
                                    isToday || isSelected
                                      ? 'bg-primary text-primary-foreground'
                                      : 'text-foreground',
                                  )}
                                >
                                  {cell.dayOfMonth}
                                </span>
                                {isBlockedHoliday && holiday ? (
                                  <span className="hidden max-w-[96px] truncate text-[length:var(--fs-badge)] text-[var(--status-error-fg)] md:inline">
                                    {holiday.name}
                                  </span>
                                ) : null}
                              </div>

                              {/* Mobile: crisp centered dots only */}
                              <div className="mt-1 flex min-h-[8px] items-center justify-center gap-1 md:hidden">
                                {mobileDots.slice(0, 3).map((dotClass, idx) => (
                                  <span
                                    key={`${cell.dateIso}-dot-${idx}`}
                                    className={cn('h-1.5 w-1.5 rounded-full', dotClass)}
                                    aria-hidden="true"
                                  />
                                ))}
                              </div>

                              {/* Desktop: quiet tinted pills (max 2 + overflow counter) */}
                              <div className="hidden w-full flex-col gap-1 md:flex">
                                {internalOrDirectDesktopItems.slice(0, 2).map((sched) => (
                                  <span
                                    key={`${cell.dateIso}-${sched.schedId}`}
                                    className={cn(
                                      'flex w-full min-w-0 items-center gap-1.5 truncate rounded-[var(--radius-tooltip)] border px-1.5 py-0.5 text-[length:var(--fs-badge)] font-medium',
                                      FREQUENCY_CELL_CLASS[sched.frequency],
                                    )}
                                  >
                                    <span
                                      className={cn(
                                        'h-1.5 w-1.5 shrink-0 rounded-full',
                                        FREQUENCY_DOT_CLASS[sched.frequency],
                                      )}
                                      aria-hidden="true"
                                    />
                                    <span className="truncate">{sched.eqName}</span>
                                  </span>
                                ))}
                                {internalOrDirectDesktopItems.length > 2 ? (
                                  <span className="px-1 text-[length:var(--fs-badge)] font-medium text-muted-foreground">
                                    +{internalOrDirectDesktopItems.length - 2}
                                  </span>
                                ) : null}
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
            </Card>

            {/* Minimal 4-color dot legend */}
            <div className="flex flex-wrap items-center justify-center gap-5 text-[length:var(--fs-badge)] font-medium text-muted-foreground">
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--freq-monthly)]" aria-hidden="true" />
                <span>חודשי</span>
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="h-2.5 w-2.5 rounded-full bg-[var(--freq-quarterly)]" aria-hidden="true" />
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
          </TabsContent>

        {/* TAB 2: Annual 12-Month Matrix */}
        <TabsContent value="annual">
          {filteredSchedules.filter((s) => !s.isArchived).length === 0 ? (
            <Card>
              <EmptyState
                icon={Calendar}
                title="אין תזמונים פעילים להצגה במטריצה השנתית"
                description="שנו את תנאי הסינון או הוסיפו תזמון חדש כדי לצפות בפריסה השנתית."
              />
            </Card>
          ) : (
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
                    <caption className="sr-only">
                      מטריצת תחזוקה מונעת שנתית לשנת {selectedYear}
                    </caption>
                    <thead className="border-b border-border bg-secondary/60 text-[length:var(--fs-badge)] text-muted-foreground">
                      <tr>
                        <th scope="col" className="min-w-[210px] px-3 py-2.5 text-start font-semibold">
                          ציוד ותזמון
                        </th>
                        <th scope="col" className="whitespace-nowrap px-2.5 py-2.5 text-start font-semibold">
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
                      {filteredSchedules
                        .filter((s) => !s.isArchived)
                        .map((schedule) => {
                          const activeMonths = new Set(
                            projectScheduleMonthsForYear(schedule, selectedYear),
                          );
                          const multiCount = scheduleCountByEquipment.get(schedule.eqId) ?? 1;
                          return (
                            <tr key={schedule.schedId} className="hover:bg-secondary/35">
                              <td className="px-3 py-2.5">
                                <button
                                  type="button"
                                  onClick={() => setDetailScheduleId(schedule.schedId)}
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
                                    className={cn(
                                      'px-1 py-2 text-center',
                                      isCurrentCol && 'bg-accent/20',
                                    )}
                                  >
                                    {scheduled ? (
                                      <button
                                        type="button"
                                        onClick={() => setDetailScheduleId(schedule.schedId)}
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
          )}
        </TabsContent>

        {/* TAB 3: Schedules Data Table */}
        <TabsContent value="list">
          <DataTable
            columns={columns}
            data={filteredSchedules}
            getRowId={(row) => row.schedId}
            onRowClick={(row) => setDetailScheduleId(row.schedId)}
            caption="טבלת תוכנית תחזוקה מונעת"
            emptyTitle="לא נמצאו תזמונים תואמים"
            emptyDescription="נסו לנקות את הסינון או לבחור מחלקה אחרת."
            emptyAction={
              hasFilters ? (
                <Button type="button" variant="secondary" size="sm" onClick={resetFilters}>
                  ניקוי סינון
                </Button>
              ) : undefined
            }
            renderMobileRecord={(item) => {
              const isOverdue = !item.isArchived && diffDaysIso(todayIso, item.nextDueIso) < 0;
              return (
                <Card>
                  <CardContent className="space-y-2.5 p-4">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 space-y-0.5">
                        <Link
                          to="/equipment/$id"
                          params={{id: item.eqId}}
                          className="block truncate font-semibold text-foreground hover:text-[var(--interactive-fg)]"
                        >
                          {item.eqName}
                        </Link>
                        <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                          <TechCode>{item.eqId}</TechCode> · {item.department}
                        </div>
                      </div>
                      <Badge variant={item.isArchived ? 'neutral' : isOverdue ? 'error' : 'neutral'}>
                        {item.isArchived
                          ? 'בארכיון'
                          : getRelativeDueLabel(item.nextDueIso, todayIso)}
                      </Badge>
                    </div>

                    <p className="text-[length:var(--fs-secondary)] text-foreground">{item.title}</p>

                    <div className="flex flex-wrap items-center gap-1.5">
                      <FrequencyBadge frequency={item.frequency} />
                      {item.isExternalVendor ? (
                        <ExternalVendorBadge />
                      ) : (
                        <Badge variant="neutral">צוות פנימי</Badge>
                      )}
                      <Badge variant="outline">{SCHEDULING_POLICY_LABELS[item.policy]}</Badge>
                    </div>

                    <div className="flex items-center justify-between border-t border-[var(--border-subtle)] pt-2">
                      <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                        מועד יעד: <TechCode>{formatDisplayDate(item.nextDueIso)}</TechCode>
                      </span>
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() => setDetailScheduleId(item.schedId)}
                      >
                        פרטי תזמון
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              );
            }}
          />
        </TabsContent>
      </Tabs>

        {/* Unscheduled equipment transparency section (AGENTS.md Rule 6) — collapsed to keep calendar calm */}
        {unscheduledEquipment.length > 0 ? (
          <details className="no-print group rounded-[var(--radius-card)] border border-border bg-card/60">
            <summary className="flex cursor-pointer list-none items-center justify-between gap-2 px-4 py-2.5 text-[length:var(--fs-badge)] font-medium text-muted-foreground hover:text-foreground">
              <span>ציוד לא מתוזמן במכוון ({unscheduledEquipment.length})</span>
              <ChevronLeft
                className="h-4 w-4 shrink-0 transition-transform group-open:-rotate-90"
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </summary>
            <div className="grid grid-cols-1 gap-3 border-t border-[var(--border-subtle)] p-4 md:grid-cols-2">
              {unscheduledEquipment.map((eq) => (
                <Alert key={eq.eqId} variant="info" title={`${eq.name} (${eq.eqId})`}>
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <span>{eq.unscheduledReason ?? 'לא הוגדר תזמון תחזוקה מונעת.'}</span>
                    <Button asChild variant="secondary" size="xs">
                      <Link to="/equipment/$id" params={{id: eq.eqId}}>
                        פתיחת כרטיס
                      </Link>
                    </Button>
                  </div>
                </Alert>
              ))}
            </div>
          </details>
        ) : null}
      </div>

      {/* Schedule Details Dialog — strictly NO direct completion from board */}
      <DialogLayout
        open={Boolean(detailSchedule)}
        onOpenChange={(open) => {
          if (!open) setDetailScheduleId(null);
        }}
        title={detailSchedule ? `פרטי תזמון — ${detailSchedule.eqName}` : 'פרטי תזמון'}
        description={
          detailSchedule
            ? `${detailSchedule.eqId} · ${detailSchedule.building} · ${detailSchedule.department}`
            : undefined
        }
        footer={
          detailSchedule ? (
            <div className="flex w-full flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                {isAdmin ? (
                  <>
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => {
                        const target = detailSchedule;
                        setDetailScheduleId(null);
                        openEditSchedule(target);
                      }}
                    >
                      <Pencil className="h-4 w-4" strokeWidth={1.75} />
                      <span>עריכה</span>
                    </Button>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleToggleScheduleArchive(detailSchedule)}
                    >
                      {detailSchedule.isArchived ? (
                        <>
                          <ArchiveRestore className="h-4 w-4" strokeWidth={1.75} />
                          <span>שחזור תזמון</span>
                        </>
                      ) : (
                        <>
                          <Archive className="h-4 w-4" strokeWidth={1.75} />
                          <span>ארכוב תזמון</span>
                        </>
                      )}
                    </Button>
                  </>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Button asChild variant="secondary" size="sm">
                  <Link
                    to="/equipment/$id"
                    params={{id: detailSchedule.eqId}}
                    onClick={() => setDetailScheduleId(null)}
                  >
                    <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                    <span>כרטיס ציוד</span>
                  </Link>
                </Button>
                {!detailSchedule.isArchived ? (
                  <Button
                    type="button"
                    size="sm"
                    onClick={() => {
                      const target = detailSchedule;
                      setDetailScheduleId(null);
                      void navigate({
                        to: '/inspections',
                        search: {eqId: target.eqId, schedId: target.schedId},
                      });
                    }}
                  >
                    <ClipboardCheck className="h-4 w-4" strokeWidth={1.75} />
                    <span>פתיחת טופס ביקורת</span>
                  </Button>
                ) : null}
              </div>
            </div>
          ) : null
        }
      >
        {detailSchedule ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-2">
              <FrequencyBadge frequency={detailSchedule.frequency} />
              {detailSchedule.isExternalVendor ? (
                <ExternalVendorBadge />
              ) : (
                <Badge variant="neutral">צוות פנימי</Badge>
              )}
              <Badge variant="outline">{SCHEDULING_POLICY_LABELS[detailSchedule.policy]}</Badge>
              {detailSchedule.isArchived ? <Badge variant="neutral">בארכיון</Badge> : null}
            </div>

            <div className="text-[length:var(--fs-body)] font-semibold text-foreground">
              {detailSchedule.title}
            </div>

            <dl className="grid grid-cols-2 gap-3 rounded-[var(--radius-dropdown)] border border-border bg-secondary/25 p-3.5 text-[length:var(--fs-secondary)]">
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">מזהה תזמון</dt>
                <dd className="font-medium">
                  <TechCode>{detailSchedule.schedId}</TechCode>
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">מועד יעד הבא</dt>
                <dd className="font-medium">
                  <TechCode>{formatDisplayDate(detailSchedule.nextDueIso)}</TechCode>
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">תאריך עוגן קלנדרי</dt>
                <dd className="font-medium">
                  <TechCode>{formatDisplayDate(detailSchedule.anchorIso)}</TechCode>
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">ביקורת מתועדת אחרונה</dt>
                <dd className="font-medium">
                  {detailSchedule.lastCompletedIso ? (
                    <TechCode>{formatDisplayDate(detailSchedule.lastCompletedIso)}</TechCode>
                  ) : (
                    '—'
                  )}
                </dd>
              </div>
            </dl>

            {detailSchedule.isExternalVendor
              ? (() => {
                  const vendorContacts = findVendorContactsForEquipment(
                    contacts,
                    detailSchedule.eqId,
                  );
                  if (vendorContacts.length === 0) return null;
                  return (
                    <div className="space-y-2 rounded-[var(--radius-dropdown)] border border-border bg-secondary/20 p-3.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[length:var(--fs-badge)] font-semibold text-foreground">
                          איש קשר ספק
                        </span>
                        <Link
                          to="/contacts"
                          onClick={() => setDetailScheduleId(null)}
                          className="text-[length:var(--fs-badge)] text-[var(--interactive-fg)] hover:underline"
                        >
                          כל אנשי הקשר
                        </Link>
                      </div>
                      <div className="divide-y divide-[var(--border-subtle)]">
                        {vendorContacts.map((vendor) => {
                          const phones = parsePhoneNumbers(vendor.phone);
                          const email = vendor.email?.trim() || null;
                          return (
                            <div
                              key={vendor.contactId}
                              className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0 last:pb-0"
                            >
                              <div className="min-w-0">
                                <div className="truncate text-[length:var(--fs-secondary)] font-semibold text-foreground">
                                  {vendor.name}
                                </div>
                                <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                                  {vendor.departmentOrVendor}
                                </div>
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5">
                                {phones.map((phone) => (
                                  <Button key={phone} asChild variant="outline" size="xs">
                                    <a href={toTelHref(phone)}>
                                      <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                                      <span className="mech-code">{phone}</span>
                                    </a>
                                  </Button>
                                ))}
                                {email ? (
                                  <Button asChild variant="outline" size="xs">
                                    <a href={`mailto:${email}`}>
                                      <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
                                      <span>מייל</span>
                                    </a>
                                  </Button>
                                ) : null}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  );
                })()
              : null}

            {detailSchedule.templateNote ? (
              <Alert variant="warning" title="הערת תבנית">
                {detailSchedule.templateNote}
              </Alert>
            ) : null}

            <Alert variant="info" title="הפרדת תכנון מביצוע">
              לא ניתן להשלים טיפול או לשנות סטטוס ציוד ישירות מלוח הטיפולים. לביצוע ותיעוד יש
              לפתוח את טופס הביקורת הייעודי.
            </Alert>
          </div>
        ) : null}
      </DialogLayout>

      <MaintenanceDaySheet
        dateIso={selectedDayIso}
        onClose={() => setSelectedDayIso(null)}
        daySchedules={selectedDayIso ? (monthlyOccurrencesByDate.get(selectedDayIso) ?? []) : []}
        weekVendorSchedules={selectedDayWeekVendors}
        contacts={contacts}
        canCreate={isAdmin}
        onSelectSchedule={(schedId) => setDetailScheduleId(schedId)}
        onOpenInspection={(sched) => {
          void navigate({
            to: '/inspections',
            search: {eqId: sched.eqId, schedId: sched.schedId},
          });
        }}
        onRequestCreate={(dateIso) => openCreateSchedule(dateIso)}
      />

      {currentUser && isAdmin ? (
        <ScheduleFormDialog
          open={scheduleDialogOpen}
          onOpenChange={setScheduleDialogOpen}
          mode={scheduleDialogMode}
          initialSchedule={editingSchedule}
          defaultEqId={equipmentFilter !== 'all' ? equipmentFilter : undefined}
          defaultDateIso={defaultCreateDateIso}
          actor={currentUser}
          equipmentList={equipmentList}
          onSaved={() => invalidateDemoData()}
        />
      ) : null}
    </PageContainer>
  );
}
