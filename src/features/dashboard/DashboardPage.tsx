import * as React from 'react';
import {Link, useNavigate} from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  Clock,
  ListChecks,
  RotateCcw,
  ScanLine,
  Search,
  Users,
} from 'lucide-react';
import {TASK_RANGE_LABELS} from '@shared/constants/labels';
import {formatDisplayDate, getRelativeDueLabel} from '@shared/domain/clock';
import type {TaskTimeRange} from '@shared/types/domain';
import {useDashboardSummary, useTasksByRange} from '@/hooks/useMechanixData';
import {useEquipmentList} from '@/hooks/useDemoData';
import {useTheme} from '@/app/providers/ThemeProvider';
import {demoInspectionDraftRepository} from '@/services/demoInspectionDraftRepository';
import {useQrScanner} from '@/app/providers/QrScannerContext';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageSection} from '@/components/common/PageSection';
import {
  ExternalVendorBadge,
  FrequencyBadge,
  TaskStatusBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {AnimatedNumber} from '@/components/motion/AnimatedNumber';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Tabs, TabsList, TabsTrigger} from '@/components/ui/tabs';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {cn} from '@/lib/utils';

const TIME_RANGES: readonly TaskTimeRange[] = ['today', 'week', 'month', 'year'];

function handleSpotlightPointerMove(event: React.PointerEvent<HTMLElement>) {
  if (event.pointerType !== 'mouse') return;
  const rect = event.currentTarget.getBoundingClientRect();
  event.currentTarget.style.setProperty('--spotlight-x', `${event.clientX - rect.left}px`);
  event.currentTarget.style.setProperty('--spotlight-y', `${event.clientY - rect.top}px`);
}

