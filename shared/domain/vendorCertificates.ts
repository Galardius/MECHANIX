import {diffDaysIso, getTodayIso} from './clock';
import {hasPermission} from './permissions';
import type {
  CertificateComputedStatus,
  UserRole,
  VendorCertificateRecord,
} from '../types/domain';

/** Approved vendor certificate alert window defaults (AGENTS.md Rule 8) */
export const DEFAULT_CERTIFICATE_ALERT_DAYS = 45;
export const MIN_CERTIFICATE_ALERT_DAYS = 1;
export const MAX_CERTIFICATE_ALERT_DAYS = 365;

export function clampCertificateAlertDays(days: number): number {
  if (!Number.isFinite(days)) {
    return DEFAULT_CERTIFICATE_ALERT_DAYS;
  }
  return Math.min(MAX_CERTIFICATE_ALERT_DAYS, Math.max(MIN_CERTIFICATE_ALERT_DAYS, Math.round(days)));
}

export interface CertificateEvaluation {
  readonly status: CertificateComputedStatus;
  readonly daysUntilExpiry: number;
  readonly requiresAttention: boolean;
}

/**
 * Evaluates a vendor certificate status against the configured expiry alert window.
 * - Expired certificates are always flagged 'expired'.
 * - Certificates that are unverified are never reported as 'verified' (AGENTS.md Rule 8).
 * - Verified certificates within alertWindowDays are flagged 'expiring_soon'.
 */
export function evaluateVendorCertificate(
  cert: Pick<VendorCertificateRecord, 'expiresIso' | 'verificationStatus'>,
  alertWindowDays = DEFAULT_CERTIFICATE_ALERT_DAYS,
  todayIso = getTodayIso(),
): CertificateEvaluation {
  const safeWindow = clampCertificateAlertDays(alertWindowDays);
  const daysUntilExpiry = diffDaysIso(todayIso, cert.expiresIso);

  if (daysUntilExpiry < 0) {
    return {
      status: 'expired',
      daysUntilExpiry,
      requiresAttention: true,
    };
  }

  if (cert.verificationStatus !== 'verified') {
    return {
      status: 'pending_verification',
      daysUntilExpiry,
      requiresAttention: true,
    };
  }

  if (daysUntilExpiry <= safeWindow) {
    return {
      status: 'expiring_soon',
      daysUntilExpiry,
      requiresAttention: true,
    };
  }

  return {
    status: 'verified',
    daysUntilExpiry,
    requiresAttention: false,
  };
}

export function canVerifyVendorCertificate(role: UserRole): boolean {
  return hasPermission(role, 'verify_vendor_certificate');
}
