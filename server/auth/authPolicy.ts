import type {UserRole} from '../../shared/types/domain';

export type AccessModePolicy = 'invite_only';
export type SignInStrategyPolicy = 'email_password';
export type MfaEnforcementStage = 'future_privileged_users' | 'enforced_privileged_users';

export interface AuthProductPolicy {
  readonly accessMode: AccessModePolicy;
  readonly publicRegistrationAllowed: false;
  readonly allowedSignInStrategies: readonly SignInStrategyPolicy[];
  readonly socialLoginAllowed: false;
  readonly anonymousOperationalAccess: false;
  readonly explicitAdminAccountMappingRequired: true;
  readonly emailAutoLinkingAllowed: false;
  readonly mfaEnforcementStage: MfaEnforcementStage;
  readonly privilegedRoles: readonly UserRole[];
}

/**
 * Approved MECHANIX authentication product policy (Milestone 1.8).
 * Note: Enforcing MFA in production on Clerk requires a paid plan (free to trial in Development).
 * Dashboard-side controls (Invite-only, disabling social providers) must also be set by the owner.
 */
export const APPROVED_AUTH_POLICY: AuthProductPolicy = Object.freeze({
  accessMode: 'invite_only',
  publicRegistrationAllowed: false,
  allowedSignInStrategies: Object.freeze(['email_password'] as const),
  socialLoginAllowed: false,
  anonymousOperationalAccess: false,
  explicitAdminAccountMappingRequired: true,
  emailAutoLinkingAllowed: false,
  mfaEnforcementStage: 'future_privileged_users',
  privilegedRoles: Object.freeze(['admin', 'manager'] as const),
});

export function isPrivilegedRole(role: UserRole): boolean {
  return APPROVED_AUTH_POLICY.privilegedRoles.includes(role);
}

/**
 * Evaluates whether server-side MFA enforcement is active for the given role.
 * Remains non-blocking while running on the free Development tier until the owner
 * activates MFA enforcement in a paid production plan.
 */
export function isMfaRequiredForRole(
  role: UserRole,
  policy: AuthProductPolicy = APPROVED_AUTH_POLICY,
): boolean {
  return policy.mfaEnforcementStage === 'enforced_privileged_users' && isPrivilegedRole(role);
}

export function isAllowedSignInStrategy(
  strategy: string,
  policy: AuthProductPolicy = APPROVED_AUTH_POLICY,
): boolean {
  return policy.allowedSignInStrategies.includes(strategy as SignInStrategyPolicy);
}
