import * as React from 'react';
import {Link, useNavigate, useSearch} from '@tanstack/react-router';
import {
  AlertTriangle,
  Archive,
  ArchiveRestore,
  Calendar,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  ClipboardCheck,
  ExternalLink,
  Filter,
  Grid3X3,
  List,
  Pencil,
  Plus,
  Printer,
  Search,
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
import {
  buildMonthlyCalendarCells,
  projectScheduleDatesForMonth,
  projectScheduleMonthsForYear,
} from '@shared/domain/maintenanceSchedule';
import {hasPermission} from '@shared/domain/permissions';
import type {MaintenanceFrequency, MaintenanceScheduleRecord} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useDemoUsers,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useMaintenanceSchedules,
} from '@/hooks/useDemoData';
import {getMechanixDataService} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
import {PageSection} from '@/components/common/PageSection';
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

export function MaintenancePage() {
  const navigate = useNavigate();
  const routeSearch = useSearch({strict: false}) as {schedId?: string; eqId?: string; view?: string};
  const {activeUserId} = useTheme();
  const {data: users = []} = useDemoUsers();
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

  const currentUser = users.find((u) => u.userId === activeUserId) ?? users[0];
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

  const monthlyAgendaGroups = React.useMemo(() => {
    const entries = Array.from(monthlyOccurrencesByDate.entries()).sort((a, b) =>
      a[0].localeCompare(b[0]),
    );
    return entries.map(([dateIso, items]) => ({dateIso, items}));
  }, [monthlyOccurrencesByDate]);

  const monthlyTotalOccurrences = React.useMemo(
    () => monthlyAgendaGroups.reduce((sum, group) => sum + group.items.length, 0),
    [monthlyAgendaGroups],
  );

  const unscheduledEquipment = React.useMemo(
    () => equipmentList.filter((eq) => eq.isUnscheduled && eq.status !== 'archived'),
    [equipmentList],
  );

  const overdueCount = React.useMemo(
    () => activeSchedulesOnly.filter((s) => diffDaysIso(todayIso, s.nextDueIso) < 0).length,
    [activeSchedulesOnly, todayIso],
  );

  const dueWithin14Count = React.useMemo(
    () =>
      activeSchedulesOnly.filter((s) => {
        const d = diffDaysIso(todayIso, s.nextDueIso);
        return d >= 0 && d <= 14;
      }).length,
    [activeSchedulesOnly, todayIso],
  );

  const vendorCount = React.useMemo(
    () => activeSchedulesOnly.filter((s) => s.isExternalVendor).length,
    [activeSchedulesOnly],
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
    if (selectedMonth === 0) {
      setSelectedMonth(11);
      setSelectedYear((y) => y - 1);
    } else {
      setSelectedMonth((m) => m - 1);
    }
  };

  const goNextMonth = () => {
    if (selectedMonth === 11) {
      setSelectedMonth(0);
      setSelectedYear((y) => y + 1);
    } else {
      setSelectedMonth((m) => m + 1);
    }
  };

  const goToday = () => {
    setSelectedYear(currentYear);
    setSelectedMonth(currentMonthIndex);
  };

  const openCreateSchedule = () => {
    setScheduleDialogMode('create');
    setEditingSchedule(null);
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
      <PageHeader
        title="לוח טיפולים ותחזוקה מונעת"
        description="תוכנית תחזוקה מונעת לפי תאריכים קלנדריים (ברירת מחדל: לוח שנה קבוע). ביצוע והשלמת ביקורת מתבצעים אך ורק בטופס הביקורת הייעודי."
        actions={
          <div className="no-print flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <Button type="button" size="sm" onClick={openCreateSchedule}>
                <Plus className="h-4 w-4" strokeWidth={1.75} />
                <span>הוספת תזמון</span>
              </Button>
            ) : null}
            <Button type="button" variant="secondary" size="sm" onClick={() => window.print()}>
              <Printer className="h-4 w-4" strokeWidth={1.75} />
              <span>הדפסת A4 לרוחב</span>
            </Button>
          </div>
        }
      />

      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">תזמונים פעילים</div>
            <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-foreground">
              <TechCode>{activeSchedulesOnly.length}</TechCode>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">באיחור ממועד היעד</div>
            <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-[var(--status-error-fg)]">
              <TechCode>{overdueCount}</TechCode>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">ב־14 הימים הקרובים</div>
            <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-foreground">
              <TechCode>{dueWithin14Count}</TechCode>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">באחריות גורם חוץ</div>
            <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-foreground">
              <TechCode>{vendorCount}</TechCode>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Filters Toolbar */}
      <PageToolbar
        className="no-print"
        start={
          <>
            <div className="relative min-w-[190px] flex-1 sm:max-w-xs">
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
              <SelectTrigger className="w-full sm:w-[160px]" aria-label="סינון לפי מחלקה">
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
              <SelectTrigger className="w-full sm:w-[180px]" aria-label="סינון לפי ציוד">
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
              <SelectTrigger className="w-full sm:w-[145px]" aria-label="סינון לפי תדירות">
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
              <SelectTrigger className="w-full sm:w-[140px]" aria-label="סינון לפי גורם מבצע">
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

      {/* Compact Legend */}
      <div className="flex flex-wrap items-center gap-2 rounded-[var(--radius-dropdown)] border border-border bg-secondary/25 px-3 py-2 text-[length:var(--fs-badge)]">
        <span className="font-semibold text-foreground">מקרא:</span>
        <FrequencyBadge frequency="monthly" />
        <FrequencyBadge frequency="quarterly" />
        <FrequencyBadge frequency="annual" />
        <FrequencyBadge frequency="exceptional" />
        <span className="text-muted-foreground" aria-hidden="true">|</span>
        <Badge variant="neutral">צוות פנימי</Badge>
        <ExternalVendorBadge />
        <span className="text-muted-foreground" aria-hidden="true">|</span>
        <span className="text-muted-foreground">לחיצה על טיפול פותחת פרטי תזמון בלבד (ללא השלמה ישירה)</span>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as 'monthly' | 'annual' | 'list')}
      >
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="no-print">
            <TabsTrigger value="monthly" className="gap-1.5">
              <CalendarDays className="h-4 w-4" strokeWidth={1.75} />
              <span>לוח חודשי ({monthlyTotalOccurrences})</span>
            </TabsTrigger>
            <TabsTrigger value="annual" className="gap-1.5">
              <Grid3X3 className="h-4 w-4" strokeWidth={1.75} />
              <span>מטריצה שנתית ({selectedYear})</span>
            </TabsTrigger>
            <TabsTrigger value="list" className="gap-1.5">
              <List className="h-4 w-4" strokeWidth={1.75} />
              <span>רשימת תזמונים ({filteredSchedules.length})</span>
            </TabsTrigger>
          </TabsList>

          {/* Month & Year Navigation Controls */}
          {activeTab === 'monthly' ? (
            <div className="no-print flex flex-wrap items-center gap-1.5">
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={goPrevMonth}
                aria-label="חודש קודם"
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
              </Button>
              <span className="min-w-[115px] text-center text-[length:var(--fs-table)] font-semibold text-foreground">
                {HEBREW_MONTH_NAMES[selectedMonth]} <TechCode>{selectedYear}</TechCode>
              </span>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={goNextMonth}
                aria-label="חודש הבא"
              >
                <ChevronLeft className="h-4 w-4" strokeWidth={1.75} />
              </Button>
              <Select
                value={String(selectedYear)}
                onValueChange={(val) => setSelectedYear(Number(val))}
              >
                <SelectTrigger className="h-8 w-[92px]" aria-label="בחירת שנה">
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
              {!isViewingCurrentMonth ? (
                <Button type="button" variant="ghost" size="xs" onClick={goToday}>
                  החודש הנוכחי
                </Button>
              ) : (
                <Badge variant="info">חודש נוכחי</Badge>
              )}
            </div>
          ) : activeTab === 'annual' ? (
            <div className="no-print flex items-center gap-1.5">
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
        </div>

        {/* TAB 1 (DEFAULT): Interactive Monthly Calendar (Desktop Grid + Mobile Agenda) */}
        <TabsContent value="monthly" className="space-y-4">
          <Card className="overflow-hidden">
            <CardHeader className="flex flex-col gap-2 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between">
              <CardTitle className="flex flex-wrap items-center gap-2">
                <span>
                  לוח תחזוקה חודשי — {HEBREW_MONTH_NAMES[selectedMonth]}{' '}
                  <TechCode>{selectedYear}</TechCode>
                </span>
                {isViewingCurrentMonth ? <Badge variant="info">החודש הנוכחי</Badge> : null}
              </CardTitle>
              <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                סה״כ <TechCode>{monthlyTotalOccurrences}</TechCode> מופעי טיפול מתוכננים בחודש זה
              </span>
            </CardHeader>

            <CardContent className="p-3 sm:p-4">
              {/* Desktop 7-column RTL Monthly Calendar Grid */}
              <div className="hidden md:block">
                <div className="grid grid-cols-7 gap-1.5 pb-2 text-center text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                  {HEBREW_WEEKDAY_SHORT.map((dayLabel) => (
                    <div key={dayLabel} className="py-1">
                      יום {dayLabel}
                    </div>
                  ))}
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {monthlyCells.map((cell) => {
                    const items = cell.inCurrentMonth
                      ? (monthlyOccurrencesByDate.get(cell.dateIso) ?? [])
                      : [];
                    const isToday = cell.dateIso === todayIso;
                    return (
                      <div
                        key={cell.dateIso}
                        className={cn(
                          'min-h-[108px] rounded-[var(--radius-nav)] border p-1.5 transition-colors',
                          cell.inCurrentMonth
                            ? 'border-border bg-card'
                            : 'border-transparent bg-secondary/20 opacity-50',
                          isToday && 'border-[var(--interactive-fg)] bg-accent/25 ring-1 ring-[var(--interactive-fg)]',
                        )}
                      >
                        <div className="mb-1 flex items-center justify-between">
                          <TechCode
                            className={cn(
                              'text-[length:var(--fs-badge)] font-semibold',
                              isToday ? 'text-[var(--interactive-fg)]' : 'text-muted-foreground',
                            )}
                          >
                            {cell.dayOfMonth}
                          </TechCode>
                          {isToday ? (
                            <span className="text-[length:var(--fs-badge)] font-semibold text-[var(--interactive-fg)]">
                              היום
                            </span>
                          ) : null}
                        </div>
                        <div className="space-y-1">
                          {items.map((sched) => (
                            <button
                              key={`${cell.dateIso}-${sched.schedId}`}
                              type="button"
                              onClick={() => setDetailScheduleId(sched.schedId)}
                              title={`${sched.eqName} (${sched.eqId}) — ${sched.title}`}
                              className={cn(
                                'block w-full cursor-pointer truncate rounded-[var(--radius-nav)] border px-1.5 py-1 text-start text-[length:var(--fs-badge)] font-medium transition-opacity hover:opacity-85',
                                FREQUENCY_CELL_CLASS[sched.frequency],
                              )}
                            >
                              <span className="font-semibold">
                                {FREQUENCY_SHORT_MARKER[sched.frequency]}
                              </span>{' '}
                              {sched.eqName}
                              {sched.isExternalVendor ? ' · חוץ' : ''}
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Mobile-Optimized Monthly Agenda View */}
              <div className="space-y-3 md:hidden">
                {monthlyAgendaGroups.length === 0 ? (
                  <EmptyState
                    compact
                    icon={CalendarDays}
                    title={`אין טיפולים מתוכננים ב${HEBREW_MONTH_NAMES[selectedMonth]} ${selectedYear}`}
                    description="עברו לחודש אחר או שנו את תנאי הסינון."
                  />
                ) : (
                  monthlyAgendaGroups.map(({dateIso, items}) => {
                    const isToday = dateIso === todayIso;
                    const isPast = diffDaysIso(todayIso, dateIso) < 0;
                    return (
                      <div
                        key={dateIso}
                        className={cn(
                          'space-y-2 rounded-[var(--radius-dropdown)] border p-3',
                          isToday
                            ? 'border-[var(--interactive-fg)] bg-accent/20'
                            : 'border-border bg-secondary/20',
                        )}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <TechCode className="font-semibold text-foreground">
                              {formatDisplayDate(dateIso)}
                            </TechCode>
                            {isToday ? <Badge variant="info">היום</Badge> : null}
                            {isPast ? <Badge variant="error">באיחור</Badge> : null}
                          </div>
                          <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                            {items.length} טיפולים
                          </span>
                        </div>
                        <div className="space-y-1.5">
                          {items.map((sched) => (
                            <button
                              key={`${dateIso}-${sched.schedId}`}
                              type="button"
                              onClick={() => setDetailScheduleId(sched.schedId)}
                              className="w-full cursor-pointer rounded-[var(--radius-nav)] border border-border bg-card p-2.5 text-start transition-colors hover:bg-secondary/40"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <div className="truncate font-semibold text-foreground">
                                    {sched.eqName}
                                  </div>
                                  <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                                    <TechCode>{sched.eqId}</TechCode> · {sched.department}
                                  </div>
                                </div>
                                <FrequencyBadge frequency={sched.frequency} />
                              </div>
                              <div className="mt-1.5 flex flex-wrap items-center gap-1.5 text-[length:var(--fs-badge)] text-muted-foreground">
                                <span className="truncate">{sched.title}</span>
                                {sched.isExternalVendor ? <ExternalVendorBadge /> : null}
                              </div>
                            </button>
                          ))}
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </CardContent>
          </Card>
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

      {/* Unscheduled equipment transparency section (AGENTS.md Rule 6) */}
      {unscheduledEquipment.length > 0 ? (
        <PageSection
          className="no-print"
          title={`ציוד לא מתוזמן במכוון (${unscheduledEquipment.length})`}
          description="רשומות אלה אינן מתוזמנות אוטומטית בהתאם להחלטת התאמת הנתונים."
        >
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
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
        </PageSection>
      ) : null}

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

      {currentUser && isAdmin ? (
        <ScheduleFormDialog
          open={scheduleDialogOpen}
          onOpenChange={setScheduleDialogOpen}
          mode={scheduleDialogMode}
          initialSchedule={editingSchedule}
          defaultEqId={equipmentFilter !== 'all' ? equipmentFilter : undefined}
          actor={currentUser}
          equipmentList={equipmentList}
          onSaved={() => invalidateDemoData()}
        />
      ) : null}
    </PageContainer>
  );
}
