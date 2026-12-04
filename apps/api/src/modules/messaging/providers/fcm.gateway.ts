import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { readFileSync } from 'node:fs';
import { cert, getApps, initializeApp, type App } from 'firebase-admin/app';
import { getMessaging, type Messaging, type TokenMessage } from 'firebase-admin/messaging';
import type { Env } from '../../../config/env.schema';
import { ProviderError } from '../messaging.types';

const APP_NAME = 'atol-fcm';

/**
 * The only place that touches `firebase-admin`. The SDK is initialised on the first send, never at start-up, so an
 * environment without Firebase (PUSH_ENABLED=false, tests, CI) never reads the credential file. The service account
 * JSON comes from FIREBASE_SERVICE_ACCOUNT_PATH and is never logged.
 */
@Injectable()
export class FcmGateway {
  private client?: Messaging;

  constructor(private readonly config: ConfigService<Env, true>) {}

  /** Sends one message to one device token; resolves with the FCM message name. */
  send(message: TokenMessage): Promise<string> {
    return this.messaging().send(message);
  }

  private messaging(): Messaging {
    if (this.client) return this.client;
    const path = this.config.get('FIREBASE_SERVICE_ACCOUNT_PATH', { infer: true });
    if (!path)
      throw new ProviderError(
        'PROVIDER_NOT_CONFIGURED',
        'FIREBASE_SERVICE_ACCOUNT_PATH is not set',
        false,
      );
    let app: App | undefined = getApps().find((a) => a.name === APP_NAME);
    if (!app) {
      let credential: ReturnType<typeof cert>;
      try {
        credential = cert(JSON.parse(readFileSync(path, 'utf8')) as Record<string, string>);
      } catch {
        // The message never includes the file content.
        throw new ProviderError(
          'PROVIDER_NOT_CONFIGURED',
          'Firebase service account file is missing or invalid',
          false,
        );
      }
      app = initializeApp({ credential }, APP_NAME);
    }
    this.client = getMessaging(app);
    return this.client;
  }
}
