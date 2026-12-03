import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { decodeCursor, toCursorPage } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MessagingService } from '../messaging/messaging.service';
import type { MessageListQueryDto } from './dto/wa.dto';

/** 98xxxxxx11 style: privileged inbox users see the number, report-only users see it masked. */
export function maskPhone(v: string): string {
  const d = v.replace(/\D/g, '');
  return d.length <= 4
    ? '****'
    : `${d.slice(0, 2)}${'x'.repeat(Math.max(0, d.length - 4))}${d.slice(-2)}`;
}

const SELECT = {
  id: true,
  channel: true,
  templateId: true,
  recipientVendorContactId: true,
  recipientEmployeeId: true,
  recipientAddress: true,
  language: true,
  entityType: true,
  entityId: true,
  branchId: true,
  providerMsgId: true,
  status: true,
  attempts: true,
  errorCode: true,
  error: true,
  billable: true,
  costCategory: true,
  costPaise: true,
  queuedAt: true,
  sentAt: true,
  deliveredAt: true,
  readAt: true,
  failedAt: true,
  createdAt: true,
  template: { select: { code: true, language: true, category: true, providerStatus: true } },
} satisfies Prisma.MessageSelect;

/** Delivery and cost log (ATOL-429, M08 US-M08-06): every message with status and cost, within the caller's branches. */
@Injectable()
export class MessageLogService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
  ) {}

  private branchWhere(user: AuthUser): Prisma.MessageWhereInput {
    return user.scope.company ? {} : { branchId: { in: user.scope.branchIds } };
  }

  private present(m: Prisma.MessageGetPayload<{ select: typeof SELECT }>, user: AuthUser) {
    const privileged = user.permissions.has('wa.inbox') || user.permissions.has('wa.reply');
    return {
      ...m,
      costPaise: m.costPaise === null ? null : Number(m.costPaise),
      recipientAddress: privileged ? m.recipientAddress : maskPhone(m.recipientAddress),
    };
  }

  async list(user: AuthUser, q: MessageListQueryDto) {
    const and: Prisma.MessageWhereInput[] = [this.branchWhere(user)];
    if (q.channel) and.push({ channel: q.channel as never });
    if (q.status) and.push({ status: q.status });
    if (q.entityType) and.push({ entityType: q.entityType });
    if (q.entityId) and.push({ entityId: q.entityId });
    if (q.branchId) and.push({ branchId: q.branchId });
    if (q.templateCode) and.push({ template: { code: q.templateCode } });
    if (q.from) and.push({ createdAt: { gte: new Date(q.from) } });
    if (q.to) and.push({ createdAt: { lte: new Date(q.to) } });
    const cur = decodeCursor<{ t: string; id: string }>(q.cursor);
    if (cur?.t)
      and.push({
        OR: [
          { createdAt: { lt: new Date(cur.t) } },
          { createdAt: new Date(cur.t), id: { lt: cur.id } },
        ],
      });
    const rows = await this.prisma.message.findMany({
      where: { AND: and },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      select: SELECT,
    });
    const page = toCursorPage(rows, q.limit, (r) => ({ t: r.createdAt.toISOString(), id: r.id }));
    return { ...page, data: page.data.map((m) => this.present(m, user)) };
  }

  async get(user: AuthUser, id: string) {
    const m = await this.prisma.message.findFirst({
      where: { AND: [{ id }, this.branchWhere(user)] },
      select: SELECT,
    });
    if (!m) throw new AppException('NOT_FOUND');
    return this.present(m, user);
  }

  /** Re-queues a FAILED message (not SUPPRESSED: that is a consent decision). */
  async retry(user: AuthUser, id: string) {
    const m = await this.prisma.message.findFirst({
      where: { AND: [{ id }, this.branchWhere(user)] },
      select: { id: true, status: true },
    });
    if (!m) throw new AppException('NOT_FOUND');
    if (m.status !== 'FAILED')
      throw new AppException('INVALID_STATE_TRANSITION', { from: m.status });
    await this.messaging.retry(id);
    return this.get(user, id);
  }
}
