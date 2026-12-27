import type {AppEnvironment, WorkerBindings} from '../env';
import {normalizeIssuer} from './identityProvider';

export type ServerAuthMode = 'demo' | 'clerk';

export interface ClerkServerConfig {
  readonly mode: 'clerk';
  readonly appEnv: AppEnvironment;
  readonly providerId: 'clerk';
  readonly secretKey?: string;
  readonly publishableKey?: string;
  readonly jwtKey?: string;
  readonly issuer: string;
  readonly authorizedParties: readonly string[];
  readonly webhookSigningSecret?: string;
}

export interface DemoServerAuthConfig {
  readonly mode: 'demo';
  readonly appEnv: AppEnvironment;
}

export type ResolvedServerAuthConfig = DemoServerAuthConfig | ClerkServerConfig;

/**
 * Error thrown when server auth configuration is incomplete or invalid.
 * Never includes raw secret values in its message.
 */
export class AuthConfigError extends Error {
  readonly code:
    | 'INVALID_AUTH_MODE'
    | 'MISSING_CLERK_KEY'
    | 'INVALID_CLERK_SECRET_KEY'
    | 'INVALID_CLERK_PUBLISHABLE_KEY'
    | 'INVALID_CLERK_ISSUER'
    | 'INVALID_CLERK_AUTHORIZED_PARTIES';

  constructor(code: AuthConfigError['code'], message: string) {
    super(message);
    this.name = 'AuthConfigError';
    this.code = code;
  }
}

const VALID_PUBLISHABLE_KEY_PREFIX = /^pk_(test|live)_/;
const VALID_SECRET_KEY_PREFIX = /^sk_(test|live)_/;

