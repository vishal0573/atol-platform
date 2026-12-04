import type { TFunction } from 'i18next';
import type { LadderIssue, LadderIssueCode, LadderProfile } from '@atol/shared';

export const profileKey = (p: Pick<LadderProfile, 'vertical' | 'priority'>) =>
  `${p.vertical ?? '*'}|${p.priority ?? '*'}`;

export const profileLabelParts = (p: Pick<LadderProfile, 'vertical' | 'priority'>) => ({
  vertical: p.vertical,
  priority: p.priority,
});

const CODES: readonly LadderIssueCode[] = [
  'OFFSET_ORDER',
  'LEVELS_INVALID',
  'RECIPIENTS_REQUIRED',
  'DUPLICATE_RECIPIENT',
  'DUPLICATE_PROFILE',
  'DEFAULT_PROFILE_REQUIRED',
  'OFFSET_REQUIRED',
  'MIN',
  'MAX',
  'CHANNEL_REQUIRED',
];

/** Localised text for one issue (English and Hindi in `settings.ladder.err.*`). */
export function issueMessage(t: TFunction, i: Pick<LadderIssue, 'code' | 'params'>): string {
  return t(`settings.ladder.err.${i.code.toLowerCase()}`, i.params ?? {});
}

/** API 422 field errors (`escalation.ladder.profiles.0.steps.2.offsetMin`, code OFFSET_ORDER) as editor issues. */
export function serverIssues(
  errors: readonly { field: string; code: string; params?: Record<string, unknown> }[],
): LadderIssue[] {
  const prefix = 'escalation.ladder.';
  return errors.map((e) => ({
    path: e.field.startsWith(prefix) ? e.field.slice(prefix.length) : e.field,
    code: (CODES as readonly string[]).includes(e.code)
      ? (e.code as LadderIssueCode)
      : 'LEVELS_INVALID',
    params: e.params as LadderIssue['params'],
  }));
}
