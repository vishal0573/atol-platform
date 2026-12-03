/**
 * Port to `QuotesService.submitFromChannel` (modules/quotes). Typed structurally so the WhatsApp module compiles and
 * tests without the whole quotes module; `whatsapp.module.ts` binds the real service.
 */
export const QUOTE_CHANNEL_SUBMITTER = Symbol('QUOTE_CHANNEL_SUBMITTER');

export interface ChannelQuoteSubmission {
  vendorId: string;
  placementId?: string;
  enquiryId?: string;
  source: 'WHATSAPP_FLOW' | 'WHATSAPP_REPLY';
  ratePaise: number;
  qtyAvailable?: number;
  availability?: 'NOW' | 'FROM_DATE' | 'NOT_AVAILABLE';
  availableAt?: string | Date;
  remarks?: string;
  clientRequestId?: string;
  confirmedByUserId?: string;
}

export interface ChannelQuoteOutcome {
  quote: { id?: string } & Record<string, unknown>;
  created: boolean;
  revised: boolean;
  warnings: string[];
}

export interface QuoteChannelSubmitter {
  submitFromChannel(input: ChannelQuoteSubmission): Promise<ChannelQuoteOutcome>;
}
