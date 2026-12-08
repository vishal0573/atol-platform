import { Injectable, Logger } from '@nestjs/common';

/** Port for the OTP SMS/WhatsApp channel. The real MSG91 / WhatsApp adapters replace the stub later. */
export abstract class SmsSender {
  abstract sendOtp(
    mobile: string,
    code: string,
    purpose?: 'LOGIN' | 'PASSWORD_RESET',
  ): Promise<void>;
}

@Injectable()
export class StubSmsSender extends SmsSender {
  private readonly logger = new Logger('SmsStub');

  async sendOtp(mobile: string, _code: string, purpose = 'LOGIN'): Promise<void> {
    // The code is intentionally NOT logged. Local testing uses OTP_DEV_BYPASS.
    this.logger.debug(`OTP SMS stub: would send a ${purpose} OTP to ***${mobile.slice(-4)}`);
  }
}

const dispatchLogger = new Logger('OtpDispatch');

/**
 * Hands an OTP to the channel without making the caller wait for it (D-102). The request answers in the same time
 * whether or not the identifier matched an account, so a slow provider cannot be used to tell which accounts exist.
 * A failed send is logged (number masked, code never logged); the user asks again, within the hourly limit. The code
 * is never written to a queue or any other store.
 */
export function dispatchOtp(
  sms: SmsSender,
  mobile: string,
  code: string,
  purpose: 'LOGIN' | 'PASSWORD_RESET' = 'LOGIN',
): void {
  void Promise.resolve()
    .then(() => sms.sendOtp(mobile, code, purpose))
    .catch((e: unknown) => {
      dispatchLogger.warn(
        `${purpose} OTP could not be sent to ***${mobile.slice(-4)}: ${e instanceof Error ? e.name : 'error'}`,
      );
    });
}
