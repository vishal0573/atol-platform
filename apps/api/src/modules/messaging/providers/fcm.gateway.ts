import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging, type Messaging, type TokenMessage } from 'firebase-admin/messaging';
import type { Env } from '../../../config/env.schema';
import { ProviderError } from '../messaging.types';

const APP_NAME = 'atol-fcm';

/**
 * The only place that touches `firebase-admin`. The SDK is initialised on the first send, never at start-up, so an
 * environment without Firebase (PUSH_ENABLED=false, tests, CI) never reads the credential file. The service account
 * JSON comes from FIREBASE_SERVICE_ACCOUNT_JSON (pasted in admin, D-114) or the FIREBASE_SERVICE_ACCOUNT_PATH file and
 * is never logged.
 */
@Injectable()
export class FcmGateway {
  private client?: Messaging;
  /** Credential the client was built with; a new value saved in admin (D-114) rebuilds the Firebase app. */
  private builtWith?: string;

  constructor(private readonly config: ConfigService<Env, true>) {}

  /** Sends one message to one device token; resolves with the FCM message name. */
  send(message: TokenMessage): Promise<string> {
    return this.messaging().send(message);
  }

  private messaging(): Messaging {
    const inline = this.config.get('FIREBASE_SERVICE_ACCOUNT_JSON', { infer: true });
    const path = this.config.get('FIREBASE_SERVICE_ACCOUNT_PATH', { infer: true });
    const source = inline ? `json:${inline}` : path ? `path:${path}` : '';
    if (this.client && this.builtWith === source) return this.client;
    if (!source)
      throw new ProviderError(
        'PROVIDER_NOT_CONFIGURED',
        'Firebase service account is not set',
        false,
      );
    let credential: ReturnType<typeof cert>;
    try {
      const json = inline ?? readFileSync(path as string, 'utf8');
      credential = cert(JSON.parse(json) as Record<string, string>);
    } catch {
      // The message never includes the credential content.
      throw new ProviderError(
        'PROVIDER_NOT_CONFIGURED',
        'Firebase service account is missing or invalid',
        false,
      );
    }
    // one Firebase app per credential: a changed key gets a fresh app (rare; the old one is simply unused)
    const name = `${APP_NAME}-${createHash('sha256').update(source).digest('hex').slice(0, 12)}`;
    const app: App = getApps().find((a) => a.name === name) ?? initializeApp({ credential }, name);
    this.client = getMessaging(app);
    this.builtWith = source;
    return this.client;
  }
}
