import * as React from 'react';
import {cva, type VariantProps} from 'class-variance-authority';
import {cn} from '@/lib/utils';

const badgeVariants = cva(
  'inline-flex items-center gap-1.5 rounded-[var(--radius-badge)] border px-2.5 py-0.5 text-[length:var(--fs-badge)] font-medium leading-tight whitespace-nowrap',
  {
    variants: {
      variant: {
        neutral: 'border-border bg-secondary text-secondary-foreground',
        outline: 'border-border bg-transparent text-foreground',
        accent:
          'border-[var(--accent-secondary-border)]/50 bg-[var(--accent-secondary-soft)] text-[var(--accent-secondary-fg)]',
        success:
          'border-[var(--status-success-border)] bg-[var(--status-success-bg)] text-[var(--status-success-fg)]',
        warning:
          'border-[var(--status-warning-border)] bg-[var(--status-warning-bg)] text-[var(--status-warning-fg)]',
        error:
          'border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]',
        info: 'border-[var(--status-info-border)] bg-[var(--status-info-bg)] text-[var(--status-info-fg)]',
        archived:
          'border-[var(--status-archived-border)] bg-[var(--status-archived-bg)] text-[var(--status-archived-fg)]',
        'freq-monthly':
          'border-[var(--freq-monthly-border)] bg-[var(--freq-monthly-bg)] text-[var(--freq-monthly-fg)]',
        'freq-quarterly':
          'border-[var(--freq-quarterly-border)] bg-[var(--freq-quarterly-bg)] text-[var(--freq-quarterly-fg)]',
        'freq-annual':
          'border-[var(--freq-annual-border)] bg-[var(--freq-annual-bg)] text-[var(--freq-annual-fg)]',
        'freq-exceptional':
          'border-[var(--freq-exceptional-border)] bg-[var(--freq-exceptional-bg)] text-[var(--freq-exceptional-fg)]',
        'freq-vendor':
          'border-[var(--freq-vendor-border)] bg-[var(--freq-vendor-bg)] text-[var(--freq-vendor-fg)]',
      },
    },
    defaultVariants: {
      variant: 'neutral',
    },
  },
);

export interface BadgeProps
  extends React.HTMLAttributes<HTMLSpanElement>,
    VariantProps<typeof badgeVariants> {}

export function Badge({className, variant, ...props}: BadgeProps) {
  return <span className={cn(badgeVariants({variant}), className)} {...props} />;
}

export {badgeVariants};
