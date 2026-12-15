import { Logger, Provider } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createTransport, type Transporter } from 'nodemailer';
import type { Env } from '../../config/env.schema';

export interface ReportMail {
  to: string;
  subject: string;
  text: string;
  attachments?: { filename: string; content: Buffer }[];
}

/** Outbound mail for scheduled reports. The default sends through the system SMTP; tests replace it with a recorder. */
export interface ReportMailer {
  /** false when no system SMTP is configured: recipients are then recorded as skipped (NO_SMTP). */
  readonly enabled: boolean;
  send(mail: ReportMail): Promise<void>;
}

export const REPORT_MAILER = Symbol('REPORT_MAILER');

export const reportMailerProvider: Provider = {
  provide: REPORT_MAILER,
  inject: [ConfigService],
  useFactory: (config: ConfigService<Env, true>): ReportMailer => {
    const log = new Logger('ReportMailer');
    if (!config.get('SYSTEM_SMTP_URL', { infer: true }))
      log.warn('SYSTEM_SMTP_URL is empty: scheduled reports are generated but not emailed');
    // The SMTP settings are read at each send, so a value saved in Administration > Integrations applies (D-114).
    let cached: { url: string; transport: Transporter } | null = null;
    const transport = (): Transporter | null => {
      const url = config.get('SYSTEM_SMTP_URL', { infer: true });
      if (!url) return null;
      if (cached?.url !== url) {
        cached?.transport.close();
        cached = { url, transport: createTransport(url) };
      }
      return cached.transport;
    };
    return {
      get enabled() {
        return !!config.get('SYSTEM_SMTP_URL', { infer: true });
      },
      async send(mail) {
        const t = transport();
        if (!t) throw new Error('NO_SMTP');
        await t.sendMail({ from: config.get('SYSTEM_MAIL_FROM', { infer: true }), ...mail });
      },
    };
  },
};
