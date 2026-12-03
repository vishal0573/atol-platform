import { createHash, randomUUID } from 'node:crypto';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { extensionOf } from './domain/attachments';

/** Email attachments on the same local storage as every other FileObject (STORAGE_LOCAL_ROOT/email/YYYY/MM). */
@Injectable()
export class EmailFileStore {
  private readonly root: string;

  constructor(
    config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {
    this.root = resolve(config.get('STORAGE_LOCAL_ROOT', { infer: true }));
  }

  async save(a: {
    buffer: Buffer;
    fileName: string;
    mime: string;
    entityId?: string;
    createdBy?: string;
  }) {
    const now = new Date();
    const ext =
      extensionOf(a.fileName)
        .replace(/[^a-z0-9]/g, '')
        .slice(0, 8) || 'bin';
    const storageKey = `email/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${ext}`;
    const full = resolve(this.root, storageKey);
    await mkdir(dirname(full), { recursive: true });
    await writeFile(full, a.buffer);
    return this.prisma.fileObject.create({
      data: {
        kind: 'EMAIL_ATTACHMENT',
        storageKey,
        fileName: a.fileName.slice(0, 200),
        mime: a.mime.slice(0, 100),
        sizeBytes: BigInt(a.buffer.length),
        sha256: createHash('sha256').update(a.buffer).digest('hex'),
        entityType: 'EmailMessage',
        entityId: a.entityId,
        createdBy: a.createdBy,
      },
    });
  }

  async read(fileId: string): Promise<{ buffer: Buffer; fileName: string; mime: string }> {
    const f = await this.prisma.fileObject.findUnique({ where: { id: fileId } });
    if (!f || f.deletedAt) throw new AppException('NOT_FOUND');
    const full = resolve(this.root, f.storageKey);
    if (!full.startsWith(this.root)) throw new AppException('NOT_FOUND');
    try {
      return { buffer: await readFile(full), fileName: f.fileName, mime: f.mime };
    } catch {
      throw new AppException('NOT_FOUND');
    }
  }
}
