import {Toaster as SonnerToaster} from 'sonner';
import {useTheme} from '@/app/providers/ThemeProvider';

export function Toaster() {
  const {resolvedDark} = useTheme();

  return (
    <SonnerToaster
      dir="rtl"
      position="bottom-left"
      theme={resolvedDark ? 'dark' : 'light'}
      toastOptions={{
        classNames: {
          toast:
            'rounded-[var(--radius-dropdown)] border border-border bg-popover text-popover-foreground shadow-[var(--shadow-popover)] font-sans',
          title: 'text-[length:var(--fs-table)] font-medium',
          description: 'text-[length:var(--fs-secondary)] text-muted-foreground',
        },
      }}
    />
  );
}
