import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import type { Paged } from '@/components/AdminTable';
import { useIdempotentMutation } from '@/hooks/useIdempotentMutation';

export type Frequency = 'DAILY' | 'WEEKLY' | 'MONTHLY';
export const FREQUENCIES: Frequency[] = ['DAILY', 'WEEKLY', 'MONTHLY'];
export const WINDOWS = ['yesterday', 'last7', 'last30', 'lastMonth'] as const;
export type ReportWindow = (typeof WINDOWS)[number];

export interface Cadence {
  frequency: Frequency;
  time: string;
  weekday?: number;
  dayOfMonth?: number;
}

export interface Schedule {
  id: string;
  name: string;
  report: string;
  cadence: Cadence | null;
  cron: string;
  timezone: string;
  window: ReportWindow;
  filters: { branchId: string | null; zoneId: string | null; regionId: string | null };
  roles: string[];
  isActive: boolean;
  lastRunAt: string | null;
  ownerId: string;
  createdAt: string;
}

export interface ScheduleInput {
  name: string;
  report: string;
  frequency: Frequency;
  time: string;
  weekday?: number;
  dayOfMonth?: number;
  window: ReportWindow;
  roles: string[];
  branchId?: string;
}

export interface RunRow {
  id: string;
  slot: string;
  status: 'RUNNING' | 'DONE' | 'PARTIAL' | 'FAILED';
  startedAt: string;
  finishedAt: string | null;
  recipientsTotal: number;
  sent: number;
  skipped: number;
  failed: number;
  detail: { userId: string; status: 'SENT' | 'SKIPPED' | 'FAILED'; reason?: string }[];
}

export const schedKeys = {
  all: ['schedules'] as const,
  list: ['schedules', 'list'] as const,
  kinds: ['schedules', 'kinds'] as const,
  runs: (id: string, page: number) => ['schedules', 'runs', id, page] as const,
};

export const useSchedules = () =>
  useQuery({
    queryKey: schedKeys.list,
    queryFn: async () => (await api.get<{ data: Schedule[] }>('/report-schedules')).data,
  });

export const useKinds = () =>
  useQuery({
    queryKey: schedKeys.kinds,
    queryFn: async () =>
      (
        await api.get<{ data: { key: string; hasAttachment: boolean }[] }>(
          '/report-schedules/kinds',
        )
      ).data.data,
    staleTime: 5 * 60_000,
  });

export const useRuns = (id: string | null, page: number) =>
  useQuery({
    queryKey: schedKeys.runs(id ?? '', page),
    enabled: !!id,
    placeholderData: keepPreviousData,
    queryFn: async () =>
      (
        await api.get<Paged<RunRow>>(`/report-schedules/${id}/runs`, {
          params: { page, pageSize: 10 },
        })
      ).data,
  });

export const useSaveSchedule = (id?: string) =>
  useIdempotentMutation<ScheduleInput, Schedule>({
    mutationFn: async (v, config) =>
      (
        await (id
          ? api.patch<Schedule>(`/report-schedules/${id}`, v, config)
          : api.post<Schedule>('/report-schedules', v, config))
      ).data,
    invalidate: [schedKeys.all],
  });

export const useToggleSchedule = () =>
  useIdempotentMutation<{ id: string; isActive: boolean }, Schedule>({
    mutationFn: async (v, config) =>
      (
        await (v.isActive
          ? api.patch<Schedule>(`/report-schedules/${v.id}`, { isActive: true }, config)
          : api.delete<Schedule>(`/report-schedules/${v.id}`, config))
      ).data,
    invalidate: [schedKeys.all],
  });

export const useRunNow = () =>
  useIdempotentMutation<
    string,
    { sent: number; skipped: number; failed: number; duplicate: boolean }
  >({
    mutationFn: async (id, config) =>
      (await api.post(`/report-schedules/${id}/run`, null, config)).data,
    invalidate: [schedKeys.all],
  });
