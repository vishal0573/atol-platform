// Import FIRST in whatsapp e2e specs: ConfigModule reads process.env when AppModule is imported.
import { generateKeyPairSync } from 'node:crypto';

export const WA = {
  appSecret: 'e2e-app-secret',
  verifyToken: 'e2e-verify-token',
  phoneNumberId: 'e2e-phone-id',
  waba: 'e2e-waba',
  fakePort: 45871 + Math.floor(Math.random() * 500),
};
const keys = generateKeyPairSync('rsa', { modulusLength: 2048 });
export const FLOW_PUBLIC_KEY = keys.publicKey;

process.env['WHATSAPP_ENABLED'] = 'true';
process.env['WHATSAPP_APP_SECRET'] = WA.appSecret;
process.env['WHATSAPP_VERIFY_TOKEN'] = WA.verifyToken;
process.env['WHATSAPP_PHONE_NUMBER_ID'] = WA.phoneNumberId;
process.env['WHATSAPP_WABA_ID'] = WA.waba;
process.env['WHATSAPP_ACCESS_TOKEN'] = 'e2e-access-token';
process.env['WHATSAPP_API_BASE_URL'] = `http://127.0.0.1:${WA.fakePort}`;
process.env['WHATSAPP_FLOW_PRIVATE_KEY'] = keys.privateKey
  .export({ type: 'pkcs8', format: 'pem' })
  .toString();
process.env['WEBHOOK_BACKOFF_MS'] = '200';
process.env['WEBHOOK_MAX_ATTEMPTS'] = '3';
