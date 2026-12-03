import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';

/** Roles that may approve what an owner may not do alone (reopen, long deadline extensions): BM, CMO and above. */
export const APPROVER_ROLES: readonly string[] = [
  'ADMIN',
  'MD',
  'DIRECTOR',
  'CMO',
  'GM',
  'VP',
  'ZONAL_HEAD',
  'RM',
  'BRANCH_MANAGER',
];

const NIL_UUID = '00000000-0000-0000-0000-000000000000';

export const isApprover = (user: AuthUser): boolean =>
  user.roles.some((r) => APPROVER_ROLES.includes(r));

/**
 * Data scope for requirements (enquiries and placements). On top of the registered ScopeService rule (owning branch /
 * owner) a branch-level user also sees requirements that were *sent to* one of their branches (RFQ/contract go to
 * several branches, placements to origin / destination / return branches). Drafts stay with their owner's scope.
 *
 * Visibility is for READS. A recipient branch is a collaborator, not an owner (decision D-30): writes go through
 * `requireWritable`, which needs the owning branch / owner inside the registered scope. The only writes open to a
 * collaborator are the vehicle allocation actions on a placement (`requireCollaborator`).
 */
@Injectable()
export class RequirementAccess {
  constructor(
    private readonly scope: ScopeService,
    private readonly prisma: PrismaService,
  ) {}

  async visible<W extends Record<string, unknown>>(
    user: AuthUser,
    model: 'Enquiry' | 'Placement',
    where: W,
  ): Promise<Record<string, unknown>> {
    const base = await this.scope.scoped<Record<string, unknown>>(user, model, where);
    if (user.type !== 'STAFF' || user.scope.company) return base;
    const branchLevel = ['ZONE', 'REGION', 'BRANCH'].includes(user.scope.scope);
    const out: Record<string, unknown>[] = [base];
    if (branchLevel && user.scope.branchIds.length) {
      const draftStatuses = model === 'Enquiry' ? ['DRAFT', 'SCHEDULED'] : ['DRAFT'];
      out.push({
        AND: [
          where,
          { status: { notIn: draftStatuses } },
          {
            requirementRecipients: {
              some: {
                kind: 'BRANCH',
                branchId: { in: user.scope.branchIds },
                deliveryStatus: { not: 'SUPPRESSED' },
              },
            },
          },
        ],
      });
    }
    const combined = out.length === 1 ? base : { OR: out };
    // other people's drafts stay private to owner / team scope
    if (branchLevel && model === 'Enquiry') {
      return {
        AND: [
          combined,
          {
            NOT: {
              status: { in: ['DRAFT', 'SCHEDULED'] },
              ownerId: { not: user.employeeId ?? NIL_UUID },
            },
          },
        ],
      };
    }
    return combined;
  }

  /** Is the record inside the owning scope (owning branch / owner), ignoring recipient visibility? */
  private async ownedInScope(
    user: AuthUser,
    model: 'Enquiry' | 'Placement',
    id: string,
  ): Promise<boolean> {
    const where = await this.scope.scoped<Record<string, unknown>>(user, model, { id });
    const n =
      model === 'Enquiry'
        ? await this.prisma.enquiry.count({ where })
        : await this.prisma.placement.count({ where });
    return n > 0;
  }

  /**
   * By-id load for a write by the owning scope. Not visible = 404; visible only as a recipient branch = 403 FORBIDDEN.
   */
  async requireWritable<T extends { id: string }>(
    user: AuthUser,
    model: 'Enquiry' | 'Placement',
    find: (where: Record<string, unknown>) => Promise<T | null>,
    where: Record<string, unknown>,
  ): Promise<T> {
    const row = await this.require(user, model, find, where);
    if (!(await this.ownedInScope(user, model, row.id))) throw new AppException('FORBIDDEN');
    return row;
  }

  /** By-id read inside the scope; out of scope = 404 (never 403). */
  async require<T>(
    user: AuthUser,
    model: 'Enquiry' | 'Placement',
    find: (where: Record<string, unknown>) => Promise<T | null>,
    where: Record<string, unknown>,
  ): Promise<T> {
    const row = await find(await this.visible(user, model, where));
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }
}
