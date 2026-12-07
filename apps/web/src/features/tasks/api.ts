import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { fetchPage, type ListParams } from '@/features/masters/api';

export const TASK_STATUSES = ['OPEN', 'ACKNOWLEDGED', 'PAUSED', 'COMPLETED', 'CANCELLED'] as const;
export type TaskStatus = (typeof TASK_STATUSES)[number];
export const TASK_TYPES = [
  'BRANCH_ACK',
  'QUOTE_COLLECTION',
  'RATE_TO_CLIENT',
  'PLACEMENT_CONFIRM',
  'EMAIL_REPLY',
  'WA_REPLY',
  'PROMISE_FOLLOWUP',
  'APPROVAL',
  'GENERAL',
] as const;
export type TaskType = (typeof TASK_TYPES)[number];

interface Ref {
  id: string;
  name: string;
}

/** The API sends `actions` as `{ acknowledge: true, ... }`; an array of allowed names is accepted too. */
export type TaskActions = Record<string, boolean> | string[];
export const canDo = (actions: TaskActions | undefined, name: string): boolean =>
  Array.isArray(actions) ? actions.includes(name) : !!actions?.[name];

export interface Task {
  id: string;
  type: TaskType;
  status: TaskStatus;
  priority: 'NORMAL' | 'URGENT' | 'CRITICAL';
  escalationLevel: number;
  overdue: boolean;
  ackDueAt: string | null;
  dueAt: string;
  acknowledgedAt: string | null;
  completedAt: string | null;
  pausedAt: string | null;
  /** Set when the owner left or moved and a manager must give the task to someone else; null otherwise. */
  reassignFlaggedAt: string | null;
  createdAt: string;
  /** Seconds to the deadline in working time (negative = late); null when not running. */
  remainingSec: number | null;
  ackRemainingSec: number | null;
  branch: { id: string; name: string; zoneId: string };
  assignee: Ref;
  backup: Ref | null;
  acknowledgedBy: Ref | null;
  requirement: { kind: 'PLACEMENT' | 'ENQUIRY'; id: string; number: string | null } | null;
  actions: TaskActions;
}

export interface TaskEscalation {
  id: string;
  level: number;
  reason: string;
  firedAt: string;
  acknowledgedAt: string | null;
  targetEmployee: Ref;
  acknowledgedBy: Ref | null;
}

export interface TaskEvent {
  id: string;
  event: string;
  actorName: string | null;
  data: Record<string, unknown> | null;
  createdAt: string;
}

export interface TaskDetail extends Task {
  escalations: TaskEscalation[];
  events: TaskEvent[];
}

export interface BoardRow {
  id: string;
  name: string;
  open: number;
  overdue: number;
  escalated: number;
  red: boolean;
  critical: number;
  needsReassignment: number;
  maxLevel: number;
}

export interface FiredEscalation {
  id: string;
  level: number;
  reason: string;
  firedAt: string;
  acknowledgedAt: string | null;
  targetEmployee: Ref;
  task: {
    id: string;
    type: TaskType;
    status: TaskStatus;
    escalationLevel: number;
    branch: { id: string; name: string };
  };
}

export const taskKeys = {
  all: ['tasks'] as const,
  list: (p: ListParams) => ['tasks', 'list', p] as const,
  detail: (id: string) => ['tasks', 'detail', id] as const,
  board: (g: string) => ['tasks', 'board', g] as const,
  fired: (p: ListParams) => ['tasks', 'fired', p] as const,
};

export const useTaskList = (p: ListParams, refetchInterval: number | false = false) =>
  useQuery({
    queryKey: taskKeys.list(p),
    queryFn: () => fetchPage<Task>('/tasks', p),
    placeholderData: keepPreviousData,
    refetchInterval,
  });

export const useTask = (id: string, refetchInterval: number | false = false) =>
  useQuery({
    queryKey: taskKeys.detail(id),
    enabled: !!id,
    queryFn: async () => (await api.get<TaskDetail>(`/tasks/${id}`)).data,
    refetchInterval,
  });

export const useEscalationBoard = (groupBy: 'branch' | 'zone', refetchInterval: number | false) =>
  useQuery({
    queryKey: taskKeys.board(groupBy),
    queryFn: async () =>
      (
        await api.get<{ groupBy: string; data: BoardRow[] }>('/escalations/board', {
          params: { groupBy },
        })
      ).data,
    refetchInterval,
  });

export const useFiredEscalations = (p: ListParams) =>
  useQuery({
    queryKey: taskKeys.fired(p),
    queryFn: () => fetchPage<FiredEscalation>('/escalations', p),
    placeholderData: keepPreviousData,
  });

export interface EmployeeLite {
  id: string;
  name: string;
  homeBranchId: string | null;
}

/** People a task can be handed to (GET /employees, needs org.view; BM and above have it). */
export const useEmployeeSearch = (q: string, branchId?: string) =>
  useQuery({
    queryKey: ['tasks', 'employees', q, branchId ?? null],
    staleTime: 60_000,
    meta: { silent: true },
    queryFn: async () =>
      (
        await fetchPage<EmployeeLite>('/employees', {
          q: q || undefined,
          branchId: q ? undefined : branchId,
          status: 'ACTIVE',
          pageSize: 30,
        })
      ).data,
  });

export const requirementPath = (r: NonNullable<Task['requirement']>): string =>
  r.kind === 'PLACEMENT' ? `/placements/${r.id}` : `/enquiries/${r.id}`;
