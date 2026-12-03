import { AppException } from '../../common/exceptions/app.exception';
import type { AiFailReason } from './ai.types';

/** Maps a gateway failure to the stable API error (the client shows the manual path, never a stack). */
export function aiException(reason: AiFailReason): AppException {
  switch (reason) {
    case 'BUDGET':
      return new AppException('AI_BUDGET_EXHAUSTED');
    case 'DISABLED':
      return new AppException('AI_DISABLED');
    case 'NO_CONSENT':
      return new AppException('AI_NOT_CONSENTED');
    case 'INVALID_OUTPUT':
      return new AppException('AI_OUTPUT_INVALID');
    default:
      return new AppException('PROVIDER_UNAVAILABLE');
  }
}
