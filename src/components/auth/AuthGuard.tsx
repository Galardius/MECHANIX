import * as React from 'react';
import {useNavigate, useRouterState} from '@tanstack/react-router';
import {useAppAuth} from '@/app/providers/AuthProvider';
import {AuthLoadingState, AuthStateCard} from '@/features/auth/AuthStatusScreen';
import {sanitizeReturnTo} from '@/services/authClient';

export interface AuthGuardProps {
  readonly children: React.ReactNode;
}

/**
 * Route protection boundary for authenticated application routes.
 * - In default `demo` mode: transparent pass-through with zero DOM/visual overhead.
 * - In `clerk` mode: blocks rendering until MECHANIX verifies an active internal session.
 *   Never flashes unauthorized content, never loops redirects, and never falls back to Demo.
 */
export function AuthGuard({children}: AuthGuardProps) {
  const auth = useAppAuth();
  const navigate = useNavigate();
  const href = useRouterState({select: (s) => s.location.href});
  const pathname = useRouterState({select: (s) => s.location.pathname});

  const isClerkMode = auth.mode === 'clerk';
  const shouldRedirectToLogin =
    isClerkMode && auth.status === 'unauthenticated' && pathname !== '/login';

  React.useEffect(() => {
    if (!shouldRedirectToLogin) return;
    const target = sanitizeReturnTo(href);
    void navigate({
      to: '/login',
      search: target !== '/' ? {returnTo: target} : {},
      replace: true,
    });
  }, [href, navigate, shouldRedirectToLogin]);

  if (!isClerkMode || auth.status === 'demo') {
    return <>{children}</>;
  }

  if (auth.status === 'misconfigured') {
    return (
      <AuthStateCard
        variant="misconfigured"
        title="תצורת האימות אינה תקינה"
        message={
          auth.errorMessage ??
          'מצב האימות הוגדר ל־Clerk אך ההגדרות הנדרשות חסרות או שגויות. המערכת לא תעבור אוטומטית למצב הדגמה.'
        }
      />
    );
  }

  if (auth.status === 'loading' || auth.status === 'verifying' || shouldRedirectToLogin) {
    return (
      <AuthLoadingState
        label={auth.status === 'verifying' ? 'מאמת הרשאת גישה...' : 'בודק מצב התחברות...'}
      />
    );
  }

  if (auth.status === 'unauthorized') {
    return (
      <AuthStateCard
        variant="unauthorized"
        title="אין הרשאת גישה למערכת"
        message={
          auth.errorMessage ??
          'החשבון אינו משויך למשתמש פעיל במערכת MECHANIX. יש לפנות למנהל המערכת.'
        }
        onSignOut={() => void auth.logout()}
        isSigningOut={auth.isLoggingOut}
      />
    );
  }

  if (auth.status === 'revoked') {
    return (
      <AuthStateCard
        variant="revoked"
        title="המושב בוטל או פג תוקפו"
        message={
          auth.errorMessage ?? 'המושב הפעיל בוטל. יש לצאת ולהתחבר מחדש כדי להמשיך.'
        }
        onSignOut={() => void auth.signOutAndRestart()}
        isSigningOut={auth.isLoggingOut}
        signOutLabel="התחברות מחדש"
      />
    );
  }

  if (auth.status === 'error') {
    return (
      <AuthStateCard
        variant="error"
        title="שגיאה באימות הגישה"
        message={auth.errorMessage ?? 'לא ניתן להשלים את בדיקת הגישה כעת.'}
        onRetry={auth.canRetry ? auth.retry : undefined}
        onSignOut={() => void auth.logout()}
        isSigningOut={auth.isLoggingOut}
      />
    );
  }

  return <>{children}</>;
}
