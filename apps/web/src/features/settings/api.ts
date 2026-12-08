import { useQueries, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { postChangeRequest, useNeedsChangeApproval } from '@/features/approvals/changeRequest';
import { useCallback } from 'react';
import { useIdempotencyKey } from '@/api/idempotency';
import { api } from '@/api/axios';
import {
  APP_FLAVORS,
  MATCHING_FLAGS,
  PRIORITIES,
  TIMER_KINDS,
  timerKey,
  type SettingScope,
} from './registry';

export interface SettingEntry {
  key: string;
  value: unknown;
  default: unknown;
  /** True when a value is stored at the viewed scope. */
  overridden: boolean;
  /** Where the effective value comes from (BRANCH view can inherit GLOBAL or DEFAULT). */
  source: 'GLOBAL' | 'BRANCH' | 'DEFAULT';
  scopes: SettingScope[];
  description: string;
}

interface ListRow {
  key: string;
  description: string;
  value: unknown;
  default: unknown;
  overridden: boolean;
  scopes: SettingScope[];
}
interface OneRow {
  key: string;
  value: unknown;
  source: 'GLOBAL' | 'BRANCH' | 'DEFAULT';
  default: unknown;
  description: string;
  scopes: SettingScope[];
}

/** Keys that accept a per-branch override (timers and working hours). */
export const BRANCH_KEYS: string[] = [
  ...TIMER_KINDS.flatMap((k) => PRIORITIES.map((p) => timerKey(k.kind, p))),
  'workingHours.default',
  'email.sla.minutes',
  'email.escalation',
];

export const ALL_KEYS: string[] = [
  ...BRANCH_KEYS,
  'matching.maxVendorRecipients',
  ...MATCHING_FLAGS,
  'quote.lateQuotePolicy',
  'quote.maxRatePaise',
  ...APP_FLAVORS.map((f) => `app.minVersion.${f}`),
];

export interface SettingsView {
  isPending: boolean;
  isError: boolean;
  isFetching: boolean;
  error: unknown;
  data: Map<string, SettingEntry> | undefined;
  refetch: () => unknown;
}

/** Company-wide values come from one list call; a branch view reads each branch-capable key. */
export function useSettingsView(scope: SettingScope, branchId?: string): SettingsView {
  const list = useQuery({
    queryKey: ['settings', 'list'],
    queryFn: async () => (await api.get<{ data: ListRow[] }>('/settings')).data.data,
  });
  const branch = useQueries({
    queries: BRANCH_KEYS.map((key) => ({
      queryKey: ['settings', 'branch', branchId, key],
      queryFn: async () =>
        (
          await api.get<OneRow>(`/settings/${key}`, {
            params: { scope: 'BRANCH', scopeId: branchId },
          })
        ).data,
      enabled: scope === 'BRANCH' && !!branchId,
    })),
  });

  const globals = new Map<string, SettingEntry>();
  for (const r of list.data ?? [])
    globals.set(r.key, {
      key: r.key,
      value: r.value,
      default: r.default,
      overridden: r.overridden,
      source: r.overridden ? 'GLOBAL' : 'DEFAULT',
      scopes: r.scopes,
      description: r.description,
    });
  if (scope === 'GLOBAL') {
    return {
      isPending: list.isPending,
      isError: list.isError,
      isFetching: list.isFetching,
      error: list.error,
      data: list.data ? globals : undefined,
      refetch: () => list.refetch(),
    };
  }
  const merged = new Map(globals);
  // Not branch-capable: shown read-only with the company-wide value.
  for (const q of branch) {
    const r = q.data;
    if (!r) continue;
    merged.set(r.key, {
      key: r.key,
      value: r.value,
      default: r.default,
      overridden: r.source === 'BRANCH',
      source: r.source,
      scopes: r.scopes,
      description: r.description,
    });
  }
  const pending = list.isPending || (!!branchId && branch.some((q) => q.isPending));
  const failed = list.isError || branch.find((q) => q.isError);
  return {
    isPending: pending,
    isError: !!failed,
    isFetching: list.isFetching || branch.some((q) => q.isFetching),
    error: list.error ?? branch.find((q) => q.error)?.error,
    data: list.data && branchId && !pending ? merged : undefined,
    refetch: () => {
      void list.refetch();
      branch.forEach((q) => void q.refetch());
    },
  };
}

/** Returned by `save` when the change went to approval instead of being stored. */
export const CHANGE_SENT = Symbol('CHANGE_SENT');

/** PATCH / DELETE one key at the viewed scope; refreshes every settings query afterwards. */
export function useSettingWrites(scope: SettingScope, branchId?: string) {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  const viaApproval = useNeedsChangeApproval('config.manage');
  const { t } = useTranslation();
  const scopeBody = scope === 'BRANCH' ? { scope, scopeId: branchId } : { scope };
  const save = useCallback(
    async (key: string, value: unknown) => {
      const body = { value, ...scopeBody };
      if (viaApproval) {
        // MD / Director: sent as a change request; the value in force does not change until it is approved (G1)
        await postChangeRequest(
          'SETTING',
          body && { key, ...body },
          t('approvals.change.settings_reason'),
        );
        return CHANGE_SENT;
      }
      const res = await api.patch(`/settings/${key}`, body, {
        headers: { 'Idempotency-Key': idem.keyFor({ key, ...body }) },
      });
      idem.done();
      await qc.invalidateQueries({ queryKey: ['settings'] });
      return res.data as unknown;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, branchId, qc],
  );
  const reset = useCallback(
    async (key: string) => {
      if (viaApproval) {
        // MD / Director: removing an override is a configuration change too, so it goes for approval (D-95)
        await postChangeRequest(
          'SETTING_RESET',
          { op: 'SETTING_RESET', body: { key, ...scopeBody } },
          t('approvals.change.settings_reason'),
        );
        return CHANGE_SENT;
      }
      await api.delete(`/settings/${key}`, { params: scopeBody });
      await qc.invalidateQueries({ queryKey: ['settings'] });
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [scope, branchId, qc],
  );
  return { save, reset };
}
