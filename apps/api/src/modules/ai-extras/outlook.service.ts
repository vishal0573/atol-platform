import { Injectable } from '@nestjs/common';
import { formatInTimeZone } from 'date-fns-tz';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { SettingsService } from '../config/settings.service';
import { seasonalOutlook } from './domain/outlook';

const TZ = 'Asia/Kolkata';

/** Rate trend outlook (ATOL-621): seasonal statistic from placed rates, at least 12 months, labelled indicative. */
@Injectable()
export class OutlookService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
  ) {}

  async outlook(q: { routeId: string; vehicleTypeId: string }, user: AuthUser) {
    const flags = await this.settings.get('ai.extras');
    if (!flags.rateOutlook) throw new AppException('AI_DISABLED');
    const route = await this.prisma.route.findUnique({
      where: { id: q.routeId },
      select: {
        id: true,
        origin: { select: { name: true } },
        destination: { select: { name: true } },
      },
    });
    if (!route) throw new AppException('NOT_FOUND');
    const from = new Date(Date.now() - 36 * 31 * 86_400_000);
    const rows = await this.prisma.rateHistory.findMany({
      where: {
        routeId: q.routeId,
        vehicleTypeId: q.vehicleTypeId,
        isInternal: false,
        placedAt: { gte: from },
        // history is company data: outside the company scope only the caller's branches count
        ...(user.scope.company ? {} : { branchId: { in: user.scope.branchIds } }),
      },
      select: { ratePaise: true, placedAt: true },
      take: 20_000,
    });
    const byMonth = new Map<string, { sum: number; n: number }>();
    for (const r of rows) {
      const m = formatInTimeZone(r.placedAt, TZ, 'yyyy-MM');
      const cur = byMonth.get(m) ?? { sum: 0, n: 0 };
      cur.sum += Number(r.ratePaise);
      cur.n += 1;
      byMonth.set(m, cur);
    }
    const outlook = seasonalOutlook(
      [...byMonth].map(([month, v]) => ({ month, avgPaise: Math.round(v.sum / v.n), n: v.n })),
    );
    return {
      route: `${route.origin.name} - ${route.destination.name}`,
      ...outlook,
      note: 'Indicative seasonal estimate from past placed rates. Not a quote and not a promise.',
    };
  }
}
