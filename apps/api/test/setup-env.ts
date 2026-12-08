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
process.env['THROTTLE_OTP_PER_10MIN'] = '1000';
// queues of the e2e run must not be consumed by a dev API sharing the same Redis
// per test file (setup files run once per file): with --runInBand every suite shares one process, and a job left queued
// by one suite (e.g. a requirement's WhatsApp fan-out) must not be delivered while the next suite counts its sends
process.env['BULL_PREFIX'] = `atol-e2e-${process.pid}-${Math.random().toString(36).slice(2, 10)}`;
process.env['MESSAGING_BACKOFF_MS'] = '300';
// email and AI (Sprint 5): providers are replaced by fakes in the specs; these only open the gates
process.env['AI_ENABLED'] = 'true';
process.env['SECRETS_ENC_KEY'] ??= 'e2e-secret-key-material';
// the suites that switch Phase 2 features on need those phases enabled; the licence-lock specs set it back to 1
process.env['LICENSED_PHASES'] = '1,2,3';
