import type { ExecutionContext } from '@nestjs/common';
import type { ConfigService } from '@nestjs/config';
import { AppException } from '../common/exceptions/app.exception';
import type { Env } from '../config/env.schema';
import { routeLabel } from './http-metrics.middleware';
import { MetricsTokenGuard } from './metrics-token.guard';

const guard = (cfg: Partial<Record<'METRICS_ENABLED' | 'METRICS_TOKEN', unknown>>) =>
  new MetricsTokenGuard({ get: (k: string) => cfg[k as 'METRICS_TOKEN'] } as ConfigService<
    Env,
    true
  >);
const ctx = (authorization?: string) =>
  ({
    switchToHttp: () => ({ getRequest: () => ({ headers: { authorization } }) }),
  }) as unknown as ExecutionContext;
const TOKEN = 't'.repeat(40);

describe('MetricsTokenGuard', () => {
  it('lets the right bearer token through', () => {
    expect(
      guard({ METRICS_ENABLED: true, METRICS_TOKEN: TOKEN }).canActivate(ctx(`Bearer ${TOKEN}`)),
    ).toBe(true);
  });

  it('refuses a missing, wrong or non-bearer credential', () => {
    const g = guard({ METRICS_ENABLED: true, METRICS_TOKEN: TOKEN });
    for (const h of [undefined, '', 'Bearer', 'Bearer nope', `Basic ${TOKEN}`, TOKEN]) {
      expect(() => g.canActivate(ctx(h))).toThrow(AppException);
    }
  });

  it('fails closed when no token is configured, even for an empty bearer', () => {
    const g = guard({ METRICS_ENABLED: true });
    expect(() => g.canActivate(ctx('Bearer x'))).toThrow(AppException);
  });

  it('answers 404 when metrics are disabled', () => {
    expect(() =>
      guard({ METRICS_ENABLED: false, METRICS_TOKEN: TOKEN }).canActivate(ctx(`Bearer ${TOKEN}`)),
    ).toThrow(/Not Found/);
  });
});

describe('routeLabel', () => {
  it('uses the route template, never the raw URL', () => {
    expect(routeLabel({ baseUrl: '', route: { path: '/api/v1/vendors/:id' } } as never)).toBe(
      '/api/v1/vendors/:id',
    );
  });
  it('labels requests that matched no route as unmatched', () => {
    expect(routeLabel({ baseUrl: '', route: undefined } as never)).toBe('unmatched');
  });
});
