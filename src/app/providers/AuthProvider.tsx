import * as React from 'react';
import {ClerkProvider, useAuth, useClerk} from '@clerk/react';
import {useQueryClient} from '@tanstack/react-query';
import type {AuthenticatedPrincipal} from '@shared/schemas/api';
import {
  ClientAuthConfigError,
  resolveClientAuthConfig,
  type ResolvedClientAuthConfig,
} from '@/services/authConfig';
import {
  AUTH_BROADCAST_CHANNEL_NAME,
  classifyAuthError,
  createAuthApiClient,
  type AuthApiClient,
  type AuthBroadcastEvent,
} from '@/services/authClient';

export type AppAuthStatus =
  | 'demo'
  | 'loading'
  | 'verifying'
  | 'unauthenticated'
  | 'authenticated'
  | 'unauthorized'
  | 'revoked'
  | 'error'
  | 'misconfigured';

export interface AppAuthContextValue {
  readonly mode: 'demo' | 'clerk';
  readonly status: AppAuthStatus;
  readonly principal: AuthenticatedPrincipal | null;
  readonly errorMessage: string | null;
  readonly canRetry: boolean;
  readonly isLoggingOut: boolean;
  readonly clerkReady: boolean;
  readonly clerkMounted: boolean;
  readonly retry: () => void;
  readonly exchangeAfterSignIn: (explicitToken?: string | null) => Promise<boolean>;
  readonly logout: () => Promise<void>;
  readonly signOutAndRestart: () => Promise<void>;
}

const AppAuthContext = React.createContext<AppAuthContextValue | null>(null);

export interface ExternalProviderSessionSnapshot {
  readonly isLoaded: boolean;
  readonly isSignedIn: boolean | undefined;
  readonly sessionId: string | null | undefined;
  readonly getToken: () => Promise<string | null>;
  readonly signOut: () => Promise<void>;
}

function broadcastAuthEvent(event: AuthBroadcastEvent): void {
  if (typeof BroadcastChannel === 'undefined') return;
  try {
    const channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL_NAME);
    channel.postMessage(event);
    channel.close();
  } catch {
    // BroadcastChannel may be blocked in restricted browser contexts
  }
}

export interface ManagedAuthControllerProps {
  readonly children: React.ReactNode;
  readonly providerSnapshot: ExternalProviderSessionSnapshot;
  readonly authApiClient: AuthApiClient;
  readonly clerkMounted?: boolean;
  readonly onSignedOut?: () => void;
  readonly onSessionRevoked?: () => void;
}

/**
 * Provider-independent session lifecycle controller.
 * Keeps MECHANIX server session (/api/v1/me, /api/v1/auth/clerk/exchange, /api/v1/auth/clerk/logout)
 * as the single authority for application access, roles, units, and permissions.
 */
