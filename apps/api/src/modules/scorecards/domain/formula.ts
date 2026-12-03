import { round1 } from '../../analytics/domain/kpi';

/**
 * Score formula (M10, ATOL-601). Every measure is first turned into a 0 to 100 value (higher is better), then the
 * score is the weighted mean of the measures that have data:
 *
 *   score = sum(weight_i * value_i) / sum(weight_i)      over measures with a value, rounded to 2 decimals
 *
 * A measure without data (zero denominator) is left out and the remaining weights are re-normalised, so a person is
 * neither rewarded nor punished for work they did not have. No measure with data = no score ("No activity", not ranked).
 */

/** `part / whole` as 0 to 100 with one decimal; `null` when there is no whole. */
export function pctValue(part: number, whole: number): number | null {
  return whole > 0 ? round1((part / whole) * 100) : null;
}

/** Client rating 1 to 5 stars as 0 to 100: 1 star = 0, 3 stars = 50, 5 stars = 100. */
export function ratingValue(avg: number | null): number | null {
  if (avg === null || !Number.isFinite(avg)) return null;
  return round1(Math.min(100, Math.max(0, ((avg - 1) / 4) * 100)));
}

/** Median first-response time as 0 to 100: 5 minutes or faster = 100, 2 hours or slower = 0, linear between. */
export const SPEED_BEST_SEC = 300;
export const SPEED_WORST_SEC = 7200;
export function speedValue(medianSec: number | null): number | null {
  if (medianSec === null || !Number.isFinite(medianSec)) return null;
  if (medianSec <= SPEED_BEST_SEC) return 100;
  if (medianSec >= SPEED_WORST_SEC) return 0;
  return round1(((SPEED_WORST_SEC - medianSec) / (SPEED_WORST_SEC - SPEED_BEST_SEC)) * 100);
}

export interface ScoreResult {
  /** `null` when no measure has data. */
  score: number | null;
  /** The weights actually used, after leaving out measures without data (they total 100 when there is a score). */
  effectiveWeights: Record<string, number>;
}

export function composite(
  weights: Record<string, number>,
  values: Record<string, number | null>,
): ScoreResult {
  let weightSum = 0;
  let weighted = 0;
  const used: string[] = [];
  for (const [key, w] of Object.entries(weights)) {
    const v = values[key];
    if (v === null || v === undefined || w <= 0) continue;
    weightSum += w;
    weighted += w * v;
    used.push(key);
  }
  if (weightSum === 0) return { score: null, effectiveWeights: {} };
  const effectiveWeights: Record<string, number> = {};
  for (const k of used) effectiveWeights[k] = round1(((weights[k] as number) / weightSum) * 100);
  return { score: Math.round((weighted / weightSum) * 100) / 100, effectiveWeights };
}

export interface Rankable {
  id: string;
  score: number | null;
  /** Work volume, the tie-break: higher volume first (US-M10-05.4). */
  volume: number;
}

/**
 * Ranks by score, then volume, then id. Equal score and equal volume share a rank (1, 1, 3); subjects without a
 * score are not ranked (`null`).
 */
export function rankSubjects(rows: readonly Rankable[]): Map<string, number | null> {
  const out = new Map<string, number | null>();
  const ranked = rows
    .filter((r) => r.score !== null)
    .sort(
      (a, b) =>
        (b.score as number) - (a.score as number) ||
        b.volume - a.volume ||
        a.id.localeCompare(b.id),
    );
  let prev: Rankable | undefined;
  let prevRank = 0;
  ranked.forEach((r, i) => {
    const rank = prev && prev.score === r.score && prev.volume === r.volume ? prevRank : i + 1;
    out.set(r.id, rank);
    prev = r;
    prevRank = rank;
  });
  for (const r of rows) if (r.score === null) out.set(r.id, null);
  return out;
}

