import { parsePhoneNumberFromString } from 'libphonenumber-js';

export type Identifier = { kind: 'email'; value: string } | { kind: 'mobile'; value: string };

/** Mobile -> E.164 digits without plus (919876543210), or null when not a valid Indian mobile. */
export function normalizeMobile(input: string): string | null {
  const parsed = parsePhoneNumberFromString(input.trim(), 'IN');
  if (!parsed || !parsed.isValid()) return null;
  const type = parsed.getType();
  if (type && type !== 'MOBILE' && type !== 'FIXED_LINE_OR_MOBILE') return null;
  return parsed.number.replace(/^\+/, '');
}

/** Login identifier: contains "@" -> email (lower-cased), else a mobile number. */
export function parseIdentifier(input: string): Identifier | null {
  const value = input.trim();
  if (value.includes('@')) return { kind: 'email', value: value.toLowerCase() };
  const mobile = normalizeMobile(value);
  return mobile ? { kind: 'mobile', value: mobile } : null;
}
