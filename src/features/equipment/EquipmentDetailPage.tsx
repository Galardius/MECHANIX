import * as React from 'react';
import {Link, useNavigate, useParams, useSearch} from '@tanstack/react-router';
import {
  Archive,
  ArchiveRestore,
  ArrowRight,
  BookOpen,
  Calendar,
  ClipboardCheck,
  FileText,
  History,
  Package,
  Pencil,
  Phone,
  Printer,
  QrCode,
  ShieldCheck,
  Users,
  Wrench,
} from 'lucide-react';
import {toast} from 'sonner';
import {formatDisplayDate} from '@shared/domain/clock';
import {canAuthorizeReturnToService} from '@shared/domain/inspectionRules';
import {hasPermission} from '@shared/domain/permissions';
import {
  CONTACT_KIND_LABELS,
  DOCUMENT_CATEGORY_LABELS,
  EQUIPMENT_STATUS_LABELS,
  INSPECTION_RESULT_LABELS,
  ROLE_LABELS,
  SCHEDULING_POLICY_LABELS,
  SIGNATURE_STATUS_LABELS,
} from '@shared/constants/labels';
import {equipmentSearch} from '@shared/schemas/equipment';
import type {SignedInspectionLogEntry} from '@shared/types/domain';
import {useTheme} from '@/app/providers/ThemeProvider';
import {
  useCatalogActor,
  useContactsPreview,
  useCorrectiveActions,
  useEquipmentById,
  useInvalidateDemoOperationalData,
  useKnowledgeEntries,
  useMaintenanceSchedules,
  useManagedCategories,
  useManagedLocations,
  useReturnToServiceLog,
  useSignedInspections,
  useTechnicalDocuments,
} from '@/hooks/useDemoData';
import {parsePhoneNumbers, toTelHref} from '@/lib/phoneLinks';
import {getMechanixDataService} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {DialogLayout} from '@/components/common/DialogLayout';
import {FormField} from '@/components/forms/FormLayout';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Alert} from '@/components/ui/alert';
import {Textarea} from '@/components/ui/textarea';
import {EmptyState} from '@/components/feedback/EmptyState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TaskStatusBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {InspectionReportDialog} from '@/features/inspections/InspectionReportDialog';
import {EquipmentFormDialog} from './EquipmentFormDialog';
import {EquipmentQrLabelDialog} from './EquipmentQrLabelDialog';

