import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { canSeeVendorRate } from '../../common/field-mask/field-groups';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { AiService } from '../ai/ai.service';
import { reasonsAreFaithful, SUGGEST_SCHEMA, SUGGEST_SYSTEM } from '../ai/features/vendor-suggest';
import { SettingsService } from '../config/settings.service';
import { MatchingService } from '../supply/matching/matching.service';
import { BlacklistLookupService } from '../supply/blacklist-lookup.service';

interface Stats {
  trips: number;
  avgPaise: number | null;
  lastPaise: number | null;
  lowestPaise: number | null;
  lastAt: Date | null;
}

const rs = (paise: number): string => `Rs ${Math.round(paise / 100).toLocaleString('en-IN')}`;

/**
 * Vendor suggestions for an open requirement (ATOL-621, design 06 section 9). Eligibility and order are computed by the
 * platform (matching score, then route history); the AI only words the reason and can never change order or
 * membership. Blacklisted, suspended and inactive vendors are never candidates. Vendor rates are shown to, and sent
 * to the AI for, callers who may see them (`rates.view` or allocation duty) only.
 */
@Injectable()
export class VendorSuggestService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly matching: MatchingService,
    private readonly blacklist: BlacklistLookupService,
    private readonly ai: AiService,
    private readonly settings: SettingsService,
  ) {}

  private async requirement(user: AuthUser, q: { placementId?: string; enquiryId?: string }) {
    if (!!q.placementId === !!q.enquiryId) throw new AppException('VALIDATION_FAILED');
    if (q.placementId) {
      const p = await this.scope.requireVisible(
        user,
        'Placement',
        (where) =>
          this.prisma.placement.findFirst({
            where,
            select: {
              number: true,
              branchId: true,
              vehicleTypeId: true,
              qtyRequired: true,
              loadingAt: true,
              routeId: true,
              route: { select: { originId: true, destinationId: true } },
            },
          }),
        { id: q.placementId, deletedAt: null },
      );
      return { ...p, kind: 'placement' as const };
    }
    const e = await this.scope.requireVisible(
      user,
      'Enquiry',
      (where) =>
        this.prisma.enquiry.findFirst({
          where,
          select: {
            number: true,
            branchId: true,
            enquiryLines: {
              take: 1,
              orderBy: { lineNo: 'asc' },
              select: {
                qty: true,
                vehicleTypeId: true,
                routeId: true,
                loadingAt: true,
                route: { select: { originId: true, destinationId: true } },
              },
            },
          },
        }),
      { id: q.enquiryId, deletedAt: null },
    );
    const l = e.enquiryLines[0];
    if (!l) throw new AppException('VALIDATION_FAILED');
    return {
      number: e.number,
      branchId: e.branchId,
      vehicleTypeId: l.vehicleTypeId,
      qtyRequired: l.qty,
      loadingAt: l.loadingAt ?? new Date(),
      routeId: l.routeId,
      route: l.route,
      kind: 'enquiry' as const,
    };
  }

  private async stats(
    vendorIds: string[],
    routeId: string,
    vehicleTypeId: string,
  ): Promise<Map<string, Stats>> {
    const rows = await this.prisma.rateHistory.findMany({
      where: { vendorId: { in: vendorIds }, routeId, vehicleTypeId, isInternal: false },
      select: { vendorId: true, ratePaise: true, placedAt: true },
      orderBy: { placedAt: 'desc' },
      take: 2000,
    });
    const out = new Map<string, Stats>();
    for (const r of rows) {
      if (!r.vendorId) continue;
      const rate = Number(r.ratePaise);
      const cur = out.get(r.vendorId);
      if (!cur)
        out.set(r.vendorId, {
          trips: 1,
          avgPaise: rate,
          lastPaise: rate,
          lowestPaise: rate,
          lastAt: r.placedAt,
        });
      else {
        cur.avgPaise = Math.round(((cur.avgPaise as number) * cur.trips + rate) / (cur.trips + 1));
        cur.lowestPaise = Math.min(cur.lowestPaise as number, rate);
        cur.trips += 1;
      }
    }
    return out;
  }

  async suggest(q: { placementId?: string; enquiryId?: string }, user: AuthUser) {
    const flags = await this.settings.get('ai.extras');
    if (!flags.vendorSuggest) throw new AppException('AI_DISABLED');
    const req = await this.requirement(user, q);
    const matched = await this.matching.matchDetailed({
      fromLocationId: req.route.originId,
      toLocationId: req.route.destinationId,
      vehicleTypeId: req.vehicleTypeId,
      branchId: req.branchId,
      date: req.loadingAt,
    });
    const candidates = [...matched.recipients, ...matched.notIncluded].filter((r) => r.vendorId);
    const ids = [...new Set(candidates.map((c) => c.vendorId as string))];
    const blocked = await this.blacklist.vendorsBlocked(ids);
    const vendors = await this.prisma.vendor.findMany({
      where: { id: { in: ids }, deletedAt: null, status: 'ACTIVE', isActive: true },
      select: {
        id: true,
        firm: true,
        type: true,
        score: true,
        baseLocation: { select: { name: true } },
      },
    });
    const byId = new Map(vendors.filter((v) => !blocked.has(v.id)).map((v) => [v.id, v]));
    const stats = await this.stats([...byId.keys()], req.routeId, req.vehicleTypeId);
    const rates = canSeeVendorRate(user);

    const ranked = candidates
      .filter((c) => byId.has(c.vendorId as string))
      .map((c) => ({ c, v: byId.get(c.vendorId as string)!, s: stats.get(c.vendorId as string) }))
      .sort(
        (a, b) =>
          b.c.score - a.c.score ||
          (b.s?.trips ?? 0) - (a.s?.trips ?? 0) ||
          Number(b.v.score ?? 0) - Number(a.v.score ?? 0) ||
          a.v.firm.localeCompare(b.v.firm),
      )
      .slice(0, 10);

    const lang = user.language;
    const rows = ranked.map((r, i) => {
      const trips = r.s?.trips ?? 0;
      const facts: string[] = [];
      const factsHi: string[] = [];
      if (trips) {
        facts.push(`${trips} trip${trips === 1 ? '' : 's'} on this route`);
        factsHi.push(`इस रूट पर ${trips} ट्रिप`);
        if (rates && r.s?.avgPaise) {
          facts.push(`average rate ${rs(r.s.avgPaise)}`);
          factsHi.push(`औसत रेट ${rs(r.s.avgPaise)}`);
        }
      } else {
        facts.push('no trips on this route yet, matched by coverage');
        factsHi.push('इस रूट पर अभी ट्रिप नहीं, कवरेज से मैच');
      }
      return {
        vendorId: r.v.id,
        firm: r.v.firm,
        type: r.v.type,
        baseCity: r.v.baseLocation?.name ?? null,
        rank: i + 1,
        approved: r.c.approved,
        reasons: r.c.reasons,
        stats: {
          trips,
          lastTripAt: r.s?.lastAt ?? null,
          ...(rates
            ? {
                avgPaise: r.s?.avgPaise ?? null,
                lastPaise: r.s?.lastPaise ?? null,
                lowestPaise: r.s?.lowestPaise ?? null,
              }
            : {}),
        },
        reason: lang === 'hi' ? factsHi.join(', ') : facts.join(', '),
        reasonSource: 'RULE' as 'RULE' | 'AI',
        caution:
          trips < 3
            ? lang === 'hi'
              ? 'इस रूट पर अनुभव कम है।'
              : 'Little history on this route.'
            : null,
      };
    });
    const withHistory = rows.filter((r) => r.stats.trips > 0).length;
    let coverageNote: string | null =
      withHistory < 3
        ? lang === 'hi'
          ? 'इस रूट के कम वेंडर हैं, रीजन के वेंडर भी जोड़ने पर विचार करें।'
          : 'Few vendors with history on this route; consider widening to region-level vendors.'
        : null;

    // the AI words the reasons for the order above; it cannot change the order or the membership
    let aiUsed = false;
    let requestId: string | undefined;
    if (rows.length) {
      const facts = ranked.map((r) => ({
        vendor_id: r.v.id,
        numbers: [
          r.s?.trips ?? 0,
          ...(rates
            ? [r.s?.avgPaise, r.s?.lastPaise, r.s?.lowestPaise]
                .filter((n): n is number => !!n)
                .flatMap((n) => [Math.round(n / 100)])
            : []),
          ...(rates
            ? [r.s?.avgPaise, r.s?.lastPaise, r.s?.lowestPaise].filter((n): n is number => !!n)
            : []),
          ...[1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        ],
      }));
      const res = await this.ai.run({
        feature: 'vendor.suggest',
        system: SUGGEST_SYSTEM,
        content: JSON.stringify({
          language: lang,
          requirement: { req_no: req.number, type: req.kind, qty: req.qtyRequired },
          candidates: ranked.map((r, i) => ({
            vendor_id: r.v.id,
            name: r.v.firm,
            type: r.v.type,
            base_city: r.v.baseLocation?.name ?? null,
            rank: i + 1,
            route_stats: {
              trips: r.s?.trips ?? 0,
              ...(rates && r.s
                ? {
                    avg_rate_inr: Math.round((r.s.avgPaise ?? 0) / 100),
                    last_rate_inr: Math.round((r.s.lastPaise ?? 0) / 100),
                    lowest_rate_inr: Math.round((r.s.lowestPaise ?? 0) / 100),
                  }
                : {}),
            },
          })),
        }),
        schema: SUGGEST_SCHEMA,
        maxTokens: 900,
        temperature: 0.2,
        source: 'none',
        userId: user.id,
        entity: {
          type: req.kind === 'placement' ? 'Placement' : 'Enquiry',
          id: (q.placementId ?? q.enquiryId) as string,
        },
        validate: (out) => reasonsAreFaithful(out, facts),
      });
      if (res.ok) {
        aiUsed = true;
        requestId = res.requestId;
        res.data.suggestions.forEach((s, i) => {
          const row = rows[i];
          if (row && s.vendor_id === row.vendorId) {
            row.reason = s.reason;
            row.reasonSource = 'AI';
            row.caution = s.caution ?? row.caution;
          }
        });
        coverageNote = res.data.coverage_note ?? coverageNote;
      }
    }
    return {
      requirement: { number: req.number, kind: req.kind },
      data: rows,
      coverageNote,
      excluded: { notEligible: ids.length - byId.size },
      aiUsed,
      requestId,
      note: 'Suggestions only: the order comes from the platform; choosing a vendor is your action.',
    };
  }
}
