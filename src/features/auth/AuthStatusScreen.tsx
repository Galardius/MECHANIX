import * as React from 'react';
import {AlertCircle, LogOut, Moon, RefreshCw, ShieldAlert, Sun} from 'lucide-react';
import {APP_BRAND_NAME} from '@shared/constants/labels';
import {useTheme} from '@/app/providers/ThemeProvider';
import {CardContent, CardHeader} from '@/components/ui/card';
import {SpotlightCard} from '@/components/motion/SpotlightCard';
import {Button} from '@/components/ui/button';
import {ICON_STROKE_WIDTH} from '@/components/navigation/navIcons';

/**
 * MECHANIX X brand mark for auth surfaces (pure currentColor SVG).
 * Same geometry as public/mechanix-x-mark.svg, scaled to the 28-unit viewBox.
 */
export function MechanixBrandEmblem({className = 'h-5 w-5'}: {readonly className?: string}) {
  return (
    <svg
      viewBox="0 0 28 28"
      fill="none"
      aria-hidden="true"
      className={className}
    >
      <polyline
        points="23.8,3.73 14,15.4 23.33,23.8"
        stroke="currentColor"
        strokeWidth="3.27"
        strokeLinejoin="miter"
        strokeLinecap="butt"
      />
      <polyline
        points="4.67,4.2 14,12.6 4.2,24.27"
        stroke="currentColor"
        strokeWidth="3.27"
        strokeLinejoin="miter"
        strokeLinecap="butt"
      />
      <polyline
        points="14,15.4 23.33,23.8"
        stroke="currentColor"
        strokeWidth="3.27"
        strokeLinejoin="miter"
        strokeLinecap="butt"
      />
    </svg>
  );
}

export interface AuthCenteredLayoutProps {
  readonly children: React.ReactNode;
  readonly footerNote?: React.ReactNode;
  readonly maxWidthClassName?: string;
}

/**
 * Clean RTL centered shell shared by the login screen and every auth lifecycle state.
 * Features a sharp masked architectural grid, 1px top horizon accent, and floating theme toggle.
 */
