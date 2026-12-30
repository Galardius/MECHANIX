import * as React from 'react';
import * as SwitchPrimitive from '@radix-ui/react-switch';
import {cn} from '@/lib/utils';

export interface SwitchProps
  extends React.ComponentPropsWithoutRef<typeof SwitchPrimitive.Root> {
  readonly tone?: 'accent' | 'primary';
}

export const Switch = React.forwardRef<
  React.ComponentRef<typeof SwitchPrimitive.Root>,
  SwitchProps
>(({className, tone = 'accent', ...props}, ref) => (
  <SwitchPrimitive.Root
    ref={ref}
    className={cn(
      'peer inline-flex h-6 w-11 shrink-0 cursor-pointer items-center rounded-full border border-input bg-muted p-0.5 shadow-[var(--shadow-field-inset)] transition-all duration-[var(--duration-fast)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ring disabled:cursor-not-allowed disabled:opacity-50',
      tone === 'primary' ? 'mech-switch-primary' : 'mech-switch',
      className,
    )}
    {...props}
  >
    <SwitchPrimitive.Thumb
      className={cn(
        'pointer-events-none block h-[18px] w-[18px] rounded-full bg-primary-foreground shadow-[var(--shadow-xs)] transition-transform duration-[var(--duration-fast)]',
        'data-[state=unchecked]:translate-x-0 data-[state=checked]:-translate-x-5 ltr:data-[state=checked]:translate-x-5',
      )}
    />
  </SwitchPrimitive.Root>
));
Switch.displayName = SwitchPrimitive.Root.displayName;
