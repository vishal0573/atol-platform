// Data scopes and hierarchy (docs/product/03-roles-permissions.md §1, docs/architecture/06).

export const DATA_SCOPES = [
  'COMPANY',
  'VERTICAL',
  'ZONE',
  'REGION',
  'BRANCH',
  'TEAM',
  'OWN',
] as const;
export type DataScope = (typeof DATA_SCOPES)[number];

export const APP_FLAVORS = ['web', 'desktop', 'partner', 'team', 'management'] as const;
export type AppFlavor = (typeof APP_FLAVORS)[number];

export const LANGUAGES = ['en', 'hi'] as const;
export type Language = (typeof LANGUAGES)[number];

export const DEFAULT_TIMEZONE = 'Asia/Kolkata';

/** Escalation levels (docs/design/03-design-system.md): 0 = on time, 4 = critical. */
export const ESCALATION_LEVELS = [0, 1, 2, 3, 4] as const;
export type EscalationLevel = (typeof ESCALATION_LEVELS)[number];
