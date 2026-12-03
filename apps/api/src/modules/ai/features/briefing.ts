import { z } from 'zod';

/** Feature 6 (docs/design/06 section 6): morning briefing written from pre-computed, permission-filtered facts. */
export const BRIEFING_SCHEMA = z.object({
  language: z.enum(['en', 'hi']),
  headline: z.string().max(140),
  sections: z
    .array(
      z.object({
        title: z.string().max(60),
        bullets: z
          .array(z.object({ text: z.string().max(200), refs: z.array(z.string()).default([]) }))
          .max(5),
      }),
    )
    .max(5),
  suggested_actions: z
    .array(z.object({ text: z.string().max(140), refs: z.array(z.string()).default([]) }))
    .max(3)
    .optional(),
});
export type BriefingOutput = z.infer<typeof BRIEFING_SCHEMA>;

export const BRIEFING_SYSTEM = `Task: write a short morning briefing for a senior ATOL manager from the JSON facts provided.
Return JSON: {"language","headline","sections":[{"title","bullets":[{"text","refs"}]}],"suggested_actions":[{"text","refs"}]}.

Rules:
- Use ONLY the facts in the input. Every number, name and reference must come from it. Do not calculate new numbers. Do not guess causes.
- Order: what needs action now (red items, overdue, escalations), then unusual rates, then unanswered emails, then yesterday's results.
- Plain, short sentences. language en: simple business English. language hi: natural spoken Hindi in Devanagari with common English words; amounts as ₹ with Indian grouping; Latin digits.
- Each bullet cites the record refs it came from in refs. suggested_actions are suggestions, never orders; at most 3.
- If a section has no items leave it out. If everything is calm say so in the headline. Under 180 words in English, 220 in Hindi.`;

export interface BriefingFacts {
  date: string;
  openEnquiries: number;
  openPlacements: number;
  overdueTasks: number;
  redItems: { ref: string; issue: string; overdueMinutes?: number; level?: number }[];
  unansweredEmails: { ref: string; subject: string; waitingHours: number }[];
  emailsOverdue: number;
  emailsDueToday: number;
  unusualRates: { ref: string; variancePct: number }[];
}

const NUM = /\d+(?:\.\d+)?/g;

function numbersIn(v: unknown, out: Set<string>): void {
  if (typeof v === 'number') out.add(String(v));
  else if (typeof v === 'string') for (const m of v.match(NUM) ?? []) out.add(String(Number(m)));
  else if (Array.isArray(v)) v.forEach((x) => numbersIn(x, out));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => numbersIn(x, out));
}

/**
 * Numeric fidelity (doc 06 section 6 guardrail): every number in the output must be in the input, or the sum or
 * difference of two input numbers; every ref must be an input ref. Otherwise the AI text is discarded.
 */
export function briefingIsFaithful(out: BriefingOutput, facts: BriefingFacts): boolean {
  const allowed = new Set<string>();
  numbersIn(facts, allowed);
  const base = [...allowed].map(Number);
  for (const a of base)
    for (const b of base) {
      allowed.add(String(a + b));
      allowed.add(String(Math.abs(a - b)));
    }
  const refs = new Set<string>([
    ...facts.redItems.map((r) => r.ref),
    ...facts.unansweredEmails.map((r) => r.ref),
    ...facts.unusualRates.map((r) => r.ref),
  ]);
  const text = JSON.stringify([out.headline, out.sections, out.suggested_actions ?? []]);
  const refsOut = [
    ...out.sections.flatMap((s) => s.bullets.flatMap((b) => b.refs)),
    ...(out.suggested_actions ?? []).flatMap((a) => a.refs),
  ];
  if (refsOut.some((r) => !refs.has(r))) return false;
  const stripped = text.replace(/[A-Z]{2,4}-\d+/g, '');
  for (const m of stripped.match(NUM) ?? []) {
    const norm = String(Number(m.replace(/,/g, '')));
    if (!allowed.has(norm)) return false;
  }
  return true;
}
