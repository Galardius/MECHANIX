import {Link} from '@tanstack/react-router';
import {
  ArrowLeft,
  Bell,
  CalendarDays,
  Check,
  CheckCheck,
  FileBadge2,
  Settings,
} from 'lucide-react';
import {toast} from 'sonner';
import {CERTIFICATE_STATUS_LABELS} from '@shared/constants/labels';
import {formatDisplayDate, getRelativeDueLabel, getTodayIso} from '@shared/domain/clock';
import {getOverdueInspections} from '@shared/domain/overdueInspections';
import {evaluateVendorCertificate} from '@shared/domain/vendorCertificates';
import {
  useInvalidateDemoOperationalData,
  useMaintenanceSchedules,
  useNotificationPreferences,
  useOperationalAlerts,
  useVendorCertificates,
} from '@/hooks/useMechanixData';
import {getMechanixDataService} from '@/services/providerFactory';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {PageSection} from '@/components/common/PageSection';
import {Card, CardContent} from '@/components/ui/card';
import {Alert} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {TechCode} from '@/components/common/StatusIndicators';

export function NotificationsPage() {
  const {data: alerts = [], isLoading, isError, refetch} = useOperationalAlerts();
  const {data: certData} = useVendorCertificates({includeArchived: false});
  const {data: notificationPrefs} = useNotificationPreferences();
  const invalidateDemoData = useInvalidateDemoOperationalData();

  const alertWindowDays = certData?.alertWindowDays ?? 45;
  const showCertAlerts = notificationPrefs?.certificateExpiryAlerts ?? true;
  const certAttentionItems = showCertAlerts
    ? (certData?.items ?? [])
        .map((cert) => ({
          cert,
          evaluation: evaluateVendorCertificate(cert, alertWindowDays),
        }))
        .filter((item) => item.evaluation.requiresAttention)
    : [];

  const {data: schedules} = useMaintenanceSchedules({includeArchived: false});
  const showOverdueAlerts = notificationPrefs?.overdueMaintenanceAlerts ?? true;
  const overdueItems = showOverdueAlerts
    ? getOverdueInspections(schedules ?? [], getTodayIso())
    : [];

  const unreadAlertsCount = alerts.filter((a) => a.unread).length;

  const handleMarkRead = async (alertId: string) => {
    await getMechanixDataService().markAlertRead(alertId);
    invalidateDemoData(['alerts', 'dashboard']);
    toast.info('ההתראה סומנה כנקראה. התראת הליקוי נשארת פעילה עד לאישור סגירה מורשה.');
  };

  const handleMarkAllRead = async () => {
    await getMechanixDataService().markAllAlertsRead();
    invalidateDemoData(['alerts', 'dashboard']);
    toast.info('כל ההתראות סומנו כנקראו. ליקויים פתוחים נשארים פעילים עד לאישור סגירה.');
  };

  return (
    <PageContainer maxWidth="settings">
      <PageHeader
        title="התראות"
        description="התראות תחזוקה, ליקויים פתוחים ותזכורות פקיעת אישורי ספקים."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            {unreadAlertsCount > 0 ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void handleMarkAllRead()}
              >
                <CheckCheck className="h-4 w-4" strokeWidth={1.75} />
                <span>סימון הכל כנקרא ({unreadAlertsCount})</span>
              </Button>
            ) : null}
            <Button asChild variant="ghost" size="sm">
              <Link to="/settings">
                <Settings className="h-4 w-4" strokeWidth={1.75} />
                <span>העדפות התראות</span>
              </Link>
            </Button>
          </div>
        }
      />

      {isLoading ? (
        <Card>
          <LoadingState rows={3} />
        </Card>
      ) : isError ? (
        <ErrorState title="טעינת ההתראות נכשלה" onRetry={() => void refetch()} />
      ) : alerts.length === 0 && certAttentionItems.length === 0 && overdueItems.length === 0 ? (
        <Card>
          <EmptyState icon={Bell} title="אין התראות פעילות" />
        </Card>
      ) : (
        <div className="space-y-5">
          {alerts.length > 0 ? (
            <PageSection title={`התראות תפעוליות וליקויים פתוחים (${alerts.length})`}>
              <div className="space-y-3">
                {alerts.map((alert) => (
                  <Card key={alert.alertId}>
                    <CardContent className="p-4">
                      <Alert
                        variant={alert.severity === 'error' ? 'error' : 'warning'}
                        title={alert.title}
                      >
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1">
                            <p>{alert.detail}</p>
                            <div className="flex flex-wrap items-center gap-2 text-[length:var(--fs-badge)] opacity-85">
                              <span>
                                תאריך יצירה: <TechCode>{formatDisplayDate(alert.createdIso)}</TechCode>
                              </span>
                              <Badge variant={alert.unread ? 'info' : 'neutral'}>
                                {alert.unread ? 'לא נקראה' : 'נקראה (פעילה עד סגירה)'}
                              </Badge>
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {alert.unread ? (
                              <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={() => void handleMarkRead(alert.alertId)}
                              >
                                <Check className="h-4 w-4" strokeWidth={1.75} />
                                <span>סימון כנקראה</span>
                              </Button>
                            ) : null}
                            {alert.eqId ? (
                              <Button asChild variant="ghost" size="sm">
                                <Link to="/equipment/$id" params={{id: alert.eqId}}>
                                  כרטיס ציוד ({alert.eqId})
                                </Link>
                              </Button>
                            ) : null}
                            <Button asChild variant="secondary" size="sm">
                              <Link to={alert.targetRoute}>
                                <span>צפייה ברשומה</span>
                                <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                              </Link>
                            </Button>
                          </div>
                        </div>
                      </Alert>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </PageSection>
          ) : null}

          {overdueItems.length > 0 ? (
            <PageSection title={`ביקורות שלא בוצעו בזמן (${overdueItems.length})`}>
              <div className="space-y-3">
                {overdueItems.map((item) => (
                  <Card key={item.schedId}>
                    <CardContent className="p-4">
                      <Alert variant="error" title={item.eqName}>
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1 text-[length:var(--fs-secondary)]">
                            <div>
                              {item.locationLabel} (<TechCode>{item.eqId}</TechCode>)
                            </div>
                            <div className="text-[length:var(--fs-badge)] opacity-85">
                              מועד ביקורת: <TechCode>{formatDisplayDate(item.dueIso)}</TechCode>{' '}
                              · {getRelativeDueLabel(item.dueIso)}
                            </div>
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            <Button asChild variant="ghost" size="sm">
                              <Link to="/equipment/$id" params={{id: item.eqId}}>
                                כרטיס ציוד ({item.eqId})
                              </Link>
                            </Button>
                            <Button asChild variant="secondary" size="sm">
                              <Link to="/maintenance">
                                <CalendarDays className="h-4 w-4" strokeWidth={1.75} />
                                <span>לוח טיפולים</span>
                              </Link>
                            </Button>
                          </div>
                        </div>
                      </Alert>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </PageSection>
          ) : null}

          {certAttentionItems.length > 0 ? (
            <PageSection title={`התראות אישורי ספקים (חלון התראה: ${alertWindowDays} ימים)`}>
              <div className="space-y-3">
                {certAttentionItems.map(({cert, evaluation}) => (
                  <Card key={cert.certId}>
                    <CardContent className="p-4">
                      <Alert
                        variant={evaluation.status === 'expired' ? 'error' : 'warning'}
                        title={`${cert.vendorName} — ${CERTIFICATE_STATUS_LABELS[evaluation.status]}`}
                      >
                        <div className="mt-1.5 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-1 text-[length:var(--fs-secondary)]">
                            <div>
                              {cert.certificateType} (<TechCode>{cert.certificateNumber}</TechCode>)
                            </div>
                            <div className="text-[length:var(--fs-badge)] opacity-85">
                              תוקף עד <TechCode>{formatDisplayDate(cert.expiresIso)}</TechCode> ·{' '}
                              {evaluation.daysUntilExpiry < 0
                                ? `פג לפני ${Math.abs(evaluation.daysUntilExpiry)} ימים`
                                : `נותרו ${evaluation.daysUntilExpiry} ימים`}
                            </div>
                          </div>
                          <Button asChild variant="secondary" size="sm">
                            <Link to="/contacts" search={{tab: 'certificates'}}>
                              <FileBadge2 className="h-4 w-4" strokeWidth={1.75} />
                              <span>ניהול אישור ספק</span>
                            </Link>
                          </Button>
                        </div>
                      </Alert>
                    </CardContent>
                  </Card>
                ))}
              </div>
            </PageSection>
          ) : null}
        </div>
      )}
    </PageContainer>
  );
}
