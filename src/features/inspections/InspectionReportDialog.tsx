import * as React from 'react';
import {Link} from '@tanstack/react-router';
import {FileCheck2, Printer} from 'lucide-react';
import {formatDisplayDate} from '@shared/domain/clock';
import {
  INSPECTION_ITEM_LABELS,
  INSPECTION_RESULT_LABELS,
  SIGNATURE_STATUS_LABELS,
} from '@shared/constants/labels';
import type {SignedInspectionLogEntry} from '@shared/types/domain';
import {DialogLayout} from '@/components/common/DialogLayout';
import {TechCode} from '@/components/common/StatusIndicators';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Alert} from '@/components/ui/alert';
import {Separator} from '@/components/ui/separator';

interface InspectionReportDialogProps {
  readonly entry: SignedInspectionLogEntry | null;
  readonly onOpenChange: (open: boolean) => void;
}

export function InspectionReportDialog({entry, onOpenChange}: InspectionReportDialogProps) {
  const handlePrint = () => {
    if (typeof window !== 'undefined') {
      window.print();
    }
  };

  const groupedItems = React.useMemo(() => {
    if (!entry?.itemsSnapshot || entry.itemsSnapshot.length === 0) return [];
    const groups: {section: string; items: NonNullable<SignedInspectionLogEntry['itemsSnapshot']>[number][]}[] = [];
    for (const item of entry.itemsSnapshot) {
      const sectionName = item.section?.trim() || 'סעיפי ביקורת';
      const last = groups[groups.length - 1];
      if (last && last.section === sectionName) {
        last.items.push(item);
      } else {
        groups.push({section: sectionName, items: [item]});
      }
    }
    return groups;
  }, [entry]);

  return (
    <DialogLayout
      open={entry !== null}
      onOpenChange={onOpenChange}
      size="lg"
      title={entry ? `דוח ביקורת חתום — ${entry.inspectionId}` : 'דוח ביקורת'}
      description="צילום מצב היסטורי בלתי ניתן לשינוי להדפסה בפורמט A4."
      footer={
        entry ? (
          <div className="no-print flex w-full flex-wrap items-center justify-between gap-2">
            <div className="flex flex-wrap items-center gap-2">
              <Button asChild variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
                <Link to="/equipment/$id" params={{id: entry.eqId}}>
                  כרטיס ציוד
                </Link>
              </Button>
              {entry.correctiveActionId ? (
                <Button asChild variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
                  <Link to="/tasks">פעולה מתקנת ({entry.correctiveActionId})</Link>
                </Button>
              ) : null}
            </div>
            <div className="flex items-center gap-2">
              <Button type="button" variant="secondary" size="sm" onClick={() => onOpenChange(false)}>
                סגירה
              </Button>
              <Button
                type="button"
                size="sm"
                onClick={handlePrint}
                className="hidden md:inline-flex"
              >
                <Printer className="h-4 w-4" strokeWidth={1.75} />
                <span>הדפסת דוח A4</span>
              </Button>
            </div>
          </div>
        ) : null
      }
    >
      {entry ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-start justify-between gap-3 rounded-[var(--radius-dropdown)] border border-border bg-secondary/35 p-3.5">
            <div className="space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <FileCheck2 className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                <span className="text-[length:var(--fs-table)] font-semibold text-foreground">
                  {entry.eqName}
                </span>
                <TechCode className="text-[length:var(--fs-badge)]">{entry.eqId}</TechCode>
              </div>
              {entry.locationLabel ? (
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                  מיקום במועד הביקורת: {entry.locationLabel}
                </div>
              ) : null}
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                תבנית: {entry.templateTitle ?? entry.templateId}
                {entry.templateVersion ? ` · מהדורה ${entry.templateVersion}` : ''}
                {entry.schedId ? (
                  <>
                    {' '}
                    · תזמון מקושר: <TechCode>{entry.schedId}</TechCode>
                  </>
                ) : null}
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={entry.result === 'passed_with_issues' ? 'warning' : 'success'}>
                {INSPECTION_RESULT_LABELS[entry.result]}
              </Badge>
              <Badge variant="info">{SIGNATURE_STATUS_LABELS[entry.signatureStatus]}</Badge>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 rounded-[var(--radius-dropdown)] border border-border bg-card p-3.5 text-[length:var(--fs-table)] sm:grid-cols-4">
            <div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">תאריך ביקורת</div>
              <TechCode className="font-medium">{formatDisplayDate(entry.inspectionDate)}</TechCode>
            </div>
            <div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">מבצע הביקורת</div>
              <div className="font-medium text-foreground">{entry.technicianName}</div>
            </div>
            <div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">חתימה מפורשת</div>
              <div className="font-medium text-foreground">{entry.signatureName}</div>
            </div>
            <div>
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">סעיפי ליקוי</div>
              <div className="mech-code font-medium text-foreground">{entry.failedItemsCount}</div>
            </div>
          </div>

          {groupedItems.length > 0 ? (
            <div className="space-y-3">
              {groupedItems.map((group) => (
                <div
                  key={group.section}
                  className="overflow-hidden rounded-[var(--radius-dropdown)] border border-border bg-card"
                >
                  <div className="border-b border-border bg-secondary/40 px-3.5 py-2 text-[length:var(--fs-badge)] font-semibold text-foreground">
                    {group.section}
                  </div>
                  <div className="divide-y divide-[var(--border-subtle)]">
                    {group.items.map((item) => {
                      const badgeVariant =
                        item.value === 'pass'
                          ? 'success'
                          : item.value === 'fail'
                            ? 'error'
                            : 'neutral';
                      return (
                        <div
                          key={item.index}
                          className="flex flex-col gap-1.5 px-3.5 py-2.5 sm:flex-row sm:items-start sm:justify-between"
                        >
                          <div className="min-w-0 space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5 text-[length:var(--fs-table)] text-foreground">
                              <span className="mech-code text-[length:var(--fs-badge)] text-muted-foreground">
                                {String(item.index + 1).padStart(2, '0')}
                              </span>
                              <span>{item.label}</span>
                              {item.isMandatory ? <Badge variant="neutral">חובה</Badge> : null}
                              {item.isCritical ? <Badge variant="warning">קריטי</Badge> : null}
                            </div>
                            {item.note ? (
                              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                                הערה: {item.note}
                              </div>
                            ) : null}
                          </div>
                          <Badge variant={badgeVariant} className="w-fit shrink-0">
                            {INSPECTION_ITEM_LABELS[item.value]}
                          </Badge>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <Alert variant="info" title="סיכום ביקורת היסטורי">
              רשומה זו תועדה ללא צילום סעיפים מפורט. פרטי החתימה והתוצאה נשמרו כחלק מההיסטוריה.
            </Alert>
          )}

          {entry.generalNotes ? (
            <div className="rounded-[var(--radius-dropdown)] border border-border bg-card p-3.5 text-[length:var(--fs-secondary)]">
              <div className="text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                הערות כלליות
              </div>
              <p className="mt-1 whitespace-pre-wrap text-foreground">{entry.generalNotes}</p>
            </div>
          ) : null}

          <Separator />

          <Alert variant="info" title="הפרדת אחריות והחזרה לשירות">
            חתימה על ביקורת זו ({entry.inspectionId}) לעולם אינה מחזירה ציוד אוטומטית למצב כשיר
            (active). תוצאת הביקורת נשמרת בנפרד מסטטוס החתימה ומסטטוס הכשירות של הציוד.
          </Alert>
        </div>
      ) : null}
    </DialogLayout>
  );
}
