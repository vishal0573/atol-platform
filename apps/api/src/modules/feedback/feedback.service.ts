import { createHash, randomBytes } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { toPage, toSkipTake } from '../../common/dto/pagination.dto';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { ScopeService } from '../../common/scope';
import { dayStart, addDays } from '../analytics/domain/period';
import { NotificationsService } from '../notifications/notifications.service';
import type { FeedbackListQueryDto, SubmitFeedbackDto } from './dto/feedback.dto';

/** The link stays valid for two weeks. */
export const FEEDBACK_LINK_DAYS = 14;
/** A rating at or below this raises an alert to the placement owner (M23 US-M23-04.2). */
export const LOW_RATING = 2;

const hashToken = (token: string): string => createHash('sha256').update(token).digest('hex');

/**
 * Client feedback after a placement (M23, ATOL-615). A staff user creates a one-time link for a completed placement
 * (the link is sent to the client contact; only its SHA-256 is stored); the client rates 1 to 5 without signing in.
 * A rating of 2 or less alerts the placement owner. Ratings feed the branch, employee and broker scorecards.
 */
@Injectable()
export class FeedbackService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly notifications: NotificationsService,
  ) {}

  async createRequest(user: AuthUser, placementId: string, now: Date = new Date()) {
    const placement = await this.scope.requireVisible(
      user,
      'Placement',
      (where) =>
        this.prisma.placement.findFirst({
          where: { ...where, deletedAt: null },
          select: { id: true, number: true, status: true, clientId: true },
        }),
      { id: placementId },
    );
    if (placement.status !== 'COMPLETED')
      throw new AppException('INVALID_STATE_TRANSITION', { status: placement.status });
    const token = randomBytes(24).toString('base64url');
    const expiresAt = new Date(now.getTime() + FEEDBACK_LINK_DAYS * 86_400_000);
    const row = await this.prisma.$transaction(async (tx) => {
      // only the newest link of a placement works
      await tx.feedbackRequest.updateMany({
        where: { placementId, status: 'PENDING' },
        data: { status: 'EXPIRED' },
      });
      return tx.feedbackRequest.create({
        data: {
          placementId,
          clientId: placement.clientId,
          tokenHash: hashToken(token),
          expiresAt,
          createdBy: user.id,
        },
        select: { id: true },
      });
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'FeedbackRequest',
      entityId: row.id,
      after: { placementId, expiresAt },
    });
    return { requestId: row.id, token, path: `/feedback/${token}`, expiresAt };
  }

  private async open(token: string, now: Date = new Date()) {
    const req = await this.prisma.feedbackRequest.findUnique({
      where: { tokenHash: hashToken(token) },
      select: {
        id: true,
        status: true,
        expiresAt: true,
        placementId: true,
        clientId: true,
        placement: {
          select: {
            number: true,
            ownerId: true,
            branchId: true,
            route: {
              select: {
                origin: { select: { name: true } },
                destination: { select: { name: true } },
              },
            },
          },
        },
        client: { select: { name: true } },
      },
    });
    if (!req) throw new AppException('NOT_FOUND');
    if (req.status === 'RECEIVED') throw new AppException('LINK_USED');
    if (req.status !== 'PENDING' || req.expiresAt <= now) throw new AppException('LINK_EXPIRED');
    return req;
  }

  /** What the rating page shows: the placement number and route, nothing commercial. */
  async publicInfo(token: string) {
    const r = await this.open(token);
    return {
      placementNumber: r.placement.number,
      route: `${r.placement.route.origin.name} - ${r.placement.route.destination.name}`,
      client: r.client.name,
      expiresAt: r.expiresAt,
    };
  }

  async submit(token: string, dto: SubmitFeedbackDto, now: Date = new Date()) {
    const req = await this.open(token, now);
    const low = dto.rating <= LOW_RATING;
    const comment = dto.comment?.trim() || null;
    let id: string;
    try {
      id = await this.prisma.$transaction(async (tx) => {
        const claim = await tx.feedbackRequest.updateMany({
          where: { id: req.id, status: 'PENDING' },
          data: { status: 'RECEIVED', receivedAt: now },
        });
        if (!claim.count) throw new AppException('LINK_USED');
        const fb = await tx.clientFeedback.create({
          data: {
            placementId: req.placementId,
            clientId: req.clientId,
            rating: dto.rating,
            comment,
            alertRaised: low,
            requestId: req.id,
            receivedAt: now,
          },
          select: { id: true },
        });
        return fb.id;
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002')
        throw new AppException('LINK_USED');
      throw e;
    }
    await this.audit.record({
      action: 'CREATE',
      entity: 'ClientFeedback',
      entityId: id,
      branchId: req.placement.branchId,
      after: { placementId: req.placementId, rating: dto.rating },
    });
    if (low) await this.alertOwner(req, dto.rating);
    return { received: true };
  }

  private async alertOwner(
    req: {
      id: string;
      placementId: string;
      client: { name: string };
      placement: { number: string; ownerId: string };
    },
    rating: number,
  ) {
    const users = await this.prisma.user.findMany({
      where: { employeeId: req.placement.ownerId, status: 'ACTIVE' },
      select: { id: true },
    });
    if (!users.length) return;
    await this.notifications.notify(
      { userIds: users.map((u) => u.id) },
      {
        type: 'feedback.low',
        titleKey: 'notif.feedback.low.title',
        bodyKey: 'notif.feedback.low.body',
        params: { client: req.client.name, placement: req.placement.number, rating },
        severity: 'WARN',
        entityType: 'Placement',
        entityId: req.placementId,
        deepLink: `/placements/${req.placementId}`,
        dedupeKey: `feedback:low:${req.id}`,
      },
    );
  }

  /** Feedback inside the viewer's placement scope, newest first, with the average and the split by star. */
  async list(user: AuthUser, q: FeedbackListQueryDto) {
    const placementWhere = await this.scope.scoped<Prisma.PlacementWhereInput>(user, 'Placement', {
      deletedAt: null,
      ...(q.branchId ? { branchId: q.branchId } : {}),
    });
    const where: Prisma.ClientFeedbackWhereInput = {
      placement: { is: placementWhere },
      ...(q.clientId ? { clientId: q.clientId } : {}),
      ...(q.maxRating ? { rating: { lte: q.maxRating } } : {}),
      ...(q.from || q.to
        ? {
            receivedAt: {
              ...(q.from ? { gte: dayStart(q.from) } : {}),
              ...(q.to ? { lt: dayStart(addDays(q.to, 1)) } : {}),
            },
          }
        : {}),
    };
    const groups = await this.prisma.clientFeedback.groupBy({
      by: ['rating'],
      where,
      _count: { _all: true },
    });
    const [rows, total] = await this.prisma.$transaction([
      this.prisma.clientFeedback.findMany({
        where,
        orderBy: { receivedAt: 'desc' },
        ...toSkipTake(q),
        select: {
          id: true,
          rating: true,
          comment: true,
          alertRaised: true,
          receivedAt: true,
          client: { select: { id: true, name: true } },
          placement: { select: { id: true, number: true, branchId: true, ownerId: true } },
        },
      }),
      this.prisma.clientFeedback.count({ where }),
    ]);
    const n = groups.reduce((a, g) => a + g._count._all, 0);
    const sum = groups.reduce((a, g) => a + g.rating * g._count._all, 0);
    return {
      ...toPage(rows, total, q),
      summary: {
        count: n,
        average: n ? Math.round((sum / n) * 10) / 10 : null,
        byRating: Object.fromEntries(
          [1, 2, 3, 4, 5].map((s) => [s, groups.find((g) => g.rating === s)?._count._all ?? 0]),
        ),
      },
    };
  }
}
