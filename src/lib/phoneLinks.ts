/**
 * Splits a multi-phone string (e.g. "02-9904603 / 02-9904690") into separate
 * dialable phone numbers without concatenating digits into one invalid number.
 */
export function parsePhoneNumbers(raw: string | undefined | null): readonly string[] {
  if (!raw) return [];
  return raw
    .split(/[\/;,\n|]+/)
    .map((part) => part.trim())
    .filter((part) => part.replace(/\D/g, '').length > 0);
}

/**
 * Converts a single phone number string into a safe `tel:` href.
 */
export function toTelHref(singlePhone: string): string {
  const cleaned = singlePhone.replace(/[^\d+*#-]/g, '');
  return `tel:${cleaned}`;
}