export function AuthCenteredLayout({
  children,
  footerNote,
  maxWidthClassName = 'max-w-[396px]',
}: AuthCenteredLayoutProps) {
  const {resolvedDark, toggleLightDark} = useTheme();
  const isDark = resolvedDark;

  return (
    <main
      dir="rtl"
      className="mech-auth-surface flex min-h-dvh flex-col items-center justify-center px-4 py-8 sm:py-10"
    >
      <div className="fixed end-4 top-4 z-[var(--z-sticky)]">
        <Button
          type="button"
          variant="ghost"
          size="icon-sm"
          onClick={toggleLightDark}
          aria-label={isDark ? 'מעבר למצב בהיר' : 'מעבר למצב כהה'}
          className="mech-floating-btn h-9 w-9 rounded-full text-muted-foreground hover:text-foreground"
        >
          {isDark ? (
            <Sun className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
          )}
        </Button>
      </div>

      <div className={`mech-animate-auth-enter w-full ${maxWidthClassName} space-y-4`}>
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
  subtitle,
  children,
  stepKey,
}: {
  readonly title: string;
  readonly subtitle?: string;
  readonly children: React.ReactNode;
  readonly stepKey?: string;
}) {
  return (
    <SpotlightCard luminous className="mech-auth-card">
      {/* Subtle traveling specular beam along top bezel */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-0 top-0 z-10 h-px overflow-hidden"
      >
        <div className="mech-auth-beam-sweep h-full w-2/5 bg-gradient-to-r from-transparent via-primary/80 to-transparent" />
      </div>

      {/* Subtle architectural corner precision brackets */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute start-2.5 top-2.5 z-10 h-2 w-2 border-s border-t border-primary/30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute end-2.5 top-2.5 z-10 h-2 w-2 border-e border-t border-primary/30"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute start-2.5 bottom-2.5 z-10 h-2 w-2 border-s border-b border-primary/20"
      />
      <span
        aria-hidden="true"
        className="pointer-events-none absolute end-2.5 bottom-2.5 z-10 h-2 w-2 border-e border-b border-primary/20"
      />

      <div key={stepKey} className={stepKey ? 'mech-animate-panel' : undefined}>
        <CardHeader className="items-center space-y-2 px-6 pt-7 pb-5 text-center sm:px-7 sm:pt-8">
          <div className="mech-auth-emblem mb-1 flex h-11 w-11 items-center justify-center rounded-[12px] text-[var(--interactive-fg)]">
            <MechanixBrandEmblem className="h-6 w-6" />
          </div>
          <div className="mech-auth-wordmark text-foreground">{APP_BRAND_NAME}</div>
          <div className="space-y-0.5 pt-0.5">
            <h1 className="mech-section-title text-foreground">{title}</h1>
            {subtitle ? (
              <p className="text-[length:var(--fs-badge)] text-muted-foreground">{subtitle}</p>
            ) : null}
          </div>
        </CardHeader>

        <div aria-hidden="true" className="mech-auth-divider mx-6 mb-5 sm:mx-7" />

        <CardContent className="px-6 pt-0 pb-7 sm:px-7 sm:pb-8">{children}</CardContent>
      </div>
    </SpotlightCard>
  );
}

/**
 * Borderless floating loading state directly over the architectural canvas.
 * Avoids a heavy boxy transition before the login card or dashboard appears.
 */
export function AuthLoadingState({label = 'מאמת גישה למערכת...'}: {readonly label?: string}) {
  return (
    <AuthCenteredLayout maxWidthClassName="max-w-xs">
      <div className="flex flex-col items-center justify-center py-6 text-center">
        <div className="mech-auth-emblem mb-4 flex h-12 w-12 items-center justify-center rounded-[14px] text-[var(--interactive-fg)]">
          <MechanixBrandEmblem className="h-6 w-6" />
        </div>
        <div className="mech-auth-wordmark text-foreground">{APP_BRAND_NAME}</div>

        <div
          aria-hidden="true"
          className="mt-5 h-[2px] w-40 overflow-hidden rounded-full bg-border/65"
        >
          <div className="mech-auth-loading-bar h-full w-2/5 rounded-full bg-gradient-to-r from-transparent via-primary to-transparent" />
        </div>

        <output className="mt-3.5 text-[length:var(--fs-secondary)] text-muted-foreground">
          {label}
        </output>
      </div>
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
      <SpotlightCard luminous className="mech-auth-card">
        <CardHeader className="items-center space-y-3 px-6 pt-7 pb-4 text-center sm:px-7 sm:pt-8">
          <div className="mech-auth-wordmark text-foreground">{APP_BRAND_NAME}</div>
          <div className="flex h-10 w-10 items-center justify-center rounded-full border border-[var(--status-error-border)] bg-[var(--status-error-bg)] text-[var(--status-error-fg)]">
            <Icon className="h-5 w-5" strokeWidth={ICON_STROKE_WIDTH} aria-hidden="true" />
          </div>
          <h1 className="mech-section-title text-foreground">{title}</h1>
        </CardHeader>
        <div aria-hidden="true" className="mech-auth-divider mx-6 mb-4 sm:mx-7" />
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
                  className="min-h-[var(--control-h-md)] w-full lg:min-h-[var(--control-h-lg)]"
                >
                  <RefreshCw className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} />
                  <span>ניסיון חוזר</span>
                </Button>
              ) : null}
              {onSignOut ? (
                <Button
                  type="button"
                  variant={onRetry ? 'secondary' : 'default'}
                  onClick={onSignOut}
                  loading={isSigningOut}
                  className="min-h-[var(--control-h-md)] w-full lg:min-h-[var(--control-h-lg)]"
                >
                  <LogOut className="h-4 w-4" strokeWidth={ICON_STROKE_WIDTH} />
                  <span>{signOutLabel}</span>
                </Button>
              ) : null}
            </div>
          ) : null}
        </CardContent>
      </SpotlightCard>
    </AuthCenteredLayout>
  );
}
