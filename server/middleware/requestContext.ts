import type {Context, Next} from 'hono';
import type {AppEnv} from '../env';

export function requestContext() {
  return async (c: Context<AppEnv>, next: Next) => {
    const incomingId = c.req.header('x-request-id')?.trim();
    const requestId =
      incomingId && incomingId.length <= 128 ? incomingId : crypto.randomUUID();
    c.set('requestId', requestId);
    c.set('principal', null);
    c.set('sessionCsrfTokenHash', null);
    c.header('X-Request-Id', requestId);
    c.header('X-Content-Type-Options', 'nosniff');
    c.header('X-Frame-Options', 'DENY');
    c.header('Referrer-Policy', 'strict-origin-when-cross-origin');
    await next();
  };
}
