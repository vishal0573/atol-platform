import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  RequirePermissions,
  VendorOnly,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { pickLang } from '../../common/filters/all-exceptions.filter';
import { IdempotencyRequired } from '../../common/idempotency/idempotency.decorators';
import { ApproveImportDto, UploadImportDto } from '../imports/dto/imports.dto';
import { IMPORT_MAX_BYTES } from '../imports/import.types';
import { ImportsService } from '../imports/imports.service';
import {
  AssistedQuoteDto,
  DeclineQuoteDto,
  GridQueryDto,
  MyQuotesQueryDto,
  SelectQuoteDto,
  SubmitQuoteDto,
  UpdateQuoteDto,
  WithdrawQuoteDto,
} from './dto/quotes.dto';
import { QuoteReadService } from './quote-read.service';
import { QuotesService } from './quotes.service';

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const attachment = (name: string) => `attachment; filename="${name.replace(/[^\w.-]/g, '_')}"`;
const forRequest = (user: AuthUser, acceptLanguage?: string): AuthUser =>
  acceptLanguage ? { ...user, language: pickLang(acceptLanguage) } : user;

/** Partner app quoting (ATOL-401/402): a vendor sees and changes only its own quotes, only on requirements sent to it. */
@ApiTags('vendor-quotes')
@ApiBearerAuth()
@VendorOnly()
@Controller('vendor/quotes')
export class VendorQuotesController {
  constructor(private readonly svc: QuotesService) {}

  @Post()
  @IdempotencyRequired()
  @ApiOperation({
    summary:
      'Submit a rate (a second submit on the same line is a revision). Late quotes follow quote.lateQuotePolicy',
  })
  submit(@Body() dto: SubmitQuoteDto, @CurrentUser() user: AuthUser) {
    return this.svc.submitAsVendor(dto, user);
  }

  @Post('decline')
  @HttpCode(200)
  @IdempotencyRequired()
  @ApiOperation({ summary: '"Cannot supply": records a DECLINED quote' })
  decline(@Body() dto: DeclineQuoteDto, @CurrentUser() user: AuthUser) {
    return this.svc.declineAsVendor(dto, user);
  }

  @Get()
  @ApiOperation({ summary: 'My quotes (status filter), newest first' })
  mine(@Query() q: MyQuotesQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.myQuotes(q, user);
  }

  @Get('for/:kind/:id')
  @ApiOperation({
    summary: 'My quote(s) on one requirement, whether quoting is still open, and my last-rate hint',
  })
  forRequirement(
    @Param('kind') kind: string,
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.myQuoteFor(kind === 'enquiry' ? 'enquiry' : 'placement', id, user);
  }

  @Patch(':id')
  @ApiOperation({
    summary: 'Edit my live quote (new revision); body.revisionNo guards stale edits',
  })
  update(@UuidParam() id: string, @Body() dto: UpdateQuoteDto, @CurrentUser() user: AuthUser) {
    return this.svc.updateAsVendor(id, dto, user);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  withdraw(@UuidParam() id: string, @Body() dto: WithdrawQuoteDto, @CurrentUser() user: AuthUser) {
    return this.svc.withdrawAsVendor(id, user, dto.reason);
  }
}

/** Staff quote actions (ATOL-401, 403, 407). */
@ApiTags('quotes')
@ApiBearerAuth()
@Controller('quotes')
export class QuotesController {
  constructor(
    private readonly svc: QuotesService,
    private readonly read: QuoteReadService,
    private readonly imports: ImportsService,
  ) {}

  @Post('assisted')
  @IdempotencyRequired()
  @RequirePermissions('quotes.assist')
  @ApiOperation({
    summary:
      'Enter or revise a rate on behalf of a listed vendor (source PHONE | WA_REPLY | EXCEL); records enteredBy and onBehalfOf',
  })
  assisted(@Body() dto: AssistedQuoteDto, @CurrentUser() user: AuthUser) {
    return this.svc.assisted(dto, user);
  }

  // ---- Excel import (reuses the imports framework; type "quotes")
  @Get('import/template')
  @RequirePermissions('quotes.assist')
  @ApiOperation({
    summary: 'Excel rate-sheet template (requirement number, vendor, rate, qty ...)',
  })
  async template(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    const buf = await this.imports.template('quotes', user);
    res.set({
      'Content-Type': XLSX,
      'Content-Disposition': attachment('atol-quotes-template.xlsx'),
    });
    return new StreamableFile(buf);
  }

