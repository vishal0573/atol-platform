import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { changeApprovalCodesFor } from '@atol/shared';
import { OperationalAction, RequirePermissions } from '../decorators/auth.decorators';
import { AppException } from '../exceptions/app.exception';
import type { AuthUser } from '../auth-user';
import {
  AdminApprovalGuard,
  assertNotLastApprover,
  BOOTSTRAP_REASON,
} from './admin-approval.guard';

class Routes {
  @RequirePermissions('access.roles')
  saveRole() {}

  @RequirePermissions('access.field_groups')
  saveGroups() {}

  @RequirePermissions('access.roles')
  @OperationalAction()
  operation() {}

  @RequirePermissions('config.manage')
  saveSetting() {}
}

const user = (roles: string[]): AuthUser =>
  ({ id: 'u1', type: 'STAFF', roles, permissions: new Set() }) as unknown as AuthUser;

function build(approvers: number) {
  const prisma = { user: { count: jest.fn().mockResolvedValue(approvers) } };
  const audit = { record: jest.fn().mockResolvedValue(undefined) };
  const cls = { isActive: () => true, set: jest.fn() };
  const guard = new AdminApprovalGuard(
    new Reflector(),
    prisma as never,
    audit as never,
    cls as never,
  );
  const routes = new Routes();
  const call = (handler: () => void, u: AuthUser, method = 'PUT') =>
    guard.canActivate({
      getHandler: () => handler,
      getClass: () => Routes,
      switchToHttp: () => ({
        getRequest: () => ({ user: u, method, originalUrl: '/api/v1/roles/x/permissions?a=1' }),
      }),
    } as unknown as ExecutionContext);
  return { prisma, audit, cls, routes, call };
}

describe('AdminApprovalGuard (D-97)', () => {
  it('refuses the administrator a direct role or field-group write with APPROVAL_REQUIRED', async () => {
    const { call, routes, audit } = build(1);
    for (const h of [routes.saveRole, routes.saveGroups]) {
      await expect(call(h, user(['ADMIN']))).rejects.toMatchObject({
        code: 'FORBIDDEN',
        params: { reason: 'APPROVAL_REQUIRED' },
      });
    }
    expect(audit.record).not.toHaveBeenCalled();
  });

  it('keeps every other administrator write, reads and operations direct', async () => {
    const { call, routes, prisma } = build(1);
    await expect(call(routes.saveSetting, user(['ADMIN']))).resolves.toBe(true);
    await expect(call(routes.saveRole, user(['ADMIN']), 'GET')).resolves.toBe(true);
    await expect(call(routes.operation, user(['ADMIN']))).resolves.toBe(true);
    expect(prisma.user.count).not.toHaveBeenCalled();
  });

  it('leaves MD / Director to the permissions guard and other roles alone', async () => {
    const { call, routes } = build(1);
    await expect(call(routes.saveRole, user(['MD']))).resolves.toBe(true);
    await expect(call(routes.saveRole, user(['BRANCH_MANAGER']))).resolves.toBe(true);
  });

  it('bootstrap exception: while no MD or Director login exists the write is allowed and audited with the reason', async () => {
    const { call, routes, audit, cls, prisma } = build(0);
    await expect(call(routes.saveRole, user(['ADMIN']))).resolves.toBe(true);
    expect(prisma.user.count).toHaveBeenCalledTimes(1);
    expect(cls.set).toHaveBeenCalledWith('reason', BOOTSTRAP_REASON);
    expect(audit.record).toHaveBeenCalledWith(
      expect.objectContaining({
        entity: 'AccessBootstrapWrite',
        actorId: 'u1',
        reason: BOOTSTRAP_REASON,
        after: expect.objectContaining({ path: '/api/v1/roles/x/permissions' }),
      }),
    );
  });

  it('D-103: the approver check ignores login status and skips logins that also hold ADMIN', async () => {
    const { call, routes, prisma } = build(0);
    await call(routes.saveRole, user(['ADMIN']));
    const where = (prisma.user.count as jest.Mock).mock.calls[0][0].where;
    expect(where).not.toHaveProperty('status'); // a disabled MD still counts: disabling cannot open the exception
    expect(where.userRoles).toEqual({
      some: { role: { code: { in: ['MD', 'DIRECTOR'] } } },
      none: { role: { code: 'ADMIN' } },
    });
  });

  it('is an AppException, not a bare error', async () => {
    const { call, routes } = build(2);
    await expect(call(routes.saveRole, user(['ADMIN']))).rejects.toBeInstanceOf(AppException);
  });
});

describe('changeApprovalCodesFor (what /me tells the screens)', () => {
  it('MD / Director: every approval code; administrator: roles and field groups, none without an approver', () => {
    expect(changeApprovalCodesFor(['MD'], false)).toContain('config.manage');
    expect(changeApprovalCodesFor(['ADMIN'], true)).toEqual([
      'access.roles',
      'access.field_groups',
    ]);
    expect(changeApprovalCodesFor(['ADMIN'], false)).toEqual([]);
    expect(changeApprovalCodesFor(['BRANCH_MANAGER'], true)).toEqual([]);
  });
});

describe('assertNotLastApprover (D-103)', () => {
  const db = (leaving: number, others: number) => {
    const count = jest.fn().mockResolvedValueOnce(leaving).mockResolvedValueOnce(others);
    return { db: { user: { count } } as never, count };
  };

  it('refuses when the logins being disabled hold the last active MD / Director', async () => {
    const { db: d } = db(1, 0);
    await expect(assertNotLastApprover(d, ['u1'])).rejects.toMatchObject({
      code: 'INVALID_STATE_TRANSITION',
      params: { reason: 'LAST_APPROVER' },
    });
  });

  it('allows it when another MD / Director stays active', async () => {
    const { db: d } = db(1, 1);
    await expect(assertNotLastApprover(d, ['u1'])).resolves.toBeUndefined();
  });

  it('does not look further when the login is not an approver, or the employee has no login', async () => {
    const a = db(0, 0);
    await expect(assertNotLastApprover(a.db, ['u1'])).resolves.toBeUndefined();
    expect(a.count).toHaveBeenCalledTimes(1);
    const b = db(0, 0);
    await expect(assertNotLastApprover(b.db, [])).resolves.toBeUndefined();
    expect(b.count).not.toHaveBeenCalled();
  });
});
