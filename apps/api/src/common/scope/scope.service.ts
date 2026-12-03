import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../auth-user';
import { AppException } from '../exceptions/app.exception';
import { PrismaService } from '../prisma/prisma.service';
import { RedisService } from '../redis/redis.service';
import { buildScopeWhere, SCOPE_RULES, ScopeRule } from './scope.rules';

const TEAM_CACHE_SEC = 60;
const TEAM_MAX_DEPTH = 8;

/**
 * Data-scope enforcement (ATOL-207). Services call `scoped()` to AND the principal's scope into a query and
 * `requireVisible()` for by-id reads, so a record outside the scope is a 404 (never 403, doc 03 section 1).
 *
 *   const where = await this.scope.scoped<Prisma.EnquiryWhereInput>(user, 'Enquiry', { status: 'OPEN' });
 *   const row = await this.scope.requireVisible(user, 'Enquiry', (w) => this.prisma.enquiry.findFirst({ where: w }), { id });
 */
@Injectable()
export class ScopeService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly redis: RedisService,
  ) {}

  private ruleFor(model: string | ScopeRule): ScopeRule {
    if (typeof model !== 'string') return model;
    const rule = SCOPE_RULES[model];
    if (!rule) throw new Error(`No scope rule registered for model "${model}"`);
    return rule;
  }

  /** Reporting tree below an employee (manager_id), cached 60 s. */
  async teamEmployeeIds(employeeId: string): Promise<string[]> {
    const key = `scope:team:${employeeId}`;
    const hit = await this.redis.cache.get(key).catch(() => null);
    if (hit) return JSON.parse(hit) as string[];
    const seen = new Set<string>([employeeId]);
    let frontier = [employeeId];
    for (let depth = 0; depth < TEAM_MAX_DEPTH && frontier.length; depth++) {
      const rows = await this.prisma.employee.findMany({
        where: { managerId: { in: frontier }, id: { notIn: [...seen] } },
        select: { id: true },
      });
      frontier = rows.map((r) => r.id);
      for (const id of frontier) seen.add(id);
    }
    seen.delete(employeeId);
    const ids = [...seen];
    await this.redis.cache.set(key, JSON.stringify(ids), 'EX', TEAM_CACHE_SEC).catch(() => null);
    return ids;
  }

  /** The raw fragment (`null` = unrestricted). Prefer `scoped()`. */
  async fragment(
    user: AuthUser,
    model: string | ScopeRule,
  ): Promise<Record<string, unknown> | null> {
    const teamEmployeeIds =
      user.type === 'STAFF' && user.scope.scope === 'TEAM' && user.employeeId
        ? await this.teamEmployeeIds(user.employeeId)
        : undefined;
    return buildScopeWhere(
      user.scope,
      this.ruleFor(model),
      { userId: user.id, employeeId: user.employeeId, teamEmployeeIds },
      user.type,
    );
  }

  /** `where` AND the user's scope. Use for every list, count, aggregate, update and delete on a scoped model. */
  async scoped<W extends object = Record<string, unknown>>(
    user: AuthUser,
    model: string | ScopeRule,
    where?: W,
  ): Promise<W> {
    const frag = await this.fragment(user, model);
    if (!frag) return (where ?? {}) as W;
    return (where && Object.keys(where).length ? { AND: [where, frag] } : frag) as unknown as W;
  }

  /** By-id read: runs `find` with the scope applied; null result -> 404 NOT_FOUND. */
  async requireVisible<T>(
    user: AuthUser,
    model: string | ScopeRule,
    find: (where: Record<string, unknown>) => Promise<T | null>,
    where: Record<string, unknown>,
  ): Promise<T> {
    const row = await find(await this.scoped(user, model, where));
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  /** May this principal act on data of this branch? (company, or the branch is inside the resolved scope). */
  canAccessBranch(user: AuthUser, branchId: string): boolean {
    if (user.type !== 'STAFF') return false;
    return user.scope.company || user.scope.branchIds.includes(branchId);
  }

  /** Writes into a branch outside the scope are refused (403); reads by id use `requireVisible` (404). */
  assertBranch(user: AuthUser, branchId: string): void {
    if (!this.canAccessBranch(user, branchId)) throw new AppException('FORBIDDEN');
  }
}
