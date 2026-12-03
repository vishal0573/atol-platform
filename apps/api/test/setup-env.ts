// Runs before any test module is imported (ConfigModule.forRoot reads process.env at import time).
import { resolveE2eUrls } from './e2e-db';

const urls = resolveE2eUrls();
// e2e never touches the dev database: always the isolated atol_e2e (see global-setup.ts)
process.env['DATABASE_URL'] = urls.e2e;
if (urls.ro) process.env['DATABASE_URL_RO'] = urls.ro;
process.env['NODE_ENV'] = 'test';
process.env['LOG_LEVEL'] = process.env['E2E_LOG'] ?? 'silent';
// many tests sign in from one IP: keep the login throttle out of the way
process.env['THROTTLE_LOGIN_PER_MIN'] = '1000';
// queues of the e2e run must not be consumed by a dev API sharing the same Redis
process.env['BULL_PREFIX'] = `atol-e2e-${process.pid}`; // per jest process: concurrent e2e runs share Redis
process.env['MESSAGING_BACKOFF_MS'] = '300';
// email and AI (Sprint 5): providers are replaced by fakes in the specs; these only open the gates
process.env['AI_ENABLED'] = 'true';
process.env['SECRETS_ENC_KEY'] ??= 'e2e-secret-key-material';
