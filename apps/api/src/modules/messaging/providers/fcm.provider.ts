import { Injectable, Logger } from '@nestjs/common';
import type { TokenMessage } from 'firebase-admin/messaging';
import { I18nService } from 'nestjs-i18n';
import { PrismaService } from '../../../common/prisma/prisma.service';
import { langCode } from '../../whatsapp/domain/template-render';
import {
  MessageProvider,
  ProviderError,
  ProviderMessage,
  ProviderResult,
} from '../messaging.types';
import { FcmGateway } from './fcm.gateway';

/** Push texts that exist in `i18n/{en,hi}/push.json`; any other template falls back to the generic text. */
const PUSH_TEXTS: ReadonlySet<string> = new Set([
  'requirement_new',
  'requirement_updated',
  'requirement_cancelled',
  'requirement_extended',
]);

/** FCM errors that mean this token will never work again: the device row is cleaned up. */
const DEAD_TOKEN = new Set([
  'messaging/registration-token-not-registered',
  'messaging/invalid-registration-token',
  'messaging/invalid-argument',
  'messaging/invalid-recipient',
]);
/** Configuration or account problems: retrying cannot help, WhatsApp takes over. */
const PERMANENT = new Set([
  'messaging/third-party-auth-error',
  'messaging/invalid-apns-credentials',
  'messaging/mismatched-credential',
  'messaging/sender-id-mismatch',
  'messaging/invalid-package-name',
  'messaging/payload-size-limit-exceeded',
]);

export interface FcmFailure {
  code: string;
  dead: boolean;
  retryable: boolean;
}

/** Maps an FCM / SDK error to what the queue should do (exported for tests). */
export function classifyFcmError(e: unknown): FcmFailure {
  const code = String((e as { code?: unknown })?.code ?? 'messaging/unknown');
  if (DEAD_TOKEN.has(code)) return { code, dead: true, retryable: false };
  if (PERMANENT.has(code)) return { code, dead: false, retryable: false };
  // internal-error, server-unavailable, quota / rate exceeded, network errors, anything unknown: back off and retry.
  return { code, dead: false, retryable: true };
}

/**
 * FCM push (M08, doc 05 section 7), selected by PUSH_ENABLED=true. The message address is `user:<userId>`; the push goes
 * to every non-revoked device of that user that holds a token. Notification text is resolved here in the recipient's
 * language; the data payload is only the message id and the deep-link target (no rates, client or contact details).
 * Dead tokens are cleared, and a push that reached no device throws, so the message ends FAILED and WhatsApp follows
 * (`PushFallbackService`). Transient errors rethrow retryable and use the queue's exponential backoff.
 */
@Injectable()
export class FcmProvider implements MessageProvider {
  readonly name = 'fcm';
  private readonly logger = new Logger(FcmProvider.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly gateway: FcmGateway,
    private readonly i18n: I18nService,
  ) {}

  async send(m: ProviderMessage): Promise<ProviderResult> {
    const userId = m.address.startsWith('user:') ? m.address.slice(5) : '';
    if (!userId) throw new ProviderError('NO_DEVICE', 'Push address is not a user', false);
    const devices = await this.prisma.device.findMany({
      where: { userId, revokedAt: null, fcmToken: { not: null } },
      select: { id: true, fcmToken: true },
    });
    if (!devices.length) throw new ProviderError('NO_DEVICE', 'No device with a push token', false);

    let sentId: string | undefined;
    let transient: FcmFailure | undefined;
    let permanent: FcmFailure | undefined;
    let dead = 0;
    for (const d of devices) {
      try {
        const id = await this.gateway.send(this.build(m, d.fcmToken as string));
        sentId ??= id;
      } catch (e) {
        if (e instanceof ProviderError) throw e;
        const f = classifyFcmError(e);
        if (f.dead) {
          dead += 1;
          await this.clearToken(d.id, d.fcmToken as string);
        } else if (f.retryable) transient ??= f;
        else permanent ??= f;
        this.logger.warn(`push ${m.id} to device ${d.id}: ${f.code}`);
      }
    }
    if (sentId) return { providerMsgId: sentId.slice(0, 120), costPaise: 0, billable: false };
    if (transient)
      throw new ProviderError(transient.code.slice(0, 40), `FCM error ${transient.code}`, true);
    if (permanent)
      throw new ProviderError(permanent.code.slice(0, 40), `FCM error ${permanent.code}`, false);
    throw new ProviderError('TOKEN_INVALID', `FCM rejected ${dead} device token(s)`, false);
  }

  /** Clears the token only if the device still holds the one that failed (it may have refreshed meanwhile). */
  private async clearToken(deviceId: string, token: string): Promise<void> {
    await this.prisma.device
      .updateMany({ where: { id: deviceId, fcmToken: token }, data: { fcmToken: null } })
      .catch((e: unknown) =>
        this.logger.warn(`could not clear token of ${deviceId}: ${String(e)}`),
      );
  }

  private build(m: ProviderMessage, token: string): TokenMessage {
    const p = m.payload;
    const code = m.templateCode && PUSH_TEXTS.has(m.templateCode) ? m.templateCode : 'generic';
    const lang = langCode(m.language);
    const args = { number: typeof p['number'] === 'string' ? p['number'] : '' };
    const text = (part: 'title' | 'body'): string =>
      this.i18n.translate(`push.${code}.${part}`, { lang, args }) as string;
    const critical = p['priority'] === 'URGENT' || p['priority'] === 'CRITICAL';
    const requirementId = typeof p['requirementId'] === 'string' ? p['requirementId'] : undefined;
    const kind = p['kind'] === 'ENQUIRY' ? 'enquiry' : p['kind'] === 'PLACEMENT' ? 'placement' : '';
    const data: Record<string, string> = { messageId: m.id };
    if (requirementId && kind) {
      data['type'] = 'requirement';
      data['kind'] = kind;
      data['id'] = requirementId;
      data['deepLink'] = `atol://requirement/${requirementId}`;
    }
    return {
      token,
      notification: { title: text('title'), body: text('body') },
      // Values must be strings. Only ids: the app fetches the details itself, signed in.
      data,
      android: {
        priority: 'high',
        ...(requirementId ? { collapseKey: `requirement:${requirementId}` } : {}),
        notification: { channelId: critical ? 'critical' : 'requirements' },
      },
      apns: {
        payload: {
          aps: {
            sound: 'default',
            ...(critical ? { 'interruption-level': 'time-sensitive' } : {}),
          },
        },
      },
    };
  }
}
