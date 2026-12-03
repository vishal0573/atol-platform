import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { paginate } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import { SettingsService } from '../config/settings.service';
import { AiService } from '../ai/ai.service';
import { buildWaRateContent, WA_RATE_SCHEMA, WA_RATE_SYSTEM } from '../ai/features/wa-rate';
import { NotificationsService } from '../notifications/notifications.service';
import { QuotesService } from '../quotes/quotes.service';
import { RatesService } from '../rates/rates.service';
import { InboundHandler } from '../whatsapp/inbound.handler';
import { evaluateOutlier, isFlagged, OutlierResult } from './domain/outlier';
import { parseRateMessage } from './domain/rate-parser';
import type { ConfirmDraftDto, DraftListQueryDto } from './dto/rate-reading.dto';

/** A draft belongs to the branch of the requirement it answers (or the conversation's branch). */
registerScopeRule('QuoteDraft', { branch: 'branchId' });

export interface Candidate {
  kind: 'enquiry' | 'placement';
  id: string;
  number: string;
  routeId: string;
  vehicleTypeId: string;
  branchId: string;
  ownerId: string;
  route: string;
  vehicle: string;
  qty: number;
}

export interface RateReadInput {
  waMessageId: string;
  conversationId: string;
  vendorId: string;
  body: string | null;
  receivedAt: Date;
  linkedEnquiryId?: string | null;
  linkedPlacementId?: string | null;
  assignedToId?: string | null;
}

const OPEN_PLACEMENT = ['POSTED', 'QUOTES_RECEIVED'] as const;
const OPEN_ENQUIRY = ['POSTED', 'QUOTING'] as const;
const NUMBERISH = /\d|hazar|hajar|lakh|lac|हज़ार|हजार|लाख|\bk\b|[०-९]/i;

@Injectable()
export class RateReadingService implements OnModuleInit {
  private readonly logger = new Logger(RateReadingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly ai: AiService,
    private readonly rates: RatesService,
    private readonly quotes: QuotesService,
    private readonly notifications: NotificationsService,
    private readonly inbound: InboundHandler,
  ) {}

  /** Hooks into the WhatsApp inbound handler (the handler works without this module). */
  onModuleInit(): void {
    this.inbound.setRateReader((i) => this.read(i));
  }

  // ------------------------------------------------------------------ candidates and benchmark

  async candidatesFor(vendorId: string): Promise<Candidate[]> {
    const rows = await this.prisma.requirementRecipient.findMany({
      where: {
        vendorId,
        kind: 'VENDOR',
        deliveryStatus: { not: 'SUPPRESSED' },
        contactStatus: { notIn: ['DECLINED'] },
        OR: [
          {
            placement: {
              deletedAt: null,
              status: { in: [...OPEN_PLACEMENT] },
              deadlineAt: { gt: new Date() },
            },
          },
          { enquiry: { deletedAt: null, status: { in: [...OPEN_ENQUIRY] } } },
        ],
      },
      take: 20,
      orderBy: { createdAt: 'desc' },
      select: {
        placement: {
          select: {
            id: true,
            number: true,
            routeId: true,
            vehicleTypeId: true,
            branchId: true,
            ownerId: true,
            qtyRequired: true,
            route: {
              select: {
                origin: { select: { name: true } },
                destination: { select: { name: true } },
              },
            },
            vehicleType: { select: { name: true } },
          },
        },
        enquiry: {
          select: {
            id: true,
            number: true,
            branchId: true,
            ownerId: true,
            quoteDeadlineAt: true,
            enquiryLines: {
              take: 2,
              orderBy: { lineNo: 'asc' },
              select: {
                qty: true,
                routeId: true,
                vehicleTypeId: true,
                route: {
                  select: {
                    origin: { select: { name: true } },
                    destination: { select: { name: true } },
                  },
                },
                vehicleType: { select: { name: true } },
              },
            },
          },
        },
      },
    });
    const out: Candidate[] = [];
    for (const r of rows) {
      if (r.placement) {
        const p = r.placement;
        out.push({
          kind: 'placement',
          id: p.id,
          number: p.number,
          routeId: p.routeId,
          vehicleTypeId: p.vehicleTypeId,
          branchId: p.branchId,
          ownerId: p.ownerId,
          route: `${p.route.origin.name} - ${p.route.destination.name}`,
          vehicle: p.vehicleType.name,
          qty: p.qtyRequired,
        });
      } else if (r.enquiry) {
        const e = r.enquiry;
        const l = e.enquiryLines[0];
        // a multi-line enquiry cannot be answered with one rate: the person picks the line in the grid
        if (!l || e.enquiryLines.length !== 1) continue;
        if (e.quoteDeadlineAt && e.quoteDeadlineAt.getTime() <= Date.now()) continue;
        out.push({
          kind: 'enquiry',
          id: e.id,
          number: e.number,
          routeId: l.routeId,
          vehicleTypeId: l.vehicleTypeId,
          branchId: e.branchId,
          ownerId: e.ownerId,
          route: `${l.route.origin.name} - ${l.route.destination.name}`,
          vehicle: l.vehicleType.name,
          qty: l.qty,
        });
      }
    }
    return out;
  }

