export const LEGACY_QUEUE = 'legacy';
export const LEGACY_SCHEDULER_ID = 'legacy-sync-tick';

/** Entities the platform reads from the legacy system. Add a handler in `LegacyInboundService` to support more. */
export const INBOUND_ENTITIES = ['outstanding', 'customers', 'consumed_tokens'] as const;
export type InboundEntity = (typeof INBOUND_ENTITIES)[number];

/** Entities the platform writes for the legacy system. */
export const OUTBOUND_ENTITIES = ['valid_tokens', 'placements_outcome'] as const;
export type OutboundEntity = (typeof OUTBOUND_ENTITIES)[number];

export type LegacyEntity = InboundEntity | OutboundEntity;
export const isInbound = (e: string): e is InboundEntity =>
  (INBOUND_ENTITIES as readonly string[]).includes(e);
export const isOutbound = (e: string): e is OutboundEntity =>
  (OUTBOUND_ENTITIES as readonly string[]).includes(e);

/** CSV columns of the exchange files (ADR-009 section 4). Header names are lower case, in this order. */
export const CSV_COLUMNS = {
  valid_tokens: [
    'token_sha256',
    'token_hint',
    'placement_no',
    'route',
    'vehicle_type',
    'vendor_code',
    'vehicle_reg_no',
    'driver_mobile',
    'qty',
    'status',
    'expires_at',
  ],
  placements_outcome: [
    'placement_no',
    'status',
    'closed_at',
    'route',
    'vehicle_type',
    'qty_required',
    'qty_confirmed',
  ],
  outstanding: ['external_id', 'client_code', 'gstin', 'outstanding_paise', 'as_of'],
  customers: ['external_id', 'client_code', 'gstin', 'name'],
  consumed_tokens: ['token_sha256', 'legacy_ref', 'consumed_at'],
} as const;

export const LEGACY_JOB_ATTEMPTS = 4; // the first try plus the 3 retries of ATOL-625
export const MAX_LOGGED_ERRORS = 50;
