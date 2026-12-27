import type {AppEnvironment} from '../env';
import type {
  AuthenticationRequest,
  IdentityProvider,
  IdentityVerificationFailure,
  IdentityVerificationResult,
} from './identityProvider';
import {hashOpaqueToken, timingSafeEqualHex} from './session';

export interface SyntheticTestIdentity {
  readonly identitySubject: string;
  readonly username: string;
  /** Pre-hashed SHA-256 hex digest of the synthetic test secret (never real credentials). */
  readonly syntheticSecretHash: string;
  readonly disabled?: boolean;
  readonly providerSessionId?: string;
}

export interface TestIdentityProviderOptions {
  readonly appEnv: AppEnvironment;
  readonly identities: readonly SyntheticTestIdentity[];
  readonly providerId?: string;
  readonly issuer?: string;
  readonly simulateUnavailable?: boolean;
}

/**
 * Synthetic identity provider strictly for automated tests.
 * Fails closed unless appEnv is explicitly 'test'. Never wire into production routes or UI.
 */
export function createTestIdentityProvider(options: TestIdentityProviderOptions): IdentityProvider {
  if (options.appEnv !== 'test') {
    throw new Error(
      `TestIdentityProvider is strictly forbidden outside appEnv="test" (received "${options.appEnv}").`,
    );
  }

  const providerId = options.providerId ?? 'test-synthetic';
  const issuer = (options.issuer ?? 'https://test-idp.mechanix.local').trim().replace(/\/+$/, '');
  const byUsername = new Map<string, SyntheticTestIdentity>();
  for (const identity of options.identities) {
    byUsername.set(identity.username.trim().toLowerCase(), identity);
  }

  async function verify(
    input: AuthenticationRequest,
  ): Promise<IdentityVerificationResult | IdentityVerificationFailure> {
    if (options.simulateUnavailable) {
      return {ok: false, reason: 'provider_unavailable'};
    }

    const username = input.username?.trim().toLowerCase();
    const secret = input.secret ?? input.assertion;
    if (!username || !secret) {
      return {ok: false, reason: 'invalid_credentials'};
    }

    const record = byUsername.get(username);
    if (!record) {
      // Hash unconditionally to avoid trivial early-exit timing skew on unknown usernames.
      await hashOpaqueToken(secret);
      return {ok: false, reason: 'invalid_credentials'};
    }

    const actualHash = await hashOpaqueToken(secret);
    if (!timingSafeEqualHex(record.syntheticSecretHash, actualHash)) {
      return {ok: false, reason: 'invalid_credentials'};
    }

    if (record.disabled) {
      return {ok: false, reason: 'account_disabled'};
    }

    const providedSessionId =
      typeof input.metadata?.providerSessionId === 'string'
        ? input.metadata.providerSessionId
        : record.providerSessionId;

    return {
      ok: true,
      identitySubject: record.identitySubject,
      username: record.username,
      providerId,
      issuer,
      ...(providedSessionId ? {providerSessionId: providedSessionId} : {}),
    };
  }

  return {
    providerId,
    issuer,
    kind: 'test',
    isTestOnly: true,
    verifyCredentials: (input) => verify(input),
    authenticate: (input) => verify(input),
  };
}
