import * as React from 'react';
import {cn} from '@/lib/utils';

export type GridColumns = 1 | 2 | 3 | 4;

const columnClasses: Record<GridColumns, string> = {
  1: 'grid-cols-1',
  2: 'grid-cols-1 md:grid-cols-2',
  3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
  4: 'grid-cols-1 sm:grid-cols-2 xl:grid-cols-4',
};

export interface ResponsiveGridProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly cols?: GridColumns;
}

export function ResponsiveGrid({cols = 2, className, children, ...props}: ResponsiveGridProps) {
  return (
    <div className={cn('grid gap-[var(--card-gap)]', columnClasses[cols], className)} {...props}>
      {children}
    </div>
  );
}
