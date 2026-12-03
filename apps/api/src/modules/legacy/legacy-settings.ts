import { z } from 'zod';
import type { SettingDef } from '../config/settings.registry';

const int = (min: number, max: number) => z.number().int().min(min).max(max);

/** Runtime tunables of the legacy integration (admin changes apply within a minute). Group `app` keeps the registry union unchanged. */
export const LEGACY_DEFS: SettingDef[] = [
  {
    key: 'legacy.tokenExpiryDays',
    group: 'app',
    description:
      'Days a placement token stays valid after it is issued (M15 US-M15-06, Assumed 30)',
    schema: int(1, 365),
    default: 30,
    scopes: ['GLOBAL'],
  },
  {
    key: 'legacy.syncIntervalMin',
    group: 'app',
    description: 'Minutes between scheduled legacy syncs (M15 US-M15-08, Assumed 15)',
    schema: int(5, 1440),
    default: 15,
    scopes: ['GLOBAL'],
  },
  {
    key: 'legacy.retryDelaysMin',
    group: 'app',
    description: 'Minutes to wait before retry 1, 2 and 3 of a failed sync (Assumed 1, 5, 15)',
    schema: z.tuple([int(0, 240), int(0, 240), int(0, 240)]),
    default: [1, 5, 15],
    scopes: ['GLOBAL'],
  },
  {
    key: 'legacy.staleAfterHours',
    group: 'app',
    description: 'Outstanding data older than this many hours is shown as stale (M15 US-M15-09)',
    schema: int(1, 720),
    default: 24,
    scopes: ['GLOBAL'],
  },
  {
    key: 'legacy.logRetentionDays',
    group: 'app',
    description: 'Days sync and access logs are kept (Assumed 90)',
    schema: int(7, 730),
    default: 90,
    scopes: ['GLOBAL'],
  },
];
