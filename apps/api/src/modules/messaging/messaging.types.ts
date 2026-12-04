import type { Language } from '@prisma/client';

export const MESSAGING_QUEUE = 'messaging';
export const SEND_JOB = 'send';

/** Send priorities of a requirement fan-out (D-LT-9): first wave jumps the long tail of older fan-outs. */
export const FIRST_WAVE_PRIORITY = 1;
export const TAIL_PRIORITY = 10;

/** Channels the queue sends on (ATOL-321). */
export type MessageChannel = 'PUSH' | 'WHATSAPP' | 'SMS';

export interface MessageRecipient {
  /** Partner contact (WhatsApp / SMS need their recorded consent). */
  vendorContactId?: string;
  /** Staff member. */
  employeeId?: string;
  /** Explicit address (mobile, device token ref); derived from the recipient when omitted. */
  address?: string;
}

export interface EnqueueMessageInput {
  channel: MessageChannel;
  /** Same key = same message: a repeat returns the existing message and never sends twice. */
  idempotencyKey: string;
  recipient: MessageRecipient;
  /** message_templates.code (approved WhatsApp template / push template); resolved by code + language. */
  templateCode?: string;
  language?: Language;
  /** Template variables / push title+body+data. Never put secrets here (it is stored). */
  payload?: Record<string, unknown>;
  entityType?: string;
  entityId?: string;
  /** Branch the cost is charged to; derived from the entity or recipient when omitted. */
  branchId?: string;
  delayMs?: number;
  /**
   * BullMQ send priority, 1 (first) to 2,097,152; lower goes first. Omitted = ahead of every prioritised job, which is
   * where one-off messages (OTP, replies) belong. Requirement fan-outs use `FIRST_WAVE_PRIORITY` / `TAIL_PRIORITY`.
   */
  priority?: number;
  createdBy?: string;
}

export interface EnqueueResult {
  messageId: string;
  status: 'QUEUED' | 'SENT' | 'DELIVERED' | 'READ' | 'FAILED' | 'SUPPRESSED';
  /** true when `idempotencyKey` already existed. */
  duplicate: boolean;
}

export interface ProviderMessage {
  id: string;
  channel: MessageChannel;
  address: string;
  language: Language;
  templateCode?: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
}

export interface ProviderResult {
  providerMsgId: string;
  costPaise?: number;
  /** Known at send time only for free session messages (`service`, not billable); template cost arrives by webhook. */
  costCategory?: string;
  billable?: boolean;
  /** Template actually used when the requested language fell back (logged on the message payload). */
  languageUsed?: string;
}

export interface MessageProvider {
  readonly name: string;
  send(message: ProviderMessage): Promise<ProviderResult>;
}

/** Thrown by providers. `retryable: false` (4xx, invalid number, template paused) fails the message at once. */
export class ProviderError extends Error {
  constructor(
    readonly code: string,
    message: string,
    readonly retryable: boolean,
  ) {
    super(message);
    this.name = 'ProviderError';
  }
}
