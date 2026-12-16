import dayjs from 'dayjs';
import { z } from 'zod';
import { vmsg } from '@/components/Form';
import { cargoBody, cargoIssues, cargoShape } from './cargo';
import { DURATIONS, ENQUIRY_TYPES, PRIORITIES, type Duration, type EnquiryType } from './api';

export const MAX_LINE_QTY = 99;
export const MAX_LINES = 20;
export const MAX_CONTRACT_QTY = 500;

const optionalText = (max: number) =>
  z
    .string()
    .trim()
    .max(max, vmsg('val.max_length', { n: max }))
    .optional();

export const routeValueSchema = z.object({
  originId: z.string().optional(),
  destinationId: z.string().optional(),
  routeId: z.string().optional(),
});

export const lineSchema = z.object({
  route: routeValueSchema,
  vehicleTypeId: z.string().optional(),
  qty: z.number({ invalid_type_error: 'enq.val.qty' }).nullable().optional(),
  loadingAt: z.string().optional(),
  material: optionalText(100),
  weightT: z.number().nullable().optional(),
  ...cargoShape,
  /** Customer target rate in rupees (confidential field group client_rate). */
  targetRupees: z.number().nullable().optional(),
});
export type LineValues = z.input<typeof lineSchema>;

export const enquirySchema = z
  .object({
    type: z.enum(ENQUIRY_TYPES),
    priority: z.enum(PRIORITIES),
    duration: z.enum(DURATIONS),
    clientId: z.string().min(1, 'val.required'),
    clientContactId: z.string().optional(),
    lines: z.array(lineSchema).max(MAX_LINES, vmsg('enq.val.too_many_lines', { max: MAX_LINES })),
    contract: z
      .object({
        months: z.number().nullable().optional(),
        monthlyQty: z.number().nullable().optional(),
        startOn: z.string().optional(),
      })
      .optional(),
    quoteDeadlineAt: z.string().optional(),
    remarks: optionalText(2000),
    internalRemarks: optionalText(1000),
  })
  .superRefine((v, ctx) => {
    const add = (path: (string | number)[], message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path, message });
    const immediate = v.type === 'SINGLE' || v.type === 'MULTIPLE';

    if (immediate && v.duration !== 'IMMEDIATE') add(['duration'], 'enq.val.duration_immediate');
    if (v.type === 'CONTRACT' && v.duration === 'IMMEDIATE')
      add(['duration'], 'enq.val.duration_contract');
    if (immediate && v.lines.length === 0) add(['lines'], 'enq.val.lines_required');
    if (v.type === 'SINGLE' && v.lines.length > 1) add(['lines'], 'enq.val.single_one_line');

    v.lines.forEach((l, i) => {
      const used = immediate || !!(l.route.originId || l.route.destinationId || l.vehicleTypeId);
      if (!used) return;
      if (!l.route.originId || !l.route.destinationId) add(['lines', i, 'route'], 'val.required');
      else if (!l.route.routeId) add(['lines', i, 'route'], 'enq.route.none');
      if (!l.vehicleTypeId) add(['lines', i, 'vehicleTypeId'], 'val.select_required');
      const q = l.qty;
      if (q == null || !Number.isInteger(q) || q < 1 || q > MAX_LINE_QTY) {
        add(['lines', i, 'qty'], vmsg('enq.val.qty', { max: MAX_LINE_QTY }));
      } else if (v.type === 'SINGLE' && q > 1) {
        add(['lines', i, 'qty'], 'enq.val.single_qty_too_high');
      }
      if (immediate) {
        if (!l.loadingAt) add(['lines', i, 'loadingAt'], 'val.required');
        else if (dayjs(l.loadingAt).isBefore(dayjs()))
          add(['lines', i, 'loadingAt'], 'enq.val.loading_past');
        else if (dayjs(l.loadingAt).isAfter(dayjs().add(90, 'day')))
          add(['lines', i, 'loadingAt'], 'enq.val.loading_far');
      }
      if ((l.cargoClass ?? 'STANDARD') === 'STANDARD') {
        if (l.weightT != null && (l.weightT < 0.1 || l.weightT > 60))
          add(['lines', i, 'weightT'], 'enq.val.weight');
      } else {
        cargoIssues(l, l.weightT, 'weightT', (field, message) => add(['lines', i, field], message));
      }
    });

    if (v.type === 'CONTRACT') {
      const months = v.contract?.months ?? monthsOf(v.duration);
      if (!months || months < 1 || months > 60) add(['contract', 'months'], 'enq.val.months');
      const mq = v.contract?.monthlyQty;
      if (mq == null || !Number.isInteger(mq) || mq < 1 || mq > MAX_CONTRACT_QTY)
        add(['contract', 'monthlyQty'], vmsg('enq.val.qty', { max: MAX_CONTRACT_QTY }));
      if (!v.contract?.startOn) add(['contract', 'startOn'], 'val.required');
      else if (dayjs(v.contract.startOn).isBefore(dayjs().startOf('day')))
        add(['contract', 'startOn'], 'enq.val.start_past');
    }
    if (v.quoteDeadlineAt && dayjs(v.quoteDeadlineAt).isBefore(dayjs()))
      add(['quoteDeadlineAt'], 'enq.val.deadline_past');
  });

