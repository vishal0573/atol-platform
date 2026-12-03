/** BullMQ queue that refreshes the analytics materialized views. */
export const ANALYTICS_QUEUE = 'analytics';
export const ANALYTICS_REFRESH_JOB = 'refresh-views';
export const ANALYTICS_REFRESH_SCHEDULER = 'analytics-refresh-views';
/** Aggregates refresh at least every 15 minutes (M20 s4, Assumed). */
export const REFRESH_EVERY_MS = 15 * 60_000;

/**
 * Materialized views (migration 20261204200000) with the plain grouped view each one is built from. The live part of a
 * report (the days since the last refresh) reads the view, the older part reads the materialized view.
 */
export const AGGREGATES = {
  funnelEnquiry: { mv: 'mv_funnel_enquiry_daily', view: 'v_funnel_enquiry_daily' },
  funnelPlacement: { mv: 'mv_funnel_placement_daily', view: 'v_funnel_placement_daily' },
  loss: { mv: 'mv_loss_monthly', view: 'v_loss_monthly' },
  vehicleSource: { mv: 'mv_vehicle_source_monthly', view: 'v_vehicle_source_monthly' },
  vendorRoute: { mv: 'mv_vendor_route_monthly', view: 'v_vendor_route_monthly' },
} as const;

export type AggregateKey = keyof typeof AGGREGATES;

/** Refresh order: each view is independent; the order only decides which one is fresh first. */
export const REFRESH_ORDER: AggregateKey[] = [
  'funnelEnquiry',
  'funnelPlacement',
  'vehicleSource',
  'loss',
  'vendorRoute',
];
