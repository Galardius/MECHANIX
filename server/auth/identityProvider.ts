import type {AuthenticatedPrincipal} from '../../shared/schemas/api';

export type IdentityProviderKind = 'oidc' | 'saml' | 'local' | 'test';

/**
 * Provider-agnostic authentication input prepared for future corporate SSO/OIDC,
 * SAML assertions, or approved local identity adapters.
 * Credentials and assertions must never be logged or persisted in plaintext.
 */
export interface AuthenticationRequest {
  readonly username?: string;
  readonly secret?: string;
  /** Opaque assertion or authorization code from an external IdP (e.g., OIDC/SAML) */
  readonly assertion?: string;
  readonly metadata?: Readonly<Record<string, unknown>>;
}

/**
 * Normalizes an identity provider issuer URL (trims whitespace and strips trailing slashes).
 * Used consistently across token verification, DB mapping, and session synchronization.
 */
export function normalizeIssuer(rawIssuer: string): string {
  return rawIssuer.trim().replace(/\/+$/, '');
}

/**
 * Successful identity verification result.
 * Intentionally carries identity ONLY — never role, unitId, permissions, or auto-link email claims.
 * Authorization is resolved exclusively from the MECHANIX database.
 */
export interface IdentityVerificationResult {
  readonly ok: true;
  readonly identitySubject: string;
  readonly username: string;
  readonly providerId: string;
  readonly issuer: string;
  /** External provider session identifier (e.g. Clerk `sid`), hashed before persistence. */
  readonly providerSessionId?: string;
}

export interface IdentityVerificationFailure {
  readonly ok: false;
  readonly reason:
    | 'invalid_credentials'
    | 'provider_unavailable'
    | 'account_disabled'
    | 'identity_unmapped'
    | 'provider_forbidden'
    | 'provider_session_revoked'
    | 'policy_rejected';
}

/**
 * Pluggable authentication provider contract prepared for Clerk, corporate SSO/OIDC,
 * SAML, or approved local authentication adapters.
 */
export interface IdentityProvider {
  readonly providerId: string;
  readonly issuer?: string;
  readonly kind?: IdentityProviderKind;
  readonly isTestOnly?: boolean;
  verifyCredentials(input: {
    readonly username: string;
    readonly secret: string;
  }): Promise<IdentityVerificationResult | IdentityVerificationFailure>;
  authenticate?(
    input: AuthenticationRequest,
  ): Promise<IdentityVerificationResult | IdentityVerificationFailure>;
}

/**
 * Resolver contract used by auth middleware to hydrate an AuthenticatedPrincipal
 * from an opaque session token without trusting any client-supplied role/unit claims.
 */
export interface PrincipalSessionResolver {
  resolveSession(rawToken: string): Promise<AuthenticatedPrincipal | null>;
}
