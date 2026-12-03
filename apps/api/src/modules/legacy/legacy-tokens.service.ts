import { Injectable, Logger } from '@nestjs/common';
import { Prisma, TokenStatus } from '@prisma/client';
import { addDays } from 'date-fns';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope/scope.service';
import { SettingsService } from '../config/settings.service';
import { SecretBox } from '../email/secret-box';
import { generateToken, hashToken, maskedToken, sha256Token } from './domain/placement-token';
import { LegacyConfig } from './legacy.config';

export interface TokenView {
  id: string;
  /** Typed form for staff; null when the caller may not see it or integration is off. */
  token: string | null;
  hint: string | null;
  status: TokenStatus;
  allocationId: string | null;
  lineNo: number | null;
  issuedAt: Date;
  expiresAt: Date | null;
  consumedAt: Date | null;
  legacyRef: string | null;
  useCount: number;
  maxUses: number;
  revokedReason: string | null;
}

/**
 * Placement tokens (ATOL-624, M15 US-M15-06). One token per confirmed vehicle trip, issued when the placement is completed.
 * The token is 130 bits from the CSPRNG; the database holds only a keyed hash (lookup) and an AES-GCM copy (so staff can read it
 * again), plus a masked hint. It is never logged.
 */
@Injectable()
export class LegacyTokensService {
  private readonly logger = new Logger(LegacyTokensService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly cfg: LegacyConfig,
    private readonly box: SecretBox,
    private readonly scope: ScopeService,
  ) {}

  private async expiryDays(): Promise<number> {
    return (await this.settings.resolve('legacy.tokenExpiryDays')).value as number;
  }

  /**
   * Issues a token for every COMPLETED / CONFIRMED line of the placement that has none. Idempotent (unique per allocation),
   * so a replay or a manual repair never creates a second token. Does nothing while the integration is off.
   */
  async issueForPlacement(placementId: string, actorId?: string | null): Promise<number> {
    if (!this.cfg.enabled) return 0;
    const lines = await this.prisma.placementAllocation.findMany({
      where: {
        placementId,
        status: { in: ['CONFIRMED', 'COMPLETED'] },
        placementTokens: { is: null },
      },
      select: { id: true, lineNo: true },
      orderBy: { lineNo: 'asc' },
    });
    if (!lines.length) return 0;
    const expiresAt = addDays(new Date(), await this.expiryDays());
    let issued = 0;
    for (const line of lines) {
      const display = generateToken(this.cfg.hmacKey);
      try {
        const row = await this.prisma.placementToken.create({
          data: {
            placementId,
            allocationId: line.id,
            token: maskedToken(display),
            tokenHash: hashToken(display, this.cfg.hmacKey)!,
            tokenEnc: this.box.encrypt(display),
            tokenSha256: sha256Token(display),
            expiresAt,
            createdBy: actorId ?? null,
          },
          select: { id: true },
        });
        await this.audit.record({
          action: 'CREATE',
          entity: 'PlacementToken',
          entityId: row.id,
          actorId: actorId ?? null,
          after: { placementId, allocationId: line.id, expiresAt },
        });
        issued++;
      } catch (e) {
        // a concurrent run issued this line first (unique allocation_id): fine, that is the idempotency
        if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') continue;
        throw e;
      }
    }
    return issued;
  }

  /** The placement was cancelled: its open tokens stop working (M15 US-M15-06 AC2). */
  async revokeForPlacement(
    placementId: string,
    reason: string,
    actorId?: string | null,
  ): Promise<number> {
    const open = await this.prisma.placementToken.findMany({
      where: { placementId, status: 'ISSUED' },
      select: { id: true },
    });
    for (const t of open) {
      await this.prisma.placementToken.update({
        where: { id: t.id },
        data: { status: 'REVOKED', revokedReason: reason.slice(0, 200) },
      });
      await this.audit.record({
        action: 'UPDATE',
        entity: 'PlacementToken',
        entityId: t.id,
        actorId: actorId ?? null,
        before: { status: 'ISSUED' },
        after: { status: 'REVOKED', reason },
      });
    }
    return open.length;
  }

  /** Marks tokens whose expiry passed (read-time status is computed too; this keeps stored rows honest). */
  async expireDue(now = new Date()): Promise<number> {
    const r = await this.prisma.placementToken.updateMany({
      where: { status: 'ISSUED', expiresAt: { lt: now } },
      data: { status: 'EXPIRED' },
    });
    return r.count;
  }

  /** Tokens of a placement the caller can see (404 outside the data scope). Typed token only with `placements.confirm` or `integration.view`. */
  async listForPlacement(user: AuthUser, placementId: string): Promise<TokenView[]> {
    await this.scope.requireVisible(
      user,
      'Placement',
      (where) => this.prisma.placement.findFirst({ where, select: { id: true } }),
      { id: placementId, deletedAt: null },
    );
    const rows = await this.prisma.placementToken.findMany({
      where: { placementId },
      include: { allocation: { select: { lineNo: true } } },
      orderBy: { createdAt: 'asc' },
    });
    const mayRead =
      user.permissions.has('placements.confirm') || user.permissions.has('integration.view');
    const now = Date.now();
    const out: TokenView[] = [];
    let revealed = 0;
    for (const t of rows) {
      let token: string | null = null;
      if (mayRead && t.tokenEnc && t.status === 'ISSUED') {
        token = this.box.decrypt(t.tokenEnc);
        revealed++;
      }
      out.push({
        id: t.id,
        token,
        hint: t.token,
        status:
          t.status === 'ISSUED' && t.expiresAt && t.expiresAt.getTime() < now
            ? 'EXPIRED'
            : t.status,
        allocationId: t.allocationId,
        lineNo: t.allocation?.lineNo ?? null,
        issuedAt: t.issuedAt,
        expiresAt: t.expiresAt,
        consumedAt: t.consumedAt,
        legacyRef: t.legacyRef,
        useCount: t.useCount,
        maxUses: t.maxUses,
        revokedReason: t.revokedReason,
      });
    }
    if (revealed) {
      await this.audit.record({
        action: 'READ_CONFIDENTIAL',
        entity: 'PlacementToken',
        entityId: placementId,
        after: { revealed },
      });
    }
    return out;
  }

  /** Staff repair: issue the missing tokens of a completed placement (for example after the integration was switched on). */
  async issueForUser(user: AuthUser, placementId: string): Promise<{ issued: number }> {
    if (!this.cfg.enabled) throw new AppException('LEGACY_DISABLED');
    const p = await this.scope.requireVisible(
      user,
      'Placement',
      (where) => this.prisma.placement.findFirst({ where, select: { id: true, status: true } }),
      { id: placementId, deletedAt: null },
    );
    if (p.status !== 'COMPLETED') throw new AppException('INVALID_STATE_TRANSITION');
    return { issued: await this.issueForPlacement(placementId, user.id) };
  }
}
