import { Global, Module } from '@nestjs/common';
import { MessagingModule } from '../messaging/messaging.module';
import { QUOTE_NOTIFIER } from '../quotes/quote-notifier';
import { WhatsAppQuoteNotifier } from './quote-notifier.service';

/**
 * Global binding for the quotes module's optional `QUOTE_NOTIFIER` port (vendor confirmation after assisted entry).
 * Separate from `WhatsAppModule` so QuotesModule and WhatsAppModule never import each other.
 */
@Global()
@Module({
  imports: [MessagingModule],
  providers: [
    WhatsAppQuoteNotifier,
    { provide: QUOTE_NOTIFIER, useExisting: WhatsAppQuoteNotifier },
  ],
  exports: [QUOTE_NOTIFIER],
})
export class QuoteNotifierModule {}
