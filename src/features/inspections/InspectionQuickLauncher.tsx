import * as React from 'react';
import {
  ChevronLeft,
  ClipboardCheck,
  RotateCcw,
  ScanLine,
  Search,
} from 'lucide-react';
import {formatDisplayDate} from '@shared/domain/clock';
import type {EquipmentRecord, InspectionTemplate} from '@shared/types/domain';
import type {InspectionDraftSnapshot} from '@/services/demoInspectionDraftRepository';
import {useMediaQuery} from '@/hooks/useMediaQuery';
import {TechCode} from '@/components/common/StatusIndicators';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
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

export interface InspectionQuickLauncherProps {
  readonly open: boolean;
  readonly onOpenChange: (open: boolean) => void;
  readonly templates: readonly InspectionTemplate[];
  readonly equipmentList: readonly EquipmentRecord[];
  readonly savedDrafts: readonly InspectionDraftSnapshot[];
  readonly initialTemplateId: string;
  readonly initialEqId: string;
  readonly onStartWizard: (templateId: string, eqId: string) => void;
  readonly onResumeDraft: (draft: InspectionDraftSnapshot) => void;
  readonly onOpenQrScanner: () => void;
}

function getTemplateAccentBar(template: InspectionTemplate): string {
  const title = template.title;
  if (title.includes('שנתי') || title.includes('שנתית')) return 'bg-[var(--freq-annual)]';
  if (title.includes('רבעונ') || title.includes('תלת')) return 'bg-[var(--freq-quarterly)]';
  if (title.includes('חודשי') || title.includes('חודשית')) return 'bg-[var(--freq-monthly)]';
  if (template.model === 'fleet_round') return 'bg-[var(--freq-quarterly)]';
  return 'bg-[var(--freq-monthly)]';
}

function getTemplateModelLabel(template: InspectionTemplate): string {
  if (template.equipmentFamily?.trim()) return template.equipmentFamily;
  if (template.model === 'fleet_round') return 'סבב קבוצה';
  return 'ציוד יחיד';
}