export function ManagedAuthController({
  children,
  providerSnapshot,
  authApiClient,
  clerkMounted = false,
  onSignedOut,
  onSessionRevoked,
}: ManagedAuthControllerProps) {
  const queryClient = useQueryClient();

  const [status, setStatus] = React.useState<AppAuthStatus>('loading');
  const [principal, setPrincipal] = React.useState<AuthenticatedPrincipal | null>(null);
  const [errorMessage, setErrorMessage] = React.useState<string | null>(null);
  const [canRetry, setCanRetry] = React.useState(false);
  const [isLoggingOut, setIsLoggingOut] = React.useState(false);
  const [retryCounter, setRetryCounter] = React.useState(0);

  const inFlightExchangeRef = React.useRef<Promise<boolean> | null>(null);
  const activePrincipalUserIdRef = React.useRef<string | null>(null);
  const attemptedSessionIdRef = React.useRef<string | null>(null);
  const blockedSessionIdsRef = React.useRef<Set<string>>(new Set());
  const localLogoutInProgressRef = React.useRef(false);
  const mountedRef = React.useRef(true);

  const clearCachedUserState = React.useCallback(() => {
    queryClient.clear();
  }, [queryClient]);

  const applyPrincipal = React.useCallback(
    (nextPrincipal: AuthenticatedPrincipal) => {
      if (
        activePrincipalUserIdRef.current !== null &&
        activePrincipalUserIdRef.current !== nextPrincipal.userId
      ) {
        clearCachedUserState();
      }
      activePrincipalUserIdRef.current = nextPrincipal.userId;
      if (mountedRef.current) {
        setPrincipal(nextPrincipal);
        setStatus('authenticated');
        setErrorMessage(null);
        setCanRetry(false);
      }
    },
    [clearCachedUserState],
  );

  const clearAuthenticatedState = React.useCallback(
    (nextStatus: Exclude<AppAuthStatus, 'authenticated' | 'demo'>, message: string | null, allowRetry: boolean) => {
      const hadPrincipal = activePrincipalUserIdRef.current !== null;
      activePrincipalUserIdRef.current = null;
      clearCachedUserState();
      if (mountedRef.current) {
        setPrincipal(null);
        setStatus(nextStatus);
        setErrorMessage(message);
        setCanRetry(allowRetry);
      }
      if (hadPrincipal && nextStatus === 'revoked') {
        onSessionRevoked?.();
      }
    },
    [clearCachedUserState, onSessionRevoked],
  );

  React.useEffect(() => {
    mountedRef.current = true;
    return () => {
      mountedRef.current = false;
    };
  }, []);

  // Cross-tab auth state propagation (no tokens or PII on the channel)
  React.useEffect(() => {
    if (typeof BroadcastChannel === 'undefined') return;
    let channel: BroadcastChannel;
    try {
      channel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL_NAME);
    } catch {
      return;
    }
    const handleMessage = (event: MessageEvent<unknown>) => {
      const data = event.data as Partial<AuthBroadcastEvent> | null;
      if (!data || typeof data.type !== 'string') return;
      if (data.type === 'logout') {
        if (providerSnapshot.sessionId) {
          blockedSessionIdsRef.current.add(providerSnapshot.sessionId);
        }
        attemptedSessionIdRef.current = null;
        clearAuthenticatedState('unauthenticated', null, false);
        onSignedOut?.();
      } else if (data.type === 'revoked') {
        if (providerSnapshot.sessionId) {
          blockedSessionIdsRef.current.add(providerSnapshot.sessionId);
        }
        clearAuthenticatedState(
          'revoked',
          'המושב בוטל בלשונית אחרת. יש להתחבר מחדש כדי להמשיך.',
          false,
        );
      } else if (data.type === 'authenticated' && status !== 'authenticated') {
        setRetryCounter((n) => n + 1);
      }
    };
    channel.addEventListener('message', handleMessage);
    return () => {
      channel.removeEventListener('message', handleMessage);
      channel.close();
    };
  }, [clearAuthenticatedState, onSignedOut, providerSnapshot.sessionId, status]);

  const performExchange = React.useCallback(
    async (explicitToken?: string | null): Promise<boolean> => {
      if (inFlightExchangeRef.current) {
        return inFlightExchangeRef.current;
      }

      const currentSid = providerSnapshot.sessionId ?? null;
      if (currentSid && blockedSessionIdsRef.current.has(currentSid)) {
        clearAuthenticatedState(
          'revoked',
          'המושב בוטל ונדרשת התחברות מחדש אצל ספק הזהות.',
          false,
        );
        return false;
      }

      const promise = (async () => {
        if (mountedRef.current) {
          setStatus('verifying');
          setErrorMessage(null);
          setCanRetry(false);
        }
        try {
          const token = explicitToken ?? (await providerSnapshot.getToken());
          if (!token) {
            clearAuthenticatedState('unauthenticated', null, false);
            return false;
          }
          const exchangedPrincipal = await authApiClient.exchangeClerkSession(token);
          if (currentSid) {
            attemptedSessionIdRef.current = currentSid;
          }
          applyPrincipal(exchangedPrincipal);
          broadcastAuthEvent({type: 'authenticated', at: Date.now()});
          return true;
        } catch (err) {
          const failure = classifyAuthError(err);
          if (failure.kind === 'revoked') {
            if (currentSid) {
              blockedSessionIdsRef.current.add(currentSid);
            }
            clearAuthenticatedState('revoked', failure.message, false);
            broadcastAuthEvent({type: 'revoked', at: Date.now()});
          } else if (failure.kind === 'unauthorized') {
            if (currentSid) {
              attemptedSessionIdRef.current = currentSid;
            }
            clearAuthenticatedState('unauthorized', failure.message, false);
          } else {
            clearAuthenticatedState('error', failure.message, failure.canRetry);
          }
          return false;
        } finally {
          inFlightExchangeRef.current = null;
        }
      })();

      inFlightExchangeRef.current = promise;
      return promise;
    },
    [applyPrincipal, authApiClient, clearAuthenticatedState, providerSnapshot],
  );

  // Restore/sync MECHANIX session against external provider state
  React.useEffect(() => {
    if (localLogoutInProgressRef.current) return;
    if (!providerSnapshot.isLoaded) {
      return;
    }

    const sid = providerSnapshot.sessionId ?? null;
    if (!providerSnapshot.isSignedIn || !sid) {
      // Provider session is absent / expired / signed out.
      // If MECHANIX still has an active principal in memory (or a stale cookie), revoke it cleanly.
      const hadActiveSession = activePrincipalUserIdRef.current !== null;
      attemptedSessionIdRef.current = null;
      if (hadActiveSession) {
        clearAuthenticatedState('unauthenticated', null, false);
        void authApiClient.logoutClerkSession().catch(() => {
          // Best-effort cleanup; local principal and query cache are already cleared.
        });
      } else {
        setStatus((prev) => (prev === 'unauthenticated' ? prev : 'unauthenticated'));
        setPrincipal(null);
      }
      return;
    }

    // Provider session exists — never silently re-authenticate a revoked/blocked session ID.
    if (blockedSessionIdsRef.current.has(sid)) {
      clearAuthenticatedState(
        'revoked',
        'המושב בוטל ונדרשת התחברות מחדש אצל ספק הזהות.',
        false,
      );
      return;
    }

    // Avoid duplicate restore/exchange loops for the same active session ID.
    if (activePrincipalUserIdRef.current !== null && attemptedSessionIdRef.current === sid) {
      return;
    }
    if (attemptedSessionIdRef.current === sid && inFlightExchangeRef.current) {
      return;
    }

    let cancelled = false;
    attemptedSessionIdRef.current = sid;

    void (async () => {
      if (mountedRef.current) {
        setStatus('verifying');
        setErrorMessage(null);
        setCanRetry(false);
      }
      try {
        // Prefer restoring an existing valid HttpOnly MECHANIX cookie before rotating via exchange.
        const currentPrincipal = await authApiClient.fetchCurrentPrincipal();
        if (cancelled) return;
        applyPrincipal(currentPrincipal);
      } catch (err) {
        if (cancelled) return;
        const failure = classifyAuthError(err);
        if (failure.kind === 'unauthorized' || failure.kind === 'revoked') {
          // No valid local cookie (or expired local session): attempt a single deduplicated exchange.
          await performExchange();
        } else {
          // Network or 5xx/503 outage: surface error without looping or falling back to Demo.
          attemptedSessionIdRef.current = null;
          clearAuthenticatedState('error', failure.message, failure.canRetry);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [
    applyPrincipal,
    authApiClient,
    clearAuthenticatedState,
    performExchange,
    providerSnapshot.isLoaded,
    providerSnapshot.isSignedIn,
    providerSnapshot.sessionId,
    retryCounter,
  ]);

  const logout = React.useCallback(async () => {
    if (localLogoutInProgressRef.current) return;
    localLogoutInProgressRef.current = true;
    if (mountedRef.current) {
      setIsLoggingOut(true);
    }

    const currentSid = providerSnapshot.sessionId ?? null;
    if (currentSid) {
      blockedSessionIdsRef.current.add(currentSid);
    }
    attemptedSessionIdRef.current = null;

    // Immediately drop local state and cached data so no tab/component retains user data.
    clearAuthenticatedState('unauthenticated', null, false);
    broadcastAuthEvent({type: 'logout', at: Date.now()});

    try {
      await authApiClient.logoutClerkSession().catch(() => {
        // Proceed with provider sign-out even if server logout call experienced a network drop.
      });
      await providerSnapshot.signOut().catch(() => {
        // Ensure local UI stays signed out and blocked from silent re-exchange if provider signOut fails.
      });
    } finally {
      localLogoutInProgressRef.current = false;
      if (mountedRef.current) {
        setIsLoggingOut(false);
      }
      onSignedOut?.();
    }
  }, [authApiClient, clearAuthenticatedState, onSignedOut, providerSnapshot]);

  const retry = React.useCallback(() => {
    attemptedSessionIdRef.current = null;
    setRetryCounter((n) => n + 1);
  }, []);

  const exchangeAfterSignIn = React.useCallback(
    async (explicitToken?: string | null): Promise<boolean> => {
      if (providerSnapshot.sessionId) {
        blockedSessionIdsRef.current.delete(providerSnapshot.sessionId);
      }
      attemptedSessionIdRef.current = null;
      return performExchange(explicitToken);
    },
    [performExchange, providerSnapshot.sessionId],
  );

  const effectiveStatus: AppAuthStatus =
    !providerSnapshot.isLoaded && status !== 'authenticated' ? 'loading' : status;

  const value = React.useMemo<AppAuthContextValue>(
    () => ({
      mode: 'clerk',
      status: effectiveStatus,
      principal,
      errorMessage,
      canRetry,
      isLoggingOut,
      clerkReady: providerSnapshot.isLoaded,
      clerkMounted,
      retry,
      exchangeAfterSignIn,
      logout,
      signOutAndRestart: logout,
    }),
    [
      canRetry,
      clerkMounted,
      effectiveStatus,
      errorMessage,
      exchangeAfterSignIn,
      isLoggingOut,
      logout,
      principal,
      providerSnapshot.isLoaded,
      retry,
    ],
  );

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

function ClerkAuthBridge({
  children,
  authApiClient,
}: {
  readonly children: React.ReactNode;
  readonly authApiClient: AuthApiClient;
}) {
  const {isLoaded, isSignedIn, sessionId, getToken} = useAuth();
  const clerk = useClerk();

  const snapshot = React.useMemo<ExternalProviderSessionSnapshot>(
    () => ({
      isLoaded,
      isSignedIn,
      sessionId,
      getToken: () => getToken(),
      signOut: async () => {
        await clerk.signOut();
      },
    }),
    [clerk, getToken, isLoaded, isSignedIn, sessionId],
  );

  // @clerk/react reports script/network load failures via clerk.status === 'error'
  const clerkStatus = (clerk as {readonly status?: string} | null | undefined)?.status;
  if (clerkStatus === 'error') {
    return <ClerkUnavailableFallback>{children}</ClerkUnavailableFallback>;
  }

  return (
    <ManagedAuthController providerSnapshot={snapshot} authApiClient={authApiClient} clerkMounted>
      {children}
    </ManagedAuthController>
  );
}

function ClerkUnavailableFallback({children}: {readonly children: React.ReactNode}) {
  const value = React.useMemo<AppAuthContextValue>(
    () => ({
      mode: 'clerk',
      status: 'error',
      principal: null,
      errorMessage: 'לא ניתן לטעון את שירות אימות הזהות כעת. יש לבדוק את החיבור ולרענן את העמוד.',
      canRetry: true,
      isLoggingOut: false,
      clerkReady: false,
      clerkMounted: false,
      retry: () => {
        if (typeof window !== 'undefined') window.location.reload();
      },
      exchangeAfterSignIn: async () => false,
      logout: async () => {},
      signOutAndRestart: async () => {
        if (typeof window !== 'undefined') window.location.reload();
      },
    }),
    [],
  );

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

const DEMO_AUTH_VALUE: AppAuthContextValue = {
  mode: 'demo',
  status: 'demo',
  principal: null,
  errorMessage: null,
  canRetry: false,
  isLoggingOut: false,
  clerkReady: false,
  clerkMounted: false,
  retry: () => {},
  exchangeAfterSignIn: async () => false,
  logout: async () => {},
  signOutAndRestart: async () => {},
};

function MisconfiguredAuthProvider({
  children,
  message,
}: {
  readonly children: React.ReactNode;
  readonly message: string;
}) {
  const value = React.useMemo<AppAuthContextValue>(
    () => ({
      mode: 'clerk',
      status: 'misconfigured',
      principal: null,
      errorMessage: message,
      canRetry: false,
      isLoggingOut: false,
      clerkReady: false,
      clerkMounted: false,
      retry: () => {},
      exchangeAfterSignIn: async () => false,
      logout: async () => {},
      signOutAndRestart: async () => {},
    }),
    [message],
  );

  return <AppAuthContext.Provider value={value}>{children}</AppAuthContext.Provider>;
}

export interface AuthProviderProps {
  readonly children: React.ReactNode;
  readonly configOverride?: ResolvedClientAuthConfig;
  readonly envOverride?: Readonly<Record<string, unknown>>;
  readonly authApiClient?: AuthApiClient;
  readonly testProviderSnapshot?: ExternalProviderSessionSnapshot;
}

/**
 * Top-level conditional authentication provider.
 * - Default `demo` mode: never mounts ClerkProvider and never requires credentials.
 * - Explicit `clerk` mode: fails closed on invalid/missing configuration and never falls back to Demo.
 */
export function AuthProvider({
  children,
  configOverride,
  envOverride,
  authApiClient,
  testProviderSnapshot,
}: AuthProviderProps) {
  const resolved = React.useMemo<{
    readonly config: ResolvedClientAuthConfig | null;
    readonly errorMessage: string | null;
  }>(() => {
    if (configOverride) {
      return {config: configOverride, errorMessage: null};
    }
    try {
      return {config: resolveClientAuthConfig(envOverride), errorMessage: null};
    } catch (err) {
      if (err instanceof ClientAuthConfigError) {
        return {config: null, errorMessage: err.message};
      }
      return {
        config: null,
        errorMessage: 'תצורת אימות הזהות אינה תקינה.',
      };
    }
  }, [configOverride, envOverride]);

  const client = React.useMemo(() => authApiClient ?? createAuthApiClient(), [authApiClient]);

  if (!resolved.config) {
    return (
      <MisconfiguredAuthProvider
        message={resolved.errorMessage ?? 'תצורת אימות הזהות חסרה או אינה תקינה.'}
      >
        {children}
      </MisconfiguredAuthProvider>
    );
  }

  if (resolved.config.mode === 'demo') {
    return <AppAuthContext.Provider value={DEMO_AUTH_VALUE}>{children}</AppAuthContext.Provider>;
  }

  if (testProviderSnapshot) {
    return (
      <ManagedAuthController providerSnapshot={testProviderSnapshot} authApiClient={client}>
        {children}
      </ManagedAuthController>
    );
  }

  return (
    <ClerkProvider
      publishableKey={resolved.config.publishableKey}
      afterSignOutUrl="/login"
      signInUrl="/login"
    >
      <ClerkAuthBridge authApiClient={client}>{children}</ClerkAuthBridge>
    </ClerkProvider>
  );
}

export function useAppAuth(): AppAuthContextValue {
  const ctx = React.useContext(AppAuthContext);
  if (!ctx) {
    return DEMO_AUTH_VALUE;
  }
  return ctx;
}
