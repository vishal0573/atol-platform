import { Module } from '@nestjs/common';
import { AiCoreModule } from '../ai/ai-core.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { QuotesModule } from '../quotes/quotes.module';
import { RatesModule } from '../rates/rates.module';
import { WhatsAppModule } from '../whatsapp/whatsapp.module';
import { RateReadingController } from './rate-reading.controller';
import { RateReadingService } from './rate-reading.service';

/** WhatsApp rate reading (ATOL-620): replies become DRAFT quotes that a person confirms; outliers are flagged. */
@Module({
  imports: [AiCoreModule, NotificationsModule, QuotesModule, RatesModule, WhatsAppModule],
  controllers: [RateReadingController],
  providers: [RateReadingService],
  exports: [RateReadingService],
})
export class RateReadingModule {}
