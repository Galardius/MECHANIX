import * as React from 'react';

export interface OpenQrScannerOptions {
  readonly autoStartCamera?: boolean;
}

export interface QrScannerContextValue {
  readonly isOpen: boolean;
  readonly autoStartCamera: boolean;
  readonly openQrScanner: (options?: OpenQrScannerOptions) => void;
  readonly closeQrScanner: () => void;
  readonly setQrOpen: (open: boolean) => void;
}

const QrScannerContext = React.createContext<QrScannerContextValue | null>(null);

export function QrScannerProvider({children}: {readonly children: React.ReactNode}) {
  const [isOpen, setIsOpen] = React.useState(false);
  const [autoStartCamera, setAutoStartCamera] = React.useState(false);

  const openQrScanner = React.useCallback((options?: OpenQrScannerOptions) => {
    setAutoStartCamera(Boolean(options?.autoStartCamera));
    setIsOpen(true);
  }, []);

  const closeQrScanner = React.useCallback(() => {
    setIsOpen(false);
    setAutoStartCamera(false);
  }, []);

  const setQrOpen = React.useCallback((open: boolean) => {
    setIsOpen(open);
    if (!open) {
      setAutoStartCamera(false);
    }
  }, []);

  // Preserve compatibility with legacy custom event callers
  React.useEffect(() => {
    const onOpenQr = () => openQrScanner({autoStartCamera: true});
    window.addEventListener('mechanix:open-qr', onOpenQr);
    return () => window.removeEventListener('mechanix:open-qr', onOpenQr);
  }, [openQrScanner]);

  const value = React.useMemo<QrScannerContextValue>(
    () => ({isOpen, autoStartCamera, openQrScanner, closeQrScanner, setQrOpen}),
    [isOpen, autoStartCamera, openQrScanner, closeQrScanner, setQrOpen],
  );

  return <QrScannerContext.Provider value={value}>{children}</QrScannerContext.Provider>;
}

export function useQrScanner(): QrScannerContextValue {
  const ctx = React.useContext(QrScannerContext);
  if (!ctx) {
    return {
      isOpen: false,
      autoStartCamera: false,
      openQrScanner: () => {
        window.dispatchEvent(new CustomEvent('mechanix:open-qr'));
      },
      closeQrScanner: () => {},
      setQrOpen: () => {},
    };
  }
  return ctx;
}
