import * as React from 'react';
import {Link} from '@tanstack/react-router';
import {Printer} from 'lucide-react';
import {formatDisplayDate} from '@shared/domain/clock';
import {INSPECTION_RESULT_LABELS, SIGNATURE_STATUS_LABELS} from '@shared/constants/labels';
import type {EquipmentRecord, SignedInspectionLogEntry} from '@shared/types/domain';
import {PageToolbar} from '@/components/common/PageToolbar';
import {EmptyState} from '@/components/feedback/EmptyState';
import {TechCode} from '@/components/common/StatusIndicators';
import {Input} from '@/components/ui/input';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Card, CardContent} from '@/components/ui/card';

export interface InspectionHistoryTabProps {
  readonly signedInspections: readonly SignedInspectionLogEntry[];
  readonly equipmentList: readonly EquipmentRecord[];
  readonly onSelectReport: (entry: SignedInspectionLogEntry) => void;
}

export function InspectionHistoryTab({
  signedInspections,
  equipmentList,
  onSelectReport,
}: InspectionHistoryTabProps) {
  const [historyQuery, setHistoryQuery] = React.useState('');
  const [historyEqFilter, setHistoryEqFilter] = React.useState('all');
  const [historyResultFilter, setHistoryResultFilter] = React.useState<
    'all' | 'passed' | 'passed_with_issues'
  >('all');

  const filteredHistory = React.useMemo(() => {
    const q = historyQuery.trim().toLowerCase();
    return signedInspections.filter((entry) => {
      if (historyEqFilter !== 'all' && entry.eqId !== historyEqFilter) return false;
      if (historyResultFilter !== 'all' && entry.result !== historyResultFilter) return false;
      if (!q) return true;
      return [
        entry.inspectionId,
        entry.eqId,
        entry.eqName,
        entry.technicianName,
        entry.signatureName,
        entry.templateTitle ?? entry.templateId,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q);
    });
  }, [signedInspections, historyQuery, historyEqFilter, historyResultFilter]);

  return (
    <div className="space-y-4">
      <PageToolbar
        start={
          <>
            <Input
              value={historyQuery}
              onChange={(e) => setHistoryQuery(e.target.value)}
              placeholder="חיפוש לפי קוד ביקורת, ציוד, תבנית או מבצע..."
              aria-label="חיפוש בהיסטוריית ביקורות"
              className="min-w-[200px] flex-1 sm:max-w-xs"
            />
            <select
              aria-label="סינון לפי ציוד"
              value={historyEqFilter}
              onChange={(e) => setHistoryEqFilter(e.target.value)}
              className="mech-field h-[var(--control-h-md)] px-2.5 text-[length:var(--fs-table)]"
            >
              <option value="all">כל הציוד</option>
              {equipmentList.map((eq) => (
                <option key={eq.eqId} value={eq.eqId}>
                  {eq.eqId} · {eq.name}
                </option>
              ))}
            </select>
            <select
              aria-label="סינון לפי תוצאת ביקורת"
              value={historyResultFilter}
              onChange={(e) =>
                setHistoryResultFilter(e.target.value as 'all' | 'passed' | 'passed_with_issues')
              }
              className="mech-field h-[var(--control-h-md)] px-2.5 text-[length:var(--fs-table)]"
            >
              <option value="all">כל התוצאות</option>
              <option value="passed">{INSPECTION_RESULT_LABELS.passed}</option>
              <option value="passed_with_issues">
                {INSPECTION_RESULT_LABELS.passed_with_issues}
              </option>
            </select>
          </>
        }
      />

      {filteredHistory.length === 0 ? (
        <EmptyState
          title="אין דוחות ביקורת חתומים להצגה"
          description="ביקורות שנחתמו בלשונית ביצוע ביקורת יישמרו כאן כצילום מצב בלתי ניתן לשינוי להדפסת A4."
        />
      ) : (
        <div className="space-y-3">
          {filteredHistory.map((entry) => (
            <Card key={entry.inspectionId}>
              <CardContent className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <TechCode className="font-semibold text-[var(--interactive-fg)]">
                      {entry.inspectionId}
                    </TechCode>
                    <Badge
                      variant={entry.result === 'passed_with_issues' ? 'warning' : 'success'}
                    >
                      {INSPECTION_RESULT_LABELS[entry.result]}
                    </Badge>
                    <Badge variant="info">{SIGNATURE_STATUS_LABELS[entry.signatureStatus]}</Badge>
                    {entry.templateVersion ? (
                      <Badge variant="outline">מהדורה {entry.templateVersion}</Badge>
                    ) : null}
                  </div>
                  <div className="text-[length:var(--fs-table)] font-semibold text-foreground">
                    <Link
                      to="/equipment/$id"
                      params={{id: entry.eqId}}
                      className="hover:underline"
                    >
                      {entry.eqName} (<TechCode>{entry.eqId}</TechCode>)
                    </Link>
                  </div>
                  <div className="flex flex-wrap items-center gap-x-2 text-[length:var(--fs-badge)] text-muted-foreground">
                    <span>{entry.templateTitle ?? entry.templateId}</span>
                    <span aria-hidden="true">·</span>
                    <TechCode>{formatDisplayDate(entry.inspectionDate)}</TechCode>
                    <span aria-hidden="true">·</span>
                    <span>מבצע: {entry.technicianName}</span>
                    <span aria-hidden="true">·</span>
                    <span>חתימה: {entry.signatureName}</span>
                    {entry.schedId ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span>
                          תזמון: <TechCode>{entry.schedId}</TechCode>
                        </span>
                      </>
                    ) : null}
                  </div>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {entry.correctiveActionId ? (
                    <Button asChild variant="secondary" size="xs">
                      <Link to="/tasks">פעולה מתקנת ({entry.correctiveActionId})</Link>
                    </Button>
                  ) : null}
                  <Button
                    type="button"
                    variant="secondary"
                    size="xs"
                    onClick={() => onSelectReport(entry)}
                  >
                    <Printer className="hidden h-3.5 w-3.5 md:inline-block" strokeWidth={1.75} />
                    <span className="md:hidden">צפייה</span>
                    <span className="hidden md:inline">דוח A4</span>
                  </Button>
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}
    </div>
  );
}
