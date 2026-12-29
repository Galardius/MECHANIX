import * as React from 'react';
import {Link, useSearch} from '@tanstack/react-router';
import {
  AlertTriangle,
  CheckCircle2,
  ClipboardPlus,
  Filter,
  History,
  ListChecks,
  Pencil,
  Search,
  ShieldCheck,
  Wrench,
} from 'lucide-react';
import {toast} from 'sonner';
import {
  EQUIPMENT_STATUS_LABELS,
  ROLE_LABELS,
  SEVERITY_LABELS,
  TASK_RANGE_LABELS,
  TASK_STATUS_LABELS,
} from '@shared/constants/labels';
import {
  addCalendarDaysIso,
  diffDaysIso,
  formatDisplayDate,
  getRelativeDueLabel,
  getTodayIso,
} from '@shared/domain/clock';
import {canAuthorizeReturnToService} from '@shared/domain/inspectionRules';
import {hasPermission} from '@shared/domain/permissions';
import type {
  CorrectiveActionRecord,
  CorrectiveActionStatus,
  EquipmentRecord,
  TaskTimeRange,
} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useCatalogActor,
  useCorrectiveActions,
  useEquipmentList,
  useInvalidateDemoOperationalData,
  useReturnToServiceLog,
  useTeamMembers,
} from '@/hooks/useDemoData';
import {getMechanixDataService} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageToolbar} from '@/components/common/PageToolbar';
import {PageSection} from '@/components/common/PageSection';
import {DialogLayout} from '@/components/common/DialogLayout';
import {
  EquipmentStatusBadge,
  TaskStatusBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {FormField} from '@/components/forms/FormLayout';
import {Alert} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Input} from '@/components/ui/input';
import {Textarea} from '@/components/ui/textarea';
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

const SEVERITY_BADGE_VARIANT = {
  high: 'error',
  medium: 'warning',
  low: 'neutral',
} as const;

function matchesDueRange(
  dueIso: string,
  range: 'all' | TaskTimeRange,
  todayIso: string,
): boolean {
  if (range === 'all') return true;
  const diff = diffDaysIso(todayIso, dueIso);
  switch (range) {
    case 'today':
      return diff <= 0;
    case 'week':
      return diff <= 7;
    case 'month':
      return diff <= 31;
    case 'year':
      return diff <= 365;
  }
}

const TIME_RANGE_OPTIONS: readonly {readonly value: 'all' | TaskTimeRange; readonly label: string}[] = [
  {value: 'all', label: 'כל הטווחים'},
  {value: 'today', label: TASK_RANGE_LABELS.today},
  {value: 'week', label: TASK_RANGE_LABELS.week},
  {value: 'month', label: TASK_RANGE_LABELS.month},
  {value: 'year', label: TASK_RANGE_LABELS.year},
];

