import {
  Body,
  Controller,
  Get,
  HttpCode,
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
import {
  Authenticated,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { AnnouncementsService } from './announcements.service';
import {
  AnnouncementFeedQueryDto,
  CreateAnnouncementDto,
  ReadsQueryDto,
  UpdateAnnouncementDto,
} from './dto/announcements.dto';

@ApiTags('announcements')
@ApiBearerAuth()
@Controller('announcements')
export class AnnouncementsController {
  constructor(private readonly svc: AnnouncementsService) {}

  @Post()
  @RequirePermissions('announce.send')
  @ApiOperation({
    summary:
      'Create and publish (or schedule) an announcement; 409 CONFIRMATION_REQUIRED without Hindi, 422 AUDIENCE_EMPTY',
  })
  create(@Body() dto: CreateAnnouncementDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Get()
  @Authenticated()
  @ApiOperation({
    summary: 'My announcements (staff and partners) with read state and unread count',
  })
  feed(@Query() q: AnnouncementFeedQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.feed(q, user);
  }

  // declared before ':id' so "manage" is not read as an id
  @Get('manage')
  @RequirePermissions('announce.send')
  @ApiOperation({ summary: 'Announcements I may manage (scope-limited)' })
  manage(@Query() q: AnnouncementFeedQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.manageList(q, user);
  }

  @Get(':id')
  @Authenticated()
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }

  @Patch(':id')
  @RequirePermissions('announce.send')
  @ApiOperation({ summary: 'Edit a scheduled announcement' })
  update(
    @UuidParam() id: string,
    @Body() dto: UpdateAnnouncementDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.update(id, dto, user);
  }

  @Post(':id/read')
  @HttpCode(200)
  @Authenticated()
  @ApiOperation({ summary: 'Mark as read (idempotent read receipt)' })
  read(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.markRead(id, user);
  }

  @Get(':id/reads')
  @RequirePermissions('announce.send')
  @ApiOperation({ summary: 'Read counts and names (branchId, unreadOnly); limited to my branches' })
  reads(@UuidParam() id: string, @Query() q: ReadsQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.reads(id, q, user);
  }

  @Post(':id/remind')
  @HttpCode(200)
  @RequirePermissions('announce.send')
  @ApiOperation({ summary: 'Remind people who have not read it (once per person per day)' })
  remind(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.remind(id, user);
  }

  @Post(':id/withdraw')
  @HttpCode(200)
  @RequirePermissions('announce.send')
  withdraw(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.withdraw(id, user);
  }

  @Post(':id/attachment')
  @RequirePermissions('announce.send')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 26 * 1_048_576, files: 1 } }))
  @ApiOperation({
    summary: 'Attach a PDF, JPG or PNG (size limit from settings; content is sniffed)',
  })
  attach(
    @UuidParam() id: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.attach(id, file, user);
  }

  @Get(':id/attachment')
  @Authenticated()
  async attachment(@UuidParam() id: string, @CurrentUser() user: AuthUser, @Res() res: Response) {
    const f = await this.svc.attachment(id, user);
    res.setHeader('Content-Type', f.mime);
    res.setHeader(
      'Content-Disposition',
      `attachment; filename="${encodeURIComponent(f.fileName)}"`,
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(f.buffer);
  }
}
