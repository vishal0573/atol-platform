import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import { Authenticated, CurrentUser, Public } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { SkipIdempotency } from '../../common/idempotency/idempotency.decorators';
import { DocumentsService } from './documents.service';
import { DocumentListQueryDto, UpdateDocumentDto, UploadDocumentDto } from './dto/documents.dto';

// the largest configurable limit (docs.limits.maxMb is checked in the service against the real setting)
const HARD_LIMIT = 50 * 1_048_576;

@ApiTags('documents')
@ApiBearerAuth()
@Controller()
export class DocumentsController {
  constructor(private readonly svc: DocumentsService) {}

  // Access is `docs.manage` for staff and "own vendor" for partners; both are checked in the service (doc 03: "S (own)").
  @Post('documents')
  @Authenticated()
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: HARD_LIMIT, files: 1 } }))
  @ApiOperation({
    summary:
      'Upload a document (PDF, JPG, PNG, XLSX up to the configured size; content is sniffed)',
  })
  upload(
    @Body() dto: UploadDocumentDto,
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.upload(dto, file, user);
  }

  @Get('documents')
  @Authenticated()
  @ApiOperation({
    summary: 'Documents in the caller scope (vendorId, clientId, docType, expiringInDays)',
  })
  list(@Query() q: DocumentListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Get('documents/:id')
  @Authenticated()
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Get('documents/:id/link')
  @Authenticated()
  @ApiOperation({ summary: 'Signed, expiring download link (audited)' })
  link(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.link(id, user);
  }

  @Patch('documents/:id')
  @Authenticated()
  update(@UuidParam() id: string, @Body() dto: UpdateDocumentDto, @CurrentUser() user: AuthUser) {
    return this.svc.update(id, dto, user);
  }

  @Delete('documents/:id')
  @Authenticated()
  @ApiOperation({ summary: 'Archive (the file is kept, links stop working)' })
  archive(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.archive(id, user);
  }

  /** Public: the signature is the credential. Same answer for every failure, no detail about why. */
  @Get('files/signed/:token')
  @Public()
  @SkipIdempotency()
  @ApiOperation({ summary: 'Download by signed token (HMAC, expires, audited)' })
  async download(@Param('token') token: string, @Res() res: Response) {
    const f = await this.svc.download(token);
    res.setHeader('Content-Type', f.mime);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(f.fileName)}"`,
    );
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(f.buffer);
  }
}
