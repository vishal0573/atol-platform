import { z } from 'zod';

/** Feature 10 (docs/design/06 section 10): commitments in a message the staff member sent. Suggestions only. */
export const PROMISE_SCHEMA = z.object({
  promises: z
    .array(
      z.object({
        what: z.string().min(1).max(140),
        due_at: z.string().nullable().optional(),
        due_text: z.string().max(80).nullable().optional(),
        due_confidence: z.number().min(0).max(1),
        span: z.string().max(300),
        promise_type: z
          .enum([
            'send_rate',
            'send_vehicle_details',
            'call_back',
            'send_document',
            'confirm_booking',
            'update_status',
            'other',
          ])
          .optional(),
        confidence: z.number().min(0).max(1),
      }),
    )
    .max(5),
});
export type PromiseOutput = z.infer<typeof PROMISE_SCHEMA>;

export const PROMISE_SYSTEM = `Task: find commitments that the ATOL staff author makes in their own outgoing message to a client or vendor. A commitment is a clear statement that the author or ATOL will do something, usually by a time.
Return JSON: {"promises":[{"what","due_at","due_text","due_confidence","span","promise_type","confidence"}]}.

Rules:
- Include: "will send the rate by 5 pm", "I will call you back in 30 minutes", "vehicle details by evening", "kal tak confirm kar denge", "shaam tak rate bhej dunga", "main 1 ghante mein batata hoon".
- Exclude: questions, polite phrases without a task, past actions ("I have sent the rate"), conditional or uncertain statements ("we may be able to", "will try if possible"), and requests made to the other person.
- Due time: resolve with sent_at in IST. "by 5 pm" = today 17:00 (if already past, tomorrow 17:00 and lower due_confidence). "in 30 minutes" = sent_at + 30 min. "evening" = 18:00, "morning" = 10:00, "end of day" = working_hours.end. "kal tak" = tomorrow, working_hours.end. "shaam tak" = 18:00. If there is no time, set due_at null; do not guess.
- Keep span as the exact words from the message. If there is no promise, return an empty array. Prefer missing a vague promise to inventing one.`;
