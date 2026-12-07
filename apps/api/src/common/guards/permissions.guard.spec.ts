import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { AllowPasswordChange, Authenticated } from '../decorators/auth.decorators';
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