export function DashboardPage() {
  const navigate = useNavigate();
  const {activeUserId, preferences} = useTheme();
  const [taskRange, setTaskRange] = React.useState<TaskTimeRange>('today');
  const [quickQuery, setQuickQuery] = React.useState('');
  const {data: equipmentList = []} = useEquipmentList();

  const savedDrafts = React.useMemo(
    () => demoInspectionDraftRepository.listDrafts(activeUserId),
    [activeUserId],
  );

  const recentEquipment = React.useMemo(() => {
    const ids = preferences.recentEquipmentIds;
    if (ids.length === 0 || equipmentList.length === 0) return [];
    const byId = new Map(equipmentList.map((eq) => [eq.eqId, eq]));
    return ids
      .map((id) => byId.get(id))
      .filter((eq): eq is NonNullable<typeof eq> => Boolean(eq))
      .slice(0, 4);
  }, [preferences.recentEquipmentIds, equipmentList]);

  const {
    data: tasks,
    isLoading: tasksLoading,
    isError: tasksError,
    refetch: refetchTasks,
  } = useTasksByRange(taskRange);
  const {
    data: summary,
    isLoading: upcomingLoading,
    isError: upcomingError,
    refetch: refetchUpcoming,
  } = useDashboardSummary();

  const todayTasksCount = summary?.todayTasksCount ?? 0;
  const weekTasksCount = summary?.weekTasksCount ?? 0;
  const monthTasksCount = summary?.monthTasksCount ?? 0;
  const activeEquipmentCount = summary?.activeEquipmentCount ?? 0;
  const activeUnitsTotal = summary?.activeUnitsTotal ?? 0;
  const signedInspectionsCount = summary?.signedInspectionsCount ?? 0;
  const certAttentionCount = summary?.certAttentionCount ?? 0;
  const upcoming = summary?.upcomingInspections;
  const alerts = summary?.operationalAlerts;

  const {openQrScanner} = useQrScanner();

  const handleOpenQrScanner = () => {
    openQrScanner({autoStartCamera: true});
  };

  const quickActions = [
    {
      id: 'qa-tasks',
      label: 'משימות',
      hint: 'פעולות מתקנות והחזרה לשירות',
      icon: ListChecks,
      onClick: () => void navigate({to: '/tasks'}),
    },
    {
      id: 'qa-inspections',
      label: 'ביקורות',
      hint: 'פתיחה מהירה ותיעוד ביקורת',
      icon: ClipboardCheck,
      onClick: () => void navigate({to: '/inspections', search: {mode: 'wizard'}}),
    },
    {
      id: 'qa-scan',
      label: 'סריקת מכשיר',
      hint: 'איתור לפי QR או קוד',
      icon: ScanLine,
      onClick: handleOpenQrScanner,
    },
    {
      id: 'qa-contacts',
      label: 'אנשי קשר',
      hint: 'ספקים ואישורי שירות',
      icon: Users,
      onClick: () => void navigate({to: '/contacts'}),
    },
  ] as const;

  const rangeMetrics = [
    {key: 'today' as const, label: 'היום', count: todayTasksCount, stagger: 4},
    {key: 'week' as const, label: 'השבוע', count: weekTasksCount, stagger: 5},
    {key: 'month' as const, label: 'החודש', count: monthTasksCount, stagger: 6},
  ];

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        title="דף הבית"
        className="sr-only lg:not-sr-only"
        actions={
          <div className="flex flex-wrap items-center gap-1.5">
            <Button asChild variant="ghost" size="sm">
              <Link to="/knowledge">
                <BookOpen className="h-4 w-4" strokeWidth={1.75} />
                <span>תקלות ופתרונות</span>
              </Link>
            </Button>
            {certAttentionCount > 0 ? (
              <Button asChild variant="ghost" size="sm">
                <Link to="/contacts" search={{tab: 'certificates'}}>
                  <Users className="h-4 w-4" strokeWidth={1.75} />
                  <span>אישורי ספקים ({certAttentionCount})</span>
                </Link>
              </Button>
            ) : null}
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-[var(--card-gap)] xl:grid-cols-12">
        {/* 0. Quick Search + Inline QR Scanner */}
        <div className="xl:col-span-12 xl:order-0">
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = quickQuery.trim();
              void navigate({
                to: '/equipment',
                search: trimmed ? {q: trimmed} : {},
              });
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={quickQuery}
                onChange={(e) => setQuickQuery(e.target.value)}
                placeholder="חיפוש מהיר של ציוד, קוד, מחלקה או מספר סידורי..."
                aria-label="חיפוש מהיר בדף הבית"
                className="min-h-[44px] ps-9 pe-12"
              />
              <button
                type="button"
                onClick={handleOpenQrScanner}
                aria-label="סריקת ברקוד או QR מתוך שורת החיפוש"
                className="absolute end-1.5 top-1/2 inline-flex h-8 w-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-[var(--radius-btn-sm)] text-[var(--interactive-fg)] transition-colors hover:bg-secondary"
              >
                <ScanLine className="h-4 w-4" strokeWidth={1.75} aria-hidden="true" />
              </button>
            </div>
            <Button type="submit" variant="secondary" className="min-h-[44px] shrink-0">
              חיפוש
            </Button>
          </form>
        </div>

        {/* 1. Quick Actions — prioritized for technicians on mobile and desktop */}
        <PageSection aria-label="פעולות מהירות" className="xl:col-span-12 xl:order-1">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {quickActions.map((action, index) => {
              const Icon = action.icon;
              const isAccentTile = action.id === 'qa-tasks' || action.id === 'qa-contacts';
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={action.onClick}
                  onPointerMove={handleSpotlightPointerMove}
                  style={{'--stagger-index': index} as React.CSSProperties}
                  className="mech-card mech-spotlight-card mech-stagger-item group flex min-h-[48px] cursor-pointer items-center gap-2 px-2.5 py-2 text-start transition-all duration-[var(--duration-fast)] hover:border-[var(--interactive-fg)]/45 focus-visible:outline-2 focus-visible:outline-ring active:scale-[0.99] sm:min-h-[68px] sm:gap-3 sm:px-4 sm:py-3"
                >
                  <div
                    className={cn(
                      'flex h-8 w-8 shrink-0 items-center justify-center rounded-[var(--radius-btn)] border border-border bg-secondary/75 transition-colors duration-[var(--duration-fast)] sm:h-10 sm:w-10',
                      isAccentTile
                        ? 'text-[var(--accent-secondary-fg)] group-hover:border-[var(--accent-secondary-border)]/60 group-hover:bg-[var(--accent-secondary-soft)]'
                        : 'text-[var(--interactive-fg)] group-hover:border-[var(--interactive-fg)]/50 group-hover:bg-accent group-hover:text-accent-foreground',
                    )}
                  >
                    <Icon className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[length:var(--fs-table)] font-semibold leading-tight text-foreground sm:text-[length:var(--fs-body)]">
                      {action.label}
                    </div>
                    <div className="hidden truncate text-[length:var(--fs-badge)] text-muted-foreground sm:block">
                      {action.hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Live Operational Summary Strip (Spotlight + Animated CountUp + Luminous Rim) */}
          <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
            {rangeMetrics.map((metric) => {
              const isSelected = taskRange === metric.key;
              return (
                <button
                  key={metric.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => setTaskRange(metric.key)}
                  onPointerMove={handleSpotlightPointerMove}
                  style={{'--stagger-index': metric.stagger} as React.CSSProperties}
                  className={cn(
                    'mech-card mech-spotlight-card mech-stagger-item flex min-h-[56px] min-w-0 cursor-pointer flex-col items-center justify-center px-1.5 py-2 text-center transition-all duration-[var(--duration-fast)] hover:border-[var(--interactive-fg)]/45 active:scale-[0.99] sm:min-h-[84px] sm:items-start sm:px-4 sm:py-3 sm:text-start',
                    isSelected &&
                      'mech-card-luminous border-[var(--interactive-fg)]/65 bg-accent/25 ring-1 ring-[var(--interactive-fg)]/25',
                  )}
                >
                  <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                    {metric.label}
                  </div>
                  <div className="mech-metric mt-0.5 text-foreground sm:mt-1">
                    <TechCode>
                      <AnimatedNumber value={metric.count} />
                    </TechCode>
                  </div>
                </button>
              );
            })}
            <Link
              to="/equipment"
              onPointerMove={handleSpotlightPointerMove}
              style={{'--stagger-index': 7} as React.CSSProperties}
              className="mech-card mech-spotlight-card mech-card-luminous mech-stagger-item flex min-h-[56px] min-w-0 flex-col items-center justify-center px-1.5 py-2 text-center transition-all duration-[var(--duration-fast)] hover:border-input sm:min-h-[84px] sm:items-start sm:px-4 sm:py-3 sm:text-start"
            >
              <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">ציוד</div>
              <div className="mt-0.5 flex items-baseline justify-center gap-2 sm:mt-1 sm:justify-start">
                <span className="mech-metric text-foreground">
                  <TechCode>
                    <AnimatedNumber value={activeEquipmentCount} />
                  </TechCode>
                </span>
                <span className="hidden text-[length:var(--fs-badge)] text-muted-foreground sm:inline">
                  (<TechCode><AnimatedNumber value={activeUnitsTotal} /></TechCode> יחידות)
                </span>
              </div>
            </Link>
          </div>
        </PageSection>

        {/* 1b. Resume Active Drafts + Recently Opened Equipment */}
        {savedDrafts.length > 0 || recentEquipment.length > 0 ? (
          <div className="grid grid-cols-1 gap-3 xl:col-span-12 xl:order-1 xl:grid-cols-12">
            {savedDrafts.length > 0 ? (
              <PageSection
                title="המשך טיוטת ביקורת"
                className={recentEquipment.length > 0 ? 'xl:col-span-6' : 'xl:col-span-12'}
              >
                <div className="space-y-2">
                  {savedDrafts.slice(0, 3).map((draft) => {
                    const matchedEq = equipmentList.find((eq) => eq.eqId === draft.eqId);
                    const label = matchedEq?.name || draft.eqId || 'ללא ציוד משויך';
                    return (
                      <Link
                        key={draft.draftKey}
                        to="/inspections"
                        search={
                          draft.eqId
                            ? {eqId: draft.eqId, mode: 'wizard'}
                            : {mode: 'wizard'}
                        }
                        className="mech-card flex min-h-[52px] items-center justify-between gap-3 border-[var(--interactive-fg)]/35 bg-accent/15 px-3.5 py-2.5 transition-colors hover:bg-accent/30"
                      >
                        <div className="min-w-0">
                          <div className="truncate text-[length:var(--fs-table)] font-semibold text-foreground">
                            {label}
                          </div>
                          <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                            {draft.eqId ? (
                              <>
                                <TechCode>{draft.eqId}</TechCode> ·{' '}
                              </>
                            ) : null}
                            <TechCode>{formatDisplayDate(draft.inspectionDate)}</TechCode>
                          </div>
                        </div>
                        <span className="inline-flex shrink-0 items-center gap-1 text-[length:var(--fs-badge)] font-semibold text-[var(--interactive-fg)]">
                          <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>המשך</span>
                        </span>
                      </Link>
                    );
                  })}
                </div>
              </PageSection>
            ) : null}

            {recentEquipment.length > 0 ? (
              <PageSection
                title="נפתחו לאחרונה"
                className={savedDrafts.length > 0 ? 'xl:col-span-6' : 'xl:col-span-12'}
              >
                <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                  {recentEquipment.map((eq) => (
                    <Link
                      key={eq.eqId}
                      to="/equipment/$id"
                      params={{id: eq.eqId}}
                      className="mech-card flex min-h-[52px] items-center gap-2.5 px-3 py-2 transition-colors hover:bg-secondary/45"
                    >
                      <Clock
                        className="h-4 w-4 shrink-0 text-muted-foreground"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <div className="min-w-0">
                        <div className="truncate text-[length:var(--fs-table)] font-medium text-foreground">
                          {eq.name}
                        </div>
                        <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                          <TechCode>{eq.eqId}</TechCode> · {eq.location.department}
                        </div>
                      </div>
                    </Link>
                  ))}
                </div>
              </PageSection>
            ) : null}
          </div>
        ) : null}

        {/* 2. Operational Alerts — shown before tasks in DOM order for mobile and desktop */}
        {alerts && alerts.length > 0 ? (
          <PageSection
            title="התראות תפעוליות"
            className="xl:col-span-12 xl:order-2"
            data-testid="dashboard-alerts-section"
          >
            <div className="space-y-2">
              {alerts.map((alert) => {
                const isError = alert.severity === 'error';
                return (
                  <div
                    key={alert.alertId}
                    role="alert"
                    className={cn(
                      'flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-btn)] border px-3 py-2 text-[length:var(--fs-secondary)] sm:flex-nowrap sm:px-3.5',
                      isError
                        ? 'border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]'
                        : 'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]',
                    )}
                  >
                    <div className="flex min-w-0 flex-1 items-start gap-2.5 sm:items-center">
                      <AlertTriangle
                        className="mt-0.5 h-4 w-4 shrink-0 sm:mt-0"
                        strokeWidth={1.75}
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-semibold text-foreground">{alert.title}</span>
                        <span className="text-[length:var(--fs-secondary)] text-foreground/85">
                          {alert.detail}
                        </span>
                      </div>
                    </div>
                    <Button asChild variant="secondary" size="xs" className="shrink-0">
                      <Link to={alert.targetRoute}>
                        <span>פתיחת כרטיס</span>
                        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </Link>
                    </Button>
                  </div>
                );
              })}
            </div>
          </PageSection>
        ) : null}

        {/* 3. Task & Activity Overview — wired to live corrective actions & schedules */}
        <Card className="mech-card-luminous xl:col-span-7 xl:order-3" data-testid="dashboard-tasks-card">
          <CardHeader className="flex flex-col gap-2.5 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <CardTitle>משימות ופעילויות</CardTitle>
            <Tabs
              value={taskRange}
              onValueChange={(next) => setTaskRange(next as TaskTimeRange)}
              className="w-full sm:w-auto"
            >
              <TabsList
                aria-label="טווח זמן למשימות"
                className="grid w-full grid-cols-4 border-b-0 sm:inline-flex sm:w-auto"
              >
                {TIME_RANGES.map((range) => (
                  <TabsTrigger
                    key={range}
                    value={range}
                    className="min-h-[30px] px-2 text-[length:var(--fs-secondary)] sm:px-2.5"
                  >
                    {TASK_RANGE_LABELS[range]}
                  </TabsTrigger>
                ))}
              </TabsList>
            </Tabs>
          </CardHeader>
          <CardContent className="p-0">
            {tasksLoading ? (
              <LoadingState rows={3} />
            ) : tasksError ? (
              <ErrorState title="טעינת המשימות נכשלה" onRetry={() => void refetchTasks()} />
            ) : !tasks || tasks.length === 0 ? (
              <EmptyState
                compact
                icon={ListChecks}
                title={`אין פעילויות פתוחות ל${TASK_RANGE_LABELS[taskRange]}`}
                description="בחרו טווח זמן אחר או פתחו את מודול המשימות."
                className="py-5"
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {tasks.map((task) => {
                  const rowContent = (
                    <>
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-[length:var(--fs-table)] font-medium text-foreground">
                            {task.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[length:var(--fs-badge)] text-muted-foreground">
                          {task.eqId ? <TechCode>{task.eqId}</TechCode> : null}
                          {task.eqId ? <span aria-hidden="true">·</span> : null}
                          <span>{task.locationLabel}</span>
                          <span aria-hidden="true">·</span>
                          <TechCode>{formatDisplayDate(task.dueIso)}</TechCode>
                          <span>({getRelativeDueLabel(task.dueIso)})</span>
                        </div>
                      </div>
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                        {task.frequency ? <FrequencyBadge frequency={task.frequency} /> : null}
                        {task.isExternalVendor ? <ExternalVendorBadge /> : null}
                        <TaskStatusBadge status={task.status} />
                      </div>
                    </>
                  );
                  const rowClass =
                    'flex flex-col gap-2 px-[var(--card-padding)] py-2.5 transition-colors hover:bg-secondary/45 sm:flex-row sm:items-center sm:justify-between';
                  return (
                    <li key={task.taskId}>
                      {task.source === 'maintenance_plan' && task.taskId.startsWith('PLAN-') ? (
                        <Link
                          to="/maintenance"
                          search={{schedId: task.taskId.slice('PLAN-'.length)}}
                          className={rowClass}
                        >
                          {rowContent}
                        </Link>
                      ) : task.eqId ? (
                        <Link to="/equipment/$id" params={{id: task.eqId}} className={rowClass}>
                          {rowContent}
                        </Link>
                      ) : (
                        <Link to="/tasks" className={rowClass}>
                          {rowContent}
                        </Link>
                      )}
                    </li>
                  );
                })}
              </ul>
            )}
          </CardContent>
        </Card>

        {/* 4. Upcoming Maintenance — wired to live active schedules with links to Equipment, Schedule & Inspection */}
        <Card className="mech-card-luminous xl:col-span-5 xl:order-4" data-testid="dashboard-upcoming-card">
          <CardHeader className="flex flex-wrap items-center justify-between gap-2 border-b border-border pb-3">
            <CardTitle>טיפולים וביקורות קרובים</CardTitle>
            <div className="flex shrink-0 items-center gap-1">
              <Button asChild variant="ghost" size="xs">
                <Link to="/inspections" search={{tab: 'history'}}>
                  <span>היסטוריה ({signedInspectionsCount})</span>
                </Link>
              </Button>
              <Button asChild variant="ghost" size="xs">
                <Link to="/maintenance">
                  <span>לוח הטיפולים</span>
                  <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                </Link>
              </Button>
            </div>
          </CardHeader>
          <CardContent className="p-0">
            {upcomingLoading ? (
              <LoadingState rows={3} />
            ) : upcomingError ? (
              <ErrorState
                title="טעינת הטיפולים הקרובים נכשלה"
                onRetry={() => void refetchUpcoming()}
              />
            ) : !upcoming || upcoming.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarClock}
                title="אין טיפולים מתוזמנים בתצוגה"
                description="הוסיפו תזמון תחזוקה מונעת בלוח הטיפולים כדי שיופיע כאן."
                className="py-5"
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {upcoming.slice(0, 6).map((item) => (
                  <li
                    key={item.schedId}
                    className="flex flex-col gap-1.5 px-[var(--card-padding)] py-2.5 sm:flex-row sm:items-center sm:justify-between sm:gap-2"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <Link
                        to="/equipment/$id"
                        params={{id: item.eqId}}
                        className="block text-[length:var(--fs-table)] font-medium text-foreground hover:text-[var(--interactive-fg)] hover:underline"
                      >
                        {item.eqName}
                      </Link>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[length:var(--fs-badge)] text-muted-foreground">
                        <TechCode>{item.eqId}</TechCode>
                        <span aria-hidden="true">·</span>
                        <span>{item.locationLabel}</span>
                        <span aria-hidden="true">·</span>
                        <TechCode>{formatDisplayDate(item.dueIso)}</TechCode>
                      </div>
                    </div>
                    <div className="flex shrink-0 flex-wrap items-center gap-1.5">
                      <FrequencyBadge frequency={item.frequency} />
                      {item.isExternalVendor ? <ExternalVendorBadge /> : null}
                      <Button asChild variant="ghost" size="xs">
                        <Link to="/maintenance" search={{schedId: item.schedId}}>
                          תזמון
                        </Link>
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() =>
                          void navigate({
                            to: '/inspections',
                            search: {eqId: item.eqId, schedId: item.schedId},
                          })
                        }
                      >
                        ביקורת
                      </Button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
