import { Injectable, Logger } from '@nestjs/common';
import { msisdn } from '../messaging/domain/sms';
import { Msg91Client } from '../messaging/providers/msg91.client';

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

/** The OTP dev bypass (a fixed code such as 000000) is honoured only on a developer machine or in the test run. */
export function otpBypassAllowed(nodeEnv: string): boolean {
  return nodeEnv === 'development' || nodeEnv === 'test';
}

/** Sends the OTP through the MSG91 Flow API with the DLT-approved OTP template (code in ##VAR1##). */
export class Msg91SmsSender extends SmsSender {
  constructor(
    private readonly client: Msg91Client,
    private readonly templateId: string,
  ) {
    super();
  }

  async sendOtp(mobile: string, code: string): Promise<void> {
    await this.client.sendFlow({
      templateId: this.templateId,
      mobile: msisdn(mobile),
      vars: { v1: code },
    });
  }
}

export interface SmsSenderEnv {
  NODE_ENV: string;
  SMS_ENABLED: boolean;
  MSG91_BASE_URL: string;
  MSG91_AUTH_KEY?: string;
  MSG91_SENDER_ID?: string;
  MSG91_TEMPLATE_OTP_ID?: string;
  MSG91_HTTP_TIMEOUT_MS: number;
}

/**
 * Picks the OTP channel at boot. MSG91 when SMS_ENABLED and the credentials plus OTP template are set. Otherwise the
 * log-only stub: silent in development and test, a warning in staging and an error in production. The server still
 * starts (staff sign in with passwords; the UAT server runs NODE_ENV=production before SMS is set up), but partner OTP
 * login does not work until SMS is configured (decision D-109).
 */
export function createSmsSender(
  env: SmsSenderEnv,
  log: Pick<Logger, 'warn' | 'error'> = new Logger('SmsSender'),
  http?: ConstructorParameters<typeof Msg91Client>[1],
): SmsSender {
  const client = new Msg91Client(
    {
      baseUrl: env.MSG91_BASE_URL,
      authKey: env.MSG91_AUTH_KEY,
      senderId: env.MSG91_SENDER_ID,
      timeoutMs: env.MSG91_HTTP_TIMEOUT_MS,
    },
    http,
  );
  if (env.SMS_ENABLED && client.configured && env.MSG91_TEMPLATE_OTP_ID) {
    return new Msg91SmsSender(client, env.MSG91_TEMPLATE_OTP_ID);
  }
  const missing =
    'OTP SMS is not configured (needs SMS_ENABLED=true, MSG91_AUTH_KEY, MSG91_SENDER_ID, MSG91_TEMPLATE_OTP_ID)';
  if (env.NODE_ENV === 'production') {
    log.error(`${missing}; partner OTP login does NOT work on this server until it is set`);
  } else if (env.NODE_ENV === 'staging') {
    log.warn(`${missing}; OTPs are NOT delivered on this server`);
  }
  return new StubSmsSender();
}

/**
 * Rebuilds the OTP sender whenever saved integration values change (D-114), so SMS keys entered in Administration >
 * Integrations apply without a restart. `version` is the config overlay version.
 */
export class ReloadingSmsSender extends SmsSender {
  private inner?: SmsSender;
  private builtAt = -1;

  constructor(
    private readonly build: () => SmsSender,
    private readonly version: () => number,
  ) {
    super();
  }

  current(): SmsSender {
    const v = this.version();
    if (!this.inner || v !== this.builtAt) {
      this.inner = this.build();
      this.builtAt = v;
    }
    return this.inner;
  }

  sendOtp(mobile: string, code: string, purpose?: 'LOGIN' | 'PASSWORD_RESET'): Promise<void> {
    return this.current().sendOtp(mobile, code, purpose);
  }
}
