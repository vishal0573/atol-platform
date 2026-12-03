// Import FIRST in the legacy e2e spec: ConfigModule reads process.env when AppModule is imported.
import { createHash, randomBytes } from 'node:crypto';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const sfx = randomBytes(3).toString('hex');
export const LG = {
  sfx,
  key: `e2e-legacy-key-${sfx}-${randomBytes(8).toString('hex')}`,
  outKey: `e2e-out-${sfx}`,
  exchange: join(tmpdir(), `atol-legacy-${sfx}`),
  fakePort: 46500 + Math.floor(Math.random() * 500),
};

process.env['LEGACY_MODE'] = 'api';
process.env['LEGACY_API_KEY_HASH'] = createHash('sha256').update(LG.key).digest('hex');
process.env['LEGACY_BASE_URL'] = `http://127.0.0.1:${LG.fakePort}`;
process.env['LEGACY_OUTBOUND_KEY'] = LG.outKey;
process.env['LEGACY_EXCHANGE_DIR'] = LG.exchange;
process.env['LEGACY_RATE_LIMIT_PER_MIN'] = '30';
