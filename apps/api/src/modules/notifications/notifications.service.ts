import { Injectable, Logger } from '@nestjs/common';
import { Channel, Prisma, Severity } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { decodeCursor, toCursorPage } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { RedisService } from '../../common/redis/redis.service';
import { RealtimeService } from '../realtime/realtime.service';
import { isMutableType, NOTIFICATION_TYPES } from './notification-types';

export interface NotifyTarget {
  /** Explicit recipients (user ids). */
  userIds?: string[];
  /** Everyone holding one of these role codes (company-wide, or only this branch when `branchId` is also given). */
  roles?: string[];
  /** All active staff of the branch (home branch or extra branch assignment); with `roles` it narrows them. */
  branchId?: string;
}

export interface NotifyInput {
  /** Event type, see `NOTIFICATION_TYPES`. Used for muting. */
  type: string;
  /**
   * Locale keys, resolved by each client in the viewer's language (EN + HI ship together in the clients' locale files
   * as `notif.<event>.<part>`); `params` fill the placeholders.
   */
  titleKey: string;
  bodyKey?: string;
  params?: Record<string, string | number | boolean | null>;
  severity?: 'INFO' | 'WARN' | 'CRITICAL';
  entityType?: string;
  entityId?: string;
  /** App route / `atol://` link opened when the item is tapped. */
  deepLink?: string;
  requiresAck?: boolean;
  /** Identical alerts with the same key collapse for 2 minutes per user (doc 05 section 6). */
  dedupeKey?: string;
}

export interface NotifyResult {
  created: number;
  userIds: string[];
}

const DEDUPE_SEC = 120;

export interface NotificationView {
  id: string;
  type: string;
  titleKey: string;
  bodyKey: string | null;
  params: unknown;
  severity: Severity;
  entityType: string | null;
  entityId: string | null;
  deepLink: string | null;
  requiresAck: boolean;
  acknowledgedAt: Date | null;
  readAt: Date | null;
  createdAt: Date;
}

const VIEW_SELECT = {
  id: true,
  type: true,
  titleKey: true,
  bodyKey: true,
  params: true,
  severity: true,
  entityType: true,
  entityId: true,
  deepLink: true,
  requiresAck: true,
  acknowledgedAt: true,
  readAt: true,
  createdAt: true,
} satisfies Prisma.NotificationSelect;

/**
 * In-app notifications (M16 inbox, ATOL-429). `notify` is the one entry point for other modules: it resolves the
 * recipients, honours mutes (never for CRITICAL), stores one row per user and pushes `notification.new` to the
 * user's realtime room. Best effort: a failure is logged, never thrown into the caller's business flow.
 */
@Injectable()
export class NotificationsService {
  private readonly logger = new Logger(NotificationsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly realtime: RealtimeService,
    private readonly redis: RedisService,
  ) {}

  async notify(target: NotifyTarget, input: NotifyInput): Promise<NotifyResult> {
    try {
      return await this.doNotify(target, input);
    } catch (e) {
      this.logger.error(`notify(${input.type}) failed: ${(e as Error).message}`);
      return { created: 0, userIds: [] };
    }
  }

  private async resolveUsers(target: NotifyTarget): Promise<string[]> {
    const ids = new Set<string>(target.userIds ?? []);
    const roles = target.roles?.length ? target.roles : undefined;
    if (roles || target.branchId) {
      const where: Prisma.UserWhereInput = {
        status: 'ACTIVE',
        type: 'STAFF',
        ...(roles ? { userRoles: { some: { role: { code: { in: roles } } } } } : {}),
        ...(target.branchId
          ? {
              employee: {
                OR: [
                  { homeBranchId: target.branchId },
                  { employeeBranches: { some: { branchId: target.branchId } } },
                ],
              },
            }
          : {}),
      };
      const rows = await this.prisma.user.findMany({ where, select: { id: true } });
      for (const r of rows) ids.add(r.id);
    }
    return [...ids];
  }

  private async doNotify(target: NotifyTarget, input: NotifyInput): Promise<NotifyResult> {
    let userIds = await this.resolveUsers(target);
    if (!userIds.length) return { created: 0, userIds: [] };
    const severity: Severity = input.severity ?? 'INFO';

    if (severity !== 'CRITICAL' && isMutableType(input.type)) {
      const muted = await this.prisma.notificationPreference.findMany({
        where: { userId: { in: userIds }, eventType: input.type, channel: 'INAPP', muted: true },
        select: { userId: true },
      });
      const mutedIds = new Set(muted.map((m) => m.userId));
      userIds = userIds.filter((u) => !mutedIds.has(u));
    }
    if (input.dedupeKey) {
      const keep: string[] = [];
      for (const u of userIds) {
        const fresh = await this.redis.cache
          .set(`notif:dedupe:${u}:${input.dedupeKey}`, '1', 'EX', DEDUPE_SEC, 'NX')
          .catch(() => 'OK'); // Redis trouble must not drop an alert
        if (fresh === 'OK') keep.push(u);
      }
      userIds = keep;
    }
    if (!userIds.length) return { created: 0, userIds: [] };

    const rows = await this.prisma.notification.createManyAndReturn({
      data: userIds.map((userId) => ({
        userId,
        type: input.type.slice(0, 40),
        titleKey: input.titleKey.slice(0, 80),
        bodyKey: input.bodyKey?.slice(0, 80),
        params: input.params as Prisma.InputJsonValue | undefined,
        severity,
        entityType: input.entityType?.slice(0, 40),
        entityId: input.entityId,
        deepLink: input.deepLink?.slice(0, 200),
        requiresAck: input.requiresAck ?? false,
      })),
      select: { ...VIEW_SELECT, userId: true },
    });

    const unread = await this.prisma.notification.groupBy({
      by: ['userId'],
      where: { userId: { in: userIds }, readAt: null },
      _count: { _all: true },
    });
    const counts = new Map(unread.map((u) => [u.userId, u._count._all]));
    for (const r of rows) {
      const { userId, ...view } = r;
      this.realtime.toUser(userId, 'notification.new', {
        ...view,
        unreadCount: counts.get(userId) ?? 1,
      });
    }
    return { created: rows.length, userIds };
  }

