import * as React from 'react';
import * as DialogPrimitive from '@radix-ui/react-dialog';
import {X} from 'lucide-react';
import {cn} from '@/lib/utils';

export const Sheet = DialogPrimitive.Root;
export const SheetTrigger = DialogPrimitive.Trigger;
export const SheetClose = DialogPrimitive.Close;
export const SheetPortal = DialogPrimitive.Portal;

export const SheetOverlay = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Overlay>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Overlay>
>(({className, ...props}, ref) => (
  <DialogPrimitive.Overlay
    ref={ref}
    className={cn(
      'mech-animate-fade fixed inset-0 z-[var(--z-overlay)] bg-[var(--overlay)]',
      className,
    )}
    {...props}
  />
));
SheetOverlay.displayName = DialogPrimitive.Overlay.displayName;

export type SheetSide = 'start' | 'end' | 'bottom';
export type SheetSize = 'nav' | 'details' | 'edit';

const sheetSideClasses: Record<SheetSide, string> = {
  start:
    'mech-animate-sheet-start inset-y-0 start-0 h-full w-full border-e border-border',
  end:
    'mech-animate-sheet-end inset-y-0 end-0 h-full w-full border-s border-border',
  bottom:
    'mech-animate-sheet-bottom inset-x-0 bottom-0 max-h-[88dvh] w-full rounded-t-[var(--radius-dialog)] border-t border-border',
};

const sheetSizeClasses: Record<SheetSize, string> = {
  nav: 'max-w-[320px]',
  details: 'max-w-[480px]',
  edit: 'max-w-[640px]',
};

export interface SheetContentProps
  extends React.ComponentPropsWithoutRef<typeof DialogPrimitive.Content> {
  readonly side?: SheetSide;
  readonly size?: SheetSize;
  readonly showClose?: boolean;
}

export const SheetContent = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Content>,
  SheetContentProps
>(({side = 'end', size = 'details', showClose = true, className, children, ...props}, ref) => (
  <SheetPortal>
    <SheetOverlay />
    <DialogPrimitive.Content
      ref={ref}
      dir="rtl"
      className={cn(
        'fixed z-[var(--z-modal)] flex flex-col bg-popover text-popover-foreground shadow-[var(--shadow-dialog)] focus:outline-none',
        sheetSideClasses[side],
        side !== 'bottom' && sheetSizeClasses[size],
        className,
      )}
      {...props}
    >
      {children}
      {showClose ? (
        <DialogPrimitive.Close
          aria-label="סגירה"
          className="absolute end-2 top-2 inline-flex h-11 w-11 items-center justify-center rounded-[var(--radius-btn-sm)] text-muted-foreground transition-colors hover:bg-secondary hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring cursor-pointer lg:end-3.5 lg:top-3.5 lg:h-8 lg:w-8"
        >
          <X className="h-4 w-4" strokeWidth={1.75} />
        </DialogPrimitive.Close>
      ) : null}
    </DialogPrimitive.Content>
  </SheetPortal>
));
SheetContent.displayName = DialogPrimitive.Content.displayName;

export function SheetHeader({className, ...props}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-col gap-1 border-b border-border px-5 py-4 pe-14 text-start lg:pe-12',
        className,
      )}
      {...props}
    />
  );
}

export function SheetBody({className, ...props}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn('mech-scroll-region flex-1 overflow-y-auto px-5 py-4', className)}
      {...props}
    />
  );
}

export function SheetFooter({className, ...props}: React.HTMLAttributes<HTMLDivElement>) {
  return (
    <div
      className={cn(
        'flex flex-wrap items-center justify-end gap-2 border-t border-border bg-[var(--surface-footer)] px-5 py-3.5 pb-safe-bottom',
        className,
      )}
      {...props}
    />
  );
}

export const SheetTitle = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Title>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Title>
>(({className, ...props}, ref) => (
  <DialogPrimitive.Title
    ref={ref}
    className={cn('mech-card-title text-foreground', className)}
    {...props}
  />
));
SheetTitle.displayName = DialogPrimitive.Title.displayName;

export const SheetDescription = React.forwardRef<
  React.ComponentRef<typeof DialogPrimitive.Description>,
  React.ComponentPropsWithoutRef<typeof DialogPrimitive.Description>
>(({className, ...props}, ref) => (
  <DialogPrimitive.Description
    ref={ref}
    className={cn('mech-secondary text-muted-foreground', className)}
    {...props}
  />
));
SheetDescription.displayName = DialogPrimitive.Description.displayName;
