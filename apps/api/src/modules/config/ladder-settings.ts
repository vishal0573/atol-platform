import { z } from 'zod';
import {
  LADDER_CHANNELS,
  LADDER_LEVELS,
  LADDER_MAX_PROFILES,
  LADDER_PRIORITIES,
  LADDER_RANK_RANGE,
  LADDER_TIME_BASES,
  LADDER_VERTICALS,
  defaultLadderConfig,
  validateLadder,
  type LadderConfig,
} from '@atol/shared';
import type { SettingDef } from './settings.registry';

/**
 * Escalation ladder (M16 US-M16-05). One company-wide document: a default profile plus optional profiles per
 * vertical and / or priority. `version` is raised by the server on every save (`normalize` below), whatever route the
 * write takes. A task copies the profile it starts with into its own policy, so an edit never moves its timers (D-88).
 */
const recipient = z
  .object({
    rank: z.number().int().min(LADDER_RANK_RANGE.min).max(LADDER_RANK_RANGE.max),
    channels: z.array(z.enum(LADDER_CHANNELS)).max(LADDER_CHANNELS.length),
  })
  .strict();

const step = z
  .object({
    level: z
      .number()
      .int()
      .min(0)
      .max(LADDER_LEVELS.length - 1),
    offsetMin: z.number().int().nullable(),
    recipients: z.array(recipient).max(9),
  })
  .strict();

const profile = z
  .object({
    vertical: z.enum(LADDER_VERTICALS).nullable(),
    priority: z.enum(LADDER_PRIORITIES).nullable(),
    steps: z.array(step).max(LADDER_LEVELS.length),
  })
  .strict();

const ladderSchema = z
  .object({
    version: z.number().int().min(1),
    timeBasis: z.enum(LADDER_TIME_BASES),
    profiles: z.array(profile).min(1).max(LADDER_MAX_PROFILES),
  })
  .strict()
  .superRefine((v, ctx) => {
    for (const i of validateLadder(v as LadderConfig)) {
      ctx.addIssue({
        code: 'custom',
        path: i.path.split('.').map((p) => (/^\d+$/.test(p) ? Number(p) : p)),
        message: i.code,
        params: { code: i.code, ...(i.params ?? {}) },
      });
    }
  });

export const LADDER_KEY = 'escalation.ladder';

export const LADDER_DEFS: SettingDef[] = [
  {
    key: LADDER_KEY,
    group: 'timers',
    description:
      'Escalation ladder: offset minutes, recipient levels and channels per step, per vertical and priority. Tasks keep the ladder version they started with',
    schema: ladderSchema,
    default: defaultLadderConfig(),
    scopes: ['GLOBAL'],
    normalize(next, previous) {
      const n = next as LadderConfig;
      const prev = (previous as LadderConfig | undefined)?.version ?? 0;
      return { ...n, version: Math.max(prev, 0) + 1 };
    },
  },
];

export interface LadderSettingValues {
  'escalation.ladder': LadderConfig;
}
