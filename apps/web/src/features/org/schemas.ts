import { z } from 'zod';
import { vmsg } from '@/components/Form';
import { isIndianMobile } from '@/features/auth/schemas';
import { isIndianPhone } from './formUtils';

const required = 'val.required';
const text = (max: number, min = 1) =>
  z
    .string()
    .trim()
    .min(1, required)
    .min(min, vmsg('val.min_length', { n: min }))
    .max(max, vmsg('val.max_length', { n: max }));

const codeField = (max: number) =>
  z
    .string()
    .trim()
    .min(1, required)
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(new RegExp(`^[A-Z0-9_-]{2,${max}}$`), 'val.pattern'));

const uuidOrNull = z.string().nullable().optional();

export const zoneSchema = z.object({
  code: codeField(10),
  name: text(60),
  headEmployeeId: uuidOrNull,
});
export type ZoneValues = z.infer<typeof zoneSchema>;

export const regionSchema = z.object({
  code: codeField(10),
  name: text(60),
  zoneId: z.string().min(1, 'val.select_required'),
  managerEmployeeId: uuidOrNull,
});
export type RegionValues = z.infer<typeof regionSchema>;

export const branchSchema = z.object({
  code: codeField(12),
  name: text(80),
  regionId: z.string().min(1, 'val.select_required'),
  locationId: uuidOrNull,
  address: z
    .string()
    .trim()
    .max(500, vmsg('val.max_length', { n: 500 }))
    .optional(),
  phones: z
    .array(z.string().trim())
    .min(1, 'val.required')
    .max(5, vmsg('val.max_length', { n: 5 }))
    .refine((l) => l.every(isIndianPhone), 'val.invalid_mobile'),
  managerEmployeeId: uuidOrNull,
});
export type BranchValues = z.infer<typeof branchSchema>;

export const holidaySchema = z
  .object({
    date: z.string().min(1, required),
    name: text(80),
    scope: z.enum(['company', 'zone', 'branch']),
    zoneId: uuidOrNull,
    branchId: uuidOrNull,
  })
  .superRefine((v, ctx) => {
    if (v.scope === 'zone' && !v.zoneId)
      ctx.addIssue({ code: 'custom', path: ['zoneId'], message: 'val.select_required' });
    if (v.scope === 'branch' && !v.branchId)
      ctx.addIssue({ code: 'custom', path: ['branchId'], message: 'val.select_required' });
  });
export type HolidayValues = z.infer<typeof holidaySchema>;

export const designationSchema = z.object({
  name: text(80, 2),
  verticalId: z.string().min(1, 'val.select_required'),
  levelId: z.string().min(1, 'val.select_required'),
});
export type DesignationValues = z.infer<typeof designationSchema>;

export const employeeSchema = z
  .object({
    code: z
      .string()
      .trim()
      .transform((v) => v.toUpperCase())
      .pipe(z.union([z.literal(''), z.string().regex(/^[A-Z0-9_-]{2,20}$/, 'val.pattern')]))
      .optional(),
    name: text(100, 2),
    mobile: z
      .string()
      .trim()
      .min(1, required)
      .refine((v) => isIndianMobile(v), 'val.mobile'),
    email: z
      .string()
      .trim()
      .max(120, vmsg('val.max_length', { n: 120 }))
      .refine((v) => v === '' || z.string().email().safeParse(v).success, 'val.email')
      .optional(),
    verticalId: z.string().min(1, 'val.select_required'),
    designationId: z.string().min(1, 'val.select_required'),
    scopeType: z.enum(['COMPANY', 'ZONE', 'REGION', 'BRANCH']),
    scopeId: uuidOrNull,
    homeBranchId: uuidOrNull,
    managerId: uuidOrNull,
    backupId: uuidOrNull,
    language: z.enum(['EN', 'HI']),
    status: z.enum(['ACTIVE', 'ON_LEAVE']).optional(),
  })
  .superRefine((v, ctx) => {
    if (v.scopeType !== 'COMPANY' && !v.scopeId)
      ctx.addIssue({ code: 'custom', path: ['scopeId'], message: 'val.required_for_scope' });
    if (v.backupId && v.backupId === v.managerId)
      ctx.addIssue({ code: 'custom', path: ['backupId'], message: 'val.same_value' });
  });
export type EmployeeValues = z.infer<typeof employeeSchema>;

export const delegationSchema = z
  .object({
    delegateId: z.string().min(1, 'val.select_required'),
    range: z.tuple([z.string(), z.string()]).refine((r) => !!r[0] && !!r[1], required),
    reason: z
      .string()
      .trim()
      .max(200, vmsg('val.max_length', { n: 200 }))
      .optional(),
  })
  .refine((v) => !v.range[0] || !v.range[1] || v.range[1] >= v.range[0], {
    path: ['range'],
    message: 'val.invalid_date_range',
  });
export type DelegationValues = z.infer<typeof delegationSchema>;

export const roleSchema = z.object({
  code: z
    .string()
    .trim()
    .min(1, required)
    .transform((v) => v.toUpperCase())
    .pipe(z.string().regex(/^[A-Z][A-Z0-9_]{1,39}$/, 'val.pattern')),
  name: text(80),
  description: z
    .string()
    .trim()
    .max(300, vmsg('val.max_length', { n: 300 }))
    .optional(),
  dataScope: z.enum(['COMPANY', 'VERTICAL', 'ZONE', 'REGION', 'BRANCH', 'TEAM', 'OWN']),
});
export type RoleValues = z.infer<typeof roleSchema>;
