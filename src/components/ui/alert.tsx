import * as React from 'react';
import {cva, type VariantProps} from 'class-variance-authority';
import {AlertCircle, AlertTriangle, CheckCircle2, Info} from 'lucide-react';
import {cn} from '@/lib/utils';

const alertVariants = cva(
  'relative flex items-start gap-3 rounded-[var(--radius-card)] border px-4 py-3 text-[length:var(--fs-table)]',
  {
    variants: {
      variant: {
        default: 'border-border bg-card text-card-foreground',
        info: 'border-[var(--status-info-border)] bg-[var(--status-info-bg)] text-[var(--status-info-fg)]',
        success:
          'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
        warning:
          'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]',
        error: 'border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  },
);

const ALERT_ICONS = {
  default: Info,
  info: Info,
  success: CheckCircle2,
  warning: AlertTriangle,
  error: AlertCircle,
} as const;

export interface AlertProps
  extends React.HTMLAttributes<HTMLDivElement>,
    VariantProps<typeof alertVariants> {
  readonly title?: string;
}

export function Alert({className, variant = 'default', title, children, ...props}: AlertProps) {
  const IconComp = ALERT_ICONS[variant ?? 'default'];
  return (
    <div role="alert" className={cn(alertVariants({variant}), className)} {...props}>
      <IconComp className="mt-0.5 h-[18px] w-[18px] shrink-0" strokeWidth={1.75} aria-hidden="true" />
      <div className="min-w-0 flex-1 space-y-0.5">
        {title ? <div className="font-semibold leading-snug">{title}</div> : null}
        {children ? <div className="text-[length:var(--fs-secondary)] leading-relaxed">{children}</div> : null}
      </div>
    </div>
  );
}
