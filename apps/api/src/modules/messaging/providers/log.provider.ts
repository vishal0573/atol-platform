import { Injectable, Logger } from '@nestjs/common';
import type { MessageProvider, ProviderMessage, ProviderResult } from '../messaging.types';

/**
 * Dev provider: nothing leaves the building. The `messages` row (status, attempts, payload) is the record;
 * this adds a log line and a synthetic provider id.
 */
@Injectable()
export class LogProvider implements MessageProvider {
  readonly name = 'log';
  private readonly logger = new Logger('LogProvider');

  send(m: ProviderMessage): Promise<ProviderResult> {
    this.logger.log(`[${m.channel}] -> ${m.address} template=${m.templateCode ?? '-'} id=${m.id}`);
    return Promise.resolve({ providerMsgId: `log_${m.id}` });
  }
}
