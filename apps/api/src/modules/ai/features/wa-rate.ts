import { z } from 'zod';

/** Feature 4 (docs/design/06 section 4): read a vendor's WhatsApp message for rate offers. Suggestions only. */
export const WA_RATE_SCHEMA = z.object({
  is_rate_message: z.boolean(),
  intent: z
    .enum(['rate_offer', 'not_available', 'question', 'vehicle_details', 'greeting', 'other'])
    .optional(),
  quotes: z
    .array(
      z.object({
        req_no: z.string().max(40).nullable().optional(),
        origin: z.string().max(100).nullable().optional(),
        destination: z.string().max(100).nullable().optional(),
        vehicle_text: z.string().max(100).nullable().optional(),
        rate_inr: z.number().int().min(1000).max(1_000_000),
        rate_basis: z.enum(['per_vehicle', 'per_tonne', 'per_km', 'unknown']).optional(),
        quantity: z.number().int().min(1).max(500).nullable().optional(),
        remarks: z.string().max(120).nullable().optional(),
        span: z.string().max(300).optional(),
        confidence: z.number().min(0).max(1),
      }),
    )
    .max(10),
  ambiguity: z.string().max(160).nullable().optional(),
  confidence: z.number().min(0).max(1),
});
export type WaRateOutput = z.infer<typeof WA_RATE_SCHEMA>;

export const WA_RATE_SYSTEM = `Task: read one WhatsApp message from a transport vendor (broker or lorry owner) and extract any rate offer.
Return JSON: {"is_rate_message","intent","quotes":[{"req_no","origin","destination","vehicle_text","rate_inr","rate_basis","quantity","remarks","span","confidence"}],"ambiguity","confidence"}.

How vendors write rates:
- "32 ft Mumbai Delhi 45000", "Mumbai-Delhi 32 ft 45k", "45 hazar", "pachpan hazar" (55,000), "saadhe paintalis hazar" (45,500), "dedh lakh" (1,50,000), "sava lakh" (1,25,000), "dhai hazar" (2,500), "23.5" or "23.5k" (23,500).
- A rate usually means rupees per vehicle for the whole trip. If the writer says "per ton", "per tonne", "ton ka" or "per km", set rate_basis accordingly and do not convert.
- Quantity: "2 gaadi", "do gaadi", "2 vehicles", "x2".
- Match to open_requirements by route, vehicle and context. If exactly one requirement fits, set req_no. If more than one could fit, set req_no null and describe the doubt in ambiguity. Never choose between them by guessing.
- "NA", "nahi hai", "gaadi nahi", "khali nahi" means not_available: is_rate_message false and intent not_available.
- Ignore phone numbers, vehicle numbers and dates when looking for the rate. Vehicle numbers like MH04AB1234 are not rates.
- If a number looks wrong, still extract it and lower the confidence; the platform checks against benchmark separately.
- Messages with several rates give one quote per route.
- Do not reply to the vendor. Do not decide anything.`;

export interface WaRateContext {
  text: string;
  vendorName: string;
  openRequirements: {
    number: string;
    route: string;
    vehicle: string;
    qty: number;
    deadline?: string | null;
  }[];
  receivedAt: string;
}

export function buildWaRateContent(c: WaRateContext): string {
  return JSON.stringify({
    message_text: c.text,
    message_type: 'text',
    sender: { name: c.vendorName },
    open_requirements: c.openRequirements.map((r) => ({
      req_no: r.number,
      route: r.route,
      vehicle: r.vehicle,
      qty: r.qty,
      deadline: r.deadline ?? null,
    })),
    received_at: c.receivedAt,
  });
}
