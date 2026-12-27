import * as React from 'react';
import {cn} from '@/lib/utils';

export interface AuthFieldProps {
  readonly label: string;
  readonly htmlFor: string;
  readonly error?: string;
  readonly errorId?: string;
  readonly hint?: string;
  readonly children: React.ReactNode;
  readonly className?: string;
}

/**
 * Auth-scoped field wrapper tuned for compact vertical rhythm and zero layout shift.
 * Keeps label-to-input at 6px and reserves a compact 18px inline feedback slot (22px total
 * rhythm between field groups) without altering the global FormField component.
 */
export function AuthField({
  label,
  htmlFor,
  error,
  errorId,
  hint,
  children,
  className,
}: AuthFieldProps) {
  return (
    <div className={cn(className)}>
      <label
        htmlFor={htmlFor}
        className="block text-[length:var(--fs-secondary)] font-medium text-foreground leading-snug"
      >
        {label}
      </label>
      <div className="mt-1.5">{children}</div>
      <div className="mt-1 min-h-[1.375rem] pb-0.5 text-[length:var(--fs-badge)] leading-snug">
        {error ? (
          <p
            id={errorId}
            role="alert"
            className="mech-animate-fade font-medium text-[var(--status-error-fg)]"
          >
            {error}
          </p>
        ) : hint ? (
          <p className="text-muted-foreground">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}
