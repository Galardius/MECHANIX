import * as React from 'react';
import {QrScannerProvider, useQrScanner} from '@/app/providers/QrScannerContext';
import {AppSidebar} from '@/components/navigation/AppSidebar';
import {AppHeader} from '@/components/navigation/AppHeader';
import {MobileNavigation} from '@/components/navigation/MobileNavigation';
import {QrScannerDialog} from '@/components/navigation/QrScannerDialog';
import {OfflineBanner} from '@/components/pwa/OfflineBanner';

export interface AppShellProps {
  readonly children: React.ReactNode;
}

function AppShellInner({children}: AppShellProps) {
  const {isOpen, autoStartCamera, openQrScanner, setQrOpen} = useQrScanner();

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <AppSidebar />

      <div className="flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader onOpenQrScanner={() => openQrScanner({autoStartCamera: false})} />
        <OfflineBanner />

        <main
          id="main-content"
          className="flex-1 min-w-0 overflow-y-auto pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom,0px)+1rem)] lg:pb-6"
        >
          {children}
        </main>
      </div>

      <MobileNavigation onOpenQrScanner={() => openQrScanner({autoStartCamera: true})} />
      <QrScannerDialog
        open={isOpen}
        onOpenChange={setQrOpen}
        autoStartCamera={autoStartCamera}
      />
    </div>
  );
}

export function AppShell({children}: AppShellProps) {
  return (
    <QrScannerProvider>
      <AppShellInner>{children}</AppShellInner>
    </QrScannerProvider>
  );
}
