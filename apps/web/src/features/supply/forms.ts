import { isValidGSTIN, normalizeGSTIN } from 'gstin-utils';
import { parsePhoneNumberFromString } from 'libphonenumber-js';
import type { FieldPath, FieldValues, UseFormReturn } from 'react-hook-form';
import { z } from 'zod';
import { toAppError } from '@/api/problem';
import { vmsg } from '@/components/Form';
import { isIndianMobile } from '@/features/auth/schemas';
import i18n from '@/i18n';

const PAN = /^[A-Z]{5}[0-9]{4}[A-Z]$/;

/** 10-digit national number the API expects (it stores 91 + number). */
export const nationalMobile = (v: string): string =>
  parsePhoneNumberFromString(v.trim(), 'IN')?.nationalNumber ?? v.trim();

export const mobileField = z
  .string()
  .trim()
  .min(1, 'val.required')
  .refine((v) => v === '' || isIndianMobile(v), 'val.invalid_mobile');

const optionalMobile = z
  .string()
  .trim()
  .refine((v) => v === '' || isIndianMobile(v), 'val.invalid_mobile')
  .optional();

export const nameField = z
  .string()
  .trim()
  .min(1, 'val.required')
  .min(2, vmsg('val.min_length', { n: 2 }))
  .max(100, vmsg('val.max_length', { n: 100 }));

export const gstinField = z
  .string()
  .trim()
  .refine((v) => v === '' || (isValidGSTIN(normalizeGSTIN(v) ?? '') && !!normalizeGSTIN(v)), {
    message: 'val.invalid_gstin',
  })
  .optional();

export const panField = z
  .string()
  .trim()
  .transform((v) => v.toUpperCase())
  .pipe(z.string().refine((v) => v === '' || PAN.test(v), 'val.invalid_pan'))
  .optional();

export const firmField = z
  .string()
  .trim()
  .min(1, 'val.required')
  .min(2, vmsg('val.min_length', { n: 2 }))
  .max(150, vmsg('val.max_length', { n: 150 }));

export const contactSchema = z.object({
  name: nameField,
  mobile: mobileField,
  whatsapp: optionalMobile,
  consent: z.boolean(),
  isPrimary: z.boolean(),
});
export type ContactValues = z.input<typeof contactSchema>;

export const vendorBaseSchema = z.object({
  firm: firmField,
  gstin: gstinField,
  pan: panField,
  baseLocationId: z.string().optional(),
  onboardingBranchId: z.string().optional(),
  language: z.enum(['EN', 'HI']),
});

export const vendorCreateSchema = vendorBaseSchema
  .extend({
    type: z.enum(['OWNER', 'BROKER', 'BROKER_OWNER'], { message: 'val.select_required' }),
    contacts: z
      .array(contactSchema)
      .min(1, 'val.at_least_one')
      .max(10, vmsg('val.max_items', { n: 10 })),
  })
  .superRefine((v, ctx) => {
    if (v.contacts.filter((c) => c.isPrimary).length !== 1)
      ctx.addIssue({ code: 'custom', path: ['contacts'], message: 'val.one_primary' });
    const seen = new Set<string>();
    v.contacts.forEach((c, i) => {
      const n = isIndianMobile(c.mobile) ? nationalMobile(c.mobile) : c.mobile;
      if (seen.has(n))
        ctx.addIssue({
          code: 'custom',
          path: ['contacts', i, 'mobile'],
          message: 'val.duplicate_in_file',
        });
      seen.add(n);
    });
  });
export type VendorCreateValues = z.input<typeof vendorCreateSchema>;

export const contactEditSchema = contactSchema.omit({ isPrimary: true }).extend({
  isPrimary: z.boolean(),
});

/**
 * Put 409 / 422 field errors on the form: the localised text of the error code (val.<code>), with
 * params (MOBILE_TAKEN_BY -> {{firm}}). Unlike the masters helper, indexed paths such as
 * `contacts[0].mobile` are kept so the message lands under the right row. Returns true when handled.
 */
export function applySupplyErrors<T extends FieldValues>(
  form: UseFormReturn<T>,
  error: unknown,
): boolean {
  const err = toAppError(error);
  if ((err.status !== 422 && err.status !== 409) || err.fieldErrors.length === 0) return false;
  err.fieldErrors.forEach((fe, i) => {
    const key = `val.${fe.code.toLowerCase()}`;
    form.setError(
      fe.field as FieldPath<T>,
      { type: 'server', message: vmsg(i18n.exists(key) ? key : 'val.server_generic', fe.params) },
      { shouldFocus: i === 0 },
    );
  });
  return true;
}

/** Text of an RHF/zod error message that may be an i18n key or a JSON-encoded key plus params (see vmsg). */
export function messageText(msg: string | undefined): string | undefined {
  if (!msg) return undefined;
  if (msg.startsWith('{')) {
    try {
      const { key, params } = JSON.parse(msg) as { key: string; params?: Record<string, unknown> };
      return i18n.t(key, params);
    } catch {
      return msg;
    }
  }
  return i18n.exists(msg) ? i18n.t(msg) : msg;
}
