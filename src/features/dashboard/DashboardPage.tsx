import {resolveDataProviderMode} from '@/services/providerFactory';
import * as React from 'react';
import {Link, useNavigate} from '@tanstack/react-router';
import {
  AlertTriangle,
  ArrowLeft,
  BookOpen,
  Calendar,
  CalendarClock,
  ClipboardCheck,
  ListChecks,
  ScanLine,
  Search,
  Users,
} from 'lucide-react';
import {TASK_RANGE_LABELS} from '@shared/constants/labels';
import {formatDisplayDate, getRelativeDueLabel} from '@shared/domain/clock';
import {matchesEquipment} from '@shared/domain/equipmentCatalog';
import {evaluateVendorCertificate} from '@shared/domain/vendorCertificates';
import type {TaskTimeRange} from '@shared/types/domain';
import {
  useEquipmentList,
  useOperationalAlerts,
  useSignedInspections,
  useTasksByRange,
  useUpcomingInspections,
  useVendorCertificates,
} from '@/hooks/useDemoData';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageSection} from '@/components/common/PageSection';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TaskStatusBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {Alert} from '@/components/ui/alert';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {cn} from '@/lib/utils';

const TIME_RANGES: readonly TaskTimeRange[] = ['today', 'week', 'month', 'year'];

