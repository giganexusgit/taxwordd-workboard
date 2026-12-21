/**
 * Strips non-digit characters and caps input to 10 digits for typing/pasting.
 */
export function sanitizePhoneInput(value: string): string {
  return value.replace(/\D/g, '').slice(0, 10);
}

/**
 * Normalizes a prefilled phone number to at most 10 trailing digits (e.g. stripping +91).
 */
export function normalizePrefilledPhone(value?: string): string {
  const digits = (value || '').replace(/\D/g, '');
  return digits.length > 10 ? digits.slice(-10) : digits;
}

/**
 * Returns true when the field is empty or contains exactly 10 digits.
 */
export function isValidTenDigitPhone(value?: string): boolean {
  const trimmed = (value || '').trim();
  return !trimmed || /^\d{10}$/.test(trimmed);
}
