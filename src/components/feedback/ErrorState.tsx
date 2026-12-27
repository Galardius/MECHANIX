import * as React from 'react';
import {AlertCircle, RotateCw} from 'lucide-react';
import {Button} from '@/components/ui/button';
import {cn} from '@/lib/utils';

export interface ErrorStateProps extends React.HTMLAttributes<HTMLDivElement> {
  readonly title?: string;
  readonly description?: string;
  readonly onRetry?: () => void;
}

export function ErrorState({
  title = 'אירעה שגיאה בטעינת הנתונים',
  description = 'לא ניתן היה להשלים את הבקשה. ניתן לנסות שוב.',
  onRetry,
  className,
  ...props
}: ErrorStateProps) {
  return (
    <div
      role="alert"
      className={cn(
        'flex flex-col items-center justify-center rounded-[var(--radius-card)] border border-[var(--status-error-border)] bg-[var(--status-error-bg)] px-6 py-10 text-center',
        className,
      )}
      {...props}
    >
      <AlertCircle
        className="mb-3 h-10 w-10 text-[var(--status-error)]"
        strokeWidth={1.75}
        aria-hidden="true"
      />
      <h3 className="mech-card-title text-[var(--status-error-fg)]">{title}</h3>
      <p className="mech-secondary mt-1 max-w-md text-[var(--status-error-fg)]/90">{description}</p>
      {onRetry ? (
        <Button variant="secondary" size="sm" onClick={onRetry} className="mt-4">
          <RotateCw className="h-4 w-4" strokeWidth={1.75} />
          <span>ניסיון חוזר</span>
        </Button>
      ) : null}
    </div>
  );
}
