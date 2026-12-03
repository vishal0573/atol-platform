// Runs before any test module is imported (ConfigModule.forRoot reads process.env at import time).
process.env['NODE_ENV'] = 'test';
process.env['LOG_LEVEL'] = process.env['E2E_LOG'] ?? 'silent';
// many tests sign in from one IP: keep the login throttle out of the way
process.env['THROTTLE_LOGIN_PER_MIN'] = '1000';
