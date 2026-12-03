/** Port for the WhatsApp/notifications module: confirmation to the vendor after assisted entry (M06 US-11). */
export const QUOTE_NOTIFIER = Symbol('QUOTE_NOTIFIER');

export interface AssistedQuoteEvent {
  quoteId: string;
  vendorId: string;
  requirementKind: 'enquiry' | 'placement';
  requirementId: string;
  requirementNumber: string;
  /** Total rate in paise (both parts). */
  ratePaise: number;
  qty: number;
  enteredByUserId: string | null;
}

export interface QuoteNotifier {
  /** Queue "ATOL recorded your rate ..." (Utility template) unless the setting is off or the vendor opted out. */
  assistedRecorded(e: AssistedQuoteEvent): Promise<void>;
}
