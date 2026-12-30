/**
 * Splits a multi-phone string (e.g. "02-9904603 / 02-9904690") into separate
 * dialable phone numbers without concatenating digits into one invalid number.
 */
export function parsePhoneNumbers(raw: string | undefined | null): readonly string[] {
  if (!raw) return [];
  return raw
    .split(/[/;,\n|]+/)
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

/**
 * Converts a valid Israeli mobile phone number (05X...) or international mobile (+9725X...)
 * into a safe WhatsApp chat URL. Returns null for landlines or short/invalid numbers.
 */
export function toWhatsAppHref(singlePhone: string): string | null {
  const digits = singlePhone.replace(/\D/g, '');
  if (digits.length === 10 && digits.startsWith('05')) {
    return `https://wa.me/972${digits.slice(1)}`;
  }
  if (digits.length === 12 && digits.startsWith('9725')) {
    return `https://wa.me/${digits}`;
  }
  return null;
}
