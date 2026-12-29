import * as React from 'react';
import {cn} from '@/lib/utils';

export interface PageHeaderProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly title: string;
  readonly description?: string;
  readonly actions?: React.ReactNode;
  readonly meta?: React.ReactNode;
}

export function PageHeader({
  title,
  description,
  actions,
  meta,
  className,
  ...props
}: PageHeaderProps) {
  return (
    <div
      className={cn(
        'mb-4 flex min-h-9 flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between sm:gap-3',
        className,
      )}
      {...props}
    >
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="mech-page-title break-words text-foreground">{title}</h1>
          {meta}
        </div>
        {description ? (
          <p className="mech-secondary max-w-2xl text-muted-foreground">{description}</p>
        ) : null}
      </div>
      {actions ? (
        <div className="flex max-w-full shrink-0 flex-wrap items-center gap-2">{actions}</div>
      ) : null}
    </div>
  );
}
