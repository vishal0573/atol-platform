import type { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { buildScopeWhere, SCOPE_RULES } from '../../common/scope';

/**
 * Branch-level scope helpers built on the shared scope rules (src/common/scope, ATOL-207). Employee and Client
 * lists use `ScopeService.scoped()` directly (TEAM scope needs an async lookup); branches have no owner column,
 * so the pure rule evaluation is enough and stays synchronous.
 */

/** Prisma filter limiting a Branch query to the caller's scope. */
export function branchScope(user: AuthUser): Prisma.BranchWhereInput {
  return (buildScopeWhere(
    user.scope,
    SCOPE_RULES['Branch'] as never,
    { userId: user.id, employeeId: user.employeeId },
    user.type,
  ) ?? {}) as Prisma.BranchWhereInput;
}

export function canSeeBranch(user: AuthUser, branchId: string | null | undefined): boolean {
  if (user.type !== 'STAFF') return false;
  if (user.scope.company) return true;
  return !!branchId && user.scope.branchIds.includes(branchId);
}

/** True when the principal sees every branch (company scope). */
export function seesWholeCompany(user: AuthUser): boolean {
  return user.type === 'STAFF' && user.scope.company;
}

/** 404 (not 403) for an id outside the caller's scope: existence is not revealed. */
export function assertBranchVisible(user: AuthUser, branchId: string): void {
  if (!canSeeBranch(user, branchId)) throw new AppException('NOT_FOUND');
}

/** Writes outside the caller's branches are forbidden. */
export function assertBranchWritable(user: AuthUser, branchId: string | null | undefined): void {
  if (!canSeeBranch(user, branchId)) throw new AppException('FORBIDDEN');
}
