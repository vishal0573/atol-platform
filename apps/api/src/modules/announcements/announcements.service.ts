import { Injectable, Logger, OnModuleInit } from '@nestjs/common';
import { Prisma, VendorType } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { paginate } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import { SettingsService } from '../config/settings.service';
import { FileStoreService } from '../files/file-store.service';
import { MessagingService } from '../messaging/messaging.service';
import { NotificationsService } from '../notifications/notifications.service';
import { TimersService } from '../requirements/timers.service';
import type {
  AnnouncementFeedQueryDto,
  AudienceDto,
  CreateAnnouncementDto,
  ReadsQueryDto,
  UpdateAnnouncementDto,
} from './dto/announcements.dto';
import { REPORT_ROW_CAP } from '../../common/dto/query-caps';

/** An announcement follows the sender's branch (null = company wide); managers see their branches' announcements. */
registerScopeRule('Announcement', { branch: 'branchId' });

/** The audience as stored: the sender's scope is frozen in `branchIds` so a scheduled publish needs no sender. */
interface StoredAudience {
  staff?: { all?: boolean; roles?: string[] };
  vendors?: { all?: boolean; types?: VendorType[] };
  /** null = every branch */
  branchIds: string[] | null;
}

interface ResolvedRecipient {
  recipientKey: string;
  userId?: string;
  vendorId?: string;
  vendorContactId?: string;
  branchId?: string | null;
  language: 'EN' | 'HI';
}

const MAX_RECIPIENTS = 5000;

@Injectable()
export class AnnouncementsService implements OnModuleInit {
  private readonly logger = new Logger(AnnouncementsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly files: FileStoreService,
    private readonly messaging: MessagingService,
    private readonly notifications: NotificationsService,
    private readonly timers: TimersService,
    private readonly cls: ClsService,
  ) {}

  onModuleInit(): void {
    this.timers.register('announcement-publish', (p) =>
      this.cls.run(() => this.publish(String(p['id'])).then(() => undefined)),
    );
  }

  // ------------------------------------------------------------------ audience

  /** Freezes the sender's reach. A sender below company scope can only address their own branches (403 otherwise). */
  private normalise(audience: AudienceDto, user: AuthUser): StoredAudience {
    if (!audience.staff && !audience.vendors) throw new AppException('AUDIENCE_EMPTY');
    let branchIds: string[] | null = audience.branchIds?.length
      ? [...new Set(audience.branchIds)]
      : null;
    if (!user.scope.company) {
      if (branchIds) for (const b of branchIds) this.scope.assertBranch(user, b);
      else branchIds = [...user.scope.branchIds];
      if (!branchIds.length) throw new AppException('AUDIENCE_EMPTY');
    }
    return {
      ...(audience.staff
        ? { staff: { all: audience.staff.all, roles: audience.staff.roles } }
        : {}),
      ...(audience.vendors
        ? { vendors: { all: audience.vendors.all, types: audience.vendors.types } }
        : {}),
      branchIds,
    };
  }

  /** Staff and partners addressed, with the language of each (WhatsApp copy follows it). */
  async resolve(a: StoredAudience): Promise<ResolvedRecipient[]> {
    const out: ResolvedRecipient[] = [];
    if (a.staff && (a.staff.all || a.staff.roles?.length)) {
      const users = await this.prisma.user.findMany({
        where: {
          type: 'STAFF',
          status: 'ACTIVE',
          employee: {
            deletedAt: null,
            ...(a.branchIds ? { homeBranchId: { in: a.branchIds } } : {}),
          },
          ...(a.staff.roles?.length && !a.staff.all
            ? { userRoles: { some: { role: { code: { in: a.staff.roles } } } } }
            : {}),
        },
        take: MAX_RECIPIENTS,
        select: { id: true, language: true, employee: { select: { homeBranchId: true } } },
      });
      for (const u of users)
        out.push({
          recipientKey: `u:${u.id}`,
          userId: u.id,
          branchId: u.employee?.homeBranchId ?? null,
          language: u.language,
        });
    }
    if (a.vendors && (a.vendors.all || a.vendors.types?.length)) {
      const vendors = await this.prisma.vendor.findMany({
        where: {
          deletedAt: null,
          status: 'ACTIVE',
          ...(a.vendors.types?.length ? { type: { in: a.vendors.types } } : {}),
          ...(a.branchIds ? { onboardingBranchId: { in: a.branchIds } } : {}),
        },
        take: MAX_RECIPIENTS,
        select: {
          id: true,
          language: true,
          onboardingBranchId: true,
          vendorContacts: {
            where: { isActive: true },
            orderBy: [{ isPrimary: 'desc' }, { createdAt: 'asc' }],
            take: 1,
            select: { id: true },
          },
        },
      });
      for (const v of vendors)
        out.push({
          recipientKey: `v:${v.id}`,
          vendorId: v.id,
          vendorContactId: v.vendorContacts[0]?.id,
          branchId: v.onboardingBranchId,
          language: v.language,
        });
    }
    return out;
  }

