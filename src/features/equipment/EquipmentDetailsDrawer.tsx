import {Link, useNavigate} from '@tanstack/react-router';
import {
  Archive,
  ArchiveRestore,
  Calendar,
  ClipboardCheck,
  ExternalLink,
  History,
  Layers,
  Pencil,
  QrCode,
} from 'lucide-react';
import {
  INSPECTION_RESULT_LABELS,
  SCHEDULING_POLICY_LABELS,
} from '@shared/constants/labels';
import {formatDisplayDate} from '@shared/domain/clock';
import type {EquipmentRecord} from '@shared/types/domain';
import {
  useCorrectiveActions,
  useMaintenanceSchedules,
  useReturnToServiceLog,
  useSignedInspections,
} from '@/hooks/useMechanixData';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {Button} from '@/components/ui/button';
import {Badge} from '@/components/ui/badge';
import {Separator} from '@/components/ui/separator';
import {Alert} from '@/components/ui/alert';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';
import * as React from 'react';
import {useTheme} from '@/app/providers/ThemeProvider';
import {useMediaQuery} from '@/hooks/useMediaQuery';
import {EquipmentQrLabelDialog} from './EquipmentQrLabelDialog';

export interface EquipmentDetailsDrawerProps {
  readonly equipment: EquipmentRecord | null;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly canManageBaseData?: boolean;
  readonly onEdit?: (equipment: EquipmentRecord) => void;
  readonly onToggleArchive?: (equipment: EquipmentRecord) => void;
  readonly returnSearch?: {
    readonly family?: string;
    readonly q?: string;
    readonly tab?: string;
    readonly category?: string;
    readonly location?: string;
    readonly status?: string;
  };
}

function DetailField({
  label,
  value,
  mono = false,
}: {
  readonly label: string;
  readonly value?: string | number | null;
  readonly mono?: boolean;
}) {
  const display =
    value !== undefined && value !== null && String(value).trim().length > 0
      ? String(value)
      : '—';
  return (
    <div className="space-y-0.5">
      <dt className="text-[length:var(--fs-badge)] text-muted-foreground">{label}</dt>
      <dd className="text-[length:var(--fs-table)] font-medium text-foreground">
        {mono && display !== '—' ? <TechCode>{display}</TechCode> : display}
      </dd>
    </div>
  );
}