  // ------------------------------------------------------------------ inbox (the signed-in user's own items)

  async list(
    user: AuthUser,
    q: { limit: number; cursor?: string; unread?: boolean; type?: string; q?: string },
  ) {
    const and: Prisma.NotificationWhereInput[] = [{ userId: user.id }];
    if (q.unread) and.push({ readAt: null });
    if (q.type) and.push({ type: q.type });
    if (q.q?.trim()) {
      const term = `%${q.q.trim().replace(/[\\%_]/g, '\\$&')}%`;
      const hits = await this.prisma.$queryRaw<{ id: string }[]>`
        SELECT id FROM notifications
        WHERE user_id = ${user.id}::uuid AND (title_key ILIKE ${term} OR body_key ILIKE ${term} OR params::text ILIKE ${term})
        ORDER BY created_at DESC LIMIT 500`;
      and.push({ id: { in: hits.map((h) => h.id) } });
    }
    const cur = decodeCursor<{ t: string; id: string }>(q.cursor);
    if (cur?.t && cur.id) {
      const t = new Date(cur.t);
      and.push({ OR: [{ createdAt: { lt: t } }, { createdAt: t, id: { lt: cur.id } }] });
    }
    const rows = await this.prisma.notification.findMany({
      where: { AND: and },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      select: VIEW_SELECT,
    });
    const page = toCursorPage(rows, q.limit, (r) => ({ t: r.createdAt.toISOString(), id: r.id }));
    return { ...page, meta: { ...page.meta, unreadCount: await this.unreadCount(user) } };
  }

  async unreadCount(user: AuthUser): Promise<number> {
    return this.prisma.notification.count({ where: { userId: user.id, readAt: null } });
  }

  private async own(user: AuthUser, id: string) {
    const row = await this.prisma.notification.findFirst({
      where: { id, userId: user.id },
      select: { id: true, readAt: true, requiresAck: true, acknowledgedAt: true },
    });
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  async markRead(user: AuthUser, id: string): Promise<void> {
    const n = await this.own(user, id);
    if (!n.readAt)
      await this.prisma.notification.update({ where: { id }, data: { readAt: new Date() } });
    await this.pushCount(user.id);
  }

  async markAllRead(user: AuthUser): Promise<{ updated: number }> {
    const r = await this.prisma.notification.updateMany({
      where: { userId: user.id, readAt: null },
      data: { readAt: new Date() },
    });
    await this.pushCount(user.id);
    return { updated: r.count };
  }

  async acknowledge(user: AuthUser, id: string): Promise<void> {
    const n = await this.own(user, id);
    if (n.acknowledgedAt) throw new AppException('ALREADY_ACKNOWLEDGED');
    const now = new Date();
    await this.prisma.notification.update({
      where: { id },
      data: { acknowledgedAt: now, readAt: n.readAt ?? now },
    });
    await this.pushCount(user.id);
  }

  /** Keeps the bell badge of the user's other devices in step. */
  private async pushCount(userId: string): Promise<void> {
    const unreadCount = await this.prisma.notification.count({ where: { userId, readAt: null } });
    this.realtime.toUser(userId, 'notification.count', { unreadCount });
  }

  // ------------------------------------------------------------------ preferences

  async preferences(user: AuthUser) {
    const rows = await this.prisma.notificationPreference.findMany({
      where: { userId: user.id },
      select: { eventType: true, channel: true, muted: true },
    });
    return {
      data: Object.entries(NOTIFICATION_TYPES).map(([type, def]) => ({
        type,
        mutable: def.mutable,
        muted: Object.fromEntries(
          rows.filter((r) => r.eventType === type && r.muted).map((r) => [r.channel, true]),
        ),
      })),
    };
  }

  async setPreferences(
    user: AuthUser,
    items: { eventType: string; channel: Channel; muted: boolean }[],
  ): Promise<void> {
    const errors = items.flatMap((it, i) => {
      const known = it.eventType in NOTIFICATION_TYPES;
      if (!known)
        return [
          {
            field: `items.${i}.eventType`,
            code: 'ENUM',
            params: { values: Object.keys(NOTIFICATION_TYPES).join(', ') },
          },
        ];
      if (it.muted && !isMutableType(it.eventType))
        return [{ field: `items.${i}.muted`, code: 'ENUM', params: { values: 'false' } }];
      return [];
    });
    if (errors.length) throw new AppException('VALIDATION_FAILED', undefined, { errors });
    await this.prisma.$transaction(
      items.map((it) =>
        this.prisma.notificationPreference.upsert({
          where: {
            userId_eventType_channel: {
              userId: user.id,
              eventType: it.eventType,
              channel: it.channel,
            },
          },
          create: {
            userId: user.id,
            eventType: it.eventType,
            channel: it.channel,
            muted: it.muted,
          },
          update: { muted: it.muted },
        }),
      ),
    );
  }
}
