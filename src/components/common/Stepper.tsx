import * as React from 'react';
import {Check, ChevronLeft, ChevronRight, Lock} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {cn} from '@/lib/utils';

export interface StepperStepItem {
  readonly id: string;
  readonly label: string;
  readonly completed: boolean;
  readonly unlocked: boolean;
}

export interface StepperProps {
  readonly steps: readonly StepperStepItem[];
  readonly currentStep: number;
  readonly onStepChange: (nextStep: number) => void;
  readonly canGoNext: boolean;
  readonly blockedHint?: string;
  readonly backLabel?: string;
  readonly nextLabel?: string;
  readonly completeLabel?: string;
  readonly completeDisabled?: boolean;
  readonly onComplete: () => void;
  readonly footerExtra?: React.ReactNode;
  readonly children: React.ReactNode;
  readonly className?: string;
}

/**
 * RTL numbered sequential Stepper inspired by ReactBits Stepper:
 * - Animated connector fill bar between circles
 * - Active dot, completed checkmark, locked future steps
 * - Strictly gates forward navigation so users cannot jump to signing early
 */
export function Stepper({
  steps,
  currentStep,
  onStepChange,
  canGoNext,
  blockedHint,
  backLabel = 'חזור',
  nextLabel = 'המשך',
  completeLabel = 'חתימה והשלמה',
  completeDisabled = false,
  onComplete,
  footerExtra,
  children,
  className,
}: StepperProps) {
  const totalSteps = steps.length;
  const isFirst = currentStep <= 1;
  const isLast = currentStep >= totalSteps;
  const currentStepMeta = steps[currentStep - 1];

  const handleIndicatorClick = (targetStep: number) => {
    const meta = steps[targetStep - 1];
    if (!meta) return;
    if (targetStep <= currentStep || meta.unlocked) {
      onStepChange(targetStep);
    }
  };

  const handleBack = () => {
    if (!isFirst) onStepChange(currentStep - 1);
  };

  const handleNext = () => {
    if (isLast) {
      if (!completeDisabled) onComplete();
      return;
    }
    if (canGoNext) onStepChange(currentStep + 1);
  };

  return (
    <div
      className={cn(
        'mx-auto w-full rounded-[var(--radius-card)] border border-border bg-card shadow-[var(--shadow-xs)]',
        className,
      )}
    >
      {/* Top numbered step indicators + animated connector bars */}
      <div className="border-b border-border px-4 py-4 sm:px-6 sm:py-5">
        <ol
          className="flex w-full items-start"
          aria-label="שלבי הביקורת"
        >
          {steps.map((step, idx) => {
            const stepNum = idx + 1;
            const isActive = currentStep === stepNum;
            const isDone = step.completed && currentStep > stepNum;
            const isClickable = stepNum <= currentStep || step.unlocked;
            const isLocked = !isClickable;
            const connectorFilled = currentStep > stepNum;

            return (
              <React.Fragment key={step.id}>
                <li className="flex shrink-0 flex-col items-center gap-1.5">
                  <button
                    type="button"
                    disabled={isLocked}
                    aria-current={isActive ? 'step' : undefined}
                    aria-label={`שלב ${stepNum}: ${step.label}${
                      isDone ? ' (הושלם)' : isLocked ? ' (נעול עד להשלמת השלבים הקודמים)' : ''
                    }`}
                    onClick={() => handleIndicatorClick(stepNum)}
                    className={cn(
                      'relative flex h-9 w-9 items-center justify-center rounded-full border text-[length:var(--fs-table)] font-bold transition-all duration-[var(--duration-default)] ease-[var(--ease-out)] focus-visible:outline-2 focus-visible:outline-ring sm:h-10 sm:w-10',
                      isDone
                        ? 'cursor-pointer border-primary bg-primary text-primary-foreground'
                        : isActive
                          ? 'cursor-default border-primary bg-primary/15 text-[var(--interactive-fg)] ring-4 ring-primary/15'
                          : isClickable
                            ? 'cursor-pointer border-border bg-secondary/60 text-foreground hover:border-primary/60'
                            : 'cursor-not-allowed border-border/70 bg-secondary/35 text-muted-foreground/65',
                    )}
                  >
                    {isDone ? (
                      <Check className="h-4 w-4 sm:h-5 sm:w-5" strokeWidth={2.5} />
                    ) : isActive ? (
                      <span
                        className="h-2.5 w-2.5 rounded-full bg-primary transition-transform duration-[var(--duration-fast)]"
                        aria-hidden="true"
                      />
                    ) : isLocked ? (
                      <Lock className="h-3.5 w-3.5" strokeWidth={1.75} />
                    ) : (
                      <span className="tabular-nums">{stepNum}</span>
                    )}
                  </button>
                  <span
                    className={cn(
                      'max-w-[74px] text-center text-[11px] leading-tight sm:max-w-[110px] sm:text-[length:var(--fs-badge)]',
                      isActive
                        ? 'font-semibold text-foreground'
                        : isDone
                          ? 'font-medium text-[var(--interactive-fg)]'
                          : 'text-muted-foreground',
                    )}
                  >
                    {step.label}
                  </span>
                </li>

                {idx < totalSteps - 1 ? (
                  <li
                    aria-hidden="true"
                    className="mx-1.5 mt-[17px] h-0.5 flex-1 overflow-hidden rounded-full bg-border sm:mx-3 sm:mt-[19px]"
                  >
                    <div
                      className={cn(
                        'h-full w-full origin-right bg-primary transition-transform duration-300 ease-[var(--ease-out)] motion-reduce:transition-none',
                        connectorFilled ? 'scale-x-100' : 'scale-x-0',
                      )}
                    />
                  </li>
                ) : null}
              </React.Fragment>
            );
          })}
        </ol>
      </div>

      {/* Step Body with clean compositor slide+fade transition */}
      <div
        key={currentStepMeta?.id ?? currentStep}
        className="mech-animate-panel px-4 py-5 sm:px-6 sm:py-6"
      >
        {children}
      </div>

      {/* Gated Footer Controls */}
      <div className="border-t border-border bg-secondary/20 px-4 py-3.5 sm:px-6">
        {!isLast && !canGoNext && blockedHint ? (
          <p className="mb-2.5 text-[length:var(--fs-badge)] font-medium text-[var(--status-warning-fg)]">
            {blockedHint}
          </p>
        ) : null}
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            {!isFirst ? (
              <Button
                type="button"
                variant="secondary"
                className="min-h-[44px]"
                onClick={handleBack}
              >
                <ChevronRight className="h-4 w-4" strokeWidth={1.75} />
                <span>{backLabel}</span>
              </Button>
            ) : null}
            {footerExtra}
          </div>

          <Button
            type="button"
            className="min-h-[44px] min-w-[132px] px-5"
            disabled={isLast ? completeDisabled : !canGoNext}
            onClick={handleNext}
          >
            <span>{isLast ? completeLabel : nextLabel}</span>
            {!isLast ? <ChevronLeft className="h-4 w-4" strokeWidth={1.75} /> : null}
          </Button>
        </div>
      </div>
    </div>
  );
}
