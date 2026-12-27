import * as React from 'react';
import {Inbox} from 'lucide-react';
import {cn} from '@/lib/utils';

export interface EmptyStateProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly icon?: React.ComponentType<{className?: string; strokeWidth?: number}>;
  readonly title: string;
  readonly description?: string;
  readonly action?: React.ReactNode;
  readonly compact?: boolean;
}

export function EmptyState({
  icon: Icon = Inbox,
  title,
  description,
  action,
  compact = false,
  className,
  ...props
}: EmptyStateProps) {
  return (
    <div
      className={cn(
        'flex flex-col items-center justify-center text-center',
        compact ? 'py-6 px-4' : 'py-12 px-6',
        className,
      )}
      {...props}
    >
      <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-[var(--radius-card)] border border-border bg-secondary/70 text-muted-foreground">
        <Icon className={compact ? 'h-6 w-6' : 'h-8 w-8'} strokeWidth={1.75} aria-hidden="true" />
      </div>
      <h3 className="mech-card-title text-foreground">{title}</h3>
      {description ? (
        <p className="mech-secondary mt-1 max-w-sm text-muted-foreground">{description}</p>
      ) : null}
      {action ? <div className="mt-4">{action}</div> : null}
    </div>
  );
}
