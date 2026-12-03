import { parsePhoneNumberFromString } from 'libphonenumber-js';

/**
 * Phone as shown to people (design 04 s2.1): an Indian number `919811100001` or `+91 98111 00001` becomes
 * `98111 00001`; a foreign number keeps its international form; anything unparsable is shown as typed.
 * The API stores mobiles as `91XXXXXXXXXX`; always show them through this function.
 */
export function formatMobile(value: string | null | undefined): string {
  const raw = (value ?? '').trim();
  if (!raw) return '';
  const digits = raw.replace(/\D/g, '');
  const e164 = raw.startsWith('+')
    ? `+${digits}`
    : digits.length === 12 && digits.startsWith('91')
      ? `+${digits}`
      : raw;
  const p = parsePhoneNumberFromString(e164, 'IN');
  if (!p) return raw;
  if (p.country === 'IN') {
    const n = p.nationalNumber;
    return n.length === 10 ? `${n.slice(0, 5)} ${n.slice(5)}` : p.formatNational();
  }
  return p.formatInternational();
}