  /** Rate against the 3-month benchmark of the requirement's route and vehicle type. */
  async outlierFor(
    routeId: string,
    vehicleTypeId: string,
    ratePaise: number,
  ): Promise<OutlierResult> {
    const cfg = await this.settings.get('quote.outlier');
    const b = await this.rates.benchmark(routeId, vehicleTypeId);
    return evaluateOutlier(ratePaise, b.m3 ? { avgPaise: b.m3.avgPaise, n: b.m3.n } : null, cfg);
  }

  // ------------------------------------------------------------------ reading

  /** Called by the inbound handler for a vendor message that is not an unambiguous bare rate. Never throws. */
  async read(i: RateReadInput): Promise<void> {
    try {
      await this.doRead(i);
    } catch (e) {
      this.logger.warn(`rate reading of ${i.waMessageId} failed: ${String(e)}`);
    }
  }

  private async doRead(i: RateReadInput): Promise<'DRAFT' | 'NONE' | 'EXISTS'> {
    const cfg = await this.settings.get('wa.rateReading');
    if (!cfg.enabled || !i.body) return 'NONE';
    if (
      await this.prisma.quoteDraft.findUnique({
        where: { waMessageId: i.waMessageId },
        select: { id: true },
      })
    )
      return 'EXISTS';
    const rules = parseRateMessage(i.body);
    if (rules.notAvailable) return 'NONE';
    const candidates = await this.candidatesFor(i.vendorId);
    if (!candidates.length) return 'NONE';

    let rupees: number | null = null;
    let confidence = 0;
    let method: 'RULE' | 'AI' = 'RULE';
    let qty = rules.qty;
    let remarks = rules.remarks;
    let reqNo: string | null = null;
    let aiRequestId: string | undefined;
    const single = rules.rates.length === 1 ? rules.rates[0] : undefined;
    if (single) {
      rupees = single.rupees;
      confidence = single.confidence;
    } else if (cfg.useAi && NUMBERISH.test(i.body) && i.body.length <= 600) {
      // rules found nothing or several amounts: the AI gateway (gate, budget, masking, validation) may read it
      const vendor = await this.prisma.vendor.findUnique({
        where: { id: i.vendorId },
        select: { firm: true },
      });
      const res = await this.ai.run({
        feature: 'wa.rate',
        system: WA_RATE_SYSTEM,
        content: buildWaRateContent({
          text: i.body,
          vendorName: vendor?.firm ?? 'vendor',
          openRequirements: candidates.map((c) => ({
            number: c.number,
            route: c.route,
            vehicle: c.vehicle,
            qty: c.qty,
          })),
          receivedAt: i.receivedAt.toISOString(),
        }),
        schema: WA_RATE_SCHEMA,
        maxTokens: 600,
        temperature: 0.1,
        source: 'whatsapp',
        sourceConsent: true,
        entity: { type: 'WaMessage', id: i.waMessageId },
        mask: { keepVehicles: true },
      });
      if (res.ok && res.data.is_rate_message) {
        aiRequestId = res.requestId;
        // req_no must be one of the open requirements, else it is dropped (design 06 section 4 guardrails)
        const valid = res.data.quotes.filter(
          (q) => !q.req_no || candidates.some((c) => c.number === q.req_no),
        );
        const q = valid.length === 1 ? valid[0] : valid.find((x) => x.req_no && x.rate_inr);
        if (q && valid.length === 1 && q.rate_basis !== 'per_tonne' && q.rate_basis !== 'per_km') {
          rupees = q.rate_inr;
          confidence = Math.min(q.confidence, res.data.confidence);
          method = 'AI';
          reqNo = q.req_no ?? null;
          qty = q.quantity ?? qty;
          remarks = q.remarks ?? remarks;
        }
      }
    }
    if (rupees === null || confidence < cfg.minConfidence) return 'NONE';

    // which requirement: the AI's match, the conversation's linked one, else the only open one; otherwise the person picks
    const byNo = reqNo ? candidates.find((c) => c.number === reqNo) : undefined;
    const linked = candidates.find((c) =>
      c.kind === 'placement' ? i.linkedPlacementId === c.id : i.linkedEnquiryId === c.id,
    );
    const target = byNo ?? linked ?? (candidates.length === 1 ? candidates[0] : undefined);
    const ratePaise = rupees * 100;
    const outlier = target
      ? await this.outlierFor(target.routeId, target.vehicleTypeId, ratePaise)
      : null;
    const conv = await this.prisma.waConversation.findUnique({
      where: { id: i.conversationId },
      select: { branchId: true },
    });
    const branchId = target?.branchId ?? conv?.branchId ?? candidates[0]?.branchId ?? null;

    let draft;
    try {
      draft = await this.prisma.quoteDraft.create({
        data: {
          waMessageId: i.waMessageId,
          conversationId: i.conversationId,
          vendorId: i.vendorId,
          placementId: target?.kind === 'placement' ? target.id : undefined,
          enquiryId: target?.kind === 'enquiry' ? target.id : undefined,
          branchId,
          vehicleTypeId: target?.vehicleTypeId,
          ratePaise: BigInt(ratePaise),
          qtyAvailable: qty ?? undefined,
          remarks: remarks?.slice(0, 300),
          method,
          confidence: Math.round(confidence * 100) / 100,
          candidates: candidates as unknown as Prisma.InputJsonValue,
          outlier: (outlier ?? undefined) as unknown as Prisma.InputJsonValue,
          isOutlier: !!outlier && isFlagged(outlier),
          aiRequestId,
        },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') return 'EXISTS';
      throw e;
    }
    await this.prisma.waMessage.update({
      where: { id: i.waMessageId },
      data: {
        aiExtract: {
          source: 'rate-reading',
          draftId: draft.id,
          method,
          ratePaise,
          confidence,
        } as Prisma.InputJsonValue,
      },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'QuoteDraft',
      entityId: draft.id,
      branchId,
      after: { vendorId: i.vendorId, ratePaise, method, confidence, outlier: outlier?.level },
    });
    await this.notifyOwner(draft.id, i, target ?? undefined, ratePaise, outlier);
    return 'DRAFT';
  }

  private async notifyOwner(
    draftId: string,
    i: RateReadInput,
    target: Candidate | undefined,
    ratePaise: number,
    outlier: OutlierResult | null,
  ) {
    const employeeId = target?.ownerId ?? i.assignedToId;
    if (!employeeId) return;
    const user = await this.prisma.user.findFirst({
      where: { employeeId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!user) return;
    const vendor = await this.prisma.vendor.findUnique({
      where: { id: i.vendorId },
      select: { firm: true },
    });
    const flagged = !!outlier && isFlagged(outlier);
    await this.notifications.notify(
      { userIds: [user.id] },
      {
        type: 'wa.rate_draft',
        titleKey: flagged ? 'notif.wa.rate_draft_flagged.title' : 'notif.wa.rate_draft.title',
        bodyKey: flagged ? 'notif.wa.rate_draft_flagged.body' : 'notif.wa.rate_draft.body',
        params: {
          vendor: vendor?.firm ?? '',
          rate: `Rs ${Math.round(ratePaise / 100).toLocaleString('en-IN')}`,
          variance: outlier?.variancePct ?? 0,
        },
        severity: flagged ? 'WARN' : 'INFO',
        entityType: 'QuoteDraft',
        entityId: draftId,
        deepLink: `/whatsapp/rate-drafts/${draftId}`,
        dedupeKey: `wa-draft:${draftId}`,
      },
    );
  }

  // ------------------------------------------------------------------ API

  private view(
    d: Prisma.QuoteDraftGetPayload<object>,
    extra: { vendor?: string | null; text?: string | null } = {},
  ) {
    return {
      id: d.id,
      status: d.status,
      vendorId: d.vendorId,
      vendor: extra.vendor ?? null,
      messageText: extra.text ?? null,
      waMessageId: d.waMessageId,
      conversationId: d.conversationId,
      placementId: d.placementId,
      enquiryId: d.enquiryId,
      ratePaise: Number(d.ratePaise),
      qtyAvailable: d.qtyAvailable,
      remarks: d.remarks,
      method: d.method,
      confidence: Number(d.confidence),
      candidates: d.candidates,
      outlier: d.outlier,
      isOutlier: d.isOutlier,
      quoteId: d.quoteId,
      createdAt: d.createdAt,
    };
  }

  async list(q: DraftListQueryDto, user: AuthUser) {
    const where = await this.scope.scoped<Prisma.QuoteDraftWhereInput>(user, 'QuoteDraft', {
      status: q.status ?? 'DRAFT',
      ...(q.vendorId ? { vendorId: q.vendorId } : {}),
      ...(q.flagged ? { isOutlier: true } : {}),
    });
    return paginate(q, async ({ skip, take }) => {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.quoteDraft.findMany({ where, skip, take, orderBy: { createdAt: 'desc' } }),
        this.prisma.quoteDraft.count({ where }),
      ]);
      const vendors = await this.prisma.vendor.findMany({
        where: { id: { in: rows.map((r) => r.vendorId) } },
        select: { id: true, firm: true },
      });
      const msgs = await this.prisma.waMessage.findMany({
        where: { id: { in: rows.map((r) => r.waMessageId) } },
        select: { id: true, body: true },
      });
      const vn = new Map(vendors.map((v) => [v.id, v.firm]));
      const mt = new Map(msgs.map((m) => [m.id, m.body]));
      return [
        rows.map((r) => this.view(r, { vendor: vn.get(r.vendorId), text: mt.get(r.waMessageId) })),
        total,
      ] as const;
    });
  }

  /** Runs the reader again on a stored message (staff with `wa.reply`, scope of the conversation). */
  async extract(waMessageId: string, user: AuthUser) {
    const m = await this.prisma.waMessage.findUnique({
      where: { id: waMessageId },
      select: { id: true, direction: true, body: true, timestamp: true, conversationId: true },
    });
    if (!m || m.direction !== 'IN') throw new AppException('NOT_FOUND');
    const conv = await this.scope.requireVisible(
      user,
      'WaConversation',
      (where) => this.prisma.waConversation.findFirst({ where }),
      { id: m.conversationId },
    );
    if (!conv.vendorId) throw new AppException('VALIDATION_FAILED');
    const existing = await this.prisma.quoteDraft.findUnique({ where: { waMessageId } });
    if (existing && existing.status !== 'DRAFT')
      return { draft: this.view(existing), created: false };
    if (existing) await this.prisma.quoteDraft.delete({ where: { id: existing.id } });
    const res = await this.doRead({
      waMessageId,
      conversationId: conv.id,
      vendorId: conv.vendorId,
      body: m.body,
      receivedAt: m.timestamp,
      linkedEnquiryId: conv.linkedEnquiryId,
      linkedPlacementId: conv.linkedPlacementId,
      assignedToId: conv.assignedToId,
    });
    const draft = await this.prisma.quoteDraft.findUnique({ where: { waMessageId } });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'WaMessage',
      entityId: waMessageId,
      actorId: user.id,
      branchId: conv.branchId,
      after: { extractRate: res },
    });
    return { draft: draft ? this.view(draft) : null, created: res === 'DRAFT' };
  }