/** Sample-size weighted mean of child scores (region / zone roll-up in the league table). */
export function rollUp(children: readonly { score: number | null; sampleSize: number }[]): {
  score: number | null;
  sampleSize: number;
} {
  const live = children.filter((c) => c.score !== null && c.sampleSize > 0);
  const total = live.reduce((a, c) => a + c.sampleSize, 0);
  if (!total) return { score: null, sampleSize: 0 };
  const score = live.reduce((a, c) => a + (c.score as number) * c.sampleSize, 0) / total;
  return { score: Math.round(score * 100) / 100, sampleSize: total };
}

/** Median of a list (null for an empty list). */
export function median(values: readonly number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? (s[m] as number) : ((s[m - 1] as number) + (s[m] as number)) / 2;
}

export interface Measures {
  [key: string]: number | null;
}

/** Raw employee / branch counts as produced by the score queries. */
export interface WorkCounts {
  tasks: number;
  ackEligible: number;
  ackOnTime: number;
  breaches: number;
  escalations: number;
  pausedSec: number;
  medianAckSec: number | null;
  requirements: number;
  quoted3Plus: number;
  brokersContacted: number;
  placed: number;
  partial: number;
  failed: number;
  goodRate: number;
  rateSentInTime: number;
  enquiriesReceived: number;
  converted: number;
  lost: number;
  ratingSum: number;
  ratingN: number;
}

export const EMPTY_WORK: WorkCounts = {
  tasks: 0,
  ackEligible: 0,
  ackOnTime: 0,
  breaches: 0,
  escalations: 0,
  pausedSec: 0,
  medianAckSec: null,
  requirements: 0,
  quoted3Plus: 0,
  brokersContacted: 0,
  placed: 0,
  partial: 0,
  failed: 0,
  goodRate: 0,
  rateSentInTime: 0,
  enquiriesReceived: 0,
  converted: 0,
  lost: 0,
  ratingSum: 0,
  ratingN: 0,
};

export function workMeasures(c: WorkCounts): Measures {
  return {
    ackOnTime: pctValue(c.ackOnTime, c.ackEligible),
    slaCompliance: pctValue(c.tasks - c.breaches, c.tasks),
    quoteCollection: pctValue(c.quoted3Plus, c.requirements),
    placementSuccess: pctValue(c.placed, c.placed + c.partial + c.failed),
    rateSentInTime: pctValue(c.rateSentInTime, c.goodRate),
    clientRating: ratingValue(c.ratingN ? c.ratingSum / c.ratingN : null),
  };
}

/** Work volume of an employee or branch: tasks, requirements and enquiries handled. */
export const workVolume = (c: WorkCounts): number => c.tasks + c.requirements + c.enquiriesReceived;

/** Raw vendor counts. */
export interface VendorCounts {
  received: number;
  quoted: number;
  medianResponseSec: number | null;
  trips: number;
  completed: number;
  backedOut: number;
  backedOutAfterConfirm: number;
  comparable: number;
  competitive: number;
  ratingSum: number;
  ratingN: number;
}

export const EMPTY_VENDOR: VendorCounts = {
  received: 0,
  quoted: 0,
  medianResponseSec: null,
  trips: 0,
  completed: 0,
  backedOut: 0,
  backedOutAfterConfirm: 0,
  comparable: 0,
  competitive: 0,
  ratingSum: 0,
  ratingN: 0,
};

export function vendorMeasures(c: VendorCounts): Measures {
  return {
    quotedRate: pctValue(c.quoted, c.received),
    responseSpeed: speedValue(c.medianResponseSec),
    reliability: pctValue(c.trips, c.trips + c.backedOut),
    priceCompetitiveness: pctValue(c.competitive, c.comparable),
    clientRating: ratingValue(c.ratingN ? c.ratingSum / c.ratingN : null),
  };
}

export const vendorVolume = (c: VendorCounts): number => c.received + c.trips;

/** A quote counts as competitive when it is within this share of the lowest quote for the same requirement. */
export const COMPETITIVE_MARGIN = 0.05;
