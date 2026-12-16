/** Cost control against the last placed rate (client meeting, point A). All money is integer paise. */

export interface LastPlacedRate {
  ratePaise: number;
  placedAt: Date;
}

export interface LastPlacedFinding {
  lastPlacedPaise: number;
  lastPlacedAt: Date;
  /** Quote total minus the last placed rate, paise (always above zero). */
  deltaPaise: number;
  /** Percent above the last placed rate, one decimal. */
  variancePct: number;
  thresholdPct: number;
}

/**
 * Is `totalPaise` above the last placed rate by more than `thresholdPct`?
 * Equal or lower is never a finding (18,000 against 20,000 gives no alert). Threshold 0 means any increase.
 * Returns `null` when there is no usable last rate, the check is off, or the quote is not above it.
 */
export function aboveLastPlaced(
  totalPaise: number,
  last: LastPlacedRate | null,
  opts: { enabled: boolean; thresholdPct: number },
): LastPlacedFinding | null {
  if (!opts.enabled || !last || last.ratePaise <= 0) return null;
  const deltaPaise = totalPaise - last.ratePaise;
  if (deltaPaise <= 0) return null;
  const rawPct = (deltaPaise / last.ratePaise) * 100;
  if (opts.thresholdPct > 0 && rawPct <= opts.thresholdPct) return null;
  return {
    lastPlacedPaise: last.ratePaise,
    lastPlacedAt: last.placedAt,
    deltaPaise,
    variancePct: Math.round(rawPct * 10) / 10,
    thresholdPct: opts.thresholdPct,
  };
}

export interface LastPlacedFigure {
  ratePaise: number;
  placedAt: Date;
  /** Present when a quote total was compared. */
  deltaPaise?: number;
  variancePct?: number;
  /** The quote would need a reason (check on and above the threshold). */
  needsReason?: boolean;
}

/** Figure shown beside a quote (or a line when `totalPaise` is null): last placed rate, date and the comparison. */
export function lastPlacedFigure(
  totalPaise: number | null,
  last: LastPlacedRate | null,
  enabled: boolean,
  thresholdPct: number,
): LastPlacedFigure | null {
  if (!last) return null;
  if (totalPaise === null) return { ratePaise: last.ratePaise, placedAt: last.placedAt };
  const f = aboveLastPlaced(totalPaise, last, { enabled, thresholdPct });
  const deltaPaise = totalPaise - last.ratePaise;
  return {
    ratePaise: last.ratePaise,
    placedAt: last.placedAt,
    deltaPaise,
    variancePct:
      last.ratePaise > 0 ? Math.round((deltaPaise / last.ratePaise) * 1000) / 10 : undefined,
    needsReason: !!f,
  };
}

export interface CheapestFinding {
  lowestPaise: number;
  variancePct: number;
  thresholdPct: number;
}

export type CostlierBasis = 'CHEAPEST_QUOTE' | 'LAST_PLACED' | 'BOTH';

/**
 * Approval payload / audit data when one or both checks fire. `variancePct` is the headline figure of the basis
 * (last placed when only that fired, otherwise the cheapest-quote variance as before); the last placed variance is
 * always also given as `lastPlacedVariancePct`.
 */
export function costlierDetail(
  cheapest: CheapestFinding | null,
  last: LastPlacedFinding | null,
): Record<string, unknown> | null {
  if (!cheapest && !last) return null;
  const basis: CostlierBasis = cheapest && last ? 'BOTH' : last ? 'LAST_PLACED' : 'CHEAPEST_QUOTE';
  return {
    basis,
    variancePct: cheapest ? cheapest.variancePct : (last as LastPlacedFinding).variancePct,
    ...(cheapest ? { lowestPaise: cheapest.lowestPaise, thresholdPct: cheapest.thresholdPct } : {}),
    ...(last
      ? {
          lastPlacedPaise: last.lastPlacedPaise,
          lastPlacedAt: last.lastPlacedAt.toISOString(),
          lastPlacedVariancePct: last.variancePct,
          lastPlacedThresholdPct: last.thresholdPct,
        }
      : {}),
  };
}
