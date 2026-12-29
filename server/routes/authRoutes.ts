import {Hono} from 'hono';
import {and, asc, eq} from 'drizzle-orm';
import type {HealthResponse} from '../../shared/schemas/api';
import {ClerkIdentityProvider} from '../auth/clerkIdentityProvider';
import {AuthConfigError, resolveServerAuthConfig} from '../auth/config';
import {isAllowedOrigin} from '../auth/csrf';
import {D1SessionResolver, extractCookieValue} from '../auth/session';
import {createDatabase} from '../db/client';
import {users} from '../db/schema';
import {DEFAULT_SESSION_COOKIE_NAME, type AppEnv} from '../env';
import {ApiError, jsonSuccess} from '../errors';
import {getRequiredPrincipal, requirePermission} from '../middleware/auth';
import {extractClerkSessionToken} from '../middleware/clerkAuth';
import {D1AuditRepository} from '../repositories/auditRepository';
import {D1SessionRepository} from '../repositories/sessionRepository';
import {AuditService} from '../services/auditService';
import {AuthService} from '../services/authService';

function requireClerkModeConfig(env: AppEnv['Bindings']) {
  let resolved;
  try {
    resolved = resolveServerAuthConfig(env);
  } catch (err) {
    if (err instanceof AuthConfigError) {
      throw new ApiError(503, 'INTERNAL_ERROR', 'תצורת אימות הזהות אינה תקינה או חסרה.');
    }
    throw err;
  }
  if (resolved.mode !== 'clerk') {
    throw new ApiError(404, 'NOT_FOUND', 'נתיב ה־API המבוקש לא נמצא.');
  }
  return resolved;
}

export const publicAuthRoutes = new Hono<AppEnv>();

// Public health check endpoint
publicAuthRoutes.get('/health', (c) => {
  const payload: HealthResponse = {
    status: 'ok',
    service: 'mechanix-api',
    database: c.env?.DB ? 'configured' : 'unavailable',
    storage: c.env?.STORAGE ? 'configured' : 'not_configured',
  };
  return jsonSuccess(c, payload);
});

/**
 * Exchanges a verified Clerk session JWT (Bearer or __session cookie) for a MECHANIX
 * HttpOnly session cookie + session-bound CSRF cookie.
 * Disabled (404) in default Demo mode; fails closed (503) if Clerk mode is misconfigured.
 */
publicAuthRoutes.post('/auth/clerk/exchange', async (c) => {
  const clerkConfig = requireClerkModeConfig(c.env);
  const origin = c.req.header('origin');
  if (!isAllowedOrigin(origin, c.req.url, clerkConfig.authorizedParties.join(','))) {
    throw new ApiError(403, 'CSRF_INVALID', 'מקור הבקשה אינו מאושר.');
  }

  const clerkToken = extractClerkSessionToken(c);
  if (!clerkToken) {
    throw new ApiError(401, 'UNAUTHORIZED', 'חסר אסימון אימות.');
  }

  const db = createDatabase(c.env.DB);
  const authService = new AuthService(
    new D1SessionRepository(db),
    new D1SessionResolver(db),
    new AuditService(new D1AuditRepository(db)),
    {
      appEnv: clerkConfig.appEnv,
      sessionCookieName: c.env.SESSION_COOKIE_NAME,
      csrfCookieName: c.env.CSRF_COOKIE_NAME,
    },
  );
  const provider = new ClerkIdentityProvider({
    providerId: clerkConfig.providerId,
    issuer: clerkConfig.issuer,
    authorizedParties: clerkConfig.authorizedParties,
    secretKey: clerkConfig.secretKey,
    jwtKey: clerkConfig.jwtKey,
  });

  const sessionCookieName = c.env.SESSION_COOKIE_NAME || DEFAULT_SESSION_COOKIE_NAME;
  const previousRawSessionToken = extractCookieValue(c.req.header('cookie'), sessionCookieName);
  const issued = await authService.authenticateWithProvider({
    requestId: c.get('requestId'),
    provider,
    credentials: {assertion: clerkToken},
    previousRawSessionToken,
  });

  c.header('Set-Cookie', issued.cookies.sessionCookie, {append: true});
  c.header('Set-Cookie', issued.cookies.csrfCookie, {append: true});
  return jsonSuccess(c, issued.principal);
});

/**
 * Revokes the local MECHANIX session (blocking unchanged-Clerk-session replay) and clears cookies.
 * Disabled (404) in default Demo mode.
 */
publicAuthRoutes.post('/auth/clerk/logout', async (c) => {
  const clerkConfig = requireClerkModeConfig(c.env);
  const origin = c.req.header('origin');
  if (!isAllowedOrigin(origin, c.req.url, clerkConfig.authorizedParties.join(','))) {
    throw new ApiError(403, 'CSRF_INVALID', 'מקור הבקשה אינו מאושר.');
  }

  const db = createDatabase(c.env.DB);
  const authService = new AuthService(
    new D1SessionRepository(db),
    new D1SessionResolver(db),
    new AuditService(new D1AuditRepository(db)),
    {
      appEnv: clerkConfig.appEnv,
      sessionCookieName: c.env.SESSION_COOKIE_NAME,
      csrfCookieName: c.env.CSRF_COOKIE_NAME,
    },
  );
  const sessionCookieName = c.env.SESSION_COOKIE_NAME || DEFAULT_SESSION_COOKIE_NAME;
  const rawSessionToken = extractCookieValue(c.req.header('cookie'), sessionCookieName);
  const result = await authService.logout({
    requestId: c.get('requestId'),
    rawSessionToken,
  });

  for (const cookie of result.clearCookies) {
    c.header('Set-Cookie', cookie, {append: true});
  }
  return jsonSuccess(c, {revoked: result.revoked});
});

export const protectedAuthRoutes = new Hono<AppEnv>();

protectedAuthRoutes.get('/me', requirePermission('view_portal'), (c) => {
  const principal = getRequiredPrincipal(c);
  return jsonSuccess(c, principal);
});

protectedAuthRoutes.get('/team', requirePermission('view_portal'), async (c) => {
  const principal = getRequiredPrincipal(c);
  const db = createDatabase(c.env.DB);
  const rows = await db
    .select({
      userId: users.userId,
      fullName: users.fullName,
      role: users.roleId,
    })
    .from(users)
    .where(and(eq(users.unitId, principal.unitId), eq(users.isActive, true)))
    .orderBy(asc(users.fullName));
  return jsonSuccess(c, rows);
});
