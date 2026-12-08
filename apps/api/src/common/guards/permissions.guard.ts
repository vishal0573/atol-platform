import { CanActivate, ExecutionContext, Injectable, Logger } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { CHANGE_APPROVAL_CODES, needsChangeApproval } from '@atol/shared';
import { AppException } from '../exceptions/app.exception';
import {
  ALLOW_PASSWORD_CHANGE_KEY,
  IS_AUTHENTICATED_KEY,
  IS_PUBLIC_KEY,
  OPERATIONAL_ACTION_KEY,
  REQUIRE_PERMISSIONS_KEY,
  STAFF_ONLY_KEY,
  VENDOR_ONLY_KEY,
} from '../decorators/auth.decorators';
import type { AuthUser } from '../auth-user';

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Deny by default (doc 06 s1): a route must declare @Public, @Authenticated, @VendorOnly, @StaffOnly or
 * @RequirePermissions(...). Permission checks use the principal's effective permissions (union over roles).
 */
@Injectable()
export class PermissionsGuard implements CanActivate {
  private readonly logger = new Logger(PermissionsGuard.name);

  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const targets = [context.getHandler(), context.getClass()];
    if (this.reflector.getAllAndOverride<boolean>(IS_PUBLIC_KEY, targets)) return true;

    const user = context.switchToHttp().getRequest().user as AuthUser | undefined;
    if (!user) throw new AppException('UNAUTHENTICATED');

    if (
      user.mustChangePassword &&
      !this.reflector.getAllAndOverride<boolean>(ALLOW_PASSWORD_CHANGE_KEY, targets)
    ) {
      throw new AppException('PASSWORD_CHANGE_REQUIRED');
    }

    const vendorOnly = this.reflector.getAllAndOverride<boolean>(VENDOR_ONLY_KEY, targets);
    const staffOnly = this.reflector.getAllAndOverride<boolean>(STAFF_ONLY_KEY, targets);
    const authenticated = this.reflector.getAllAndOverride<boolean>(IS_AUTHENTICATED_KEY, targets);
    const required = this.reflector.getAllAndOverride<string[] | undefined>(
      REQUIRE_PERMISSIONS_KEY,
      targets,
    );

    if (!vendorOnly && !staffOnly && !authenticated && !required?.length) {
      this.logger.error(
        `Route has no access metadata, denied: ${context.getClass().name}.${context.getHandler().name}`,
      );
      throw new AppException('FORBIDDEN');
    }
    if (vendorOnly && user.type !== 'VENDOR') throw new AppException('FORBIDDEN');
    if ((staffOnly || required?.length) && user.type !== 'STAFF')
      throw new AppException('FORBIDDEN');
    if (required?.length && !required.every((code) => user.permissions.has(code))) {
      throw new AppException('FORBIDDEN');
    }
    // G1 (doc 03 "A" cells): an MD / Director holds these codes to propose, never to write directly
    if (
      required?.some((c) => CHANGE_APPROVAL_CODES.includes(c as never)) &&
      !SAFE_METHODS.has(String(context.switchToHttp().getRequest().method).toUpperCase()) &&
      // an operation that changes no configuration or access runs directly (D-95)
      !this.reflector.getAllAndOverride<boolean>(OPERATIONAL_ACTION_KEY, targets) &&
      needsChangeApproval(user.roles)
    ) {
      throw new AppException('FORBIDDEN', { reason: 'APPROVAL_REQUIRED' });
    }
    return true;
  }
}
