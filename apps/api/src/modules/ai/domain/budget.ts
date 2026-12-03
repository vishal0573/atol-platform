/** Budget guard rules (M19 US-M19-07, ADR-006 step 2). Pure functions, unit tested. */
export interface Prices {
  [model: string]: { inPaisePerM: number; outPaisePerM: number };
}

/** Cost in paise (rounded up to at least 1 for any real call) from token counts and the price table. */
export function costPaise(
  prices: Prices,
  model: string,
  tokensIn: number,
  tokensOut: number,
): number {
  const p = prices[model];
  if (!p) return 0;
  const raw = (tokensIn * p.inPaisePerM + tokensOut * p.outPaisePerM) / 1_000_000;
  return tokensIn + tokensOut > 0 ? Math.max(1, Math.ceil(raw)) : 0;
}

/** Rough token estimate before the call (4 characters per token; Hindi is heavier so be conservative). */
export const estimateTokens = (chars: number): number => Math.ceil(chars / 3);

export type BudgetState = 'OK' | 'ALERT' | 'EXHAUSTED';

export interface BudgetCheck {
  allowed: boolean;
  state: BudgetState;
  percent: number;
}

/**
 * The call is refused once spend reached the cap, or when the worst-case cost of this call would cross it. `state`
 * reports the month so far (ALERT from `alertPercent`).
 */
export function checkBudget(
  spentPaise: number,
  capPaise: number,
  estimatePaise: number,
  alertPercent: number,
): BudgetCheck {
  const percent = capPaise > 0 ? (spentPaise / capPaise) * 100 : 100;
  if (spentPaise >= capPaise || spentPaise + estimatePaise > capPaise)
    return { allowed: false, state: 'EXHAUSTED', percent };
  return { allowed: true, state: percent >= alertPercent ? 'ALERT' : 'OK', percent };
}
