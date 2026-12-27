import * as React from 'react';
import {cn} from '@/lib/utils';

export interface PageToolbarProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly start?: React.ReactNode;
  readonly end?: React.ReactNode;
}

export function PageToolbar({start, end, children, className, ...props}: PageToolbarProps) {
  return (
    <div
      className={cn(
        'flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center sm:justify-between',
        className,
      )}
      {...props}
    >
      {children ?? (
        <>
          <div className="flex flex-1 flex-wrap items-center gap-2 min-w-0">{start}</div>
          {end ? <div className="flex flex-wrap items-center gap-2 shrink-0">{end}</div> : null}
        </>
      )}
    </div>
  );
}
