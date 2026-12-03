import { Injectable } from '@nestjs/common';
import {
  MessageProvider,
  ProviderError,
  ProviderMessage,
  ProviderResult,
} from '../messaging.types';

export { SmsProvider } from './sms.provider';

/** FCM push (ATOL-321 follow-up, needs Firebase service account). Selected by PUSH_ENABLED=true; off by default. */
@Injectable()
export class FcmProvider implements MessageProvider {
  readonly name = 'fcm';
  send(_m: ProviderMessage): Promise<ProviderResult> {
    return Promise.reject(
      new ProviderError('PROVIDER_NOT_CONFIGURED', 'FCM provider is not implemented yet', false),
    );
  }
}
