import { Injectable } from '@nestjs/common';
import { subDays } from 'date-fns';
import { PrismaService } from '../../common/prisma/prisma.service';
import { OutboundEntity } from './legacy.constants';
import type { CsvRow } from './legacy-csv';

export interface OutboundBatch {
  rows: CsvRow[];
  /** Cursor to store when the batch was delivered (placements_outcome only). */
  cursor: string | null;
}

/** Builds what the platform gives the legacy system: valid tokens (hashes only) and placement outcomes. */
@Injectable()
export class LegacyOutboundService {
  constructor(private readonly prisma: PrismaService) {}

  async build(entity: OutboundEntity, cursor: string | null, limit = 5000): Promise<OutboundBatch> {
    return entity === 'valid_tokens' ? this.validTokens(limit) : this.outcomes(cursor, limit);
  }

  /** Every open token, plus tokens revoked or expired in the last 7 days so the legacy side drops them. Hashes, never tokens. */
  private async validTokens(limit: number): Promise<OutboundBatch> {
    const rows = await this.prisma.placementToken.findMany({
      where: {
        tokenSha256: { not: null },
        OR: [
          { status: 'ISSUED' },
          { status: { in: ['REVOKED', 'EXPIRED'] }, updatedAt: { gte: subDays(new Date(), 7) } },
        ],
      },
      include: {
        placement: {
          select: {
            number: true,
            route: {
              select: {
                origin: { select: { name: true } },
                destination: { select: { name: true } },
              },
            },
            vehicleType: { select: { name: true } },
          },
        },
        allocation: {
          select: {
            vehicleRegNo: true,
            driverMobile: true,
            vendor: { select: { code: true, firm: true } },
          },
        },
      },
      orderBy: { issuedAt: 'asc' },
      take: limit,
    });
    const now = Date.now();
    return {
      cursor: null,
      rows: rows.map((t) => ({
        token_sha256: t.tokenSha256,
        token_hint: t.token?.slice(-4) ?? '',
        placement_no: t.placement.number,
        route: `${t.placement.route.origin.name} - ${t.placement.route.destination.name}`,
        vehicle_type: t.placement.vehicleType.name,
        vendor_code: t.allocation?.vendor?.code ?? t.allocation?.vendor?.firm ?? '',
        vehicle_reg_no: t.allocation?.vehicleRegNo ?? '',
        driver_mobile: t.allocation?.driverMobile ?? '',
        qty: 1,
        status:
          t.status === 'ISSUED' && t.expiresAt && t.expiresAt.getTime() < now
            ? 'EXPIRED'
            : t.status,
        expires_at: t.expiresAt?.toISOString() ?? '',
      })),
    };
  }

  /** Placements closed (completed, failed, cancelled) after the cursor, oldest first. */
  private async outcomes(cursor: string | null, limit: number): Promise<OutboundBatch> {
    const since = cursor ? new Date(cursor) : new Date(0);
    const rows = await this.prisma.placement.findMany({
      where: {
        closedAt: { gt: Number.isNaN(since.getTime()) ? new Date(0) : since },
        status: { in: ['COMPLETED', 'FAILED', 'CANCELLED'] },
        deletedAt: null,
      },
      select: {
        number: true,
        status: true,
        closedAt: true,
        qtyRequired: true,
        qtyConfirmed: true,
        route: {
          select: { origin: { select: { name: true } }, destination: { select: { name: true } } },
        },
        vehicleType: { select: { name: true } },
      },
      orderBy: { closedAt: 'asc' },
      take: limit,
    });
    const last = rows.at(-1)?.closedAt?.toISOString() ?? cursor;
    return {
      cursor: last,
      rows: rows.map((p) => ({
        placement_no: p.number,
        status: p.status,
        closed_at: p.closedAt?.toISOString() ?? '',
        route: `${p.route.origin.name} - ${p.route.destination.name}`,
        vehicle_type: p.vehicleType.name,
        qty_required: p.qtyRequired,
        qty_confirmed: p.qtyConfirmed,
      })),
    };
  }
}
