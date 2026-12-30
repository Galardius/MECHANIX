import * as React from 'react';
import * as RadioGroupPrimitive from '@radix-ui/react-radio-group';
import {
  AlertTriangle,
  CheckCircle2,
  RotateCcw,
  Save,
  XCircle,
} from 'lucide-react';
import {formatDisplayDate} from '@shared/domain/clock';
import {INSPECTION_RESULT_LABELS, SIGNATURE_STATUS_LABELS} from '@shared/constants/labels';
import type {InspectionValidationSummary} from '@shared/domain/inspectionRules';
import type {
  EquipmentRecord,
  InspectionItemValue,
  InspectionTemplate,
} from '@shared/types/domain';
import type {InspectionDraftSnapshot} from '@/services/demoInspectionDraftRepository';
import {Stepper, type StepperStepItem} from '@/components/common/Stepper';
import {ProgressBar} from '@/components/common/OperationalGauges';
import {TechCode} from '@/components/common/StatusIndicators';
import {Alert} from '@/components/ui/alert';
import {Badge} from '@/components/ui/badge';
import {Button} from '@/components/ui/button';
import {Input} from '@/components/ui/input';
import {cn} from '@/lib/utils';
import {SignaturePad} from './SignaturePad';

export interface WizardItemAnswer {
  readonly index: number;
  readonly value: InspectionItemValue;
  readonly note: string;
}

export interface InspectionStepWizardProps {
  readonly equipmentList: readonly EquipmentRecord[];
  readonly templates: readonly InspectionTemplate[];
  readonly savedDrafts: readonly InspectionDraftSnapshot[];
  readonly template: InspectionTemplate;
  readonly equipment: EquipmentRecord | null;
  readonly inspectionDate: string;
  readonly answers: readonly WizardItemAnswer[];
  readonly evaluation: InspectionValidationSummary | null;
  readonly signatureName: string;
  readonly signatureDataUrl: string | null;
  readonly signatureError?: string;
  readonly isSigned: boolean;
  readonly onSelectEquipment: (eqId: string) => void;
  readonly onSelectTemplate: (templateId: string) => void;
  readonly onChangeInspectionDate: (dateIso: string) => void;
  readonly onResumeDraft: (draft: InspectionDraftSnapshot) => void;
  readonly onChangeItemValue: (idx: number, itemIndex: number, value: InspectionItemValue) => void;
  readonly onChangeItemNote: (idx: number, note: string) => void;
  readonly onChangeSignatureName: (value: string) => void;
  readonly onChangeSignatureDataUrl: (value: string | null) => void;
  readonly onSaveDraft: () => void;
  readonly onSubmit: () => void;
}

type FrequencyKey = 'monthly' | 'quarterly' | 'annual';

const FREQUENCY_OPTIONS: readonly {
  readonly key: FrequencyKey;
  readonly label: string;
  readonly barClass: string;
  readonly activeClass: string;
}[] = [
  {
    key: 'monthly',
    label: 'חודשי',
    barClass: 'bg-[var(--freq-monthly)]',
    activeClass:
      'border-[var(--freq-monthly-border)] bg-[var(--freq-monthly-bg)] text-[var(--freq-monthly-fg)]',
  },
  {
    key: 'quarterly',
    label: 'תלת־חודשי',
    barClass: 'bg-[var(--freq-quarterly)]',
    activeClass:
      'border-[var(--freq-quarterly-border)] bg-[var(--freq-quarterly-bg)] text-[var(--freq-quarterly-fg)]',
  },
  {
    key: 'annual',
    label: 'שנתי',
    barClass: 'bg-[var(--freq-annual)]',
    activeClass:
      'border-[var(--freq-annual-border)] bg-[var(--freq-annual-bg)] text-[var(--freq-annual-fg)]',
  },
];

const CHOICES: readonly {
  readonly value: Exclude<InspectionItemValue, ''>;
  readonly label: string;
  readonly icon: React.ComponentType<{className?: string; strokeWidth?: number}>;
  readonly activeClass: string;
}[] = [
  {
    value: 'pass',
    label: 'תקין',
    icon: CheckCircle2,
    activeClass:
      'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
  },
  {
    value: 'fail',
    label: 'ליקוי',
    icon: XCircle,
    activeClass:
      'border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]',
  },
  {
    value: 'na',
    label: 'לא רלוונטי',
    icon: AlertTriangle,
    activeClass:
      'border-[var(--status-archived-border)] bg-[var(--status-archived-bg)] text-[var(--status-archived-fg)]',
  },
];

