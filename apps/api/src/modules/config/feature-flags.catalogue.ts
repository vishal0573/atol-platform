/**
 * Feature flags (M16 US-M16-10). A flag is an on/off switch that already lives in the settings store: this catalogue only
 * says which setting (and which field of it) is the switch, and which phase of the agreement the feature belongs to. There
 * is no second storage mechanism: reading and toggling go through `SettingsService`, so caching, validation and audit are
 * the ones every setting has.
 *
 * Phase comes from the module documents (the story that owns the feature), never from code. A Phase 2 or 3 feature is
 * licensed only when its phase is in the deployment's `LICENSED_PHASES`; until then it is shown greyed and the server refuses to switch it
 * (`FLAG_NOT_LICENSED`).
 */
import { AppException } from '../../common/exceptions/app.exception';
import { licensedPhasesRaw } from '../../config/licensed-phases';

export type FlagPhase = 1 | 2 | 3;

/**
 * Phases enabled for this deployment (D-96): the env var `LICENSED_PHASES`, a comma list, default `1`. It is a
 * deployment setting, not a constant and not an administrator-editable setting; it is validated at boot by the env schema.
 */
export function licensedPhases(raw: string | undefined = licensedPhasesRaw()): FlagPhase[] {
  const list = (raw ?? '')
    .split(',')
    .map((s) => Number(s.trim()))
    .filter((n): n is FlagPhase => n === 1 || n === 2 || n === 3);
  return list.length ? [...new Set(list)] : [1];
}

export interface FeatureFlagDef {
  /** Stable id used by the API and the locale files (camelCase). */
  id: string;
  /** The setting that holds the switch. */
  settingKey: string;
  /** Field of an object value that holds the boolean; omitted when the setting itself is a boolean. */
  field?: string;
  phase: FlagPhase;
  /** Story that owns the feature, shown as a hint. */
  story: string;
}

export const FEATURE_FLAGS: readonly FeatureFlagDef[] = [
  { id: 'ownFleetFirst', settingKey: 'matching.ownFleetFirst', phase: 1, story: 'M05' },
  { id: 'includeReturnRoute', settingKey: 'matching.includeReturnRoute', phase: 1, story: 'M05' },
  { id: 'regionFallback', settingKey: 'matching.regionFallback', phase: 1, story: 'M05' },
  { id: 'preferApprovedFirst', settingKey: 'matching.preferApprovedFirst', phase: 1, story: 'M05' },
  { id: 'includeLinkedOwners', settingKey: 'matching.includeLinkedOwners', phase: 1, story: 'M05' },
  { id: 'pushFirstForAppUsers', settingKey: 'push.firstForAppUsers', phase: 1, story: 'US-M16-03' },
  {
    id: 'requireVehicleDetails',
    settingKey: 'placement.requireVehicleDetails',
    phase: 1,
    story: 'M04',
  },
  { id: 'emailChannel', settingKey: 'channel.email.enabled', phase: 1, story: 'M18' },
  { id: 'emailAutoAck', settingKey: 'email.autoAck.enabled', phase: 1, story: 'US-M18-12' },
  {
    id: 'whatsappRateReading',
    settingKey: 'wa.rateReading',
    field: 'enabled',
    phase: 1,
    story: 'US-M17-04',
  },
  {
    id: 'autoQuoteFromBareReply',
    settingKey: 'wa.autoQuoteFromBareReply',
    phase: 1,
    story: 'US-M17-04',
  },
  { id: 'smsFallback', settingKey: 'sms.fallback', field: 'enabled', phase: 2, story: 'US-M08-07' },
  {
    id: 'aiVendorSuggest',
    settingKey: 'ai.extras',
    field: 'vendorSuggest',
    phase: 2,
    story: 'US-M19-09',
  },
  { id: 'aiAsk', settingKey: 'ai.extras', field: 'ask', phase: 2, story: 'US-M19-10' },
  { id: 'aiPromises', settingKey: 'ai.extras', field: 'promises', phase: 2, story: 'US-M19-11' },
  {
    id: 'aiRateOutlook',
    settingKey: 'ai.extras',
    field: 'rateOutlook',
    phase: 2,
    story: 'US-M19-12',
  },
  {
    id: 'trendAlerts',
    settingKey: 'analytics.trendAlerts',
    field: 'enabled',
    phase: 2,
    story: 'US-M20-10',
  },
];

export const FLAG_BY_ID: ReadonlyMap<string, FeatureFlagDef> = new Map(
  FEATURE_FLAGS.map((f) => [f.id, f]),
);

/** Settings that hold a flag: their cache entries live only `FLAG_CACHE_TTL_SEC` (see `SettingsService`). */
export const FLAG_SETTING_KEYS: ReadonlySet<string> = new Set(
  FEATURE_FLAGS.map((f) => f.settingKey),
);

/** Upper bound for a flag change to show on every API node, even when a cache invalidation is lost (US-M16-10 AC1: 5 s). */
export const FLAG_CACHE_TTL_SEC = 3;

export const isLicensed = (phase: FlagPhase): boolean => licensedPhases().includes(phase);

const switchOf = (def: FeatureFlagDef, value: unknown): boolean =>
  def.field ? (value as Record<string, unknown> | null)?.[def.field] === true : value === true;

/** Flags held by one setting key that are in an unlicensed phase. */
const lockedFlagsOf = (key: string): FeatureFlagDef[] =>
  FEATURE_FLAGS.filter((f) => f.settingKey === key && !isLicensed(f.phase));

/**
 * One rule for every write path (D-96): turning ON a switch of an unlicensed phase is refused with `FLAG_NOT_LICENSED`.
 * Off is always allowed, and so is a write that leaves the switch where it is (other fields of the same object).
 * `before` and `after` are the values of the whole setting.
 */
export function assertSwitchesLicensed(key: string, before: unknown, after: unknown): void {
  for (const def of lockedFlagsOf(key)) {
    if (switchOf(def, after) && !switchOf(def, before))
      throw new AppException('FLAG_NOT_LICENSED', { phase: def.phase });
  }
}

/** A reset is refused only when the value it falls back to (the default) has an unlicensed switch on. */
export function assertResetLicensed(key: string, fallback: unknown): void {
  for (const def of lockedFlagsOf(key)) {
    if (switchOf(def, fallback)) throw new AppException('FLAG_NOT_LICENSED', { phase: def.phase });
  }
}
