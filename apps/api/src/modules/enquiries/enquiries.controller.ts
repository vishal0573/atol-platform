import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  Patch,
  Post,
  Query,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { IdempotencyRequired } from '../../common/idempotency/idempotency.decorators';
import { parseIfMatch } from '../requirements/guards';
import {
  AddRecipientsDto,
  CancelEnquiryDto,
  CloseEnquiryDto,
  ConvertEnquiryDto,
  CreateEnquiryDto,
  DuplicateCheckDto,
  EnquiryListQueryDto,
  ExtendDeadlineDto,
  FunnelQueryDto,
  PauseDto,
  PostEnquiryDto,
  RateSentDto,
  RecipientListQueryDto,
  ReopenDto,
  ScheduleEnquiryDto,
  UpdateEnquiryDto,
  VersionedDto,
} from './dto/enquiries.dto';
import { EnquiriesService } from './enquiries.service';
import {
  ENQUIRY_ATTACHMENT_MAX_BYTES,
  EnquiryAttachmentsService,
} from './enquiry-attachments.service';

@ApiTags('enquiries')
@ApiBearerAuth()
@Controller('enquiries')
export class EnquiriesController {
  constructor(
    private readonly svc: EnquiriesService,
    private readonly attachments: EnquiryAttachmentsService,
  ) {}

