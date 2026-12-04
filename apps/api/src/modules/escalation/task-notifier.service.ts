import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { NotificationsService, NotifyInput } from '../notifications/notifications.service';
import { MessagingService } from '../messaging/messaging.service';
import { RealtimeService } from '../realtime/realtime.service';

/**
 * Staff notifications for tasks (docs/design/05 EV-20 to EV-26): a PUSH per person through the messaging queue (idempotent
 * per key, so a re-run never double-sends) plus a socket hint to the person and the branch. Failures are logged, never
 * thrown into the business write.
 */
@Injectable()
export class TaskNotifier {
  private readonly logger = new Logger(TaskNotifier.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly messaging: MessagingService,
    private readonly realtime: RealtimeService,
    private readonly notifications: NotificationsService,
  ) {}

  async push(
    employeeIds: readonly string[],
    templateCode: string,
    keyBase: string,
    payload: Record<string, unknown>,
    entity: { type: string; id: string },
    channel: 'PUSH' | 'WHATSAPP' = 'PUSH',
  ): Promise<void> {
    for (const employeeId of new Set(employeeIds)) {
      try {
        await this.messaging.enqueue({
          channel,
          idempotencyKey: `${keyBase}:${employeeId}${channel === 'PUSH' ? '' : `:${channel}`}`,
          recipient: { employeeId },
          templateCode,
          payload,
          entityType: entity.type,
          entityId: entity.id,
        });
      } catch (e) {
        this.logger.warn(`push ${templateCode} to ${employeeId} failed: ${String(e)}`);
      }
    }
  }

  /**
   * In-app inbox item for each person (doc 05 EV-20 to EV-27) through `NotificationsService.notify`. `dedupeKey` is
   * mandatory so a retried job collapses to one item per person. Never throws.
   */
  async inApp(
    employeeIds: readonly string[],
    input: NotifyInput & { dedupeKey: string },
  ): Promise<void> {
    try {
      const users = await this.prisma.user.findMany({
        where: { employeeId: { in: [...new Set(employeeIds)] }, status: 'ACTIVE' },
        select: { id: true },
      });
      if (users.length) await this.notifications.notify({ userIds: users.map((u) => u.id) }, input);
    } catch (e) {
      this.logger.warn(`in-app ${input.type} failed: ${String(e)}`);
    }
  }

  /** Socket hint to each person's user room and the branch room (REST stays the source of truth). */
  async hint(
    employeeIds: readonly string[],
    branchId: string,
    event: string,
    payload: Record<string, unknown>,
  ): Promise<void> {
    try {
      const users = await this.prisma.user.findMany({
        where: { employeeId: { in: [...new Set(employeeIds)] } },
        select: { id: true },
      });
      for (const u of users) this.realtime.toUser(u.id, event, payload);
      this.realtime.toBranch(branchId, event, payload);
    } catch (e) {
      this.logger.warn(`task hint ${event} failed: ${String(e)}`);
    }
  }
}
