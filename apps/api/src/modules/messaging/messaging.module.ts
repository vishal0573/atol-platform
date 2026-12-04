import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QueueModule } from '../../common/queue/queue.module';
import { WhatsAppCoreModule } from '../whatsapp/core/whatsapp-core.module';
import { MessagingService } from './messaging.service';
import { MessagingWorker } from './messaging.worker';
import { MESSAGING_QUEUE } from './messaging.types';
import { LogProvider } from './providers/log.provider';
import { ProviderRegistry } from './providers/provider.registry';
import { FcmProvider, SmsProvider } from './providers/stub.providers';
import { PushFallbackService } from './push-fallback.service';
import { SmsFallbackService } from './sms-fallback.service';
import { SmsWebhookController } from './sms-webhook.controller';

/** M08 outbound messaging. Import this module to inject `MessagingService`. */
@Module({
  imports: [QueueModule, WhatsAppCoreModule, BullModule.registerQueue({ name: MESSAGING_QUEUE })],
  controllers: [SmsWebhookController],
  providers: [
    SmsFallbackService,
    PushFallbackService,
    MessagingService,
    MessagingWorker,
    ProviderRegistry,
    LogProvider,
    FcmProvider,
    SmsProvider,
  ],
  exports: [MessagingService, SmsFallbackService],
})
export class MessagingModule {}
