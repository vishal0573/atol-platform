import { timingSafeEqual } from 'node:crypto';
import { Body, Controller, Headers, HttpCode, Post } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import type { DeliveryStatus } from '@prisma/client';
import type { Env } from '../../config/env.schema';
import { Public } from '../../common/decorators/auth.decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';

const MAP: Record<string, DeliveryStatus> = {
  '1': 'DELIVERED',
  delivered: 'DELIVERED',
  '2': 'FAILED',
  failed: 'FAILED',
  '3': 'FAILED',
  rejected: 'FAILED',
};

const eq = (a: string, b: string): boolean => {
  const x = Buffer.from(a);
  const y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
};

/** MSG91 delivery reports. Refused while MSG91_WEBHOOK_SECRET is empty; the secret is compared in constant time. */
@ApiTags('webhooks')
@Controller('webhooks')
export class SmsWebhookController {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {}

  @Post('msg91')
  @HttpCode(200)
  @Public()
  @ApiOperation({ summary: 'MSG91 delivery report (header x-webhook-secret)' })
  async report(@Headers('x-webhook-secret') secret: string | undefined, @Body() body: unknown) {
    const expected = this.config.get('MSG91_WEBHOOK_SECRET', { infer: true });
    if (!expected || !secret || !eq(secret, expected)) throw new AppException('UNAUTHENTICATED');
    const items = (Array.isArray(body) ? body : [body]) as Record<string, unknown>[];
    let updated = 0;
    for (const it of items.slice(0, 200)) {
      const id = String(it?.['request_id'] ?? it?.['requestId'] ?? '');
      const next = MAP[String(it?.['status'] ?? '').toLowerCase()];
      if (!id || !next) continue;
      const msg = await this.prisma.message.findFirst({
        where: { providerMsgId: id, channel: 'SMS' },
      });
      if (!msg || msg.status === 'DELIVERED' || msg.status === 'READ') continue;
      await this.prisma.message.update({
        where: { id: msg.id },
        data:
          next === 'DELIVERED'
            ? { status: 'DELIVERED', deliveredAt: new Date() }
            : { status: 'FAILED', failedAt: new Date(), errorCode: 'SMS_DLR_FAILED' },
      });
      updated++;
    }
    return { ok: true, updated };
  }
}
