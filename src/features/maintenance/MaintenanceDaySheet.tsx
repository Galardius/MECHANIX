import * as React from 'react';
import {Building2, ChevronLeft, ClipboardCheck, Mail, Phone, Plus} from 'lucide-react';
import {FREQUENCY_LABELS, HEBREW_MONTH_NAMES} from '@shared/constants/labels';
import {getWeekdayIndexIso} from '@shared/domain/clock';
import {getIsraeliCalendarDay, getSchedulingBlockReason} from '@shared/domain/israelCalendar';
import type {ContactPreview, MaintenanceFrequency, MaintenanceScheduleRecord} from '@shared/types/domain';
import {useMediaQuery} from '@/hooks/useMediaQuery';
import {parsePhoneNumbers, toTelHref} from '@/lib/phoneLinks';
import {Alert} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {
  Sheet,
  SheetBody,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
} from '@/components/ui/sheet';
import {cn} from '@/lib/utils';

const HEBREW_DAY_NAMES_LONG = [
  'יום ראשון',
  'יום שני',
  'יום שלישי',
  'יום רביעי',
  'יום חמישי',
  'יום שישי',
  'שבת',
] as const;

const FREQUENCY_DOT_CLASS: Record<MaintenanceFrequency, string> = {
  monthly: 'bg-[var(--freq-monthly)]',
  quarterly: 'bg-[var(--freq-quarterly)]',
  annual: 'bg-[var(--freq-annual)]',
  exceptional: 'bg-[var(--freq-exceptional)]',
};

function formatHebrewDayHeading(dateIso: string): string {
  const weekday = getWeekdayIndexIso(dateIso);
  const monthIndex = Number(dateIso.slice(5, 7)) - 1;
  const day = Number(dateIso.slice(8, 10));
  const dayName = HEBREW_DAY_NAMES_LONG[weekday] ?? '';
  const monthName = HEBREW_MONTH_NAMES[monthIndex] ?? '';
  return `${dayName}, ${day} ב${monthName}`;
}

export function findVendorContactsForEquipment(
  contacts: readonly ContactPreview[],
  eqId: string,
): readonly ContactPreview[] {
  return contacts.filter(
    (contact) =>
      !contact.isArchived &&
      contact.kind !== 'department' &&
      Boolean(contact.linkedEquipmentIds?.includes(eqId)),
  );
}

export interface MaintenanceDaySheetProps {
  readonly dateIso: string | null;
  readonly onClose: () => void;
  readonly daySchedules: readonly MaintenanceScheduleRecord[];
  readonly weekVendorSchedules: readonly MaintenanceScheduleRecord[];
  readonly contacts: readonly ContactPreview[];
  readonly canCreate: boolean;
  readonly onSelectSchedule: (schedId: string) => void;
  readonly onOpenInspection: (sched: MaintenanceScheduleRecord) => void;
  readonly onRequestCreate: (dateIso: string) => void;
}

interface DayScheduleRowProps {
  readonly sched: MaintenanceScheduleRecord;
  readonly isWeeklyVendor?: boolean;
  readonly vendorContacts: readonly ContactPreview[];
  readonly onSelect: () => void;
  readonly onOpenInspection: () => void;
}

