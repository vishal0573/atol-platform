/**
 * Escalation ladder configuration (M16 US-M16-05, M07). Shared by the API (authority) and the web editor (early
 * feedback) so both reject the same ladders. Pure functions, no I/O.
 *
 * Levels: 0 reminder (assignee + backup) | 1 Branch Manager | 2 Regional Manager | 3 Zonal Head | 4 Critical at the
 * deadline. Level ranks: 8 Branch Manager ... 5 GM, 4 VP, 3 Chief Officer, 2 Director, 1 Managing Director.
 */
export const LADDER_LEVELS = [0, 1, 2, 3, 4] as const;
export const LADDER_CRITICAL_LEVEL = 4;
export const LADDER_CHANNELS = ['PUSH', 'WHATSAPP'] as const;
export type LadderChannel = (typeof LADDER_CHANNELS)[number];
export const LADDER_PRIORITIES = ['NORMAL', 'URGENT', 'CRITICAL'] as const;
export const LADDER_VERTICALS = ['MARKETING', 'OPERATIONS', 'FINANCE'] as const;
export const LADDER_TIME_BASES = ['AUTO', 'WORKING', 'WALL'] as const;
export type LadderTimeBasis = (typeof LADDER_TIME_BASES)[number];
export const LADDER_OFFSET_RANGE = { min: 1, max: 1440 } as const;
/** Ranks a step may notify: Branch Manager (8) up to the Managing Director (1). */
export const LADDER_RANK_RANGE = { min: 1, max: 8 } as const;
export const LADDER_MAX_PROFILES = 24;

export interface LadderRecipient {
  rank: number;
  channels: LadderChannel[];
}
export interface LadderStep {
  level: number;
  /** Minutes after the task is created; null for Critical (it fires at the deadline). */
  offsetMin: number | null;
  /** Level 0 has none (the assignee and the backup are told). */
  recipients: LadderRecipient[];
}
export interface LadderProfile {
  vertical: (typeof LADDER_VERTICALS)[number] | null;
  priority: (typeof LADDER_PRIORITIES)[number] | null;
  steps: LadderStep[];
}
export interface LadderConfig {
  /** Raised by the server on every save; a task keeps the version it started with (decision D-88). */
  version: number;
  /** AUTO follows the timer setting of the requirement kind; WORKING / WALL force it. */
  timeBasis: LadderTimeBasis;
  profiles: LadderProfile[];
}

const rec = (rank: number): LadderRecipient => ({ rank, channels: ['PUSH'] });

/** The seed: reminder T+10, Branch Manager T+20, RM T+30, Zonal Head T+40, GM / VP at the deadline. */
export const defaultLadderSteps = (): LadderStep[] => [
  { level: 0, offsetMin: 10, recipients: [] },
  { level: 1, offsetMin: 20, recipients: [rec(8)] },
  { level: 2, offsetMin: 30, recipients: [rec(7)] },
  { level: 3, offsetMin: 40, recipients: [rec(6)] },
  { level: 4, offsetMin: null, recipients: [rec(5), rec(4)] },
];

export const defaultLadderConfig = (): LadderConfig => ({
  version: 1,
  timeBasis: 'AUTO',
  profiles: [{ vertical: null, priority: null, steps: defaultLadderSteps() }],
});

export type LadderIssueCode =
  | 'OFFSET_ORDER'
  | 'LEVELS_INVALID'
  | 'RECIPIENTS_REQUIRED'
  | 'DUPLICATE_RECIPIENT'
  | 'DUPLICATE_PROFILE'
  | 'DEFAULT_PROFILE_REQUIRED'
  | 'OFFSET_REQUIRED'
  | 'MIN'
  | 'MAX'
  | 'CHANNEL_REQUIRED';

export interface LadderIssue {
  /** Dotted path from the config root, for example `profiles.0.steps.2.offsetMin`. */
  path: string;
  code: LadderIssueCode;
  params?: Record<string, number | string>;
}

/** Structure-independent business rules; assumes the value has the LadderConfig shape. Empty array = valid. */
export function validateLadder(c: LadderConfig): LadderIssue[] {
  const out: LadderIssue[] = [];
  const seen = new Set<string>();
  let hasDefault = false;
  c.profiles.forEach((p, pi) => {
    const base = `profiles.${pi}`;
    const key = `${p.vertical ?? '*'}|${p.priority ?? '*'}`;
    if (seen.has(key)) out.push({ path: `${base}.priority`, code: 'DUPLICATE_PROFILE' });
    seen.add(key);
    if (!p.vertical && !p.priority) hasDefault = true;
    if (p.steps.length !== LADDER_LEVELS.length || p.steps.some((s, i) => s.level !== i)) {
      out.push({ path: `${base}.steps`, code: 'LEVELS_INVALID' });
      return;
    }
    let prev: number | null = null;
    p.steps.forEach((s, si) => {
      const sp = `${base}.steps.${si}`;
      if (s.level < LADDER_CRITICAL_LEVEL) {
        if (s.offsetMin === null || s.offsetMin === undefined) {
          out.push({ path: `${sp}.offsetMin`, code: 'OFFSET_REQUIRED' });
        } else if (s.offsetMin < LADDER_OFFSET_RANGE.min) {
          out.push({
            path: `${sp}.offsetMin`,
            code: 'MIN',
            params: { min: LADDER_OFFSET_RANGE.min },
          });
        } else if (s.offsetMin > LADDER_OFFSET_RANGE.max) {
          out.push({
            path: `${sp}.offsetMin`,
            code: 'MAX',
            params: { max: LADDER_OFFSET_RANGE.max },
          });
        } else {
          // each level must fire strictly after the one below it (Level 2 may not come before Level 1)
          if (prev !== null && s.offsetMin <= prev)
            out.push({ path: `${sp}.offsetMin`, code: 'OFFSET_ORDER', params: { after: prev } });
          prev = s.offsetMin;
        }
      }
      if (s.level === 0) return;
      if (!s.recipients.length) out.push({ path: `${sp}.recipients`, code: 'RECIPIENTS_REQUIRED' });
      const ranks = new Set<number>();
      s.recipients.forEach((r, ri) => {
        const rp = `${sp}.recipients.${ri}`;
        if (ranks.has(r.rank)) out.push({ path: `${rp}.rank`, code: 'DUPLICATE_RECIPIENT' });
        ranks.add(r.rank);
        if (!r.channels.length) out.push({ path: `${rp}.channels`, code: 'CHANNEL_REQUIRED' });
      });
    });
  });
  if (!hasDefault) out.push({ path: 'profiles', code: 'DEFAULT_PROFILE_REQUIRED' });
  return out;
}

/** Most specific profile wins: vertical + priority, then vertical, then priority, then the default. */
export function selectProfile(
  c: LadderConfig,
  vertical: string | null | undefined,
  priority: string | null | undefined,
): LadderProfile {
  const find = (v: string | null, p: string | null) =>
    c.profiles.find((x) => x.vertical === v && x.priority === p);
  const v = vertical ?? null;
  const p = priority ?? null;
  return (
    find(v, p) ??
    find(v, null) ??
    find(null, p) ??
    find(null, null) ??
    (c.profiles[0] as LadderProfile)
  );
}
