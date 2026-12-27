import {clerkMiddleware, getAuth, type ClerkMiddlewareOptions} from '@clerk/hono';
import {verifyWebhook, type WebhookEvent} from '@clerk/backend/webhooks';
import type {Context, MiddlewareHandler} from 'hono';
import type {AppEnv} from '../env';
import type {ClerkServerConfig} from '../auth/config';
import {extractCookieValue} from '../auth/session';

export {getAuth};

export const CLERK_SESSION_COOKIE_NAME = '__session';

/**
 * Creates a configured official @clerk/hono clerkMiddleware() bound to MECHANIX's
 * validated ClerkServerConfig. Only invoke when AUTH_MODE === 'clerk'.
 */
export function createClerkHonoMiddleware(config: ClerkServerConfig): MiddlewareHandler {
  const options: ClerkMiddlewareOptions = {
    secretKey: config.secretKey,
    publishableKey: config.publishableKey,
    jwtKey: config.jwtKey,
    authorizedParties: [...config.authorizedParties],
  };
  return clerkMiddleware(options);
}

/**
 * Extracts a Clerk session JWT from either `Authorization: Bearer <jwt>` or the
 * Clerk `__session` cookie without logging or storing the token.
 */
export function extractClerkSessionToken(c: Context<AppEnv>): string | null {
  const authorization = c.req.header('authorization');
  if (authorization) {
    const match = /^Bearer\s+(\S+)$/i.exec(authorization.trim());
    if (match && match[1]) {
      return match[1];
    }
  }
  const cookieToken = extractCookieValue(c.req.header('cookie'), CLERK_SESSION_COOKIE_NAME)?.trim();
  return cookieToken && cookieToken.length > 0 ? cookieToken : null;
}

/**
 * Verifies a Clerk webhook delivery (Svix signature) using the official
 * @clerk/backend/webhooks verifyWebhook() helper.
 * Fails closed when the signing secret is missing or verification fails.
 */
export async function verifyClerkWebhookRequest(
  request: Request,
  signingSecret: string | undefined,
): Promise<WebhookEvent | null> {
  const secret = signingSecret?.trim();
  if (!secret) {
    return null;
  }
  try {
    return await verifyWebhook(request, {signingSecret: secret});
  } catch {
    return null;
  }
}
