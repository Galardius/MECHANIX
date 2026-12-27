import type {Context, Next} from 'hono';
import {hasPermission, type PermissionAction} from '../../shared/domain/permissions';
import type {AuthenticatedPrincipal} from '../../shared/schemas/api';
import {DEFAULT_SESSION_COOKIE_NAME, type AppEnv} from '../env';
import {createDatabase} from '../db/client';
import {ApiError} from '../errors';
import {D1SessionResolver, extractCookieValue} from '../auth/session';
import {D1AuditRepository} from '../repositories/auditRepository';
import {AuditService} from '../services/auditService';

function getBearerToken(authorization: string | undefined): string | null {
  if (!authorization) return null;
  const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
  return match ? match[1] : null;
}

/**
 * Deny-by-default authentication middleware.
 * Never trusts client-supplied role/unit headers and never allows demo bypass.
 */
export function requireAuth() {
  return async (c: Context<AppEnv>, next: Next) => {
    const cookieName = c.env.SESSION_COOKIE_NAME || DEFAULT_SESSION_COOKIE_NAME;
    const rawToken =
      extractCookieValue(c.req.header('cookie'), cookieName) ??
      getBearerToken(c.req.header('authorization'));

    if (!rawToken) {
      throw new ApiError(401, 'UNAUTHORIZED', 'נדרשת התחברות מאומתת לגישה למשאב זה.');
    }

    const db = createDatabase(c.env.DB);
    const resolver = new D1SessionResolver(db);
    const principal = await resolver.resolveSession(rawToken);
    if (!principal) {
      throw new ApiError(401, 'UNAUTHORIZED', 'המושב אינו תקף או שפג תוקפו.');
    }

    c.set('principal', principal);
    return next();
  };
}

export function getRequiredPrincipal(c: Context<AppEnv>): AuthenticatedPrincipal {
  const principal = c.get('principal');
  if (!principal) {
    throw new ApiError(401, 'UNAUTHORIZED', 'נדרשת התחברות מאומתת לגישה למשאב זה.');
  }
  return principal;
}

export function requirePermission(action: PermissionAction) {
  return async (c: Context<AppEnv>, next: Next) => {
    const principal = getRequiredPrincipal(c);
    const allowed =
      principal.permissions.includes(action) || hasPermission(principal.role, action);
    if (!allowed) {
      const db = createDatabase(c.env.DB);
      const audit = new AuditService(new D1AuditRepository(db));
      await audit.record({
        actorUserId: principal.userId,
        actorUnitId: principal.unitId,
        requestId: c.get('requestId'),
        action: `permission:${action}`,
        resourceType: 'endpoint',
        resourceId: c.req.path,
        outcome: 'denied',
      });
      throw new ApiError(403, 'FORBIDDEN', 'אין הרשאה לבצע פעולה זו.');
    }
    return next();
  };
}

/**
 * Enforces server-side unit isolation.
 * Only `admin` may explicitly query another unit by unitId; all other roles are strictly confined to their own unitId.
 */
export function resolveScopedUnitId(
  principal: AuthenticatedPrincipal,
  requestedUnitId?: string,
): string {
  if (!requestedUnitId || requestedUnitId === principal.unitId) {
    return principal.unitId;
  }
  if (principal.role === 'admin') {
    return requestedUnitId;
  }
  throw new ApiError(403, 'FORBIDDEN', 'אין הרשאה לגשת לנתונים של יחידה אחרת.');
}
