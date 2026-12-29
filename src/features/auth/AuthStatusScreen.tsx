import * as React from 'react';
import {AlertCircle, Loader2, LogOut, RefreshCw, ShieldAlert} from 'lucide-react';
import {APP_BRAND_NAME} from '@shared/constants/labels';
import {Card, CardContent, CardHeader} from '@/components/ui/card';
import {SpotlightCard} from '@/components/motion/SpotlightCard';
import {Button} from '@/components/ui/button';
import {ICON_STROKE_WIDTH} from '@/components/navigation/navIcons';

export interface AuthCenteredLayoutProps {
  readonly children: React.ReactNode;
  readonly footerNote?: React.ReactNode;
}

/**
 * Refined RTL centered shell shared by the login screen and every auth lifecycle state.
 * Features a subtle semantic radial illumination and architectural dot grid behind a single card.
 */
export function AuthCenteredLayout({children, footerNote}: AuthCenteredLayoutProps) {
  return (
    <main className="mech-auth-surface mech-canvas-grid flex min-h-dvh flex-col items-center justify-center px-4 py-8 sm:py-10">
      <div className="mech-animate-auth-enter w-full max-w-[412px] space-y-4">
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

export function AuthCardShell({
  title,
  children,
  stepKey,
}: {
  readonly title: string;
  readonly children: React.ReactNode;
  readonly stepKey?: string;
}) {
  return (
    <SpotlightCard luminous className="mech-auth-card">
      <div key={stepKey} className={stepKey ? 'mech-animate-panel' : undefined}>
        <CardHeader className="items-center space-y-2.5 px-6 pt-7 pb-6 text-center sm:px-7 sm:pt-8">
          <div className="mech-auth-wordmark text-foreground">{APP_BRAND_NAME}</div>
          <h1 className="mech-section-title text-foreground">{title}</h1>
        </CardHeader>
        <CardContent className="px-6 pt-0 pb-7 sm:px-7 sm:pb-8">{children}</CardContent>
      </div>
    </SpotlightCard>
  );
}

export function AuthLoadingState({label = 'מאמת גישה למערכת...'}: {readonly label?: string}) {
  return (
    <AuthCenteredLayout>
      <Card className="mech-auth-card">
        <CardHeader className="items-center px-6 pt-7 pb-3 text-center sm:px-7 sm:pt-8">
          <div className="mech-auth-wordmark text-foreground">{APP_BRAND_NAME}</div>
        </CardHeader>
        <CardContent className="px-6 pt-1 pb-8 sm:px-7">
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
      <Card className="mech-auth-card">
        <CardHeader className="items-center space-y-3.5 px-6 pt-7 pb-3 text-center sm:px-7 sm:pt-8">
          <div className="mech-auth-wordmark text-foreground">{APP_BRAND_NAME}</div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]">
            <Icon className="h-5 w-5" strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
          </div>
          <h1 className="mech-section-title text-foreground">{title}</h1>
        </CardHeader>
        <CardContent className="space-y-5 px-6 pt-0 pb-7 text-center sm:px-7 sm:pb-8">
          <p className="text-[length:var(--fs-secondary)] text-muted-foreground leading-relaxed">
            {message}
          </p>
          {onRetry || onSignOut ? (
            <div className="flex flex-col gap-2.5">
              {onRetry ? (
                <Button
                  type="button"
                  onClick={onRetry}
                  className="min-h-[var(--control-h-lg)] w-full lg:min-h-[var(--control-h-xl)]"
                >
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
                  className="min-h-[var(--control-h-lg)] w-full lg:min-h-[var(--control-h-xl)]"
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