  @Post('import')
  @HttpCode(202)
  @RequirePermissions('quotes.assist')
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } },
  })
  @ApiOperation({ summary: 'Upload a rate sheet; returns the import preview (ImportBatch)' })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: IMPORT_MAX_BYTES, files: 1 } }))
  upload(
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadImportDto,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') lang?: string,
  ) {
    return this.imports.upload('quotes', file, dto, forRequest(user, lang));
  }

  @Get('import/:id')
  @RequirePermissions('quotes.assist')
  importStatus(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') lang?: string,
  ) {
    return this.imports.view(id, forRequest(user, lang));
  }

  @Get('import/:id/error-file')
  @RequirePermissions('quotes.assist')
  @ApiOperation({ summary: 'Error workbook: unmatched vendors and bad rows, EN + HI' })
  async errorFile(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const f = await this.imports.errorFile(id, user);
    res.set({ 'Content-Type': f.mime, 'Content-Disposition': attachment(f.fileName) });
    return new StreamableFile(f.buffer);
  }

  @Post('import/:id/approve')
  @HttpCode(200)
  @RequirePermissions('quotes.assist')
  importApprove(
    @UuidParam() id: string,
    @Body() dto: ApproveImportDto,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') lang?: string,
  ) {
    return this.imports.approve(id, dto, forRequest(user, lang));
  }

  @Post('import/:id/reject')
  @HttpCode(200)
  @RequirePermissions('quotes.assist')
  importReject(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') lang?: string,
  ) {
    return this.imports.reject(id, forRequest(user, lang));
  }

  // ---- by id
  @Get(':id')
  @RequirePermissions('quotes.view_all')
  @ApiOperation({
    summary: 'One quote with its write-time benchmark snapshot (confidential fields by role)',
  })
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.read.get(id, user);
  }

  @Get(':id/revisions')
  @RequirePermissions('quotes.view_all')
  @ApiOperation({ summary: 'Revision timeline: every revision with old and new values' })
  revisions(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.read.revisions(id, user);
  }

  @Post(':id/select')
  @HttpCode(200)
  @IdempotencyRequired()
  @RequirePermissions('quotes.select')
  @ApiOperation({
    summary:
      'Confirm a quote: writes the allocation line (placement) or marks the enquiry quote SELECTED, locks it. Late quotes need reasonCodeId (LATE_QUOTE)',
  })
  select(@UuidParam() id: string, @Body() dto: SelectQuoteDto, @CurrentUser() user: AuthUser) {
    return this.svc.select(id, dto, user);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  @RequirePermissions('quotes.assist')
  @ApiOperation({ summary: 'Staff withdraw a quote on behalf of the vendor (until selection)' })
  withdraw(@UuidParam() id: string, @Body() dto: WithdrawQuoteDto, @CurrentUser() user: AuthUser) {
    return this.svc.withdrawAsStaff(id, user, dto.reason);
  }
}

const gridDoc =
  'Quote comparison grid with benchmarks, variance and summary (sorted by total rate)';

@ApiTags('quotes')
@ApiBearerAuth()
@Controller('enquiries/:id/quotes')
export class EnquiryQuotesController {
  constructor(private readonly read: QuoteReadService) {}

  @Get()
  @RequirePermissions('quotes.view_all')
  @ApiOperation({ summary: gridDoc })
  grid(@UuidParam() id: string, @Query() q: GridQueryDto, @CurrentUser() user: AuthUser) {
    return this.read.grid('enquiry', id, q, user);
  }

  @Get('export')
  @RequirePermissions('quotes.view_all', 'export.run')
  @ApiOperation({ summary: 'Comparison grid as .xlsx (masked like the grid, audited as EXPORT)' })
  async export(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const buf = await this.read.exportGrid('enquiry', id, user);
    res.set({
      'Content-Type': XLSX,
      'Content-Disposition': attachment('atol-enquiry-quotes.xlsx'),
    });
    return new StreamableFile(buf);
  }
}

@ApiTags('quotes')
@ApiBearerAuth()
@Controller('placements/:id/quotes')
export class PlacementQuotesController {
  constructor(private readonly read: QuoteReadService) {}

  @Get()
  @RequirePermissions('quotes.view_all')
  @ApiOperation({ summary: gridDoc })
  grid(@UuidParam() id: string, @Query() q: GridQueryDto, @CurrentUser() user: AuthUser) {
    return this.read.grid('placement', id, q, user);
  }

  @Get('export')
  @RequirePermissions('quotes.view_all', 'export.run')
  @ApiOperation({ summary: 'Comparison grid as .xlsx (masked like the grid, audited as EXPORT)' })
  async export(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const buf = await this.read.exportGrid('placement', id, user);
    res.set({
      'Content-Type': XLSX,
      'Content-Disposition': attachment('atol-placement-quotes.xlsx'),
    });
    return new StreamableFile(buf);
  }
}
