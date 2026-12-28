import type {EquipmentRecord} from '../types/domain';

const QR_PREFIX = 'MECH:';
const SENSITIVE_KEY_PATTERN = /(token|secret|password|passwd|auth|bearer|cookie|session|apikey|api_key|email|phone|ssn|patient)/i;

/**
 * Generates a stable, non-sensitive QR payload for an equipment record.
 * Uses the assigned qrCode if valid and clean; otherwise derives `MECH:${eqId}`.
 * Never embeds credentials, user identities, personal data, or query tokens.
 */
export function buildStableEquipmentQrPayload(equipment: Pick<EquipmentRecord, 'eqId' | 'qrCode'>): string {
  const candidate = equipment.qrCode?.trim();
  if (candidate && isSafeQrIdentifier(candidate)) {
    return candidate;
  }
  const cleanId = equipment.eqId.trim().replace(/\s+/g, '-');
  return `${QR_PREFIX}${cleanId}`;
}

/**
 * Ensures a QR code value contains only a stable identifier without sensitive data or unsafe URI schemes.
 */
export function isSafeQrIdentifier(value: string): boolean {
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > 128) return false;
  if (/[\r\n\t]/.test(trimmed)) return false;
  if (/^(?:javascript|data|vbscript|mailto|tel):/i.test(trimmed)) return false;
  if (/[^\s@]+@[^\s@]+\.[^\s@]+/.test(trimmed)) return false;
  if (SENSITIVE_KEY_PATTERN.test(trimmed)) return false;
  return true;
}

/**
 * Extracts a clean lookup code from scanned QR text.
 * Supports plain codes (`MECH:AC-OR-01`, `AC-OR-01`, serial/asset numbers)
 * as well as internal equipment path suffixes if printed on legacy labels.
 */
export function extractEquipmentCodeFromScan(rawScanText: string): string {
  const trimmed = rawScanText.trim();
  if (!trimmed) return '';

  // Strip surrounding quotes or whitespace artifacts
  const unquoted = trimmed.replace(/^["']+|["']+$/g, '').trim();

  // Support mechanix://equipment/<id> or https://.../equipment/<id> without trusting query parameters
  try {
    if (/^https?:\/\//i.test(unquoted) || /^mechanix:\/\//i.test(unquoted)) {
      const parsed = new URL(unquoted);
      const match = parsed.pathname.match(/\/equipment\/([^/]+)$/i);
      if (match?.[1]) {
        return decodeURIComponent(match[1]).trim();
      }
    }
  } catch {
    // Fall back to literal code
  }

  return unquoted;
}
