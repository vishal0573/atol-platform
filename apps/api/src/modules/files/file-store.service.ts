import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { dirname, resolve, sep } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FileKind } from '@prisma/client';
import type { Env } from '../../config/env.schema';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { mimeOf, sniff, SniffedKind } from './sniff';

/** The single place that writes uploaded files (STORAGE_LOCAL_ROOT/<folder>/YYYY/MM/<uuid>.<ext>) and their FileObject row. */
@Injectable()
export class FileStoreService {
  private readonly root: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {
    this.root = resolve(config.get('STORAGE_LOCAL_ROOT', { infer: true }));
  }

  /** Checks size and content type; throws FILE_TOO_LARGE / FILE_TYPE_NOT_ALLOWED. */
  validate(
    buf: Buffer | undefined,
    fileName: string,
    maxBytes: number,
    allowed: SniffedKind[],
  ): SniffedKind {
    if (!buf || !buf.length) throw new AppException('FILE_TYPE_NOT_ALLOWED');
    if (buf.length > maxBytes)
      throw new AppException('FILE_TOO_LARGE', { maxMb: Math.floor(maxBytes / 1_048_576) });
    const kind = sniff(buf, fileName);
    if (!kind || !allowed.includes(kind)) throw new AppException('FILE_TYPE_NOT_ALLOWED');
    return kind;
  }

  async save(a: {
    buffer: Buffer;
    fileName: string;
    kind: SniffedKind;
    fileKind: FileKind;
    folder: string;
    entityType?: string;
    entityId?: string;
    expiresOn?: Date;
    createdBy?: string;
  }) {
    const now = new Date();
    const storageKey = `${a.folder}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${a.kind}`;
    const full = resolve(this.root, storageKey);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, a.buffer);
    return this.prisma.fileObject.create({
      data: {
        kind: a.fileKind,
        storageKey,
        fileName: a.fileName.replace(/[\r\n"\\/]/g, '_').slice(0, 200),
        mime: mimeOf(a.kind),
        sizeBytes: BigInt(a.buffer.length),
        sha256: createHash('sha256').update(a.buffer).digest('hex'),
        entityType: a.entityType,
        entityId: a.entityId,
        expiresOn: a.expiresOn,
        createdBy: a.createdBy,
      },
    });
  }

  async read(fileId: string): Promise<{ buffer: Buffer; fileName: string; mime: string }> {
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f || f.deletedAt) throw new AppException('NOT_FOUND');
    const full = resolve(this.root, f.storageKey);
    if (!full.startsWith(this.root + sep)) throw new AppException('NOT_FOUND'); // path traversal guard
    try {
      return { buffer: await readFile(full), fileName: f.fileName, mime: f.mime };
    } catch {
      throw new AppException('NOT_FOUND');
    }
  }

  /** Removes the stored bytes of a file (never the row). A missing file is fine, so a retry is harmless. */
  async removeBytes(storageKey: string): Promise<boolean> {
    const full = resolve(this.root, storageKey);
    if (!full.startsWith(this.root + sep)) return false; // path traversal guard
    try {
      await rm(full, { force: true });
      return true;
    } catch {
      return false;
    }
  }
}
