import { DATA_SCOPES, DataScope, needsChangeApproval } from '@atol/shared';
import type { AuthUser } from '../../common/auth-user';

/**
 * Delegation limits for role administration (doc architecture/06 section 3, decision D-29).
 * An actor may only hand out what they hold themselves. The platform administrator (company scope plus both
 * access permissions, the seeded ADMIN) is the one exception, since it defines the role matrix for the
 * company; it still cannot edit a role it holds itself. An MD / Director holds the two access permissions only to
 * propose changes (G1, doc 03 "A" cells), so they never count as platform administrator and stay limited to what they hold.
 */
export function isPlatformAdmin(actor: AuthUser): boolean {
  return (
    actor.scope.company &&
    actor.permissions.has('access.roles') &&
    actor.permissions.has('access.field_groups') &&
    !needsChangeApproval(actor.roles)
  );
}

export interface GrantRequest {
  permissions?: readonly string[];
  fieldGroups?: readonly string[];
  dataScope?: DataScope | string;
}

export interface GrantViolations {
  permissions: string[];
  fieldGroups: string[];
  dataScope?: string;
}

/** Items in the request the actor may not grant; all empty means the grant is allowed. */
export function grantViolations(actor: AuthUser, req: GrantRequest): GrantViolations {
  if (isPlatformAdmin(actor)) return { permissions: [], fieldGroups: [] };
  const rank = (s: string) => DATA_SCOPES.indexOf(s as DataScope);
  return {
    permissions: (req.permissions ?? []).filter((c) => !actor.permissions.has(c)),
    fieldGroups: (req.fieldGroups ?? []).filter((c) => !actor.fieldGroups.has(c)),
    dataScope:
      req.dataScope !== undefined && rank(req.dataScope) < rank(actor.scope.scope)
        ? req.dataScope
        : undefined,
  };
}

export const hasViolations = (v: GrantViolations): boolean =>
  v.permissions.length > 0 || v.fieldGroups.length > 0 || v.dataScope !== undefined;

/** Does the actor's own data scope cover the assignment area (role assignment `scopeType` / `scopeId`)? */
export function assignmentScopeAllowed(
  actor: AuthUser,
  scopeType?: 'COMPANY' | 'ZONE' | 'REGION' | 'BRANCH' | null,
  scopeId?: string | null,
): boolean {
  if (!scopeType) return true;
  if (actor.scope.company) return true;
  if (scopeType === 'COMPANY' || !scopeId) return false;
  const ids =
    scopeType === 'ZONE'
      ? actor.scope.zoneIds
      : scopeType === 'REGION'
        ? actor.scope.regionIds
        : actor.scope.branchIds;
  return ids.includes(scopeId);
}
