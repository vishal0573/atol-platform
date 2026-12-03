import { Injectable } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { canonicalToken, checkTokenShape, hashToken, tokenHint } from './domain/placement-token';
import { LegacyAccessLogService } from './legacy-access-log.service';
import { LegacyConfig } from './legacy.config';

export interface CallContext {
  ip?: string;
  requestId?: string;
}

export interface ValidateInput {
  token: string;
  entryRef?: string;
  /** Default true: a successful validation uses the token up. false = a read-only check that leaves it ISSUED. */
  consume?: boolean;
}

export interface TokenFacts {
  valid: true;
  status: 'ISSUED' | 'CONSUMED';
  placement: {
    number: string;
    route: string;
    vehicleType: string;
    vendor: string | null;
    vehicleRegNo: string | null;
    driverMobile: string | null;
    qty: number;
    reportingAt: Date | null;
  };
  expiresAt: Date | null;
}

/**
 * The token check the legacy system calls (ATOL-624, M15 US-M15-07). It answers only with the facts the legacy entry must
 * match. Every outcome is written to the integration log; a bad token is a 404 (unknown, mistyped) or 409 (revoked, expired,
 * used) with a reason and no placement data. Consuming is atomic and idempotent for the same `entryRef`.
 */
@Injectable()
export class LegacyValidateService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly logs: LegacyAccessLogService,
    private readonly cfg: LegacyConfig,
  ) {}

  private reject(
    kind: 'TOKEN_VALIDATE' | 'TOKEN_CONSUME',
    ctx: CallContext,
    token: string,
    reason: string,
    placementId?: string,
  ): Promise<void> {
    return this.logs.write({
      kind,
      outcome: 'REJECTED',
      reason,
      ip: ctx.ip,
      tokenHint: tokenHint(token),
      placementId,
      requestId: ctx.requestId,
    });
  }

  async validate(
    input: ValidateInput,
    ctx: CallContext,
    kind: 'TOKEN_VALIDATE' | 'TOKEN_CONSUME' = 'TOKEN_VALIDATE',
  ): Promise<TokenFacts> {
    const consume = input.consume ?? true;
    const entryRef = input.entryRef?.trim() || undefined;
    const raw = input.token ?? '';

    // typo or wrong key: refused without a lookup, same answer as an unknown token (no oracle)
    if (!canonicalToken(raw) || !checkTokenShape(raw, this.cfg.hmacKey)) {
      await this.reject(kind, ctx, raw, 'CHECK_FAILED');
      throw new AppException('LEGACY_TOKEN_NOT_FOUND');
    }
    const row = await this.prisma.placementToken.findUnique({
      where: { tokenHash: hashToken(raw, this.cfg.hmacKey)! },
      include: {
        placement: {
          select: {
            number: true,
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
        allocation: {
          select: {
            vehicleRegNo: true,
            driverMobile: true,
            reportingAt: true,
            vendor: { select: { firm: true, code: true } },
          },
        },
      },
    });
    if (!row) {
      await this.reject(kind, ctx, raw, 'NOT_FOUND');
      throw new AppException('LEGACY_TOKEN_NOT_FOUND');
    }
    const now = new Date();
    const unusable = async (reason: string): Promise<never> => {
      await this.reject(kind, ctx, raw, reason, row.placementId);
      throw new AppException('LEGACY_TOKEN_UNUSABLE', { reason });
    };

    if (row.status === 'REVOKED') return unusable('REVOKED');
    if (
      row.status === 'EXPIRED' ||
      (row.status === 'ISSUED' && row.expiresAt && row.expiresAt <= now)
    )
      return unusable('EXPIRED');
    if (row.status === 'CONSUMED') {
      // the same entry asking again is the idempotent replay; anything else is a second use
      if (!(entryRef && row.legacyRef === entryRef)) return unusable('USED');
    } else if (consume) {
      const r = await this.prisma.placementToken.updateMany({
        where: {
          id: row.id,
          status: 'ISSUED',
          useCount: { lt: row.maxUses },
          OR: [{ expiresAt: null }, { expiresAt: { gt: now } }],
        },
        data: {
          status: 'CONSUMED',
          consumedAt: now,
          legacyRef: entryRef ?? null,
          useCount: { increment: 1 },
        },
      });
      if (r.count === 0) return unusable('USED'); // lost a race with another call
      await this.audit.record({
        action: 'UPDATE',
        entity: 'PlacementToken',
        entityId: row.id,
        actorRole: 'LEGACY',
        before: { status: 'ISSUED' },
        after: { status: 'CONSUMED', legacyRef: entryRef ?? null },
      });
    }

    await this.logs.write({
      kind,
      outcome: 'OK',
      ip: ctx.ip,
      tokenHint: tokenHint(raw),
      placementId: row.placementId,
      requestId: ctx.requestId,
    });
    const p = row.placement;
    return {
      valid: true,
      status: row.status === 'CONSUMED' || consume ? 'CONSUMED' : 'ISSUED',
      placement: {
        number: p.number,
        route: `${p.route.origin.name} - ${p.route.destination.name}`,
        vehicleType: p.vehicleType.name,
        vendor: row.allocation?.vendor?.code ?? row.allocation?.vendor?.firm ?? null,
        vehicleRegNo: row.allocation?.vehicleRegNo ?? null,
        driverMobile: row.allocation?.driverMobile ?? null,
        qty: 1,
        reportingAt: row.allocation?.reportingAt ?? null,
      },
      expiresAt: row.expiresAt,
    };
  }
}
