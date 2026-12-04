import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { SessionsService } from './sessions.service';

const actor = { id: 'admin-1', roles: ['ADMIN'] } as unknown as AuthUser;

function make(opts: { targetRoles: string[]; otherActiveAdmins: number }) {
  const tx = {
    $executeRaw: jest.fn().mockResolvedValue(1),
    device: { updateMany: jest.fn() },
    refreshToken: { updateMany: jest.fn() },
    user: {
      findUnique: jest.fn().mockResolvedValue({
        id: 'u-2',
        status: 'ACTIVE',
        userRoles: opts.targetRoles.map((code) => ({ role: { code } })),
      }),
      count: jest.fn().mockResolvedValue(opts.otherActiveAdmins),
      update: jest.fn().mockResolvedValue({}),
    },
  };
  const prisma = {
    $transaction: jest.fn((fn: (t: typeof tx) => unknown) => fn(tx)),
    device: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const audit = { record: jest.fn() };
  const access = { invalidate: jest.fn(), markDeviceRevoked: jest.fn() };
  const realtime = { revokeSessions: jest.fn() };
  const svc = new SessionsService(
    prisma as never,
    access as never,
    audit as never,
    realtime as never,
  );
  return { svc, tx, audit };
}

describe('SessionsService.setUserActive', () => {
  it('refuses to deactivate the last active administrator', async () => {
    const { svc, tx } = make({ targetRoles: ['ADMIN'], otherActiveAdmins: 0 });
    await expect(svc.setUserActive(actor, 'u-2', false, 'Left the company')).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
      params: { reason: 'LAST_ADMIN' },
    });
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('allows it when another active administrator remains and audits the change', async () => {
    const { svc, tx, audit } = make({ targetRoles: ['ADMIN'], otherActiveAdmins: 1 });
    await svc.setUserActive(actor, 'u-2', false, 'Left the company');
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'u-2' },
      data: { status: 'DISABLED' },
    });
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'DEACTIVATE', entity: 'User', entityId: 'u-2' }),
      tx,
    );
  });

  it('rejects non-administrators, self and a missing reason', async () => {
    const { svc } = make({ targetRoles: [], otherActiveAdmins: 5 });
    const bm = { id: 'bm', roles: ['BRANCH_MANAGER'] } as unknown as AuthUser;
    await expect(svc.setUserActive(bm, 'u-2', false, 'Left the company')).rejects.toBeInstanceOf(
      AppException,
    );
    await expect(
      svc.setUserActive(actor, 'admin-1', false, 'Left the company'),
    ).rejects.toBeInstanceOf(AppException);
    await expect(svc.setUserActive(actor, 'u-2', false, '  ')).rejects.toMatchObject({
      code: 'VALIDATION_FAILED',
    });
  });
});
