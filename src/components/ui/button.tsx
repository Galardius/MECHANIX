import * as React from 'react';
import {Slot} from '@radix-ui/react-slot';
import {cva, type VariantProps} from 'class-variance-authority';
import {Loader2} from 'lucide-react';
import {cn} from '@/lib/utils';

const buttonVariants = cva(
  'inline-flex items-center justify-center gap-2 whitespace-nowrap font-medium select-none cursor-pointer disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring text-[length:var(--fs-button)]',
  {
    variants: {
      variant: {
        default: 'mech-btn-primary',
        accent: 'mech-btn-accent',
        secondary: 'mech-btn-secondary',
        outline:
          'border border-border bg-card/75 text-foreground shadow-[var(--shadow-xs)] hover:border-[var(--interactive-fg)]/60 hover:bg-secondary/75 transition-all duration-[var(--duration-fast)]',
        ghost:
          'text-foreground hover:bg-secondary/80 active:bg-secondary transition-colors duration-[var(--duration-fast)]',
        destructive: 'mech-btn-destructive',
        link: 'text-[var(--interactive-fg)] underline-offset-4 hover:underline',
      },
      size: {
        xs: 'min-h-[var(--control-h-xs)] px-2 rounded-[var(--radius-btn-sm)] text-[length:var(--fs-secondary)] lg:px-2.5',
        sm: 'min-h-[var(--control-h-sm)] px-2.5 rounded-[var(--radius-btn-sm)] lg:px-3',
        default: 'min-h-[var(--control-h-md)] px-3 rounded-[var(--radius-btn)] lg:px-4',
        lg: 'min-h-[var(--control-h-lg)] px-4 rounded-[var(--radius-btn)] lg:px-5',
        xl: 'min-h-[var(--control-h-xl)] px-5 rounded-[var(--radius-btn)] lg:px-6',
        icon: 'min-h-[var(--control-h-md)] min-w-[var(--control-h-md)] p-0 rounded-[var(--radius-btn)]',
        'icon-sm': 'min-h-[var(--control-h-sm)] min-w-[var(--control-h-sm)] p-0 rounded-[var(--radius-btn-sm)]',
        'icon-xs': 'min-h-[var(--control-h-xs)] min-w-[var(--control-h-xs)] p-0 rounded-[var(--radius-btn-sm)]',
      },
    },
    defaultVariants: {
      variant: 'default',
      size: 'default',
    },
  },
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {
  readonly asChild?: boolean;
  readonly loading?: boolean;
}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({className, variant, size, asChild = false, loading = false, disabled, children, ...props}, ref) => {
    const Comp = asChild ? Slot : 'button';
    return (
      <Comp
        ref={ref}
        className={cn(buttonVariants({variant, size, className}))}
        disabled={disabled || loading}
        aria-busy={loading || undefined}
        {...props}
      >
        {loading ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" strokeWidth={1.75} aria-hidden="true" />
            <span>{children}</span>
          </>
        ) : (
          children
        )}
      </Comp>
    );
  },
);
Button.displayName = 'Button';

export {buttonVariants};