export function EquipmentDetailsDrawer({
  equipment,
  open,
  onOpenChange,
  canManageBaseData = false,
  onEdit,
  onToggleArchive,
  returnSearch,
}: EquipmentDetailsDrawerProps) {
  const navigate = useNavigate();
  const isMobile = useMediaQuery('(max-width: 767.98px)');
  const isDrawerActive = open && Boolean(equipment);
  const {data: allSchedules = []} = useMaintenanceSchedules({
    includeArchived: false,
    enabled: isDrawerActive,
  });
  const {data: signedInspections = []} = useSignedInspections({enabled: isDrawerActive});
  const {data: correctiveActions = []} = useCorrectiveActions({enabled: isDrawerActive});
  const {data: rtsLog = []} = useReturnToServiceLog({enabled: isDrawerActive});
  const {preferences, updatePreferences} = useTheme();
  const [qrLabelOpen, setQrLabelOpen] = React.useState(false);
  const lastRecordedEqRef = React.useRef<string | null>(null);

  React.useEffect(() => {
    if (!open || !equipment) {
      lastRecordedEqRef.current = null;
      return;
    }
    if (lastRecordedEqRef.current === equipment.eqId) return;
    lastRecordedEqRef.current = equipment.eqId;
    const current = preferences.recentEquipmentIds;
    if (current[0] === equipment.eqId) return;
    const next = [equipment.eqId, ...current.filter((id) => id !== equipment.eqId)].slice(0, 8);
    updatePreferences({recentEquipmentIds: next});
  }, [open, equipment, preferences.recentEquipmentIds, updatePreferences]);

  if (!equipment) {
    return null;
  }

  const eqSchedules = allSchedules.filter((s) => s.eqId === equipment.eqId);
  const eqInspections = signedInspections.filter((i) => i.eqId === equipment.eqId);
  const eqActions = correctiveActions.filter((a) => a.eqId === equipment.eqId);
  const eqRts = rtsLog.filter((r) => r.eqId === equipment.eqId);

  const locationString = [
    equipment.location.building,
    equipment.location.floor,
    equipment.location.department,
    equipment.location.room,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent side={isMobile ? 'bottom' : 'end'} size="details">
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            <TechCode className="text-[length:var(--fs-secondary)] font-semibold text-[var(--interactive-fg)]">
              {equipment.eqId}
            </TechCode>
            <EquipmentStatusBadge status={equipment.status} />
          </div>
          <SheetTitle className="mt-1">{equipment.name}</SheetTitle>
          <SheetDescription>
            {equipment.family} · {equipment.category}
          </SheetDescription>
        </SheetHeader>

        <SheetBody className="space-y-5">
          {/* Identification Grid */}
          <div>
            <h3 className="mb-3 text-[length:var(--fs-secondary)] font-semibold text-foreground">
              פרטי זיהוי ומיקום
            </h3>
            <dl className="grid grid-cols-2 gap-x-4 gap-y-3.5 rounded-[var(--radius-dropdown)] border border-border bg-secondary/35 p-3.5">
              <DetailField label="מזהה ציוד" value={equipment.eqId} mono />
              <DetailField
                label="סוג רשומה וכמות"
                value={
                  equipment.recordKind === 'group'
                    ? `קבוצה (${equipment.quantity} יחידות)`
                    : `יחידה בודדת (${equipment.quantity})`
                }
              />
              <DetailField label="יצרן" value={equipment.manufacturer} />
              <DetailField label="דגם" value={equipment.model} mono />
              <DetailField label="מספר סידורי" value={equipment.serialNumber} mono />
              <DetailField label="מספר נכס" value={equipment.assetNumber} mono />
              <DetailField label="קוד QR" value={equipment.qrCode} mono />
              <div className="col-span-2">
                <DetailField label="מיקום" value={locationString} />
              </div>
              {equipment.serviceVendor ? (
                <DetailField label="ספק שירות" value={equipment.serviceVendor} />
              ) : null}
              {equipment.technicalSpec ? (
                <DetailField label="נפח / מפרט טכני" value={equipment.technicalSpec} />
              ) : null}
              {equipment.coverageStatus ? (
                <div className="col-span-2">
                  <DetailField label="כיסוי תחזוקתי" value={equipment.coverageStatus} />
                </div>
              ) : null}
              {equipment.maintenancePolicy ? (
                <div className="col-span-2">
                  <DetailField label="מדיניות תחזוקה" value={equipment.maintenancePolicy} />
                </div>
              ) : null}
              {equipment.notes ? (
                <div className="col-span-2">
                  <DetailField label="הערות והחרגות" value={equipment.notes} />
                </div>
              ) : null}
            </dl>
          </div>

          <Separator />

          {/* Maintenance Schedule Associations (supports multiple schedules per equipment) */}
          <div className="space-y-2.5">
            <div className="flex items-center justify-between gap-2">
              <h3 className="flex items-center gap-1.5 text-[length:var(--fs-secondary)] font-semibold text-foreground">
                <Calendar className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
                <span>תוכניות תחזוקה משויכות ({eqSchedules.length})</span>
              </h3>
              <Button asChild variant="ghost" size="xs">
                <Link to="/maintenance" onClick={() => onOpenChange(false)}>
                  לוח טיפולים
                </Link>
              </Button>
            </div>

            {eqSchedules.length === 0 ? (
              <Alert variant="info" title="ציוד ללא תזמון מתוכנן">
                {equipment.unscheduledReason ?? 'לא הוגדר תזמון מתוכנן לפריט זה.'}
              </Alert>
            ) : (
              <div className="space-y-2">
                {eqSchedules.map((sched) => (
                  <div
                    key={sched.schedId}
                    className="space-y-1.5 rounded-[var(--radius-dropdown)] border border-border bg-card p-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-1.5">
                      <span className="text-[length:var(--fs-table)] font-medium text-foreground">
                        {sched.title}
                      </span>
                      <TechCode className="text-[length:var(--fs-badge)] text-muted-foreground">
                        {sched.schedId}
                      </TechCode>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <FrequencyBadge frequency={sched.frequency} />
                      {sched.isExternalVendor ? (
                        <ExternalVendorBadge />
                      ) : (
                        <Badge variant="neutral">צוות פנימי</Badge>
                      )}
                      <Badge variant="outline">{SCHEDULING_POLICY_LABELS[sched.policy]}</Badge>
                    </div>
                    <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                      יעד הבא:{' '}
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

            {equipment.status === 'down' ? (
              <Alert variant="error" title="ציוד מושבת — החזרה לשירות מבוקרת">
                חתימה על ביקורת אינה מחזירה ציוד לכשירות. החזרה ממצב מושבת מחייבת אישור מנהל תחום
                או מנהל מערכת בצירוף נימוק.
              </Alert>
            ) : null}
          </div>

          <Separator />

          {/* Operational History Snapshot */}
          <div className="space-y-2">
            <h3 className="flex items-center gap-1.5 text-[length:var(--fs-secondary)] font-semibold text-foreground">
              <History className="h-4 w-4 text-[var(--interactive-fg)]" strokeWidth={1.75} />
              <span>היסטוריה תפעולית</span>
            </h3>
            <div className="grid grid-cols-3 gap-2 text-center">
              <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/35 p-2">
                <div className="text-[length:var(--fs-table)] font-semibold text-foreground">
                  <TechCode>{eqInspections.length}</TechCode>
                </div>
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">ביקורות</div>
              </div>
              <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/35 p-2">
                <div className="text-[length:var(--fs-table)] font-semibold text-foreground">
                  <TechCode>{eqActions.length}</TechCode>
                </div>
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">פעולות מתקנות</div>
              </div>
              <div className="rounded-[var(--radius-nav)] border border-border bg-secondary/35 p-2">
                <div className="text-[length:var(--fs-table)] font-semibold text-foreground">
                  <TechCode>{eqRts.length}</TechCode>
                </div>
                <div className="text-[length:var(--fs-badge)] text-muted-foreground">החזרות לשירות</div>
              </div>
            </div>
            {eqInspections[0] ? (
              <div className="rounded-[var(--radius-nav)] border border-border bg-card px-3 py-2 text-[length:var(--fs-badge)] text-muted-foreground">
                ביקורת אחרונה: <TechCode>{formatDisplayDate(eqInspections[0].inspectionDate)}</TechCode>{' '}
                · {INSPECTION_RESULT_LABELS[eqInspections[0].result]}
              </div>
            ) : null}
          </div>
        </SheetBody>

        <SheetFooter className="flex-wrap justify-between gap-2">
          <div className="flex flex-wrap items-center gap-2">
            {canManageBaseData && onEdit ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => onEdit(equipment)}
              >
                <Pencil className="h-4 w-4" strokeWidth={1.75} />
                <span>עריכה</span>
              </Button>
            ) : null}
            {canManageBaseData && onToggleArchive ? (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => onToggleArchive(equipment)}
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
            ) : null}
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => setQrLabelOpen(true)}
            >
              <QrCode className="h-4 w-4" strokeWidth={1.75} />
              <span>תווית QR</span>
            </Button>

            <Button
              type="button"
              variant="secondary"
              size="sm"
              disabled={equipment.status === 'archived'}
              onClick={() => {
                onOpenChange(false);
                void navigate({
                  to: '/inspections',
                  search: {eqId: equipment.eqId},
                });
              }}
            >
              <ClipboardCheck className="h-4 w-4" strokeWidth={1.75} />
              <span>פתיחת ביקורת</span>
            </Button>

            <Button asChild size="sm">
              <Link
                to="/equipment/$id"
                params={{id: equipment.eqId}}
                search={returnSearch}
                onClick={() => onOpenChange(false)}
              >
                {equipment.recordKind === 'group' ? (
                  <Layers className="h-4 w-4" strokeWidth={1.75} />
                ) : (
                  <ExternalLink className="h-4 w-4" strokeWidth={1.75} />
                )}
                <span>פתיחת כרטיס מלא</span>
              </Link>
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
      <EquipmentQrLabelDialog
        equipment={equipment}
        open={qrLabelOpen}
        onOpenChange={setQrLabelOpen}
      />
    </Sheet>
  );
}
