import * as React from 'react';
import {AlertCircle, Loader2, LogOut, RefreshCw, ShieldAlert} from 'lucide-react';
import {APP_BRAND_NAME} from '@shared/constants/labels';
import {Card, CardContent, CardHeader} from '@/components/ui/card';
import {Button} from '@/components/ui/button';
import {ICON_STROKE_WIDTH} from '@/components/navigation/navIcons';

export interface AuthCenteredLayoutProps {
  readonly children: React.ReactNode;
  readonly footerNote?: React.ReactNode;
}

/**
 * Restrained RTL centered shell shared by the login screen and auth lifecycle states.
 * Uses a single surface card with existing semantic tokens — zero nested cards,
 * zero decorative illustrations, and zero application version numbers.
 */
export function AuthCenteredLayout({children, footerNote}: AuthCenteredLayoutProps) {
  return (
    <main className="flex min-h-dvh flex-col items-center justify-center bg-background px-4 py-8">
      <div className="w-full max-w-[400px] space-y-4">
        {children}
        {footerNote ? (
          <p className="text-center text-[length:var(--fs-badge)] text-muted-foreground leading-relaxed">
            {footerNote}
          </p>
        ) : null}
      </div>
    </main>
  );
}

export function AuthLoadingState({label = 'מאמת גישה למערכת...'}: {readonly label?: string}) {
  return (
    <AuthCenteredLayout>
      <Card>
        <CardHeader className="items-center text-center pb-2">
          <div className="mech-wordmark text-foreground">{APP_BRAND_NAME}</div>
        </CardHeader>
        <CardContent className="pt-2 pb-6">
          <output className="flex flex-col items-center justify-center gap-3 text-center text-[length:var(--fs-secondary)] text-muted-foreground">
            <Loader2
              className="h-5 w-5 animate-spin text-[var(--interactive-fg)]"
              strokeWidth={ICON_STROKE_WIDTH}
              aria-hidden="true"
            />
            <span>{label}</span>
          </output>
        </CardContent>
      </Card>
    </AuthCenteredLayout>
  );
}

export interface AuthStateCardProps {
  readonly variant: 'unauthorized' | 'revoked' | 'error' | 'misconfigured';
  readonly title: string;
  readonly message: string;
  readonly onRetry?: () => void;
  readonly onSignOut?: () => void;
  readonly isSigningOut?: boolean;
  readonly signOutLabel?: string;
}

export function AuthStateCard({
  variant,
  title,
  message,
  onRetry,
  onSignOut,
  isSigningOut = false,
  signOutLabel = 'יציאה מהמערכת',
}: AuthStateCardProps) {
  const Icon = variant === 'error' ? AlertCircle : ShieldAlert;

  return (
    <AuthCenteredLayout>
      <Card>
        <CardHeader className="items-center space-y-4 pb-3 text-center">
          <div className="mech-wordmark text-foreground">{APP_BRAND_NAME}</div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]">
            <Icon className="h-5 w-5" strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
          </div>
          <h1 className="mech-section-title text-foreground">{title}</h1>
        </CardHeader>
        <CardContent className="space-y-5 text-center">
          <p className="text-[length:var(--fs-secondary)] text-muted-foreground leading-relaxed">
            {message}
          </p>
          {onRetry || onSignOut ? (
            <div className="flex flex-col gap-2.5">
              {onRetry ? (
                <Button type="button" onClick={onRetry} className="w-full">
                  <RefreshCw className="h-[var(--icon-btn)] w-[var(--icon-btn)]" strokeWidth={ICON_STROKE_WIDTH} />
                  <span>ניסיון חוזר</span>
                </Button>
              ) : null}
              {onSignOut ? (
                <Button
                  type="button"
                  variant={onRetry ? 'secondary' : 'default'}
                  onClick={onSignOut}
                  loading={isSigningOut}
                  className="w-full"
                >
                  <LogOut className="h-[var(--icon-btn)] w-[var(--icon-btn)]" strokeWidth={ICON_STROKE_WIDTH} />
                  <span>{signOutLabel}</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </Card>
    </AuthCenteredLayout>
  );
}