  // ------------------------------------------------------------------ authoring

  private async checkText(d: {
    title?: string;
    titleHi?: string | null;
    bodyHi?: string | null;
    confirmNoHindi?: boolean;
  }) {
    const { titleMax } = await this.settings.get('announce.limits');
    if (d.title && d.title.length > titleMax)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'title', code: 'MAX_LENGTH', params: { max: titleMax } }],
      });
    if ((!d.titleHi || !d.bodyHi) && !d.confirmNoHindi)
      throw new AppException('CONFIRMATION_REQUIRED', { reason: 'NO_HINDI' });
  }

  async create(dto: CreateAnnouncementDto, user: AuthUser) {
    await this.checkText({ ...dto });
    const audience = this.normalise(dto.audience, user);
    if (!(await this.resolve(audience)).length) throw new AppException('AUDIENCE_EMPTY');
    const publishAt = dto.publishAt ? new Date(dto.publishAt) : new Date();
    const expiresAt = dto.expiresAt ? new Date(dto.expiresAt) : null;
    if (expiresAt && expiresAt <= publishAt) throw new AppException('VALIDATION_FAILED');
    const row = await this.prisma.announcement.create({
      data: {
        title: dto.title,
        titleHi: dto.titleHi,
        body: dto.body,
        bodyHi: dto.bodyHi,
        audience: audience as unknown as Prisma.InputJsonValue,
        publishAt,
        expiresAt,
        requireRead: dto.requireRead ?? false,
        sendWhatsapp: dto.sendWhatsapp ?? false,
        status: 'SCHEDULED',
        branchId: user.scope.company ? null : (user.scope.branchIds[0] ?? null),
        createdBy: user.id,
      },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'Announcement',
      entityId: row.id,
      actorId: user.id,
      branchId: row.branchId,
      after: { title: row.title, publishAt, audience, requireRead: row.requireRead },
    });
    if (publishAt.getTime() <= Date.now() + 1000)
      return this.manageView(await this.publish(row.id));
    await this.timers.schedule(
      'announcement-publish',
      { id: row.id },
      `ann-pub-${row.id}-${publishAt.getTime()}`,
      publishAt,
    );
    return this.manageView(row);
  }

  async update(id: string, dto: UpdateAnnouncementDto, user: AuthUser) {
    const a = await this.loadManaged(id, user);
    if (a.status !== 'SCHEDULED') throw new AppException('INVALID_STATE_TRANSITION');
    await this.checkText({
      title: dto.title,
      titleHi: dto.titleHi ?? a.titleHi,
      bodyHi: dto.bodyHi ?? a.bodyHi,
      confirmNoHindi: dto.confirmNoHindi,
    });
    const publishAt = dto.publishAt ? new Date(dto.publishAt) : undefined;
    const row = await this.prisma.announcement.update({
      where: { id },
      data: {
        ...(dto.title ? { title: dto.title } : {}),
        ...(dto.titleHi !== undefined ? { titleHi: dto.titleHi } : {}),
        ...(dto.body ? { body: dto.body } : {}),
        ...(dto.bodyHi !== undefined ? { bodyHi: dto.bodyHi } : {}),
        ...(publishAt ? { publishAt } : {}),
        ...(dto.expiresAt ? { expiresAt: new Date(dto.expiresAt) } : {}),
        ...(dto.requireRead !== undefined ? { requireRead: dto.requireRead } : {}),
      },
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'Announcement',
      entityId: id,
      actorId: user.id,
      branchId: row.branchId,
      before: { title: a.title, publishAt: a.publishAt },
      after: { title: row.title, publishAt: row.publishAt },
    });
    if (publishAt && publishAt.getTime() !== a.publishAt.getTime())
      await this.timers.schedule(
        'announcement-publish',
        { id },
        `ann-pub-${id}-${publishAt.getTime()}`,
        publishAt,
      );
    return this.manageView(row);
  }

  /**
   * Publishes once: recipients are written (unique per key), in-app notifications use a dedupe key and WhatsApp
   * messages an idempotency key per contact, so a re-run of the job sends nothing twice.
   */
  async publish(id: string) {
    const a = await this.prisma.announcement.findUnique({ where: { id } });
    if (!a) throw new AppException('NOT_FOUND');
    if (a.status !== 'SCHEDULED') return a;
    // a job that fires early leaves it scheduled; the job with the right id runs later
    if (a.publishAt.getTime() > Date.now() + 5000) return a;
    const claimed = await this.prisma.announcement.updateMany({
      where: { id, status: 'SCHEDULED' },
      data: { status: 'PUBLISHED', publishedAt: new Date() },
    });
    if (!claimed.count) return (await this.prisma.announcement.findUnique({ where: { id } })) ?? a;
    const audience = a.audience as unknown as StoredAudience;
    const recipients = await this.resolve(audience);
    await this.prisma.announcementRecipient.createMany({
      data: recipients.map((r) => ({
        announcementId: id,
        recipientKey: r.recipientKey,
        userId: r.userId,
        vendorId: r.vendorId,
        vendorContactId: r.vendorContactId,
        branchId: r.branchId,
        createdBy: a.createdBy,
      })),
      skipDuplicates: true,
    });
    await this.prisma.announcement.update({
      where: { id },
      data: { recipientCount: recipients.length },
    });

    const staffIds = recipients.filter((r) => r.userId).map((r) => r.userId as string);
    if (staffIds.length)
      await this.notifyUsers(a.id, a.title, staffIds, 'announcement.new', `ann:${id}`);
    const vendorIds = recipients.filter((r) => r.vendorId).map((r) => r.vendorId as string);
    if (vendorIds.length) {
      const vendorUsers = await this.vendorUserIds(vendorIds);
      if (vendorUsers.length)
        await this.notifyUsers(a.id, a.title, vendorUsers, 'announcement.new', `ann:${id}`);
    }
    if (a.sendWhatsapp) await this.sendWhatsapp(a, recipients);
    await this.audit.record({
      action: 'UPDATE',
      entity: 'Announcement',
      entityId: id,
      actorId: a.createdBy,
      branchId: a.branchId,
      before: { status: 'SCHEDULED' },
      after: { status: 'PUBLISHED', recipients: recipients.length },
    });
    return (await this.prisma.announcement.findUnique({ where: { id } })) ?? a;
  }

  private async vendorUserIds(vendorIds: string[]): Promise<string[]> {
    const rows = await this.prisma.user.findMany({
      where: { type: 'VENDOR', status: 'ACTIVE', vendorContact: { vendorId: { in: vendorIds } } },
      select: { id: true },
    });
    return rows.map((r) => r.id);
  }

  private async notifyUsers(
    id: string,
    title: string,
    userIds: string[],
    type: 'announcement.new' | 'announcement.reminder',
    dedupe: string,
  ) {
    const reminder = type === 'announcement.reminder';
    await this.notifications.notify(
      { userIds },
      {
        type,
        titleKey: reminder ? 'notif.announcement.reminder.title' : 'notif.announcement.new.title',
        bodyKey: reminder ? 'notif.announcement.reminder.body' : 'notif.announcement.new.body',
        params: { title },
        entityType: 'Announcement',
        entityId: id,
        deepLink: `/announcements/${id}`,
        dedupeKey: dedupe,
      },
    );
  }

  private async sendWhatsapp(
    a: {
      id: string;
      body: string;
      bodyHi: string | null;
      createdBy: string | null;
    },
    recipients: ResolvedRecipient[],
  ) {
    const sender = a.createdBy
      ? await this.prisma.user.findUnique({
          where: { id: a.createdBy },
          select: { employee: { select: { name: true } } },
        })
      : null;
    for (const r of recipients) {
      if (!r.vendorContactId) continue;
      try {
        const text = r.language === 'HI' && a.bodyHi ? a.bodyHi : a.body;
        const res = await this.messaging.enqueue({
          channel: 'WHATSAPP',
          idempotencyKey: `ann:${a.id}:${r.vendorContactId}`,
          recipient: { vendorContactId: r.vendorContactId },
          templateCode: 'announcement',
          language: r.language,
          payload: {
            announcement_text: text.slice(0, 900),
            sender_name: sender?.employee?.name ?? 'ATOL',
            token: a.id,
          },
          entityType: 'Announcement',
          entityId: a.id,
          branchId: r.branchId ?? undefined,
          createdBy: a.createdBy ?? undefined,
        });
        await this.prisma.announcementRecipient.updateMany({
          where: { announcementId: a.id, recipientKey: r.recipientKey },
          data: { messageId: res.messageId },
        });
      } catch (e) {
        this.logger.warn(
          `announcement ${a.id} WhatsApp to ${r.vendorContactId} failed: ${String(e)}`,
        );
      }
    }
  }

  async withdraw(id: string, user: AuthUser) {
    const a = await this.loadManaged(id, user);
    if (a.status === 'WITHDRAWN') return this.manageView(a);
    const row = await this.prisma.announcement.update({
      where: { id },
      data: { status: 'WITHDRAWN', withdrawnAt: new Date() },
    });
    await this.audit.record({
      action: 'DEACTIVATE',
      entity: 'Announcement',
      entityId: id,
      actorId: user.id,
      branchId: row.branchId,
      before: { status: a.status },
      after: { status: 'WITHDRAWN' },
    });
    return this.manageView(row);
  }

  // ------------------------------------------------------------------ attachment

  async attach(
    id: string,
    file: { buffer: Buffer; originalname: string } | undefined,
    user: AuthUser,
  ) {
    const a = await this.loadManaged(id, user);
    const { attachmentMaxMb } = await this.settings.get('announce.limits');
    const kind = this.files.validate(
      file?.buffer,
      file?.originalname ?? '',
      attachmentMaxMb * 1_048_576,
      ['pdf', 'jpg', 'png'],
    );
    const stored = await this.files.save({
      buffer: file!.buffer,
      fileName: file!.originalname,
      kind,
      fileKind: 'ATTACHMENT',
      folder: 'announcements',
      entityType: 'Announcement',
      entityId: id,
      createdBy: user.id,
    });
    await this.prisma.announcement.update({ where: { id }, data: { attachmentFileId: stored.id } });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'Announcement',
      entityId: id,
      actorId: user.id,
      branchId: a.branchId,
      after: { attachment: stored.fileName, sizeBytes: Number(stored.sizeBytes) },
    });
    return {
      id,
      attachment: {
        fileName: stored.fileName,
        mime: stored.mime,
        sizeBytes: Number(stored.sizeBytes),
      },
    };
  }

  async attachment(id: string, user: AuthUser) {
    const a = await this.visibleTo(id, user);
    if (!a.attachmentFileId) throw new AppException('NOT_FOUND');
    return this.files.read(a.attachmentFileId);
  }

  // ------------------------------------------------------------------ reading

  private async loadManaged(id: string, user: AuthUser) {
    return this.scope.requireVisible(
      user,
      'Announcement',
      (where) => this.prisma.announcement.findFirst({ where }),
      { id },
    );
  }

  /** Managers (announce.send) see announcements in scope; everyone else only those addressed to them. */
  private async visibleTo(id: string, user: AuthUser) {
    if (user.permissions.has('announce.send') && user.type === 'STAFF') {
      const managed = await this.prisma.announcement.findFirst({
        where: await this.scope.scoped(user, 'Announcement', { id }),
      });
      if (managed) return managed;
    }
    const a = await this.prisma.announcement.findFirst({
      where: { id, status: 'PUBLISHED', recipients: { some: this.mine(user) } },
    });
    if (!a) throw new AppException('NOT_FOUND');
    return a;
  }

  private mine(user: AuthUser): Prisma.AnnouncementRecipientWhereInput {
    return user.type === 'VENDOR' ? { vendorId: user.vendorId ?? '-' } : { userId: user.id };
  }

  private manageView(a: Prisma.AnnouncementGetPayload<object>) {
    return {
      id: a.id,
      title: a.title,
      titleHi: a.titleHi,
      body: a.body,
      bodyHi: a.bodyHi,
      status: a.status,
      publishAt: a.publishAt,
      publishedAt: a.publishedAt,
      expiresAt: a.expiresAt,
      requireRead: a.requireRead,
      sendWhatsapp: a.sendWhatsapp,
      recipientCount: a.recipientCount,
      hasAttachment: !!a.attachmentFileId,
      audience: a.audience,
    };
  }

  private async readIds(user: AuthUser): Promise<Set<string>> {
    const rows =
      user.type === 'VENDOR'
        ? await this.prisma.announcementRead.findMany({
            where: { user: { vendorContact: { vendorId: user.vendorId ?? '-' } } },
            select: { announcementId: true },
          })
        : await this.prisma.announcementRead.findMany({
            where: { userId: user.id },
            select: { announcementId: true },
          });
    return new Set(rows.map((r) => r.announcementId));
  }

  private text(
    a: { title: string; titleHi: string | null; body: string; bodyHi: string | null },
    user: AuthUser,
  ) {
    const hi = user.language === 'hi';
    return {
      title: hi && a.titleHi ? a.titleHi : a.title,
      body: hi && a.bodyHi ? a.bodyHi : a.body,
    };
  }

  /** The caller's own feed: published, not expired, addressed to them, newest first, with read state. */
  async feed(q: AnnouncementFeedQueryDto, user: AuthUser) {
    const readIds = await this.readIds(user);
    const base: Prisma.AnnouncementWhereInput = {
      status: 'PUBLISHED',
      OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }],
      recipients: { some: this.mine(user) },
    };
    const where: Prisma.AnnouncementWhereInput = q.unread
      ? { ...base, id: { notIn: [...readIds] } }
      : base;
    const unreadCount = await this.prisma.announcement.count({
      where: { ...base, id: { notIn: [...readIds] } },
    });
    const page = await paginate(q, async ({ skip, take }) => {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.announcement.findMany({ where, skip, take, orderBy: { publishedAt: 'desc' } }),
        this.prisma.announcement.count({ where }),
      ]);
      return [
        rows.map((a) => ({
          id: a.id,
          ...this.text(a, user),
          publishedAt: a.publishedAt,
          requireRead: a.requireRead,
          hasAttachment: !!a.attachmentFileId,
          read: readIds.has(a.id),
        })),
        total,
      ] as const;
    });
    return { ...page, meta: { ...page.meta, unreadCount } };
  }

  async get(id: string, user: AuthUser) {
    const a = await this.visibleTo(id, user);
    const manager = user.type === 'STAFF' && user.permissions.has('announce.send');
    return {
      id: a.id,
      ...this.text(a, user),
      status: a.status,
      publishedAt: a.publishedAt,
      expiresAt: a.expiresAt,
      requireRead: a.requireRead,
      hasAttachment: !!a.attachmentFileId,
      read: (await this.readIds(user)).has(id),
      ...(manager ? { manage: this.manageView(a) } : {}),
    };
  }

  /** Idempotent: the unique (announcement, user) row is created once; a repeat returns the first read time. */
  async markRead(id: string, user: AuthUser) {
    const a = await this.prisma.announcement.findFirst({
      where: { id, status: 'PUBLISHED', recipients: { some: this.mine(user) } },
      select: { id: true },
    });
    if (!a) throw new AppException('NOT_FOUND');
    const row = await this.prisma.announcementRead.upsert({
      where: { announcementId_userId: { announcementId: id, userId: user.id } },
      create: { announcementId: id, userId: user.id, createdBy: user.id },
      update: {},
    });
    return { id, read: true, readAt: row.readAt };
  }

  async manageList(q: AnnouncementFeedQueryDto, user: AuthUser) {
    const where = await this.scope.scoped<Prisma.AnnouncementWhereInput>(user, 'Announcement', {});
    return paginate(q, async ({ skip, take }) => {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.announcement.findMany({ where, skip, take, orderBy: { createdAt: 'desc' } }),
        this.prisma.announcement.count({ where }),
      ]);
      return [rows.map((a) => this.manageView(a)), total] as const;
    });
  }

  private async readState(id: string) {
    const readers = await this.prisma.announcementRead.findMany({
      take: REPORT_ROW_CAP,
      where: { announcementId: id },
      select: {
        readAt: true,
        userId: true,
        user: { select: { vendorContact: { select: { vendorId: true } } } },
      },
    });
    const byUser = new Map(readers.map((r) => [r.userId, r.readAt]));
    const byVendor = new Map<string, Date>();
    for (const r of readers) {
      const v = r.user.vendorContact?.vendorId;
      if (v && !byVendor.has(v)) byVendor.set(v, r.readAt);
    }
    return { byUser, byVendor };
  }

  /** Who read it: counts plus names, within the caller's branches (a Branch Manager never sees other branches). */
  async reads(id: string, q: ReadsQueryDto, user: AuthUser) {
    await this.loadManaged(id, user);
    let branchFilter: Prisma.AnnouncementRecipientWhereInput = {};
    if (q.branchId) {
      this.scope.assertBranch(user, q.branchId);
      branchFilter = { branchId: q.branchId };
    } else if (!user.scope.company) {
      branchFilter = { branchId: { in: user.scope.branchIds } };
    }
    const all = await this.prisma.announcementRecipient.findMany({
      take: REPORT_ROW_CAP,
      where: { announcementId: id, ...branchFilter },
      select: { id: true, userId: true, vendorId: true, branchId: true },
    });
    const { byUser, byVendor } = await this.readState(id);
    const rows = all.map((r) => ({
      ...r,
      readAt:
        (r.userId ? byUser.get(r.userId) : r.vendorId ? byVendor.get(r.vendorId) : undefined) ??
        null,
    }));
    const read = rows.filter((r) => r.readAt).length;
    const filtered = q.unreadOnly ? rows.filter((r) => !r.readAt) : rows;
    const pageRows = filtered.slice((q.page - 1) * q.pageSize, q.page * q.pageSize);
    const users = await this.prisma.user.findMany({
      where: { id: { in: pageRows.map((r) => r.userId).filter((x): x is string => !!x) } },
      select: { id: true, employee: { select: { name: true } } },
    });
    const vendors = await this.prisma.vendor.findMany({
      where: { id: { in: pageRows.map((r) => r.vendorId).filter((x): x is string => !!x) } },
      select: { id: true, firm: true },
    });
    const uName = new Map(users.map((u) => [u.id, u.employee?.name ?? '']));
    const vName = new Map(vendors.map((v) => [v.id, v.firm]));
    return {
      data: pageRows.map((r) => ({
        kind: r.userId ? 'STAFF' : 'PARTNER',
        name: (r.userId ? uName.get(r.userId) : r.vendorId ? vName.get(r.vendorId) : '') ?? '',
        branchId: r.branchId,
        read: !!r.readAt,
        readAt: r.readAt,
      })),
      meta: {
        page: q.page,
        pageSize: q.pageSize,
        total: filtered.length,
        counts: { total: rows.length, read, unread: rows.length - read },
      },
    };
  }

  /** Reminds everyone in scope who has not read it; one reminder per person per day (dedupe key). */
  async remind(id: string, user: AuthUser) {
    const a = await this.loadManaged(id, user);
    if (a.status !== 'PUBLISHED') throw new AppException('INVALID_STATE_TRANSITION');
    const branchFilter: Prisma.AnnouncementRecipientWhereInput = user.scope.company
      ? {}
      : { branchId: { in: user.scope.branchIds } };
    const recipients = await this.prisma.announcementRecipient.findMany({
      take: REPORT_ROW_CAP,
      where: { announcementId: id, ...branchFilter },
      select: { userId: true, vendorId: true },
    });
    const { byUser, byVendor } = await this.readState(id);
    const staff = recipients
      .filter((r) => r.userId && !byUser.has(r.userId))
      .map((r) => r.userId as string);
    const vendorIds = recipients
      .filter((r) => r.vendorId && !byVendor.has(r.vendorId))
      .map((r) => r.vendorId as string);
    const targets = [...staff, ...(vendorIds.length ? await this.vendorUserIds(vendorIds) : [])];
    if (targets.length)
      await this.notifyUsers(
        id,
        a.title,
        targets,
        'announcement.reminder',
        `annrem:${id}:${new Date().toISOString().slice(0, 10)}`,
      );
    await this.audit.record({
      action: 'UPDATE',
      entity: 'Announcement',
      entityId: id,
      actorId: user.id,
      branchId: a.branchId,
      after: { reminded: targets.length },
    });
    return { id, reminded: targets.length };
  }
}
