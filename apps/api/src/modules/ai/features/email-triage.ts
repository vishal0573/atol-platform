import { z } from 'zod';
import type { AiCategory, Urgency } from '@prisma/client';

/** Feature 1 (docs/design/06 section 1): classify one incoming email. A suggestion only; rules assign owner and timer. */
export const TRIAGE_SCHEMA = z.object({
  category: z.enum([
    'new_enquiry',
    'rfq_or_contract',
    'vendor_rate',
    'client_followup',
    'complaint',
    'payment_or_billing',
    'internal',
    'spam_or_promo',
    'other',
  ]),
  urgency: z.enum(['normal', 'urgent', 'critical']),
  confidence: z.number().min(0).max(1),
  language: z.enum(['en', 'hi', 'hinglish', 'other']).optional(),
  has_enquiry_details: z.boolean().optional(),
  needs_reply: z.boolean().optional(),
  sentiment: z.enum(['positive', 'neutral', 'negative']).optional(),
  suggested_labels: z.array(z.string().max(40)).max(4).optional(),
  reason: z.string().max(200),
});
export type TriageOutput = z.infer<typeof TRIAGE_SCHEMA>;

export const TRIAGE_SYSTEM = `Task: classify one incoming email for ATOL's shared inbox.
Return JSON: {"category","urgency","confidence","language","has_enquiry_details","needs_reply","sentiment","suggested_labels","reason"}.

Categories: new_enquiry (a client asks for a vehicle or rate for one or a few specific loads), rfq_or_contract (many lanes, many vehicles or a long period, tender, annual rate contract, Excel of lanes), vendor_rate (a broker or owner sends rates or availability), client_followup (an existing client chases a quote, asks status or confirms a booking), complaint (delay, damage, shortage, wrong vehicle, billing dispute), payment_or_billing (invoices, outstanding, payment advice, GST or POD), internal (from an ATOL staff domain), spam_or_promo (newsletters, marketing, phishing), other.
Urgency: critical = loading today or within 4 hours, or complaint with cargo at risk; urgent = loading within 24 hours, a client chasing a quote, or a complaint; normal = everything else.
needs_reply is false for spam, delivery notifications and pure acknowledgements. Prefer rfq_or_contract over new_enquiry when volumes, durations or many lanes appear. Give a one-line reason in English. confidence is between 0 and 1.`;

const CATEGORY: Record<TriageOutput['category'], AiCategory> = {
  new_enquiry: 'ENQUIRY',
  rfq_or_contract: 'ENQUIRY',
  vendor_rate: 'VENDOR_RATE',
  client_followup: 'CLIENT_FOLLOWUP',
  complaint: 'COMPLAINT',
  payment_or_billing: 'PAYMENT',
  internal: 'OTHER',
  spam_or_promo: 'OTHER',
  other: 'OTHER',
};
const URGENCY: Record<TriageOutput['urgency'], Urgency> = {
  normal: 'NORMAL',
  urgent: 'HIGH',
  critical: 'HIGH',
};

export const LOW_CONFIDENCE = 0.6;

/** Maps the model's labels to the schema enums (`RATE_REQUEST` is not produced by the prompt, see decision D-40). */
export function mapTriage(o: TriageOutput) {
  const noReply = o.needs_reply === false || o.category === 'spam_or_promo';
  return {
    category: CATEGORY[o.category],
    rfq: o.category === 'rfq_or_contract',
    urgency: URGENCY[o.urgency],
    critical: o.urgency === 'critical',
    confidence: o.confidence,
    unsure: o.confidence < LOW_CONFIDENCE,
    noReplyNeeded: noReply,
    labels: o.suggested_labels ?? [],
    reason: o.reason,
  };
}
