import { Inject, Injectable, Optional } from '@nestjs/common';
import { Prisma, Quote, QuoteSource } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { Page, toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ApprovalWorkflow } from '../approvals/approval-workflow.service';
import { SettingsService } from '../config/settings.service';
import { EnquiriesService } from '../enquiries/enquiries.service';
import { AllocationsService } from '../placements/allocations.service';
import { PlacementsService } from '../placements/placements.service';
import { varianceAgainst } from '../rates/domain/benchmark';
import { RatesService } from '../rates/rates.service';
import { fieldError, requireReason } from '../requirements/guards';
import { plain } from '../requirements/plain';
import { RequirementAudit } from '../requirements/requirement-audit.service';
import { RequirementEvents } from '../requirements/requirement-events.service';
import { BlacklistLookupService } from '../supply/blacklist-lookup.service';
import { LastPlacedFinding, aboveLastPlaced, costlierDetail } from './domain/last-placed';
import { lastPlacedKey, lastPlacedMany } from './last-placed.query';
import {
  EDITABLE_QUOTE,
  QuoteValues,
  REVIVABLE_QUOTE,
  capQty,
  diffQuote,
  evaluateDeadline,
  totalPaise,
} from './domain/quote.rules';
import type {
  AssistedQuoteDto,
  DeclineQuoteDto,
  MyQuotesQueryDto,
  SelectQuoteDto,
  UpdateQuoteDto,
} from './dto/quotes.dto';
import { QuoteContext, QuoteTarget, TargetRef } from './quote-context';
import { QUOTE_NOTIFIER, QuoteNotifier } from './quote-notifier';
import { presentVendorQuote } from './quote-view';

type Tx = Prisma.TransactionClient;

/** Public channel names used by the WhatsApp module; stored as the `QuoteSource` enum (FLOW, WA_REPLY). */
export type ChannelQuoteSource = 'WHATSAPP_FLOW' | 'WHATSAPP_REPLY' | 'LINK';
const CHANNEL_SOURCE: Record<ChannelQuoteSource, QuoteSource> = {
  WHATSAPP_FLOW: 'FLOW',
  WHATSAPP_REPLY: 'WA_REPLY',
  LINK: 'LINK',
};

export interface QuoteInput {
  enquiryLineId?: string;
  vehicleTypeId?: string;
  ratePaise: number;
  rate2Paise?: number;
  qtyAvailable?: number;
  availability?: 'NOW' | 'FROM_DATE' | 'NOT_AVAILABLE';
  availableAt?: string | Date;
  validTill?: string | Date;
  remarks?: string;
}

/**
 * Input of `QuotesService.submitFromChannel` (called by the WhatsApp Flow endpoint and the inbound-reply confirm).
 * `vendorId` is resolved by the caller from the verified flow token / sender. Money in paise.
 */
export interface ChannelQuoteInput extends QuoteInput {
  vendorId: string;
  placementId?: string;
  enquiryId?: string;
  source: ChannelQuoteSource;
  /** Idempotency: WhatsApp message id or flow token; a repeat returns the same quote. */
  clientRequestId?: string;
  /** Staff user who confirmed an AI-read WhatsApp reply (`WHATSAPP_REPLY`); makes the quote assisted. */
  confirmedByUserId?: string;
}

export interface QuoteResult {
  quote: ReturnType<typeof presentVendorQuote>;
  created: boolean;
  revised: boolean;
  /** QTY_CAPPED, LATE, ALREADY_QUOTED (a revision of an earlier quote of the same vendor). */
  warnings: string[];
}

interface Actor {
  userId: string | null;
  employeeId?: string | null;
  isStaff: boolean;
  canOverrideLate: boolean;
  system?: boolean;
}

interface WriteArgs {
  target: QuoteTarget;
  vendorId: string;
  input: QuoteInput;
  source: QuoteSource;
  actor: Actor;
  assisted: boolean;
  clientRequestId?: string;
  reason?: string;
  /** The revisionNo the caller saw (optimistic lock on edits). */
  expectRevision?: number;
  /** Only revise this exact quote (PATCH by id). */
  onlyQuoteId?: string;
  note?: string;
}

const lockKey = (vendorId: string, target: QuoteTarget): string =>
  `quote:${vendorId}:${target.lineId ?? target.id}`;

const lineWhere = (t: QuoteTarget): Prisma.QuoteWhereInput =>
  t.kind === 'placement' ? { placementId: t.id } : { enquiryLineId: t.lineId };

