/**
 * Notification event types (doc 05 notification catalog). `mutable` = the user may mute it in Profile; critical events
 * (marked C in the catalog) cannot be muted. Other modules pass these as `type` to `NotificationsService.notify`.
 */
export const NOTIFICATION_TYPES = {
  'requirement.posted': { mutable: false },
  'requirement.updated': { mutable: false },
  'requirement.cancelled': { mutable: false },
  'quote.received': { mutable: true },
  'quote.revised': { mutable: true },
  'quote.withdrawn': { mutable: true },
  'quote.not_selected': { mutable: true },
  'quote.selected': { mutable: false },
  'placement.failed': { mutable: false },
  'task.assigned': { mutable: false },
  'task.reassigned': { mutable: true },
  'task.reassign_flagged': { mutable: false },
  'task.ack_overdue': { mutable: false },
  'escalation.raised': { mutable: false },
  'escalation.acknowledged': { mutable: true },
  'approval.requested': { mutable: false },
  'approval.decided': { mutable: false },
  'account.deletion_requested': { mutable: false },
  'wa.message_assigned': { mutable: true },
  'wa.reply_overdue': { mutable: false },
  'wa.template': { mutable: false },
  'wa.quality': { mutable: false },
  'wa.budget': { mutable: false },
  'wa.account': { mutable: false },
  'message.failed': { mutable: false },
  'email.assigned': { mutable: true },
  'email.reminder': { mutable: true },
  'email.reply_overdue': { mutable: false },
  'email.account': { mutable: false },
  'ai.budget': { mutable: false },
  'ai.briefing': { mutable: true },
  'summary.daily': { mutable: true },
  'system.import': { mutable: false },
  'legacy.sync_failed': { mutable: false },
  'analytics.trend': { mutable: true },
  'feedback.low': { mutable: true },
  // Sprint 6
  'announcement.new': { mutable: false },
  'announcement.reminder': { mutable: false },
  'followup.due': { mutable: true },
  'followup.overdue': { mutable: false },
  'doc.expiring': { mutable: true },
  'wa.rate_draft': { mutable: true },
  'maps.alert': { mutable: false },
  'enquiry.duplicate_override': { mutable: true },
  // D-86
  'password.changed': { mutable: false },
} as const;

export type NotificationType = keyof typeof NOTIFICATION_TYPES;

export const isMutableType = (type: string): boolean =>
  (NOTIFICATION_TYPES as Record<string, { mutable: boolean }>)[type]?.mutable === true;
