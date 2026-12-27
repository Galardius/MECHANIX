import type {Context, Next} from 'hono';
import {createDatabase} from '../db/client';
import {DEFAULT_CSRF_COOKIE_NAME, type AppEnv} from '../env';
import {ApiError} from '../errors';
import {D1AuditRepository} from '../repositories/auditRepository';
import {AuditService} from '../services/auditService';
import {
  extractCookieValue,
  hashOpaqueToken,
  isSha256Hex,
  timingSafeEqualHex,
} from './session';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER_NAME = 'x-csrf-token';

type CsrfFailureReason =
  | 'invalid_origin'
  | 'missing_token'
  | 'invalid_session_csrf_hash'
  | 'token_mismatch';

function parseAllowedOrigins(raw: string | undefined): ReadonlySet<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && s.toLowerCase() !== 'null'),
  );
}

async function recordCsrfDenial(c: Context<AppEnv>, reason: CsrfFailureReason): Promise<void> {
  const principal = c.get('principal');
  if (!principal || !c.env?.DB) {
    return;
  }
  const audit = new AuditService(new D1AuditRepository(createDatabase(c.env.DB)));
  await audit.record({
    actorUserId: principal.userId,
    actorUnitId: principal.unitId,
    requestId: c.get('requestId'),
    action: 'csrf:validation',
    resourceType: 'endpoint',
    resourceId: c.req.path,
    outcome: 'denied',
    metadata: {reason, method: c.req.method.toUpperCase()},
  });
}

/**
 * Validates the Origin header (when supplied) against the request origin and ALLOWED_ORIGINS.
 */
export function isAllowedOrigin(origin: string | undefined, requestUrl: string, allowedOriginsRaw?: string): boolean {
  if (!origin) return true;
  if (origin.toLowerCase() === 'null') return false;
  const requestOrigin = new URL(requestUrl).origin;
  if (origin === requestOrigin) return true;
  return parseAllowedOrigins(allowedOriginsRaw).has(origin);
}

/**
 * Session-bound CSRF protection for state-changing requests (POST/PUT/PATCH/DELETE).
 * Must run AFTER requireAuth() so the stored server-side csrf_token_hash is available.
 * Enforces Origin validation, requires both CSRF cookie and X-CSRF-Token header, and
 * verifies both SHA-256 digests against sessions.csrf_token_hash in constant time.
 */
export function csrfProtection() {
  return async (c: Context<AppEnv>, next: Next) => {
    if (SAFE_METHODS.has(c.req.method.toUpperCase())) {
      return next();
    }

    const origin = c.req.header('origin');
    if (!isAllowedOrigin(origin, c.req.url, c.env.ALLOWED_ORIGINS)) {
      await recordCsrfDenial(c, 'invalid_origin');
      throw new ApiError(403, 'CSRF_INVALID', 'מקור הבקשה אינו מאושר.');
    }

    const storedCsrfHash = c.get('sessionCsrfTokenHash');
    if (!storedCsrfHash || !isSha256Hex(storedCsrfHash)) {
      await recordCsrfDenial(c, 'invalid_session_csrf_hash');
      throw new ApiError(403, 'CSRF_INVALID', 'אסימון הגנת CSRF חסר או אינו תקין.');
    }

    const cookieName = c.env.CSRF_COOKIE_NAME || DEFAULT_CSRF_COOKIE_NAME;
    const csrfCookie = extractCookieValue(c.req.header('cookie'), cookieName)?.trim();
    const csrfHeader = c.req.header(CSRF_HEADER_NAME)?.trim();
    if (!csrfCookie || !csrfHeader) {
      await recordCsrfDenial(c, 'missing_token');
      throw new ApiError(403, 'CSRF_INVALID', 'אסימון הגנת CSRF חסר או אינו תקין.');
    }

    const [cookieHash, headerHash] = await Promise.all([
      hashOpaqueToken(csrfCookie),
      hashOpaqueToken(csrfHeader),
    ]);
    const headerMatchesSession = timingSafeEqualHex(storedCsrfHash, headerHash);
    const cookieMatchesSession = timingSafeEqualHex(storedCsrfHash, cookieHash);
    const pairMatches = timingSafeEqualHex(headerHash, cookieHash);
    if (!headerMatchesSession || !cookieMatchesSession || !pairMatches) {
      await recordCsrfDenial(c, 'token_mismatch');
      throw new ApiError(403, 'CSRF_INVALID', 'אסימון הגנת CSRF חסר או אינו תקין.');
    }

    return next();
  };
}
