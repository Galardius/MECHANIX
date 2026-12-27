import * as React from 'react';
import {cn} from '@/lib/utils';

export type TextareaProps = React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export const Textarea = React.forwardRef<HTMLTextAreaElement, TextareaProps>(
  ({className, ...props}, ref) => {
    return (
      <textarea
        ref={ref}
        className={cn(
          'mech-field flex min-h-[92px] w-full px-3 py-2 text-[length:var(--fs-input)] leading-relaxed placeholder:text-muted-foreground/80 disabled:cursor-not-allowed disabled:opacity-55 resize-y',
          className,
        )}
        {...props}
      />
    );
  },
);
Textarea.displayName = 'Textarea';