export type EnquiryFormValues = z.input<typeof enquirySchema>;

export function monthsOf(d: Duration): number | undefined {
  return d === 'M3' ? 3 : d === 'M6' ? 6 : d === 'M12' ? 12 : undefined;
}

export const emptyLine = (): LineValues => ({
  route: {},
  vehicleTypeId: undefined,
  qty: 1,
  loadingAt: undefined,
  loadType: 'FTL',
  cargoClass: 'STANDARD',
});

export function defaultsFor(type: EnquiryType): EnquiryFormValues {
  const immediate = type === 'SINGLE' || type === 'MULTIPLE';
  return {
    type,
    priority: 'NORMAL',
    duration: type === 'CONTRACT' ? 'M12' : 'IMMEDIATE',
    clientId: '',
    lines: immediate ? [emptyLine()] : [],
    contract: type === 'CONTRACT' ? { months: null, monthlyQty: null } : undefined,
    remarks: '',
    internalRemarks: '',
  };
}

/** Body of POST /enquiries and PATCH /enquiries/:id from the form. Target rate only with the client_rate group. */
export function toEnquiryBody(v: z.output<typeof enquirySchema>, canClientRate: boolean) {
  const immediate = v.type === 'SINGLE' || v.type === 'MULTIPLE';
  return {
    type: v.type,
    duration: v.duration,
    priority: v.priority,
    clientId: v.clientId,
    clientContactId: v.clientContactId || undefined,
    lines: v.lines
      .filter((l) => immediate || l.route.routeId)
      .map((l) => ({
        routeId: l.route.routeId as string,
        vehicleTypeId: l.vehicleTypeId as string,
        qty: l.qty as number,
        loadingAt: l.loadingAt ? dayjs(l.loadingAt).toISOString() : undefined,
        material: l.material || undefined,
        weightT: l.weightT ?? undefined,
        ...cargoBody(l),
        targetRatePaise:
          canClientRate && l.targetRupees ? Math.round(l.targetRupees * 100) : undefined,
      })),
    contract:
      v.type === 'CONTRACT'
        ? {
            months: v.contract?.months ?? monthsOf(v.duration),
            monthlyQty: v.contract?.monthlyQty ?? undefined,
            startOn: v.contract?.startOn,
          }
        : undefined,
    remarks: v.remarks || undefined,
    internalRemarks: v.internalRemarks || undefined,
    quoteDeadlineAt: v.quoteDeadlineAt ? dayjs(v.quoteDeadlineAt).toISOString() : undefined,
  };
}
