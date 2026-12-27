export type ClientAuthMode = 'demo' | 'clerk';

export interface DemoClientAuthConfig {
  readonly mode: 'demo';
}

export interface ClerkClientAuthConfig {
  readonly mode: 'clerk';
  readonly publishableKey: string;
}

export type ResolvedClientAuthConfig = DemoClientAuthConfig | ClerkClientAuthConfig;

export class ClientAuthConfigError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ClientAuthConfigError';
  }
}

const VALID_PUBLISHABLE_KEY_PREFIX = /^pk_(test|live)_/;
const FORBIDDEN_SECRET_KEY_PREFIX = /^sk_(test|live)_/;

/**
 * Resolves client-safe authentication configuration from Vite env vars.
 * Never reads or references server-only secrets (e.g., CLERK_SECRET_KEY).
 * Defaults to 'demo' mode when VITE_AUTH_MODE is unset or empty.
 * Fails closed if VITE_AUTH_MODE='clerk' and the publishable key is missing/invalid.
 */
export function resolveClientAuthConfig(
  env: Readonly<Record<string, unknown>> = import.meta.env,
): ResolvedClientAuthConfig {
  const rawMode = typeof env.VITE_AUTH_MODE === 'string' ? env.VITE_AUTH_MODE.trim().toLowerCase() : '';
  if (rawMode === '' || rawMode === 'demo') {
    return {mode: 'demo'};
  }

  if (rawMode !== 'clerk') {
    throw new ClientAuthConfigError(
      'ערך VITE_AUTH_MODE אינו תקין. נדרש "demo" או "clerk".',
    );
  }

  const publishableKey =
    typeof env.VITE_CLERK_PUBLISHABLE_KEY === 'string' ? env.VITE_CLERK_PUBLISHABLE_KEY.trim() : '';
  if (!publishableKey) {
    throw new ClientAuthConfigError(
      'חסר VITE_CLERK_PUBLISHABLE_KEY במצב אימות clerk.',
    );
  }

  if (FORBIDDEN_SECRET_KEY_PREFIX.test(publishableKey)) {
    throw new ClientAuthConfigError(
      'זוהה מפתח שרת סודי במשתנה לקוח ציבורי. יש להחליף במפתח pk_test_/pk_live_ בלבד.',
    );
  }

  if (!VALID_PUBLISHABLE_KEY_PREFIX.test(publishableKey)) {
    throw new ClientAuthConfigError(
      'פורמט VITE_CLERK_PUBLISHABLE_KEY אינו תקין.',
    );
  }

  return {
    mode: 'clerk',
    publishableKey,
  };
}
