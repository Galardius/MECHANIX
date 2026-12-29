import * as React from 'react';
import {cn} from '@/lib/utils';

export type PageMaxWidth =
  | 'dashboard'
  | 'full'
  | 'equipment-detail'
  | 'settings'
  | 'inspection'
  | 'profile';

const maxWidthClasses: Record<PageMaxWidth, string> = {
  dashboard: 'max-w-none',
  full: 'max-w-none',
  'equipment-detail': 'max-w-none',
  settings: 'max-w-none',
  inspection: 'max-w-none',
  profile: 'max-w-none',
};

export interface PageContainerProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly maxWidth?: PageMaxWidth;
}

export function PageContainer({
  maxWidth = 'full',
  className,
  children,
  ...props
}: PageContainerProps) {
  return (
    <div
      className={cn(
        'mx-auto w-full space-y-4 p-[var(--page-padding)]',
        maxWidthClasses[maxWidth],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
