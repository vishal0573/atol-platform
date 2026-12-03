import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';

export interface MapPointsQuery {
  kind: 'all' | 'vendors' | 'requirements';
  branchId?: string;
  vendorType?: 'OWNER' | 'BROKER' | 'BROKER_OWNER';
  limit: number;
}

const num = (d: Prisma.Decimal | null): number | null => (d === null ? null : Number(d));

/**
 * Data for the vendor and requirement map views (ATOL-630, 631). Everything is scope-filtered with the same rules as
 * the lists. Vendors are pinned at their base location, requirements at their origin and destination. Rows without
 * coordinates are returned in `notOnMap` so the screen can say so instead of silently hiding them. Vendor rates are
 * never part of a map point.
 */
@Injectable()
export class MapsPointsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
  ) {}

  async points(q: MapPointsQuery, user: AuthUser) {
    const out: {
      vendors: unknown[];
      requirements: unknown[];
      notOnMap: { kind: string; id: string; label: string }[];
    } = { vendors: [], requirements: [], notOnMap: [] };

    if (q.kind !== 'requirements') {
      const where = await this.scope.scoped<Prisma.VendorWhereInput>(user, 'Vendor', {
        deletedAt: null,
        status: 'ACTIVE',
        ...(q.vendorType ? { type: q.vendorType } : {}),
        ...(q.branchId ? { onboardingBranchId: q.branchId } : {}),
      });
      const rows = await this.prisma.vendor.findMany({
        where,
        take: q.limit,
        orderBy: { firm: 'asc' },
        select: {
          id: true,
          firm: true,
          type: true,
          score: true,
          onboardingBranchId: true,
          baseLocation: { select: { name: true, state: true, lat: true, lng: true } },
        },
      });
      for (const v of rows) {
        const lat = num(v.baseLocation?.lat ?? null);
        const lng = num(v.baseLocation?.lng ?? null);
        if (lat === null || lng === null)
          out.notOnMap.push({ kind: 'VENDOR', id: v.id, label: v.firm });
        else
          out.vendors.push({
            id: v.id,
            firm: v.firm,
            type: v.type,
            score: v.score === null ? null : Number(v.score),
            branchId: v.onboardingBranchId,
            location: v.baseLocation?.name,
            lat,
            lng,
          });
      }
    }

    if (q.kind !== 'vendors') {
      const branch = q.branchId ? { branchId: q.branchId } : {};
      const enquiries = await this.prisma.enquiry.findMany({
        where: await this.scope.scoped<Prisma.EnquiryWhereInput>(user, 'Enquiry', {
          deletedAt: null,
          status: { in: ['POSTED', 'QUOTING', 'PAUSED', 'UNDER_EVALUATION'] },
          ...branch,
        }),
        take: q.limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          number: true,
          status: true,
          branchId: true,
          enquiryLines: {
            take: 1,
            orderBy: { lineNo: 'asc' },
            select: {
              route: {
                select: {
                  origin: { select: { name: true, lat: true, lng: true } },
                  destination: { select: { name: true, lat: true, lng: true } },
                },
              },
            },
          },
        },
      });
      const placements = await this.prisma.placement.findMany({
        where: await this.scope.scoped<Prisma.PlacementWhereInput>(user, 'Placement', {
          deletedAt: null,
          status: { in: ['POSTED', 'QUOTES_RECEIVED', 'VENDOR_SELECTED', 'PARTIALLY_PLACED'] },
          ...branch,
        }),
        take: q.limit,
        orderBy: { createdAt: 'desc' },
        select: {
          id: true,
          number: true,
          status: true,
          branchId: true,
          route: {
            select: {
              origin: { select: { name: true, lat: true, lng: true } },
              destination: { select: { name: true, lat: true, lng: true } },
            },
          },
        },
      });
      const items = [
        ...enquiries.map((e) => ({ kind: 'ENQUIRY', ...e, route: e.enquiryLines[0]?.route })),
        ...placements.map((p) => ({ kind: 'PLACEMENT', ...p })),
      ];
      for (const r of items) {
        const o = r.route?.origin;
        const d = r.route?.destination;
        const ok = o && d && o.lat !== null && o.lng !== null && d.lat !== null && d.lng !== null;
        if (!ok) {
          out.notOnMap.push({ kind: r.kind, id: r.id, label: r.number });
          continue;
        }
        out.requirements.push({
          kind: r.kind,
          id: r.id,
          number: r.number,
          status: r.status,
          branchId: r.branchId,
          origin: { name: o.name, lat: num(o.lat), lng: num(o.lng) },
          destination: { name: d.name, lat: num(d.lat), lng: num(d.lng) },
        });
      }
    }
    return out;
  }
}
