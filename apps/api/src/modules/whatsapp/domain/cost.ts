/** Message pricing categories reported by Meta in `statuses[].pricing.category` (lower-cased in `messages.cost_category`). */
export const COST_CATEGORIES = ['utility', 'authentication', 'marketing', 'service'] as const;
export type CostCategory = (typeof COST_CATEGORIES)[number];

export type RateCardPaise = Record<CostCategory, number>;

/** Indicative India rates, INR 0.115 / 0.115 / 0.8631 per delivered message before GST (doc 05 section 1.6). */
export const DEFAULT_RATE_CARD_PAISE: RateCardPaise = {
  utility: 11.5,
  authentication: 11.5,
  marketing: 86.31,
  service: 0,
};

/** Maps Meta's category to ours; "referral_conversion" and other unknowns are free (not billed per message). */
export function normaliseCategory(raw: string | null | undefined): CostCategory | null {
  if (!raw) return null;
  const c = raw.toLowerCase();
  if ((COST_CATEGORIES as readonly string[]).includes(c)) return c as CostCategory;
  if (c === 'authentication_international') return 'authentication';
  return 'service';
}

/**
 * One message's cost in whole paise. Not billable (service conversations, free tier windows) is 0.
 * Per-message rates are fractional paise (11.5), so the row is rounded; monthly invoices are reconciled with the provider.
 */
export function costPaiseFor(
  category: CostCategory | null,
  billable: boolean,
  card: RateCardPaise,
): number {
  if (!category || !billable) return 0;
  return Math.round(card[category] ?? 0);
}

export interface CostRow {
  branchId: string | null;
  channel: string;
  category: string | null;
  templateCode: string | null;
  messages: number;
  billable: number;
  costPaise: number;
}

export interface CostTotals {
  messages: number;
  billable: number;
  costPaise: number;
  gstPaise: number;
  totalWithGstPaise: number;
}

/** Totals with GST shown separately (M08 US-M08-08). */
export function totalsOf(
  rows: readonly Pick<CostRow, 'messages' | 'billable' | 'costPaise'>[],
  gstPercent: number,
): CostTotals {
  const messages = rows.reduce((a, r) => a + r.messages, 0);
  const billable = rows.reduce((a, r) => a + r.billable, 0);
  const costPaise = rows.reduce((a, r) => a + r.costPaise, 0);
  const gstPaise = Math.round((costPaise * gstPercent) / 100);
  return { messages, billable, costPaise, gstPaise, totalWithGstPaise: costPaise + gstPaise };
}

/** Which budget alert levels (80 / 100 percent) have been crossed. 0 budget = no budget set. */
export function crossedBudgetLevels(spentPaise: number, budgetPaise: number): (80 | 100)[] {
  if (budgetPaise <= 0) return [];
  const pct = (spentPaise / budgetPaise) * 100;
  return [80, 100].filter((l) => pct >= l) as (80 | 100)[];
}
