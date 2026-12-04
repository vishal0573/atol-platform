import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../../config/env.schema';
import type { MessageChannel, MessageProvider } from '../messaging.types';
import { LogProvider } from './log.provider';
import { WhatsAppProvider } from '../../whatsapp/core/whatsapp.provider';
import { FcmProvider } from './fcm.provider';
import { SmsProvider } from './sms.provider';

/** Picks the provider per channel from env flags; every flag defaults to off, which means the LogProvider. */
@Injectable()
export class ProviderRegistry {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly log: LogProvider,
    private readonly fcm: FcmProvider,
    private readonly whatsapp: WhatsAppProvider,
    private readonly sms: SmsProvider,
  ) {}

  for(channel: MessageChannel): MessageProvider {
    switch (channel) {
      case 'PUSH':
        return this.config.get('PUSH_ENABLED', { infer: true }) ? this.fcm : this.log;
      case 'WHATSAPP':
        return this.config.get('WHATSAPP_ENABLED', { infer: true }) ? this.whatsapp : this.log;
      case 'SMS':
        return this.config.get('SMS_ENABLED', { infer: true }) ? this.sms : this.log;
    }
  }
}
