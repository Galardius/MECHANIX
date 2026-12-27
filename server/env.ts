import type {D1Database, R2Bucket} from '@cloudflare/workers-types';
import type {AuthenticatedPrincipal} from '../shared/schemas/api';

export type AppEnvironment = 'development' | 'test' | 'staging' | 'production';

export interface WorkerBindings {
  readonly DB: D1Database;
  /** R2 storage preparation only — no real bucket provisioned in Milestone 1.5 */
  readonly STORAGE?: R2Bucket;
  readonly APP_ENV?: AppEnvironment;
  /** Explicit auth mode switch ('demo' default; 'clerk' requires valid Clerk configuration) */
  readonly AUTH_MODE?: string;
  readonly SESSION_COOKIE_NAME?: string;
  readonly CSRF_COOKIE_NAME?: string;
  /** Comma-separated allowed origins for mutating requests (CSRF origin check) */
  readonly ALLOWED_ORIGINS?: string;
  /** Server-only Clerk secret key (NEVER expose via Vite or commit to repo) */
  readonly CLERK_SECRET_KEY?: string;
  /** Clerk publishable key required by @clerk/hono clerkMiddleware() */
  readonly CLERK_PUBLISHABLE_KEY?: string;
  /** Optional Clerk PEM public key for networkless JWT verification (RSA-2048/3072) */
  readonly CLERK_JWT_KEY?: string;
  /** Expected Clerk JWT issuer URL (e.g., https://<instance>.clerk.accounts.dev) */
  readonly CLERK_ISSUER?: string;
  /** Comma-separated authorized frontend origins matched against JWT `azp` claim */
  readonly CLERK_AUTHORIZED_PARTIES?: string;
  /** Optional Svix signing secret for future Clerk webhook revocation sync */
  readonly CLERK_WEBHOOK_SIGNING_SECRET?: string;
}

export interface AppVariables {
  readonly requestId: string;
  readonly principal: AuthenticatedPrincipal | null;
  /** Server-only SHA-256 hex digest from sessions.csrf_token_hash; never serialized to clients */
  readonly sessionCsrfTokenHash: string | null;
}

export interface AppEnv {
  Bindings: WorkerBindings;
  Variables: AppVariables;
}

export const DEFAULT_SESSION_COOKIE_NAME = 'mechanix_session';
export const DEFAULT_CSRF_COOKIE_NAME = 'mechanix_csrf';