export function DashboardPage() {
  const navigate = useNavigate();
  const [taskRange, setTaskRange] = React.useState<TaskTimeRange>('today');
  const [equipmentQuery, setEquipmentQuery] = React.useState('');

  const {
    data: tasks,
    isLoading: tasksLoading,
    isError: tasksError,
    refetch: refetchTasks,
  } = useTasksByRange(taskRange);
  const {data: todayTasks = []} = useTasksByRange('today');
  const {data: weekTasks = []} = useTasksByRange('week');
  const {data: monthTasks = []} = useTasksByRange('month');
  const {data: equipment = []} = useEquipmentList();
  const {
    data: upcoming,
    isLoading: upcomingLoading,
    isError: upcomingError,
    refetch: refetchUpcoming,
  } = useUpcomingInspections();
  const {data: alerts} = useOperationalAlerts();
  const {data: certData} = useVendorCertificates({includeArchived: false});
  const {data: signedInspections = []} = useSignedInspections();

  const certAttentionCount = React.useMemo(() => {
    const windowDays = certData?.alertWindowDays ?? 45;
    return (certData?.items ?? []).filter(
      (cert) => evaluateVendorCertificate(cert, windowDays).requiresAttention,
    ).length;
  }, [certData]);

  const activeEquipment = React.useMemo(
    () => equipment.filter((e) => e.status !== 'archived'),
    [equipment],
  );
  const activeUnitsTotal = React.useMemo(
    () => activeEquipment.reduce((sum, item) => sum + item.quantity, 0),
    [activeEquipment],
  );

  const quickSearchResults = React.useMemo(() => {
    const trimmed = equipmentQuery.trim();
    if (!trimmed) return [];
    return activeEquipment.filter((eq) => matchesEquipment(eq, trimmed)).slice(0, 6);
  }, [activeEquipment, equipmentQuery]);

  const openQrScanner = () => {
    window.dispatchEvent(new CustomEvent('mechanix:open-qr'));
  };

  const quickActions = [
    {
      id: 'qa-maintenance',
      label: 'לוח טיפולים',
      hint: 'לוח חודשי ומטריצה שנתית',
      icon: Calendar,
      onClick: () => void navigate({to: '/maintenance'}),
    },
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
      label: 'סריקת ציוד',
      hint: 'איתור לפי QR או קוד',
      icon: ScanLine,
      onClick: openQrScanner,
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
                <span>מאגר ידע</span>
              </Link>
            </Button>
            <Button asChild variant="ghost" size="sm">
              <Link
                to="/contacts"
                search={certAttentionCount > 0 ? {tab: 'certificates'} : undefined}
              >
                <Users className="h-4 w-4" strokeWidth={1.75} />
                <span>
                  אנשי קשר וספקים{certAttentionCount > 0 ? ` (${certAttentionCount})` : ''}
                </span>
              </Link>
            </Button>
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
                  className="mech-card group flex min-h-[56px] cursor-pointer items-center gap-2.5 px-3 py-2.5 text-start transition-all duration-[var(--duration-fast)] hover:border-input hover:bg-secondary/35 focus-visible:outline-2 focus-visible:outline-ring active:translate-y-px sm:min-h-[72px] sm:gap-3.5 sm:px-4 sm:py-3.5"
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
          <div className="mt-3 grid grid-cols-2 gap-2.5 sm:gap-3 lg:grid-cols-4">
            <button
              type="button"
              onClick={() => setTaskRange('today')}
              className="mech-card cursor-pointer p-3.5 text-start transition-colors hover:border-input"
            >
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">פעילויות היום</div>
              <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-foreground">
                <TechCode>{todayTasks.length}</TechCode>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTaskRange('week')}
              className="mech-card cursor-pointer p-3.5 text-start transition-colors hover:border-input"
            >
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">סיכום שבועי</div>
              <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-foreground">
                <TechCode>{weekTasks.length}</TechCode>
              </div>
            </button>
            <button
              type="button"
              onClick={() => setTaskRange('month')}
              className="mech-card cursor-pointer p-3.5 text-start transition-colors hover:border-input"
            >
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">סיכום חודשי</div>
              <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-foreground">
                <TechCode>{monthTasks.length}</TechCode>
              </div>
            </button>
            <Link
              to="/equipment"
              className="mech-card block p-3.5 text-start transition-colors hover:border-input"
            >
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">ציוד פעיל בקטלוג</div>
              <div className="mt-1 flex items-baseline gap-2">
                <span className="text-[length:var(--fs-metric)] font-bold text-foreground">
                  <TechCode>{activeEquipment.length}</TechCode>
                </span>
                <span className="text-[length:var(--fs-badge)] text-muted-foreground">
                  (<TechCode>{activeUnitsTotal}</TechCode> יחידות)
                </span>
              </div>
            </Link>
          </div>

          {/* Direct Equipment Search & QR Lookup */}
          <Card className="mt-3">
            <CardContent className="space-y-2.5 p-3 sm:p-3.5">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                <div className="relative flex-1">
                  <Search
                    className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <Input
                    value={equipmentQuery}
                    onChange={(e) => setEquipmentQuery(e.target.value)}
                    placeholder="חיפוש ציוד מהיר לפי שם, קוד, מספר סידורי, מחלקה או QR..."
                    aria-label="חיפוש ציוד מהיר בדף הבית"
                    className="ps-9"
                  />
                </div>
                <div className="flex shrink-0 items-center gap-2">
                  <Button type="button" variant="secondary" size="sm" onClick={openQrScanner}>
                    <ScanLine className="h-4 w-4" strokeWidth={1.75} />
                    <span>איתור QR</span>
                  </Button>
                  <Button asChild variant="ghost" size="sm">
                    <Link to="/equipment">
                      <span>כל הציוד</span>
                      <ArrowLeft className="h-3.5 w-3.5" strokeWidth={1.75} />
                    </Link>
                  </Button>
                </div>
              </div>

              {equipmentQuery.trim().length > 0 ? (
                quickSearchResults.length === 0 ? (
                  <p className="text-[length:var(--fs-badge)] text-muted-foreground">
                    לא נמצא ציוד תואם ל־״{equipmentQuery.trim()}״.
                  </p>
                ) : (
                  <ul className="divide-y divide-[var(--border-subtle)] rounded-[var(--radius-nav)] border border-border bg-secondary/20">
                    {quickSearchResults.map((eq) => (
                      <li key={eq.eqId}>
                        <Link
                          to="/equipment/$id"
                          params={{id: eq.eqId}}
                          className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 text-[length:var(--fs-secondary)] transition-colors hover:bg-secondary/50"
                        >
                          <div className="min-w-0">
                            <span className="font-medium text-foreground">{eq.name}</span>{' '}
                            <TechCode className="text-[length:var(--fs-badge)] text-muted-foreground">
                              ({eq.eqId})
                            </TechCode>
                            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                              {eq.location.department} · {eq.location.building}
                            </div>
                          </div>
                          <EquipmentStatusBadge status={eq.status} />
                        </Link>
                      </li>
                    ))}
                  </ul>
                )
              ) : null}
            </CardContent>
          </Card>
        </PageSection>

        {/* 2. Task & Activity Overview — wired to live corrective actions & schedules */}
        <Card className="xl:col-span-7 xl:order-3" data-testid="dashboard-tasks-card">
          <CardHeader className="flex flex-col gap-3 border-b border-border pb-3.5 sm:flex-row sm:items-center sm:justify-between">
            <CardTitle>פעילויות ומשימות פתוחות</CardTitle>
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
                      'min-h-[30px] cursor-pointer rounded-[var(--radius-nav)] border border-transparent px-2.5 text-[length:var(--fs-secondary)] font-medium transition-all duration-[var(--duration-fast)]',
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
                      <div className="flex shrink-0 flex-wrap items-center gap-1.5">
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

        {/* 3. Operational Alerts */}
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
                  className="px-3 py-2.5 sm:px-4 sm:py-3"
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

        {/* 4. Upcoming Maintenance — wired to live active schedules with links to Equipment, Schedule & Inspection */}
        <Card className="xl:col-span-5 xl:order-4" data-testid="dashboard-upcoming-card">
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3.5">
            <CardTitle>טיפולים וביקורות קרובות</CardTitle>
            <div className="flex items-center gap-1">
              <Button asChild variant="ghost" size="xs">
                <Link to="/inspections" search={{tab: 'history'}}>
                  <span>היסטוריה ({signedInspections.length})</span>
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
              />
            ) : (
              <ul className="divide-y divide-[var(--border-subtle)]">
                {upcoming.slice(0, 6).map((item) => (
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
