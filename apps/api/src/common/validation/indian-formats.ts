import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { isValidGSTIN, normalizeGSTIN } from 'gstin-utils';
import { normalizeMobile } from '../../modules/auth/domain/identifier';

export { normalizeMobile };

export const PIN_PATTERN = /^[1-9][0-9]{5}$/;

/** Branch phones allow a mobile or an STD landline (doc 10 section 3). Returns digits with country code, or null. */
export function normalizePhone(input: string): string | null {
  const parsed = parsePhoneNumberFromString(input.trim(), 'IN');
  if (!parsed || !parsed.isValid()) return null;
  return parsed.number.replace(/^\+/, '');
}

/** Upper-cases and trims; returns null when the GSTIN is malformed or its checksum is wrong (gstin-utils). */
export function normalizeGstin(input: string): string | null {
  const value = normalizeGSTIN(input);
  return value && isValidGSTIN(value) ? value : null;
}

export const isPin = (v: unknown): v is string => typeof v === 'string' && PIN_PATTERN.test(v);

/** Collapses internal whitespace and trims; keeps Unicode (Hindi) intact. */
export function cleanText(input: string): string {
  return input.replace(/\s+/g, ' ').trim();
}
