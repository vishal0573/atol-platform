import type { ResolvedScope } from '../auth-user';

/**
 * Where a model keeps its scope columns. Values are Prisma field paths from the model root, e.g. `branchId` or
 * `enquiry.branchId` (to-one relation). An array means "any of these paths" (e.g. a quote belongs to an enquiry OR a placement).
 */
export interface ScopeRule {
  /** Branch id column (use `id` on the Branch model itself). */
  branch?: string | string[];
  /** Zone id column (use `id` on Zone). Only needed where the branch column is absent. */
  zone?: string | string[];
  /** Region id column (use `id` on Region). */
  region?: string | string[];
  /** Owning Employee id (OWN / TEAM scopes and "my records" for every staff scope below company). */
  owner?: string | string[];
  /** Vertical id column (VERTICAL scope). */
  vertical?: string | string[];
  /** Owning Vendor id (partner users). */
  vendor?: string | string[];
}

/** Matches no row on any model (every model has an `id`). */
export const MATCH_NONE = { id: { in: [] as string[] } } as const;

export interface ScopeIdentity {
  userId: string;
  employeeId?: string;
  /** Employee ids reporting (directly or indirectly) to the user; used by the TEAM scope. */
  teamEmployeeIds?: readonly string[];
}

type Where = Record<string, unknown>;

/** `a.b.c` + condition -> `{ a: { b: { c: condition } } }` */
function nest(path: string, condition: unknown): Where {
  return path
    .split('.')
    .reverse()
    .reduce<unknown>((inner, segment) => ({ [segment]: inner }), condition) as Where;
}

function clauses(paths: string | string[] | undefined, condition: unknown): Where[] {
  if (!paths) return [];
  return (Array.isArray(paths) ? paths : [paths]).map((p) => nest(p, condition));
}

/**
 * Pure rule evaluation (doc 06 section 3.2): turns a resolved scope into a Prisma `where` fragment.
 * Returns `null` when the principal may see every row of the model. Fails closed: when the model has no column that
 * could express the principal's scope, nothing matches.
 */
export function buildScopeWhere(
  scope: ResolvedScope,
  rule: ScopeRule,
  who: ScopeIdentity,
  type: 'STAFF' | 'VENDOR' = 'STAFF',
): Where | null {
  if (type === 'VENDOR') {
    if (!scope.vendorId) return MATCH_NONE;
    const vendor = clauses(rule.vendor, { equals: scope.vendorId });
    return orOf(vendor);
  }
  if (scope.company) return null;

  const any: Where[] = [];
  switch (scope.scope) {
    case 'COMPANY':
      // company scope without the company flag cannot happen; fail closed
      break;
    case 'VERTICAL':
      if (scope.verticalId) any.push(...clauses(rule.vertical, { equals: scope.verticalId }));
      break;
    case 'ZONE':
    case 'REGION':
    case 'BRANCH':
      if (scope.branchIds.length) any.push(...clauses(rule.branch, { in: scope.branchIds }));
      if (scope.zoneIds.length) any.push(...clauses(rule.zone, { in: scope.zoneIds }));
      if (scope.regionIds.length) any.push(...clauses(rule.region, { in: scope.regionIds }));
      break;
    case 'TEAM':
    case 'OWN': {
      const ids = new Set<string>();
      if (who.employeeId) ids.add(who.employeeId);
      if (scope.scope === 'TEAM') for (const id of who.teamEmployeeIds ?? []) ids.add(id);
      if (ids.size) any.push(...clauses(rule.owner, { in: [...ids] }));
      break;
    }
  }
  return orOf(any);
}

function orOf(any: Where[]): Where {
  if (!any.length) return MATCH_NONE;
  return any.length === 1 ? (any[0] as Where) : { OR: any };
}

/**
 * Default registrations for models in `prisma/schema.prisma`. Modules may add their own with
 * `registerScopeRule(model, rule)` at import time.
 */
export const SCOPE_RULES: Record<string, ScopeRule> = {
  Zone: { zone: 'id' },
  Region: { region: 'id', zone: 'zoneId' },
  Branch: { branch: 'id' },
  Employee: { branch: 'homeBranchId', owner: 'id', vertical: 'verticalId' },
  // staff accounts follow their employee's home branch; partner accounts are company-level records
  User: { branch: 'employee.homeBranchId', owner: 'employeeId' },
  Enquiry: { branch: 'branchId', owner: 'ownerId' },
  Placement: { branch: 'branchId', owner: 'ownerId' },
  Task: { branch: 'branchId', owner: ['assigneeId', 'backupId'] },
  // blacklist entries follow the requester's home branch (BM sees own branch; ZH/RM their areas)
  BlacklistEntry: { branch: 'requestedBy.homeBranchId', owner: 'requestedById' },
  Quote: {
    branch: ['enquiry.branchId', 'placement.branchId'],
    vendor: 'vendorId',
  },
};

export function registerScopeRule(model: string, rule: ScopeRule): void {
  SCOPE_RULES[model] = rule;
}
