import * as React from 'react';
import {cn} from '@/lib/utils';

export function Skeleton({className, ...props}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        'mech-skeleton-pulse rounded-[var(--radius-nav)] bg-muted',
        className,
      )}
      {...props}
    />
  );
}
