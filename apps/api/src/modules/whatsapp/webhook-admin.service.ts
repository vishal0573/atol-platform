import { Injectable } from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { decodeCursor, toCursorPage } from '../../common/dto/paginate';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { WebhookEventQueryDto } from './dto/wa.dto';
import { WebhookProcessor } from './webhook.processor';

/** Inspect and replay stored webhook events (doc 03: /admin/webhook-events). Payload bodies are not returned in the list. */
@Injectable()
export class WebhookAdminService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly processor: WebhookProcessor,
  ) {}

  async list(q: WebhookEventQueryDto) {
    const cur = decodeCursor<{ t: string; id: string }>(q.cursor);
    const where: Prisma.WebhookEventWhereInput = {
      provider: 'whatsapp',
      ...(q.status ? { status: q.status } : {}),
      ...(cur?.t
        ? {
            OR: [
              { receivedAt: { lt: new Date(cur.t) } },
              { receivedAt: new Date(cur.t), id: { lt: cur.id } },
            ],
          }
        : {}),
    };
    const rows = await this.prisma.webhookEvent.findMany({
      where,
      orderBy: [{ receivedAt: 'desc' }, { id: 'desc' }],
      take: q.limit + 1,
      select: {
        id: true,
        provider: true,
        eventId: true,
        signatureValid: true,
        status: true,
        receivedAt: true,
        processedAt: true,
        error: true,
      },
    });
    return toCursorPage(rows, q.limit, (r) => ({ t: r.receivedAt.toISOString(), id: r.id }));
  }

  /** FAILED / RECEIVED / RETRYING rows go back to the queue (the handlers are idempotent). */
  async replay(id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id)) throw new AppException('NOT_FOUND');
    const row = await this.prisma.webhookEvent.findUnique({
      where: { id },
      select: { id: true, status: true, signatureValid: true },
    });
    if (!row) throw new AppException('NOT_FOUND');
    if (!row.signatureValid || row.status === 'PROCESSED' || row.status === 'REJECTED')
      throw new AppException('INVALID_STATE_TRANSITION', { from: row.status });
    await this.prisma.webhookEvent.update({
      where: { id },
      data: { status: 'RECEIVED', error: null },
    });
    const status = await this.processor.process(id).catch(() => 'FAILED');
    return { id, status };
  }
}
