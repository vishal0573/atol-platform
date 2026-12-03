import { Injectable, Logger } from '@nestjs/common';

/** Port for the OTP SMS/WhatsApp channel. The real MSG91 / WhatsApp adapters replace the stub later. */
export abstract class SmsSender {
  abstract sendOtp(mobile: string, code: string): Promise<void>;
}

@Injectable()
export class StubSmsSender extends SmsSender {
  private readonly logger = new Logger('SmsStub');

  async sendOtp(mobile: string, _code: string): Promise<void> {
    // The code is intentionally NOT logged. Local testing uses OTP_DEV_BYPASS.
    this.logger.debug(`OTP SMS stub: would send an OTP to ***${mobile.slice(-4)}`);
  }
}
