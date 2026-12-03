import { z } from 'zod';
import { vmsg } from '@/components/Form';
import { FREQUENCIES, WINDOWS } from './api';

const numField = (min: number, max: number) =>
  z
    .union([z.number(), z.string(), z.null()])
    .optional()
    .transform((v) => (v === '' || v === null || v === undefined ? undefined : Number(v)))
    .pipe(
      z
        .number({ invalid_type_error: 'val.integer' })
        .int('val.integer')
        .min(min, vmsg('val.min', { min }))
        .max(max, vmsg('val.max', { max }))
        .optional(),
    );

/**
 * Report schedule form: weekly needs a weekday (Monday 1 to Sunday 7), monthly a day of month 1 to 28 (so every month
 * has it), at least one recipient role and at most 20, time as HH:mm in IST.
 */
export const scheduleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(1, 'val.required')
      .min(2, vmsg('val.min_length', { n: 2 }))
      .max(120, vmsg('val.max_length', { n: 120 })),
    report: z.string().min(1, 'val.select_required'),
    frequency: z.enum(FREQUENCIES as [string, ...string[]], {
      errorMap: () => ({ message: 'val.enum' }),
    }),
    time: z
      .string()
      .min(1, 'val.required')
      .regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'val.invalid_time'),
    weekday: numField(1, 7),
    dayOfMonth: numField(1, 28),
    window: z.enum(WINDOWS, { errorMap: () => ({ message: 'val.enum' }) }),
    roles: z
      .array(z.string().trim().min(1))
      .min(1, 'val.at_least_one')
      .max(20, vmsg('val.max_items', { n: 20 })),
    branchId: z.string().optional().nullable(),
  })
  .superRefine((v, ctx) => {
    if (v.frequency === 'WEEKLY' && v.weekday === undefined)
      ctx.addIssue({ code: 'custom', path: ['weekday'], message: 'val.required' });
    if (v.frequency === 'MONTHLY' && v.dayOfMonth === undefined)
      ctx.addIssue({ code: 'custom', path: ['dayOfMonth'], message: 'val.required' });
  });
export type ScheduleValues = z.input<typeof scheduleSchema>;
export type ScheduleOutput = z.output<typeof scheduleSchema>;
