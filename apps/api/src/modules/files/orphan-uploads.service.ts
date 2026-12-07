import { Injectable, Logger } from '@nestjs/common';
import { AuditService } from '../../common/audit/audit.service';
import { PrismaService } from '../../common/prisma/prisma.service';
import { FileStoreService } from './file-store.service';

/** An enquiry upload that no enquiry claimed within this many hours is cleaned up. */
export const ORPHAN_AFTER_HOURS = 24;
const BATCH = 200;
const MAX_BATCHES = 25;

export interface OrphanSweepResult {
  removed: number;
  /** Rows were removed but the bytes were already gone or could not be deleted. */
  bytesMissing: number;
}

/**
 * Orphan upload cleanup (M03 US-03): a file uploaded for an enquiry form (`RFQ` kind, `enquiries/` folder) that no enquiry
 * claimed within 24 hours has no owner record any more. The row is marked deleted (history is never hard-deleted) and
 * the stored bytes are removed. Idempotent: a deleted or claimed file is never selected, a claim racing the sweep wins
 * (the update only matches a still-unattached row), and a second run finds nothing. The audit entry holds counts only.
 */
@Injectable()
export class OrphanUploadsService {
  private readonly logger = new Logger(OrphanUploadsService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly files: FileStoreService,
    private readonly audit: AuditService,
  ) {}

  async sweep(now = new Date()): Promise<OrphanSweepResult> {
    const cutoff = new Date(now.getTime() - ORPHAN_AFTER_HOURS * 3_600_000);
    let removed = 0;
    let bytesMissing = 0;
    for (let i = 0; i < MAX_BATCHES; i++) {
      const rows = await this.prisma.fileObject.findMany({
        where: {
          kind: 'RFQ',
          storageKey: { startsWith: 'enquiries/' },
          entityType: null,
          entityId: null,
          deletedAt: null,
          createdAt: { lt: cutoff },
        },
        select: { id: true, storageKey: true },
        orderBy: { createdAt: 'asc' },
        take: BATCH,
      });
      if (!rows.length) break;
      for (const r of rows) {
        const res = await this.prisma.fileObject.updateMany({
          where: { id: r.id, entityType: null, entityId: null, deletedAt: null },
          data: { deletedAt: now },
        });
        if (!res.count) continue; // claimed in the meantime
        removed += 1;
        if (!(await this.files.removeBytes(r.storageKey))) bytesMissing += 1;
      }
      if (rows.length < BATCH) break;
    }
    if (removed) {
      await this.audit.record({
        action: 'UPDATE',
        entity: 'FileObject',
        actorRole: 'SYSTEM',
        reason: 'ORPHAN_UPLOAD_CLEANUP',
        after: { removed, bytesMissing, olderThanHours: ORPHAN_AFTER_HOURS },
      });
      this.logger.log(`orphan uploads removed: ${removed}`);
    }
    return { removed, bytesMissing };
  }
}