export function InspectionQuickLauncher({
  open,
  onOpenChange,
  templates,
  equipmentList,
  savedDrafts,
  initialTemplateId,
  initialEqId,
  onStartWizard,
  onResumeDraft,
  onOpenQrScanner,
}: InspectionQuickLauncherProps) {
  const isMobile = useMediaQuery('(max-width: 639px)');
  const [templateOverride, setTemplateOverride] = React.useState<string | null>(null);
  const [eqOverride, setEqOverride] = React.useState<string | null>(null);
  const [equipmentQuery, setEquipmentQuery] = React.useState('');

  const selectedTemplateId =
    templateOverride ?? (initialTemplateId || templates[0]?.templateId || '');
  const selectedEqId = eqOverride ?? initialEqId;

  const setSelectedTemplateId = setTemplateOverride;
  const setSelectedEqId = setEqOverride;

  const handleSheetOpenChange = (nextOpen: boolean) => {
    if (!nextOpen) {
      setTemplateOverride(null);
      setEqOverride(null);
      setEquipmentQuery('');
    }
    onOpenChange(nextOpen);
  };

  const activeEquipment = React.useMemo(
    () => equipmentList.filter((eq) => eq.status !== 'archived'),
    [equipmentList],
  );

  const filteredEquipment = React.useMemo(() => {
    const q = equipmentQuery.trim().toLowerCase();
    if (!q) return activeEquipment;
    return activeEquipment.filter((eq) =>
      [eq.name, eq.eqId, eq.serialNumber ?? '', eq.location.department, eq.location.building]
        .join(' ')
        .toLowerCase()
        .includes(q),
    );
  }, [activeEquipment, equipmentQuery]);

  const canStart = Boolean(selectedTemplateId && selectedEqId);

  return (
    <Sheet open={open} onOpenChange={handleSheetOpenChange}>
      <SheetContent
        side={isMobile ? 'bottom' : 'end'}
        className={cn(
          'flex flex-col',
          isMobile ? 'max-h-[92svh] rounded-t-[20px]' : 'w-full sm:max-w-lg',
        )}
      >
        <SheetHeader className="border-b border-border pb-3">
          {isMobile ? (
            <div
              className="mx-auto mb-1 h-1.5 w-10 rounded-full bg-border"
              aria-hidden="true"
            />
          ) : null}
          <SheetTitle className="flex items-center gap-2">
            <ClipboardCheck className="h-5 w-5 text-[var(--interactive-fg)]" strokeWidth={1.75} />
            <span>פתיחת ביקורת מהירה</span>
          </SheetTitle>
          <SheetDescription>
            בחרו סוג ביקורת ומכשיר, או המשיכו טיוטה פתוחה לביצוע שלב־אחר־שלב.
          </SheetDescription>
        </SheetHeader>

        <SheetBody className="flex-1 space-y-5 overflow-y-auto py-4">
          {/* Active Drafts Shortcut */}
          {savedDrafts.length > 0 ? (
            <section className="space-y-2" aria-label="טיוטות פעילות">
              <div className="text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                המשך טיוטה פתוחה ({savedDrafts.length})
              </div>
              <div className="space-y-1.5">
                {savedDrafts.slice(0, 3).map((draft) => {
                  const matchedEq = equipmentList.find((e) => e.eqId === draft.eqId);
                  const matchedTpl = templates.find((t) => t.templateId === draft.templateId);
                  return (
                    <button
                      key={draft.draftKey}
                      type="button"
                      onClick={() => {
                        onOpenChange(false);
                        onResumeDraft(draft);
                      }}
                      className="flex min-h-[52px] w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-btn-sm)] border border-[var(--interactive-fg)]/35 bg-accent/25 px-3 py-2 text-start transition-colors hover:bg-accent/45"
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[length:var(--fs-table)] font-semibold text-foreground">
                          {matchedEq?.name || draft.eqId || 'ללא ציוד משויך'}
                        </div>
                        <div className="truncate text-[length:var(--fs-badge)] text-muted-foreground">
                          {matchedTpl?.title ?? draft.templateId} ·{' '}
                          <TechCode>{formatDisplayDate(draft.inspectionDate)}</TechCode>
                        </div>
                      </div>
                      <span className="inline-flex shrink-0 items-center gap-1 text-[length:var(--fs-badge)] font-semibold text-[var(--interactive-fg)]">
                        <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                        <span>המשך</span>
                      </span>
                    </button>
                  );
                })}
              </div>
            </section>
          ) : null}

          {/* Step 1: Select Template / Inspection Type */}
          <section className="space-y-2" aria-label="בחירת סוג ביקורת">
            <div className="text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
              1. בחירת סוג ביקורת / תבנית
            </div>
            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
              {templates.map((tpl) => {
                const isSelected = selectedTemplateId === tpl.templateId;
                return (
                  <button
                    key={tpl.templateId}
                    type="button"
                    aria-pressed={isSelected}
                    onClick={() => setSelectedTemplateId(tpl.templateId)}
                    className={cn(
                      'relative flex min-h-[56px] cursor-pointer flex-col justify-between overflow-hidden rounded-[var(--radius-btn-sm)] border px-3 py-2.5 text-start transition-colors',
                      isSelected
                        ? 'border-[var(--interactive-fg)] bg-accent/35 text-foreground'
                        : 'border-border bg-card text-foreground hover:bg-secondary/45',
                    )}
                  >
                    <span
                      className={cn('h-1 w-full absolute inset-x-0 top-0', getTemplateAccentBar(tpl))}
                      aria-hidden="true"
                    />
                    <span className="pt-1 text-[length:var(--fs-table)] font-semibold leading-snug">
                      {tpl.title}
                    </span>
                    <span className="mt-1 text-[length:var(--fs-badge)] text-muted-foreground">
                      {getTemplateModelLabel(tpl)} · {tpl.items.length} סעיפים
                    </span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Step 2: Select Equipment or QR Scan */}
          <section className="space-y-2" aria-label="בחירת מכשיר">
            <div className="flex items-center justify-between gap-2">
              <div className="text-[length:var(--fs-badge)] font-semibold text-muted-foreground">
                2. בחירת מכשיר לביקורת
              </div>
              <Button
                type="button"
                variant="secondary"
                size="xs"
                onClick={() => {
                  onOpenChange(false);
                  onOpenQrScanner();
                }}
              >
                <ScanLine className="h-3.5 w-3.5" strokeWidth={1.75} />
                <span>סריקת QR</span>
              </Button>
            </div>

            <div className="relative">
              <Search
                className="pointer-events-none absolute start-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
                strokeWidth={1.75}
                aria-hidden="true"
              />
              <Input
                value={equipmentQuery}
                onChange={(e) => setEquipmentQuery(e.target.value)}
                placeholder="חיפוש שם, קוד ציוד, מחלקה או סידורי..."
                aria-label="חיפוש מכשיר לפתיחת ביקורת"
                className="ps-9"
              />
            </div>

            <div className="max-h-[240px] space-y-1 overflow-y-auto rounded-[var(--radius-btn-sm)] border border-border bg-card p-1.5">
              {filteredEquipment.length === 0 ? (
                <div className="px-3 py-6 text-center text-[length:var(--fs-secondary)] text-muted-foreground">
                  לא נמצא ציוד תואם לחיפוש.
                </div>
              ) : (
                filteredEquipment.map((eq) => {
                  const isSelected = selectedEqId === eq.eqId;
                  return (
                    <button
                      key={eq.eqId}
                      type="button"
                      aria-pressed={isSelected}
                      onClick={() => setSelectedEqId(eq.eqId)}
                      className={cn(
                        'flex min-h-[48px] w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-btn-sm)] px-3 py-2 text-start transition-colors',
                        isSelected
                          ? 'bg-primary text-primary-foreground'
                          : 'text-foreground hover:bg-secondary/55',
                      )}
                    >
                      <div className="min-w-0">
                        <div className="truncate text-[length:var(--fs-table)] font-semibold">
                          {eq.name}
                        </div>
                        <div
                          className={cn(
                            'truncate text-[length:var(--fs-badge)]',
                            isSelected ? 'text-primary-foreground/85' : 'text-muted-foreground',
                          )}
                        >
                          <TechCode>{eq.eqId}</TechCode> · {eq.location.department}
                        </div>
                      </div>
                      <ChevronLeft className="h-4 w-4 shrink-0 opacity-75" strokeWidth={1.75} />
                    </button>
                  );
                })
              )}
            </div>
          </section>
        </SheetBody>

        <SheetFooter className="border-t border-border pt-3">
          <div className="flex w-full items-center gap-2">
            <Button
              type="button"
              variant="secondary"
              className="min-h-[44px]"
              onClick={() => onOpenChange(false)}
            >
              ביטול
            </Button>
            <Button
              type="button"
              className="min-h-[44px] flex-1"
              disabled={!canStart}
              onClick={() => {
                if (!canStart) return;
                onOpenChange(false);
                onStartWizard(selectedTemplateId, selectedEqId);
              }}
            >
              <ClipboardCheck className="h-4 w-4" strokeWidth={1.75} />
              <span>התחל ביקורת</span>
            </Button>
          </div>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  );
}
