import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { FileStoreService } from '../files/file-store.service';
import { signClaims } from '../files/signed-url';
import type { SniffedKind } from '../files/sniff';
import { fieldError } from '../requirements/guards';
import { RequirementAccess } from '../requirements/requirement-access.service';
import { API_PREFIX } from '../../setup-app';
import { EDITABLE_STATUSES } from './domain/enquiry.machine';

/** The customer email / RFQ files: PDF, Excel, Word, Outlook (.msg/.eml) and images, up to 25 MB (M03 US-03). */
export const ENQUIRY_ATTACHMENT_MAX_BYTES = 25 * 1_048_576;
export const ENQUIRY_ATTACHMENT_KINDS: SniffedKind[] = [
  'pdf',
  'xlsx',
  'xls',
  'docx',
  'msg',
  'eml',
  'jpg',
  'png',
];
/** A file may be claimed by an enquiry only if it is one of these kinds (never a vendor document, import, ...). */
const CLAIMABLE = ['RFQ', 'ATTACHMENT'] as const;

/**
 * Enquiry attachments (M03 US-03/04). Uploads go through the shared files module (content sniffing, size, one
 * storage layout); downloads are short-lived signed links issued only after the enquiry scope check.
 */
@Injectable()
export class EnquiryAttachmentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly access: RequirementAccess,
    private readonly files: FileStoreService,
    private readonly audit: AuditService,
    private readonly settings: SettingsService,
    private readonly config: ConfigService<Env, true>,
  ) {}

  /** Stores the file unattached (owned by the uploader) so the form can pass its id on create/update. */
  async upload(file: { buffer: Buffer; originalname: string } | undefined, user: AuthUser) {
    const kind = this.files.validate(
      file?.buffer,
      file?.originalname ?? '',
      ENQUIRY_ATTACHMENT_MAX_BYTES,
      ENQUIRY_ATTACHMENT_KINDS,
    );
    const f = await this.files.save({
      buffer: (file as { buffer: Buffer }).buffer,
      fileName: file?.originalname || `attachment.${kind}`,
      kind,
      fileKind: 'RFQ',
      folder: 'enquiries',
      createdBy: user.id,
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'FileObject',
      entityId: f.id,
      actorId: user.id,
      after: { purpose: 'enquiry-attachment', name: f.fileName, sizeBytes: Number(f.sizeBytes) },
    });
    return this.view(f);
  }

  /**
   * Attaches uploaded files to an enquiry inside the caller's transaction. A file may be claimed only if it is an
   * enquiry upload of this user that is still unattached (or already on this enquiry): ids of other people's files
   * or of vendor documents answer REF_NOT_FOUND.
   */
  async claim(
    tx: Prisma.TransactionClient,
    enquiryId: string,
    ids: string[] | undefined,
    user: AuthUser,
  ) {
    if (!ids?.length) return;
    const unique = [...new Set(ids)];
    const found = await tx.fileObject.count({
      where: {
        id: { in: unique },
        deletedAt: null,
        kind: { in: [...CLAIMABLE] },
        OR: [
          { entityType: null, entityId: null, createdBy: user.id },
          { entityType: 'Enquiry', entityId: enquiryId },
        ],
      },
    });
    if (found !== unique.length) throw fieldError('attachmentFileIds', 'REF_NOT_FOUND');
    await tx.fileObject.updateMany({
      where: { id: { in: unique } },
      data: { entityType: 'Enquiry', entityId: enquiryId },
    });
  }

  list(enquiryId: string) {
    return this.prisma.fileObject
      .findMany({
        where: { entityType: 'Enquiry', entityId: enquiryId, deletedAt: null },
        orderBy: { createdAt: 'asc' },
        select: {
          id: true,
          fileName: true,
          mime: true,
          sizeBytes: true,
          kind: true,
          createdAt: true,
        },
      })
      .then((rows) => rows.map((r) => this.view(r)));
  }

  /** Signed, expiring download link. 404 outside the enquiry scope (a partner has no enquiry permission at all). */
  async link(enquiryId: string, fileId: string, user: AuthUser) {
    const e = await this.visible(user, enquiryId);
    const f = await this.prisma.fileObject.findFirst({
      where: { id: fileId, entityType: 'Enquiry', entityId: e.id, deletedAt: null },
      select: { id: true },
    });
    if (!f) throw new AppException('NOT_FOUND');
    const ttl = (await this.settings.get('docs.limits')).signedUrlTtlSec;
    const exp = Math.floor(Date.now() / 1000) + ttl;
    const token = signClaims(
      { d: e.id, f: f.id, u: user.id, exp, k: 'ENQ' },
      this.config.get('TOKEN_HMAC_KEY', { infer: true }),
    );
    await this.audit.record({
      action: 'READ_CONFIDENTIAL',
      entity: 'Enquiry',
      entityId: e.id,
      actorId: user.id,
      branchId: e.branchId,
      after: { attachmentLink: f.id, ttlSec: ttl },
    });
    return {
      url: `/${API_PREFIX}/files/signed/${token}`,
      expiresAt: new Date(exp * 1000).toISOString(),
      expiresInSec: ttl,
    };
  }

  /** Removes an attachment from an enquiry that is still editable (the file row is kept, soft deleted, audited). */
  async remove(enquiryId: string, fileId: string, user: AuthUser) {
    const e = await this.access.requireWritable(
      user,
      'Enquiry',
      (where) =>
        this.prisma.enquiry.findFirst({
          where,
          select: { id: true, number: true, status: true, branchId: true },
        }),
      { id: enquiryId, deletedAt: null },
    );
    if (!EDITABLE_STATUSES.includes(e.status)) {
      throw new AppException('INVALID_STATE_TRANSITION', {
        entity: 'Enquiry',
        from: e.status,
        action: 'edit',
      });
    }
    const f = await this.prisma.fileObject.findFirst({
      where: { id: fileId, entityType: 'Enquiry', entityId: e.id, deletedAt: null },
      select: { id: true, fileName: true },
    });
    if (!f) throw new AppException('NOT_FOUND');
    await this.prisma.$transaction(async (tx) => {
      await tx.fileObject.update({ where: { id: f.id }, data: { deletedAt: new Date() } });
      await this.audit.record(
        {
          action: 'UPDATE',
          entity: 'Enquiry',
          entityId: e.id,
          actorId: user.id,
          branchId: e.branchId,
          after: { action: 'attachment_removed', fileId: f.id, name: f.fileName },
        },
        tx,
      );
    });
    return { removed: true };
  }

  private visible(user: AuthUser, id: string) {
    return this.access.require(
      user,
      'Enquiry',
      (where) => this.prisma.enquiry.findFirst({ where, select: { id: true, branchId: true } }),
      { id, deletedAt: null },
    );
  }

  private view(f: {
    id: string;
    fileName: string;
    mime: string;
    sizeBytes: bigint;
    kind: string;
    createdAt?: Date;
  }) {
    return {
      id: f.id,
      fileName: f.fileName,
      mime: f.mime,
      sizeBytes: Number(f.sizeBytes),
      kind: f.kind,
      createdAt: f.createdAt?.toISOString(),
    };
  }
}
