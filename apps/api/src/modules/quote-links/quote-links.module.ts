import { Module } from '@nestjs/common';
import { QuotesModule } from '../quotes/quotes.module';
import { QuoteLinksController } from './quote-links.controller';
import { QuoteLinksService } from './quote-links.service';

/** One-time WhatsApp quote link (ATOL-623): hashed single-use token, expires at the quote deadline, source LINK. */
@Module({
  imports: [QuotesModule],
  controllers: [QuoteLinksController],
  providers: [QuoteLinksService],
  exports: [QuoteLinksService],
})
export class QuoteLinksModule {}
