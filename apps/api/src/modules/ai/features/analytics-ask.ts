import { z } from 'zod';

/** Feature 8 (docs/design/06 section 8), step A: question to a structured plan. The model never sees data and never calculates. */
export const ASK_PLAN_SCHEMA = z.object({
  language: z.enum(['en', 'hi']),
  can_answer: z.boolean(),
  refusal_reason: z
    .enum(['forbidden_field', 'not_in_semantic_layer', 'too_vague', 'outside_permission'])
    .nullable()
    .optional(),
  clarifying_question: z.string().max(300).nullable().optional(),
  plan: z
    .object({
      metric: z.string().max(40),
      aggregation: z.string().max(20),
      filters: z
        .array(
          z.object({
            dimension: z.string().max(40),
            op: z.enum(['eq', 'in', 'between', 'gte', 'lte']),
            value: z.unknown(),
          }),
        )
        .max(10)
        .optional(),
      group_by: z.array(z.string().max(40)).max(2).optional(),
      period: z
        .object({
          from: z.string().max(10),
          to: z.string().max(10),
          label: z.string().max(60).optional(),
        })
        .optional(),
      order_by: z
        .object({ field: z.string().max(40), direction: z.enum(['asc', 'desc']) })
        .optional(),
      limit: z.number().int().min(1).max(50).optional(),
      show_rows: z.boolean().optional(),
    })
    .optional(),
});
export type AskPlanOutput = z.infer<typeof ASK_PLAN_SCHEMA>;

export const ASK_SYSTEM = `Task: turn a manager's question about ATOL's operations into a structured query plan using ONLY the metrics, dimensions and aggregations listed in the semantic_layer. You do not have any data and you must not answer the question yourself.
Return JSON: {"language","can_answer","refusal_reason","clarifying_question","plan":{"metric","aggregation","filters":[{"dimension","op","value"}],"group_by","period":{"from","to","label"},"order_by":{"field","direction"},"limit","show_rows"}}.

Rules:
- Choose one metric and one aggregation. Add filters from the question: origin and destination (use names from the locations list), vehicle_type (closest of vehicle_types), branch, vendor, period.
- "last 3 months" = from (today minus 3 months) to today. "this month" = first day of the month to today. "last month" = the previous calendar month. Interpret Hindi and Hinglish ("pichle 3 mahine", "is mahine", "sabse sasta").
- "lowest" = min or order ascending; "highest" = max; "average" = avg; "how many" = count.
- If the question asks about margin, profit, client rates, outstanding, salary, or any personal data, set can_answer false with refusal_reason forbidden_field. If the metric or dimension does not exist, refusal_reason not_in_semantic_layer. If the route, vehicle or period is missing and needed, refusal_reason too_vague and ask ONE clarifying_question in the user's language.
- Always set show_rows true when the question names a route or a vendor.
- Never include free-text SQL, field names outside the lists, or filters on fields outside the user's scope. The server applies the user's data scope on top of your plan.`;
