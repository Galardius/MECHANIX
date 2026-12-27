import type {AuthenticatedPrincipal} from '@shared/schemas/api';
import {ApiClientError, MechanixApiClient} from './apiClient';

export type AuthFailureKind =
  | 'unauthorized'
  | 'revoked'
  | 'forbidden_origin'
  | 'unavailable'
  | 'network'
  | 'unexpected';

export interface ClassifiedAuthFailure {
  readonly kind: AuthFailureKind;
  readonly message: string;
  readonly canRetry: boolean;
}

export type AuthBroadcastEvent =
  | {readonly type: 'logout'; readonly at: number}
  | {readonly type: 'revoked'; readonly at: number}
  | {readonly type: 'authenticated'; readonly at: number};

/**
 * Channel carries state transitions only — NEVER tokens, session IDs, or PII.
 */
export const AUTH_BROADCAST_CHANNEL_NAME = 'mechanix_auth_events_v1';

/**
 * Validates and normalizes an internal post-login redirect target.
 * Rejects external origins, protocol-relative URLs, backslashes, control chars,
 * and /login itself to prevent open redirects and redirect loops.
 */
export function sanitizeReturnTo(raw: string | null | undefined): string {
  if (typeof raw !== 'string') return '/';
  const trimmed = raw.trim();
  if (!trimmed) return '/';
  if (!trimmed.startsWith('/')) return '/';
  if (trimmed.startsWith('//')) return '/';
  if (trimmed.includes('\\')) return '/';
  for (let i = 0; i < trimmed.length; i++) {
    const code = trimmed.charCodeAt(i);
    if (code <= 0x1f || code === 0x7f) return '/';
  }

  let parsed: URL;
  try {
    parsed = new URL(trimmed, 'http://mechanix.local');
  } catch {
    return '/';
  }
  if (parsed.origin !== 'http://mechanix.local') return '/';
  if (parsed.pathname === '/login' || parsed.pathname.startsWith('/login/')) {
    return '/';
  }
  return `${parsed.pathname}${parsed.search}${parsed.hash}`;
}

/**
 * Reads a cookie value from document.cookie for double-submit CSRF headers.
 * Never logs or persists the returned value.
 */
export function readBrowserCookie(name: string): string | null {
  if (typeof document === 'undefined' || !document.cookie) return null;
  for (const pair of document.cookie.split(';')) {
    const eqIndex = pair.indexOf('=');
    if (eqIndex < 0) continue;
    if (pair.slice(0, eqIndex).trim() === name) {
      const raw = pair.slice(eqIndex + 1).trim();
      try {
        return decodeURIComponent(raw);
      } catch {
        return null;
      }
    }
  }
  return null;
}

/**
 * Classifies errors from /api/v1/me, /api/v1/auth/clerk/exchange, and /api/v1/auth/clerk/logout
 * into safe, non-enumerating Hebrew messages without exposing raw tokens or server internals.
 */
export function classifyAuthError(err: unknown): ClassifiedAuthFailure {
  if (err instanceof ApiClientError) {
    if (err.status === 401) {
      if (err.message.includes('בוטל')) {
        return {
          kind: 'revoked',
          message: 'המושב בוטל או פג תוקפו. יש להתחבר מחדש כדי להמשיך.',
          canRetry: false,
        };
      }
      return {
        kind: 'unauthorized',
        message: 'החשבון אינו מורשה או אינו משויך למשתמש פעיל במערכת MECHANIX. יש לפנות למנהל המערכת.',
        canRetry: false,
      };
    }
    if (err.status === 403) {
      return {
        kind: 'forbidden_origin',
        message: 'הבקשה נדחתה מטעמי אבטחה. יש לרענן את העמוד ולנסות שוב.',
        canRetry: true,
      };
    }
    if (err.status === 404 || err.status === 503 || err.status >= 500) {
      return {
        kind: 'unavailable',
        message: 'שירות האימות אינו זמין כעת. יש לנסות שוב בעוד מספר רגעים.',
        canRetry: true,
      };
    }
    return {
      kind: 'unexpected',
      message: 'לא ניתן היה להשלים את אימות הגישה. יש לנסות שוב.',
      canRetry: true,
    };
  }

  if (err instanceof TypeError) {
    return {
      kind: 'network',
      message: 'אירעה תקלה בתקשורת עם השרת. יש לבדוק את החיבור ולנסות שוב.',
      canRetry: true,
    };
  }

  return {
    kind: 'unexpected',
    message: 'אירעה שגיאה בלתי צפויה בעת אימות הגישה.',
    canRetry: true,
  };
}

export interface AuthApiClient {
  fetchCurrentPrincipal(): Promise<AuthenticatedPrincipal>;
  exchangeClerkSession(clerkSessionToken: string | null): Promise<AuthenticatedPrincipal>;
  logoutClerkSession(): Promise<{readonly revoked: boolean}>;
}

export function createAuthApiClient(
  apiClient: MechanixApiClient = new MechanixApiClient({
    getCsrfToken: () => readBrowserCookie('mechanix_csrf'),
  }),
): AuthApiClient {
  return {
    async fetchCurrentPrincipal(): Promise<AuthenticatedPrincipal> {
      const res = await apiClient.get<AuthenticatedPrincipal>('/me');
      return res.data;
    },

    async exchangeClerkSession(clerkSessionToken: string | null): Promise<AuthenticatedPrincipal> {
      const headers: Record<string, string> = {};
      const token = clerkSessionToken?.trim();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
      const res = await apiClient.post<AuthenticatedPrincipal>('/auth/clerk/exchange', {headers});
      return res.data;
    },

    async logoutClerkSession(): Promise<{readonly revoked: boolean}> {
      const res = await apiClient.post<{readonly revoked: boolean}>('/auth/clerk/logout');
      return res.data;
    },
  };
}
