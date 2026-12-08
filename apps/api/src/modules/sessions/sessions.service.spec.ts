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
  const passwords = { hash: jest.fn().mockResolvedValue('hashed') };
  const flags = {
    employeeOfUser: jest.fn().mockResolvedValue('emp-2'),
    flagForEmployee: jest.fn().mockResolvedValue({ flagged: 3, notified: 1 }),
  };
  const svc = new SessionsService(
    prisma as never,
    access as never,
    audit as never,
    realtime as never,
    passwords as never,
    flags as never,
    { sync: jest.fn() } as never,
  );
  return { svc, tx, audit, flags, passwords, prisma };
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

  it('refuses to deactivate the last active MD / Director (D-103)', async () => {
    const { svc, tx } = make({ targetRoles: ['MD'], otherActiveAdmins: 0 });
    // first count: the login being disabled is an active MD; second: no other approver stays active
    tx.user.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await expect(svc.setUserActive(actor, 'u-2', false, 'Left the company')).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
      params: { reason: 'LAST_APPROVER' },
    });
    expect(tx.user.update).not.toHaveBeenCalled();
  });

  it('allows deactivating a Director while another MD / Director stays active', async () => {
    const { svc, tx } = make({ targetRoles: ['DIRECTOR'], otherActiveAdmins: 1 });
    tx.user.count.mockResolvedValueOnce(1).mockResolvedValueOnce(1);
    await svc.setUserActive(actor, 'u-2', false, 'Left the company');
    expect(tx.user.update).toHaveBeenCalled();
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

describe('SessionsService deactivation flags open tasks', () => {
  it('flags the open tasks of the leaver after the sessions end', async () => {
    const { svc, flags } = make({ targetRoles: ['MKT'], otherActiveAdmins: 1 });
    await svc.setUserActive(actor, 'u-2', false, 'Left the company');
    expect(flags.flagForEmployee).toHaveBeenCalledWith('emp-2', 'USER_DEACTIVATED');
  });

  it('does not flag on activation', async () => {
    const { svc, flags, tx } = make({ targetRoles: ['MKT'], otherActiveAdmins: 1 });
    tx.user.findUnique.mockResolvedValue({ id: 'u-2', status: 'DISABLED', userRoles: [] });
    await svc.setUserActive(actor, 'u-2', true);
    expect(flags.flagForEmployee).not.toHaveBeenCalled();
  });
});

describe('SessionsService.adminResetPassword', () => {
  const staff = { id: 'u-2', type: 'STAFF', status: 'ACTIVE' };
  const prep = () => {
    const m = make({ targetRoles: ['MD'], otherActiveAdmins: 1 });
    (m.prisma as unknown as { user: unknown }).user = {
      findUnique: jest.fn().mockResolvedValue(staff),
    };
    return m;
  };

  it('is for administrators only and never for the own account', async () => {
    const { svc } = prep();
    await expect(
      svc.adminResetPassword({ id: 'x', roles: ['BRANCH_MANAGER'] } as unknown as AuthUser, 'u-2'),
    ).rejects.toMatchObject({ code: 'FORBIDDEN' });
    await expect(svc.adminResetPassword(actor, actor.id)).rejects.toMatchObject({
      code: 'FORBIDDEN',
    });
  });

  it('sets a hashed temporary password, forces a change and audits without the password', async () => {
    const { svc, tx, audit, passwords } = prep();
    const res = await svc.adminResetPassword(actor, 'u-2');
    expect(res.temporaryPassword).toMatch(/^(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9]).{14}$/);
    expect(res.mustChangePassword).toBe(true);
    expect(passwords.hash).toHaveBeenCalledWith(res.temporaryPassword);
    expect(tx.user.update).toHaveBeenCalledWith({
      where: { id: 'u-2' },
      data: expect.objectContaining({ passwordHash: 'hashed', mustChangePassword: true }),
    });
    expect(JSON.stringify(audit.record.mock.calls)).not.toContain(res.temporaryPassword);
    expect(tx.device.updateMany).toHaveBeenCalled(); // sessions revoked
  });

  it('refuses partner logins', async () => {
    const m = prep();
    (m.prisma as unknown as { user: { findUnique: jest.Mock } }).user.findUnique.mockResolvedValue({
      ...staff,
      type: 'VENDOR',
    });
    await expect(m.svc.adminResetPassword(actor, 'u-2')).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
    });
  });
});