function isLocalhostHttpOrigin(origin: string): boolean {
  try {
    const parsed = new URL(origin);
    return (
      parsed.protocol === 'http:' &&
      (parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1')
    );
  } catch {
    return false;
  }
}

export function parseAuthorizedParties(
  raw: string | undefined,
  appEnv: AppEnvironment,
): readonly string[] {
  if (!raw || raw.trim().length === 0) {
    throw new AuthConfigError(
      'INVALID_CLERK_AUTHORIZED_PARTIES',
      'CLERK_AUTHORIZED_PARTIES must specify at least one explicit allowed origin.',
    );
  }

  const allowLocalhostHttp = appEnv === 'development' || appEnv === 'test';
  const result: string[] = [];

  for (const part of raw.split(',')) {
    const trimmed = part.trim();
    if (!trimmed) continue;
    if (trimmed === '*' || trimmed.includes('*') || trimmed.toLowerCase() === 'null') {
      throw new AuthConfigError(
        'INVALID_CLERK_AUTHORIZED_PARTIES',
        'CLERK_AUTHORIZED_PARTIES must not contain wildcards or "null".',
      );
    }

    let parsed: URL;
    try {
      parsed = new URL(trimmed);
    } catch {
      throw new AuthConfigError(
        'INVALID_CLERK_AUTHORIZED_PARTIES',
        'CLERK_AUTHORIZED_PARTIES contains an invalid origin URL.',
      );
    }

    if (parsed.origin !== trimmed.replace(/\/+$/, '')) {
      throw new AuthConfigError(
        'INVALID_CLERK_AUTHORIZED_PARTIES',
        'CLERK_AUTHORIZED_PARTIES entries must be bare origins without path, query, or hash.',
      );
    }

    if (parsed.protocol !== 'https:' && !(allowLocalhostHttp && isLocalhostHttpOrigin(parsed.origin))) {
      throw new AuthConfigError(
        'INVALID_CLERK_AUTHORIZED_PARTIES',
        'CLERK_AUTHORIZED_PARTIES requires https:// origins outside local development/test.',
      );
    }

    if (!result.includes(parsed.origin)) {
      result.push(parsed.origin);
    }
  }

  if (result.length === 0) {
    throw new AuthConfigError(
      'INVALID_CLERK_AUTHORIZED_PARTIES',
      'CLERK_AUTHORIZED_PARTIES must specify at least one explicit allowed origin.',
    );
  }

  return Object.freeze(result);
}

export function validateClerkIssuer(raw: string | undefined): string {
  const normalized = raw ? normalizeIssuer(raw) : '';
  if (!normalized) {
    throw new AuthConfigError(
      'INVALID_CLERK_ISSUER',
      'CLERK_ISSUER is required when AUTH_MODE="clerk".',
    );
  }

  let parsed: URL;
  try {
    parsed = new URL(normalized);
  } catch {
    throw new AuthConfigError('INVALID_CLERK_ISSUER', 'CLERK_ISSUER must be a valid URL.');
  }

  if (parsed.protocol !== 'https:' || parsed.search || parsed.hash) {
    throw new AuthConfigError(
      'INVALID_CLERK_ISSUER',
      'CLERK_ISSUER must be an https:// URL without query parameters or fragments.',
    );
  }

  return normalized;
}

/**
 * Resolves and validates server authentication configuration in fail-closed mode.
 * Defaults to 'demo' only when AUTH_MODE is unset/blank.
 * Any unrecognized AUTH_MODE or incomplete Clerk configuration throws AuthConfigError.
 */
export function resolveServerAuthConfig(
  bindings: Partial<WorkerBindings>,
): ResolvedServerAuthConfig {
  const appEnv: AppEnvironment = bindings.APP_ENV ?? 'development';
  const rawMode = bindings.AUTH_MODE?.trim().toLowerCase() ?? '';

  if (rawMode === '' || rawMode === 'demo') {
    return {mode: 'demo', appEnv};
  }

  if (rawMode !== 'clerk') {
    throw new AuthConfigError(
      'INVALID_AUTH_MODE',
      `Unsupported AUTH_MODE value. Expected "demo" or "clerk".`,
    );
  }

  const secretKey = bindings.CLERK_SECRET_KEY?.trim() || undefined;
  const publishableKey = bindings.CLERK_PUBLISHABLE_KEY?.trim() || undefined;
  const jwtKey = bindings.CLERK_JWT_KEY?.trim() || undefined;
  const webhookSigningSecret = bindings.CLERK_WEBHOOK_SIGNING_SECRET?.trim() || undefined;

  if (!secretKey && !jwtKey) {
    throw new AuthConfigError(
      'MISSING_CLERK_KEY',
      'AUTH_MODE="clerk" requires CLERK_SECRET_KEY (or CLERK_JWT_KEY for networkless verification).',
    );
  }

  if (secretKey && !VALID_SECRET_KEY_PREFIX.test(secretKey)) {
    throw new AuthConfigError(
      'INVALID_CLERK_SECRET_KEY',
      'CLERK_SECRET_KEY has an invalid format.',
    );
  }

  if (publishableKey) {
    if (VALID_SECRET_KEY_PREFIX.test(publishableKey) || !VALID_PUBLISHABLE_KEY_PREFIX.test(publishableKey)) {
      throw new AuthConfigError(
        'INVALID_CLERK_PUBLISHABLE_KEY',
        'CLERK_PUBLISHABLE_KEY has an invalid format.',
      );
    }
  }

  if (secretKey && !publishableKey && appEnv !== 'test') {
    throw new AuthConfigError(
      'INVALID_CLERK_PUBLISHABLE_KEY',
      'CLERK_PUBLISHABLE_KEY is required for @clerk/hono middleware when AUTH_MODE="clerk".',
    );
  }

  const issuer = validateClerkIssuer(bindings.CLERK_ISSUER);
  const authorizedParties = parseAuthorizedParties(bindings.CLERK_AUTHORIZED_PARTIES, appEnv);

  return {
    mode: 'clerk',
    appEnv,
    providerId: 'clerk',
    secretKey,
    publishableKey,
    jwtKey,
    issuer,
    authorizedParties,
    webhookSigningSecret,
  };
}
