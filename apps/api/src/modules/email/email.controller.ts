import { SkipIdempotency } from '../../common/idempotency/idempotency.decorators';
import {
  Body,
  Controller,
  Delete,
  Get,
  Header,
  HttpCode,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import {
  CurrentUser,
  Public,
  RequirePermissions,
  StaffOnly,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { IdempotencyRequired } from '../../common/idempotency/idempotency.decorators';
import { CreateEnquiryDto } from '../enquiries/dto/enquiries.dto';
import {
  AccountListQueryDto,
  AssignThreadDto,
  ConnectAccountDto,
  DigestQueryDto,
  DisconnectAccountDto,
  DraftRequestDto,
  LinkThreadDto,
  ManualDraftDto,
  NoteDto,
  PauseThreadDto,
  RevealSecretDto,
  ScorecardQueryDto,
  SetCategoryDto,
  ThreadListQueryDto,
  ThreadStatusDto,
  UpdateAccountDto,
  UpdateDraftDto,
} from './dto/email.dto';
import { EmailAccountsService } from './email-accounts.service';
import { EmailReportService } from './email-report.service';
import { EmailRepliesService } from './email-replies.service';
import { EmailThreadsService } from './email-threads.service';

@ApiTags('email')
@ApiBearerAuth()
@Controller('email')
export class EmailController {
  constructor(
    private readonly accounts: EmailAccountsService,
    private readonly threads: EmailThreadsService,
    private readonly replies: EmailRepliesService,
    private readonly reports: EmailReportService,
  ) {}

  // ------------------------------------------------------------------ mailboxes

  @Get('accounts')
  @StaffOnly()
  @ApiOperation({
    summary:
      'Mailboxes the caller may open (needs email.inbox or email.connect); secrets never returned',
  })
  listAccounts(@Query() _q: AccountListQueryDto, @CurrentUser() user: AuthUser) {
    return this.accounts.list(user);
  }

  @Post('accounts')
  @HttpCode(200)
  @RequirePermissions('email.connect')
  @ApiOperation({
    summary:
      'Start connecting a mailbox: returns the provider consent URL (Zoho) or creates an IMAP/SMTP mailbox',
  })
  connect(@Body() dto: ConnectAccountDto, @CurrentUser() user: AuthUser) {
    return this.accounts.connect(dto, user);
  }

  @Get('accounts/oauth/callback')
  @Public()
  @ApiOperation({
    summary: 'OAuth redirect target; the single-use state ties it to the admin who started it',
  })
  async callback(
    @Query('code') code: string | undefined,
    @Query('state') state: string | undefined,
    @Query('error') error: string | undefined,
    @Res() res: Response,
  ): Promise<void> {
    res.redirect(await this.accounts.callback(code, state, error));
  }

  @Patch('accounts/:id')
  @RequirePermissions('email.connect')
  @ApiOperation({
    summary:
      'Owner, branch, default timer, AI consent, auto-acknowledge, restricted access and grants',
  })
  updateAccount(
    @UuidParam() id: string,
    @Body() dto: UpdateAccountDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.accounts.update(id, dto, user);
  }

  @Post('accounts/:id/disconnect')
  @HttpCode(200)
  @RequirePermissions('email.connect')
  @ApiOperation({ summary: 'Disconnect: tokens are erased, threads stay readable' })
  disconnect(
    @UuidParam() id: string,
    @Body() dto: DisconnectAccountDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.accounts.disconnect(id, dto, user);
  }

  @Post('accounts/:id/reveal-secret')
  @SkipIdempotency() // the response carries a secret: never stored for replay
  @HttpCode(200)
  @Header('Cache-Control', 'no-store')
  @Throttle({ default: { limit: 5, ttl: 600_000 } })
  @RequirePermissions('email.connect')
  @StaffOnly()
  @ApiOperation({
    summary:
      'Show the stored password of an IMAP/SMTP mailbox after re-entering the caller password (audited, throttled); 422 SECRET_NOT_REVEALABLE for OAuth mailboxes',
  })
  revealSecret(
    @UuidParam() id: string,
    @Body() dto: RevealSecretDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.accounts.revealSecret(id, dto.currentPassword, user);
  }

  @Post('accounts/:id/sync')
  @HttpCode(200)
  @RequirePermissions('email.connect')
  @ApiOperation({ summary: 'Poll the mailbox now' })
  syncNow(@UuidParam() id: string) {
    return this.accounts.syncNow(id);
  }

  // ------------------------------------------------------------------ threads

  @Get('threads')
  @RequirePermissions('email.inbox')
  @ApiOperation({
    summary:
      'Inbox (cursor): filters accountId, status, assignedTo=me|none|id, clientId, overdue, urgent, category, q',
  })
  list(@Query() q: ThreadListQueryDto, @CurrentUser() user: AuthUser) {
    return this.threads.list(q, user);
  }

  @Get('threads/:id')
  @RequirePermissions('email.inbox')
  @ApiOperation({
    summary: 'Thread with messages, attachments, notes, events and who else has it open',
  })
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.threads.get(id, user);
  }

  @Post('threads/:id/assign')
  @HttpCode(200)
  @RequirePermissions('email.inbox')
  @ApiOperation({
    summary: 'Set the owner: opens an email-reply task and restarts the reply timer',
  })
  assign(@UuidParam() id: string, @Body() dto: AssignThreadDto, @CurrentUser() user: AuthUser) {
    return this.threads.assign(id, dto, user);
  }

  @Post('threads/:id/status')
  @HttpCode(200)
  @RequirePermissions('email.inbox')
  setStatus(@UuidParam() id: string, @Body() dto: ThreadStatusDto, @CurrentUser() user: AuthUser) {
    return this.threads.setStatus(id, dto, user);
  }

  @Post('threads/:id/pause')
  @HttpCode(200)
  @RequirePermissions('email.inbox')
  @ApiOperation({ summary: 'Pause the reply clock with a reason (no escalation while paused)' })
  pause(@UuidParam() id: string, @Body() dto: PauseThreadDto, @CurrentUser() user: AuthUser) {
    return this.threads.pause(id, dto, user);
  }

  @Post('threads/:id/resume')
  @HttpCode(200)
  @RequirePermissions('email.inbox')
  resume(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.threads.resume(id, user);
  }

  @Post('threads/:id/link')
  @HttpCode(200)
  @RequirePermissions('email.inbox')
  @ApiOperation({ summary: 'Link to a client, vendor, enquiry or placement (null unlinks)' })
  link(@UuidParam() id: string, @Body() dto: LinkThreadDto, @CurrentUser() user: AuthUser) {
    return this.threads.link(id, dto, user);
  }

  @Post('threads/:id/category')
  @HttpCode(200)
  @RequirePermissions('email.inbox')
  @ApiOperation({
    summary: 'Override the AI category (a person always wins); the timer follows the new category',
  })
  category(@UuidParam() id: string, @Body() dto: SetCategoryDto, @CurrentUser() user: AuthUser) {
    return this.threads.setCategory(id, dto, user);
  }

  @Get('threads/:id/notes')
  @RequirePermissions('email.inbox')
  notes(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.threads.notes(id, user);
  }

  @Post('threads/:id/notes')
  @RequirePermissions('email.inbox')
  @ApiOperation({ summary: 'Internal note (never sent to the sender)' })
  addNote(@UuidParam() id: string, @Body() dto: NoteDto, @CurrentUser() user: AuthUser) {
    return this.threads.addNote(id, dto.body, user);
  }

  @Post('threads/:id/summarise')
  @HttpCode(200)
  @RequirePermissions('email.inbox', 'ai.use')
  @ApiOperation({
    summary:
      'AI summary of the thread (suggestion; 503/422 AI_* when AI is off, over budget or not consented)',
  })
  summarise(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.threads.summarise(id, user);
  }

  // ------------------------------------------------------------------ replies

  @Post('threads/:id/draft')
  @HttpCode(200)
  @RequirePermissions('email.reply', 'ai.use')
  @ApiOperation({
    summary:
      'AI reply draft saved as a draft message; never sent until POST /email/messages/:id/send',
  })
  aiDraft(@UuidParam() id: string, @Body() dto: DraftRequestDto, @CurrentUser() user: AuthUser) {
    return this.replies.aiDraft(id, dto, user);
  }

  @Post('threads/:id/messages')
  @RequirePermissions('email.reply')
  @ApiOperation({ summary: 'Manual reply draft' })
  manualDraft(@UuidParam() id: string, @Body() dto: ManualDraftDto, @CurrentUser() user: AuthUser) {
    return this.replies.manualDraft(id, dto, user);
  }

  @Patch('messages/:id')
  @RequirePermissions('email.reply')
  updateDraft(@UuidParam() id: string, @Body() dto: UpdateDraftDto, @CurrentUser() user: AuthUser) {
    return this.replies.updateDraft(id, dto, user);
  }

  @Delete('messages/:id')
  @RequirePermissions('email.reply')
  @ApiOperation({ summary: 'Discard a draft (an AI draft is recorded as rejected)' })
  discardDraft(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.replies.discardDraft(id, user);
  }

  @Post('messages/:id/send')
  @HttpCode(200)
  @RequirePermissions('email.reply')
  @IdempotencyRequired()
  @ApiOperation({
    summary:
      'Send a draft through the mailbox provider (SMTP fallback); audited; stops the reply timer',
  })
  send(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.replies.send(id, user);
  }

  // ------------------------------------------------------------------ enquiry from email

  @Post('threads/:id/extract')
  @HttpCode(200)
  @RequirePermissions('email.inbox', 'ai.use', 'enquiries.create')
  @ApiOperation({
    summary: 'AI extraction of a draft enquiry for the user to review (nothing is created)',
  })
  extract(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.replies.extract(id, user);
  }

  @Post('threads/:id/create-enquiry')
  @RequirePermissions('email.inbox', 'enquiries.create')
  @IdempotencyRequired()
  @ApiOperation({
    summary: 'Create the reviewed enquiry (enquiries service) and link it to the thread',
  })
  createEnquiry(
    @UuidParam() id: string,
    @Body() dto: CreateEnquiryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.replies.createEnquiry(id, dto, user);
  }

  // ------------------------------------------------------------------ attachments / reports

  @Get('attachments/:id/download')
  @RequirePermissions('email.inbox')
  @ApiOperation({ summary: 'Download an attachment (permission and scope checked; audited)' })
  async download(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ): Promise<StreamableFile> {
    const f = await this.threads.downloadAttachment(id, user);
    res.set({
      'Content-Type': 'application/octet-stream',
      'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(f.fileName)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    return new StreamableFile(f.buffer);
  }

  @Get('digest')
  @RequirePermissions('email.inbox')
  @ApiOperation({
    summary:
      'Email summary for the caller: overdue, due today, urgent, unanswered and the top items',
  })
  digest(@Query() q: DigestQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.digest(user, q.date);
  }

  @Get('scorecard')
  @RequirePermissions('email.report')
  @ApiOperation({ summary: 'Per-owner email scorecard for a date range, inside the caller scope' })
  scorecard(@Query() q: ScorecardQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.scorecard(q, user);
  }

  @Get('scorecard/daily')
  @RequirePermissions('email.report')
  @ApiOperation({ summary: 'Stored nightly scorecard rows' })
  scorecardDaily(@Query() q: ScorecardQueryDto, @CurrentUser() user: AuthUser) {
    return this.reports.scorecardDaily(q, user);
  }
}
