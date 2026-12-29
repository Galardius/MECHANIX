import {afterEach, describe, expect, it, vi} from 'vitest';
import {render, screen, waitFor, within} from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import {RouterProvider, createMemoryHistory, createRouter} from '@tanstack/react-router';
import type {AuthenticatedPrincipal} from '@shared/schemas/api';
import {AppProviders, createAppQueryClient} from '@/app/providers/AppProviders';
import type {ExternalProviderSessionSnapshot} from '@/app/providers/AuthProvider';
import {UI_PREFS_STORAGE_KEY} from '@/app/providers/ThemeProvider';
import {DEMO_INSPECTION_DRAFTS_STORAGE_KEY} from '@/services/demoInspectionDraftRepository';
import {ApiClientError} from '@/services/apiClient';
import type {AuthApiClient} from '@/services/authClient';
import {router as baseRouter} from '@/routes/router';

const SYNTHETIC_PRINCIPAL: AuthenticatedPrincipal = {
  userId: 'usr-syn-tech-1',
  username: 'syn.tech',
  fullName: 'טכנאי סינתטי',
  role: 'technician',
  unitId: 'unit-em',
  unitName: 'אלקטרו־מכניקה',
  email: 'tech@example.test',
  phone: '050-0000001',
  sessionId: 'sess-syn-1',
  permissions: ['view_portal', 'execute_inspection'],
};

function makeSnapshot(overrides: Partial<ExternalProviderSessionSnapshot> = {}): ExternalProviderSessionSnapshot {
  return {
    isLoaded: true,
    isSignedIn: false,
    sessionId: null,
    getToken: vi.fn(async () => 'syn.jwt.token'),
    signOut: vi.fn(async () => {}),
    ...overrides,
  };
}

function makeAuthApi(overrides: Partial<AuthApiClient> = {}): AuthApiClient {
  return {
    fetchCurrentPrincipal: vi.fn(async () => {
      throw new ApiClientError(401, 'UNAUTHORIZED', 'נדרשת התחברות מאומתת.');
    }),
    exchangeClerkSession: vi.fn(async () => SYNTHETIC_PRINCIPAL),
    logoutClerkSession: vi.fn(async () => ({revoked: true})),
    ...overrides,
  };
}

function renderWithAuth(
  initialPath: string,
  options: {
    readonly envOverride?: Readonly<Record<string, unknown>>;
    readonly authApiClient?: AuthApiClient;
    readonly testProviderSnapshot?: ExternalProviderSessionSnapshot;
    readonly queryClient?: ReturnType<typeof createAppQueryClient>;
  } = {},
) {
  const history = createMemoryHistory({initialEntries: [initialPath]});
  const testRouter = createRouter({
    routeTree: baseRouter.routeTree,
    history,
  });
  const queryClient = options.queryClient ?? createAppQueryClient();
  const isClerkTest = Boolean(options.testProviderSnapshot || options.authApiClient);

  const view = render(
    <AppProviders
      queryClient={queryClient}
      authProps={{
        ...(options.envOverride
          ? {envOverride: options.envOverride}
          : isClerkTest
            ? {configOverride: {mode: 'clerk', publishableKey: 'pk_test_synthetic_local'}}
            : {configOverride: {mode: 'demo'}}),
        authApiClient: options.authApiClient,
        testProviderSnapshot: options.testProviderSnapshot,
      }}
    >
      <RouterProvider router={testRouter} />
    </AppProviders>,
  );

  return {...view, history, queryClient, router: testRouter};
}

