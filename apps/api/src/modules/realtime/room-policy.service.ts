import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope/scope.service';
import { MGMT_ROLE_CODES, parseRoom } from './rooms';

/** Server-side authorisation of `join {room}` (doc 06 section 3.2 "Sockets"): a room is joinable only if the data behind it is visible. */
@Injectable()
export class RoomPolicy {
  constructor(
    private readonly scope: ScopeService,
    private readonly prisma: PrismaService,
  ) {}

  async canJoin(user: AuthUser, room: unknown): Promise<boolean> {
    const parsed = parseRoom(room);
    if (!parsed) return false;
    const staff = user.type === 'STAFF';
    switch (parsed.type) {
      case 'user':
        return parsed.id === user.id;
      case 'vendor':
        return user.type === 'VENDOR' && user.vendorId?.toLowerCase() === parsed.id;
      case 'branch':
        return staff && this.scope.canAccessBranch(user, parsed.id);
      case 'scope': {
        if (!staff) return false;
        if (user.scope.company) return true;
        const ids = parsed.kind === 'zone' ? user.scope.zoneIds : user.scope.regionIds;
        return ids.includes(parsed.id);
      }
      case 'mgmt':
        return staff && user.scope.company && user.roles.some((r) => MGMT_ROLE_CODES.has(r));
      case 'requirement':
        return this.canSeeRequirement(user, parsed.kind, parsed.id);
    }
  }

  private async canSeeRequirement(
    user: AuthUser,
    kind: 'enquiry' | 'placement',
    id: string,
  ): Promise<boolean> {
    if (user.type === 'VENDOR') {
      if (!user.vendorId) return false;
      const recipient = await this.prisma.requirementRecipient.findFirst({
        where: {
          vendorId: user.vendorId,
          deliveryStatus: { not: 'SUPPRESSED' },
          ...(kind === 'enquiry' ? { enquiryId: id } : { placementId: id }),
        },
        select: { id: true },
      });
      return !!recipient;
    }
    const model = kind === 'enquiry' ? 'Enquiry' : 'Placement';
    const where = await this.scope.scoped(user, model, { id });
    const row =
      kind === 'enquiry'
        ? await this.prisma.enquiry.findFirst({ where, select: { id: true } })
        : await this.prisma.placement.findFirst({ where, select: { id: true } });
    return !!row;
  }
}