@Injectable()
export class QuotesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly ctx: QuoteContext,
    private readonly settings: SettingsService,
    private readonly rates: RatesService,
    private readonly blacklist: BlacklistLookupService,
    private readonly audit: RequirementAudit,
    private readonly events: RequirementEvents,
    private readonly placements: PlacementsService,
    private readonly enquiries: EnquiriesService,
    private readonly allocations: AllocationsService,
    private readonly approvals: ApprovalWorkflow,
    @Optional() @Inject(QUOTE_NOTIFIER) private readonly notifier?: QuoteNotifier,
  ) {}

  // ------------------------------------------------------------------ shared checks

  private asValues(i: QuoteInput, qty: number): QuoteValues {
    const availability = i.availability ?? 'NOW';
    return {
      ratePaise: i.ratePaise,
      rate2Paise: i.rate2Paise ?? null,
      qtyAvailable: qty,
      availability,
      availableAt: availability === 'FROM_DATE' && i.availableAt ? new Date(i.availableAt) : null,
      validTill: i.validTill ? new Date(i.validTill) : null,
      remarks: i.remarks ?? null,
      vehicleTypeId: i.vehicleTypeId ?? null,
    };
  }

  private assertRate(v: QuoteValues, max: number): void {
    if (v.ratePaise > max || totalPaise(v.ratePaise, v.rate2Paise) > max)
      throw fieldError('ratePaise', 'MAX', { max });
    if (v.rate2Paise && v.rate2Paise > max) throw fieldError('rate2Paise', 'MAX', { max });
    if (v.availability === 'FROM_DATE' && !v.availableAt)
      throw fieldError('availableAt', 'REQUIRED');
  }

  /** Vendor must be ACTIVE, not blacklisted, and a live recipient of this requirement. */
  private async assertVendorMayQuote(
    vendorId: string,
    target: QuoteTarget,
    asStaff: boolean,
  ): Promise<{ recipientId: string; firm: string }> {
    // three independent reads at once (ATOL-702, D-LT-3); the checks below keep the original order, so the same error wins
    const [v, blocked, recipient] = await Promise.all([
      this.prisma.vendor.findFirst({
        where: { id: vendorId, deletedAt: null },
        select: { id: true, firm: true, status: true, isActive: true },
      }),
      this.blacklist.vendorsBlocked([vendorId]),
      this.prisma.requirementRecipient.findFirst({
        where: {
          vendorId,
          kind: 'VENDOR',
          deliveryStatus: { not: 'SUPPRESSED' },
          ...(target.kind === 'enquiry' ? { enquiryId: target.id } : { placementId: target.id }),
        },
        select: { id: true },
      }),
    ]);
    if (!v) {
      if (asStaff) throw fieldError('vendorId', 'REF_NOT_FOUND');
      throw new AppException('NOT_FOUND');
    }
    if (blocked.has(vendorId) || v.status === 'BLACKLISTED') {
      throw new AppException('VENDOR_BLACKLISTED', { vendor: v.firm });
    }
    if (v.status !== 'ACTIVE' || !v.isActive) {
      if (asStaff) throw fieldError('vendorId', 'REF_INACTIVE', { vendor: v.firm });
      throw new AppException('FORBIDDEN');
    }
    if (!recipient) {
      // a vendor is never told whether a requirement exists unless it was sent to them
      if (!asStaff) throw new AppException('NOT_FOUND');
      throw fieldError('vendorId', 'VENDOR_NOT_RECIPIENT', { vendor: v.firm });
    }
    return { recipientId: recipient.id, firm: v.firm };
  }

  private deadlineCheck(
    target: QuoteTarget,
    actor: Actor,
    policy: Parameters<typeof evaluateDeadline>[0]['policy'],
  ) {
    const r = evaluateDeadline({
      now: new Date(),
      deadline: target.deadline,
      policy,
      selectionStarted: target.selectionStarted,
      canOverride: actor.canOverrideLate,
    });
    if (!r.allowed) {
      throw new AppException('QUOTE_DEADLINE_PASSED', {
        deadline: target.deadline?.toISOString(),
        number: target.number,
      });
    }
    return r;
  }

  /** Benchmark snapshot attached when the quote is written (M09 US-01.3); the grid also shows the live one. */
  private async snapshot(target: QuoteTarget, v: QuoteValues): Promise<Prisma.InputJsonValue> {
    const b = await this.rates.benchmark(target.routeId, v.vehicleTypeId ?? target.vehicleTypeId);
    const total = totalPaise(v.ratePaise, v.rate2Paise);
    return JSON.parse(
      JSON.stringify({ benchmark: b, variance: varianceAgainst(total, b), atTotalPaise: total }),
    ) as Prisma.InputJsonValue;
  }

  private anomaly(snap: Prisma.InputJsonValue): boolean {
    const last = (snap as { variance?: { last?: number | null } }).variance?.last;
    return typeof last === 'number' && Math.abs(last) > 50;
  }

  private valuesOf(q: Quote): QuoteValues {
    return {
      ratePaise: Number(q.ratePaise),
      rate2Paise: q.rate2Paise === null ? null : Number(q.rate2Paise),
      qtyAvailable: q.qtyAvailable,
      availability: q.availability,
      availableAt: q.availableAt,
      validTill: q.validTill,
      remarks: q.remarks,
      vehicleTypeId: q.vehicleTypeId,
    };
  }

  private revision(
    tx: Tx,
    quoteId: string,
    revisionNo: number,
    v: QuoteValues,
    o: { source: QuoteSource; changedById: string | null; reason?: string },
  ) {
    return tx.quoteRevision.create({
      data: {
        quoteId,
        revisionNo,
        ratePaise: v.ratePaise,
        rate2Paise: v.rate2Paise,
        qtyAvailable: v.qtyAvailable,
        availability: v.availability,
        availableAt: v.availableAt,
        remarks: v.remarks,
        source: o.source,
        changedById: o.changedById,
        reason: o.reason?.slice(0, 200),
        createdBy: o.changedById,
      },
    });
  }

  private auditRow(
    tx: Tx,
    target: QuoteTarget,
    quoteId: string,
    from: string | null,
    to: string,
    action: string,
    data: Record<string, unknown>,
    actor: Actor,
  ) {
    return this.audit.transition(tx, {
      entity: 'Quote',
      id: quoteId,
      branchId: target.branchId,
      from,
      to,
      action,
      system: actor.system,
      kind: from ? 'UPDATE' : 'CREATE',
      data: { requirement: target.number, ...data },
    });
  }

  // ------------------------------------------------------------------ write path (create or revise)

  private async write(a: WriteArgs): Promise<QuoteResult> {
    const { target, vendorId, input, actor } = a;
    const warnings: string[] = [];

    const { qty, capped } = capQty(input.qtyAvailable ?? target.qtyRequired, target.qtyRequired);
    const values = this.asValues(input, qty);
    // The reads below do not depend on each other and are all part of the access check: start them together (ATOL-702, D-LT-3: about 9 sequential round
    // trips before the transaction), then check them in the original order so the first failing rule is unchanged.
    const dupP = a.clientRequestId
      ? this.prisma.quote.findUnique({ where: { clientRequestId: a.clientRequestId } })
      : Promise.resolve(null);
    const maxP = this.settings.get('quote.maxRatePaise');
    const policyP = this.settings.get('quote.lateQuotePolicy');
    const mayP = this.assertVendorMayQuote(vendorId, target, actor.isStaff);
    for (const p of [dupP, maxP, policyP, mayP]) p.catch(() => undefined); // surfaced below, in order

    const dup = await dupP;
    if (dup) {
      if (dup.vendorId !== vendorId) throw new AppException('IDEMPOTENCY_KEY_REUSED');
      return { quote: presentVendorQuote(dup), created: false, revised: false, warnings };
    }
    if (capped) warnings.push('QTY_CAPPED');
    this.assertRate(values, await maxP);
    const { recipientId } = await mayP;
    const dl = this.deadlineCheck(target, actor, await policyP);
    if (dl.late) warnings.push('LATE');
    // The benchmark is computed only once every access and validity check has passed (it was started alongside them,
    // so a vendor who may not quote on this requirement still triggered a rate-history read). Its read is cached.
    const snap = await this.snapshot(target, values);
    const now = new Date();

    const out = await this.prisma
      .$transaction(async (tx) => {
        await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey(vendorId, target)}))`;
        const existing = await tx.quote.findFirst({
          where: {
            vendorId,
            ...lineWhere(target),
            ...(a.onlyQuoteId ? { id: a.onlyQuoteId } : {}),
            status: { in: [...REVIVABLE_QUOTE, 'SELECTED'] },
          },
          orderBy: { createdAt: 'desc' },
        });
        const revMeta = { source: a.source, changedById: actor.userId, reason: a.reason ?? a.note };
        if (!existing) {
          if (a.onlyQuoteId) throw new AppException('NOT_FOUND');
          const q = await tx.quote.create({
            data: {
              ...(target.kind === 'placement'
                ? { placementId: target.id }
                : { enquiryId: target.id, enquiryLineId: target.lineId }),
              vendorId,
              vehicleTypeId: values.vehicleTypeId,
              ratePaise: values.ratePaise,
              rate2Paise: values.rate2Paise,
              qtyAvailable: values.qtyAvailable,
              availability: values.availability,
              availableAt: values.availableAt,
              validTill: values.validTill,
              remarks: values.remarks,
              source: a.source,
              enteredById: actor.userId,
              isAssisted: a.assisted,
              isLate: dl.late,
              benchmark: snap,
              anomalyFlag: this.anomaly(snap),
              clientRequestId: a.clientRequestId ?? null,
              receivedAt: now,
              createdBy: actor.userId,
            },
          });
          await this.revision(tx, q.id, 1, values, revMeta);
          await this.auditRow(
            tx,
            target,
            q.id,
            null,
            'SUBMITTED',
            'submit',
            { vendorId, source: a.source, revisionNo: 1, late: dl.late, assisted: a.assisted },
            actor,
          );
          return { q, created: true, revised: false };
        }
        if (existing.status === 'SELECTED' || existing.lockedAt)
          throw new AppException('QUOTE_LOCKED');
        if (a.expectRevision !== undefined && a.expectRevision !== existing.revisionNo) {
          throw new AppException('VERSION_CONFLICT', {
            current: existing.revisionNo,
            provided: a.expectRevision,
          });
        }
        const changes = diffQuote(this.valuesOf(existing), values);
        if (!changes.length && existing.status === 'SUBMITTED') {
          return { q: existing, created: false, revised: false };
        }
        const revisionNo = existing.revisionNo + 1;
        const q = await tx.quote.update({
          where: { id: existing.id },
          data: {
            vehicleTypeId: values.vehicleTypeId,
            ratePaise: values.ratePaise,
            rate2Paise: values.rate2Paise,
            qtyAvailable: values.qtyAvailable,
            availability: values.availability,
            availableAt: values.availableAt,
            validTill: values.validTill,
            remarks: values.remarks,
            status: 'SUBMITTED',
            source: a.source,
            isLate: dl.late,
            isAssisted: a.assisted || existing.isAssisted,
            enteredById: actor.userId ?? existing.enteredById,
            benchmark: snap,
            anomalyFlag: this.anomaly(snap),
            revisionNo,
            receivedAt: now,
          },
        });
        await this.revision(tx, q.id, revisionNo, values, revMeta);
        await this.auditRow(
          tx,
          target,
          q.id,
          existing.status,
          'SUBMITTED',
          existing.status === 'SUBMITTED' ? 'revise' : 'resubmit',
          { vendorId, revisionNo, changes: changes.map((c) => c.field) },
          actor,
        );
        if (actor.isStaff && existing.status === 'SUBMITTED') warnings.push('ALREADY_QUOTED');
        return { q, created: false, revised: true };
      })
      .catch(async (e: unknown) => {
        // two concurrent retries of the same client request: the loser returns the winner's quote
        if (
          a.clientRequestId &&
          e instanceof Prisma.PrismaClientKnownRequestError &&
          e.code === 'P2002'
        ) {
          const dup = await this.prisma.quote.findUnique({
            where: { clientRequestId: a.clientRequestId },
          });
          if (dup) return { q: dup, created: false, revised: false };
        }
        throw e;
      });

    if (out.created || out.revised)
      await this.afterWrite(target, out.q, out.created, recipientId, actor, a.assisted);
    return {
      quote: presentVendorQuote(out.q),
      created: out.created,
      revised: out.revised,
      warnings,
    };
  }

  /** After commit: contact status, requirement state hooks, socket hints, vendor confirmation. */
  private async afterWrite(
    target: QuoteTarget,
    q: Quote,
    created: boolean,
    recipientId: string,
    actor: Actor,
    assisted: boolean,
  ): Promise<void> {
    // contact status and the requirement hook are independent; the socket hint waits for both, so a client that reacts
    // to it already sees the new requirement status
    await Promise.all([
      this.prisma.requirementRecipient
        .update({
          where: { id: recipientId },
          data: { contactStatus: 'QUOTED', respondedAt: new Date() },
        })
        .catch(() => undefined),
      target.kind === 'placement'
        ? this.placements.onFirstQuote(target.id)
        : this.enquiries.onQuoteReceived(target.id),
    ]);
    await this.events.quote(target.kind, target.id, created ? 'quote.created' : 'quote.revised', {
      quoteId: q.id,
      vendorId: q.vendorId,
      revisionNo: q.revisionNo,
      status: q.status,
    });
    if (assisted && this.notifier) {
      await this.notifier
        .assistedRecorded({
          quoteId: q.id,
          vendorId: q.vendorId,
          requirementKind: target.kind,
          requirementId: target.id,
          requirementNumber: target.number,
          ratePaise: Number(q.ratePaise) + Number(q.rate2Paise ?? 0),
          qty: q.qtyAvailable,
          enteredByUserId: actor.userId,
        })
        .catch(() => undefined);
    }
  }

  // ------------------------------------------------------------------ vendor (Partner app)

  private vendorOf(user: AuthUser): string {
    if (!user.vendorId) throw new AppException('FORBIDDEN');
    return user.vendorId;
  }

  /** Partner submits a quote; a second submit on the same line is a revision (M06 US-08). */
  async submitAsVendor(
    dto: QuoteInput & TargetRef & { clientRequestId?: string },
    user: AuthUser,
  ): Promise<QuoteResult> {
    const vendorId = this.vendorOf(user);
    const target = await this.ctx.resolve(dto);
    return this.write({
      target,
      vendorId,
      input: dto,
      source: 'APP',
      actor: { userId: user.id, isStaff: false, canOverrideLate: false },
      assisted: false,
      clientRequestId: dto.clientRequestId,
    });
  }

  private merge(q: Quote, dto: UpdateQuoteDto): QuoteInput {
    return {
      vehicleTypeId: dto.vehicleTypeId ?? q.vehicleTypeId ?? undefined,
      ratePaise: dto.ratePaise ?? Number(q.ratePaise),
      rate2Paise: dto.rate2Paise ?? (q.rate2Paise === null ? undefined : Number(q.rate2Paise)),
      qtyAvailable: dto.qtyAvailable ?? q.qtyAvailable,
      availability: dto.availability ?? q.availability,
      availableAt: dto.availableAt ?? q.availableAt ?? undefined,
      validTill: dto.validTill ?? q.validTill ?? undefined,
      remarks: dto.remarks ?? q.remarks ?? undefined,
    };
  }

  /** Edit own quote while it is live (before the deadline unless the late policy allows). */
  async updateAsVendor(id: string, dto: UpdateQuoteDto, user: AuthUser): Promise<QuoteResult> {
    const vendorId = this.vendorOf(user);
    const q = await this.prisma.quote.findFirst({ where: { id, vendorId } });
    if (!q) throw new AppException('NOT_FOUND');
    if (q.status === 'SELECTED' || q.status === 'NOT_SELECTED' || q.lockedAt)
      throw new AppException('QUOTE_LOCKED');
    if (!EDITABLE_QUOTE.includes(q.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Quote',
        from: q.status,
        action: 'edit',
      });
    }
    const target = await this.ctx.fromQuote(q, { requireOpen: true });
    return this.write({
      target,
      vendorId,
      input: this.merge(q, dto),
      source: 'APP',
      actor: { userId: user.id, isStaff: false, canOverrideLate: false },
      assisted: false,
      expectRevision: dto.revisionNo,
      onlyQuoteId: q.id,
      reason: dto.reason,
    });
  }

  async withdrawAsVendor(id: string, user: AuthUser, reason?: string) {
    const vendorId = this.vendorOf(user);
    const q = await this.prisma.quote.findFirst({ where: { id, vendorId } });
    if (!q) throw new AppException('NOT_FOUND');
    return this.withdraw(q, { userId: user.id, isStaff: false, canOverrideLate: false }, reason);
  }

  /** Staff withdraw on behalf of a vendor (until selection). */
  async withdrawAsStaff(id: string, user: AuthUser, reason?: string) {
    const q = await this.prisma.quote.findUnique({ where: { id } });
    if (!q) throw new AppException('NOT_FOUND');
    // the requirement must be inside the caller's scope: out of scope is a 404, same as `select` (ATOL-641)
    const target = await this.ctx.fromQuote(q, { requireOpen: false });
    if (target.kind === 'placement') await this.placements.loadVisible(user, target.id);
    else await this.enquiries.loadVisible(user, target.id);
    return this.withdraw(q, this.staffActor(user), reason);
  }

  private async withdraw(q: Quote, actor: Actor, reason?: string) {
    if (q.status === 'SELECTED' || q.status === 'NOT_SELECTED' || q.lockedAt)
      throw new AppException('QUOTE_LOCKED');
    if (q.status !== 'SUBMITTED') {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Quote',
        from: q.status,
        action: 'withdraw',
      });
    }
    const target = await this.ctx.fromQuote(q, { requireOpen: true });
    // a vendor may withdraw only before the deadline (doc 04 1.4); staff until selection
    if (!actor.isStaff && target.deadline && Date.now() > target.deadline.getTime()) {
      throw new AppException('QUOTE_DEADLINE_PASSED', {
        deadline: target.deadline.toISOString(),
        number: target.number,
      });
    }
    const updated = await this.prisma.$transaction(async (tx) => {
      const r = await tx.quote.updateMany({
        where: { id: q.id, status: 'SUBMITTED', revisionNo: q.revisionNo },
        data: { status: 'WITHDRAWN', revisionNo: { increment: 1 } },
      });
      if (!r.count) throw new AppException('VERSION_CONFLICT', { current: q.revisionNo });
      const next = await tx.quote.findUniqueOrThrow({ where: { id: q.id } });
      await this.revision(tx, q.id, next.revisionNo, this.valuesOf(q), {
        source: q.source,
        changedById: actor.userId,
        reason: reason ?? 'WITHDRAWN',
      });
      await this.auditRow(
        tx,
        target,
        q.id,
        'SUBMITTED',
        'WITHDRAWN',
        'withdraw',
        { vendorId: q.vendorId, revisionNo: next.revisionNo },
        actor,
      );
      return next;
    });
    await this.events.quote(target.kind, target.id, 'quote.withdrawn', {
      quoteId: q.id,
      vendorId: q.vendorId,
      revisionNo: updated.revisionNo,
      status: 'WITHDRAWN',
    });
    return presentVendorQuote(updated);
  }

  /** "Cannot supply": a DECLINED quote (rate 0), new or replacing an earlier live one (M06 US-02.3). */
  async declineAsVendor(dto: DeclineQuoteDto, user: AuthUser) {
    const vendorId = this.vendorOf(user);
    const target = await this.ctx.resolve(dto);
    const { recipientId } = await this.assertVendorMayQuote(vendorId, target, false);
    const actor: Actor = { userId: user.id, isStaff: false, canOverrideLate: false };
    const declined: QuoteValues = {
      ratePaise: 0,
      rate2Paise: null,
      qtyAvailable: 1,
      availability: 'NOT_AVAILABLE',
      availableAt: null,
      validTill: null,
      remarks: dto.reason ?? null,
      vehicleTypeId: null,
    };
    const { q, changed } = await this.prisma.$transaction(async (tx) => {
      await tx.$executeRaw`SELECT pg_advisory_xact_lock(hashtext(${lockKey(vendorId, target)}))`;
      const existing = await tx.quote.findFirst({
        where: {
          vendorId,
          ...lineWhere(target),
          status: { in: ['SUBMITTED', 'WITHDRAWN', 'DECLINED', 'SELECTED'] },
        },
        orderBy: { createdAt: 'desc' },
      });
      if (existing && (existing.status === 'SELECTED' || existing.lockedAt))
        throw new AppException('QUOTE_LOCKED');
      if (existing?.status === 'DECLINED') return { q: existing, changed: false };
      let row: Quote;
      if (existing) {
        row = await tx.quote.update({
          where: { id: existing.id },
          data: {
            status: 'DECLINED',
            availability: 'NOT_AVAILABLE',
            remarks: dto.reason ?? null,
            revisionNo: { increment: 1 },
          },
        });
        await this.revision(
          tx,
          row.id,
          row.revisionNo,
          {
            ...this.valuesOf(existing),
            availability: 'NOT_AVAILABLE',
            remarks: dto.reason ?? null,
          },
          { source: 'APP', changedById: user.id, reason: 'DECLINED' },
        );
      } else {
        row = await tx.quote.create({
          data: {
            ...(target.kind === 'placement'
              ? { placementId: target.id }
              : { enquiryId: target.id, enquiryLineId: target.lineId }),
            vendorId,
            ratePaise: 0,
            qtyAvailable: 1,
            availability: 'NOT_AVAILABLE',
            remarks: dto.reason ?? null,
            source: 'APP',
            enteredById: user.id,
            status: 'DECLINED',
            clientRequestId: dto.clientRequestId ?? null,
            createdBy: user.id,
          },
        });
        await this.revision(tx, row.id, 1, declined, {
          source: 'APP',
          changedById: user.id,
          reason: 'DECLINED',
        });
      }
      await this.auditRow(
        tx,
        target,
        row.id,
        existing?.status ?? null,
        'DECLINED',
        'decline',
        { vendorId, reason: dto.reason },
        actor,
      );
      return { q: row, changed: true };
    });
    if (changed) {
      await this.prisma.requirementRecipient.update({
        where: { id: recipientId },
        data: { contactStatus: 'DECLINED', respondedAt: new Date() },
      });
      await this.events.quote(target.kind, target.id, 'quote.declined', {
        quoteId: q.id,
        vendorId,
        revisionNo: q.revisionNo,
        status: 'DECLINED',
      });
    }
    return presentVendorQuote(q);
  }

  /** "My quotes": the caller's own quotes only. */
  async myQuotes(q: MyQuotesQueryDto, user: AuthUser): Promise<Page<unknown>> {
    const vendorId = this.vendorOf(user);
    const where: Prisma.QuoteWhereInput = {
      vendorId,
      ...(q.status ? { status: q.status as never } : {}),
    };
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.quote.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        ...toSkipTake(q),
        include: {
          placement: { select: { id: true, number: true, status: true, quoteDeadlineAt: true } },
          enquiry: { select: { id: true, number: true, status: true, quoteDeadlineAt: true } },
        },
      }),
      this.prisma.quote.count({ where }),
    ]);
    return toPage(
      rows.map((r) => ({
        ...presentVendorQuote(r),
        requirement: r.placement
          ? { kind: 'PLACEMENT', ...plain(r.placement) }
          : { kind: 'ENQUIRY', ...plain(r.enquiry) },
      })),
      total,
      q,
    );
  }

  /** The caller's quote(s) on one requirement, whether it is still open, and a last-rate hint (own history only). */
  async myQuoteFor(kind: 'enquiry' | 'placement', id: string, user: AuthUser) {
    const vendorId = this.vendorOf(user);
    const recipient = await this.prisma.requirementRecipient.findFirst({
      where: {
        vendorId,
        kind: 'VENDOR',
        deliveryStatus: { not: 'SUPPRESSED' },
        ...(kind === 'enquiry' ? { enquiryId: id } : { placementId: id }),
      },
    });
    if (!recipient) throw new AppException('NOT_FOUND');
    let target: QuoteTarget | null = null;
    try {
      target = await this.ctx.resolve(
        kind === 'enquiry' ? { enquiryId: id } : { placementId: id },
        {
          requireOpen: false,
        },
      );
    } catch (e) {
      // multi-line enquiry: the line is chosen when quoting
      if (!(e instanceof AppException) || e.code !== 'VALIDATION_FAILED') throw e;
    }
    const quotes = await this.prisma.quote.findMany({
      where: { vendorId, ...(kind === 'enquiry' ? { enquiryId: id } : { placementId: id }) },
      orderBy: { createdAt: 'asc' },
    });
    const policy = await this.settings.get('quote.lateQuotePolicy');
    const open =
      !!target &&
      evaluateDeadline({
        now: new Date(),
        deadline: target.deadline,
        policy,
        selectionStarted: target.selectionStarted,
        canOverride: false,
      }).allowed;
    let hint: { totalPaise: number; at: Date } | null = null;
    if (target) {
      const prev = await this.prisma.quote.findFirst({
        where: {
          vendorId,
          status: { in: ['SUBMITTED', 'SELECTED', 'NOT_SELECTED'] },
          id: { notIn: quotes.map((x) => x.id) },
          ...(target.kind === 'placement'
            ? { placement: { routeId: target.routeId, vehicleTypeId: target.vehicleTypeId } }
            : { enquiryLine: { routeId: target.routeId, vehicleTypeId: target.vehicleTypeId } }),
        },
        orderBy: { receivedAt: 'desc' },
      });
      if (prev) {
        hint = {
          totalPaise: totalPaise(
            Number(prev.ratePaise),
            prev.rate2Paise === null ? null : Number(prev.rate2Paise),
          ),
          at: prev.receivedAt,
        };
      }
    }
    return {
      quotes: quotes.map((x) => presentVendorQuote(x)),
      open,
      quoteDeadlineAt: target?.deadline ?? null,
      lastRateHint: hint,
    };
  }

  // ------------------------------------------------------------------ staff: assisted entry

  private staffActor(user: AuthUser): Actor {
    return {
      userId: user.id,
      employeeId: user.employeeId,
      isStaff: true,
      canOverrideLate: user.permissions.has('quotes.late'),
    };
  }

  /** Staff enter or revise a rate on behalf of a listed vendor (R-14, M06 US-05). Any branch (R-27). */
  async assisted(dto: AssistedQuoteDto, user: AuthUser): Promise<QuoteResult> {
    const target = await this.ctx.resolve(dto);
    return this.write({
      target,
      vendorId: dto.vendorId,
      input: dto,
      source: dto.source,
      actor: this.staffActor(user),
      assisted: true,
      clientRequestId: dto.clientRequestId,
      note: dto.note,
    });
  }

  /**
   * Entry point for the WhatsApp module: a vendor's rate from a Flow (`WHATSAPP_FLOW`, the vendor is authenticated by
   * the signed flow token) or a staff-confirmed AI-read reply (`WHATSAPP_REPLY`, pass `confirmedByUserId`).
   * Throws `AppException` (QUOTE_DEADLINE_PASSED, REQUIREMENT_CLOSED, VENDOR_BLACKLISTED, NOT_FOUND when the vendor
   * is not a recipient, VALIDATION_FAILED ...) that the caller maps to a Flow screen or a reply. Idempotent on
   * `clientRequestId`.
   */
  async submitFromChannel(input: ChannelQuoteInput): Promise<QuoteResult> {
    const target = await this.ctx.resolve(input);
    const staffConfirmed = input.source === 'WHATSAPP_REPLY' && !!input.confirmedByUserId;
    return this.write({
      target,
      vendorId: input.vendorId,
      input,
      source: CHANNEL_SOURCE[input.source],
      actor: {
        userId: input.confirmedByUserId ?? null,
        isStaff: staffConfirmed,
        canOverrideLate: false,
        system: !staffConfirmed,
      },
      assisted: staffConfirmed,
      clientRequestId: input.clientRequestId,
    });
  }

  /** Used by the Excel import commit: same rules, inside the importer's context. */
  async importRow(
    row: {
      placementId?: string;
      enquiryId?: string;
      enquiryLineId?: string;
      vendorId: string;
    } & QuoteInput,
    user: { id: string; employeeId?: string; canOverrideLate: boolean },
  ): Promise<QuoteResult> {
    const target = await this.ctx.resolve(row);
    return this.write({
      target,
      vendorId: row.vendorId,
      input: row,
      source: 'EXCEL',
      actor: {
        userId: user.id,
        employeeId: user.employeeId,
        isStaff: true,
        canOverrideLate: user.canOverrideLate,
      },
      assisted: true,
    });
  }

  /** Variance of this quote over the cheapest live on-time quote of the same line, when it exceeds the setting. */
  private async costlierThanCheapest(
    q: { id: string; placementId: string | null; enquiryLineId: string | null },
    target: QuoteTarget,
    total: number,
  ): Promise<{ lowestPaise: number; variancePct: number; thresholdPct: number } | null> {
    const thresholdPct = await this.settings.get('quote.costlierSelectionVariancePct', {
      branchId: target.branchId,
    });
    if (!thresholdPct) return null;
    const rows = await this.prisma.quote.findMany({
      where: {
        status: 'SUBMITTED',
        isLate: false,
        ...(target.kind === 'placement'
          ? { placementId: target.id }
          : { enquiryLineId: target.lineId }),
      },
      select: { ratePaise: true, rate2Paise: true },
    });
    const totals = rows.map((r) =>
      totalPaise(Number(r.ratePaise), r.rate2Paise === null ? null : Number(r.rate2Paise)),
    );
    if (!totals.length) return null;
    const lowestPaise = Math.min(...totals);
    if (lowestPaise <= 0) return null;
    const variancePct = Math.round(((total - lowestPaise) / lowestPaise) * 1000) / 10;
    return variancePct > thresholdPct ? { lowestPaise, variancePct, thresholdPct } : null;
  }

  /** Quote total above the last placed rate (same route, vehicle type, load type) by more than the setting. */
  private async aboveLastPlacedRate(
    q: { vehicleTypeId: string | null },
    target: QuoteTarget,
    total: number,
  ): Promise<LastPlacedFinding | null> {
    const scope = { branchId: target.branchId };
    const [enabled, thresholdPct] = await Promise.all([
      this.settings.get('quote.lastPlacedCheck', scope),
      this.settings.get('quote.aboveLastPlacedPct', scope),
    ]);
    if (!enabled) return null;
    const key = {
      routeId: target.routeId,
      vehicleTypeId: q.vehicleTypeId ?? target.vehicleTypeId,
      loadType: target.loadType,
    };
    const last = (await lastPlacedMany(this.prisma, [key])).get(lastPlacedKey(key)) ?? null;
    return aboveLastPlaced(total, last, { enabled, thresholdPct });
  }

  // ------------------------------------------------------------------ select (confirm) a quote

  /**
   * Marketing/ops confirms a quote (ATOL-407): placement quotes become allocation lines through the allocations
   * service (rate, vendor, source, quote link); enquiry quotes are marked SELECTED. The quote locks, the other quotes
   * of the line close once every vehicle is taken, and a late quote needs a LATE_QUOTE reason code.
   */
  async select(id: string, dto: SelectQuoteDto, user: AuthUser, approvalId?: string) {
    const q = await this.prisma.quote.findUnique({
      where: { id },
      include: { vendor: { select: { id: true, type: true, firm: true } } },
    });
    if (!q) throw new AppException('NOT_FOUND');
    const target = await this.ctx.fromQuote(q, { requireOpen: false });
    // visibility: the requirement must be inside the caller's scope (recipient branches may select, D-30)
    if (target.kind === 'placement') await this.placements.loadVisible(user, target.id);
    else await this.enquiries.loadVisible(user, target.id);
    const placementReselect = q.status === 'SELECTED' && target.kind === 'placement';
    if (q.status !== 'SUBMITTED' && !placementReselect) {
      throw q.status === 'SELECTED' || q.lockedAt
        ? new AppException('QUOTE_LOCKED')
        : new AppException('INVALID_STATE_TRANSITION', {
            entity: 'Quote',
            from: q.status,
            action: 'select',
          });
    }
    const effectiveLate = q.isLate && !!target.deadline && q.receivedAt > target.deadline;
    let lateReason: string | undefined;
    if (effectiveLate) {
      const reason = await requireReason(this.prisma, dto.reasonCodeId, ['LATE_QUOTE']);
      lateReason = reason.label;
    }
    // quotes carry the vendor only; vehicle and driver are checked again when the allocation line is detailed / confirmed
    await this.blacklist.assertNotBlacklisted({ vendorId: q.vendorId });
    const total = totalPaise(
      Number(q.ratePaise),
      q.rate2Paise === null ? null : Number(q.rate2Paise),
    );

    // Costlier-vendor selection above the configured variance (doc 03 section 6, M06 US-10 AC3, Q-06; off by default):
    // holders of `quotes.approve_variance` proceed with a reason, everyone else raises an approval request.
    // Second check (client meeting, cost control): above the last placed rate of the same route, vehicle type and load type.
    const [cheapest, lastPlaced] = approvalId
      ? [null, null]
      : await Promise.all([
          this.costlierThanCheapest(q, target, total),
          this.aboveLastPlacedRate(q, target, total),
        ]);
    const costlier = costlierDetail(cheapest, lastPlaced);
    let costlierAudit: Record<string, unknown> | null = null;
    if (costlier) {
      const remarks = dto.remarks?.trim();
      if (!remarks || remarks.length < 5) throw fieldError('remarks', 'REQUIRED');
      if (!user.permissions.has('quotes.approve_variance')) {
        const req = await this.approvals.raise({
          type: 'COSTLIER_SELECTION',
          entityType: 'Quote',
          entityId: q.id,
          branchId: target.branchId,
          user,
          reason: remarks,
          label: `${q.vendor.firm} / ${target.number}`,
          payload: {
            qty: dto.qty ?? null,
            reasonCodeId: dto.reasonCodeId ?? null,
            requirementKind: target.kind,
            requirementId: target.id,
            totalPaise: total,
            ...costlier,
          },
        });
        return {
          quote: presentVendorQuote(q),
          placement: null,
          approvalPending: true as const,
          approvalId: req.id,
        };
      }
      costlierAudit = { ...costlier, totalPaise: total, remarks };
    }
    if (approvalId) costlierAudit = { approvalId, remarks: dto.remarks };
    if (costlierAudit) {
      const note = String(costlierAudit['remarks'] ?? '');
      await this.prisma.$transaction((tx) =>
        this.audit.transition(tx, {
          entity: 'Quote',
          id: q.id,
          branchId: target.branchId,
          from: q.status,
          to: q.status,
          action: 'select_costlier',
          reason: note || undefined,
          data: costlierAudit as Record<string, unknown>,
        }),
      );
    }

    if (target.kind === 'placement') {
      const placement = await this.allocations.allocate(
        target.id,
        {
          source: q.vendor.type,
          vendorId: q.vendorId,
          quoteId: q.id,
          qty: dto.qty ?? 1,
          ratePaise: total,
        } as never,
        user,
      );
      if (lateReason) {
        await this.prisma.$transaction((tx) =>
          this.audit.transition(tx, {
            entity: 'Quote',
            id: q.id,
            branchId: target.branchId,
            from: 'SELECTED',
            to: 'SELECTED',
            action: 'select_late',
            reason: lateReason,
            data: { reasonCodeId: dto.reasonCodeId },
          }),
        );
      }
      const fresh = await this.prisma.quote.findUniqueOrThrow({ where: { id } });
      return { quote: presentVendorQuote(fresh), placement };
    }

    // enquiry quote: lock it; close the line's other quotes once the line is covered
    const taken = await this.prisma.$transaction(async (tx) => {
      const r = await tx.quote.updateMany({
        where: { id, status: 'SUBMITTED' },
        data: { status: 'SELECTED', lockedAt: new Date() },
      });
      if (!r.count) throw new AppException('QUOTE_LOCKED');
      await this.audit.transition(tx, {
        entity: 'Quote',
        id,
        branchId: target.branchId,
        from: 'SUBMITTED',
        to: 'SELECTED',
        action: 'select',
        reason: lateReason,
        data: { enquiryId: target.id, lineId: target.lineId },
      });
      const sel = await tx.quote.aggregate({
        where: { enquiryLineId: target.lineId, status: 'SELECTED' },
        _sum: { qtyAvailable: true },
      });
      if ((sel._sum.qtyAvailable ?? 0) >= target.qtyRequired) {
        await tx.quote.updateMany({
          where: { enquiryLineId: target.lineId, status: 'SUBMITTED' },
          data: { status: 'NOT_SELECTED' },
        });
      }
      return tx.quote.findUniqueOrThrow({ where: { id } });
    });
    await this.enquiries.onQuoteSelected(target.id);
    await this.events.quote('enquiry', target.id, 'quote.selected', {
      quoteId: id,
      vendorId: q.vendorId,
      revisionNo: taken.revisionNo,
      status: 'SELECTED',
    });
    return { quote: presentVendorQuote(taken), placement: null };
  }
}
