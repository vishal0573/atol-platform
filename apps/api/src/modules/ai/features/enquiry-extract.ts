import { z } from 'zod';

/** Feature 2 (docs/design/06 section 2): read an enquiry email or pasted text and pre-fill the form. Never saved by AI. */
const nullableStr = z.string().max(300).nullable().optional();
export const EXTRACT_SCHEMA = z.object({
  enquiry_type: z.enum([
    'single_immediate',
    'multiple_immediate',
    'rfq_large',
    'contractual',
    'not_an_enquiry',
  ]),
  customer_name: nullableStr,
  contract: z
    .object({
      duration_months: z.number().int().nullable().optional(),
      expected_monthly_vehicles: z.number().int().nullable().optional(),
      start_date: z.string().nullable().optional(),
    })
    .nullable()
    .optional(),
  lines: z
    .array(
      z.object({
        origin: nullableStr,
        destination: nullableStr,
        vehicle_type_text: nullableStr,
        vehicle_type_match: nullableStr,
        quantity: z.number().int().min(1).nullable().optional(),
        material: nullableStr,
        weight_mt: z.number().nullable().optional(),
        loading_date: z.string().nullable().optional(),
        loading_time: z.string().nullable().optional(),
        special_needs: nullableStr,
        evidence: z.string().max(400).optional(),
      }),
    )
    .max(50),
  reply_by: z.string().nullable().optional(),
  priority_hint: z.enum(['normal', 'urgent', 'critical']).optional(),
  missing_fields: z.array(z.string()).default([]),
  confidence: z.number().min(0).max(1),
  notes: z.string().max(400).nullable().optional(),
});
export type ExtractOutput = z.output<typeof EXTRACT_SCHEMA>;

export const EXTRACT_SYSTEM = `Task: extract the transport enquiry from the text into JSON. This pre-fills a form that a person will check.
Return JSON: {"enquiry_type","customer_name","contract":{"duration_months","expected_monthly_vehicles","start_date"},"lines":[{"origin","destination","vehicle_type_text","vehicle_type_match","quantity","material","weight_mt","loading_date","loading_time","special_needs","evidence"}],"reply_by","priority_hint","missing_fields","confidence","notes"}.

Rules:
- enquiry_type: single_immediate = one vehicle for a specific load soon; multiple_immediate = several vehicles for soon; rfq_large = many lanes or a price list request without a firm date; contractual = a duration or monthly volume; not_an_enquiry = no vehicle or rate request.
- One line per lane + vehicle type. Resolve relative dates using "today" given in the text ("kal" = tomorrow). Dates as YYYY-MM-DD, times as 24-hour HH:MM. Unknown -> null.
- vehicle_type_match: the closest item from the "vehicle_types" list, otherwise null. Weights in metric tonnes.
- Cities as written, in standard English spelling. Never guess a city, quantity, date or weight: use null and list the field in missing_fields (origin, destination, vehicle_type, quantity, loading_date, material, weight).
- evidence: quote at most 200 characters of the input that support each line.`;

export interface ExtractContext {
  source: 'email' | 'paste';
  subject?: string | null;
  body: string;
  attachmentNames?: string[];
  today: string;
  vehicleTypes: string[];
}

export function buildExtractContent(c: ExtractContext): string {
  return [
    `source: ${c.source}`,
    `today: ${c.today}`,
    `vehicle_types: ${JSON.stringify(c.vehicleTypes)}`,
    c.subject ? `subject: ${c.subject}` : '',
    c.attachmentNames?.length ? `attachments: ${c.attachmentNames.join(', ')}` : '',
    `body:\n${c.body.slice(0, 8000)}`,
  ]
    .filter(Boolean)
    .join('\n');
}