  @Get()
  @RequirePermissions('enquiries.view')
  @ApiOperation({
    summary: 'List enquiries in scope (filters incl. rateNotUpdated=true for the funnel flag)',
  })
  list(@Query() q: EnquiryListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Post()
  @RequirePermissions('enquiries.create')
  @IdempotencyRequired()
  create(@Body() dto: CreateEnquiryDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get('funnel')
  @RequirePermissions('enquiries.view')
  funnel(@Query() q: FunnelQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.funnel(q, user);
  }

  @Post('duplicate-check')
  @HttpCode(200)
  @RequirePermissions('enquiries.create')
  duplicateCheck(@Body() dto: DuplicateCheckDto, @CurrentUser() user: AuthUser) {
    return this.svc.duplicateCheck(dto, user);
  }

  @Get('by-number/:number')
  @RequirePermissions('enquiries.view')
  byNumber(@Param('number') number: string, @CurrentUser() user: AuthUser) {
    return this.svc.getByNumber(number, user);
  }

  @Get(':id')
  @RequirePermissions('enquiries.view')
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('enquiries.create')
  update(
    @UuidParam() id: string,
    @Body() dto: UpdateEnquiryDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.update(id, dto, user, parseIfMatch(ifMatch));
  }

  @Delete(':id')
  @RequirePermissions('enquiries.create')
  @ApiOperation({
    summary:
      'Discard a draft that was never posted (only its creator; DRAFT only). Used when a Team app copy is abandoned. Audited',
  })
  discardDraft(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.discardDraft(id, user);
  }

  @Post('attachments')
  @RequirePermissions('enquiries.create')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(
    FileInterceptor('file', {
      // one MB over the rule so the service answers FILE_TOO_LARGE (with the limit) instead of a bare 413
      limits: { fileSize: ENQUIRY_ATTACHMENT_MAX_BYTES + 1_048_576, files: 1 },
    }),
  )
  @ApiOperation({
    summary:
      'Upload the customer email / RFQ (PDF, Excel, Word, .msg/.eml, JPG, PNG up to 25 MB; content is sniffed). Pass the returned id in attachmentFileIds',
  })
  uploadAttachment(
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attachments.upload(file, user);
  }

  @Get(':id/attachments/:fileId/link')
  @RequirePermissions('enquiries.view')
  @ApiOperation({ summary: 'Signed, expiring download link for an attachment (audited)' })
  attachmentLink(
    @UuidParam() id: string,
    @UuidParam('fileId') fileId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attachments.link(id, fileId, user);
  }

  @Delete(':id/attachments/:fileId')
  @RequirePermissions('enquiries.create')
  @ApiOperation({ summary: 'Remove an attachment from an editable enquiry (audited)' })
  removeAttachment(
    @UuidParam() id: string,
    @UuidParam('fileId') fileId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.attachments.remove(id, fileId, user);
  }

  @Post(':id/copy')
  @RequirePermissions('enquiries.create')
  @IdempotencyRequired()
  copy(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.copy(id, user);
  }

  @Post(':id/post')
  @HttpCode(200)
  @RequirePermissions('enquiries.post')
  @ApiOperation({
    summary: 'Post (freezes recipients, starts clocks). ?dryRun=true previews the recipients only',
  })
  post(
    @UuidParam() id: string,
    @Body() dto: PostEnquiryDto,
    @CurrentUser() user: AuthUser,
    @Query('dryRun') dryRun?: string,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.post(id, dto, user, dryRun === 'true', parseIfMatch(ifMatch));
  }

  @Post(':id/schedule')
  @HttpCode(200)
  @RequirePermissions('enquiries.post')
  schedule(
    @UuidParam() id: string,
    @Body() dto: ScheduleEnquiryDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.schedule(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/unschedule')
  @HttpCode(200)
  @RequirePermissions('enquiries.post')
  unschedule(
    @UuidParam() id: string,
    @Body() dto: VersionedDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.unschedule(id, user, dto.version, parseIfMatch(ifMatch));
  }

  @Post(':id/pause')
  @HttpCode(200)
  @RequirePermissions('enquiries.post')
  pause(
    @UuidParam() id: string,
    @Body() dto: PauseDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.pause(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/resume')
  @HttpCode(200)
  @RequirePermissions('enquiries.post')
  resume(
    @UuidParam() id: string,
    @Body() dto: VersionedDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.resume(id, user, dto.version, parseIfMatch(ifMatch));
  }

  @Post(':id/extend-deadline')
  @HttpCode(200)
  @RequirePermissions('enquiries.post')
  extend(
    @UuidParam() id: string,
    @Body() dto: ExtendDeadlineDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.extend(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/rate-sent')
  @HttpCode(200)
  @RequirePermissions('enquiries.rate_sent')
  rateSent(
    @UuidParam() id: string,
    @Body() dto: RateSentDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.markRateSent(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/convert')
  @HttpCode(200)
  @RequirePermissions('enquiries.convert', 'placements.create')
  convert(
    @UuidParam() id: string,
    @Body() dto: ConvertEnquiryDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.convert(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/close')
  @HttpCode(200)
  @RequirePermissions('enquiries.close')
  close(
    @UuidParam() id: string,
    @Body() dto: CloseEnquiryDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.close(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @RequirePermissions('enquiries.close')
  cancel(
    @UuidParam() id: string,
    @Body() dto: CancelEnquiryDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.cancel(id, dto, user, parseIfMatch(ifMatch));
  }

  @Post(':id/reopen')
  @HttpCode(200)
  @RequirePermissions('enquiries.view')
  @ApiOperation({
    summary: 'Reopen a closed enquiry (approver roles only; checked in the service)',
  })
  reopen(
    @UuidParam() id: string,
    @Body() dto: ReopenDto,
    @CurrentUser() user: AuthUser,
    @Headers('if-match') ifMatch?: string,
  ) {
    return this.svc.reopen(id, dto, user, parseIfMatch(ifMatch));
  }

  @Get(':id/recipients')
  @RequirePermissions('enquiries.view')
  recipients(
    @UuidParam() id: string,
    @Query() q: RecipientListQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.recipients(id, user, q.exclude);
  }

  @Post(':id/recipients')
  @HttpCode(200)
  @RequirePermissions('enquiries.post', 'supply.edit_recipients')
  addRecipients(
    @UuidParam() id: string,
    @Body() dto: AddRecipientsDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.addRecipients(id, dto, user);
  }

  @Delete(':id/recipients/:recipientId')
  @RequirePermissions('enquiries.post', 'supply.edit_recipients')
  removeRecipient(
    @UuidParam() id: string,
    @UuidParam('recipientId') recipientId: string,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.removeRecipient(id, recipientId, user);
  }

  @Get(':id/timeline')
  @RequirePermissions('enquiries.view')
  timeline(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.timeline(id, user);
  }
}
