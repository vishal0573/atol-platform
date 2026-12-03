import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { paginate } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope/scope.service';
import { SettingsService } from '../config/settings.service';
import { AccessLogQueryDto, OutstandingQueryDto, SyncLogQueryDto } from './dto/legacy.dto';
import { INBOUND_ENTITIES, OUTBOUND_ENTITIES } from './legacy.constants';
import { LegacyConfig } from './legacy.config';

/** Read side of the integration monitor (ATOL-626/628): sync logs, access log, status, and the outstanding display feed. */
@Injectable()
export class LegacyReadService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly cfg: LegacyConfig,
    private readonly settings: SettingsService,
    private readonly scope: ScopeService,
  ) {}

  private async staleHours(): Promise<number> {
    return (await this.settings.resolve('legacy.staleAfterHours')).value as number;
  }

  syncLogs(q: SyncLogQueryDto) {
    const where: Prisma.LegacySyncLogWhereInput = {
      ...(q.status ? { status: q.status } : {}),
      ...(q.entity ? { entity: q.entity } : {}),
    };
    return paginate(q, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.legacySyncLog.findMany({
          where,
          orderBy: { startedAt: 'desc' },
          skip,
          take,
        }),
        this.prisma.legacySyncLog.count({ where }),
      ]),
    );
  }

  async syncLog(id: string) {
    const row = await this.prisma.legacySyncLog.findUnique({ where: { id } });
    if (!row) throw new AppException('NOT_FOUND');
    return row;
  }

  accessLogs(q: AccessLogQueryDto) {
    const where: Prisma.LegacyAccessLogWhereInput = q.outcome ? { outcome: q.outcome } : {};
    return paginate(q, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.legacyAccessLog.findMany({ where, orderBy: { at: 'desc' }, skip, take }),
        this.prisma.legacyAccessLog.count({ where }),
      ]),
    );
  }

  private async entityStatus(entity: string, direction: 'INBOUND' | 'OUTBOUND', since: Date) {
    const [last, lastOk, failed] = await Promise.all([
      this.prisma.legacySyncLog.findFirst({
        where: { entity, direction },
        orderBy: { startedAt: 'desc' },
        select: { id: true, status: true, startedAt: true, error: true },
      }),
      this.prisma.legacySyncLog.findFirst({
        where: { entity, direction, status: { in: ['OK', 'PARTIAL'] } },
        orderBy: { finishedAt: 'desc' },
        select: { finishedAt: true },
      }),
      this.prisma.legacySyncLog.count({
        where: { entity, direction, status: 'FAILED', startedAt: { gte: since } },
      }),
    ]);
    return {
      entity,
      direction,
      lastStatus: last?.status ?? null,
      lastRunAt: last?.startedAt ?? null,
      lastError: last?.status === 'FAILED' ? last.error : null,
      lastOkAt: lastOk?.finishedAt ?? null,
      failed24h: failed,
    };
  }

  /**
   * Status tile and monitor header. `balanceSync` (not "outstanding": that key is a confidential field name) says whether the
   * client balance feed is fresh; it carries no amounts.
   */
  async status() {
    const hours = await this.staleHours();
    const now = Date.now();
    const since = new Date(now - 24 * 3_600_000);
    // one entity at a time: a handful of queries at once keeps the connection pool small
    const entities: Awaited<ReturnType<LegacyReadService['entityStatus']>>[] = [];
    for (const spec of [
      ...INBOUND_ENTITIES.map((e) => ({ entity: e, direction: 'INBOUND' as const })),
      ...OUTBOUND_ENTITIES.map((e) => ({ entity: e, direction: 'OUTBOUND' as const })),
    ]) {
      entities.push(await this.entityStatus(spec.entity, spec.direction, since));
    }
    const bal = entities.find((e) => e.entity === 'outstanding');
    const lastSyncAt = bal?.lastOkAt ?? null;
    const [issued, consumed, revoked, rejected24h] = await Promise.all([
      this.prisma.placementToken.count({ where: { status: 'ISSUED' } }),
      this.prisma.placementToken.count({ where: { status: 'CONSUMED' } }),
      this.prisma.placementToken.count({ where: { status: { in: ['REVOKED', 'EXPIRED'] } } }),
      this.prisma.legacyAccessLog.count({ where: { outcome: 'REJECTED', at: { gte: since } } }),
    ]);
    return {
      mode: this.cfg.mode,
      enabled: this.cfg.enabled,
      apiConfigured: this.cfg.mode === 'api' ? this.cfg.apiReady : this.cfg.enabled,
      balanceSync: {
        lastSyncAt,
        stale: !lastSyncAt || now - lastSyncAt.getTime() > hours * 3_600_000,
        staleAfterHours: hours,
      },
      entities,
      tokens: { issued, consumed, closed: revoked, rejected24h },
    };
  }

  /**
   * Read-only client balances as shown on the client screen (M15 US-M15-09). Only for callers holding the `outstanding`
   * field group (403 otherwise: the data is never assembled for them), within their client data scope.
   * A client with no synced figure is `available: false` (shown as "Not available", never zero).
   */
  async outstandingFeed(user: AuthUser, q: OutstandingQueryDto) {
    if (!user.fieldGroups.has('outstanding')) throw new AppException('FIELD_NOT_ALLOWED');
    const hours = await this.staleHours();
    const cutoff = new Date(Date.now() - hours * 3_600_000);
    const and: Prisma.ClientWhereInput[] = [{ deletedAt: null }];
    if (q.q)
      and.push({
        OR: [
          { name: { contains: q.q, mode: 'insensitive' } },
          { code: { contains: q.q, mode: 'insensitive' } },
        ],
      });
    if (q.stale)
      and.push({ OR: [{ outstandingSyncedAt: null }, { outstandingSyncedAt: { lt: cutoff } }] });
    const where = await this.scope.scoped<Prisma.ClientWhereInput>(user, 'Client', { AND: and });
    const page = await paginate(q, ({ skip, take }) =>
      this.prisma.$transaction([
        this.prisma.client.findMany({
          where,
          select: {
            id: true,
            name: true,
            code: true,
            outstandingPaise: true,
            outstandingSyncedAt: true,
          },
          orderBy: [{ outstandingPaise: { sort: 'desc', nulls: 'last' } }, { name: 'asc' }],
          skip,
          take,
        }),
        this.prisma.client.count({ where }),
      ]),
    );
    return {
      ...page,
      data: page.data.map((c) => ({
        id: c.id,
        name: c.name,
        code: c.code,
        available: c.outstandingPaise !== null,
        outstandingPaise: c.outstandingPaise === null ? null : Number(c.outstandingPaise),
        syncedAt: c.outstandingSyncedAt,
        stale: !c.outstandingSyncedAt || c.outstandingSyncedAt < cutoff,
      })),
      staleAfterHours: hours,
    };
  }
}
