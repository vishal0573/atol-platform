/**
 * Rate against the 3-month benchmark (M19 US-M19-05 / M19-05 AC): a rate far from what ATOL usually pays is
 * flagged for the person who confirms the draft. It never blocks by itself; a strong flag asks for an extra confirm.
 */
export interface OutlierSettings {
  warnPct: number;
  strongPct: number;
  /** completed placements needed before a flag is raised */
  minSample: number;
  /** below this count only "low sample" is shown */
  lowSampleBelow: number;
}

export type OutlierLevel = 'NONE' | 'WARN' | 'STRONG' | 'LOW_SAMPLE' | 'NO_BENCHMARK';

export interface OutlierResult {
  level: OutlierLevel;
  direction: 'HIGH' | 'LOW' | null;
  variancePct: number | null;
  referencePaise: number | null;
  sampleSize: number;
}

/** `reference` is the 3-month average (paise) and its sample count; null when there is no history at all. */
export function evaluateOutlier(
  ratePaise: number,
  reference: { avgPaise: number; n: number } | null,
  s: OutlierSettings,
): OutlierResult {
  if (!reference || reference.avgPaise <= 0 || reference.n === 0)
    return {
      level: 'NO_BENCHMARK',
      direction: null,
      variancePct: null,
      referencePaise: null,
      sampleSize: 0,
    };
  const variancePct =
    Math.round(((ratePaise - reference.avgPaise) / reference.avgPaise) * 10_000) / 100;
  const base = { variancePct, referencePaise: reference.avgPaise, sampleSize: reference.n };
  const abs = Math.abs(variancePct);
  const direction = variancePct === 0 ? null : variancePct > 0 ? 'HIGH' : 'LOW';
  // too few placements to judge: say so, do not flag
  if (reference.n < s.lowSampleBelow) return { level: 'LOW_SAMPLE', direction, ...base };
  if (reference.n < s.minSample)
    return { level: abs >= s.strongPct ? 'WARN' : 'LOW_SAMPLE', direction, ...base };
  if (abs >= s.strongPct) return { level: 'STRONG', direction, ...base };
  if (abs >= s.warnPct) return { level: 'WARN', direction, ...base };
  return { level: 'NONE', direction, ...base };
}

export const isFlagged = (r: OutlierResult): boolean => r.level === 'WARN' || r.level === 'STRONG';
