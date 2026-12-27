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
  dashboard: 'max-w-[var(--max-w-dashboard)]',
  full: 'max-w-none',
  'equipment-detail': 'max-w-[var(--max-w-equipment-detail)]',
  settings: 'max-w-[var(--max-w-settings)]',
  inspection: 'max-w-[var(--max-w-inspection)]',
  profile: 'max-w-[var(--max-w-profile)]',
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
        'mx-auto w-full space-y-5 p-[var(--page-padding)]',
        maxWidthClasses[maxWidth],
        className,
      )}
      {...props}
    >
      {children}
    </div>
  );
}
