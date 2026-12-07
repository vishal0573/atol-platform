import { AppException } from '../../common/exceptions/app.exception';
import type { AuthUser } from '../../common/auth-user';
import { BlacklistService } from './blacklist.service';

/** Separation of duties at service level: the self check runs before level and writes (M11 US-02). */
describe('BlacklistService decisions', () => {
  const entry = {
    id: 'b1',
    status: 'REQUESTED',
    requestedById: 'emp-cmo',
    effectiveFrom: new Date(Date.now() - 1000),
  };
  const user = (employeeId: string, roles: string[]): AuthUser =>
    ({ id: `u-${employeeId}`, type: 'STAFF', employeeId, roles }) as AuthUser;

  const setup = () => {
    const prisma = {
      approvalRequest: { findFirst: jest.fn().mockResolvedValue({ id: 'ar1' }) },
      employee: {
        findUniqueOrThrow: jest.fn().mockResolvedValue({
          verticalId: 'v1',
          designation: { level: { rank: 3 } },
        }),
      },
      approvalRule: { findFirst: jest.fn().mockResolvedValue(null) },
      $transaction: jest.fn(),
    };
    const scope = { requireVisible: jest.fn().mockResolvedValue(entry) };
    const svc = new BlacklistService(
      prisma as never,
      scope as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
      {} as never,
    );
    return { svc, prisma };
  };

  const code = async (p: Promise<unknown>) => {
    try {
      await p;
    } catch (e) {
      return (e as AppException).code;
    }
    return 'NO_ERROR';
  };

  it('an approver cannot approve their own blacklist request, whatever their level', async () => {
    const { svc, prisma } = setup();
    const res = await code(svc.approve('b1', {}, user('emp-cmo', ['CMO'])));
    expect(res).toBe('SELF_APPROVAL_FORBIDDEN');
    expect(prisma.$transaction).not.toHaveBeenCalled(); // nothing was written
  });

  it('nor reject it', async () => {
    const { svc, prisma } = setup();
    const res = await code(svc.reject('b1', { note: 'x' }, user('emp-cmo', ['CMO'])));
    expect(res).toBe('SELF_APPROVAL_FORBIDDEN');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('another person of enough level passes the check (and reaches the write)', async () => {
    const { svc, prisma } = setup();
    prisma.$transaction.mockRejectedValue(new AppException('VERSION_CONFLICT'));
    const res = await code(svc.approve('b1', {}, user('emp-md', ['MD'])));
    expect(res).toBe('VERSION_CONFLICT');
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });

  it('a lower level is not eligible, a missing employee link is refused', async () => {
    const { svc } = setup();
    expect(await code(svc.approve('b1', {}, user('emp-rm', ['RM'])))).toBe('APPROVER_NOT_ELIGIBLE');
    const noEmployee = { id: 'u', type: 'STAFF', roles: ['MD'] } as AuthUser;
    expect(await code(svc.approve('b1', {}, noEmployee))).toBe('FORBIDDEN');
  });
});
