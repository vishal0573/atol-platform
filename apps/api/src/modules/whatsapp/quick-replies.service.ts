import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AuditService } from '../../common/audit/audit.service';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { CreateQuickReplyDto, QuickReplyQueryDto, UpdateQuickReplyDto } from './dto/wa.dto';

/** Bilingual canned replies for the inbox (M17 US-M17-05): the vendor's language is listed first. */
@Injectable()
export class QuickRepliesService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  async list(q: QuickReplyQueryDto) {
    const rows = await this.prisma.quickReply.findMany({
      where: { channel: 'WHATSAPP', ...(q.all ? {} : { isActive: true }) },
      orderBy: [{ code: 'asc' }, { language: 'asc' }],
    });
    const first = q.language ?? 'HI';
    const data = [...rows].sort(
      (a, b) =>
        (a.language === first ? 0 : 1) - (b.language === first ? 0 : 1) ||
        a.code.localeCompare(b.code),
    );
    return { data };
  }

  async create(dto: CreateQuickReplyDto, user: AuthUser) {
    const exists = await this.prisma.quickReply.findUnique({
      where: {
        code_language_channel: { code: dto.code, language: dto.language, channel: 'WHATSAPP' },
      },
      select: { id: true },
    });
    if (exists) throw new AppException('DUPLICATE', { id: exists.id });
    const row = await this.prisma.quickReply.create({
      data: {
        code: dto.code,
        language: dto.language,
        title: dto.title,
        body: dto.body,
        channel: 'WHATSAPP',
        createdBy: user.id,
      },
    });
    await this.audit.record({
      action: 'CREATE',
      entity: 'QuickReply',
      entityId: row.id,
      after: row,
    });
    return row;
  }

  async update(id: string, dto: UpdateQuickReplyDto) {
    const before = await this.prisma.quickReply.findUnique({ where: { id } });
    if (!before) throw new AppException('NOT_FOUND');
    const row = await this.prisma.quickReply.update({ where: { id }, data: dto });
    await this.audit.record({
      action: 'UPDATE',
      entity: 'QuickReply',
      entityId: id,
      before,
      after: row,
    });
    return row;
  }

  /** Nothing used in history is hard-deleted: a removed reply is switched off. */
  async remove(id: string): Promise<void> {
    const before = await this.prisma.quickReply.findUnique({ where: { id } });
    if (!before) throw new AppException('NOT_FOUND');
    if (!before.isActive) return;
    await this.prisma.quickReply.update({ where: { id }, data: { isActive: false } });
    await this.audit.record({
      action: 'DEACTIVATE',
      entity: 'QuickReply',
      entityId: id,
      before,
      after: { ...before, isActive: false },
    });
  }
}
