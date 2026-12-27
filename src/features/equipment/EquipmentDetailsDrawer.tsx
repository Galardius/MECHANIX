import * as React from 'react';
import {Link, useNavigate} from '@tanstack/react-router';
import {ClipboardCheck, ExternalLink, Info, Layers} from 'lucide-react';
import {formatDisplayDate} from '@shared/domain/clock';
import type {EquipmentRecord} from '@shared/types/domain';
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
import {Separator} from '@/components/ui/separator';
import {Alert} from '@/components/ui/alert';
import {
  EquipmentStatusBadge,
  ExternalVendorBadge,
  FrequencyBadge,
  TechCode,
} from '@/components/common/StatusIndicators';

export interface EquipmentDetailsDrawerProps {
  readonly equipment: EquipmentRecord | null;
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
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
  const display = value !== undefined && value !== null && String(value).trim().length > 0 ? String(value) : '—';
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
  returnSearch,
}: EquipmentDetailsDrawerProps) {
  const navigate = useNavigate();
  const [isMobile, setIsMobile] = React.useState(false);

  React.useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') return;
    const mq = window.matchMedia('(max-width: 767.98px)');
    const update = () => setIsMobile(mq.matches);
    update();
    mq.addEventListener('change', update);
    return () => mq.removeEventListener('change', update);
  }, []);

  if (!equipment) {
    return null;
  }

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
          {/* Identification Grid — no fabricated data, missing fields show — */}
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
              {equipment.assetNumber && <DetailField label="מספר נכס" value={equipment.assetNumber} mono />}
              <DetailField label="קוד QR" value={equipment.qrCode} mono />
              <div className="col-span-2">
                <DetailField label="מיקום" value={locationString} />
              </div>
            </dl>
          </div>

          <Separator />

          {/* Maintenance Schedule Summary (independent from operational status) */}
          <div className="space-y-2.5">
            <h3 className="text-[length:var(--fs-secondary)] font-semibold text-foreground">
              תוכנית טיפולים
            </h3>
            {equipment.isUnscheduled ? (
              <Alert variant="info" title="ציוד ללא תזמון מתוכנן">
                {equipment.unscheduledReason ?? 'לא הוגדר תזמון מתוכנן לפריט זה.'}
              </Alert>
            ) : equipment.scheduleSummary ? (
              <div className="space-y-2 rounded-[var(--radius-dropdown)] border border-border bg-card p-3.5">
                <div className="flex flex-wrap items-center gap-2">
                  <FrequencyBadge frequency={equipment.scheduleSummary.frequency} />
                  {equipment.scheduleSummary.isExternalVendor ? <ExternalVendorBadge /> : null}
                  {equipment.scheduleSummary.schedId ? (
                    <TechCode className="text-[length:var(--fs-badge)] text-muted-foreground">
                      {equipment.scheduleSummary.schedId}
                    </TechCode>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-[length:var(--fs-secondary)] text-muted-foreground">
                  <span>
                    מדיניות:{' '}
                    {equipment.scheduleSummary.policy === 'fixed_calendar'
                      ? 'לוח שנה קבוע (Fixed Calendar)'
                      : 'תזמון צף (Floating)'}
                  </span>
                  {equipment.scheduleSummary.nextDueIso ? (
                    <span>
                      יעד הבא:{' '}
                      <TechCode className="font-medium text-foreground">
                        {formatDisplayDate(equipment.scheduleSummary.nextDueIso)}
                      </TechCode>
                    </span>
                  ) : null}
                </div>
              </div>
            ) : (
              <p className="mech-secondary text-muted-foreground">אין מידע תזמון זמין.</p>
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

          {equipment.isSyntheticDemo ? (
            <div className="flex items-center gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
              <Info className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
              <span>רשומת הדגמה סינתטית לצורכי אישור עיצוב ותצוגת קבוצה/שדות טכניים.</span>
            </div>
          ) : null}
        </SheetBody>

        <SheetFooter className="justify-between">
          <Button
            type="button"
            variant="secondary"
            onClick={() => {
              onOpenChange(false);
              void navigate({
                to: '/inspections',
                search: {eqId: equipment.eqId},
              });
            }}
          >
            <ClipboardCheck className="h-[18px] w-[18px]" strokeWidth={1.75} />
            <span>ביקורת לדוגמה</span>
          </Button>

          <Button asChild>
            <Link
              to="/equipment/$id"
              params={{id: equipment.eqId}}
              search={returnSearch}
              onClick={() => onOpenChange(false)}
            >
              {equipment.recordKind === 'group' ? (
                <Layers className="h-[18px] w-[18px]" strokeWidth={1.75} />
              ) : (
                <ExternalLink className="h-[18px] w-[18px]" strokeWidth={1.75} />
              )}
              <span>פתיחת כרטיס מלא</span>
            </Link>
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
