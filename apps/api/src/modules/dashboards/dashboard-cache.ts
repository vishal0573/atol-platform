import { createHash } from 'node:crypto';
import type { AuthUser } from '../../common/auth-user';

/** Dashboard reads are cached per user for this long (ATOL-702: doc 12 section 9.1, 400 ms cold / 50 ms warm). */
export const DASHBOARD_CACHE_TTL_SEC = 45;

/**
 * Cache key of one dashboard response. A dashboard body depends on who asks, not just on what is asked: the data scope
 * (company / zone / region / branch / own / team / vertical), the permissions (a block is absent without its permission)
 * and the confidential field groups (figures are removed without them). All of them are part of the key, next to the
 * user id, so a cached body can never be served to a user whose scope, permissions or field groups differ, even when a
 * role or scope change lands inside the TTL (the fingerprint changes with it).
 */
export function dashboardCacheKey(
  user: AuthUser,
  kind: string,
  q: Record<string, unknown>,
  now: Date = new Date(),
): string {
  const sorted = (s: Iterable<string>) => [...s].sort();
  const s = user.scope;
  const fingerprint = createHash('sha256')
    .update(
      JSON.stringify({
        type: user.type,
        language: user.language,
        employeeId: user.employeeId ?? null,
        roles: sorted(user.roles),
        permissions: sorted(user.permissions),
        fieldGroups: sorted(user.fieldGroups),
        scope: {
          scope: s.scope,
          company: s.company,
          zoneIds: sorted(s.zoneIds),
          regionIds: sorted(s.regionIds),
          branchIds: sorted(s.branchIds),
          verticalId: s.verticalId ?? null,
          vendorId: s.vendorId ?? null,
        },
        // the request: kind and every filter (undefined values dropped, keys in a fixed order)
        kind,
        q: Object.fromEntries(
          Object.entries(q)
            .filter(([, v]) => v !== undefined)
            .sort(([a], [b]) => (a < b ? -1 : 1)),
        ),
        // relative periods ("today", "mtd") roll over at midnight IST: the day is part of the key
        day: new Date(now.getTime() + 5.5 * 3_600_000).toISOString().slice(0, 10),
      }),
    )
    .digest('hex')
    .slice(0, 32);
  return `dash:v1:${user.id}:${fingerprint}`;
}
