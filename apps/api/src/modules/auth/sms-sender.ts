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