  async dismiss(id: string, user: AuthUser) {
    const d = await this.scope.requireVisible(
      user,
      'QuoteDraft',
      (where) => this.prisma.quoteDraft.findFirst({ where }),
      { id },
    );
    if (d.status === 'DISMISSED') return this.view(d);
    if (d.status !== 'DRAFT') throw new AppException('INVALID_STATE_TRANSITION');
    const row = await this.prisma.quoteDraft.update({
      where: { id },
      data: { status: 'DISMISSED', decidedById: user.id, decidedAt: new Date() },
    });
    await this.audit.record({
      action: 'REJECT',
      entity: 'QuoteDraft',
      entityId: id,
      actorId: user.id,
      branchId: d.branchId,
      before: { status: 'DRAFT' },
      after: { status: 'DISMISSED' },
    });
    return this.view(row);
  }

  /**
   * A person confirms the draft: only now a quote exists (source WA_REPLY, assisted, entered by this user). A strong
   * outlier needs an explicit `confirmOutlier`; a blacklisted vendor is refused by the quote service itself.
   */
  async confirm(dto: ConfirmDraftDto, user: AuthUser) {
    const d = await this.scope.requireVisible(
      user,
      'QuoteDraft',
      (where) => this.prisma.quoteDraft.findFirst({ where }),
      { id: dto.draftId },
    );
    if (d.status === 'CONFIRMED')
      return { draft: this.view(d), quoteId: d.quoteId, created: false };
    if (d.status !== 'DRAFT') throw new AppException('INVALID_STATE_TRANSITION');

    const placementId = dto.placementId ?? d.placementId ?? undefined;
    const enquiryId = dto.enquiryId ?? d.enquiryId ?? undefined;
    if (!!placementId === !!enquiryId) throw new AppException('VALIDATION_FAILED');
    const cands = (d.candidates ?? []) as unknown as Candidate[];
    const chosen = cands.find((c) => (placementId ? c.id === placementId : c.id === enquiryId));
    if (!chosen && !(placementId === d.placementId && enquiryId === d.enquiryId))
      throw new AppException('NOT_FOUND');
    // the person confirming must be able to see that requirement (scope), like any other quote entry
    if (placementId)
      await this.scope.requireVisible(
        user,
        'Placement',
        (w) => this.prisma.placement.findFirst({ where: w, select: { id: true } }),
        { id: placementId },
      );
    else
      await this.scope.requireVisible(
        user,
        'Enquiry',
        (w) => this.prisma.enquiry.findFirst({ where: w, select: { id: true } }),
        { id: enquiryId },
      );

    const ratePaise = dto.ratePaise ?? Number(d.ratePaise);
    const target = chosen ?? cands.find((c) => c.id === (placementId ?? enquiryId));
    const outlier = target
      ? await this.outlierFor(target.routeId, target.vehicleTypeId, ratePaise)
      : null;
    if (outlier?.level === 'STRONG' && !dto.confirmOutlier)
      throw new AppException('CONFIRMATION_REQUIRED', {
        reason: 'OUTLIER_STRONG',
        variancePct: outlier.variancePct,
      });

    const res = await this.quotes.submitFromChannel({
      vendorId: d.vendorId,
      placementId,
      enquiryId,
      source: 'WHATSAPP_REPLY',
      ratePaise,
      qtyAvailable: dto.qtyAvailable ?? d.qtyAvailable ?? undefined,
      remarks: dto.remarks ?? d.remarks ?? undefined,
      clientRequestId: `draft:${d.id}`,
      confirmedByUserId: user.id,
    });
    const quoteId = (res.quote as { id?: string }).id ?? null;
    const row = await this.prisma.quoteDraft.update({
      where: { id: d.id },
      data: {
        status: 'CONFIRMED',
        quoteId,
        decidedById: user.id,
        decidedAt: new Date(),
        placementId,
        enquiryId,
        ratePaise: BigInt(ratePaise),
        outlier: (outlier ?? undefined) as unknown as Prisma.InputJsonValue,
        isOutlier: !!outlier && isFlagged(outlier),
      },
    });
    await this.audit.record({
      action: 'APPROVE',
      entity: 'QuoteDraft',
      entityId: d.id,
      actorId: user.id,
      branchId: d.branchId,
      before: { status: 'DRAFT', ratePaise: Number(d.ratePaise) },
      after: {
        status: 'CONFIRMED',
        quoteId,
        ratePaise,
        outlier: outlier?.level,
        confirmedOutlier: !!dto.confirmOutlier,
      },
    });
    return { draft: this.view(row), quoteId, created: res.created, warnings: res.warnings };
  }
}
