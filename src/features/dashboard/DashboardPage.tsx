import {resolveDataProviderMode} from '@/services/providerFactory';
import * as React from 'react';
import {Link, useNavigate} from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  CalendarClock,
  ClipboardCheck,
  ListChecks,
  ScanLine,
  Users,
} from 'lucide-react';
import {TASK_RANGE_LABELS} from '@shared/constants/labels';
import {formatDisplayDate, getRelativeDueLabel} from '@shared/domain/clock';
import type {TaskTimeRange} from '@shared/types/domain';
import {useDashboardSummary, useTasksByRange} from '@/hooks/useMechanixData';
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
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {cn} from '@/lib/utils';

const TIME_RANGES: readonly TaskTimeRange[] = ['today', 'week', 'month', 'year'];

export function DashboardPage() {
  const navigate = useNavigate();
  const [taskRange, setTaskRange] = React.useState<TaskTimeRange>('today');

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
      hint: 'ביצוע ותיעוד ביקורת',
      icon: ClipboardCheck,
      onClick: () => void navigate({to: '/inspections'}),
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
        {/* 1. Quick Actions — prioritized for technicians on mobile and desktop */}
        <PageSection aria-label="פעולות מהירות" className="xl:col-span-12 xl:order-1">
          <div className="grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            {quickActions.map((action) => {
              const Icon = action.icon;
              return (
                <button
                  key={action.id}
                  type="button"
                  onClick={action.onClick}
                  className="mech-card group flex min-h-[56px] cursor-pointer items-center gap-2.5 px-3 py-2.5 text-start transition-all duration-[var(--duration-fast)] hover:border-input hover:bg-secondary/35 focus-visible:outline-2 focus-visible:outline-ring active:translate-y-px sm:min-h-[68px] sm:gap-3 sm:px-4 sm:py-3"
                >
                  <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[var(--radius-btn)] border border-border bg-secondary/75 text-[var(--interactive-fg)] transition-colors group-hover:bg-accent group-hover:text-accent-foreground sm:h-10 sm:w-10">
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} aria-hidden="true" />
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

          {/* Live Operational Summary Strip (derived from unified data source) */}
          <div className="mt-3 grid grid-cols-4 gap-2 sm:gap-3">
            <button
              type="button"
              aria-pressed={taskRange === 'today'}
              onClick={() => setTaskRange('today')}
              className={cn(
                'mech-card flex min-h-[68px] min-w-0 cursor-pointer flex-col items-center justify-center px-2 py-2.5 text-center transition-colors hover:border-input sm:min-h-[84px] sm:items-start sm:px-4 sm:py-3 sm:text-start',
                taskRange === 'today' && 'border-primary bg-accent/25 ring-1 ring-primary/25',
              )}
            >
              <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">היום</div>
              <div className="mt-0.5 text-[length:var(--fs-metric)] font-bold text-foreground sm:mt-1">
                <TechCode>{todayTasksCount}</TechCode>
              </div>
            </button>
            <button
              type="button"
              aria-pressed={taskRange === 'week'}
              onClick={() => setTaskRange('week')}
              className={cn(
                'mech-card flex min-h-[68px] min-w-0 cursor-pointer flex-col items-center justify-center px-2 py-2.5 text-center transition-colors hover:border-input sm:min-h-[84px] sm:items-start sm:px-4 sm:py-3 sm:text-start',
                taskRange === 'week' && 'border-primary bg-accent/25 ring-1 ring-primary/25',
              )}
            >
              <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">השבוע</div>
              <div className="mt-0.5 text-[length:var(--fs-metric)] font-bold text-foreground sm:mt-1">
                <TechCode>{weekTasksCount}</TechCode>
              </div>
            </button>
            <button
              type="button"
              aria-pressed={taskRange === 'month'}
              onClick={() => setTaskRange('month')}
              className={cn(
                'mech-card flex min-h-[68px] min-w-0 cursor-pointer flex-col items-center justify-center px-2 py-2.5 text-center transition-colors hover:border-input sm:min-h-[84px] sm:items-start sm:px-4 sm:py-3 sm:text-start',
                taskRange === 'month' && 'border-primary bg-accent/25 ring-1 ring-primary/25',
              )}
            >
              <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">החודש</div>
              <div className="mt-0.5 text-[length:var(--fs-metric)] font-bold text-foreground sm:mt-1">
                <TechCode>{monthTasksCount}</TechCode>
              </div>
            </button>
            <Link
              to="/equipment"
              className="mech-card flex min-h-[68px] min-w-0 flex-col items-center justify-center px-2 py-2.5 text-center transition-colors hover:border-input sm:min-h-[84px] sm:items-start sm:px-4 sm:py-3 sm:text-start"
            >
              <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">ציוד</div>
              <div className="mt-0.5 flex items-baseline justify-center gap-2 sm:mt-1 sm:justify-start">
                <span className="text-[length:var(--fs-metric)] font-bold text-foreground">
                  <TechCode>{activeEquipmentCount}</TechCode>
                </span>
                <span className="hidden text-[length:var(--fs-badge)] text-muted-foreground sm:inline">
                  (<TechCode>{activeUnitsTotal}</TechCode> יחידות)
                </span>
              </div>
            </Link>
          </div>
        </PageSection>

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
        <Card className="xl:col-span-7 xl:order-3" data-testid="dashboard-tasks-card">
          <CardHeader className="flex flex-col gap-2.5 border-b border-border pb-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3">
            <CardTitle>משימות ופעילויות</CardTitle>
            <div
              role="tablist"
              aria-label="טווח זמן למשימות"
              className="grid w-full grid-cols-4 gap-1 rounded-[var(--radius-btn)] border border-border bg-muted p-1 shadow-[var(--shadow-field-inset)] sm:inline-flex sm:w-auto sm:items-center"
            >
              {TIME_RANGES.map((range) => {
                const active = taskRange === range;
                return (
                  <button
                    key={range}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => setTaskRange(range)}
                    className={cn(
                      'min-h-[30px] cursor-pointer rounded-[var(--radius-nav)] border border-transparent px-2 text-center text-[length:var(--fs-secondary)] font-medium whitespace-nowrap transition-all duration-[var(--duration-fast)] sm:px-2.5',
                      active
                        ? 'border-border bg-card text-foreground shadow-[var(--shadow-tab-active)]'
                        : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    {TASK_RANGE_LABELS[range]}
                  </button>
                );
              })}
            </div>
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
                description="בחרו טווח זמן אחר או פתחו את מודול המשימות או לוח הטיפולים."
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
        <Card className="xl:col-span-5 xl:order-4" data-testid="dashboard-upcoming-card">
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

      {/* Subtle Demo Scope Note */}
      {resolveDataProviderMode() === 'demo' && (
        <div className="flex items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
          <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
          <span>
            תצוגת הדגמה מבודדת — כל הנתונים נגזרים ממאגר ההדגמה המתמשך ללא כתיבה לנתוני ייצור.
          </span>
        </div>
      )}
    </PageContainer>
  );
}
