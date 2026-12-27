import {Link, useNavigate, useParams, useSearch} from '@tanstack/react-router';
import {ArrowRight, ClipboardCheck, ShieldCheck} from 'lucide-react';
import {formatDisplayDate} from '@shared/domain/clock';
import {canAuthorizeReturnToService} from '@shared/domain/inspectionRules';
import {ROLE_LABELS} from '@shared/constants/labels';
import {useTheme} from '@/app/providers/ThemeProvider';
import {useDemoUsers, useEquipmentById} from '@/hooks/useDemoData';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {Alert} from '@/components/ui/alert';
import {EmptyState} from '@/components/feedback/EmptyState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import {equipmentSearch} from '@shared/schemas/equipment';
import {ErrorState} from '@/components/feedback/ErrorState';

export function EquipmentDetailPage() {
  const {id} = useParams({strict: false}) as {id: string};
  const searchParams = equipmentSearch.parse(useSearch({strict: false}));
  const navigate = useNavigate();
  const {activeUserId} = useTheme();
  const {data: users} = useDemoUsers();
  const {data: equipment, isLoading, isError, refetch} = useEquipmentById(id ?? '');

  const currentUser = users?.find((u) => u.userId === activeUserId) ?? users?.[0];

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

  const canRts = currentUser
    ? canAuthorizeReturnToService(currentUser.role, equipment.status)
    : false;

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
          <Button
            type="button"
            onClick={() =>
              void navigate({
                to: '/inspections',
                search: {eqId: equipment.eqId},
              })
            }
          >
            <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span>פתיחת ביקורת לדוגמה</span>
          </Button>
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
                <dd className="mt-0.5 break-all">{equipment.assetNumber ? <TechCode>{equipment.assetNumber}</TechCode> : '—'}</dd>
              </div>
              <div>
                <dt className="text-[length:var(--fs-badge)] text-muted-foreground">קוד QR</dt>
                <dd className="mt-0.5 break-all">{equipment.qrCode ? <TechCode>{equipment.qrCode}</TechCode> : '—'}</dd>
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
            </dl>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>תזמון וכשירות</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {equipment.isUnscheduled ? (
              <Alert variant="info" title="אינו מתוזמן במכוון">
                {equipment.unscheduledReason ?? 'לא הוגדר תזמון מתוכנן.'}
              </Alert>
            ) : equipment.scheduleSummary ? (
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center gap-1.5">
                  <FrequencyBadge frequency={equipment.scheduleSummary.frequency} />
                  {equipment.scheduleSummary.isExternalVendor ? <ExternalVendorBadge /> : null}
                </div>
                <div className="text-[length:var(--fs-secondary)] text-muted-foreground">
                  מדיניות:{' '}
                  {equipment.scheduleSummary.policy === 'fixed_calendar'
                    ? 'לוח שנה קבוע'
                    : 'צף'}
                </div>
                {equipment.scheduleSummary.nextDueIso ? (
                  <div className="text-[length:var(--fs-secondary)] text-muted-foreground">
                    מועד יעד:{' '}
                    <TechCode className="font-medium text-foreground">
                      {formatDisplayDate(equipment.scheduleSummary.nextDueIso)}
                    </TechCode>
                  </div>
                ) : null}
              </div>
            ) : null}

            {equipment.templateNote ? (
              <Alert variant="warning" title="הערת תבנית">
                {equipment.templateNote}
              </Alert>
            ) : null}

            {equipment.status === 'down' || equipment.status === 'maintenance' ? (
              <div className="rounded-[var(--radius-dropdown)] border border-border bg-secondary/40 p-3 text-[length:var(--fs-badge)] space-y-1.5">
                <div className="flex items-center gap-1.5 font-semibold text-foreground">
                  <ShieldCheck className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                  <span>החזרה לשירות (Return to Service)</span>
                </div>
                <p className="text-muted-foreground">
                  פעולה נפרדת ומפורשת בצירוף נימוק. משתמש פעיל:{' '}
                  {currentUser ? ROLE_LABELS[currentUser.role] : '—'} (
                  {canRts ? 'מורשה לאשר במצב זה' : 'אינו מורשה לאשר במצב זה'}).
                </p>
              </div>
            ) : null}
          </CardContent>
        </Card>
      </div>
    </PageContainer>
  );
}
