import type {Context, Next} from 'hono';
import {DEFAULT_CSRF_COOKIE_NAME, type AppEnv} from '../env';
import {ApiError} from '../errors';
import {extractCookieValue} from './session';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);
export const CSRF_HEADER_NAME = 'x-csrf-token';

function parseAllowedOrigins(raw: string | undefined): ReadonlySet<string> {
  if (!raw) return new Set();
  return new Set(
    raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean),
  );
}

/**
 * CSRF protection foundation for state-changing requests (POST/PUT/PATCH/DELETE).
 * Checks Origin (when provided) against request origin / ALLOWED_ORIGINS and verifies
 * double-submit CSRF cookie matches X-CSRF-Token header when a CSRF cookie is present.
 */
export function csrfProtection() {
  return async (c: Context<AppEnv>, next: Next) => {
    if (SAFE_METHODS.has(c.req.method.toUpperCase())) {
      return next();
    }

    const origin = c.req.header('origin');
    const requestOrigin = new URL(c.req.url).origin;
    const allowedOrigins = parseAllowedOrigins(c.env.ALLOWED_ORIGINS);
    if (origin && origin !== requestOrigin && !allowedOrigins.has(origin)) {
      throw new ApiError(403, 'CSRF_INVALID', 'מקור הבקשה אינו מאושר.');
    }

    const cookieName = c.env.CSRF_COOKIE_NAME || DEFAULT_CSRF_COOKIE_NAME;
    const csrfCookie = extractCookieValue(c.req.header('cookie'), cookieName);
    const csrfHeader = c.req.header(CSRF_HEADER_NAME);
    if (!csrfCookie || !csrfHeader || csrfCookie !== csrfHeader) {
      throw new ApiError(403, 'CSRF_INVALID', 'אסימון הגנת CSRF חסר או אינו תקין.');
    }

    return next();
  };
}
