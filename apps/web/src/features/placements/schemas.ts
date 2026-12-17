import dayjs from 'dayjs';
import { z } from 'zod';
import { vmsg } from '@/components/Form';
import { PRIORITIES } from '@/features/enquiries/api';
import { cargoBody, cargoIssues, cargoShape } from '@/features/enquiries/cargo';
import { routeValueSchema } from '@/features/enquiries/schemas';

export const MAX_PLACEMENT_QTY = 500;

const text = (max: number) =>
  z
    .string()
    .trim()
    .max(max, vmsg('val.max_length', { n: max }))
    .optional();

export const placementSchema = z
  .object({
    clientId: z.string().min(1, 'val.required'),
    route: routeValueSchema,
    vehicleTypeId: z.string().min(1, 'val.select_required'),
    qtyRequired: z
      .number({ invalid_type_error: 'plc.val.qty', required_error: 'plc.val.qty' })
      .int(vmsg('plc.val.qty', { max: MAX_PLACEMENT_QTY }))
      .min(1, vmsg('plc.val.qty', { max: MAX_PLACEMENT_QTY }))
      .max(MAX_PLACEMENT_QTY, vmsg('plc.val.qty', { max: MAX_PLACEMENT_QTY })),
    loadingAt: z.string({ required_error: 'val.required' }).min(1, 'val.required'),
    loadingPoint: z
      .string()
      .trim()
      .min(5, vmsg('val.min_length', { n: 5 }))
      .max(200, vmsg('val.max_length', { n: 200 })),
    unloadingPoint: z
      .string()
      .trim()
      .min(5, vmsg('val.min_length', { n: 5 }))
      .max(200, vmsg('val.max_length', { n: 200 })),
    priority: z.enum(PRIORITIES),
    quoteDeadlineAt: z.string().optional(),
    deadlineAt: z.string().optional(),
    clientRate: z.number().nullable().optional(),
    remarks: text(2000),
    ...cargoShape,
    cargoWeightT: z.number().nullable().optional(),
  })
  .superRefine((v, ctx) => {
    const add = (path: string, message: string) =>
      ctx.addIssue({ code: 'custom', path: [path], message });
    if (!v.route.originId || !v.route.destinationId) add('route', 'val.required');
    else if (!v.route.routeId) add('route', 'enq.route.none');
    const load = dayjs(v.loadingAt);
    if (v.loadingAt) {
      if (load.isBefore(dayjs().add(1, 'hour'))) add('loadingAt', 'plc.val.reporting_soon');
      else if (load.isAfter(dayjs().add(90, 'day'))) add('loadingAt', 'enq.val.loading_far');
    }
    cargoIssues(v, v.cargoWeightT, 'cargoWeightT', add);
    if (v.quoteDeadlineAt) {
      if (dayjs(v.quoteDeadlineAt).isBefore(dayjs()))
        add('quoteDeadlineAt', 'enq.val.deadline_past');
    }
    if (v.deadlineAt) {
      if (v.quoteDeadlineAt && !dayjs(v.deadlineAt).isAfter(v.quoteDeadlineAt))
        add('deadlineAt', 'plc.val.after_quote');
      else if (v.loadingAt && !dayjs(v.deadlineAt).isBefore(load))
        add('deadlineAt', 'plc.val.before_reporting');
    }
  });

export type PlacementFormValues = z.input<typeof placementSchema>;

export function placementBody(v: z.output<typeof placementSchema>, canClientRate: boolean) {
  return {
    clientId: v.clientId,
    routeId: v.route.routeId as string,
    vehicleTypeId: v.vehicleTypeId,
    qtyRequired: v.qtyRequired,
    loadingAt: dayjs(v.loadingAt).toISOString(),
    loadingPoint: v.loadingPoint,
    unloadingPoint: v.unloadingPoint,
    priority: v.priority,
    quoteDeadlineAt: v.quoteDeadlineAt ? dayjs(v.quoteDeadlineAt).toISOString() : undefined,
    deadlineAt: v.deadlineAt ? dayjs(v.deadlineAt).toISOString() : undefined,
    clientRatePaise: canClientRate && v.clientRate ? Math.round(v.clientRate * 100) : undefined,
    remarks: v.remarks || undefined,
    ...cargoBody(v),
    // null clears a stored weight on edit
    cargoWeightT: v.cargoWeightT ?? null,
  };
}
