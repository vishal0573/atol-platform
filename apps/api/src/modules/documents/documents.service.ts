import { Injectable, Logger, OnModuleInit, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { paginate } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { registerScopeRule, ScopeService } from '../../common/scope';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { FileStoreService } from '../files/file-store.service';
import { signClaims, verifyToken } from '../files/signed-url';
import { NotificationsService } from '../notifications/notifications.service';
import { ListOptionsService } from '../masters/list-options.service';
import { TimersService } from '../requirements/timers.service';
import { API_PREFIX } from '../../setup-app';
import type {
  DocumentListQueryDto,
  UpdateDocumentDto,
  UploadDocumentDto,
} from './dto/documents.dto';

/** Documents follow their branch; the uploader sees their own; a partner sees only their own vendor's (ATOL-616). */
registerScopeRule('Document', { branch: 'branchId', owner: 'ownerEmployeeId', vendor: 'vendorId' });

const TICK_MS = 6 * 3_600_000;
const day = (d: Date) => d.toISOString().slice(0, 10);

export interface DocumentFile {
  buffer: Buffer;
  originalname: string;
}

@Injectable()
export class DocumentsService implements OnModuleInit, OnApplicationBootstrap {
  private readonly logger = new Logger(DocumentsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly scope: ScopeService,
    private readonly audit: AuditService,
    private readonly files: FileStoreService,
    private readonly settings: SettingsService,
    private readonly notifications: NotificationsService,
    private readonly timers: TimersService,
    private readonly cls: ClsService,
    private readonly config: ConfigService<Env, true>,
    private readonly options: ListOptionsService,
  ) {}

  onModuleInit(): void {
    this.timers.register('docs-expiry-tick', () =>
      this.cls.run(() => this.notifyExpiring().then(() => undefined)),
    );
  }

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    await this.timers.scheduleRepeat('docs-expiry-tick', 'docs-expiry-tick', TICK_MS);
  }

  /** Staff need `docs.manage`; a partner works on their own vendor's documents only (doc 03: "S (own)"). */
  private assertAccess(user: AuthUser): void {
    if (user.type === 'VENDOR' ? !user.vendorId : !user.permissions.has('docs.manage'))
      throw new AppException('FORBIDDEN');
  }

  private view(d: Prisma.DocumentGetPayload<{ include: { file: true } }>) {
    return {
      id: d.id,
      title: d.title,
      docType: d.docType,
      vendorId: d.vendorId,
      clientId: d.clientId,
      branchId: d.branchId,
      expiresOn: d.expiresOn ? day(d.expiresOn) : null,
      archivedAt: d.archivedAt,
      createdAt: d.createdAt,
      file: { fileName: d.file.fileName, mime: d.file.mime, sizeBytes: Number(d.file.sizeBytes) },
    };
  }

  private async load(user: AuthUser, id: string, archived = false) {
    this.assertAccess(user);
    return this.scope.requireVisible(
      user,
      'Document',
      (where) => this.prisma.document.findFirst({ where, include: { file: true } }),
      archived ? { id } : { id, archivedAt: null },
    );
  }

  async upload(dto: UploadDocumentDto, file: DocumentFile | undefined, user: AuthUser) {
    this.assertAccess(user);
    const limits = await this.settings.get('docs.limits');
    const kind = this.files.validate(
      file?.buffer,
      file?.originalname ?? '',
      limits.maxMb * 1_048_576,
      ['pdf', 'jpg', 'png', 'xlsx'],
    );
    let vendorId = dto.vendorId ?? null;
    let clientId = dto.clientId ?? null;
    let branchId: string | null = null;
    if (user.type === 'VENDOR') {
      if (clientId || (vendorId && vendorId !== user.vendorId)) throw new AppException('FORBIDDEN');
      vendorId = user.vendorId ?? null;
    }
    if (vendorId && user.type === 'STAFF')
      await this.scope.requireVisible(
        user,
        'Vendor',
        (where) => this.prisma.vendor.findFirst({ where, select: { id: true } }),
        { id: vendorId, deletedAt: null },
      );
    if (vendorId) {
      const v = await this.prisma.vendor.findFirst({
        where: { id: vendorId, deletedAt: null },
        select: { onboardingBranchId: true },
      });
      if (!v) throw new AppException('NOT_FOUND');
      branchId = v.onboardingBranchId;
    }
    if (clientId && user.type === 'STAFF') {
      const c = await this.scope.requireVisible(
        user,
        'Client',
        (where) => this.prisma.client.findFirst({ where, select: { id: true } }),
        { id: clientId },
      );
      clientId = c.id;
    }
    if (!vendorId && !clientId && !dto.title) throw new AppException('VALIDATION_FAILED');
    if (user.type === 'STAFF' && !branchId) branchId = user.scope.branchIds[0] ?? null;
    if (
      user.type === 'STAFF' &&
      branchId &&
      !user.scope.company &&
      !this.scope.canAccessBranch(user, branchId)
    )
      branchId = user.scope.branchIds[0] ?? null;
    await this.options.assertCode('DOC_TYPE', dto.docType, 'docType');
    const expiresOn = dto.expiresOn ? new Date(dto.expiresOn.slice(0, 10)) : undefined;
    const stored = await this.files.save({
      buffer: file!.buffer,
      fileName: file!.originalname,
      kind,
      fileKind: 'VENDOR_DOC',
      folder: 'docs',
      entityType: 'Document',
      expiresOn,
      createdBy: user.id,
    });
    const row = await this.prisma.document.create({
      data: {
        fileId: stored.id,
        docType: dto.docType,
        title: dto.title,
        vendorId,
        clientId,
        branchId,
        ownerEmployeeId: user.employeeId ?? null,
        uploadedById: user.id,
        expiresOn,
        createdBy: user.id,
      },
      include: { file: true },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'Document',
      entityId: row.id,
      actorId: user.id,
      branchId,
      after: {
        docType: row.docType,
        title: row.title,
        vendorId,
        clientId,
        sizeBytes: stored.sizeBytes,
      },
    });
    return this.view(row);
  }

  async list(q: DocumentListQueryDto, user: AuthUser) {
    this.assertAccess(user);
    const filters: Prisma.DocumentWhereInput = {
      ...(q.includeArchived ? {} : { archivedAt: null }),
      ...(q.vendorId ? { vendorId: q.vendorId } : {}),
      ...(q.clientId ? { clientId: q.clientId } : {}),
      ...(q.docType ? { docType: q.docType } : {}),
      ...(q.expiringInDays !== undefined
        ? { expiresOn: { lte: new Date(Date.now() + q.expiringInDays * 86_400_000) } }
        : {}),
    };
    const where = await this.scope.scoped<Prisma.DocumentWhereInput>(user, 'Document', filters);
    return paginate(q, async ({ skip, take }) => {
      const [rows, total] = await this.prisma.$transaction([
        this.prisma.document.findMany({
          where,
          skip,
          take,
          include: { file: true },
          orderBy: [{ expiresOn: { sort: 'asc', nulls: 'last' } }, { createdAt: 'desc' }],
        }),
        this.prisma.document.count({ where }),
      ]);
      return [rows.map((r) => this.view(r)), total] as const;
    });
  }

  async get(id: string, user: AuthUser) {
    return this.view(await this.load(user, id, true));
  }

  async update(id: string, dto: UpdateDocumentDto, user: AuthUser) {
    const before = await this.load(user, id);
    if (dto.docType)
      await this.options.assertCode('DOC_TYPE', dto.docType, 'docType', before.docType);
    const expiresOn =
      dto.expiresOn === undefined
        ? undefined
        : dto.expiresOn === null
          ? null
          : new Date(dto.expiresOn.slice(0, 10));
    const row = await this.prisma.document.update({
      where: { id },
      data: {
        ...(dto.title ? { title: dto.title } : {}),
        ...(dto.docType ? { docType: dto.docType } : {}),
        ...(expiresOn !== undefined ? { expiresOn, expiryNotifiedAt: null } : {}),
      },
      include: { file: true },
    });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'Document',
      entityId: id,
      actorId: user.id,
      branchId: row.branchId,
      before: { title: before.title, docType: before.docType, expiresOn: before.expiresOn },
      after: { title: row.title, docType: row.docType, expiresOn: row.expiresOn },
    });
    return this.view(row);
  }

  async archive(id: string, user: AuthUser) {
    const before = await this.load(user, id);
    await this.prisma.document.update({ where: { id }, data: { archivedAt: new Date() } });
    await this.audit.record({
      action: 'DEACTIVATE',
      entity: 'Document',
      entityId: id,
      actorId: user.id,
      branchId: before.branchId,
      before: { title: before.title },
    });
    return { id, archived: true };
  }

  /** A short-lived signed link to one document, only for a principal that can see it (404 otherwise). */
  async link(id: string, user: AuthUser) {
    const doc = await this.load(user, id);
    const ttl = (await this.settings.get('docs.limits')).signedUrlTtlSec;
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const token = signClaims(
      { d: doc.id, f: doc.fileId, u: user.id, exp },
      this.config.get('TOKEN_HMAC_KEY', { infer: true }),
    );
    await this.audit.record({
      action: 'READ_CONFIDENTIAL',
      entity: 'Document',
      entityId: doc.id,
      actorId: user.id,
      branchId: doc.branchId,
      after: { link: true, ttlSec: ttl },
    });
    return {
      url: `/${API_PREFIX}/files/signed/${token}`,
      expiresAt: new Date(exp * 1000).toISOString(),
      expiresInSec: ttl,
    };
  }

  /** Public download by token: HMAC checked in constant time, expiry enforced, archived documents refused, every use audited. */
  async download(token: string) {
    const v = verifyToken(token, this.config.get('TOKEN_HMAC_KEY', { infer: true }));
    if (!v.ok) throw new AppException('SIGNED_URL_INVALID');
    if (v.claims.k === 'ENQ') return this.downloadEnquiryFile(v.claims);
    const doc = await this.prisma.document.findFirst({
      where: { id: v.claims.d, fileId: v.claims.f, archivedAt: null },
      select: { id: true, branchId: true, fileId: true },
    });
    if (!doc) throw new AppException('SIGNED_URL_INVALID');
    const file = await this.files.read(doc.fileId);
    await this.audit.record({
      action: 'READ_CONFIDENTIAL',
      entity: 'Document',
      entityId: doc.id,
      actorId: v.claims.u,
      branchId: doc.branchId,
      after: { download: true },
    });
    return file;
  }

  /** An enquiry attachment (link issued by the enquiries module after its own scope check); the file must still belong to that enquiry. */
  private async downloadEnquiryFile(c: { d: string; f: string; u: string }) {
    const f = await this.prisma.fileObject.findFirst({
      where: { id: c.f, entityType: 'Enquiry', entityId: c.d, deletedAt: null },
      select: { id: true },
    });
    const enquiry = f
      ? await this.prisma.enquiry.findFirst({
          where: { id: c.d, deletedAt: null },
          select: { id: true, branchId: true },
        })
      : null;
    if (!f || !enquiry) throw new AppException('SIGNED_URL_INVALID');
    const file = await this.files.read(f.id);
    await this.audit.record({
      action: 'READ_CONFIDENTIAL',
      entity: 'Enquiry',
      entityId: enquiry.id,
      actorId: c.u,
      branchId: enquiry.branchId,
      after: { attachmentDownload: f.id },
    });
    return file;
  }

  /** Daily-ish sweep: documents expiring within `expiryRemindDays` notify the owner and the branch manager once. */
  async notifyExpiring(now = new Date()): Promise<number> {
    const days = (await this.settings.get('docs.limits')).expiryRemindDays;
    const due = await this.prisma.document.findMany({
      where: {
        archivedAt: null,
        expiryNotifiedAt: null,
        expiresOn: { not: null, lte: new Date(now.getTime() + days * 86_400_000) },
      },
      take: 200,
      select: {
        id: true,
        title: true,
        docType: true,
        branchId: true,
        expiresOn: true,
        uploadedById: true,
      },
    });
    for (const d of due) {
      const claimed = await this.prisma.document.updateMany({
        where: { id: d.id, expiryNotifiedAt: null },
        data: { expiryNotifiedAt: now },
      });
      if (!claimed.count) continue;
      await this.notifications.notify(
        {
          userIds: d.uploadedById ? [d.uploadedById] : [],
          ...(d.branchId ? { roles: ['BRANCH_MANAGER'], branchId: d.branchId } : {}),
        },
        {
          type: 'doc.expiring',
          titleKey: 'notif.doc.expiring.title',
          bodyKey: 'notif.doc.expiring.body',
          params: { title: d.title, docType: d.docType, date: d.expiresOn ? day(d.expiresOn) : '' },
          severity: 'WARN',
          entityType: 'Document',
          entityId: d.id,
          deepLink: `/documents/${d.id}`,
          dedupeKey: `doc-exp:${d.id}`,
        },
      );
    }
    if (due.length) this.logger.log(`document expiry reminders: ${due.length}`);
    return due.length;
  }
}
