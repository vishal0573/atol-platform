/** WhatsApp / SMS consent (ATOL-301): opted in, and not opted out since. */
export const hasConsent = (c: { waOptInAt: Date | null; waOptOutAt: Date | null }): boolean =>
  c.waOptInAt !== null && (c.waOptOutAt === null || c.waOptOutAt.getTime() < c.waOptInAt.getTime());
