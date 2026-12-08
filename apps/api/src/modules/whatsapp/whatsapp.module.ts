import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QueueModule } from '../../common/queue/queue.module';
import { MessagingModule } from '../messaging/messaging.module';
import { QuotesModule } from '../quotes/quotes.module';
import { QuotesService } from '../quotes/quotes.service';
import { QuoteNotifierModule } from './quote-notifier.module';
import { QUOTE_CHANNEL_SUBMITTER } from './quote-submitter.port';
import { WhatsAppCoreModule } from './core/whatsapp-core.module';
import {
  MessagesController,
  TemplatesController,
  WhatsAppAdminController,
} from './comms.controller';
import { CostService } from './cost.service';
import { FlowsService } from './flows.service';
import { OrgModule } from '../org/org.module';
import { InboundHandler } from './inbound.handler';
import {
  InboxController,
  QuickRepliesController,
  WaInboxSupportController,
} from './inbox.controller';
import { InboxService } from './inbox.service';
import { MessageLogService } from './message-log.service';
import { QualityService } from './quality.service';
import { QuickRepliesService } from './quick-replies.service';
import { StatusHandler } from './status.handler';
import { SystemEventsHandler } from './system-events.handler';
import { TemplatesService } from './templates.service';
import { WebhookAdminService } from './webhook-admin.service';
import { WebhookIngestService } from './webhook-ingest.service';
import { WebhookProcessor } from './webhook.processor';
import { WebhooksController } from './webhooks.controller';
import { WEBHOOKS_QUEUE } from './whatsapp.constants';

/**
 * M17 WhatsApp centre + M08 delivery / cost log. Sending lives in `WhatsAppCoreModule` (used by messaging); this module
 * adds webhooks (queued), the Flows endpoint, the shared inbox, templates, quick replies, cost and quality.
 */
@Module({
  imports: [
    QueueModule,
    BullModule.registerQueue({ name: WEBHOOKS_QUEUE }),
    MessagingModule,
    OrgModule,
    WhatsAppCoreModule,
    QuotesModule,
    QuoteNotifierModule,
  ],
  controllers: [
    WebhooksController,
    InboxController,
    WaInboxSupportController,
    QuickRepliesController,
    TemplatesController,
    MessagesController,
    WhatsAppAdminController,
  ],
  providers: [
    WebhookIngestService,
    WebhookProcessor,
    WebhookAdminService,
    StatusHandler,
    InboundHandler,
    SystemEventsHandler,
    QualityService,
    CostService,
    FlowsService,
    InboxService,
    QuickRepliesService,
    TemplatesService,
    MessageLogService,
    // one-tap quote and bare-rate replies go through QuotesService.submitFromChannel
    { provide: QUOTE_CHANNEL_SUBMITTER, useExisting: QuotesService },
  ],
  exports: [InboxService, CostService, InboundHandler],
})
export class WhatsAppModule {}
