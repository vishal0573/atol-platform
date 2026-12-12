import { Injectable } from '@nestjs/common';
import { AccountDeletionStatus, Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { paginate } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService } from '../notifications/notifications.service';
import { SessionsService } from '../sessions/sessions.service';
import type { AccountDeletionListQueryDto } from './dto/account-deletion.dto';

const OWN_SELECT = {
  id: true,
  status: true,
  requestedAt: true,
} satisfies Prisma.AccountDeletionRequestSelect;
const DELETED_NAME = 'Deleted user';

/**
 * Account deletion (Play Store requirement, D-112): the user asks, an administrator completes it within 30 days.
 * Completing deactivates the login, ends every session and device and anonymises personal fields. Business history
 * (enquiries, quotes, placements, audit) is kept; nothing is hard-deleted.
 */
@Injectable()
export class AccountDeletionService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly sessions: SessionsService,
    private readonly notifications: NotificationsService,
  ) {}

  /** Creates a request, or returns the one already waiting (idempotent). */
  async request(user: AuthUser, reason?: string) {
    const { row, created } = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'account-deletion:' + user.id}))`;
      const open = await tx.accountDeletionRequest.findFirst({
        where: { userId: user.id, status: 'REQUESTED' },
        select: OWN_SELECT,
      });
      if (open) return { row: open, created: false };
      const made = await tx.accountDeletionRequest.create({
        data: { userId: user.id, reason: reason?.trim() || null },
        select: OWN_SELECT,
      });
      await this.audit.record(
        {
          action: 'CREATE',
          entity: 'AccountDeletionRequest',
          entityId: made.id,
          actorId: user.id,
          after: { status: 'REQUESTED', userId: user.id },
          reason: 'ACCOUNT_DELETION_REQUESTED',
        },
        tx,
      );
      return { row: made, created: true };
    });
    if (created) {
      await this.notifications
        .notify(
          { roles: ['ADMIN'] },
          {
            type: 'account.deletion_requested',
            titleKey: 'notif.account.deletion_requested.title',
            bodyKey: 'notif.account.deletion_requested.body',
            severity: 'WARN',
            entityType: 'AccountDeletionRequest',
            entityId: row.id,
            deepLink: '/admin/account-deletions',
            dedupeKey: `account-deletion:${row.id}`,
          },
        )
        .catch(() => undefined); // a failed alert never blocks the user's request
    }
    return { row, created };
  }

  async latest(userId: string) {
    return this.prisma.accountDeletionRequest.findFirst({
      where: { userId },
      orderBy: { requestedAt: 'desc' },
      select: { ...OWN_SELECT, reason: true, processedAt: true, note: true },
    });
  }

  /** Cancels the pending request. Idempotent: nothing pending is a 404. */
  async cancel(user: AuthUser): Promise<void> {
    await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${'account-deletion:' + user.id}))`;
      const open = await tx.accountDeletionRequest.findFirst({
        where: { userId: user.id, status: 'REQUESTED' },
        select: { id: true },
      });
      if (!open) throw new AppException('NOT_FOUND');
      const now = new Date();
      await tx.accountDeletionRequest.update({
        where: { id: open.id },
        data: { status: 'CANCELLED', processedAt: now, processedById: user.id },
      });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'AccountDeletionRequest',
          entityId: open.id,
          actorId: user.id,
          before: { status: 'REQUESTED' },
          after: { status: 'CANCELLED' },
          reason: 'ACCOUNT_DELETION_CANCELLED',
        },
        tx,
      );
    });
  }

  async list(query: AccountDeletionListQueryDto) {
    const where: Prisma.AccountDeletionRequestWhereInput = query.status
      ? { status: query.status }
      : {};
    return paginate(query, async ({ skip, take }) => {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.accountDeletionRequest.findMany({
          where,
          skip,
          take,
          orderBy: { requestedAt: query.status === 'REQUESTED' ? 'asc' : 'desc' },
          select: {
            id: true,
            status: true,
            reason: true,
            requestedAt: true,
            processedAt: true,
            processedById: true,
            note: true,
            user: {
              select: {
                id: true,
                type: true,
                mobile: true,
                email: true,
                status: true,
                employee: { select: { name: true } },
                vendorContact: { select: { name: true } },
              },
            },
          },
        }),
        this.prisma.accountDeletionRequest.count({ where }),
      ]);
      const data = rows.map(({ user, ...r }) => ({
        ...r,
        dueBy: new Date(r.requestedAt.getTime() + 30 * 86_400_000),
        user: {
          id: user.id,
          type: user.type,
          name: user.employee?.name ?? user.vendorContact?.name ?? null,
          mobile: user.mobile,
          email: user.email,
          status: user.status,
        },
      }));
      return [data, total] as const;
    });
  }

  /** Deactivates and anonymises the user, then closes the request. */
  async complete(actor: AuthUser, id: string, note?: string) {
    const req = await this.requirePending(id);
    if (req.userId === actor.id) throw new AppException('FORBIDDEN'); // another administrator must process your own request
    // Last administrator / last MD or Director guards, session revocation and task flagging live in one place.
    await this.sessions.setUserActive(actor, req.userId, false, 'ACCOUNT_DELETION');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const fresh = await tx.accountDeletionRequest.findUnique({ where: { id } });
      if (!fresh || fresh.status !== 'REQUESTED') throw this.notPending();
      const user = await tx.user.findUniqueOrThrow({
        where: { id: req.userId },
        select: { id: true, employeeId: true, vendorContactId: true },
      });
      const placeholder = `del${user.id.replace(/-/g, '').slice(0, 12)}`; // 15 chars, unique per user
      await tx.user.update({
        where: { id: user.id },
        data: {
          mobile: placeholder,
          email: null,
          passwordHash: null,
          twoFactorEnabled: false,
          status: 'DISABLED',
        },
      });
      if (user.employeeId) {
        await tx.employee.update({
          where: { id: user.employeeId },
          data: { name: DELETED_NAME, mobile: placeholder, email: null, isActive: false },
        });
      }
      if (user.vendorContactId) {
        await tx.vendorContact.update({
          where: { id: user.vendorContactId },
          data: { name: DELETED_NAME, mobile: placeholder, whatsapp: null, isActive: false },
        });
      }
      await tx.device.updateMany({
        where: { userId: user.id },
        data: { fcmToken: null, name: null },
      });
      await tx.otpChallenge.deleteMany({ where: { userId: user.id } });
      await tx.accountDeletionRequest.update({
        where: { id },
        data: {
          status: 'COMPLETED',
          processedAt: now,
          processedById: actor.id,
          note: note?.trim() || null,
        },
      });
      await this.audit.record(
        {
          action: 'DEACTIVATE',
          entity: 'AccountDeletionRequest',
          entityId: id,
          actorId: actor.id,
          before: { status: 'REQUESTED' },
          after: { status: 'COMPLETED', userId: user.id, anonymised: true },
          reason: 'ACCOUNT_DELETION_COMPLETED',
        },
        tx,
      );
    });
    return { id, status: 'COMPLETED' as AccountDeletionStatus, processedAt: now };
  }

  async reject(actor: AuthUser, id: string, note: string) {
    const req = await this.requirePending(id);
    if (req.userId === actor.id) throw new AppException('FORBIDDEN');
    const now = new Date();
    await this.prisma.$transaction(async (tx) => {
      const moved = await tx.accountDeletionRequest.updateMany({
        where: { id, status: 'REQUESTED' },
        data: { status: 'REJECTED', processedAt: now, processedById: actor.id, note },
      });
      if (moved.count === 0) throw this.notPending();
      await this.audit.record(
        {
          action: 'REJECT',
          entity: 'AccountDeletionRequest',
          entityId: id,
          actorId: actor.id,
          before: { status: 'REQUESTED' },
          after: { status: 'REJECTED' },
          reason: note,
        },
        tx,
      );
    });
    return { id, status: 'REJECTED' as AccountDeletionStatus, processedAt: now };
  }

  private async requirePending(id: string) {
    const req = await this.prisma.accountDeletionRequest.findUnique({
      where: { id },
      select: { id: true, userId: true, status: true },
    });
    if (!req) throw new AppException('NOT_FOUND');
    if (req.status !== 'REQUESTED') throw this.notPending();
    return req;
  }

  private notPending() {
    return new AppException('INVALID_STATE_TRANSITION', {
      entity: 'AccountDeletionRequest',
      reason: 'NOT_PENDING',
    });
  }
}
