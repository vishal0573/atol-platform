/** WhatsApp customer-service window: free-form messages are allowed for 24 h after the contact's last inbound message. */
export const WINDOW_MS = 24 * 60 * 60 * 1000;

export interface WindowState {
  open: boolean;
  /** When the window closes (null when the contact never wrote). */
  expiresAt: Date | null;
  remainingMs: number;
}

export function windowState(
  lastInboundAt: Date | null | undefined,
  now: Date = new Date(),
): WindowState {
  if (!lastInboundAt) return { open: false, expiresAt: null, remainingMs: 0 };
  const expiresAt = new Date(lastInboundAt.getTime() + WINDOW_MS);
  const remainingMs = Math.max(0, expiresAt.getTime() - now.getTime());
  return { open: remainingMs > 0, expiresAt, remainingMs };
}

export type ReplyDecision =
  | { mode: 'SESSION_TEXT' }
  | { mode: 'TEMPLATE' }
  | { mode: 'REJECT'; reason: 'WA_WINDOW_CLOSED' | 'EMPTY' | 'TOO_LONG' | 'AMBIGUOUS' };

export const MAX_TEXT_LENGTH = 4096;

/**
 * Staff reply rule (doc 05 section 1.2): free text only inside the window, otherwise an approved template.
 * Exactly one of `text` / `template` must be given.
 */
export function decideReply(input: {
  lastInboundAt: Date | null | undefined;
  now?: Date;
  text?: string;
  template?: string;
}): ReplyDecision {
  const hasText = !!input.text && input.text.trim().length > 0;
  const hasTemplate = !!input.template;
  if (hasText === hasTemplate) return { mode: 'REJECT', reason: hasText ? 'AMBIGUOUS' : 'EMPTY' };
  if (hasTemplate) return { mode: 'TEMPLATE' };
  if ((input.text as string).length > MAX_TEXT_LENGTH)
    return { mode: 'REJECT', reason: 'TOO_LONG' };
  return windowState(input.lastInboundAt, input.now).open
    ? { mode: 'SESSION_TEXT' }
    : { mode: 'REJECT', reason: 'WA_WINDOW_CLOSED' };
}