export function EquipmentDetailPage() {
  const {id} = useParams({strict: false}) as {id: string};
  const searchParams = equipmentSearch.parse(useSearch({strict: false}));
  const navigate = useNavigate();
  const {activeUserId} = useTheme();
  const {currentUser} = useCatalogActor(activeUserId);
  const {data: equipment, isLoading, isError, refetch} = useEquipmentById(id ?? '');
  const {data: allSchedules = []} = useMaintenanceSchedules({includeArchived: false});
  const {data: signedInspections = []} = useSignedInspections();
  const {data: correctiveActions = []} = useCorrectiveActions();
  const {data: rtsLog = []} = useReturnToServiceLog();
  const {data: managedCategories = []} = useManagedCategories();
  const {data: managedLocations = []} = useManagedLocations();
  const {data: knowledgeEntries = []} = useKnowledgeEntries({includeArchived: false});
  const {data: contacts = []} = useContactsPreview({includeArchived: false});
  const {data: technicalDocuments = []} = useTechnicalDocuments({includeArchived: false});
  const invalidateDemoData = useInvalidateDemoOperationalData();

  const [rtsOpen, setRtsOpen] = React.useState(false);
  const [rtsRationale, setRtsRationale] = React.useState('');
  const [editOpen, setEditOpen] = React.useState(false);
  const [qrLabelOpen, setQrLabelOpen] = React.useState(false);
  const [reportEntry, setReportEntry] = React.useState<SignedInspectionLogEntry | null>(null);

  const isAdmin = currentUser ? hasPermission(currentUser.role, 'manage_users_and_base_data') : false;

  if (isLoading) {
    return (
      <PageContainer maxWidth="equipment-detail">
        <Card>
          <LoadingState rows={4} />
        </Card>
      </PageContainer>
    );
  }

  if (isError) return <ErrorState title="טעינת פרטי הציוד נכשלה" onRetry={() => void refetch()} />;
  if (!equipment) {
    return (
      <PageContainer maxWidth="equipment-detail">
        <Card>
          <EmptyState
            title="רשומת הציוד לא נמצאה"
            description={`לא נמצא ציוד עם המזהה ${id}.`}
            action={
              <Button asChild variant="secondary">
                <Link to="/equipment" search={searchParams}>
                  חזרה לרשימת הציוד
                </Link>
              </Button>
            }
          />
        </Card>
      </PageContainer>
    );
  }

  const eqSchedules = allSchedules.filter((s) => s.eqId === equipment.eqId);
  const eqInspections = signedInspections.filter((i) => i.eqId === equipment.eqId);
  const eqActions = correctiveActions.filter((a) => a.eqId === equipment.eqId);
  const eqRts = rtsLog.filter((r) => r.eqId === equipment.eqId);
  const eqKnowledge = knowledgeEntries.filter(
    (k) =>
      k.linkedEquipmentIds?.includes(equipment.eqId) ||
      (k.equipmentFamily && k.equipmentFamily === equipment.family),
  );
  const eqContacts = contacts.filter(
    (c) =>
      c.linkedEquipmentIds?.includes(equipment.eqId) ||
      c.departmentOrVendor === equipment.location.department,
  );
  const eqDocuments = technicalDocuments.filter((doc) =>
    doc.linkedEquipmentIds?.includes(equipment.eqId),
  );

  const canRts = currentUser
    ? canAuthorizeReturnToService(currentUser.role, equipment.status)
    : false;

  const handleConfirmRts = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!currentUser) return;
    const result = await getMechanixDataService().authorizeReturnToService(
      currentUser,
      equipment.eqId,
      rtsRationale,
    );
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    setRtsOpen(false);
    setRtsRationale('');
    toast.success(`אושרה החזרה לשירות עבור ${equipment.eqId} בצירוף נימוק.`);
  };

  const handleToggleArchive = async () => {
    if (!currentUser) return;
    const result =
      equipment.status === 'archived'
        ? await getMechanixDataService().restoreEquipment(currentUser, equipment.eqId)
        : await getMechanixDataService().archiveEquipment(currentUser, equipment.eqId);
    if (!result.ok) {
      toast.error(result.error);
      return;
    }
    invalidateDemoData();
    toast.success(
      equipment.status === 'archived'
        ? `הציוד ${equipment.eqId} שוחזר מהארכיון.`
        : `הציוד ${equipment.eqId} הועבר לארכיון (ללא מחיקה לצמיתות).`,
    );
  };

  return (
    <PageContainer maxWidth="equipment-detail">
      <div>
        <Button asChild variant="ghost" size="sm" className="-ms-2 text-muted-foreground">
          <Link to="/equipment" search={searchParams}>
            <ArrowRight className="h-4 w-4" strokeWidth={1.75} />
            <span>חזרה לרשימת הציוד</span>
          </Link>
        </Button>
      </div>

      <PageHeader
        title={equipment.name}
        meta={
          <div className="flex flex-wrap items-center gap-2">
            <TechCode className="text-[length:var(--fs-body)] font-semibold text-[var(--interactive-fg)]">
              {equipment.eqId}
            </TechCode>
            <EquipmentStatusBadge status={equipment.status} />
          </div>
        }
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {isAdmin ? (
              <>
                <Button type="button" variant="secondary" size="sm" onClick={() => setEditOpen(true)}>
                  <Pencil className="h-4 w-4" strokeWidth={1.75} />
                  <span>עריכה</span>
                </Button>
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => void handleToggleArchive()}
                >
                  {equipment.status === 'archived' ? (
                    <>
                      <ArchiveRestore className="h-4 w-4" strokeWidth={1.75} />
                      <span>שחזור מארכיון</span>
                    </>
                  ) : (
                    <>
                      <Archive className="h-4 w-4" strokeWidth={1.75} />
                      <span>ארכוב</span>
                    </>
                  )}
                </Button>
              </>
            ) : null}
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setQrLabelOpen(true)}
            >
              <QrCode className="h-4 w-4" strokeWidth={1.75} />
              <span>תווית QR</span>
            </Button>
            <Button asChild variant="secondary" size="sm">
              <Link to="/tasks" search={{eqId: equipment.eqId}}>
                <Wrench className="h-4 w-4" strokeWidth={1.75} />
                <span>משימות לציוד</span>
              </Link>
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={equipment.status === 'archived'}
              onClick={() =>
                void navigate({
                  to: '/inspections',
                  search: {eqId: equipment.eqId},
                })
              }
            >
              <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />
              <span>פתיחת ביקורת</span>
            </Button>
          </div>
        }
      />

      <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>נתוני זיהוי ומיקום</CardTitle>
          </CardHeader>
          <CardContent>
            <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">מזהה ציוד</dt>
                <dd className="mt-0.5 font-medium">
                  <TechCode>{equipment.eqId}</TechCode>
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">משפחה וקטגוריה</dt>
                <dd className="mt-0.5 font-medium">
                  {equipment.family} · {equipment.category}
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">יצרן</dt>
                <dd className="mt-0.5 font-medium">{equipment.manufacturer ?? '—'}</dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">דגם</dt>
                <dd className="mt-0.5 font-medium">
                  {equipment.model ? <TechCode>{equipment.model}</TechCode> : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">מספר סידורי</dt>
                <dd className="mt-0.5 font-medium">
                  {equipment.serialNumber ? <TechCode>{equipment.serialNumber}</TechCode> : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">כמות</dt>
                <dd className="mt-0.5 font-medium">
                  <TechCode>{equipment.quantity}</TechCode>{' '}
                  ({equipment.recordKind === 'group' ? 'קבוצת ציוד' : 'יחידה בודדת'})
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">מספר נכס</dt>
                <dd className="mt-0.5 break-all">
                  {equipment.assetNumber ? <TechCode>{equipment.assetNumber}</TechCode> : '—'}
                </dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">קוד QR</dt>
                <dd className="mt-0.5 break-all">
                  {equipment.qrCode ? <TechCode>{equipment.qrCode}</TechCode> : '—'}
                </dd>
              </div>
              <div className="sm:col-span-2">
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">מיקום</dt>
                <dd className="mt-0.5 font-medium">
                  {[
                    equipment.location.building,
                    equipment.location.floor,
                    equipment.location.department,
                    equipment.location.room,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </dd>
              </div>
              {equipment.serviceVendor ? (
                <div>
                  <dt className="text-[length:var(--fs-badge)] text-muted-foreground">ספק שירות</dt>
                  <dd className="mt-0.5 font-medium">{equipment.serviceVendor}</dd>
                </div>
              ) : null}
              {equipment.technicalSpec ? (
                <div>
                  <dt className="text-[length:var(--fs-badge)] text-muted-foreground">נפח / מפרט טכני</dt>
                  <dd className="mt-0.5 font-medium">{equipment.technicalSpec}</dd>
                </div>
              ) : null}
              {equipment.coverageStatus ? (
                <div className="sm:col-span-2">
                  <dt className="text-[length:var(--fs-badge)] text-muted-foreground">סטטוס כיסוי תחזוקתי</dt>
                  <dd className="mt-0.5 font-medium">{equipment.coverageStatus}</dd>
                </div>
              ) : null}
              {equipment.maintenancePolicy ? (
                <div className="sm:col-span-2">
                  <dt className="text-[length:var(--fs-badge)] text-muted-foreground">מדיניות תחזוקה</dt>
                  <dd className="mt-0.5 font-medium">{equipment.maintenancePolicy}</dd>
                </div>
              ) : null}
              {equipment.notes ? (
                <div className="sm:col-span-2">
                  <dt className="text-[length:var(--fs-badge)] text-muted-foreground">הערות והחרגות</dt>
                  <dd className="mt-0.5 font-medium">{equipment.notes}</dd>
                </div>
              ) : null}
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2">
            <CardTitle className="flex items-center gap-1.5">
              <Calendar className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
              <span>תזמונים וכשירות</span>
            </CardTitle>
            <Button asChild variant="ghost" size="xs">
              <Link to="/maintenance">לוח טיפולים</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-3">
            {eqSchedules.length === 0 ? (
              <Alert variant="info" title="אינו מתוזמן במכוון">
                {equipment.unscheduledReason ?? 'לא הוגדר תזמון מתוכנן.'}
              </Alert>
            ) : (
              <div className="space-y-2.5">
                {eqSchedules.map((sched) => (
                  <div
                    key={sched.schedId}
                    className="space-y-1.5 rounded-[var(--radius-dropdown)] border border-border bg-secondary/25 p-3"
                  >
                    <div className="text-[length:var(--fs-secondary)] font-semibold text-foreground">
                      {sched.title}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <FrequencyBadge frequency={sched.frequency} />
                      {sched.isExternalVendor ? (
                        <ExternalVendorBadge />
                      ) : (
                        <Badge variant="neutral">צוות פנימי</Badge>
                      )}
                    </div>
                    <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                      מדיניות: {SCHEDULING_POLICY_LABELS[sched.policy]}
                    </div>
                    <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                      מועד יעד:{' '}
                      <TechCode className="font-medium text-foreground">
                        {formatDisplayDate(sched.nextDueIso)}
                      </TechCode>
                    </div>
                  </div>
                ))}
              </div>
            )}

            {equipment.templateNote ? (
              <Alert variant="warning" title="הערת תבנית">
                {equipment.templateNote}
              </Alert>
            ) : null}

            {equipment.status === 'down' || equipment.status === 'maintenance' ? (
              <div className="space-y-2 rounded-[var(--radius-dropdown)] border border-border bg-secondary/40 p-3 text-[length:var(--fs-badge)]">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                  <span>החזרה לשירות (Return to Service)</span>
                </div>
                <p className="text-muted-foreground">
                  פעולה נפרדת ומפורשת בצירוף נימוק. משתמש פעיל:{' '}
                  {currentUser ? ROLE_LABELS[currentUser.role] : '—'} (
                  {canRts ? 'מורשה לאשר במצב זה' : 'אינו מורשה לאשר במצב זה'}).
                </p>
                {canRts ? (
                  <Button
                    type="button"
                    size="xs"
                    onClick={() => {
                      setRtsRationale('');
                      setRtsOpen(true);
                    }}
                  >
                    <ShieldCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
                    <span>אישור החזרה לשירות</span>
                  </Button>
                ) : null}
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>

      {/* Equipment History Section */}
      <Card>
        <CardHeader className="border-b border-border pb-3">
          <CardTitle className="flex items-center gap-2">
            <History className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
            <span>היסטוריית ציוד (ביקורות, פעולות מתקנות והחזרה לשירות)</span>
          </CardTitle>
        </CardHeader>
        <CardContent className="space-y-5 pt-4">
          {eqInspections.length === 0 && eqActions.length === 0 && eqRts.length === 0 ? (
            <EmptyState
              compact
              icon={History}
              title="אין עדיין רשומות היסטוריה לציוד זה"
              description="חתימות ביקורת, פעולות מתקנות ואירועי החזרה לשירות יתועדו כאן אוטומטית."
            />
          ) : (
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-3">
              {/* Signed Inspections */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-[length:var(--fs-secondary)] font-semibold text-foreground">
                  <ClipboardCheck className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                  <span>ביקורות חתומות ({eqInspections.length})</span>
                </h3>
                {eqInspections.length === 0 ? (
                  <p className="text-[length:var(--fs-badge)] text-muted-foreground">אין ביקורות חתומות.</p>
                ) : (
                  <div className="space-y-2">
                    {eqInspections.map((entry) => (
                      <div
                        key={entry.inspectionId}
                        className="space-y-1.5 rounded-[var(--radius-nav)] border border-border bg-secondary/25 p-2.5 text-[length:var(--fs-badge)]"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-1.5">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <Badge variant={entry.result === 'passed_with_issues' ? 'warning' : 'success'}>
                              {INSPECTION_RESULT_LABELS[entry.result]}
                            </Badge>
                            <Badge variant="info">
                              {SIGNATURE_STATUS_LABELS[entry.signatureStatus]}
                            </Badge>
                          </div>
                          <Button
                            type="button"
                            variant="ghost"
                            size="xs"
                            onClick={() => setReportEntry(entry)}
                          >
                            <Printer className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <span>דוח A4</span>
                          </Button>
                        </div>
                        <div className="text-muted-foreground">
                          <TechCode>{formatDisplayDate(entry.inspectionDate)}</TechCode> · מבצע:{' '}
                          {entry.technicianName} · חתימה: {entry.signatureName}
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Corrective Actions */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-[length:var(--fs-secondary)] font-semibold text-foreground">
                  <Wrench className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                  <span>פעולות מתקנות ({eqActions.length})</span>
                </h3>
                {eqActions.length === 0 ? (
                  <p className="text-[length:var(--fs-badge)] text-muted-foreground">אין פעולות מתקנות.</p>
                ) : (
                  <div className="space-y-2">
                    {eqActions.map((act) => (
                      <div
                        key={act.actionId}
                        className="space-y-1 rounded-[var(--radius-nav)] border border-border bg-secondary/25 p-2.5 text-[length:var(--fs-badge)]"
                      >
                        <div className="flex items-center justify-between gap-1.5">
                          <span className="font-medium text-foreground">{act.title}</span>
                          <TaskStatusBadge status={act.status} />
                        </div>
                        <div className="text-muted-foreground">
                          <TechCode>{act.actionId}</TechCode> · יעד:{' '}
                          <TechCode>{formatDisplayDate(act.dueIso)}</TechCode>
                        </div>
                        {act.closureApprovedBy ? (
                          <div className="text-muted-foreground">
                            נסגר באישור {act.closureApprovedBy}: {act.closureNote}
                          </div>
                        ) : null}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Return to Service */}
              <div className="space-y-2">
                <h3 className="flex items-center gap-1.5 text-[length:var(--fs-secondary)] font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                  <span>אירועי החזרה לשירות ({eqRts.length})</span>
                </h3>
                {eqRts.length === 0 ? (
                  <p className="text-[length:var(--fs-badge)] text-muted-foreground">
                    אין אירועי החזרה לשירות מתועדים.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {eqRts.map((rts) => (
                      <div
                        key={rts.rtsId}
                        className="space-y-1 rounded-[var(--radius-nav)] border border-border bg-secondary/25 p-2.5 text-[length:var(--fs-badge)]"
                      >
                        <div className="font-medium text-foreground">
                          מ־״{EQUIPMENT_STATUS_LABELS[rts.previousStatus]}״ ל־״תקין ופעיל״
                        </div>
                        <div className="text-muted-foreground">
                          מאשר: {rts.authorizedBy} ({ROLE_LABELS[rts.authorizedRole]})
                        </div>
                        <div className="text-foreground">{rts.rationale}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      <DialogLayout
        open={rtsOpen}
        onOpenChange={setRtsOpen}
        title="אישור החזרה לשירות (Return to Service)"
        description={`החזרת ${equipment.name} (${equipment.eqId}) ממצב ״${EQUIPMENT_STATUS_LABELS[equipment.status]}״ למצב ״תקין ופעיל״.`}
        footer={
          <>
            <Button type="button" variant="secondary" onClick={() => setRtsOpen(false)}>
              ביטול
            </Button>
            <Button type="submit" form="equipment-rts-form">
              אישור החזרה לשירות
            </Button>
          </>
        }
      >
        <form id="equipment-rts-form" onSubmit={(e) => void handleConfirmRts(e)} className="space-y-4">
          <FormField
            label="נימוק מפורש להחזרה לשירות"
            htmlFor="equipment-rts-rationale"
            required
          >
            <Textarea
              id="equipment-rts-rationale"
              value={rtsRationale}
              onChange={(e) => setRtsRationale(e.target.value)}
              placeholder="פרטו את הבדיקות והנימוק להחזרת הציוד לפעילות..."
            />
          </FormField>
        </form>
      </DialogLayout>

      {/* Related Knowledge Base & Contacts/Suppliers */}
      <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-2">
        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3">
            <CardTitle className="flex items-center gap-2 text-[length:var(--fs-card-title)]">
              <BookOpen className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
              <span>מאגר ידע ותקלות רלוונטיות ({eqKnowledge.length})</span>
            </CardTitle>
            <Button asChild variant="ghost" size="xs">
              <Link to="/knowledge" search={{eqId: equipment.eqId}}>
                מאגר ידע
              </Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-3.5">
            {eqKnowledge.length === 0 ? (
              <p className="text-[length:var(--fs-badge)] text-muted-foreground">
                אין רשומות ידע משויכות ישירות לציוד או למשפחה זו.
              </p>
            ) : (
              eqKnowledge.map((doc) => {
                const partsDisplay = doc.parts ?? doc.partsNote;
                return (
                  <div
                    key={doc.docId}
                    className="space-y-1.5 rounded-[var(--radius-nav)] border border-border bg-secondary/25 p-3 text-[length:var(--fs-badge)]"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <Link
                        to="/knowledge"
                        search={{docId: doc.docId}}
                        className="font-semibold text-foreground hover:text-[var(--interactive-fg)] hover:underline"
                      >
                        {doc.title}
                      </Link>
                      <div className="flex items-center gap-1">
                        <TechCode>{doc.code}</TechCode>
                        {doc.errorCode ? <Badge variant="error">{doc.errorCode}</Badge> : null}
                      </div>
                    </div>
                    {partsDisplay ? (
                      <div className="flex items-start gap-1.5 text-foreground">
                        <Package
                          className="mt-0.5 h-3.5 w-3.5 shrink-0 text-[var(--interactive-fg)]"
                          strokeWidth={1.75}
                        />
                        <span>
                          <strong>חלקי חילוף (parts):</strong> {partsDisplay}
                        </span>
                      </div>
                    ) : null}
                  </div>
                );
              })
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3">
            <CardTitle className="flex items-center gap-2 text-[length:var(--fs-card-title)]">
              <Users className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
              <span>אנשי קשר וספקים משויכים ({eqContacts.length})</span>
            </CardTitle>
            <Button asChild variant="ghost" size="xs">
              <Link to="/contacts">אלפון ספקים</Link>
            </Button>
          </CardHeader>
          <CardContent className="space-y-2.5 pt-3.5">
            {eqContacts.length === 0 ? (
              <p className="text-[length:var(--fs-badge)] text-muted-foreground">
                אין ספקים או אנשי קשר משויכים לציוד או למחלקה זו.
              </p>
            ) : (
              eqContacts.map((contact) => (
                <div
                  key={contact.contactId}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-nav)] border border-border bg-secondary/25 p-3 text-[length:var(--fs-badge)]"
                >
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <Link
                        to="/contacts"
                        search={{
                          contactId: contact.contactId,
                          tab: contact.kind === 'department' ? 'departments' : 'vendors',
                        }}
                        className="font-semibold text-foreground hover:text-[var(--interactive-fg)] hover:underline"
                      >
                        {contact.name}
                      </Link>
                      <Badge variant="outline">{CONTACT_KIND_LABELS[contact.kind]}</Badge>
                    </div>
                    <div className="text-muted-foreground">
                      {contact.departmentOrVendor} · {contact.roleTitle}
                    </div>
                  </div>
                  {(() => {
                    const phones = parsePhoneNumbers(contact.phone);
                    if (phones.length === 0) {
                      return (
                        <span className="inline-flex shrink-0 items-center gap-1 text-muted-foreground">
                          <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                          <span>לא צוין טלפון</span>
                        </span>
                      );
                    }
                    return (
                      <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1">
                        {phones.map((num) => (
                          <a
                            key={num}
                            href={toTelHref(num)}
                            className="inline-flex shrink-0 items-center gap-1 font-medium text-[var(--interactive-fg)] hover:underline"
                          >
                            <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
                            <TechCode>{num}</TechCode>
                          </a>
                        ))}
                      </div>
                    );
                  })()}
                </div>
              ))
            )}
          </CardContent>
        </Card>
      </div>

      {/* Linked Technical Documents */}
      <Card>
        <CardHeader className="flex flex-row items-center justify-between gap-2 border-b border-border pb-3">
          <CardTitle className="flex items-center gap-2 text-[length:var(--fs-card-title)]">
            <FileText className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
            <span>מסמכים טכניים משויכים ({eqDocuments.length})</span>
          </CardTitle>
          <Button asChild variant="ghost" size="xs">
            <Link to="/documents" search={{eqId: equipment.eqId}}>
              כל המסמכים
            </Link>
          </Button>
        </CardHeader>
        <CardContent className="space-y-2.5 pt-3.5">
          {eqDocuments.length === 0 ? (
            <p className="text-[length:var(--fs-badge)] text-muted-foreground">
              אין מסמכים טכניים משויכים לציוד זה.
            </p>
          ) : (
            <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2">
              {eqDocuments.map((doc) => (
                <div
                  key={doc.docId}
                  className="space-y-1 rounded-[var(--radius-nav)] border border-border bg-secondary/25 p-3 text-[length:var(--fs-badge)]"
                >
                  <div className="flex flex-wrap items-center justify-between gap-1.5">
                    <Link
                      to="/documents"
                      search={{eqId: equipment.eqId, docId: doc.docId}}
                      className="font-semibold text-foreground hover:text-[var(--interactive-fg)] hover:underline"
                    >
                      {doc.title}
                    </Link>
                    <Badge variant="outline">{DOCUMENT_CATEGORY_LABELS[doc.category]}</Badge>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-muted-foreground">
                    <span>מהדורה {doc.version}</span>
                    <span>·</span>
                    <TechCode>{formatDisplayDate(doc.documentDateIso)}</TechCode>
                    {doc.referenceCode ? (
                      <>
                        <span>·</span>
                        <TechCode>{doc.referenceCode}</TechCode>
                      </>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      <InspectionReportDialog
        entry={reportEntry}
        onOpenChange={(open) => {
          if (!open) setReportEntry(null);
        }}
      />

      <EquipmentQrLabelDialog
        equipment={equipment}
        open={qrLabelOpen}
        onOpenChange={setQrLabelOpen}
      />

      {currentUser && isAdmin ? (
        <EquipmentFormDialog
          open={editOpen}
          onOpenChange={setEditOpen}
          mode="edit"
          initialEquipment={equipment}
          actor={currentUser}
          categories={managedCategories}
          locations={managedLocations}
          onSaved={() => invalidateDemoData()}
        />
      ) : null}
    </PageContainer>
  );
}
