import { createHash } from 'node:crypto';
import { promises as fs } from 'node:fs';
import { join } from 'node:path';
import {
  Body,
  Controller,
  Get,
  Header,
  Headers,
  HttpCode,
  Param,
  Post,
  Query,
  Req,
  UploadedFile,
  UseGuards,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { Throttle } from '@nestjs/throttler';
import {
  ApiBearerAuth,
  ApiConsumes,
  ApiHeader,
  ApiOperation,
  ApiSecurity,
  ApiTags,
} from '@nestjs/swagger';
import type { Request } from 'express';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, Public, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { AppException } from '../../common/exceptions/app.exception';
import {
  IdempotencyRequired,
  SkipIdempotency,
} from '../../common/idempotency/idempotency.decorators';
import { sniffKind } from '../imports/excel-io';
import {
  AccessLogQueryDto,
  ConsumeTokenDto,
  FileDropQueryDto,
  OutstandingQueryDto,
  RunSyncDto,
  SyncBatchDto,
  SyncLogQueryDto,
  SyncPullQueryDto,
  ValidateTokenDto,
} from './dto/legacy.dto';
import { LegacyAccessLogService } from './legacy-access-log.service';
import { clientIp, LegacyKeyGuard } from './legacy-key.guard';
import { LegacyOutboundService } from './legacy-outbound.service';
import { LegacyReadService } from './legacy-read.service';
import { LegacySyncService } from './legacy-sync.service';
import { LegacyTokensService } from './legacy-tokens.service';
import { LegacyValidateService } from './legacy-validate.service';
import { LegacyConfig } from './legacy.config';
import { isInbound, isOutbound } from './legacy.constants';

const ctxOf = (req: Request) => ({
  ip: clientIp(req),
  requestId: String(req.headers['x-request-id'] ?? ''),
});

/**
 * The surface the legacy system calls (doc 03 6.18, ADR-009). No user JWT: the `X-Api-Key` guard (integration on, rate limit,
 * IP allow-list, constant-time key compare) is the only gate, and every call lands in the integration log.
 */
@ApiTags('integration')
@ApiSecurity('legacy-api-key')
@ApiHeader({ name: 'X-Api-Key', required: true })
@Public()
@SkipIdempotency()
@UseGuards(LegacyKeyGuard)
@Controller('integration/legacy')
export class LegacyIntegrationController {
  constructor(
    private readonly validator: LegacyValidateService,
    private readonly sync: LegacySyncService,
    private readonly outbound: LegacyOutboundService,
    private readonly logs: LegacyAccessLogService,
    private readonly cfg: LegacyConfig,
  ) {}

  @Post('tokens/validate')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Check a placement token; by default uses it up (consume) and returns the facts to match',
  })
  validate(@Body() dto: ValidateTokenDto, @Req() req: Request) {
    return this.validator.validate(dto, ctxOf(req));
  }

  @Post('tokens/consume')
  @HttpCode(200)
  @ApiOperation({
    summary: 'Mark a token used by a legacy entry (idempotent for the same legacyRef)',
  })
  consume(@Body() dto: ConsumeTokenDto, @Req() req: Request) {
    return this.validator.validate(
      { token: dto.token, entryRef: dto.legacyRef, consume: true },
      ctxOf(req),
      'TOKEN_CONSUME',
    );
  }

  @Post('sync/:entity')
  @HttpCode(200)
  @ApiOperation({
    summary:
      'Legacy pushes a batch (outstanding, customers, consumed_tokens); idempotent per record',
  })
  async push(
    @Param('entity') entity: string,
    @Body() dto: SyncBatchDto,
    @Headers('idempotency-key') key: string | undefined,
    @Req() req: Request,
  ) {
    if (!isInbound(entity)) throw new AppException('NOT_FOUND');
    const run = await this.sync.acceptPush(
      entity,
      dto.items,
      key?.trim().slice(0, 80) ||
        createHash('sha256').update(JSON.stringify(dto.items)).digest('hex').slice(0, 40),
    );
    await this.logs.write({
      kind: 'SYNC_PUSH',
      outcome: run.status === 'FAILED' ? 'REJECTED' : 'OK',
      reason: run.status === 'OK' ? undefined : run.status,
      ...ctxOf(req),
    });
    return {
      runId: run.id,
      status: run.status,
      total: run.recordsTotal,
      accepted: run.recordsOk,
      rejected: run.recordsFailed,
      errors: run.errors ?? [],
    };
  }

  @Get('sync/:entity')
  @ApiOperation({ summary: 'Legacy pulls placement outcomes or valid-token hashes since a cursor' })
  async pull(@Param('entity') entity: string, @Query() q: SyncPullQueryDto, @Req() req: Request) {
    if (!isOutbound(entity)) throw new AppException('NOT_FOUND');
    const batch = await this.outbound.build(entity, q.cursor ?? null);
    await this.logs.write({ kind: 'SYNC_PULL', outcome: 'OK', ...ctxOf(req) });
    return { items: batch.rows, nextCursor: batch.cursor };
  }

  @Post('files')
  @HttpCode(202)
  @ApiConsumes('multipart/form-data')
  @ApiOperation({
    summary:
      'File fallback: drop a CSV of an inbound entity; it is validated through the same handlers',
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async file(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Query() q: FileDropQueryDto,
    @Req() req: Request,
  ) {
    if (this.cfg.mode !== 'file') throw new AppException('LEGACY_DISABLED');
    if (!isInbound(q.entity)) throw new AppException('NOT_FOUND');
    if (!file || sniffKind(file.buffer) !== 'csv') throw new AppException('IMPORT_FILE_INVALID');
    const stamp = new Date().toISOString().replace(/\D/g, '').slice(0, 14);
    const name = `${q.entity}_${stamp}_${createHash('sha256').update(file.buffer).digest('hex').slice(0, 8)}.csv`;
    const dir = join(this.cfg.exchangeDir, 'inbound');
    await fs.mkdir(dir, { recursive: true });
    await fs.writeFile(join(dir, name), file.buffer);
    const run = await this.sync.createRun({
      entity: q.entity,
      direction: 'INBOUND',
      mode: 'FILE',
      trigger: 'FILE_DROP',
      runKey: `drop:${name}`,
      fileName: name,
    });
    await this.logs.write({ kind: 'FILE_DROP', outcome: 'OK', ...ctxOf(req) });
    await this.sync.enqueue(run.id, 1);
    return { runId: run.id, fileName: name };
  }
}

/** The integration monitor and the display feed for staff (ATOL-626/628). */
@ApiTags('integration')
@ApiBearerAuth()
@Controller('integration/legacy')
export class LegacyAdminController {
  constructor(
    private readonly read: LegacyReadService,
    private readonly sync: LegacySyncService,
  ) {}

  @Get('status')
  @RequirePermissions('integration.view')
  @ApiOperation({
    summary: 'Mode, per-entity sync state, balance feed freshness (stale after 24 h), token counts',
  })
  status() {
    return this.read.status();
  }

  @Get('sync-logs')
  @RequirePermissions('integration.view')
  syncLogs(@Query() q: SyncLogQueryDto) {
    return this.read.syncLogs(q);
  }

  @Get('sync-logs/:id')
  @RequirePermissions('integration.view')
  syncLog(@UuidParam('id') id: string) {
    return this.read.syncLog(id);
  }

  @Post('sync-logs/:id/retry')
  @HttpCode(202)
  @IdempotencyRequired()
  @RequirePermissions('integration.manage')
  @ApiOperation({ summary: 'Retry a failed or partial run (new run linked to it)' })
  retry(@UuidParam('id') id: string, @CurrentUser() user: AuthUser) {
    return this.sync.retry(user, id);
  }

  @Post('sync-runs')
  @HttpCode(202)
  @IdempotencyRequired()
  @RequirePermissions('integration.manage')
  @ApiOperation({ summary: 'Run one entity now' })
  run(@Body() dto: RunSyncDto, @CurrentUser() user: AuthUser) {
    return this.sync.runNow(user, dto.entity);
  }

  @Get('access-logs')
  @RequirePermissions('integration.view')
  @ApiOperation({ summary: 'Every call from the legacy system, accepted or rejected (token log)' })
  accessLogs(@Query() q: AccessLogQueryDto) {
    return this.read.accessLogs(q);
  }

  @Get('outstanding')
  @RequirePermissions('clients.view')
  @ApiOperation({
    summary:
      'Read-only client outstanding with sync time and stale flag; only with the outstanding field group',
  })
  outstanding(@CurrentUser() user: AuthUser, @Query() q: OutstandingQueryDto) {
    return this.read.outstandingFeed(user, q);
  }
}

/** Placement tokens for staff (M15 US-M15-06). */
@ApiTags('integration')
@ApiBearerAuth()
@Controller('placements')
export class PlacementTokensController {
  constructor(private readonly tokens: LegacyTokensService) {}

  @Get(':id/tokens')
  @RequirePermissions('placements.view')
  @ApiOperation({
    summary: 'Tokens of a placement with status ISSUED / CONSUMED / REVOKED / EXPIRED',
  })
  list(@UuidParam('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tokens.listForPlacement(user, id);
  }

  @Post(':id/tokens/:tokenId/reveal')
  @SkipIdempotency() // the response carries the token: never stored for replay
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 30, ttl: 600_000 } })
  @RequirePermissions('placements.view')
  @ApiOperation({ summary: 'Show one issued token in full (audited, throttled, never cached)' })
  reveal(
    @UuidParam('id') id: string,
    @UuidParam('tokenId') tokenId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.tokens.revealForPlacement(user, id, tokenId);
  }

  @Post(':id/tokens')
  @HttpCode(200)
  @IdempotencyRequired()
  @RequirePermissions('placements.confirm')
  @ApiOperation({ summary: 'Issue the missing tokens of a completed placement' })
  issue(@UuidParam('id') id: string, @CurrentUser() user: AuthUser) {
    return this.tokens.issueForUser(user, id);
  }
}
