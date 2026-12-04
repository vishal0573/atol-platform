// Import FIRST in the metrics e2e spec: ConfigModule reads process.env when AppModule is imported.
export const METRICS_TEST_TOKEN = 'e2e-metrics-token-0123456789abcdef0123456789';
process.env['METRICS_ENABLED'] = 'true';
process.env['METRICS_TOKEN'] = METRICS_TEST_TOKEN;
process.env['GIT_SHA'] = 'e2esha1';
process.env['BUILD_TIME'] = '2026-01-02T03:04:05Z';
