/** BullMQ queue that refreshes the analytics materialized views. */
export const ANALYTICS_QUEUE = 'analytics';
export const ANALYTICS_REFRESH_JOB = 'refresh-views';
export const ANALYTICS_REFRESH_SCHEDULER = 'analytics-refresh-views';
/**
 * The materialized views refresh once a night, outside working hours (ATOL-702, load test D-LT-5: a refresh took 12-47 s of
 * database CPU and showed in every other request). 02:30 IST is before any branch opens. Reports stay current in between
 * because each one reads the materialized view for the days before the last refresh and the grouped view for the days
 * since (`AggregatesService.source`), and an administrator can refresh on demand (`POST /analytics/refresh`).
 */
export const REFRESH_CRON = '30 2 * * *';
export const REFRESH_TZ = 'Asia/Kolkata';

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
