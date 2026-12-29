import * as React from 'react';
import {AppSidebar} from '@/components/navigation/AppSidebar';
import {AppHeader} from '@/components/navigation/AppHeader';
import {MobileNavigation} from '@/components/navigation/MobileNavigation';
import {QrScannerDialog} from '@/components/navigation/QrScannerDialog';

export interface AppShellProps {
  readonly children: React.ReactNode;
}

export function AppShell({children}: AppShellProps) {
  const [qrOpen, setQrOpen] = React.useState(false);

  // Listen to custom event so Quick Actions on Dashboard can also open the shared QR Scanner
  React.useEffect(() => {
    const onOpenQr = () => setQrOpen(true);
    window.addEventListener('mechanix:open-qr', onOpenQr);
    return () => window.removeEventListener('mechanix:open-qr', onOpenQr);
  }, []);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <AppSidebar />

      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader onOpenQrScanner={() => setQrOpen(true)} />

        <main
          id="main-content"
          className="flex-1 min-w-0 overflow-y-auto pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom,0px)+1rem)] lg:pb-6"
        >
          {children}
        </main>
      </div>

      <MobileNavigation onOpenQrScanner={() => setQrOpen(true)} />
      <QrScannerDialog open={qrOpen} onOpenChange={setQrOpen} />
    </div>
  );
}
