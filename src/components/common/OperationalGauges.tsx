import * as React from 'react';
import {AnimatedNumber} from '@/components/motion/AnimatedNumber';
import {cn} from '@/lib/utils';

export type GaugeTone = 'dual' | 'primary' | 'accent' | 'success' | 'warning' | 'error';

export interface RadialGaugeProps {
  /** Real computed percentage between 0 and 100 */
  readonly value: number;
  /** Accessible description for screen readers */
  readonly label: string;
  /** Outer diameter in pixels */
  readonly size?: number;
  /** Stroke thickness in pixels */
  readonly strokeWidth?: number;
  readonly tone?: 'dual' | 'primary' | 'accent';
  /** Optional short caption beneath percentage */
  readonly caption?: string;
  readonly className?: string;
}

export function RadialGauge({
  value,
  label,
  size = 64,
  strokeWidth = 5,
  tone = 'dual',
  caption,
  className,
}: RadialGaugeProps) {
  const gradientId = React.useId();
  const clamped = Math.max(0, Math.min(100, Math.round(value)));
  const radius = (size - strokeWidth) / 2;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference - (clamped / 100) * circumference;

  const startColor =
    tone === 'accent'
      ? 'var(--accent-secondary-top)'
      : tone === 'primary'
        ? 'var(--primary-bottom)'
        : 'var(--gauge-start)';
  const endColor =
    tone === 'accent'
      ? 'var(--accent-secondary-bottom)'
      : tone === 'primary'
        ? 'var(--interactive-fg)'
        : 'var(--gauge-end)';

  return (
    <div
      className={cn('relative inline-flex shrink-0 items-center justify-center', className)}
      style={{width: size, height: size}}
    >
      <svg
        width={size}
        height={size}
        viewBox={`0 0 ${size} ${size}`}
        className="-rotate-90"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradientId} x1="0%" y1="0%" x2="100%" y2="100%">
            <stop offset="0%" stopColor={startColor} />
            <stop offset="100%" stopColor={endColor} />
          </linearGradient>
        </defs>
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke="var(--gauge-track)"
          strokeWidth={strokeWidth}
        />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          fill="none"
          stroke={`url(#${gradientId})`}
          strokeWidth={strokeWidth}
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={dashOffset}
          className="transition-[stroke-dashoffset] duration-500 ease-out motion-reduce:transition-none"
        />
      </svg>
      <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center text-center leading-none">
        <span className="sr-only">{label}: </span>
        <span
          dir="ltr"
          className="mech-code text-[length:var(--fs-secondary)] font-bold tabular-nums text-foreground"
        >
          <AnimatedNumber value={clamped} />%
        </span>
        {caption ? (
          <span className="mt-0.5 text-[10px] leading-none text-muted-foreground">{caption}</span>
        ) : null}
      </div>
    </div>
  );
}

export interface ProgressBarProps {
  /** Percentage between 0 and 100 */
  readonly value: number;
  /** Accessible label for progressbar role */
  readonly label?: string;
  readonly tone?: GaugeTone;
  readonly size?: 'sm' | 'md';
  readonly className?: string;
  readonly decorative?: boolean;
}

const PROGRESS_TONE_CLASS: Record<GaugeTone, string> = {
  dual: 'mech-progress-fill',
  primary: 'mech-progress-fill-primary',
  accent: 'mech-progress-fill-accent',
  success: 'bg-[var(--status-success)]',
  warning: 'bg-[var(--status-warning)]',
  error: 'bg-[var(--status-error)]',
};

export function ProgressBar({
  value,
  label,
  tone = 'dual',
  size = 'sm',
  className,
  decorative = false,
}: ProgressBarProps) {
  const clamped = Math.max(0, Math.min(100, Math.round(value)));

  return (
    <div
      role={decorative ? undefined : 'progressbar'}
      aria-hidden={decorative || undefined}
      aria-label={decorative ? undefined : label}
      aria-valuenow={decorative ? undefined : clamped}
      aria-valuemin={decorative ? undefined : 0}
      aria-valuemax={decorative ? undefined : 100}
      className={cn(
        'w-full overflow-hidden rounded-full bg-[var(--gauge-track)]',
        size === 'md' ? 'h-2' : 'h-1.5',
        className,
      )}
    >
      <div
        className={cn(
          'h-full rounded-full transition-[width] duration-[var(--duration-default)] ease-out motion-reduce:transition-none',
          PROGRESS_TONE_CLASS[tone],
        )}
        style={{width: `${clamped}%`}}
      />
    </div>
  );
}
