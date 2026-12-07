import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { PermissionCode } from '@atol/shared';
import type { AuthUser } from '../auth-user';

export const IS_PUBLIC_KEY = 'atol:public';
export const IS_AUTHENTICATED_KEY = 'atol:authenticated';
export const VENDOR_ONLY_KEY = 'atol:vendor-only';
export const STAFF_ONLY_KEY = 'atol:staff-only';
export const ALLOW_PASSWORD_CHANGE_KEY = 'atol:allow-password-change';
export const REQUIRE_PERMISSIONS_KEY = 'atol:require-permissions';

/** No token needed. */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
/** Any authenticated principal ("auth" in doc 03). Routes need one of the markers or they are denied (doc 06). */
export const Authenticated = () => SetMetadata(IS_AUTHENTICATED_KEY, true);
/** Partner-app users only (ownership is still enforced in services). */
export const VendorOnly = () => SetMetadata(VENDOR_ONLY_KEY, true);
export const StaffOnly = () => SetMetadata(STAFF_ONLY_KEY, true);
/** Route stays open while `mustChangePassword` is set (bootstrap, change password, logout). */
export const AllowPasswordChange = () => SetMetadata(ALLOW_PASSWORD_CHANGE_KEY, true);
/** Caller must hold ALL listed permission codes. */
export const RequirePermissions = (...codes: PermissionCode[]) =>
  SetMetadata(REQUIRE_PERMISSIONS_KEY, codes);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user as AuthUser;
});
