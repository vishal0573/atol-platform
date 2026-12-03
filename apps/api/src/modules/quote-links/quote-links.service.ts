import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { QuotesService } from '../quotes/quotes.service';
import type { LinkDeclineDto, LinkQuoteDto } from './dto/quote-links.dto';

/** sha256 of the raw token: only the hash is stored (D-72). 32 random bytes = 256 bits of entropy. */
export const hashToken = (token: string): string =>
  createHash('sha256').update(token).digest('hex');
export const newToken = (): string => randomBytes(32).toString('base64url');

export type LinkState = 'OK' | 'USED' | 'EXPIRED';

/** Pure decision used by the service and its unit test: a link works once and only before it expires. */
export function linkState(row: { usedAt: Date | null; expiresAt: Date }, now: Date): LinkState {
  if (row.usedAt) return 'USED';
  if (row.expiresAt.getTime() <= now.getTime()) return 'EXPIRED';
  return 'OK';
}

@Injectable()
export class QuoteLinksService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly quotes: QuotesService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  // ------------------------------------------------------------------ staff: issue

  /** Issues a link for one vendor and one open requirement; it expires at the requirement's quote deadline. */
  async issue(dto: { vendorId: string; placementId?: string; enquiryId?: string }, user: AuthUser) {
    if (!!dto.placementId === !!dto.enquiryId) throw new AppException('VALIDATION_FAILED');
    let deadline: Date | null = null;
    let branchId: string | null = null;
    if (dto.placementId) {
      const p = await this.scope.requireVisible(
        user,
        'Placement',
        (where) =>
          this.prisma.placement.findFirst({
            where,
            select: {
              id: true,
              status: true,
              deadlineAt: true,
              quoteDeadlineAt: true,
              branchId: true,
            },
          }),
        { id: dto.placementId, deletedAt: null },
      );
      if (!['POSTED', 'QUOTES_RECEIVED'].includes(p.status))
        throw new AppException('REQUIREMENT_CLOSED');
      deadline = p.quoteDeadlineAt ?? p.deadlineAt;
      branchId = p.branchId;
    } else {
      const e = await this.scope.requireVisible(
        user,
        'Enquiry',
        (where) =>
          this.prisma.enquiry.findFirst({
            where,
            select: {
              id: true,
              status: true,
              quoteDeadlineAt: true,
              branchId: true,
              enquiryLines: { select: { id: true } },
            },
          }),
        { id: dto.enquiryId, deletedAt: null },
      );
      if (!['POSTED', 'QUOTING'].includes(e.status)) throw new AppException('REQUIREMENT_CLOSED');
      // a link carries one rate: an enquiry with several vehicle lines must be quoted in the app
      if (e.enquiryLines.length !== 1) throw new AppException('VALIDATION_FAILED');
      deadline = e.quoteDeadlineAt;
      branchId = e.branchId;
    }
    const recipient = await this.prisma.requirementRecipient.findFirst({
      where: {
        vendorId: dto.vendorId,
        kind: 'VENDOR',
        deliveryStatus: { not: 'SUPPRESSED' },
        ...(dto.placementId ? { placementId: dto.placementId } : { enquiryId: dto.enquiryId }),
      },
      select: { id: true, vendor: { select: { status: true } } },
    });
    if (!recipient || recipient.vendor?.status !== 'ACTIVE') throw new AppException('NOT_FOUND');
    const ttlHours = await this.settings.get('quoteLink.ttl');
    const expiresAt = deadline ?? new Date(Date.now() + ttlHours * 3_600_000);
    if (expiresAt.getTime() <= Date.now()) throw new AppException('REQUIREMENT_CLOSED');

    const token = newToken();
    const row = await this.prisma.quoteToken.create({
      data: {
        tokenHash: hashToken(token),
        purpose: 'QUOTE_LINK',
        vendorId: dto.vendorId,
        placementId: dto.placementId,
        enquiryId: dto.enquiryId,
        expiresAt,
        createdBy: user.id,
      },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'QuoteToken',
      entityId: row.id,
      actorId: user.id,
      branchId,
      // never the token itself
      after: {
        purpose: 'QUOTE_LINK',
        vendorId: dto.vendorId,
        expiresAt,
        requirement: dto.placementId ?? dto.enquiryId,
      },
    });
    return {
      url: `${this.config.get('APP_BASE_URL', { infer: true })}/q/${token}`,
      token,
      expiresAt,
    };
  }

  // ------------------------------------------------------------------ public

  /** Looks the token up and refuses unknown (404, no detail), used (410) and expired (410) links. */
  private async load(token: string) {
    if (!token || token.length < 20 || token.length > 100) throw new AppException('NOT_FOUND');
    const row = await this.prisma.quoteToken.findUnique({
      where: { tokenHash: hashToken(token) },
      include: { vendor: { select: { id: true, language: true } } },
    });
    if (!row || row.purpose !== 'QUOTE_LINK') throw new AppException('NOT_FOUND');
    const state = linkState(row, new Date());
    if (state === 'USED') throw new AppException('LINK_USED');
    if (state === 'EXPIRED') throw new AppException('LINK_EXPIRED');
    return row;
  }

  /** What the vendor sees: the load and deadline only. No client name, no client rate, no other vendors. */
  async summary(token: string) {
    const row = await this.load(token);
    const lang = row.vendor.language === 'HI' ? 'hi' : 'en';
    if (row.placementId) {
      const p = await this.prisma.placement.findUnique({
        where: { id: row.placementId },
        select: {
          number: true,
          qtyRequired: true,
          deadlineAt: true,
          quoteDeadlineAt: true,
          route: {
            select: { origin: { select: { name: true } }, destination: { select: { name: true } } },
          },
          vehicleType: { select: { name: true } },
        },
      });
      if (!p) throw new AppException('NOT_FOUND');
      return {
        number: p.number,
        origin: p.route.origin.name,
        destination: p.route.destination.name,
        vehicleType: p.vehicleType.name,
        qty: p.qtyRequired,
        deadlineAt: p.quoteDeadlineAt ?? p.deadlineAt,
        expiresAt: row.expiresAt,
        language: lang,
      };
    }
    const e = await this.prisma.enquiry.findUnique({
      where: { id: row.enquiryId as string },
      select: {
        number: true,
        quoteDeadlineAt: true,
        enquiryLines: {
          take: 1,
          orderBy: { lineNo: 'asc' },
          select: {
            qty: true,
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
    });
    const line = e?.enquiryLines[0];
    if (!e || !line) throw new AppException('NOT_FOUND');
    return {
      number: e.number,
      origin: line.route.origin.name,
      destination: line.route.destination.name,
      vehicleType: line.vehicleType.name,
      qty: line.qty,
      deadlineAt: e.quoteDeadlineAt,
      expiresAt: row.expiresAt,
      language: lang,
    };
  }

  /** Claims the one use atomically (a concurrent second call loses), or says why it cannot. */
  private async claim(id: string, outcome: 'QUOTED' | 'DECLINED') {
    const claimed = await this.prisma.quoteToken.updateMany({
      where: { id, usedAt: null, expiresAt: { gt: new Date() } },
      data: { usedAt: new Date(), outcome },
    });
    if (claimed.count === 1) return;
    const row = await this.prisma.quoteToken.findUnique({
      where: { id },
      select: { usedAt: true, expiresAt: true },
    });
    if (!row) throw new AppException('NOT_FOUND');
    throw new AppException(linkState(row, new Date()) === 'USED' ? 'LINK_USED' : 'LINK_EXPIRED');
  }

  private async release(id: string) {
    await this.prisma.quoteToken.updateMany({
      where: { id },
      data: { usedAt: null, outcome: null },
    });
  }

  /** The link works once: a submitted quote consumes it; a refused submission (validation, closed) gives it back. */
  async submit(token: string, dto: LinkQuoteDto) {
    const row = await this.load(token);
    await this.claim(row.id, 'QUOTED');
    try {
      const res = await this.quotes.submitFromChannel({
        vendorId: row.vendorId,
        placementId: row.placementId ?? undefined,
        enquiryId: row.enquiryId ?? undefined,
        source: 'LINK',
        clientRequestId: `link:${row.id}`,
        ratePaise: dto.ratePaise,
        qtyAvailable: dto.qtyAvailable,
        availability: dto.availability,
        remarks: dto.remarks,
      });
      await this.prisma.quoteToken.update({
        where: { id: row.id },
        data: { quoteId: res.quote.id },
      });
      await this.audit.record({
        action: 'UPDATE',
        entity: 'QuoteToken',
        entityId: row.id,
        actorId: null,
        after: { used: true, outcome: 'QUOTED', quoteId: res.quote.id },
      });
      return { ok: true, quoteId: res.quote.id, warnings: res.warnings };
    } catch (e) {
      await this.release(row.id);
      throw e;
    }
  }

  async decline(token: string, dto: LinkDeclineDto) {
    const row = await this.load(token);
    await this.claim(row.id, 'DECLINED');
    try {
      // a decline is recorded as a DECLINED quote under the vendor's own user when there is one
      const vu = await this.prisma.user.findFirst({
        where: { type: 'VENDOR', status: 'ACTIVE', vendorContact: { vendorId: row.vendorId } },
        select: { id: true },
      });
      if (vu) {
        await this.quotes.declineAsVendor(
          {
            placementId: row.placementId ?? undefined,
            enquiryId: row.enquiryId ?? undefined,
            reason: dto.reason,
          },
          { id: vu.id, type: 'VENDOR', vendorId: row.vendorId } as unknown as AuthUser,
        );
      }
      await this.audit.record({
        action: 'UPDATE',
        entity: 'QuoteToken',
        entityId: row.id,
        actorId: null,
        after: { used: true, outcome: 'DECLINED' },
      });
      return { ok: true };
    } catch (e) {
      await this.release(row.id);
      throw e;
    }
  }
}
