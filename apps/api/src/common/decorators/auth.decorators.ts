import { createParamDecorator, ExecutionContext, SetMetadata } from '@nestjs/common';
import { PermissionCode } from '@atol/shared';
import type { AuthUser } from '../auth-user';

export const IS_PUBLIC_KEY = 'atol:public';
export const IS_AUTHENTICATED_KEY = 'atol:authenticated';
export const VENDOR_ONLY_KEY = 'atol:vendor-only';
export const STAFF_ONLY_KEY = 'atol:staff-only';
export const ALLOW_PASSWORD_CHANGE_KEY = 'atol:allow-password-change';
export const REQUIRE_PERMISSIONS_KEY = 'atol:require-permissions';
export const OPERATIONAL_ACTION_KEY = 'atol:operational-action';
export const CHANGE_REQUEST_KIND_KEY = 'atol:change-request-kind';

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

/**
 * The route runs an operation (refresh a view, replay an event, open a monitor session). It does not change stored
 * configuration or access, so an MD / Director holding the permission runs it directly instead of being sent to a change
 * request (D-95). Never use it for a route that writes configuration, roles or access.
 */
export const OperationalAction = () => SetMetadata(OPERATIONAL_ACTION_KEY, true);
/**
 * The route changes stored configuration or access that an MD / Director may not write directly (D-91, D-95): this names
 * the change-request kind they send instead. A test checks that the kind exists and carries the route's permission.
 */
export const CoveredByChangeKind = (kind: string) => SetMetadata(CHANGE_REQUEST_KIND_KEY, kind);

export const CurrentUser = createParamDecorator((_: unknown, ctx: ExecutionContext): AuthUser => {
  return ctx.switchToHttp().getRequest().user as AuthUser;
});
