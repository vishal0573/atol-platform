import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { FileKind } from '@prisma/client';
import type { Env } from '../../config/env.schema';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';

/**
 * Local-disk storage for import files and error files (STORAGE_DRIVER=local on aaPanel, doc 07). Files are written
 * under STORAGE_LOCAL_ROOT/imports/YYYY/MM/<uuid>.<ext>; the DB row (FileObject) is the source of truth.
 * The general files module (ATOL-616) can take over the same FileObject rows later.
 */
@Injectable()
export class ImportFileStore {
  private readonly root: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {
    this.root = resolve(config.get('STORAGE_LOCAL_ROOT', { infer: true }));
  }

  async save(args: {
    buffer: Buffer;
    fileName: string;
    ext: 'xlsx' | 'csv';
    mime: string;
    kind: FileKind;
    entityType?: string;
    entityId?: string;
    createdBy: string;
  }) {
    const now = new Date();
    const storageKey = `imports/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${args.ext}`;
    const full = resolve(this.root, storageKey);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, args.buffer);
    return this.prisma.fileObject.create({
      data: {
        kind: args.kind,
        storageKey,
        fileName: args.fileName.slice(0, 200),
        mime: args.mime,
        sizeBytes: BigInt(args.buffer.length),
        sha256: createHash('sha256').update(args.buffer).digest('hex'),
        entityType: args.entityType,
        entityId: args.entityId,
        createdBy: args.createdBy,
      },
    });
  }

  async read(fileId: string): Promise<{ buffer: Buffer; fileName: string; mime: string }> {
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f || f.deletedAt) throw new AppException('NOT_FOUND');
    const full = resolve(this.root, f.storageKey);
    if (!full.startsWith(this.root)) throw new AppException('NOT_FOUND'); // path traversal guard
    try {
      return { buffer: await readFile(full), fileName: f.fileName, mime: f.mime };
    } catch {
      throw new AppException('NOT_FOUND');
    }
  }
}
