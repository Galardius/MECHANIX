import * as React from 'react';
import {cn} from '@/lib/utils';

export interface ActionBarProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly sticky?: boolean;
  readonly leading?: React.ReactNode;
  readonly trailing?: React.ReactNode;
}

export function ActionBar({
  sticky = false,
  leading,
  trailing,
  children,
  className,
  ...props
}: ActionBarProps) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-between gap-2.5 border-t border-border bg-[var(--surface-footer)] px-3.5 py-2.5 sm:gap-3 sm:px-5 sm:py-3.5',
        sticky &&
          'rounded-[var(--radius-card)] border border-border lg:sticky lg:bottom-0 lg:z-[var(--z-sticky)] lg:shadow-[var(--shadow-card)]',
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <div className="flex flex-wrap items-center gap-2 text-[length:var(--fs-secondary)] text-muted-foreground">
            {leading}
          </div>
          <div className="flex flex-wrap items-center gap-2">{trailing}</div>
        </>
      )}
    </div>
  );
}
