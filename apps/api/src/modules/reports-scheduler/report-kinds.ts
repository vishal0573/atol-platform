import type { PermissionCode } from '@atol/shared';
import type { RegisterName } from '../registers/dto/registers.dto';

export type ReportKindKey =
  | 'register.enquiries'
  | 'register.placements'
  | 'register.failed-placements'
  | 'register.lost-business'
  | 'register.quotes'
  | 'funnel.enquiries'
  | 'funnel.placements'
  | 'league.branches';

export interface ReportKind {
  key: ReportKindKey;
  /** Permissions the recipient must hold at send time (not the scheduler's). */
  needs: PermissionCode[];
  /** Registers also attach a spreadsheet when the recipient may export. */
  register?: RegisterName;
  attachNeeds?: PermissionCode[];
}

const reg = (name: RegisterName): ReportKind => ({
  key: `register.${name}` as ReportKindKey,
  needs: ['reports.registers'],
  register: name,
  attachNeeds: ['reports.export'],
});

/** Report catalogue (ATOL-607): the five registers with an Excel attachment, the two funnels and the branch league. */
export const REPORT_KINDS: Record<ReportKindKey, ReportKind> = {
  'register.enquiries': reg('enquiries'),
  'register.placements': reg('placements'),
  'register.failed-placements': reg('failed-placements'),
  'register.lost-business': reg('lost-business'),
  'register.quotes': reg('quotes'),
  'funnel.enquiries': { key: 'funnel.enquiries', needs: ['analytics.funnels'] },
  'funnel.placements': { key: 'funnel.placements', needs: ['analytics.funnels'] },
  'league.branches': { key: 'league.branches', needs: ['scores.league'] },
};

export const REPORT_KIND_KEYS = Object.keys(REPORT_KINDS) as ReportKindKey[];
