import { parsePhoneNumberFromString } from 'libphonenumber-js';
import { z } from 'zod';

const emailSchema = z.string().email();

/** Indian mobile: valid per libphonenumber-js, country IN, 10 digits starting 6-9 (design 10 s2). */
export function isIndianMobile(value: string): boolean {
  const p = parsePhoneNumberFromString(value.trim(), 'IN');
  return !!p && p.isValid() && p.country === 'IN' && /^[6-9][0-9]{9}$/.test(p.nationalNumber);
}

/** Email, or an Indian mobile. */
export function isLoginIdentifier(value: string): boolean {
  return emailSchema.safeParse(value.trim()).success || isIndianMobile(value);
}

/** Normalise what is sent to the API: lowercase email or E.164 mobile. */
export function normaliseIdentifier(value: string): string {
  const v = value.trim();
  if (emailSchema.safeParse(v).success) return v.toLowerCase();
  return parsePhoneNumberFromString(v, 'IN')?.number ?? v;
}

// Messages are i18n keys (translated at render time so a language switch re-translates them).
export const loginSchema = z.object({
  identifier: z
    .string()
    .trim()
    .min(1, 'val.required')
    .refine((v) => v.length === 0 || isLoginIdentifier(v), 'val.identifier'),
  password: z.string().min(1, 'val.required'),
});

export type LoginValues = z.infer<typeof loginSchema>;
