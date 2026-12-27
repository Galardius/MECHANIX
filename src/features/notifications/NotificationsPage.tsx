import {Link} from '@tanstack/react-router';
import {ArrowLeft, Bell} from 'lucide-react';
import {formatDisplayDate} from '@shared/domain/clock';
import {useOperationalAlerts} from '@/hooks/useDemoData';
import {PageContainer} from '@/components/common/PageContainer';
import {PageHeader} from '@/components/common/PageHeader';
import {Card, CardContent} from '@/components/ui/card';
import {Alert} from '@/components/ui/alert';
import {Button} from '@/components/ui/button';
import {EmptyState} from '@/components/feedback/EmptyState';
import {ErrorState} from '@/components/feedback/ErrorState';
import {LoadingState} from '@/components/feedback/LoadingState';
import {TechCode} from '@/components/common/StatusIndicators';

export function NotificationsPage() {
  const {data: alerts = [], isLoading, isError, refetch} = useOperationalAlerts();

  return (
    <PageContainer maxWidth="settings">
      <PageHeader
        title="התראות"
        description="קריאת התראה אינה סוגרת ליקוי — התראות ליקוי נשארות פעילות עד לסגירה מאושרת."
      />

      {isLoading ? (
        <Card>
          <LoadingState rows={3} />
        </Card>
      ) : isError ? (
        <ErrorState title="טעינת ההתראות נכשלה" onRetry={() => void refetch()} />
      ) : alerts.length === 0 ? (
        <Card>
          <EmptyState icon={Bell} title="אין התראות פעילות" />
        </Card>
      ) : (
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
                      <div className="text-[length:var(--fs-badge)] opacity-85">
                        תאריך יצירה: <TechCode>{formatDisplayDate(alert.createdIso)}</TechCode>
                      </div>
                    </div>
                    <Button asChild variant="secondary" size="sm">
                      <Link to={alert.targetRoute}>
                        <span>צפייה ברשומה</span>
                        <ArrowLeft className="h-4 w-4" strokeWidth={1.75} />
                      </Link>
                    </Button>
                  </div>
                </Alert>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </PageContainer>
  );
}
