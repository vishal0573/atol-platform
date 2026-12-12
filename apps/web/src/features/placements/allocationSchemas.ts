import dayjs from 'dayjs';
import { z } from 'zod';
import { vmsg } from '@/components/Form';
import { ALLOCATION_SOURCES } from './api';

export const MOBILE = /^(\+?91)?[6-9]\d{9}$/;
export const REG = /^[A-Za-z0-9 -]{4,20}$/;

export const detailFields = {
  vehicleRegNo: z
    .string()
    .trim()
    .max(20, vmsg('val.max_length', { n: 20 }))
    .refine((v) => v === '' || REG.test(v), 'plc.val.vehicle_no')
    .optional(),
  driverName: z
    .string()
    .trim()
    .max(100, vmsg('val.max_length', { n: 100 }))
    .optional(),
  driverMobile: z
    .string()
    .trim()
    .refine((v) => v === '' || MOBILE.test(v.replace(/\s/g, '')), 'val.invalid_mobile')
    .optional(),
  rate: z.number().nullable().optional(),
  reportingAt: z.string().optional(),
  overrideReason: z.string().trim().max(300).optional(),
};

export const addSchema = z
  .object({
    source: z.enum(ALLOCATION_SOURCES, {
      required_error: 'val.select_required',
      invalid_type_error: 'val.select_required',
    }),
    vendorId: z.string().optional(),
    vehicleId: z.string().optional(),
    qty: z.number().nullable().optional(),
    ...detailFields,
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (v.source === 'OWN_FLEET') {
      if (!v.vehicleId) add('vehicleId', 'val.select_required');
    } else {
      if (!v.vendorId) add('vendorId', 'val.select_required');
      if (v.qty == null || !Number.isInteger(v.qty) || v.qty < 1) add('qty', 'plc.val.line_qty');
    }
  });
export const lineSchema = z.object(detailFields);
export const backOutSchema = z.object({
  reasonCodeId: z.string({ required_error: 'val.select_required' }).min(1, 'val.select_required'),
  remarks: z.string().trim().max(300).optional(),
});

export const detailBody = (
  v: {
    vehicleRegNo?: string;
    driverName?: string;
    driverMobile?: string;
    rate?: number | null;
    reportingAt?: string;
    overrideReason?: string;
  },
  canRate: boolean,
) => ({
  vehicleRegNo: v.vehicleRegNo || undefined,
  driverName: v.driverName || undefined,
  driverMobile: v.driverMobile ? v.driverMobile.replace(/\s/g, '') : undefined,
  ratePaise: canRate && v.rate ? Math.round(v.rate * 100) : undefined,
  reportingAt: v.reportingAt ? dayjs(v.reportingAt).toISOString() : undefined,
  overrideReason: v.overrideReason || undefined,
});
