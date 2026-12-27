import * as React from 'react';
import {Link, useNavigate} from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  CalendarClock,
  ClipboardCheck,
  ListChecks,
  ScanLine,
  Users,
} from 'lucide-react';
import {TASK_RANGE_LABELS} from '@shared/constants/labels';
import {formatDisplayDate, getRelativeDueLabel} from '@shared/domain/clock';
import type {TaskTimeRange} from '@shared/types/domain';
import {
  useOperationalAlerts,
  useTasksByRange,
  useUpcomingInspections,
} from '@/hooks/useDemoData';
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
import {Alert} from '@/components/ui/alert';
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
    data: upcoming,
    isLoading: upcomingLoading,
    isError: upcomingError,
    refetch: refetchUpcoming,
  } = useUpcomingInspections();
  const {data: alerts} = useOperationalAlerts();

  const openQrScanner = () => {
    window.dispatchEvent(new CustomEvent('mechanix:open-qr'));
  };

  const quickActions = [
    {
      id: 'qa-tasks',
      label: 'משימות',
      hint: 'תיקונים ומעקב',
      icon: ListChecks,
      onClick: () => void navigate({to: '/tasks'}),
    },
    {
      id: 'qa-inspections',
      label: 'ביקורות',
      hint: 'טופס ביקורת לדוגמה',
      icon: ClipboardCheck,
      onClick: () => void navigate({to: '/inspections'}),
    },
    {
      id: 'qa-scan',
      label: 'סריקת ציוד',
      hint: 'איתור לפי QR או קוד',
      icon: ScanLine,
      onClick: openQrScanner,
    },
    {
      id: 'qa-contacts',
      label: 'אנשי קשר',
      hint: 'מחלקות וספקים',
      icon: Users,
      onClick: () => void navigate({to: '/contacts'}),
    },
  ] as const;

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader title="דף הבית" className="sr-only lg:not-sr-only" />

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
                  className="mech-card group flex min-h-[56px] sm:min-h-[72px] items-center gap-2.5 sm:gap-3.5 px-3 py-2.5 sm:px-4 sm:py-3.5 text-start transition-all duration-[var(--duration-fast)] hover:border-input hover:bg-secondary/35 active:translate-y-px cursor-pointer focus-visible:outline-2 focus-visible:outline-ring"
                >
                  <div className="flex h-9 w-9 sm:h-10 sm:w-10 shrink-0 items-center justify-center rounded-[var(--radius-btn)] border border-border bg-secondary/75 text-[var(--interactive-fg)] transition-colors group-hover:bg-accent group-hover:text-accent-foreground">
                    <Icon className="h-5 w-5 sm:h-6 sm:w-6" strokeWidth={1.75} aria-hidden="true" />
                  </div>
                  <div className="min-w-0">
                    <div className="text-[length:var(--fs-table)] sm:text-[length:var(--fs-body)] font-semibold leading-tight text-foreground">
                      {action.label}
                    </div>
                    <div className="hidden sm:block truncate text-[length:var(--fs-badge)] text-muted-foreground">
                      {action.hint}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </PageSection>

        {/* 2. Task Overview — second in logical DOM order for mobile/tablet, row 3 start on desktop */}
        <Card className="xl:col-span-7 xl:order-3" data-testid="dashboard-tasks-card">
          <CardHeader className="flex flex-col gap-3 border-b border-border pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>משימות פתוחות</CardTitle>
            <div
              role="tablist"
              aria-label="טווח זמן למשימות"
              className="inline-flex items-center gap-1 self-start rounded-[var(--radius-btn)] border border-border bg-muted p-1 shadow-[var(--shadow-field-inset)] sm:self-auto"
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
                      'min-h-[30px] rounded-[var(--radius-nav)] border border-transparent px-2.5 text-[length:var(--fs-secondary)] font-medium transition-all duration-[var(--duration-fast)] cursor-pointer',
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
                title={`אין משימות ל${TASK_RANGE_LABELS[taskRange]}`}
                description="בחרו טווח זמן אחר או פתחו את מודול המשימות."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {tasks.map((task) => {
                  const rowContent = (
                    <>
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="truncate text-[length:var(--fs-table)] font-medium text-foreground">
                            {task.title}
                          </span>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[length:var(--fs-badge)] text-muted-foreground">
                          {task.eqId ? <TechCode>{task.eqId}</TechCode> : null}
                          {task.eqId ? <span aria-hidden="true">·</span> : null}
                          <span className="truncate">{task.locationLabel}</span>
                          <span aria-hidden="true">·</span>
                          <TechCode>{formatDisplayDate(task.dueIso)}</TechCode>
                          <span>({getRelativeDueLabel(task.dueIso)})</span>
                        </div>
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {task.frequency ? <FrequencyBadge frequency={task.frequency} /> : null}
                        {task.isExternalVendor ? <ExternalVendorBadge /> : null}
                        <TaskStatusBadge status={task.status} />
                      </div>
                    </>
                  );
                  const rowClass =
                    'flex flex-col gap-2 px-[var(--card-padding)] py-3 transition-colors hover:bg-secondary/45 sm:flex-row sm:items-center sm:justify-between';
                  return (
                    <li key={task.taskId}>
                      {task.eqId ? (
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

        {/* 3. Operational Alerts — third in logical DOM order for mobile/tablet, row 2 on desktop */}
        {alerts && alerts.length > 0 ? (
          <PageSection
            title="התראות תפעוליות"
            className="xl:col-span-12 xl:order-2"
            data-testid="dashboard-alerts-section"
          >
            <div className="grid grid-cols-1 gap-2.5 lg:grid-cols-2 lg:gap-3">
              {alerts.map((alert) => (
                <Alert
                  key={alert.alertId}
                  variant={alert.severity === 'error' ? 'error' : 'warning'}
                  title={alert.title}
                  className="py-2.5 px-3 sm:py-3 sm:px-4"
                >
                  <div className="mt-1 flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[length:var(--fs-secondary)]">{alert.detail}</span>
                    <Button asChild variant="secondary" size="xs">
                      <Link to={alert.targetRoute}>
                        <span>פתיחת כרטיס</span>
                        <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                      </Link>
                    </Button>
                  </div>
                </Alert>
              ))}
            </div>
          </PageSection>
        ) : null}

        {/* 4. Upcoming Inspections — fourth in logical DOM order for mobile/tablet, row 3 end on desktop */}
        <Card className="xl:col-span-5 xl:order-4" data-testid="dashboard-upcoming-card">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3.5">
            <CardTitle>ביקורות קרובות</CardTitle>
            <Button asChild variant="ghost" size="xs">
              <Link to="/inspections">
                <span>טופס ביקורת</span>
                <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="p-0">
            {upcomingLoading ? (
              <LoadingState rows={3} />
            ) : upcomingError ? (
              <ErrorState
                title="טעינת הביקורות הקרובות נכשלה"
                onRetry={() => void refetchUpcoming()}
              />
            ) : !upcoming || upcoming.length === 0 ? (
              <EmptyState
                compact
                icon={CalendarClock}
                title="אין ביקורות קרובות בתצוגה"
                description="נתוני ההדגמה אינם כוללים ביקורות ממתינות."
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {upcoming.map((item) => (
                  <li
                    key={item.schedId}
                    className="flex flex-col gap-2 px-[var(--card-padding)] py-3 sm:flex-row sm:items-center sm:justify-between"
                  >
                    <div className="min-w-0 space-y-1">
                      <Link
                        to="/equipment/$id"
                        params={{id: item.eqId}}
                        className="block truncate text-[length:var(--fs-table)] font-medium text-foreground hover:text-[var(--interactive-fg)] hover:underline"
                      >
                        {item.eqName}
                      </Link>
                      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[length:var(--fs-badge)] text-muted-foreground">
                        <TechCode>{item.eqId}</TechCode>
                        <span aria-hidden="true">·</span>
                        <span className="truncate">{item.locationLabel}</span>
                        <span aria-hidden="true">·</span>
                        <TechCode>{formatDisplayDate(item.dueIso)}</TechCode>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                      <FrequencyBadge frequency={item.frequency} />
                      {item.isExternalVendor ? <ExternalVendorBadge /> : null}
                      <Button
                        type="button"
                        variant="secondary"
                        size="xs"
                        onClick={() =>
                          void navigate({
                            to: '/inspections',
                            search: {eqId: item.eqId},
                          })
                        }
                      >
                        פתיחה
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
      <div className="flex items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
        <AlertTriangle className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} aria-hidden="true" />
        <span>
          תצוגת הדגמה מבודדת — מציגה מזהים מתועדים ודוגמאות סינתטיות בלבד ללא כתיבה לנתוני ייצור.
        </span>
      </div>
    </PageContainer>
  );
}
