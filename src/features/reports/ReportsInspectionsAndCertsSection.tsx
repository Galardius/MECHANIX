import {BarChart3} from 'lucide-react';
import {
  CERTIFICATE_STATUS_LABELS,
  INSPECTION_RESULT_LABELS,
  ROLE_LABELS,
} from '@shared/constants/labels';
import {formatDisplayDate} from '@shared/domain/clock';
import type {buildManagementReports} from '@shared/domain/reports';
import type {ReturnToServiceRecord} from '@shared/types/domain';
import {TaskStatusBadge, TechCode} from '@/components/common/StatusIndicators';
import {EmptyState} from '@/components/feedback/EmptyState';
import {Badge} from '@/components/ui/badge';
import {Card, CardContent, CardHeader, CardTitle} from '@/components/ui/card';

type ManagementReportData = ReturnType<typeof buildManagementReports>;

export interface ReportsInspectionsAndCertsSectionProps {
  readonly report: ManagementReportData;
  readonly scopedRtsLog: readonly ReturnToServiceRecord[];
  readonly alertWindowDays: number;
  readonly showInspectionsActions: boolean;
  readonly showCertificates: boolean;
}

export function ReportsInspectionsAndCertsSection({
  report,
  scopedRtsLog,
  alertWindowDays,
  showInspectionsActions,
  showCertificates,
}: ReportsInspectionsAndCertsSectionProps) {
  return (
    <>
      {/* SECTION 3: Completed Inspections, Deficiencies & Corrective Actions (Reports 7, 8, 9) */}
      {showInspectionsActions ? (
        <div className="space-y-4">
          <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-2">
            {/* Report 7: Completed Inspections */}
            <Card className="print-section">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle>
                  ביקורות שהושלמו ונחתמו ({report.completedInspections.length})
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
                {report.completedInspections.length === 0 ? (
                  <EmptyState
                    compact
                    icon={BarChart3}
                    title="אין ביקורות חתומות בטווח הנבחר"
                    description="ביקורות שיושלמו וייחתמו במודול הביקורות יופיעו כאן אוטומטית."
                  />
                ) : (
                  report.completedInspections.map((insp) => (
                    <div
                      key={insp.inspectionId}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-medium text-foreground">
                          {insp.eqName} (<TechCode>{insp.eqId}</TechCode>)
                        </div>
                        <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                          חותם: {insp.signatureName} ·{' '}
                          <TechCode>{formatDisplayDate(insp.inspectionDate)}</TechCode> ·{' '}
                          <TechCode>{insp.inspectionId}</TechCode>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <Badge variant="neutral">חתום ומתויק</Badge>
                        <Badge
                          variant={insp.result === 'passed_with_issues' ? 'warning' : 'success'}
                        >
                          {INSPECTION_RESULT_LABELS[insp.result]}
                        </Badge>
                      </div>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            {/* Report 8: Inspections with Deficiencies */}
            <Card className="print-section">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle>
                  ביקורות עם ליקויים — בוצעה עם ליקויים ({report.inspectionsWithDeficiencies.length}
                  )
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
                {report.inspectionsWithDeficiencies.length === 0 ? (
                  <EmptyState
                    compact
                    icon={BarChart3}
                    title="אין ביקורות עם ליקויים בטווח הנבחר"
                  />
                ) : (
                  report.inspectionsWithDeficiencies.map((insp) => (
                    <div
                      key={insp.inspectionId}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-medium text-foreground">
                          {insp.eqName} (<TechCode>{insp.eqId}</TechCode>)
                        </div>
                        <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                          {insp.failedItemsCount} סעיפים שנכשלו · חותם: {insp.signatureName} ·{' '}
                          <TechCode>{formatDisplayDate(insp.inspectionDate)}</TechCode>
                        </div>
                      </div>
                      <Badge variant="warning">{INSPECTION_RESULT_LABELS[insp.result]}</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>

          {/* Report 9: Open Corrective Actions + Return to Service log */}
          <div className="grid grid-cols-1 gap-[var(--card-gap)] lg:grid-cols-2">
            <Card className="print-section">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle>
                  פעולות מתקנות פתוחות ({report.openCorrectiveActions.length} פתוחות ·{' '}
                  {report.closedCorrectiveActions.length} נסגרו)
                </CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
                {report.openCorrectiveActions.length === 0 ? (
                  <EmptyState
                    compact
                    icon={BarChart3}
                    title="אין פעולות מתקנות פתוחות בסינון זה"
                  />
                ) : (
                  report.openCorrectiveActions.map((action) => (
                    <div
                      key={action.actionId}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      <div className="min-w-0 space-y-0.5">
                        <div className="font-medium text-foreground">{action.title}</div>
                        <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                          <TechCode>{action.actionId}</TechCode> ·{' '}
                          <TechCode>{action.eqId}</TechCode> · {action.locationLabel} · יעד:{' '}
                          <TechCode>{formatDisplayDate(action.dueIso)}</TechCode>
                        </div>
                      </div>
                      <TaskStatusBadge status={action.status} />
                    </div>
                  ))
                )}
              </CardContent>
            </Card>

            <Card className="print-section">
              <CardHeader className="border-b border-border pb-3">
                <CardTitle>תיעוד החזרות לשירות שאושרו ({scopedRtsLog.length})</CardTitle>
              </CardHeader>
              <CardContent className="divide-y divide-[var(--border-subtle)] p-0">
                {scopedRtsLog.length === 0 ? (
                  <div className="p-4 text-[length:var(--fs-secondary)] text-muted-foreground">
                    החזרות לשירות שאושרו במפורש עם נימוק יופיעו כאן אוטומטית.
                  </div>
                ) : (
                  scopedRtsLog.map((rts) => (
                    <div
                      key={rts.rtsId}
                      className="flex flex-wrap items-center justify-between gap-2 px-4 py-3"
                    >
                      <div className="space-y-0.5">
                        <div className="font-medium text-foreground">
                          החזרה לשירות: <TechCode>{rts.eqId}</TechCode>
                        </div>
                        <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                          מאשר: {rts.authorizedBy} ({ROLE_LABELS[rts.authorizedRole]}) ·{' '}
                          {rts.rationale}
                        </div>
                      </div>
                      <Badge variant="success">הוחזר לכשירות</Badge>
                    </div>
                  ))
                )}
              </CardContent>
            </Card>
          </div>
        </div>
      ) : null}

      {/* SECTION 4: Supplier Certificates (Report 11) */}
      {showCertificates ? (
        <Card className="print-section overflow-hidden">
          <CardHeader className="border-b border-border pb-3">
            <CardTitle>
              אישורי ספקים המתקרבים לפקיעה / פגי תוקף (חלון התראה: {alertWindowDays} ימים ·{' '}
              {report.certificatesApproachingOrExpired.length} דורשים טיפול מתוך{' '}
              {report.certificatesAll.length})
            </CardTitle>
          </CardHeader>
          <CardContent className="p-0">
            {report.certificatesAll.length === 0 ? (
              <EmptyState compact icon={BarChart3} title="אין אישורי ספקים בסינון הנוכחי" />
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-start text-[length:var(--fs-secondary)]">
                  <thead className="border-b border-border bg-secondary/50 text-[length:var(--fs-badge)] text-muted-foreground">
                    <tr>
                      <th scope="col" className="px-4 py-2 text-start font-semibold">
                        ספק ואישור
                      </th>
                      <th scope="col" className="px-4 py-2 text-start font-semibold">
                        מספר אישור
                      </th>
                      <th scope="col" className="px-4 py-2 text-start font-semibold">
                        תוקף עד
                      </th>
                      <th scope="col" className="px-4 py-2 text-start font-semibold">
                        ימים לפקיעה
                      </th>
                      <th scope="col" className="px-4 py-2 text-start font-semibold">
                        סטטוס
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {report.certificatesAll.map((row) => (
                      <tr key={row.certificate.certId}>
                        <td className="px-4 py-2.5">
                          <div className="font-medium text-foreground">
                            {row.certificate.vendorName}
                          </div>
                          <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                            {row.certificate.certificateType}
                          </div>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{row.certificate.certificateNumber}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{formatDisplayDate(row.certificate.expiresIso)}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <TechCode>{row.evaluation.daysUntilExpiry}</TechCode>
                        </td>
                        <td className="px-4 py-2.5">
                          <Badge
                            variant={
                              row.evaluation.status === 'verified'
                                ? 'success'
                                : row.evaluation.status === 'expired'
                                  ? 'error'
                                  : 'warning'
                            }
                          >
                            {CERTIFICATE_STATUS_LABELS[row.evaluation.status]}
                          </Badge>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                  <tfoot className="border-t-2 border-border bg-secondary/35 font-semibold">
                    <tr>
                      <td colSpan={5} className="px-4 py-2">
                        סה״כ אישורים: <TechCode>{report.certificatesAll.length}</TechCode> · דורשים
                        טיפול (קרובים לפקיעה / פגי תוקף / ממתינים לאימות):{' '}
                        <TechCode>{report.certificatesApproachingOrExpired.length}</TechCode>
                      </td>
                    </tr>
                  </tfoot>
                </table>
              </div>
            )}
          </CardContent>
        </Card>
      ) : null}
    </>
  );
}
