import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Post,
  Query,
  RawBodyRequest,
  Req,
  Res,
} from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { Public } from '../../common/decorators/auth.decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { SkipIdempotency } from '../../common/idempotency/idempotency.decorators';
import { WhatsAppConfig } from './core/whatsapp.config';
import {
  decryptFlowRequest,
  encryptFlowResponse,
  FlowCryptoError,
  isEncryptedFlowRequest,
} from './domain/flows-crypto';
import { verifySignature } from './domain/signature';
import { FlowRequest, FlowsService } from './flows.service';
import { WebhookIngestService } from './webhook-ingest.service';

/**
 * Meta webhook endpoints (doc 03 section 8). Authenticated by signature, not by JWT. Webhooks 600/min/IP (doc 03).
 * The raw body is kept by `setup-app.ts` for paths under /webhooks/.
 */
@ApiTags('webhooks')
@Public()
@SkipIdempotency()
@Throttle({ default: { limit: 600, ttl: 60_000 } })
@Controller('webhooks/whatsapp')
export class WebhooksController {
  constructor(
    private readonly ingest: WebhookIngestService,
    private readonly flows: FlowsService,
    private readonly cfg: WhatsAppConfig,
  ) {}

  @Get()
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @ApiOperation({
    summary: 'Meta subscription handshake: echoes hub.challenge when hub.verify_token matches',
  })
  verify(
    @Query('hub.mode') mode?: string,
    @Query('hub.verify_token') token?: string,
    @Query('hub.challenge') challenge?: string,
  ): string {
    return this.ingest.verifyChallenge(mode, token, challenge);
  }

  @Post()
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Delivery statuses, inbound messages, template / quality / account events (X-Hub-Signature-256)',
  })
  receive(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() body: unknown,
  ) {
    return this.ingest.receive(req.rawBody, signature, body);
  }

  @Post('flows')
  @HttpCode(200)
  @Header('Content-Type', 'text/plain; charset=utf-8')
  @ApiOperation({ summary: 'WhatsApp Flows data-exchange endpoint (RSA-OAEP + AES-GCM encrypted)' })
  async flow(
    @Req() req: RawBodyRequest<Request>,
    @Headers('x-hub-signature-256') signature: string | undefined,
    @Body() body: unknown,
    @Res({ passthrough: true }) res: Response,
  ): Promise<string> {
    if (!this.cfg.enabled) throw new AppException('NOT_FOUND');
    if (!verifySignature(req.rawBody, signature, this.cfg.appSecret))
      throw new AppException('WEBHOOK_SIGNATURE_INVALID');
    const pem = this.cfg.flowPrivateKey();
    if (!pem) throw new AppException('PROVIDER_UNAVAILABLE');
    if (!isEncryptedFlowRequest(body)) {
      res.status(421);
      return '';
    }
    let decrypted;
    try {
      decrypted = decryptFlowRequest<FlowRequest>(body, pem, this.cfg.flowKeyPassphrase);
    } catch (e) {
      // HTTP 421 makes Meta re-fetch the public key and retry (Flows endpoint spec)
      if (e instanceof FlowCryptoError) {
        res.status(421);
        return '';
      }
      throw e;
    }
    const response = await this.flows.handle(decrypted.payload);
    return encryptFlowResponse(response, decrypted.aesKey, decrypted.iv);
  }
}
