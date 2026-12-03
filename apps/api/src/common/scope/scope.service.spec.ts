import type { AuthUser } from '../auth-user';
import { AppException } from '../exceptions/app.exception';
import { ScopeService } from './scope.service';

const user = (
  over: Partial<AuthUser['scope']> = {},
  type: AuthUser['type'] = 'STAFF',
): AuthUser => ({
  id: 'u1',
  type,
  employeeId: 'e1',
  deviceId: 'd1',
  roles: ['BRANCH_MANAGER'],
  permissions: new Set(),
  fieldGroups: new Set(),
  language: 'en',
  scope: {
    scope: 'BRANCH',
    company: false,
    zoneIds: [],
    regionIds: [],
    branchIds: ['b1'],
    ...over,
  },
});

describe('ScopeService', () => {
  const prisma = { employee: { findMany: jest.fn() } };
  const redis = {
    cache: { get: jest.fn().mockResolvedValue(null), set: jest.fn().mockResolvedValue('OK') },
  };
  const svc = new ScopeService(prisma as never, redis as never);

  it('ANDs the fragment with the caller where', async () => {
    const where = await svc.scoped(user(), 'Enquiry', { status: 'OPEN' });
    expect(where).toEqual({ AND: [{ status: 'OPEN' }, { branchId: { in: ['b1'] } }] });
  });

  it('returns the caller where untouched for company scope', async () => {
    const where = await svc.scoped(user({ scope: 'COMPANY', company: true }), 'Enquiry', {
      status: 'OPEN',
    });
    expect(where).toEqual({ status: 'OPEN' });
  });

  it('requireVisible -> 404 when the scoped lookup finds nothing (cross-branch by id)', async () => {
    const find = jest.fn().mockResolvedValue(null);
    await expect(svc.requireVisible(user(), 'Enquiry', find, { id: 'x' })).rejects.toMatchObject({
      code: 'NOT_FOUND',
      status: 404,
    });
    expect(find).toHaveBeenCalledWith({ AND: [{ id: 'x' }, { branchId: { in: ['b1'] } }] });
  });

  it('canAccessBranch / assertBranch', () => {
    expect(svc.canAccessBranch(user(), 'b1')).toBe(true);
    expect(svc.canAccessBranch(user(), 'b2')).toBe(false);
    expect(
      svc.canAccessBranch(user({ company: true, scope: 'COMPANY', branchIds: [] }), 'b2'),
    ).toBe(true);
    expect(svc.canAccessBranch(user({}, 'VENDOR'), 'b1')).toBe(false);
    expect(() => svc.assertBranch(user(), 'b2')).toThrow(AppException);
  });

  it('TEAM scope loads the reporting tree (cached) and includes it', async () => {
    prisma.employee.findMany
      .mockResolvedValueOnce([{ id: 'e2' }])
      .mockResolvedValueOnce([{ id: 'e3' }])
      .mockResolvedValueOnce([]);
    const where = await svc.scoped(user({ scope: 'TEAM' }), 'Enquiry');
    expect(where).toEqual({ ownerId: { in: ['e1', 'e2', 'e3'] } });
    expect(redis.cache.set).toHaveBeenCalled();
  });

  it('unregistered model is a programming error', async () => {
    await expect(svc.scoped(user(), 'Nope')).rejects.toThrow(/No scope rule/);
  });
});