function DayScheduleRow({
  sched,
  isWeeklyVendor = false,
  vendorContacts,
  onSelect,
  onOpenInspection,
}: DayScheduleRowProps) {
  const primaryVendor = vendorContacts[0] ?? null;
  const vendorPhones = primaryVendor ? parsePhoneNumbers(primaryVendor.phone) : [];
  const primaryPhone = vendorPhones[0] ?? null;
  const primaryEmail = primaryVendor?.email?.trim() || null;

  return (
    <div className="space-y-2 py-3">
      <button
        type="button"
        onClick={onSelect}
        className="-mx-2 flex w-[calc(100%+1rem)] cursor-pointer items-center justify-between gap-3 rounded-[var(--radius-btn-sm)] px-2 py-1 text-start transition-colors hover:bg-secondary/40"
      >
        <div className="flex min-w-0 items-center gap-3">
          {isWeeklyVendor || sched.isExternalVendor ? (
            <Building2
              className="h-4 w-4 shrink-0 text-[var(--freq-vendor)]"
              strokeWidth={1.75}
              aria-hidden="true"
            />
          ) : (
            <span
              className={cn('h-2.5 w-2.5 shrink-0 rounded-full', FREQUENCY_DOT_CLASS[sched.frequency])}
              aria-hidden="true"
            />
          )}
          <div className="min-w-0">
            <div className="truncate text-[length:var(--fs-table)] font-semibold text-foreground">
              {sched.eqName}
            </div>
            <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
              {isWeeklyVendor
                ? `גורם חוץ · פריסה שבועית · ${sched.department}`
                : `${FREQUENCY_LABELS[sched.frequency]} · ${sched.department}${
                    sched.isExternalVendor ? ' · גורם חוץ' : ''
                  }`}
            </div>
          </div>
        </div>
        <ChevronLeft
          className="h-4 w-4 shrink-0 text-muted-foreground"
          strokeWidth={1.75}
          aria-hidden="true"
        />
      </button>

      {/* Quick actions row: 1-tap inspection + 1-tap vendor dial/email */}
      <div className="flex flex-wrap items-center gap-1.5 ps-5">
        <Button type="button" variant="secondary" size="xs" onClick={onOpenInspection}>
          <ClipboardCheck className="h-3.5 w-3.5" strokeWidth={1.75} />
          <span>ביצוע ביקורת</span>
        </Button>

        {sched.isExternalVendor && primaryPhone ? (
          <Button asChild variant="outline" size="xs">
            <a
              href={toTelHref(primaryPhone)}
              aria-label={`חיוג אל ${primaryVendor?.name ?? 'ספק'}: ${primaryPhone}`}
            >
              <Phone className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>חיוג</span>
            </a>
          </Button>
        ) : null}

        {sched.isExternalVendor && primaryEmail ? (
          <Button asChild variant="outline" size="xs">
            <a
              href={`mailto:${primaryEmail}`}
              aria-label={`שליחת מייל אל ${primaryVendor?.name ?? 'ספק'}`}
            >
              <Mail className="h-3.5 w-3.5" strokeWidth={1.75} />
              <span>מייל</span>
            </a>
          </Button>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Progressive-disclosure day detail panel:
 * - Desktop (`>= 768px`): slide-over sheet from inline-end (left side in RTL)
 * - Mobile (`< 768px`): bottom sheet with safe-area padding
 */
export function MaintenanceDaySheet({
  dateIso,
  onClose,
  daySchedules,
  weekVendorSchedules,
  contacts,
  canCreate,
  onSelectSchedule,
  onOpenInspection,
  onRequestCreate,
}: MaintenanceDaySheetProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)', true);
  const [blockedWarningState, setBlockedWarningState] = React.useState<{
    readonly dateIso: string;
    readonly message: string;
  } | null>(null);

  if (!dateIso) {
    return null;
  }

  const blockedWarning =
    blockedWarningState?.dateIso === dateIso ? blockedWarningState.message : null;

  const holiday = getIsraeliCalendarDay(dateIso);
  const blockReason = getSchedulingBlockReason(dateIso);
  const weekday = getWeekdayIndexIso(dateIso);
  const isWorkweekDay = weekday >= 0 && weekday <= 4;

  // Deduplicate vendor schedules that already appear directly on this date
  const directIds = new Set(daySchedules.map((s) => s.schedId));
  const extraWeekVendorItems = isWorkweekDay
    ? weekVendorSchedules.filter((s) => !directIds.has(s.schedId))
    : [];

  const hasAnyItem = daySchedules.length > 0 || extraWeekVendorItems.length > 0;

  const handleScheduleClick = () => {
    if (blockReason) {
      setBlockedWarningState({dateIso, message: blockReason});
      return;
    }
    onClose();
    onRequestCreate(dateIso);
  };

  return (
    <Sheet
      open={Boolean(dateIso)}
      onOpenChange={(open) => {
        if (!open) onClose();
      }}
    >
      <SheetContent
        side={isDesktop ? 'end' : 'bottom'}
        size="details"
        className={cn(!isDesktop && 'max-h-[78dvh]')}
      >
        <SheetHeader>
          <div className="flex flex-wrap items-center gap-2">
            <SheetTitle>{formatHebrewDayHeading(dateIso)}</SheetTitle>
            {holiday ? (
              <Badge
                variant={
                  holiday.kind === 'holiday' ? 'error' : holiday.kind === 'fast' ? 'warning' : 'neutral'
                }
              >
                {holiday.name}
              </Badge>
            ) : null}
          </div>
          <SheetDescription className="sr-only">
            פירוט הטיפולים המתוכננים ליום זה.
          </SheetDescription>
        </SheetHeader>

        <SheetBody className="space-y-3">
          {blockedWarning ? (
            <Alert variant="warning" title={`לא ניתן לתאם טיפול — ${blockedWarning}`}>
              בחרו יום עבודה פנוי (א׳–ה׳) כדי לתזמן טיפול שגרתי.
            </Alert>
          ) : null}

          {!hasAnyItem ? (
            <div className="py-8 text-center">
              <div className="text-[length:var(--fs-body)] font-semibold text-foreground">
                {blockReason ?? 'יום פנוי'}
              </div>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border-subtle)]">
              {daySchedules.map((sched) => (
                <DayScheduleRow
                  key={sched.schedId}
                  sched={sched}
                  vendorContacts={
                    sched.isExternalVendor
                      ? findVendorContactsForEquipment(contacts, sched.eqId)
                      : []
                  }
                  onSelect={() => {
                    onClose();
                    onSelectSchedule(sched.schedId);
                  }}
                  onOpenInspection={() => {
                    onClose();
                    onOpenInspection(sched);
                  }}
                />
              ))}

              {extraWeekVendorItems.map((sched) => (
                <DayScheduleRow
                  key={`wk-${sched.schedId}`}
                  sched={sched}
                  isWeeklyVendor
                  vendorContacts={findVendorContactsForEquipment(contacts, sched.eqId)}
                  onSelect={() => {
                    onClose();
                    onSelectSchedule(sched.schedId);
                  }}
                  onOpenInspection={() => {
                    onClose();
                    onOpenInspection(sched);
                  }}
                />
              ))}
            </div>
          )}
        </SheetBody>

        {canCreate ? (
          <SheetFooter className="border-t border-[var(--border-subtle)] p-4">
            <Button type="button" className="w-full" onClick={handleScheduleClick}>
              <Plus className="h-4 w-4" strokeWidth={1.75} />
              <span>תיאום טיפול</span>
            </Button>
          </SheetFooter>
        ) : null}
      </SheetContent>
    </Sheet>
  );
}
