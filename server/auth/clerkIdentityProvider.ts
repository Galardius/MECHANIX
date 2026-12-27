import {verifyToken} from '@clerk/backend';
import {TokenVerificationError, TokenVerificationErrorReason} from '@clerk/backend/errors';
import type {JwtPayload} from '@clerk/shared/types';
import {
  normalizeIssuer,
  type AuthenticationRequest,
  type IdentityProvider,
  type IdentityVerificationFailure,
  type IdentityVerificationResult,
} from './identityProvider';

export const CLERK_PROVIDER_ID = 'clerk';
export const DEFAULT_CLERK_CLOCK_SKEW_MS = 5_000;

const PROVIDER_UNAVAILABLE_REASONS = new Set<string>([
  TokenVerificationErrorReason.RemoteJWKFailedToLoad,
  TokenVerificationErrorReason.RemoteJWKInvalid,
  TokenVerificationErrorReason.RemoteJWKMissing,
  TokenVerificationErrorReason.JWKFailedToResolve,
  TokenVerificationErrorReason.InvalidSecretKey,
  TokenVerificationErrorReason.LocalJWKMissing,
]);

export type ClerkTokenVerifier = (
  token: string,
  options: {
    issuer: string;
    authorizedParties: string[];
    clockSkewInMs?: number;
    jwtKey?: string | string[];
    secretKey?: string;
  },
) => Promise<JwtPayload>;

export interface ClerkIdentityProviderOptions {
  /** Provider key stored in user_identities.provider_id (default: 'clerk'). */
  readonly providerId?: string;
  /** Expected Clerk JWT issuer URL (e.g., https://<instance>.clerk.accounts.dev). */
  readonly issuer: string;
  /** Explicit allowlist of frontend origins validated against the `azp` claim. */
  readonly authorizedParties: readonly string[];
  /** Server-only Clerk Secret Key used to fetch JWKS when jwtKey is omitted. */
  readonly secretKey?: string;
  /** Optional PEM public key(s) for networkless verification (RSA-2048/3072). */
  readonly jwtKey?: string | string[];
  /** Allowed clock skew in milliseconds (default: 5000ms). */
  readonly clockSkewInMs?: number;
  /** Optional override solely for deterministic outage/error unit tests. */
  readonly verifyTokenFn?: ClerkTokenVerifier;
}

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

function isJwtShape(token: string): boolean {
  const parts = token.split('.');
  return parts.length === 3 && parts.every((part) => part.length > 0);
}

/**
 * Clerk adapter implementing MECHANIX's provider-independent IdentityProvider contract.
 * Uses the official @clerk/backend verifyToken() API (Web Crypto compatible with
 * Cloudflare Workers, Bun, and Node).
 *
 * Security invariants:
 * - Verifies signature, algorithm, issuer (`iss`), authorized party (`azp`), `exp`, `nbf`, `iat`.
 * - Requires non-empty `sub` and `sid` claims and rejects pending sessions (`sts === 'pending'`).
 * - Never trusts client- or JWT-supplied roles, permissions, unit IDs, or email for linking.
 * - Never stores, logs, or echoes raw tokens, secret keys, or upstream error details.
 */
export class ClerkIdentityProvider implements IdentityProvider {
  readonly providerId: string;
  readonly issuer: string;
  readonly kind = 'oidc' as const;
  readonly isTestOnly = false;

  private readonly authorizedParties: string[];
  private readonly secretKey?: string;
  private readonly jwtKey?: string | string[];
  private readonly clockSkewInMs: number;
  private readonly verifyTokenFn: ClerkTokenVerifier;

  constructor(options: ClerkIdentityProviderOptions) {
    const normalizedIssuer = normalizeIssuer(options.issuer);
    if (!normalizedIssuer) {
      throw new Error('ClerkIdentityProvider requires a non-empty issuer.');
    }
    const authorizedParties = options.authorizedParties
      .map((origin) => origin.trim().replace(/\/+$/, ''))
      .filter((origin) => origin.length > 0 && origin !== '*' && origin.toLowerCase() !== 'null');
    if (authorizedParties.length === 0) {
      throw new Error('ClerkIdentityProvider requires at least one explicit authorizedParty.');
    }

    this.providerId = options.providerId?.trim() || CLERK_PROVIDER_ID;
    this.issuer = normalizedIssuer;
    this.authorizedParties = authorizedParties;
    this.secretKey = options.secretKey?.trim() || undefined;
    this.jwtKey = options.jwtKey;
    this.clockSkewInMs = options.clockSkewInMs ?? DEFAULT_CLERK_CLOCK_SKEW_MS;
    this.verifyTokenFn = options.verifyTokenFn ?? ((token, opts) => verifyToken(token, opts));
  }

