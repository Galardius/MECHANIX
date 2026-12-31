import * as React from 'react';
import {useRouterState} from '@tanstack/react-router';
import {QrScannerProvider, useQrScanner} from '@/app/providers/QrScannerContext';
import {AppSidebar} from '@/components/navigation/AppSidebar';
import {AppHeader} from '@/components/navigation/AppHeader';
import {MobileNavigation} from '@/components/navigation/MobileNavigation';
import {QrScannerDialog} from '@/components/navigation/QrScannerDialog';
import {OfflineBanner} from '@/components/pwa/OfflineBanner';
import {scheduleIdlePreload} from '@/routes/preload';

export interface AppShellProps {
  readonly children: React.ReactNode;
}

function AppShellInner({children}: AppShellProps) {
  const {isOpen, autoStartCamera, openQrScanner, setQrOpen} = useQrScanner();
  const pathname = useRouterState({select: (s) => s.location.pathname});

  React.useEffect(() => scheduleIdlePreload(), []);

  return (
    <div dir="rtl" className="flex h-dvh w-full overflow-hidden bg-background text-foreground">
      <AppSidebar onOpenQrScanner={() => openQrScanner({autoStartCamera: false})} />

      <div className="mech-canvas-grid flex h-full min-w-0 flex-1 flex-col overflow-hidden">
        <AppHeader />
        <OfflineBanner />

        <main
          id="main-content"
          className="flex-1 min-w-0 overflow-y-auto pb-[calc(var(--bottom-nav-height)+env(safe-area-inset-bottom,0px)+1rem)] lg:pb-6"
        >
          <div key={pathname} className="mech-animate-page">
            {children}
          </div>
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