function inferTemplateFrequency(template: InspectionTemplate): FrequencyKey {
  const title = template.title;
  if (title.includes('שנתי') || title.includes('שנתית')) return 'annual';
  if (title.includes('רבעונ') || title.includes('תלת')) return 'quarterly';
  if (title.includes('חודשי') || title.includes('חודשית')) return 'monthly';
  return template.model === 'fleet_round' ? 'quarterly' : 'monthly';
}

export function InspectionStepWizard({
  equipmentList,
  templates,
  savedDrafts,
  template,
  equipment,
  inspectionDate,
  answers,
  evaluation,
  signatureName,
  signatureDataUrl,
  signatureError,
  isSigned,
  onSelectEquipment,
  onSelectTemplate,
  onChangeInspectionDate,
  onResumeDraft,
  onChangeItemValue,
  onChangeItemNote,
  onChangeSignatureName,
  onChangeSignatureDataUrl,
  onSaveDraft,
  onSubmit,
}: InspectionStepWizardProps) {
  const [currentStep, setCurrentStep] = React.useState<number>(() => (equipment ? 2 : 1));
  const [selectedFreq, setSelectedFreq] = React.useState<FrequencyKey | null>(() =>
    equipment ? inferTemplateFrequency(template) : null,
  );

  const activeEquipment = React.useMemo(
    () =>
      equipmentList
        .filter((eq) => eq.status !== 'archived')
        .sort((a, b) => a.name.localeCompare(b.name, 'he')),
    [equipmentList],
  );

  const matchingTemplates = React.useMemo(() => {
    if (!selectedFreq) return [];
    const exact = templates.filter((tpl) => inferTemplateFrequency(tpl) === selectedFreq);
    return exact.length > 0 ? exact : templates;
  }, [templates, selectedFreq]);

  const counts = React.useMemo(() => {
    let pass = 0;
    let fail = 0;
    let na = 0;
    for (const ans of answers) {
      if (ans.value === 'pass') pass += 1;
      else if (ans.value === 'fail') fail += 1;
      else if (ans.value === 'na') na += 1;
    }
    const total = template.items.length;
    const answered = pass + fail + na;
    const percent = total > 0 ? Math.round((answered / total) * 100) : 0;
    return {pass, fail, na, total, answered, percent};
  }, [answers, template.items.length]);

  const step1Complete = Boolean(equipment);
  const step2Complete = step1Complete && Boolean(selectedFreq);
  const step3Complete = step2Complete && Boolean(evaluation?.canComplete);

  const steps: readonly StepperStepItem[] = [
    {id: 'equipment', label: 'בחירת ציוד', completed: step1Complete, unlocked: true},
    {id: 'type', label: 'סוג ביקורת', completed: step2Complete, unlocked: step1Complete},
    {id: 'checklist', label: 'צ׳קליסט', completed: step3Complete, unlocked: step2Complete},
    {id: 'signature', label: 'סיכום וחתימה', completed: isSigned, unlocked: step3Complete},
  ];

  const canGoNext =
    currentStep === 1
      ? step1Complete
      : currentStep === 2
        ? Boolean(selectedFreq)
        : currentStep === 3
          ? Boolean(evaluation?.canComplete)
          : false;

  const blockedHint =
    currentStep === 1 && !step1Complete
      ? 'בחרו מכשיר מהרשימה כדי להמשיך.'
      : currentStep === 2 && !selectedFreq
        ? 'בחרו תדירות ביקורת כדי להמשיך.'
        : currentStep === 3 && !evaluation?.canComplete
          ? evaluation?.blockingReasons[0] ?? 'יש להשלים את סעיפי החובה לפני חתימה.'
          : undefined;

  const handleStepChange = (nextStep: number) => {
    if (nextStep === 4 && !step3Complete) return;
    setCurrentStep(nextStep);
  };

  const handleEquipmentSelect = (eqId: string) => {
    if (!eqId) return;
    onSelectEquipment(eqId);
    setCurrentStep(2);
  };

  const handlePickFrequency = (freq: FrequencyKey) => {
    setSelectedFreq(freq);
    const exact = templates.filter((tpl) => inferTemplateFrequency(tpl) === freq);
    const targetList = exact.length > 0 ? exact : templates;
    const target = targetList[0];
    if (target) {
      onSelectTemplate(target.templateId);
      // If only one template matches this frequency, advance immediately
      if (targetList.length === 1) {
        setCurrentStep(3);
      }
    }
  };

  const handlePickTemplate = (templateId: string) => {
    onSelectTemplate(templateId);
    setCurrentStep(3);
  };

  return (
    <Stepper
      steps={steps}
      currentStep={currentStep}
      onStepChange={handleStepChange}
      canGoNext={canGoNext}
      blockedHint={blockedHint}
      nextLabel={currentStep === 3 ? 'לחתימה' : 'המשך'}
      completeLabel="סיום וחתימה"
      completeDisabled={!step3Complete || !signatureName.trim()}
      onComplete={onSubmit}
      footerExtra={
        currentStep >= 3 ? (
          <Button
            type="button"
            variant="ghost"
            className="min-h-[44px]"
            onClick={onSaveDraft}
          >
            <Save className="h-4 w-4" strokeWidth={1.75} />
            <span>טיוטה</span>
          </Button>
        ) : null
      }
    >
      {/* STEP 1: Single-tap Equipment Select (zero search, zero QR, zero long scrolling) */}
      {currentStep === 1 ? (
        <div className="space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="stepper-eq-select"
              className="block text-[length:var(--fs-table)] font-semibold text-foreground"
            >
              בחירת ציוד
            </label>
            <select
              id="stepper-eq-select"
              value={equipment?.eqId ?? ''}
              onChange={(e) => handleEquipmentSelect(e.target.value)}
              className="mech-field min-h-[48px] w-full px-3 text-[length:var(--fs-body)]"
            >
              <option value="">לחצו לבחירת מכשיר...</option>
              {activeEquipment.map((eq) => (
                <option key={eq.eqId} value={eq.eqId}>
                  {eq.name} ({eq.eqId}) — {eq.location.department}
                </option>
              ))}
            </select>
          </div>

          {savedDrafts.length > 0 ? (
            <div className="space-y-1.5 border-t border-border pt-3">
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">
                טיוטות פתוחות
              </div>
              {savedDrafts.slice(0, 2).map((draft) => {
                const matchedEq = equipmentList.find((e) => e.eqId === draft.eqId);
                return (
                  <button
                    key={draft.draftKey}
                    type="button"
                    onClick={() => {
                      const tpl = templates.find((t) => t.templateId === draft.templateId);
                      if (tpl) setSelectedFreq(inferTemplateFrequency(tpl));
                      onResumeDraft(draft);
                      setCurrentStep(3);
                    }}
                    className="flex min-h-[44px] w-full cursor-pointer items-center justify-between gap-2 rounded-[var(--radius-btn-sm)] bg-secondary/45 px-3 py-2 text-start text-[length:var(--fs-table)] transition-colors hover:bg-secondary/75"
                  >
                    <span className="min-w-0 truncate font-medium text-foreground">
                      {matchedEq?.name || draft.eqId || 'טיוטה'}
                    </span>
                    <span className="inline-flex shrink-0 items-center gap-1 text-[length:var(--fs-badge)] font-semibold text-[var(--interactive-fg)]">
                      <RotateCcw className="h-3.5 w-3.5" strokeWidth={1.75} />
                      <span>המשך</span>
                    </span>
                  </button>
                );
              })}
            </div>
          ) : null}
        </div>
      ) : null}

      {/* STEP 2: Frequency Selection (חודשי / תלת־חודשי / שנתי) */}
      {currentStep === 2 ? (
        <div className="space-y-4">
          {equipment ? (
            <div className="text-[length:var(--fs-badge)] text-muted-foreground">
              {equipment.name} · <TechCode>{equipment.eqId}</TechCode>
            </div>
          ) : null}

          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
            {FREQUENCY_OPTIONS.map((opt) => {
              const isSelected = selectedFreq === opt.key;
              return (
                <button
                  key={opt.key}
                  type="button"
                  aria-pressed={isSelected}
                  onClick={() => handlePickFrequency(opt.key)}
                  className={cn(
                    'relative flex min-h-[60px] cursor-pointer items-center justify-center overflow-hidden rounded-[var(--radius-btn-sm)] border px-4 py-3 text-[length:var(--fs-body)] font-semibold transition-colors',
                    isSelected
                      ? opt.activeClass
                      : 'border-border bg-card text-foreground hover:bg-secondary/40',
                  )}
                >
                  <span
                    className={cn('absolute inset-x-0 top-0 h-1', opt.barClass)}
                    aria-hidden="true"
                  />
                  <span>{opt.label}</span>
                </button>
              );
            })}
          </div>

          {selectedFreq && matchingTemplates.length > 1 ? (
            <div className="space-y-1.5 border-t border-border pt-3">
              <div className="text-[length:var(--fs-badge)] text-muted-foreground">בחירת טופס</div>
              <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                {matchingTemplates.map((tpl) => {
                  const isActive = tpl.templateId === template.templateId;
                  return (
                    <button
                      key={tpl.templateId}
                      type="button"
                      aria-pressed={isActive}
                      onClick={() => handlePickTemplate(tpl.templateId)}
                      className={cn(
                        'min-h-[48px] cursor-pointer rounded-[var(--radius-btn-sm)] border px-3 py-2 text-start text-[length:var(--fs-table)] font-medium transition-colors',
                        isActive
                          ? 'border-primary bg-primary/10 text-foreground'
                          : 'border-border bg-card text-foreground hover:bg-secondary/40',
                      )}
                    >
                      {tpl.title}
                    </button>
                  );
                })}
              </div>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* STEP 3: Clean Minimal Checklist (literal label: צ׳קליסט) */}
      {currentStep === 3 ? (
        <div className="space-y-3">
          <div className="flex items-center justify-between gap-2 text-[length:var(--fs-badge)] text-muted-foreground">
            <span className="truncate font-medium text-foreground">
              {equipment ? equipment.name : template.title}
            </span>
            <TechCode className="shrink-0 font-semibold">
              {counts.answered}/{counts.total}
            </TechCode>
          </div>

          <ProgressBar
            decorative
            size="sm"
            value={counts.percent}
            tone={counts.fail > 0 ? 'warning' : counts.percent === 100 ? 'success' : 'dual'}
          />

          <div className="divide-y divide-border">
            {template.items.map((item, idx) => {
              const currentAnswer = answers[idx];
              const selectedVal = currentAnswer?.value ?? '';
              const hasNote = (currentAnswer?.note ?? '').trim().length > 0;
              const needsNaNote =
                selectedVal === 'na' && template.requireNaJustification && !hasNote;

              return (
                <div key={item.index} className="space-y-2 py-3">
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0 text-[length:var(--fs-table)] font-medium leading-snug text-foreground">
                      <TechCode className="me-1.5 text-[length:var(--fs-badge)] text-muted-foreground">
                        {item.index + 1}.
                      </TechCode>
                      {item.label}
                    </div>
                    {item.isMandatory ? (
                      <span
                        className="shrink-0 text-[length:var(--fs-badge)] text-muted-foreground"
                        aria-label="סעיף חובה"
                      >
                        *
                      </span>
                    ) : null}
                  </div>

                  <RadioGroupPrimitive.Root
                    value={selectedVal}
                    onValueChange={(nextVal) =>
                      onChangeItemValue(idx, item.index, nextVal as InspectionItemValue)
                    }
                    aria-label={`תוצאת ${item.label}`}
                    className="grid grid-cols-3 gap-1.5"
                  >
                    {CHOICES.map((choice) => {
                      const Icon = choice.icon;
                      const isSelected = selectedVal === choice.value;
                      return (
                        <RadioGroupPrimitive.Item
                          key={choice.value}
                          value={choice.value}
                          className={cn(
                            'inline-flex min-h-[42px] cursor-pointer items-center justify-center gap-1 rounded-[var(--radius-btn-sm)] border px-1.5 text-[length:var(--fs-badge)] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-ring',
                            isSelected
                              ? choice.activeClass
                              : 'border-border bg-secondary/35 text-muted-foreground hover:text-foreground',
                          )}
                        >
                          <Icon className="h-3.5 w-3.5 shrink-0" strokeWidth={1.75} />
                          <span>{choice.label}</span>
                        </RadioGroupPrimitive.Item>
                      );
                    })}
                  </RadioGroupPrimitive.Root>

                  {selectedVal === 'fail' || selectedVal === 'na' || hasNote ? (
                    <div className="space-y-1">
                      <Input
                        value={currentAnswer?.note ?? ''}
                        onChange={(e) => onChangeItemNote(idx, e.target.value)}
                        placeholder={
                          selectedVal === 'na' ? 'נימוק חובה...' : 'תיאור הליקוי...'
                        }
                        aria-label={`הערה לסעיף ${item.index + 1}`}
                        aria-invalid={needsNaNote || undefined}
                        className="min-h-[40px]"
                      />
                      {needsNaNote ? (
                        <p className="text-[length:var(--fs-badge)] text-[var(--status-error-fg)]">
                          נדרש נימוק לסימון לא רלוונטי.
                        </p>
                      ) : null}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      {/* STEP 4: Compact Summary & Explicit Signature (Strictly locked until Steps 1-3 complete) */}
      {currentStep === 4 ? (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 text-[length:var(--fs-badge)]">
            <span className="font-semibold text-foreground">
              {equipment ? `${equipment.name} (${equipment.eqId})` : template.title}
            </span>
            <Badge
              variant={
                evaluation?.result === 'passed_with_issues' ? 'warning' : 'success'
              }
            >
              {evaluation?.result
                ? INSPECTION_RESULT_LABELS[evaluation.result]
                : SIGNATURE_STATUS_LABELS.signed_and_filed}
            </Badge>
          </div>

          <div className="grid grid-cols-3 gap-2 text-center">
            <div className="rounded-[var(--radius-btn-sm)] bg-[var(--status-success-bg)] px-2 py-2 text-[var(--status-success-fg)]">
              <div className="text-[length:var(--fs-badge)]">תקין</div>
              <div className="font-bold tabular-nums">{counts.pass}</div>
            </div>
            <div className="rounded-[var(--radius-btn-sm)] bg-[var(--status-error-bg)] px-2 py-2 text-[var(--status-error-fg)]">
              <div className="text-[length:var(--fs-badge)]">ליקויים</div>
              <div className="font-bold tabular-nums">{counts.fail}</div>
            </div>
            <div className="rounded-[var(--radius-btn-sm)] bg-[var(--status-archived-bg)] px-2 py-2 text-[var(--status-archived-fg)]">
              <div className="text-[length:var(--fs-badge)]">לא רלוונטי</div>
              <div className="font-bold tabular-nums">{counts.na}</div>
            </div>
          </div>

          {evaluation?.result === 'passed_with_issues' ? (
            <Alert variant="warning" title={INSPECTION_RESULT_LABELS.passed_with_issues}>
              סטטוס החתימה ({SIGNATURE_STATUS_LABELS.signed_and_filed}) יישמר בנפרד מהליקויים.
            </Alert>
          ) : null}

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div className="space-y-1">
              <label
                htmlFor="stepper-date"
                className="text-[length:var(--fs-badge)] font-medium text-muted-foreground"
              >
                תאריך ביצוע
              </label>
              <Input
                id="stepper-date"
                type="date"
                value={inspectionDate}
                onChange={(e) => onChangeInspectionDate(e.target.value)}
                className="mech-code min-h-[44px]"
              />
            </div>

            <div className="space-y-1">
              <label
                htmlFor="stepper-signature-name"
                className="text-[length:var(--fs-badge)] font-medium text-muted-foreground"
              >
                שם מלא לחתימה *
              </label>
              <Input
                id="stepper-signature-name"
                value={signatureName}
                onChange={(e) => onChangeSignatureName(e.target.value)}
                placeholder="הזינו שם מלא..."
                aria-invalid={Boolean(signatureError)}
                className="min-h-[44px]"
              />
              {signatureError ? (
                <p className="text-[length:var(--fs-badge)] text-[var(--status-error-fg)]">
                  {signatureError}
                </p>
              ) : null}
            </div>
          </div>

          <SignaturePad value={signatureDataUrl} onChange={onChangeSignatureDataUrl} />

          <div className="text-[length:var(--fs-badge)] text-muted-foreground">
            לאחר סיום וחתימה הטופס נשמר בארכיון עם תאריך ביצוע (
            <TechCode>{formatDisplayDate(inspectionDate)}</TechCode>) להדפסה מהמחשב.
          </div>
        </div>
      ) : null}
    </Stepper>
  );
}
