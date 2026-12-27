import * as React from 'react';
import {Skeleton} from '@/components/ui/skeleton';
import {cn} from '@/lib/utils';

export interface LoadingStateProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly rows?: number;
  readonly label?: string;
}

export function LoadingState({
  rows = 4,
  label = 'טוען נתונים...',
  className,
  ...props
}: LoadingStateProps) {
  return (
    <div
      role="status"
      aria-live="polite"
      aria-label={label}
      className={cn('space-y-3 p-[var(--card-padding)]', className)}
      {...props}
    >
      {Array.from({length: rows}).map((_, idx) => (
        <div key={idx} className="flex items-center gap-3">
          <Skeleton className="h-9 w-24 shrink-0" />
          <Skeleton className="h-9 flex-1" />
          <Skeleton className="hidden h-9 w-28 sm:block" />
        </div>
      ))}
    </div>
  );
}
