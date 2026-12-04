import type { AuthUser } from '../../common/auth-user';
import { DASHBOARD_CACHE_TTL_SEC, dashboardCacheKey } from './dashboard-cache';
import { DashboardsService } from './dashboards.service';

const user = (over: Partial<AuthUser> = {}): AuthUser => ({
  id: 'u1',
  type: 'STAFF',
  employeeId: 'e1',
  deviceId: 'd',
  roles: ['BRANCH_MANAGER'],
  permissions: new Set(['dashboards.view', 'analytics.funnels']),
  fieldGroups: new Set(['margin']),
  language: 'en',
  scope: {
    scope: 'BRANCH',
    company: false,
    zoneIds: [],
    regionIds: [],
    branchIds: ['b1', 'b2'],
  },
  ...over,
});

const NOW = new Date('2026-12-04T05:00:00Z');

describe('dashboardCacheKey', () => {
  const key = (u: AuthUser, kind = 'branch', q: Record<string, unknown> = {}) =>
    dashboardCacheKey(u, kind, q, NOW);

  it('is stable for the same caller and request, whatever the order of ids, permissions and query keys', () => {
    const a = user();
    const b = user({
      permissions: new Set(['analytics.funnels', 'dashboards.view']),
      scope: { ...a.scope, branchIds: ['b2', 'b1'] },
    });
    expect(key(a, 'branch', { from: '2026-12-01', period: 'mtd' })).toBe(
      key(b, 'branch', { period: 'mtd', from: '2026-12-01', to: undefined }),
    );
  });

  it('starts with the user id', () => {
    expect(key(user())).toMatch(/^dash:v1:u1:[0-9a-f]{32}$/);
  });

  it.each([
    ['another user', user({ id: 'u2' })],
    ['a different branch scope', user({ scope: { ...user().scope, branchIds: ['b1'] } })],
    ['company scope', user({ scope: { ...user().scope, company: true, scope: 'COMPANY' } })],
    ['a lost permission', user({ permissions: new Set(['dashboards.view']) })],
    ['a lost confidential field group', user({ fieldGroups: new Set() })],
    ['another role set', user({ roles: ['MD'] })],
    ['another language', user({ language: 'hi' })],
  ])('differs for %s', (_label, other) => {
    expect(key(other)).not.toBe(key(user()));
  });

  it('differs per dashboard kind, filter and IST day', () => {
    expect(key(user(), 'md')).not.toBe(key(user(), 'branch'));
    expect(key(user(), 'branch', { branchId: 'b1' })).not.toBe(key(user(), 'branch', {}));
    expect(dashboardCacheKey(user(), 'branch', {}, new Date('2026-12-05T05:00:00Z'))).not.toBe(
      key(user()),
    );
  });
});

describe('DashboardsService.get cache', () => {
  const build = (env: string, cached: string | null) => {
    const redis = {
      cache: { get: jest.fn().mockResolvedValue(cached), set: jest.fn().mockResolvedValue('OK') },
    };
    const config = { get: jest.fn().mockReturnValue(env) };
    const svc = new DashboardsService(
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      redis as never,
      config as never,
    );
    const compute = jest.spyOn(svc, 'compute').mockResolvedValue({ kind: 'branch' } as never);
    return { svc, redis, compute };
  };

  it('computes on a miss and stores the body for the TTL', async () => {
    const { svc, redis, compute } = build('production', null);
    await expect(svc.get(user(), 'branch', {})).resolves.toEqual({ kind: 'branch' });
    expect(compute).toHaveBeenCalledTimes(1);
    const [key, body, ex, ttl] = redis.cache.set.mock.calls[0] as unknown[];
    expect(key).toMatch(/^dash:v1:u1:/);
    expect(body).toBe('{"kind":"branch"}');
    expect([ex, ttl]).toEqual(['EX', DASHBOARD_CACHE_TTL_SEC]);
  });

  it('serves a hit without computing', async () => {
    const { svc, compute } = build('production', '{"kind":"cached"}');
    await expect(svc.get(user(), 'branch', {})).resolves.toEqual({ kind: 'cached' });
    expect(compute).not.toHaveBeenCalled();
  });

  it('shares one computation between simultaneous misses', async () => {
    const { svc, compute } = build('production', null);
    await Promise.all([svc.get(user(), 'branch', {}), svc.get(user(), 'branch', {})]);
    expect(compute).toHaveBeenCalledTimes(1);
  });

  it('does not cache under NODE_ENV=test', async () => {
    const { svc, redis, compute } = build('test', null);
    await svc.get(user(), 'branch', {});
    expect(compute).toHaveBeenCalledTimes(1);
    expect(redis.cache.get).not.toHaveBeenCalled();
  });

  it('refuses partner accounts before touching the cache', async () => {
    const { svc, redis } = build('production', null);
    await expect(svc.get(user({ type: 'VENDOR' }), 'branch', {})).rejects.toBeDefined();
    expect(redis.cache.get).not.toHaveBeenCalled();
  });
});
