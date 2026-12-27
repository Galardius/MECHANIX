import * as React from 'react';
import {cn} from '@/lib/utils';

export interface FormLayoutProps extends React.FormHTMLAttributes<HTMLFormElement> {
  readonly children: React.ReactNode;
}

export function FormLayout({className, children, ...props}: FormLayoutProps) {
  return (
    <form className={cn('space-y-5', className)} noValidate {...props}>
      {children}
    </form>
  );
}

export interface FormSectionProps extends React.HTMLAttributes<HTMLFieldSetElement> {
  readonly title: string;
  readonly description?: string;
}

export function FormSection({
  title,
  description,
  children,
  className,
  ...props
}: FormSectionProps) {
  return (
    <fieldset
      className={cn('mech-card space-y-4 p-[var(--card-padding)]', className)}
      {...props}
    >
      <div className="space-y-0.5">
        <legend className="mech-card-title text-foreground">{title}</legend>
        {description ? (
          <p className="mech-secondary text-muted-foreground">{description}</p>
        ) : null}
      </div>
      <div className="space-y-4">{children}</div>
    </fieldset>
  );
}

export interface FormFieldProps {
  readonly label: string;
  readonly htmlFor?: string;
  readonly required?: boolean;
  readonly hint?: string;
  readonly error?: string;
  readonly errorId?: string;
  readonly children: React.ReactNode;
  readonly className?: string;
}

export function FormField({
  label,
  htmlFor,
  required = false,
  hint,
  error,
  errorId,
  children,
  className,
}: FormFieldProps) {
  return (
    <div className={cn('space-y-1.5', className)}>
      <label
        htmlFor={htmlFor}
        className="block text-[length:var(--fs-secondary)] font-medium text-foreground"
      >
        {label}
        {required ? (
          <span className="ms-1 text-[var(--status-error)]" aria-hidden="true">
            *
          </span>
        ) : null}
      </label>
      {children}
      {/* Reserve vertical space for validation feedback to avoid layout jumps */}
      <div className="min-h-[1.125rem] text-[length:var(--fs-badge)] leading-snug">
        {error ? (
          <p id={errorId} role="alert" className="text-[var(--status-error-fg)] font-medium">
            {error}
          </p>
        ) : hint ? (
          <p className="text-muted-foreground">{hint}</p>
        ) : null}
      </div>
    </div>
  );
}
