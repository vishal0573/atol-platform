import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import {
  AllowPasswordChange,
  Authenticated,
  OperationalAction,
  RequirePermissions,
} from '../decorators/auth.decorators';
import { AppException } from '../exceptions/app.exception';
import type { AuthUser } from '../auth-user';
import { PermissionsGuard } from './permissions.guard';

class Routes {
  @Authenticated()
  plain() {}

  @Authenticated()
  @AllowPasswordChange()
  allowed() {}
}

const user = (over: Partial<AuthUser> = {}): AuthUser =>
  ({
    id: 'u1',
    type: 'STAFF',
    deviceId: 'd1',
    roles: [],
    permissions: new Set<string>(),
    fieldGroups: new Set<string>(),
    language: 'en',
    scope: { scope: 'OWN', company: false, zoneIds: [], regionIds: [], branchIds: [] },
    ...over,
  }) as AuthUser;

const ctx = (handler: () => void, u: AuthUser): ExecutionContext =>
  ({
    getHandler: () => handler,
    getClass: () => Routes,
    switchToHttp: () => ({ getRequest: () => ({ user: u }) }),
  }) as unknown as ExecutionContext;

describe('PermissionsGuard mustChangePassword', () => {
  const guard = new PermissionsGuard(new Reflector());
  const routes = new Routes();

  it('answers PASSWORD_CHANGE_REQUIRED on every route that is not allow-listed', () => {
    try {
      guard.canActivate(ctx(routes.plain, user({ mustChangePassword: true })));
      throw new Error('should have thrown');
    } catch (e) {
      expect(e).toBeInstanceOf(AppException);
      expect((e as AppException).code).toBe('PASSWORD_CHANGE_REQUIRED');
      expect((e as AppException).status).toBe(403);
    }
  });

  it('lets allow-listed routes through', () => {
    expect(guard.canActivate(ctx(routes.allowed, user({ mustChangePassword: true })))).toBe(true);
  });

  it('does not affect users without the flag', () => {
    expect(guard.canActivate(ctx(routes.plain, user()))).toBe(true);
    expect(guard.canActivate(ctx(routes.plain, user({ mustChangePassword: false })))).toBe(true);
  });
});

describe('PermissionsGuard approval rule and operational actions (D-95)', () => {
  class Admin {
    @RequirePermissions('config.manage')
    saveConfig() {}

    @RequirePermissions('config.manage')
    @OperationalAction()
    runOperation() {}
  }
  const guard = new PermissionsGuard(new Reflector());
  const admin = new Admin();
  const call = (handler: () => void, u: AuthUser, method: string) =>
    guard.canActivate({
      getHandler: () => handler,
      getClass: () => Admin,
      switchToHttp: () => ({ getRequest: () => ({ user: u, method }) }),
    } as unknown as ExecutionContext);
  const md = () => user({ type: 'STAFF', roles: ['MD'], permissions: new Set(['config.manage']) });

  it('refuses a configuration write for an MD with APPROVAL_REQUIRED', () => {
    expect(() => call(admin.saveConfig, md(), 'PUT')).toThrow(AppException);
    try {
      call(admin.saveConfig, md(), 'PUT');
    } catch (e) {
      expect((e as AppException).code).toBe('FORBIDDEN');
      expect((e as AppException).params).toEqual({ reason: 'APPROVAL_REQUIRED' });
    }
  });

  it('lets an MD and a Director run an operational action directly', () => {
    expect(call(admin.runOperation, md(), 'POST')).toBe(true);
    const director = user({ roles: ['DIRECTOR'], permissions: new Set(['config.manage']) });
    expect(call(admin.runOperation, director, 'POST')).toBe(true);
  });

  it('still requires the permission for an operational action', () => {
    const noPerm = user({ roles: ['MD'], permissions: new Set() });
    expect(() => call(admin.runOperation, noPerm, 'POST')).toThrow(AppException);
  });
});
