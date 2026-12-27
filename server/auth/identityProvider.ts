import type {AuthenticatedPrincipal} from '../../shared/schemas/api';

/**
 * Pluggable authentication provider contract prepared for future corporate SSO/OIDC
 * or local password-based authentication adapter.
 * No provider or credentials are hardcoded in Stage 3 foundation.
 */
export interface IdentityVerificationResult {
  readonly ok: true;
  readonly identitySubject: string;
  readonly username: string;
}

export interface IdentityVerificationFailure {
  readonly ok: false;
  readonly reason: 'invalid_credentials' | 'provider_unavailable' | 'account_disabled';
}

export interface IdentityProvider {
  readonly providerId: string;
  verifyCredentials(input: {
    readonly username: string;
    readonly secret: string;
  }): Promise<IdentityVerificationResult | IdentityVerificationFailure>;
}

/**
 * Resolver contract used by auth middleware to hydrate an AuthenticatedPrincipal
 * from an opaque session token without trusting any client-supplied role/unit claims.
 */
export interface PrincipalSessionResolver {
  resolveSession(rawToken: string): Promise<AuthenticatedPrincipal | null>;
}
