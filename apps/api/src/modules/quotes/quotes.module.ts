import { Module, OnModuleInit } from '@nestjs/common';
import { ApprovalCoreModule } from '../approvals/approval-core.module';
import { SettingsService } from '../config/settings.service';
import { EnquiriesModule } from '../enquiries/enquiries.module';
import { ImportsModule } from '../imports/imports.module';
import { PlacementsModule } from '../placements/placements.module';
import { RatesModule } from '../rates/rates.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { QuoteContext } from './quote-context';
import { QuoteReadService } from './quote-read.service';
import {
  EnquiryQuotesController,
  PlacementQuotesController,
  QuotesController,
  VendorQuotesController,
} from './quotes.controller';
import { quoteImportBridge } from './quotes.importer';
import { QuotesService } from './quotes.service';

/** M06 quotation collection: submit/revise/withdraw, assisted entry, Excel import, comparison grid, select. */
@Module({
  imports: [
    ApprovalCoreModule,
    RequirementsModule,
    PlacementsModule,
    EnquiriesModule,
    RatesModule,
    ImportsModule,
  ],
  controllers: [
    VendorQuotesController,
    QuotesController,
    EnquiryQuotesController,
    PlacementQuotesController,
  ],
  providers: [QuoteContext, QuotesService, QuoteReadService],
  exports: [QuotesService],
})
export class QuotesModule implements OnModuleInit {
  constructor(
    private readonly quotes: QuotesService,
    private readonly settings: SettingsService,
  ) {}

  onModuleInit(): void {
    quoteImportBridge.service = this.quotes;
    quoteImportBridge.settings = this.settings;
  }
}
