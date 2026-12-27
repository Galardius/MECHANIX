import {Hono} from 'hono';
import {
  entityIdParamSchema,
  equipmentListQuerySchema,
  locationListQuerySchema,
  type HealthResponse,
} from '../../shared/schemas/api';
import {ClerkIdentityProvider} from '../auth/clerkIdentityProvider';
import {AuthConfigError, resolveServerAuthConfig} from '../auth/config';
import {csrfProtection, isAllowedOrigin} from '../auth/csrf';
import {D1SessionResolver, extractCookieValue} from '../auth/session';
import {createDatabase} from '../db/client';
import {DEFAULT_SESSION_COOKIE_NAME, type AppEnv} from '../env';
import {ApiError, jsonSuccess} from '../errors';
import {
  enforceScopedUnitId,
  getRequiredPrincipal,
  requireAuth,
  requirePermission,
} from '../middleware/auth';
import {extractClerkSessionToken} from '../middleware/clerkAuth';
import {D1AuditRepository} from '../repositories/auditRepository';
import {D1EquipmentRepository} from '../repositories/equipmentRepository';
import {D1LocationRepository} from '../repositories/locationRepository';
import {D1SessionRepository} from '../repositories/sessionRepository';
import {AuditService} from '../services/auditService';
import {AuthService} from '../services/authService';
import {EquipmentService} from '../services/equipmentService';
import {LocationService} from '../services/locationService';

export const v1Routes = new Hono<AppEnv>();

// Public health check endpoint
v1Routes.get('/health', (c) => {
  const payload: HealthResponse = {
    status: 'ok',
    service: 'mechanix-api',
    database: c.env?.DB ? 'configured' : 'unavailable',
    storage: c.env?.STORAGE ? 'configured' : 'not_configured',
  };
  return jsonSuccess(c, payload);
});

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

/**
 * Exchanges a verified Clerk session JWT (Bearer or __session cookie) for a MECHANIX
 * HttpOnly session cookie + session-bound CSRF cookie.
 * Disabled (404) in default Demo mode; fails closed (503) if Clerk mode is misconfigured.
 */
v1Routes.post('/auth/clerk/exchange', async (c) => {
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
v1Routes.post('/auth/clerk/logout', async (c) => {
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

// Deny-by-default authentication guard for every route below, followed by session-bound CSRF validation
v1Routes.use('/*', requireAuth());
v1Routes.use('/*', csrfProtection());

v1Routes.get('/me', requirePermission('view_portal'), (c) => {
  const principal = getRequiredPrincipal(c);
  return jsonSuccess(c, principal);
});

v1Routes.get('/equipment', requirePermission('view_portal'), async (c) => {
  const parsed = equipmentListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי הסינון או העימוד אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const result = await service.list(principal, {...parsed.data, unitId});

  return jsonSuccess(c, result.items, 200, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    totalPages: result.totalPages,
  });
});

v1Routes.get('/equipment/:id', requirePermission('view_portal'), async (c) => {
  const paramParsed = entityIdParamSchema.safeParse({id: c.req.param('id')});
  if (!paramParsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'מזהה הציוד אינו תקין.', paramParsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const requestedUnitId = c.req.query('unitId')?.trim() || undefined;
  const unitId = await enforceScopedUnitId(c, requestedUnitId);
  const service = new EquipmentService(new D1EquipmentRepository(createDatabase(c.env.DB)));
  const item = await service.getById(principal, paramParsed.data.id, unitId);

  return jsonSuccess(c, item);
});

v1Routes.get('/locations', requirePermission('view_portal'), async (c) => {
  const parsed = locationListQuerySchema.safeParse(c.req.query());
  if (!parsed.success) {
    throw new ApiError(400, 'VALIDATION_ERROR', 'פרמטרי סינון המיקומים אינם תקינים.', parsed.error.flatten());
  }

  const principal = getRequiredPrincipal(c);
  const unitId = await enforceScopedUnitId(c, parsed.data.unitId);
  const service = new LocationService(new D1LocationRepository(createDatabase(c.env.DB)));
  const result = await service.list(principal, {...parsed.data, unitId});

  return jsonSuccess(c, result.items, 200, {
    page: result.page,
    pageSize: result.pageSize,
    total: result.total,
    totalPages: result.totalPages,
  });
});
