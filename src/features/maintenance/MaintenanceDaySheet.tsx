import * as React from 'react';
import {Building2, ChevronLeft, Plus} from 'lucide-react';
import {FREQUENCY_LABELS, HEBREW_MONTH_NAMES} from '@shared/constants/labels';
import {getWeekdayIndexIso} from '@shared/domain/clock';
import {getIsraeliCalendarDay, getSchedulingBlockReason} from '@shared/domain/israelCalendar';
import type {MaintenanceFrequency, MaintenanceScheduleRecord} from '@shared/types/domain';
import {useMediaQuery} from '@/hooks/useMediaQuery';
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

export interface MaintenanceDaySheetProps {
  readonly dateIso: string | null;
  readonly onClose: () => void;
  readonly daySchedules: readonly MaintenanceScheduleRecord[];
  readonly weekVendorSchedules: readonly MaintenanceScheduleRecord[];
  readonly canCreate: boolean;
  readonly onSelectSchedule: (schedId: string) => void;
  readonly onRequestCreate: (dateIso: string) => void;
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
  canCreate,
  onSelectSchedule,
  onRequestCreate,
}: MaintenanceDaySheetProps) {
  const isDesktop = useMediaQuery('(min-width: 768px)', true);
  const [blockedWarning, setBlockedWarning] = React.useState<string | null>(null);

  React.useEffect(() => {
    setBlockedWarning(null);
  }, [dateIso]);

  if (!dateIso) {
    return null;
  }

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
      setBlockedWarning(blockReason);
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
              <Badge variant={holiday.kind === 'holiday' ? 'error' : holiday.kind === 'fast' ? 'warning' : 'neutral'}>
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
                <button
                  key={sched.schedId}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectSchedule(sched.schedId);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-secondary/40 rounded-[var(--radius-btn-sm)] px-2 -mx-2"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span
                      className={cn(
                        'h-2.5 w-2.5 shrink-0 rounded-full',
                        FREQUENCY_DOT_CLASS[sched.frequency],
                      )}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[length:var(--fs-table)] font-semibold text-foreground">
                        {sched.eqName}
                      </div>
                      <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                        {FREQUENCY_LABELS[sched.frequency]} · {sched.department}
                        {sched.isExternalVendor ? ' · גורם חוץ' : ''}
                      </div>
                    </div>
                  </div>
                  <ChevronLeft
                    className="h-4 w-4 shrink-0 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              ))}

              {extraWeekVendorItems.map((sched) => (
                <button
                  key={`wk-${sched.schedId}`}
                  type="button"
                  onClick={() => {
                    onClose();
                    onSelectSchedule(sched.schedId);
                  }}
                  className="flex w-full cursor-pointer items-center justify-between gap-3 py-3 text-start transition-colors hover:bg-secondary/40 rounded-[var(--radius-btn-sm)] px-2 -mx-2"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <Building2
                      className="h-4 w-4 shrink-0 text-muted-foreground"
                      strokeWidth={1.75}
                      aria-hidden="true"
                    />
                    <div className="min-w-0">
                      <div className="truncate text-[length:var(--fs-table)] font-semibold text-foreground">
                        {sched.eqName}
                      </div>
                      <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                        גורם חוץ · פריסה שבועית · {sched.department}
                      </div>
                    </div>
                  </div>
                  <ChevronLeft
                    className="h-4 w-4 shrink-0 text-muted-foreground"
                    strokeWidth={1.75}
                    aria-hidden="true"
                  />
                </button>
              ))}
            </div>
          )}
        </SheetBody>

        {canCreate ? (
          <SheetFooter>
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
