import { keepPreviousData, useInfiniteQuery, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { fetchPage, type ListParams } from '@/features/masters/api';

interface Ref {
  id: string;
  name: string;
}

export const CONVERSATION_STATUSES = ['NEW', 'ASSIGNED', 'REPLIED', 'RESOLVED'] as const;
export type ConversationStatus = (typeof CONVERSATION_STATUSES)[number];
export type DeliveryStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'SUPPRESSED';
export const TEMPLATE_STATUSES = [
  'DRAFT',
  'PENDING',
  'APPROVED',
  'REJECTED',
  'PAUSED',
  'DISABLED',
] as const;
export type TemplateStatus = (typeof TEMPLATE_STATUSES)[number];
export const TEMPLATE_CATEGORIES = ['UTILITY', 'MARKETING', 'AUTHENTICATION'] as const;
export type TemplateCategory = (typeof TEMPLATE_CATEGORIES)[number];

export interface Conversation {
  id: string;
  contactPhone: string;
  status: ConversationStatus;
  unreadCount: number;
  lastMessageAt: string | null;
  lastInboundAt: string | null;
  windowOpen: boolean;
  windowExpiresAt: string | null;
  windowRemainingSec: number;
  firstResponseDueAt: string | null;
  replyOverdue: boolean;
  vendor: { id: string; firm: string; type: string; language: 'EN' | 'HI' } | null;
  vendorContact: Ref | null;
  unknownContact: boolean;
  assignedTo: Ref | null;
  branch: Ref | null;
  linkedEnquiry: { id: string; number: string } | null;
  linkedPlacement: { id: string; number: string } | null;
  lastMessage: { body: string | null; type: string; direction: 'IN' | 'OUT' } | null;
}

export interface WaMessage {
  id: string;
  direction: 'IN' | 'OUT';
  type: string;
  body: string | null;
  status: DeliveryStatus;
  errorCode: string | null;
  timestamp: string;
  sentBy: Ref | null;
}

export interface Template {
  id: string;
  code: string;
  language: 'EN' | 'HI';
  category: TemplateCategory;
  body: string;
  variables: string[];
  waTemplateName: string | null;
  providerStatus: TemplateStatus;
  providerCategory: string | null;
  rejectionReason: string | null;
  buttons: { type: string; text: string }[] | null;
  isActive: boolean;
  sendable: boolean;
  categoryMismatch: boolean;
}

/** What a replier sees (`GET /wa/templates/approved`, wa.reply): APPROVED and active only, no Meta ids. */
export interface ApprovedTemplate {
  id: string;
  code: string;
  language: 'EN' | 'HI';
  category: TemplateCategory;
  body: string;
  variables: string[];
  buttons: { type: string; text: string }[] | null;
  sendable: true;
}

export interface TemplatePreview {
  body: string;
  missing: string[];
  variables: string[];
  status: TemplateStatus;
  sendable: boolean;
}

export interface QuickReply {
  id: string;
  code: string;
  language: 'EN' | 'HI';
  title: string;
  body: string;
}

export interface WaStatus {
  enabled: boolean;
  configured: {
    credentials: boolean;
    wabaId: boolean;
    webhookSecret: boolean;
    verifyToken: boolean;
  };
  phoneNumberId: string;
  displayPhone: string | null;
  qualityRating: 'GREEN' | 'YELLOW' | 'RED' | 'UNKNOWN';
  messagingTier: string | null;
  updatedAt: string | null;
}

export interface MessageRow {
  id: string;
  channel: string;
  status: DeliveryStatus;
  recipientAddress: string;
  errorCode: string | null;
  billable: boolean;
  costCategory: string | null;
  costPaise: number | null;
  createdAt: string;
  branchId: string | null;
  template: { code: string; language: string; category: string } | null;
}

export interface CostSummary {
  month: string;
  gstPercent: number;
  totals: {
    messages: number;
    billable: number;
    costPaise: number;
    gstPaise: number;
    totalWithGstPaise: number;
  };
  budget: { budgetPaise: number; usedPercent: number | null; levelsCrossed: number[] };
  byBranch: {
    branchId: string | null;
    branchName: string | null;
    messages: number;
    costPaise: number;
  }[];
  rows: {
    branchId: string | null;
    channel: string;
    category: string | null;
    templateCode: string | null;
    messages: number;
    billable: number;
    costPaise: number;
  }[];
}

interface CursorPage<T> {
  data: T[];
  meta: { nextCursor: string | null; limit: number; unreadCount?: number };
}

export const waKeys = {
  all: ['wa'] as const,
  conversations: (p: Record<string, unknown>) => ['wa', 'conversations', p] as const,
  conversation: (id: string) => ['wa', 'conversation', id] as const,
  messages: (id: string) => ['wa', 'messages', id] as const,
  unread: ['wa', 'unread'] as const,
  quick: ['wa', 'quick'] as const,
  templates: (p: ListParams) => ['wa', 'templates', p] as const,
  status: ['wa', 'status'] as const,
  connected: ['wa', 'connected'] as const,
  approved: ['wa', 'approved'] as const,
  log: (p: Record<string, unknown>) => ['wa', 'log', p] as const,
  cost: (m: string) => ['wa', 'cost', m] as const,
};

export const useConversations = (params: Record<string, string | undefined>) =>
  useInfiniteQuery({
    queryKey: waKeys.conversations(params),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      (
        await api.get<CursorPage<Conversation>>('/wa/conversations', {
          params: { ...params, limit: 30, cursor: pageParam },
        })
      ).data,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });

export const useConversation = (id: string | undefined) =>
  useQuery({
    queryKey: waKeys.conversation(id ?? ''),
    enabled: !!id,
    queryFn: async () => (await api.get<Conversation>(`/wa/conversations/${id}`)).data,
  });

export const useThread = (id: string | undefined) =>
  useInfiniteQuery({
    queryKey: waKeys.messages(id ?? ''),
    enabled: !!id,
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      (
        await api.get<CursorPage<WaMessage>>(`/wa/conversations/${id}/messages`, {
          params: { limit: 40, cursor: pageParam },
        })
      ).data,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });

export const useQuickReplies = (language: 'EN' | 'HI') =>
  useQuery({
    queryKey: [...waKeys.quick, language],
    staleTime: 5 * 60_000,
    meta: { silent: true },
    queryFn: async () =>
      (await api.get<{ data: QuickReply[] }>('/quick-replies', { params: { language } })).data.data,
  });

export const useTemplates = (p: ListParams, enabled = true) =>
  useQuery({
    queryKey: waKeys.templates(p),
    enabled,
    queryFn: () => fetchPage<Template>('/message-templates', p),
    placeholderData: keepPreviousData,
    meta: { silent: true },
  });

export const useApprovedTemplates = (enabled = true) =>
  useQuery({
    queryKey: waKeys.approved,
    enabled,
    staleTime: 60_000,
    meta: { silent: true },
    queryFn: async () =>
      (
        await api.get<{ data: ApprovedTemplate[] }>('/wa/templates/approved', {
          params: { category: 'UTILITY' },
        })
      ).data.data,
  });

/** Connection flag for everyone with the inbox (`GET /wa/status`, booleans only). */
export const useWaConnected = (enabled = true) =>
  useQuery({
    queryKey: waKeys.connected,
    enabled,
    staleTime: 60_000,
    meta: { silent: true },
    queryFn: async () => (await api.get<{ connected: boolean }>('/wa/status')).data,
  });

export const useWaStatus = (enabled = true) =>
  useQuery({
    queryKey: waKeys.status,
    enabled,
    staleTime: 60_000,
    meta: { silent: true },
    queryFn: async () => (await api.get<WaStatus>('/admin/whatsapp/status')).data,
  });

export const useMessageLog = (params: Record<string, string | undefined>) =>
  useInfiniteQuery({
    queryKey: waKeys.log(params),
    initialPageParam: undefined as string | undefined,
    queryFn: async ({ pageParam }) =>
      (
        await api.get<CursorPage<MessageRow>>('/messages', {
          params: { ...params, limit: 30, cursor: pageParam },
        })
      ).data,
    getNextPageParam: (last) => last.meta.nextCursor ?? undefined,
  });

export const useCostSummary = (month: string, enabled = true) =>
  useQuery({
    queryKey: waKeys.cost(month),
    enabled,
    meta: { silent: true },
    queryFn: async () =>
      (await api.get<CostSummary>('/messages/cost-summary', { params: { month } })).data,
  });

export const previewApprovedTemplate = async (id: string, vars: Record<string, string>) =>
  (await api.post<TemplatePreview>(`/wa/templates/${id}/preview`, { vars })).data;

export const previewTemplate = async (id: string, vars: Record<string, string>) =>
  (await api.post<TemplatePreview>(`/message-templates/${id}/preview`, { vars })).data;

/** Variables of a template body: `{{name}}`. Used for the local preview when the server preview is not allowed. */
export const bodyVariables = (body: string): string[] => [
  ...new Set([...body.matchAll(/{{\s*(\w+)\s*}}/g)].map((m) => m[1] as string)),
];
