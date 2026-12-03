import { Injectable } from '@nestjs/common';
import {
  MessageProvider,
  ProviderError,
  ProviderMessage,
  ProviderResult,
} from '../messaging.types';

const notConfigured = (what: string): never => {
  throw new ProviderError(
    'PROVIDER_NOT_CONFIGURED',
    `${what} provider is not implemented yet`,
    false,
  );
};

/** FCM push (ATOL-321 follow-up, needs Firebase service account). Selected by PUSH_ENABLED=true; off by default. */
@Injectable()
export class FcmProvider implements MessageProvider {
  readonly name = 'fcm';
  send(_m: ProviderMessage): Promise<ProviderResult> {
    return Promise.resolve(notConfigured('FCM'));
  }
}

/** WhatsApp Cloud API (ATOL-326, needs WABA credentials and approved templates). Selected by WHATSAPP_ENABLED=true. */
@Injectable()
export class WhatsAppProvider implements MessageProvider {
  readonly name = 'whatsapp';
  send(_m: ProviderMessage): Promise<ProviderResult> {
    return Promise.resolve(notConfigured('WhatsApp'));
  }
}

/** MSG91 SMS (Phase 2). Selected by SMS_ENABLED=true. */
@Injectable()
export class SmsProvider implements MessageProvider {
  readonly name = 'sms';
  send(_m: ProviderMessage): Promise<ProviderResult> {
    return Promise.resolve(notConfigured('SMS'));
  }
}
