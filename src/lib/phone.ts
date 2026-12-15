import { parsePhoneNumberFromString, type CountryCode } from 'libphonenumber-js/max';
import { DEFAULT_COUNTRY } from './countries';

export type PhoneValue = { country: CountryCode; national: string };
export const emptyPhone = (country: CountryCode = DEFAULT_COUNTRY): PhoneValue => ({ country, national: '' });

export function parsePhone(v: PhoneValue) {
  return parsePhoneNumberFromString(v.national, v.country);
}

export function isValidPhone(v: PhoneValue): boolean {
  return !!parsePhone(v)?.isValid();
}

/** E.164 (e.g. +923001234567) or null when invalid. */
export function toE164(v: PhoneValue): string | null {
  const p = parsePhone(v);
  return p?.isValid() ? p.number : null;
}

/** Live formatting while typing. */
export function formatNational(v: PhoneValue): string {
  const digits = v.national.replace(/[^\d]/g, '');
  const p = parsePhoneNumberFromString(digits, v.country);
  if (p && p.isValid()) return p.formatNational();
  // Group loosely (3-7) while incomplete.
  return digits.length > 3 ? `${digits.slice(0, 3)} ${digits.slice(3, 12)}` : digits;
}
