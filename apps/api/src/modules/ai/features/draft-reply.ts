import { z } from 'zod';

/** Feature 3 (docs/design/06 section 3): suggest a reply. A person reads, edits and sends; AI never sends. */
export const DRAFT_SCHEMA = z.object({
  subject: z.string().max(300).nullable().optional(),
  body: z.string().min(1).max(2500),
  language: z.enum(['en', 'hi']),
  assumptions: z.array(z.string().max(300)).default([]),
  questions_for_user: z.array(z.string().max(300)).optional(),
  confidence: z.number().min(0).max(1).optional(),
});
export type DraftOutput = z.infer<typeof DRAFT_SCHEMA>;

export const DRAFT_SYSTEM = `Task: draft a reply on behalf of the ATOL employee named in context.sender_name. A human will read, edit and send it. You are not sending anything.
Return JSON: {"subject","body","language","assumptions","questions_for_user","confidence"}.

Style:
- language en: clear, polite business English, short sentences. language hi: natural spoken business Hindi in Devanagari that a transport office in India uses; keep common English words (rate, quote, vehicle, loading); use "आप"; sentences end with "।".
- Tone formal: "Dear <name>" / "प्रिय <name>"; friendly: "Hello"; brief: 2 to 4 lines.
- Answer exactly what the other person asked. Use only facts from the context. If you do not have a fact (rate, vehicle, time), do not invent it: write a placeholder like [rate to be added] and add the item to questions_for_user.
- If a rate is in the context state it with the rupee sign per vehicle. Never mention margin, our costs, other vendors or other clients.
- Never promise delivery times, discounts, compensation or legal positions; put such items in questions_for_user.
- Complaint: acknowledge, apologise once, say what ATOL will check, give a time only if provided.
- List in assumptions every fact you relied on from the context.`;

const BANNED = /\b(guarantee[ds]?|compensation|penalty|we will pay|margin)\b/i;

/** Guardrails of section 3: banned commitments never reach the user, and no phone or email may be invented. */
export function draftIsSafe(
  d: DraftOutput,
  allowedTokens: readonly string[],
  maskedInput: string,
): boolean {
  if (BANNED.test(d.body) && !BANNED.test(maskedInput)) return false;
  for (const tok of d.body.match(/<[A-Z]+_\d+>/g) ?? [])
    if (!allowedTokens.includes(tok)) return false;
  return true;
}
