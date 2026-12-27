import * as React from 'react';
import {useNavigate, useSearch} from '@tanstack/react-router';
import {useAppAuth} from '@/app/providers/AuthProvider';
import {sanitizeReturnTo} from '@/services/authClient';
import {AuthLoadingState, AuthStateCard} from './AuthStatusScreen';
import {LoginFormView} from './LoginFormView';

const LazyClerkLoginFlow = React.lazy(() =>
  import('./ClerkLoginFlow').then((m) => ({default: m.ClerkLoginFlow})),
);

export function LoginPage() {
  const navigate = useNavigate();
  const auth = useAppAuth();
  const search = useSearch({strict: false}) as {readonly returnTo?: string};
  const safeDestination = React.useMemo(() => sanitizeReturnTo(search.returnTo), [search.returnTo]);

  const [demoNotice, setDemoNotice] = React.useState<string | null>(null);

  const navigateToDestination = React.useCallback(() => {
    void navigate({to: safeDestination, replace: true});
  }, [navigate, safeDestination]);

  React.useEffect(() => {
    if (auth.mode === 'clerk' && auth.status === 'authenticated') {
      navigateToDestination();
    }
  }, [auth.mode, auth.status, navigateToDestination]);

  if (auth.mode === 'clerk') {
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

    if (auth.status === 'loading' || auth.status === 'verifying' || auth.status === 'authenticated') {
      return (
        <AuthLoadingState
          label={auth.status === 'verifying' ? 'מאמת הרשאת גישה...' : 'טוען מערכת כניסה...'}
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
          message={auth.errorMessage ?? 'יש לצאת ולהתחבר מחדש כדי להמשיך.'}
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
          message={auth.errorMessage ?? 'לא ניתן להשלים את הכניסה כעת.'}
          onRetry={auth.canRetry ? auth.retry : undefined}
          onSignOut={() => void auth.logout()}
          isSigningOut={auth.isLoggingOut}
        />
      );
    }

    if (!auth.clerkMounted) {
      return (
        <LoginFormView
          onSubmitCredentials={async () => {
            const exchanged = await auth.exchangeAfterSignIn();
            if (exchanged) navigateToDestination();
          }}
        />
      );
    }

    return (
      <React.Suspense fallback={<AuthLoadingState label="טוען מערכת כניסה..." />}>
        <LazyClerkLoginFlow onAuthenticated={navigateToDestination} />
      </React.Suspense>
    );
  }

  return (
    <LoginFormView
      notice={demoNotice}
      onSubmitCredentials={() => {
        setDemoNotice(null);
        navigateToDestination();
      }}
      onForgotPassword={() => {
        setDemoNotice('איפוס סיסמה פעיל בחיבור למצב אימות אמיתי (Clerk) בלבד.');
      }}
      footerNote="מצב הדגמה מקומי — אימות זהות מופעל בחיבור ל־Clerk בלבד."
    />
  );
}
