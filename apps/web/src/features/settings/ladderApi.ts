import { useQuery, useQueryClient } from '@tanstack/react-query';
import { useCallback } from 'react';
import type { LadderConfig } from '@atol/shared';
import { api } from '@/api/axios';
import { useIdempotencyKey } from '@/api/idempotency';
import { orgWrite } from '@/features/org/orgWrite';

export interface LadderView {
  config: LadderConfig;
  source: 'GLOBAL' | 'DEFAULT';
  default: LadderConfig;
  verticals: { code: string; name: string }[];
  levels: { rank: number; name: string }[];
  /** Tasks still running; they keep the ladder they started with (D-88). */
  inFlightTasks: number;
}

export interface ChainStep {
  order: number;
  employeeId: string;
  name: string;
  levelRank: number;
  levelName: string | null;
}
export interface BranchChain {
  branchId: string;
  warnings: string[];
  steps: ChainStep[];
}

export const useLadder = () =>
  useQuery({
    queryKey: ['settings', 'ladder'],
    queryFn: async () => (await api.get<LadderView>('/escalation-ladder')).data,
  });

export const useBranchChain = (branchId?: string) =>
  useQuery({
    queryKey: ['settings', 'ladder-chain', branchId],
    queryFn: async () =>
      (await api.get<BranchChain>('/escalation-ladder/chain', { params: { branchId } })).data,
    enabled: !!branchId,
  });

/** `SENT`: an MD / Director sent the save for approval (D-95); `CANCELLED`: they closed the dialog, nothing was sent. */
export type LadderSaveResult = LadderView | 'SENT' | 'CANCELLED';

export function useLadderSave() {
  const qc = useQueryClient();
  const idem = useIdempotencyKey();
  return useCallback(
    async (
      config: LadderConfig,
      expectedVersion: number,
      reason?: string,
    ): Promise<LadderSaveResult> => {
      const body = { config, expectedVersion, reason: reason || undefined };
      const res = await orgWrite<LadderView>('put', '/escalation-ladder', body, {
        headers: { 'Idempotency-Key': idem.keyFor(body) },
      });
      idem.done();
      if (res.sent !== undefined) return res.sent ? 'SENT' : 'CANCELLED';
      qc.setQueryData(['settings', 'ladder'], res.data);
      await qc.invalidateQueries({ queryKey: ['settings', 'list'] });
      return res.data;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [qc],
  );
}
