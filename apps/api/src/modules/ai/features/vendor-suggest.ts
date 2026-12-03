import { z } from 'zod';

/** Feature 9 (docs/design/06 section 9): reasons for a ranking the platform already computed. The model never re-ranks. */
export const SUGGEST_SCHEMA = z.object({
  language: z.enum(['en', 'hi']).optional(),
  suggestions: z
    .array(
      z.object({
        vendor_id: z.string().max(60),
        reason: z.string().min(1).max(200),
        strengths: z.array(z.string().max(60)).max(3).optional(),
        caution: z.string().max(100).nullable().optional(),
      }),
    )
    .max(10),
  coverage_note: z.string().max(160).nullable().optional(),
});
export type SuggestOutput = z.infer<typeof SUGGEST_SCHEMA>;

export const SUGGEST_SYSTEM = `Task: for each candidate vendor (keep the platform's order; do not re-rank), write a short, factual reason why this vendor is a good fit for the requirement, using only the numbers provided, plus one caution if the data shows a risk.
Return JSON: {"language","suggestions":[{"vendor_id","reason","strengths","caution"}],"coverage_note"}.

Rules:
- Use facts: trips on this route, average and last rate (only if present), how many quotes they sent, whether they are available now.
- Do not compare with named other vendors. Do not say "best" or "cheapest" unless the data supports it directly (lowest_rate_inr or rank 1).
- Caution examples: few trips on the route (under 3). Do not invent cautions.
- If fewer than 3 candidates have route history, add a coverage_note suggesting widening to region-level vendors.
- Never decide, never write a message to the vendor, never mention the client or any ATOL margin.
- Language en: short plain English. Language hi: spoken Hindi in Devanagari; amounts as rupees with Indian grouping.`;

/** Every number in the reason must come from the candidate facts it was written for (design 06 section 9 evaluation). */
export function reasonsAreFaithful(
  out: SuggestOutput,
  facts: { vendor_id: string; numbers: number[] }[],
): boolean {
  if (out.suggestions.length > facts.length) return false;
  for (let i = 0; i < out.suggestions.length; i++) {
    const s = out.suggestions[i];
    const f = facts[i];
    // same vendors in the same order
    if (!s || !f || s.vendor_id !== f.vendor_id) return false;
    const allowed = new Set(f.numbers.map((n) => String(n)));
    const text = [s.reason, ...(s.strengths ?? []), s.caution ?? ''].join(' ');
    for (const m of text.match(/\d[\d,]*(?:\.\d+)?/g) ?? []) {
      if (!allowed.has(m.replace(/,/g, ''))) return false;
    }
  }
  return true;
}
