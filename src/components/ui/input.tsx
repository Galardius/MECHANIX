import * as React from 'react';
import {cn} from '@/lib/utils';

export type InputProps = React.InputHTMLAttributes<HTMLInputElement>;

export const Input = React.forwardRef<HTMLInputElement, InputProps>(
  ({className, type = 'text', ...props}, ref) => {
    return (
      <input
        type={type}
        ref={ref}
        className={cn(
          'mech-field flex w-full min-h-[var(--control-h-md)] px-3 py-1.5 text-[length:var(--fs-input)] placeholder:text-muted-foreground/80 disabled:cursor-not-allowed disabled:opacity-55',
          className,
        )}
        {...props}
      />
    );
  },
);
Input.displayName = 'Input';
