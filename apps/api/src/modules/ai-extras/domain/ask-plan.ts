import type { AskPlanOutput } from '../../ai/features/analytics-ask';

/**
 * The semantic layer of "ask in plain language" (ATOL-621, docs/design/06 section 8): the only metrics, dimensions
 * and aggregations a plan may use. Anything else is refused before any query runs. This is a subset of the design
 * list: metrics that need data not yet in the aggregates are not offered, so the model answers "not in the layer".
 */
export const METRICS = {
  placed_rate_inr: { aggregations: ['min', 'max', 'avg', 'median', 'p90', 'count'], rate: true },
  quote_rate_inr: { aggregations: ['min', 'max', 'avg', 'median', 'p90', 'count'], rate: true },
  enquiries_count: { aggregations: ['count'], rate: false },
  placements_count: { aggregations: ['count'], rate: false },
} as const;
export type MetricName = keyof typeof METRICS;

export const DIMENSIONS: Record<MetricName, readonly string[]> = {
  placed_rate_inr: ['route', 'origin', 'destination', 'vehicle_type', 'branch', 'vendor', 'month'],
  quote_rate_inr: ['route', 'origin', 'destination', 'vehicle_type', 'vendor', 'month'],
  enquiries_count: ['branch', 'client', 'month'],
  placements_count: ['route', 'origin', 'destination', 'vehicle_type', 'branch', 'month'],
};

export const FORBIDDEN_TERMS =
  /\b(margin|profit|profitab|client\s*rate|sell\s*rate|selling\s*rate|outstanding|receivable|salary|salaries|payroll|incentive|gstin|gst\s*no|pan\s*(?:no|number|card)|aadhaar|aadhar|phone|mobile\s*(?:no|number)|email\s*id|password)\b|मार्जिन|मुनाफ़ा|मुनाफा|सैलरी|वेतन|बकाया|आउटस्टैंडिंग/i;

export interface ValidPlan {
  metric: MetricName;
  aggregation: string;
  filters: { dimension: string; op: 'eq' | 'in' | 'between' | 'gte' | 'lte'; value: unknown }[];
  groupBy: string[];
  from: Date;
  to: Date;
  periodLabel: string;
  orderDir: 'asc' | 'desc';
  limit: number;
  showRows: boolean;
}

export type PlanCheck = { ok: true; plan: ValidPlan } | { ok: false; reason: string };

const isDay = (s: string): boolean => /^\d{4}-\d{2}-\d{2}$/.test(s) && !Number.isNaN(Date.parse(s));
/** A single value or an array of strings only: no objects reach a query. */
const strings = (v: unknown): string[] | null => {
  const a = Array.isArray(v) ? v : [v];
  return a.every((x) => typeof x === 'string' && x.length <= 80) ? (a as string[]) : null;
};

/** Validates a model plan against the allow-list. Unknown metric, dimension, aggregation or filter is rejected. */
export function validatePlan(p: AskPlanOutput['plan'], now: Date = new Date()): PlanCheck {
  if (!p) return { ok: false, reason: 'no_plan' };
  if (!(p.metric in METRICS)) return { ok: false, reason: 'unknown_metric' };
  const metric = p.metric as MetricName;
  if (!(METRICS[metric].aggregations as readonly string[]).includes(p.aggregation))
    return { ok: false, reason: 'unknown_aggregation' };
  const dims = DIMENSIONS[metric];
  const groupBy = p.group_by ?? [];
  if (groupBy.some((g) => !dims.includes(g))) return { ok: false, reason: 'unknown_dimension' };
  const filters: ValidPlan['filters'] = [];
  for (const f of p.filters ?? []) {
    if (!dims.includes(f.dimension) || f.dimension === 'month')
      return { ok: false, reason: 'unknown_dimension' };
    if (strings(f.value) === null) return { ok: false, reason: 'bad_filter_value' };
    filters.push({ dimension: f.dimension, op: f.op, value: f.value });
  }
  let from = new Date(now.getTime() - 90 * 86_400_000);
  let to = now;
  let periodLabel = p.period?.label ?? 'last 3 months';
  if (p.period) {
    if (!isDay(p.period.from) || !isDay(p.period.to)) return { ok: false, reason: 'bad_period' };
    from = new Date(`${p.period.from}T00:00:00+05:30`);
    to = new Date(`${p.period.to}T23:59:59+05:30`);
    if (from > to) return { ok: false, reason: 'bad_period' };
    // never more than 3 years back: keeps the scan small
    if (to.getTime() - from.getTime() > 3 * 366 * 86_400_000)
      return { ok: false, reason: 'bad_period' };
    periodLabel = p.period.label ?? `${p.period.from} to ${p.period.to}`;
  }
  return {
    ok: true,
    plan: {
      metric,
      aggregation: p.aggregation,
      filters,
      groupBy,
      from,
      to,
      periodLabel,
      orderDir: p.order_by?.direction ?? (p.aggregation === 'min' ? 'asc' : 'desc'),
      limit: Math.min(p.limit ?? 10, 50),
      showRows: p.show_rows === true,
    },
  };
}

/** Aggregates numbers; median and p90 use the nearest-rank rule. */
export function aggregate(values: number[], how: string): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  switch (how) {
    case 'min':
      return s[0] ?? null;
    case 'max':
      return s[s.length - 1] ?? null;
    case 'avg':
      return Math.round(s.reduce((a, b) => a + b, 0) / s.length);
    case 'median':
      return s[Math.ceil(s.length / 2) - 1] ?? null;
    case 'p90':
      return s[Math.max(0, Math.ceil(s.length * 0.9) - 1)] ?? null;
    case 'count':
    case 'sum':
      return how === 'count' ? s.length : s.reduce((a, b) => a + b, 0);
    default:
      return null;
  }
}
