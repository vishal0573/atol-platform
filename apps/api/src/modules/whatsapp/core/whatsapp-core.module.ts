import { Module } from '@nestjs/common';
import { WhatsAppCloudClient } from './whatsapp.client';
import { WhatsAppConfig } from './whatsapp.config';
import { WhatsAppProvider } from './whatsapp.provider';

/** Client + provider only (no controllers, no queues) so the messaging module can use the provider without a cycle. */
@Module({
  providers: [WhatsAppConfig, WhatsAppCloudClient, WhatsAppProvider],
  exports: [WhatsAppConfig, WhatsAppCloudClient, WhatsAppProvider],
})
export class WhatsAppCoreModule {}
