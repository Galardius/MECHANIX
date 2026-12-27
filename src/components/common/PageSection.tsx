import * as React from 'react';
import {cn} from '@/lib/utils';

export interface PageSectionProps extends React.HTMLAttributes<HTMLElement> {
  readonly title?: string;
  readonly description?: string;
  readonly actions?: React.ReactNode;
}

export function PageSection({
  title,
  description,
  actions,
  children,
  className,
  ...props
}: PageSectionProps) {
  return (
    <section className={cn('space-y-3', className)} {...props}>
      {title || actions ? (
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="min-w-0">
            {title ? <h2 className="mech-section-title text-foreground">{title}</h2> : null}
            {description ? (
              <p className="mech-secondary mt-0.5 text-muted-foreground">{description}</p>
            ) : null}
          </div>
          {actions ? <div className="flex items-center gap-2 shrink-0">{actions}</div> : null}
        </div>
      ) : null}
      {children}
    </section>
  );
}