describe('Login screen and frontend authentication lifecycle', () => {
  afterEach(() => {
    vi.clearAllMocks();
    window.localStorage.clear();
  });

  it('renders the official Hebrew RTL login screen with no registration, social logins, or version numbers', async () => {
    const user = userEvent.setup();
    renderWithAuth('/login');

    expect(await screen.findByRole('heading', {name: 'כניסה למערכת'})).toBeInTheDocument();
    expect(screen.getByText('MECHANIX')).toBeInTheDocument();
    expect(screen.getByLabelText('כתובת דוא״ל')).toBeInTheDocument();
    expect(screen.getByLabelText('סיסמה')).toHaveAttribute('type', 'password');
    expect(screen.getByRole('button', {name: 'כניסה'})).toBeInTheDocument();
    expect(screen.getByRole('button', {name: 'שכחת סיסמה?'})).toBeInTheDocument();

    // Forbidden elements check
    expect(screen.queryByText(/הרשמה|יצירת חשבון|Google|GitHub|Apple/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/0\.1\.0|v\d+\.\d+/i)).not.toBeInTheDocument();

    // Password visibility toggle
    const toggle = screen.getByRole('button', {name: 'הצגת סיסמה'});
    expect(toggle).toHaveAttribute('aria-pressed', 'false');
    await user.click(toggle);
    expect(screen.getByLabelText('סיסמה')).toHaveAttribute('type', 'text');
    expect(screen.getByRole('button', {name: 'הסתרת סיסמה'})).toHaveAttribute('aria-pressed', 'true');

    // Validation messages in Hebrew with ARIA association
    await user.click(screen.getByRole('button', {name: 'כניסה'}));
    expect(await screen.findByText('יש להזין כתובת דוא״ל.')).toBeInTheDocument();
    expect(screen.getByText('יש להזין סיסמה.')).toBeInTheDocument();
    expect(screen.getByLabelText('כתובת דוא״ל')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('כתובת דוא״ל')).toHaveAttribute('aria-describedby', 'login-email-error');
  });

  it('fails closed on invalid or secret-leaking client auth configuration without Demo fallback', async () => {
    renderWithAuth('/', {
      envOverride: {
        VITE_AUTH_MODE: 'clerk',
        VITE_CLERK_PUBLISHABLE_KEY: 'sk_test_must_never_be_in_client',
      },
    });

    expect(await screen.findByRole('heading', {name: 'תצורת האימות אינה תקינה'})).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: 'דף הבית'})).not.toBeInTheDocument();
    expect(document.body.textContent).not.toContain('sk_test_must_never_be_in_client');
  });

  it('shows loading state before provider initializes and prevents unauthorized content flash', async () => {
    renderWithAuth('/equipment', {
      testProviderSnapshot: makeSnapshot({isLoaded: false}),
      authApiClient: makeAuthApi(),
    });

    expect(await screen.findByText('בודק מצב התחברות...')).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: 'ציוד ומכונות'})).not.toBeInTheDocument();
  });

  it('redirects unauthenticated Clerk-mode route access to /login preserving returnTo', async () => {
    const {router} = renderWithAuth('/equipment?status=down', {
      testProviderSnapshot: makeSnapshot({isLoaded: true, isSignedIn: false}),
      authApiClient: makeAuthApi(),
    });

    await waitFor(() => {
      expect(router.state.location.pathname).toBe('/login');
      expect((router.state.location.search as {returnTo?: string}).returnTo).toBe('/equipment?status=down');
    });
    expect(screen.queryByRole('heading', {name: 'ציוד ומכונות'})).not.toBeInTheDocument();
  });

  it('restores an existing valid MECHANIX session via /api/v1/me without calling exchange', async () => {
    const api = makeAuthApi({
      fetchCurrentPrincipal: vi.fn(async () => SYNTHETIC_PRINCIPAL),
    });

    renderWithAuth('/profile', {
      testProviderSnapshot: makeSnapshot({isLoaded: true, isSignedIn: true, sessionId: 'clerk-sid-restore'}),
      authApiClient: api,
    });

    expect(await screen.findByRole('heading', {name: 'פרופיל אישי'})).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('טכנאי סינתטי')).toBeInTheDocument();
    expect(api.fetchCurrentPrincipal).toHaveBeenCalledTimes(1);
    expect(api.exchangeClerkSession).not.toHaveBeenCalled();
    // Demo profile switcher MUST be hidden in Clerk mode
    expect(screen.queryByText(/החלפת פרופיל הדגמה/)).not.toBeInTheDocument();
  });

  it('exchanges a Clerk JWT once when /me returns 401 and denies unmapped identities without Demo fallback', async () => {
    const api = makeAuthApi({
      exchangeClerkSession: vi.fn(async () => {
        throw new ApiClientError(401, 'UNAUTHORIZED', 'אימות הזהות נכשל.');
      }),
    });

    renderWithAuth('/', {
      testProviderSnapshot: makeSnapshot({isLoaded: true, isSignedIn: true, sessionId: 'clerk-sid-unmapped'}),
      authApiClient: api,
    });

    expect(await screen.findByRole('heading', {name: 'אין הרשאת גישה למערכת'})).toBeInTheDocument();
    expect(screen.queryByRole('heading', {name: 'דף הבית'})).not.toBeInTheDocument();
    expect(api.exchangeClerkSession).toHaveBeenCalledTimes(1);
    expect(api.exchangeClerkSession).toHaveBeenCalledWith('syn.jwt.token');
  });

  it('handles revoked sessions without silently re-authenticating the unchanged provider sid', async () => {
    const api = makeAuthApi({
      exchangeClerkSession: vi.fn(async () => {
        throw new ApiClientError(401, 'UNAUTHORIZED', 'המושב בוטל ונדרשת התחברות מחדש.');
      }),
    });

    renderWithAuth('/', {
      testProviderSnapshot: makeSnapshot({isLoaded: true, isSignedIn: true, sessionId: 'clerk-sid-revoked'}),
      authApiClient: api,
    });

    expect(await screen.findByRole('heading', {name: 'המושב בוטל או פג תוקפו'})).toBeInTheDocument();
    expect(api.exchangeClerkSession).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', {name: 'התחברות מחדש'})).toBeInTheDocument();
  });

  it('surfaces retryable error state on network outage and recovers on retry', async () => {
    const user = userEvent.setup();
    const fetchCurrentPrincipal = vi
      .fn<() => Promise<AuthenticatedPrincipal>>()
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(SYNTHETIC_PRINCIPAL);
    const api = makeAuthApi({fetchCurrentPrincipal});

    renderWithAuth('/', {
      testProviderSnapshot: makeSnapshot({isLoaded: true, isSignedIn: true, sessionId: 'clerk-sid-net'}),
      authApiClient: api,
    });

    expect(await screen.findByRole('heading', {name: 'שגיאה באימות הגישה'})).toBeInTheDocument();
    await user.click(screen.getByRole('button', {name: 'ניסיון חוזר'}));

    expect(await screen.findByRole('heading', {name: 'דף הבית'})).toBeInTheDocument();
    expect(fetchCurrentPrincipal).toHaveBeenCalledTimes(2);
  });

  it('clears query cache on explicit logout while preserving isolated Demo prefs and drafts', async () => {
    const user = userEvent.setup();
    window.localStorage.setItem(UI_PREFS_STORAGE_KEY, JSON.stringify({currentUserId: 'demo-tech-1', byUser: {}}));
    window.localStorage.setItem(DEMO_INSPECTION_DRAFTS_STORAGE_KEY, JSON.stringify({saved: true}));

    const queryClient = createAppQueryClient();
    queryClient.setQueryData(['user-scoped-secret'], {note: 'must-be-cleared'});

    const snapshot = makeSnapshot({
      isLoaded: true,
      isSignedIn: true,
      sessionId: 'clerk-sid-logout',
    });
    const api = makeAuthApi({
      fetchCurrentPrincipal: vi.fn(async () => SYNTHETIC_PRINCIPAL),
    });

    renderWithAuth('/profile', {
      queryClient,
      testProviderSnapshot: snapshot,
      authApiClient: api,
    });

    expect(await screen.findByRole('heading', {name: 'פרופיל אישי'})).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('טכנאי סינתטי')).toBeInTheDocument();
    expect(queryClient.getQueryData(['user-scoped-secret'])).toEqual({note: 'must-be-cleared'});

    await user.click(screen.getByRole('button', {name: 'יציאה מהמערכת'}));

    await waitFor(() => {
      expect(api.logoutClerkSession).toHaveBeenCalledTimes(1);
      expect(snapshot.signOut).toHaveBeenCalledTimes(1);
    });
    expect(queryClient.getQueryData(['user-scoped-secret'])).toBeUndefined();
    expect(window.localStorage.getItem(UI_PREFS_STORAGE_KEY)).not.toBeNull();
    expect(window.localStorage.getItem(DEMO_INSPECTION_DRAFTS_STORAGE_KEY)).not.toBeNull();
  });

  it('prevents duplicate concurrent exchange calls for the same provider session', async () => {
    let resolveExchange!: (value: AuthenticatedPrincipal) => void;
    const exchangeSpy = vi.fn(
      () =>
        new Promise<AuthenticatedPrincipal>((resolve) => {
          resolveExchange = resolve;
        }),
    );
    const api = makeAuthApi({exchangeClerkSession: exchangeSpy});
    const snapshot = makeSnapshot({
      isLoaded: true,
      isSignedIn: true,
      sessionId: 'clerk-sid-dedupe',
    });

    const {rerender} = renderWithAuth('/', {
      testProviderSnapshot: snapshot,
      authApiClient: api,
    });

    await waitFor(() => {
      expect(exchangeSpy).toHaveBeenCalledTimes(1);
    });

    // Re-render while exchange is still in flight
    rerender(
      <AppProviders
        authProps={{
          configOverride: {mode: 'clerk', publishableKey: 'pk_test_synthetic_local'},
          testProviderSnapshot: {...snapshot},
          authApiClient: api,
        }}
      >
        <div data-testid="placeholder" />
      </AppProviders>,
    );

    expect(exchangeSpy).toHaveBeenCalledTimes(1);
    resolveExchange(SYNTHETIC_PRINCIPAL);
  });

  it('clears cached data when switching identity and revokes local session when provider session expires', async () => {
    const queryClient = createAppQueryClient();
    queryClient.setQueryData(['user-scoped-item'], {owner: 'usr-syn-tech-1'});

    const logoutSpy = vi.fn(async () => ({revoked: true}));
    const api = makeAuthApi({
      fetchCurrentPrincipal: vi.fn(async () => SYNTHETIC_PRINCIPAL),
      logoutClerkSession: logoutSpy,
    });

    const {rerender} = renderWithAuth('/profile', {
      queryClient,
      testProviderSnapshot: makeSnapshot({
        isLoaded: true,
        isSignedIn: true,
        sessionId: 'clerk-sid-active',
      }),
      authApiClient: api,
    });

    expect(await screen.findByRole('heading', {name: 'פרופיל אישי'})).toBeInTheDocument();
    expect(within(screen.getByRole('main')).getByText('טכנאי סינתטי')).toBeInTheDocument();

    // Simulate provider session expiration / revocation externally
    rerender(
      <AppProviders
        queryClient={queryClient}
        authProps={{
          configOverride: {mode: 'clerk', publishableKey: 'pk_test_synthetic_local'},
          testProviderSnapshot: makeSnapshot({
            isLoaded: true,
            isSignedIn: false,
            sessionId: null,
          }),
          authApiClient: api,
        }}
      >
        <div data-testid="after-expire" />
      </AppProviders>,
    );

    await waitFor(() => {
      expect(logoutSpy).toHaveBeenCalledTimes(1);
      expect(queryClient.getQueryData(['user-scoped-item'])).toBeUndefined();
    });
  });

  it('preserves full Demo mode access without Clerk credentials', async () => {
    renderWithAuth('/', {
      envOverride: {},
    });

    expect(await screen.findByRole('heading', {name: 'דף הבית'})).toBeInTheDocument();
  });
});