  /**
   * Clerk owns password authentication; MECHANIX never verifies passwords directly.
   */
  async verifyCredentials(): Promise<IdentityVerificationFailure> {
    return {ok: false, reason: 'invalid_credentials'};
  }

  async authenticate(
    input: AuthenticationRequest,
  ): Promise<IdentityVerificationResult | IdentityVerificationFailure> {
    const token = input.assertion?.trim();
    if (!token || !isJwtShape(token)) {
      return {ok: false, reason: 'invalid_credentials'};
    }

    if (!this.jwtKey && !this.secretKey) {
      return {ok: false, reason: 'provider_unavailable'};
    }

    let payload: JwtPayload;
    try {
      payload = await this.verifyTokenFn(token, {
        issuer: this.issuer,
        authorizedParties: [...this.authorizedParties],
        clockSkewInMs: this.clockSkewInMs,
        ...(this.jwtKey ? {jwtKey: this.jwtKey} : {}),
        ...(this.secretKey ? {secretKey: this.secretKey} : {}),
      });
    } catch (err) {
      if (err instanceof TokenVerificationError) {
        if (PROVIDER_UNAVAILABLE_REASONS.has(err.reason)) {
          return {ok: false, reason: 'provider_unavailable'};
        }
        return {ok: false, reason: 'invalid_credentials'};
      }
      const maybeReason =
        err && typeof err === 'object' && 'reason' in err && typeof err.reason === 'string'
          ? err.reason
          : null;
      if (maybeReason && PROVIDER_UNAVAILABLE_REASONS.has(maybeReason)) {
        return {ok: false, reason: 'provider_unavailable'};
      }
      // Network, JWKS fetch outage, or unexpected SDK failure -> fail closed as unavailable (503).
      return {ok: false, reason: 'provider_unavailable'};
    }

    const claims = payload as JwtPayload & {
      readonly sts?: unknown;
      readonly sid?: unknown;
      readonly azp?: unknown;
      readonly act?: unknown;
    };

    if (!isNonEmptyString(claims.sub)) {
      return {ok: false, reason: 'invalid_credentials'};
    }
    if (!isNonEmptyString(claims.iss) || normalizeIssuer(claims.iss) !== this.issuer) {
      return {ok: false, reason: 'invalid_credentials'};
    }
    if (!isNonEmptyString(claims.azp) || !this.authorizedParties.includes(claims.azp)) {
      return {ok: false, reason: 'invalid_credentials'};
    }
    if (typeof claims.exp !== 'number' || !Number.isFinite(claims.exp)) {
      return {ok: false, reason: 'invalid_credentials'};
    }
    // Reject pending Clerk sessions (e.g., incomplete org selection or pending MFA setup task).
    if (typeof claims.sts === 'string' && claims.sts.toLowerCase() === 'pending') {
      return {ok: false, reason: 'invalid_credentials'};
    }
    // Reject impersonated sessions (`act` claim) to preserve unambiguous audit & signature attribution.
    if (claims.act !== undefined && claims.act !== null) {
      return {ok: false, reason: 'invalid_credentials'};
    }
    // Session ID (`sid`) is mandatory so local revocation/logout can block unchanged-session replay.
    if (!isNonEmptyString(claims.sid)) {
      return {ok: false, reason: 'invalid_credentials'};
    }

    // Return identity ONLY — never propagate JWT roles, permissions, unit IDs, or email claims.
    return {
      ok: true,
      providerId: this.providerId,
      issuer: this.issuer,
      identitySubject: claims.sub,
      username: claims.sub,
      providerSessionId: claims.sid,
    };
  }
}
