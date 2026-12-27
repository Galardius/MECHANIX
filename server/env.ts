import type {D1Database, R2Bucket} from '@cloudflare/workers-types';
import type {AuthenticatedPrincipal} from '../shared/schemas/api';

export type AppEnvironment = 'development' | 'test' | 'staging' | 'production';

export interface WorkerBindings {
  readonly DB: D1Database;
  /** R2 storage preparation only — no real bucket provisioned in Milestone 1.5 */
  readonly STORAGE?: R2Bucket;
  readonly APP_ENV?: AppEnvironment;
  readonly SESSION_COOKIE_NAME?: string;
  readonly CSRF_COOKIE_NAME?: string;
  /** Comma-separated allowed origins for mutating requests (CSRF origin check) */
  readonly ALLOWED_ORIGINS?: string;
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
