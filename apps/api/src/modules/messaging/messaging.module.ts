import { BullModule } from '@nestjs/bullmq';
import { Module } from '@nestjs/common';
import { QueueModule } from '../../common/queue/queue.module';
import { MessagingService } from './messaging.service';
import { MessagingWorker } from './messaging.worker';
import { MESSAGING_QUEUE } from './messaging.types';
import { LogProvider } from './providers/log.provider';
import { ProviderRegistry } from './providers/provider.registry';
import { FcmProvider, SmsProvider, WhatsAppProvider } from './providers/stub.providers';

/** M08 outbound messaging. Import this module to inject `MessagingService`. */
@Module({
  imports: [QueueModule, BullModule.registerQueue({ name: MESSAGING_QUEUE })],
  providers: [
    MessagingService,
    MessagingWorker,
    ProviderRegistry,
    LogProvider,
    FcmProvider,
    WhatsAppProvider,
    SmsProvider,
  ],
  exports: [MessagingService],
})
export class MessagingModule {}