export function TasksPage() {
  const search = useSearch({strict: false}) as {eqId?: string; tab?: string};
  const {activeUserId} = useTheme();
  const {currentUser} = useCatalogActor(activeUserId);
  const {
    data: actions = [],
    isLoading: actionsLoading,
    isError: actionsError,
    refetch: refetchActions,
  } = useCorrectiveActions();
  const {data: equipmentList = []} = useEquipmentList();
  const {data: rtsLog = []} = useReturnToServiceLog();
  const {data: teamMembers = []} = useTeamMembers();
  const invalidateDemoData = useInvalidateDemoOperationalData();

  const todayIso = getTodayIso();

  const [activeTab, setActiveTab] = React.useState<'corrective' | 'rts'>(() =>
    search.tab === 'rts' ? 'rts' : 'corrective',
  );
  const [query, setQuery] = React.useState(() => search.eqId ?? '');
  const [statusFilter, setStatusFilter] = React.useState<string>('all');
  const [assigneeFilter, setAssigneeFilter] = React.useState<string>('all');
  const [timeRangeFilter, setTimeRangeFilter] = React.useState<'all' | TaskTimeRange>('all');
  const [overdueOnly, setOverdueOnly] = React.useState(false);

  const assigneeOptions = React.useMemo(() => {
    const names = new Set<string>();
    for (const member of teamMembers) {
      if (member.role !== 'viewer' && member.fullName.trim()) {
        names.add(member.fullName.trim());
      }
    }
    for (const item of actions) {
      if (item.assigneeName.trim()) {
        names.add(item.assigneeName.trim());
      }
    }
    return Array.from(names).sort((a, b) => a.localeCompare(b, 'he'));
  }, [teamMembers, actions]);

  // Create Corrective Action dialog state
  const [createOpen, setCreateOpen] = React.useState(false);
  const [newEqId, setNewEqId] = React.useState(() => search.eqId ?? '');
  const [newTitle, setNewTitle] = React.useState('');
  const [newDescription, setNewDescription] = React.useState('');
  const [newSeverity, setNewSeverity] = React.useState<'high' | 'medium' | 'low'>('medium');
  const [newDueIso, setNewDueIso] = React.useState(() => addCalendarDaysIso(getTodayIso(), 3));
  const [newAssigneeName, setNewAssigneeName] = React.useState('');
  const [newEqStatusChange, setNewEqStatusChange] = React.useState<'unchanged' | 'maintenance' | 'down'>('unchanged');

  // Edit Corrective Action dialog state
  const [editingAction, setEditingAction] = React.useState<CorrectiveActionRecord | null>(null);
  const [editTitle, setEditTitle] = React.useState('');
  const [editDescription, setEditDescription] = React.useState('');
  const [editSeverity, setEditSeverity] = React.useState<'high' | 'medium' | 'low'>('medium');
  const [editAssignee, setEditAssignee] = React.useState('');
  const [editDueIso, setEditDueIso] = React.useState('');
  const [editResolutionNotes, setEditResolutionNotes] = React.useState('');

  // Closure Approval dialog state
  const [closingAction, setClosingAction] = React.useState<CorrectiveActionRecord | null>(null);
  const [closureNote, setClosureNote] = React.useState('');

  // Return to Service dialog state
  const [rtsEquipment, setRtsEquipment] = React.useState<EquipmentRecord | null>(null);
  const [rtsRationale, setRtsRationale] = React.useState('');

  const canReport = currentUser ? hasPermission(currentUser.role, 'report_corrective_action') : false;
  const canApproveClosure = currentUser
    ? hasPermission(currentUser.role, 'approve_corrective_closure')
    : false;

  const isActionOverdue = React.useCallback(
    (item: CorrectiveActionRecord) =>
      item.status !== 'closed' && diffDaysIso(todayIso, item.dueIso) < 0,
    [todayIso],
  );

  const filteredActions = React.useMemo(() => {
    const normalized = query.trim().toLowerCase();
    return actions.filter((item) => {
      if (statusFilter !== 'all' && item.status !== statusFilter) {
        return false;
      }
      if (assigneeFilter === '__mine__') {
        if (!currentUser || item.assigneeName.trim() !== currentUser.fullName.trim()) {
          return false;
        }
      } else if (assigneeFilter !== 'all' && item.assigneeName.trim() !== assigneeFilter) {
        return false;
      }
      if (!matchesDueRange(item.dueIso, timeRangeFilter, todayIso)) {
        return false;
      }
      if (overdueOnly && !isActionOverdue(item)) {
        return false;
      }
      if (normalized) {
        const haystack = [
          item.actionId,
          item.eqId,
          item.eqName,
          item.title,
          item.description,
          item.locationLabel,
          item.assigneeName,
          item.resolutionNotes ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(normalized)) {
          return false;
        }
      }
      return true;
    });
  }, [actions, query, statusFilter, assigneeFilter, currentUser, timeRangeFilter, todayIso, overdueOnly, isActionOverdue]);

  const equipmentNeedingRts = React.useMemo(
    () => equipmentList.filter((eq) => eq.status === 'down' || eq.status === 'maintenance'),
    [equipmentList],
  );

  const openCount = actions.filter((a) => a.status === 'open').length;
  const inProgressCount = actions.filter((a) => a.status === 'in_progress').length;
  const pendingApprovalCount = actions.filter((a) => a.status === 'pending_approval').length;
  const overdueCount = actions.filter((a) => isActionOverdue(a)).length;

  const openEditAction = (action: CorrectiveActionRecord) => {
    setEditingAction(action);
    setEditTitle(action.title);
    setEditDescription(action.description);
    setEditSeverity(action.severity);
    setEditAssignee(action.assigneeName);
    setEditDueIso(action.dueIso);
    setEditResolutionNotes(action.resolutionNotes ?? '');
  };

  const handleEditSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !editingAction) return;
    const result = await getMechanixDataService().updateCorrectiveAction(currentUser, editingAction.actionId, {
      title: editTitle,
      description: editDescription,
      severity: editSeverity,
      assigneeName: editAssignee,
      dueIso: editDueIso,
      resolutionNotes: editResolutionNotes,
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    setEditingAction(null);
    toast.success(`פרטי הפעולה המתקנת ${result.data.actionId} עודכנו.`);
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const result = await getMechanixDataService().createCorrectiveAction(currentUser, {
      eqId: newEqId,
      title: newTitle,
      description: newDescription,
      severity: newSeverity,
      dueIso: newDueIso,
      assigneeName: newAssigneeName.trim() || currentUser.fullName,
      setEquipmentStatus: newEqStatusChange,
    });
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    setCreateOpen(false);
    setNewEqId('');
    setNewTitle('');
    setNewDescription('');
    setNewSeverity('medium');
    setNewAssigneeName('');
    setNewEqStatusChange('unchanged');
    toast.success(`נפתחה פעולה מתקנת ${result.data.actionId} והתראת ליקוי פעילה.`);
  };

  const handleAdvanceStatus = async (
    actionId: string,
    nextStatus: Exclude<CorrectiveActionStatus, 'closed'>,
  ) => {
    if (!currentUser) return;
    const result = await getMechanixDataService().advanceCorrectiveActionStatus(
      currentUser,
      actionId,
      nextStatus,
    );
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    toast.success(`סטטוס הפעולה המתקנת עודכן ל־״${TASK_STATUS_LABELS[nextStatus]}״.`);
  };

  const handleApproveClosure = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !closingAction) return;
    const result = await getMechanixDataService().approveCorrectiveActionClosure(
      currentUser,
      closingAction.actionId,
      closureNote,
    );
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    setClosingAction(null);
    setClosureNote('');
    toast.success('סגירת הפעולה המתקנת אושרה ותועדה. סטטוס כשירות הציוד לא שונה אוטומטית.');
  };

  const handleAuthorizeRts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser || !rtsEquipment) return;
    const result = await getMechanixDataService().authorizeReturnToService(
      currentUser,
      rtsEquipment.eqId,
      rtsRationale,
    );
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    setRtsEquipment(null);
    setRtsRationale('');
    toast.success(`אושרה החזרה לשירות עבור ${rtsEquipment.eqId} ותועדה ביומן ההחזרות.`);
  };

  if (actionsLoading) {
    return (
      <PageContainer maxWidth="dashboard">
        <Card>
          <LoadingState rows={4} />
        </Card>
      </PageContainer>
    );
  }

  if (actionsError) {
    return (
      <PageContainer maxWidth="dashboard">
        <ErrorState title="טעינת המשימות נכשלה" onRetry={() => void refetchActions()} />
      </PageContainer>
    );
  }

  return (
    <PageContainer maxWidth="dashboard">
      <PageHeader
        title="משימות, פעולות מתקנות והחזרה לשירות"
        description="ניהול פעולות מתקנות, אישור סגירת ליקויים והחזרה לשירות."
        meta={
          currentUser ? (
            <Badge variant="neutral">
              משתמש פעיל: {currentUser.fullName} ({ROLE_LABELS[currentUser.role]})
            </Badge>
          ) : null
        }
        actions={
          canReport ? (
            <Button type="button" size="sm" onClick={() => setCreateOpen(true)}>
              <ClipboardPlus className="h-4 w-4" strokeWidth={1.75} />
              <span>פתיחת פעולה מתקנת</span>
            </Button>
          ) : null
        }
      />

      {/* KPI Strip */}
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">פעולות פתוחות</div>
            <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-[var(--status-error-fg)]">
              <TechCode>{openCount}</TechCode>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">בטיפול שוטף</div>
            <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-foreground">
              <TechCode>{inProgressCount}</TechCode>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">ממתינות לאישור סגירה</div>
            <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-[var(--status-warning-fg)]">
              <TechCode>{pendingApprovalCount}</TechCode>
            </div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">ממתינים להחזרה לשירות</div>
            <div className="mt-1 text-[length:var(--fs-metric)] font-bold text-foreground">
              <TechCode>{equipmentNeedingRts.length}</TechCode>
            </div>
          </CardContent>
        </Card>
      </div>

      <Tabs
        value={activeTab}
        onValueChange={(v) => setActiveTab(v as 'corrective' | 'rts')}
      >
        <TabsList>
          <TabsTrigger value="corrective">
            פעולות מתקנות ({actions.length})
          </TabsTrigger>
          <TabsTrigger value="rts">
            החזרה לשירות ({equipmentNeedingRts.length})
          </TabsTrigger>
        </TabsList>

        {/* Tab 1: Corrective Actions */}
        <TabsContent value="corrective" className="space-y-4">
          <PageToolbar
            start={
              <>
                <div className="relative min-w-[200px] flex-1 sm:max-w-xs">
                  <Search
                    className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                  <Input
                    value={query}
                    onChange={(e) => setQuery(e.target.value)}
                    placeholder="חיפוש לפי קוד פעולה, ציוד או תיאור..."
                    aria-label="סינון פעולות מתקנות"
                    className="ps-9"
                  />
                </div>

                <Select value={statusFilter} onValueChange={setStatusFilter}>
                  <SelectTrigger className="w-[175px]" aria-label="סינון לפי סטטוס משימה">
                    <SelectValue placeholder="כל הסטטוסים" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">כל הסטטוסים</SelectItem>
                    <SelectItem value="open">{TASK_STATUS_LABELS.open}</SelectItem>
                    <SelectItem value="in_progress">{TASK_STATUS_LABELS.in_progress}</SelectItem>
                    <SelectItem value="pending_approval">{TASK_STATUS_LABELS.pending_approval}</SelectItem>
                    <SelectItem value="closed">{TASK_STATUS_LABELS.closed}</SelectItem>
                  </SelectContent>
                </Select>

                <Select value={assigneeFilter} onValueChange={setAssigneeFilter}>
                  <SelectTrigger className="w-[175px]" aria-label="סינון לפי גורם אחראי">
                    <SelectValue placeholder="כל הצוות" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="all">כל הצוות</SelectItem>
                    {currentUser ? (
                      <SelectItem value="__mine__">המשימות שלי</SelectItem>
                    ) : null}
                    {assigneeOptions.map((name) => (
                      <SelectItem key={name} value={name}>
                        {name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>

                <fieldset
                  className="m-0 flex flex-wrap items-center gap-1 border-0 p-0"
                  aria-label="סינון לפי טווח זמן"
                >
                  {TIME_RANGE_OPTIONS.map((opt) => (
                    <Button
                      key={opt.value}
                      type="button"
                      size="xs"
                      variant={timeRangeFilter === opt.value ? 'default' : 'secondary'}
                      onClick={() => setTimeRangeFilter(opt.value)}
                    >
                      {opt.label}
                    </Button>
                  ))}
                  <Button
                    type="button"
                    size="xs"
                    variant={overdueOnly ? 'destructive' : 'secondary'}
                    onClick={() => setOverdueOnly((prev) => !prev)}
                  >
                    <AlertTriangle className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>באיחור ({overdueCount})</span>
                  </Button>
                </fieldset>
              </>
            }
            end={
              query ||
              statusFilter !== 'all' ||
              assigneeFilter !== 'all' ||
              timeRangeFilter !== 'all' ||
              overdueOnly ? (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    setQuery('');
                    setStatusFilter('all');
                    setAssigneeFilter('all');
                    setTimeRangeFilter('all');
                    setOverdueOnly(false);
                  }}
                >
                  <Filter className="h-4 w-4" strokeWidth={1.75} />
                  <span>ניקוי סינון</span>
                </Button>
              ) : null
            }
          />

          {!canApproveClosure ? (
            <Alert variant="info" title="מדיניות אישור סגירת ליקויים">
              אישור סגירה סופי של פעולה מתקנת שמור לתפקיד מנהל תחום או מנהל מערכת. ניתן להחליף
              פרופיל הדגמה במסך ההגדרות כדי לבחון הרשאות אישור.
            </Alert>
          ) : null}

          {filteredActions.length === 0 ? (
            <Card>
              <EmptyState
                icon={ListChecks}
                title="אין פעולות מתקנות להצגה"
                description="שנו את תנאי הסינון או פתחו פעולה מתקנת חדשה."
              />
            </Card>
          ) : (
            <div className="space-y-3">
              {filteredActions.map((action) => {
                const overdue = isActionOverdue(action);
                return (
                <Card key={action.actionId}>
                  <CardContent className="space-y-3 p-4">
                    <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
                      <div className="min-w-0 space-y-1">
                        <div className="flex flex-wrap items-center gap-2">
                          <TechCode className="text-[length:var(--fs-badge)] font-semibold text-[var(--interactive-fg)]">
                            {action.actionId}
                          </TechCode>
                          <h3 className="text-[length:var(--fs-card-title)] font-semibold text-foreground">
                            {action.title}
                          </h3>
                        </div>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[length:var(--fs-badge)] text-muted-foreground">
                          <Link
                            to="/equipment/$id"
                            params={{id: action.eqId}}
                            className="font-medium text-foreground hover:text-[var(--interactive-fg)] hover:underline"
                          >
                            {action.eqName} (<TechCode>{action.eqId}</TechCode>)
                          </Link>
                          <span aria-hidden="true">·</span>
                          <span>{action.locationLabel}</span>
                          <span aria-hidden="true">·</span>
                          <span className={overdue ? 'font-medium text-[var(--status-error-fg)]' : undefined}>
                            יעד: <TechCode>{formatDisplayDate(action.dueIso)}</TechCode> (
                            {getRelativeDueLabel(action.dueIso)})
                          </span>
                          {action.sourceInspectionId ? (
                            <>
                              <span aria-hidden="true">·</span>
                              <Link
                                to="/inspections"
                                search={{tab: 'history', inspectionId: action.sourceInspectionId}}
                                className="font-medium text-[var(--interactive-fg)] hover:underline"
                              >
                                מקור ביקורת: <TechCode>{action.sourceInspectionId}</TechCode>
                              </Link>
                            </>
                          ) : null}
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                        {overdue ? (
                          <Badge variant="error">
                            <AlertTriangle className="h-3 w-3" strokeWidth={1.75} />
                            <span>באיחור</span>
                          </Badge>
                        ) : null}
                        <Badge variant={SEVERITY_BADGE_VARIANT[action.severity]}>
                          דחיפות {SEVERITY_LABELS[action.severity]}
                        </Badge>
                        <TaskStatusBadge status={action.status} />
                      </div>
                    </div>

                    <p className="text-[length:var(--fs-secondary)] text-muted-foreground">
                      {action.description}
                    </p>

                    {action.resolutionNotes ? (
                      <div className="rounded-[var(--radius-dropdown)] border border-border bg-secondary/35 px-3 py-2 text-[length:var(--fs-badge)]">
                        <strong className="text-foreground">הערות טיפול ופתרון: </strong>
                        <span className="text-muted-foreground">{action.resolutionNotes}</span>
                      </div>
                    ) : null}

                    {action.history && action.history.length > 0 ? (
                      <details className="rounded-[var(--radius-dropdown)] border border-[var(--border-subtle)] bg-secondary/20 px-3 py-2 text-[length:var(--fs-badge)]">
                        <summary className="flex cursor-pointer items-center gap-1.5 font-medium text-muted-foreground hover:text-foreground">
                          <History className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>היסטוריית טיפול ({action.history.length})</span>
                        </summary>
                        <ol className="mt-2 space-y-1.5 border-t border-[var(--border-subtle)] pt-2">
                          {action.history.map((entry, idx) => (
                            <li key={`${action.actionId}-hist-${idx}`} className="text-muted-foreground">
                              <TechCode>{formatDisplayDate(entry.timestampIso)}</TechCode>{' '}
                              · <span className="font-medium text-foreground">{entry.action}</span>{' '}
                              ({entry.actorName}, {ROLE_LABELS[entry.actorRole]})
                              {entry.note ? ` — ${entry.note}` : ''}
                            </li>
                          ))}
                        </ol>
                      </details>
                    ) : null}

                    {action.status === 'closed' && action.closureApprovedBy ? (
                      <div className="rounded-[var(--radius-dropdown)] border border-[var(--status-success-border)] bg-[var(--status-success-bg)] px-3 py-2 text-[length:var(--fs-badge)] text-[var(--status-success-fg)]">
                        <strong>סגירה מאושרת:</strong> אושר ע״י {action.closureApprovedBy}
                        {action.closureApprovedRole
                          ? ` (${ROLE_LABELS[action.closureApprovedRole]})`
                          : ''}
                        {action.closedAtIso ? ` בתאריך ${formatDisplayDate(action.closedAtIso)}` : ''}
                        {action.closureNote ? ` — ${action.closureNote}` : ''}
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                        <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                          מדווח: {action.reportedBy} · אחראי: {action.assigneeName}
                        </div>
                        <div className="flex flex-wrap items-center gap-2">
                          {canReport ? (
                            <Button
                              type="button"
                              variant="ghost"
                              size="xs"
                              onClick={() => openEditAction(action)}
                            >
                              <Pencil className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>עריכת פרטים</span>
                            </Button>
                          ) : null}
                          {canReport && action.status === 'open' ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              onClick={() => handleAdvanceStatus(action.actionId, 'in_progress')}
                            >
                              <Wrench className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>העברה לטיפול</span>
                            </Button>
                          ) : null}
                          {canReport &&
                          (action.status === 'open' || action.status === 'in_progress') ? (
                            <Button
                              type="button"
                              variant="secondary"
                              size="xs"
                              onClick={() =>
                                handleAdvanceStatus(action.actionId, 'pending_approval')
                              }
                            >
                              <span>שליחה לאישור סגירה</span>
                            </Button>
                          ) : null}
                          {canApproveClosure ? (
                            <Button
                              type="button"
                              size="xs"
                              onClick={() => {
                                setClosingAction(action);
                                setClosureNote('');
                              }}
                            >
                              <CheckCircle2 className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>אישור סגירה</span>
                            </Button>
                          ) : (
                            <Badge variant="outline">נדרש אישור מנהל לסגירה</Badge>
                          )}
                        </div>
                      </div>
                    )}
                  </CardContent>
                </Card>
                );
              })}
            </div>
          )}
        </TabsContent>

        {/* Tab 2: Return to Service */}
        <TabsContent value="rts" className="space-y-5">
          <Alert variant="info" title="כללי החזרה לשירות (Return to Service)">
            חתימה על ביקורת או סגירת פעולה מתקנת לעולם אינן משנות אוטומטית את סטטוס הציוד
            ל־active. ציוד במצב ״מושבת״ דורש אישור מנהל תחום או מנהל מערכת בצירוף נימוק; ציוד
            במצב ״בתחזוקה״ דורש אישור טכנאי, מנהל תחום או מנהל מערכת בצירוף נימוק.
          </Alert>

          <PageSection title={`ציוד הממתין להחזרה לשירות (${equipmentNeedingRts.length})`}>
            {equipmentNeedingRts.length === 0 ? (
              <Card>
                <EmptyState
                  icon={ShieldCheck}
                  title="אין כרגע ציוד הממתין להחזרה לשירות"
                  description="כל פריטי הציוד הפעילים במערכת נמצאים במצב תקין ופעיל."
                />
              </Card>
            ) : (
              <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
                {equipmentNeedingRts.map((eq) => {
                  const authorized = currentUser
                    ? canAuthorizeReturnToService(currentUser.role, eq.status)
                    : false;
                  return (
                    <Card key={eq.eqId}>
                      <CardContent className="space-y-3 p-4">
                        <div className="flex items-start justify-between gap-2">
                          <div className="space-y-0.5">
                            <Link
                              to="/equipment/$id"
                              params={{id: eq.eqId}}
                              className="font-semibold text-foreground hover:text-[var(--interactive-fg)] hover:underline"
                            >
                              {eq.name}
                            </Link>
                            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                              <TechCode>{eq.eqId}</TechCode> · {eq.location.building} ·{' '}
                              {eq.location.department}
                            </div>
                          </div>
                          <EquipmentStatusBadge status={eq.status} />
                        </div>

                        <p className="text-[length:var(--fs-badge)] text-muted-foreground">
                          {eq.status === 'down'
                            ? 'דרישת הרשאה: מנהל תחום או מנהל מערכת בצירוף נימוק מפורש.'
                            : 'דרישת הרשאה: טכנאי, מנהל תחום או מנהל מערכת בצירוף נימוק מפורש.'}
                        </p>

                        <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[var(--border-subtle)] pt-3">
                          <Button asChild variant="ghost" size="xs">
                            <Link to="/equipment/$id" params={{id: eq.eqId}}>
                              צפייה בכרטיס ציוד
                            </Link>
                          </Button>
                          {authorized ? (
                            <Button
                              type="button"
                              size="xs"
                              onClick={() => {
                                setRtsEquipment(eq);
                                setRtsRationale('');
                              }}
                            >
                              <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                              <span>אישור החזרה לשירות</span>
                            </Button>
                          ) : (
                            <Badge variant="warning">
                              המשתמש הפעיל אינו מורשה במצב {EQUIPMENT_STATUS_LABELS[eq.status]}
                            </Badge>
                          )}
                        </div>
                      </CardContent>
                    </Card>
                  );
                })}
              </div>
            )}
          </PageSection>

          <PageSection title={`יומן החזרות לשירות (${rtsLog.length})`}>
            {rtsLog.length === 0 ? (
              <Card>
                <CardContent className="p-4 text-[length:var(--fs-secondary)] text-muted-foreground">
                  טרם בוצעו פעולות החזרה לשירות בסשן ההדגמה הנוכחי.
                </CardContent>
              </Card>
            ) : (
              <Card>
                <CardHeader className="border-b border-border pb-2.5">
                  <CardTitle className="text-[length:var(--fs-table)]">רשומות מאושרות</CardTitle>
                </CardHeader>
                <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
                  {rtsLog.map((entry) => (
                    <div key={entry.rtsId} className="space-y-1 px-4 py-3">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          <TechCode className="font-semibold text-[var(--interactive-fg)]">
                            {entry.rtsId}
                          </TechCode>
                          <Link
                            to="/equipment/$id"
                            params={{id: entry.eqId}}
                            className="font-medium text-foreground hover:underline"
                          >
                            <TechCode>{entry.eqId}</TechCode>
                          </Link>
                          <Badge variant="success">הוחזר לכשירות (active)</Badge>
                        </div>
                        <TechCode className="text-[length:var(--fs-badge)] text-muted-foreground">
                          {formatDisplayDate(entry.timestampIso.slice(0, 10))}
                        </TechCode>
                      </div>
                      <p className="text-[length:var(--fs-secondary)] text-foreground">
                        נימוק: {entry.rationale}
                      </p>
                      <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                        מאשר: {entry.authorizedBy} ({ROLE_LABELS[entry.authorizedRole]}) · מצב קודם:{' '}
                        {EQUIPMENT_STATUS_LABELS[entry.previousStatus]}
                      </div>
                    </div>
                  ))}
                </CardContent>
              </Card>
            )}
          </PageSection>
        </TabsContent>
      </Tabs>

      {/* Create Corrective Action Dialog */}
      <DialogLayout
        open={createOpen}
        onOpenChange={setCreateOpen}
        title="פתיחת פעולה מתקנת (Corrective Action)"
        description="פתיחת משימת תיקון נפרדת והפעלת התראת ליקוי עד לסגירה מאושרת."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setCreateOpen(false)}>
              ביטול
            </Button>
            <Button type="submit" form="create-corrective-action-form">
              פתיחת פעולה מתקנת
            </Button>
          </>
        }
      >
        <form id="create-corrective-action-form" onSubmit={handleCreateSubmit} className="space-y-4">
          <FormField label="בחירת ציוד" htmlFor="ca-eq-select" required>
            <Select value={newEqId} onValueChange={setNewEqId}>
              <SelectTrigger id="ca-eq-select">
                <SelectValue placeholder="בחרו ציוד מהקטלוג..." />
              </SelectTrigger>
              <SelectContent>
                {equipmentList
                  .filter((eq) => eq.status !== 'archived')
                  .map((eq) => (
                    <SelectItem key={eq.eqId} value={eq.eqId}>
                      {eq.name} ({eq.eqId})
                    </SelectItem>
                  ))}
              </SelectContent>
            </Select>
          </FormField>

          <FormField label="כותרת הפעולה המתקנת" htmlFor="ca-title" required>
            <Input
              id="ca-title"
              value={newTitle}
              onChange={(e) => setNewTitle(e.target.value)}
              placeholder="לדוגמה: בדיקת דליפה או החלפת רכיב..."
            />
          </FormField>

          <FormField label="פירוט הליקוי והפעולה הנדרשת" htmlFor="ca-desc">
            <Textarea
              id="ca-desc"
              value={newDescription}
              onChange={(e) => setNewDescription(e.target.value)}
              placeholder="תיאור ממצאים טכניים וצעדים נדרשים..."
            />
          </FormField>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <FormField label="רמת דחיפות" htmlFor="ca-severity">
              <Select
                value={newSeverity}
                onValueChange={(v) => setNewSeverity(v as 'high' | 'medium' | 'low')}
              >
                <SelectTrigger id="ca-severity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">{SEVERITY_LABELS.high}</SelectItem>
                  <SelectItem value="medium">{SEVERITY_LABELS.medium}</SelectItem>
                  <SelectItem value="low">{SEVERITY_LABELS.low}</SelectItem>
                </SelectContent>
              </Select>
            </FormField>

            <FormField label="תאריך יעד" htmlFor="ca-due">
              <Input
                id="ca-due"
                type="date"
                className="mech-code"
                value={newDueIso}
                onChange={(e) => setNewDueIso(e.target.value)}
              />
            </FormField>
          </div>

          <FormField label="גורם אחראי לטיפול" htmlFor="ca-assignee">
            <div className="space-y-2">
              <Input
                id="ca-assignee"
                value={newAssigneeName}
                onChange={(e) => setNewAssigneeName(e.target.value)}
                placeholder={currentUser?.fullName ?? 'שם טכנאי / צוות אחראי...'}
              />
              {assigneeOptions.length > 0 ? (
                <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
                  <legend className="sr-only">בחירה מהירה מהצוות</legend>
                  {assigneeOptions.map((name) => (
                    <Button
                      key={name}
                      type="button"
                      size="xs"
                      variant={newAssigneeName.trim() === name ? 'default' : 'secondary'}
                      onClick={() => setNewAssigneeName(name)}
                    >
                      {name}
                    </Button>
                  ))}
                </fieldset>
              ) : null}
            </div>
          </FormField>

          <FormField
            label="השפעה על סטטוס כשירות הציוד"
            htmlFor="ca-status-change"
            hint="שינוי ל״בתחזוקה״ או ״מושבת״ יחייב בהמשך פעולת החזרה לשירות נפרדת ומאושרת."
          >
            <Select
              value={newEqStatusChange}
              onValueChange={(v) =>
                setNewEqStatusChange(v as 'unchanged' | 'maintenance' | 'down')
              }
            >
              <SelectTrigger id="ca-status-change">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="unchanged">ללא שינוי בסטטוס הציוד</SelectItem>
                <SelectItem value="maintenance">העברת ציוד למצב ״בתחזוקה״</SelectItem>
                <SelectItem value="down">סימון ציוד במצב ״מושבת״</SelectItem>
              </SelectContent>
            </Select>
          </FormField>
        </form>
      </DialogLayout>

      {/* Edit Corrective Action Dialog */}
      <DialogLayout
        open={editingAction !== null}
        onOpenChange={(open) => {
          if (!open) setEditingAction(null);
        }}
        title={editingAction ? `עריכת פעולה מתקנת (${editingAction.actionId})` : 'עריכת פעולה מתקנת'}
        description="עדכון שיוך, תאריך יעד, דחיפות והערות טיפול ופתרון."
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setEditingAction(null)}>
              ביטול
            </Button>
            <Button type="submit" form="edit-corrective-action-form">
              שמירת עדכון
            </Button>
          </>
        }
      >
        <form id="edit-corrective-action-form" onSubmit={handleEditSubmit} className="space-y-4">
          <FormField label="כותרת" htmlFor="edit-ca-title" required>
            <Input
              id="edit-ca-title"
              value={editTitle}
              onChange={(e) => setEditTitle(e.target.value)}
            />
          </FormField>
          <FormField label="תיאור הליקוי" htmlFor="edit-ca-desc" required>
            <Textarea
              id="edit-ca-desc"
              value={editDescription}
              onChange={(e) => setEditDescription(e.target.value)}
            />
          </FormField>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <FormField label="דחיפות" htmlFor="edit-ca-severity">
              <Select
                value={editSeverity}
                onValueChange={(v) => setEditSeverity(v as 'high' | 'medium' | 'low')}
              >
                <SelectTrigger id="edit-ca-severity">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="high">{SEVERITY_LABELS.high}</SelectItem>
                  <SelectItem value="medium">{SEVERITY_LABELS.medium}</SelectItem>
                  <SelectItem value="low">{SEVERITY_LABELS.low}</SelectItem>
                </SelectContent>
              </Select>
            </FormField>
            <FormField label="אחראי לטיפול" htmlFor="edit-ca-assignee" required>
              <div className="space-y-2">
                <Input
                  id="edit-ca-assignee"
                  value={editAssignee}
                  onChange={(e) => setEditAssignee(e.target.value)}
                />
                {assigneeOptions.length > 0 ? (
                  <fieldset className="m-0 flex flex-wrap items-center gap-1.5 border-0 p-0">
                    <legend className="sr-only">בחירה מהירה מהצוות</legend>
                    {assigneeOptions.map((name) => (
                      <Button
                        key={name}
                        type="button"
                        size="xs"
                        variant={editAssignee.trim() === name ? 'default' : 'secondary'}
                        onClick={() => setEditAssignee(name)}
                      >
                        {name}
                      </Button>
                    ))}
                  </fieldset>
                ) : null}
              </div>
            </FormField>
            <FormField label="תאריך יעד" htmlFor="edit-ca-due" required>
              <Input
                id="edit-ca-due"
                type="date"
                className="mech-code"
                value={editDueIso}
                onChange={(e) => setEditDueIso(e.target.value)}
              />
            </FormField>
          </div>
          <FormField label="הערות טיפול ופתרון" htmlFor="edit-ca-resolution">
            <Textarea
              id="edit-ca-resolution"
              value={editResolutionNotes}
              onChange={(e) => setEditResolutionNotes(e.target.value)}
              placeholder="תיעוד פעולות התיקון שבוצעו, רכיבים שהוחלפו או ממצאים בבדיקה חוזרת..."
            />
          </FormField>
        </form>
      </DialogLayout>

      {/* Approve Closure Dialog */}
      <DialogLayout
        open={closingAction !== null}
        onOpenChange={(open) => {
          if (!open) setClosingAction(null);
        }}
        title="אישור סגירת פעולה מתקנת"
        description={
          closingAction
            ? `אישור סגירה עבור ${closingAction.actionId} (${closingAction.eqName}). פעולה זו סוגרת את הליקוי אך אינה משנה אוטומטית את כשירות הציוד.`
            : undefined
        }
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setClosingAction(null)}>
              ביטול
            </Button>
            <Button type="submit" form="approve-closure-form">
              אישור סגירה סופי
            </Button>
          </>
        }
      >
        <form id="approve-closure-form" onSubmit={handleApproveClosure} className="space-y-4">
          <FormField label="סיכום ונימוק אישור הסגירה" htmlFor="closure-note" required>
            <Textarea
              id="closure-note"
              value={closureNote}
              onChange={(e) => setClosureNote(e.target.value)}
              placeholder="תארו את אימות התיקון שבוצע לפני אישור הסגירה..."
            />
          </FormField>
        </form>
      </DialogLayout>

      {/* Return to Service Dialog */}
      <DialogLayout
        open={rtsEquipment !== null}
        onOpenChange={(open) => {
          if (!open) setRtsEquipment(null);
        }}
        title="אישור החזרה לשירות (Return to Service)"
        description={
          rtsEquipment
            ? `החזרת ${rtsEquipment.name} (${rtsEquipment.eqId}) ממצב ״${EQUIPMENT_STATUS_LABELS[rtsEquipment.status]}״ למצב ״תקין ופעיל״.`
            : undefined
        }
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setRtsEquipment(null)}>
              ביטול
            </Button>
            <Button type="submit" form="rts-authorize-form">
              אישור החזרה לשירות
            </Button>
          </>
        }
      >
        <form id="rts-authorize-form" onSubmit={handleAuthorizeRts} className="space-y-4">
          <FormField
            label="נימוק מפורש להחזרה לשירות"
            htmlFor="rts-rationale"
            required
            hint="הנימוק נשמר ביומן ההחזרות לשירות בצירוף זהות המאשר ותפקידו."
          >
            <Textarea
              id="rts-rationale"
              value={rtsRationale}
              onChange={(e) => setRtsRationale(e.target.value)}
              placeholder="פרטו את הבדיקות שבוצעו והסיבה להחזרת הציוד לפעילות תקינה..."
            />
          </FormField>
        </form>
      </DialogLayout>
    </PageContainer>
  );
}
