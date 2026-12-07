import {
  Body,
  Controller,
  Get,
  HttpCode,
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
import {
  Authenticated,
  CurrentUser,
  Public,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import {
  CreateHelpVideoDto,
  FinishTourDto,
  TourQueryDto,
  UpdateHelpVideoDto,
  VideoQueryDto,
} from './dto/help.dto';
import { HelpService } from './help.service';

@ApiTags('help')
@ApiBearerAuth()
@Controller()
export class HelpController {
  constructor(private readonly svc: HelpService) {}

  @Get('public/helpdesk')
  @Public()
  @ApiOperation({
    summary:
      'Helpdesk phone number for the "Call helpdesk" button on the sign-in screen (no sign-in yet); null when none is set',
  })
  publicHelpdesk() {
    return this.svc.helpdesk();
  }

  @Get('help/helpdesk')
  @Authenticated()
  @ApiOperation({ summary: 'Helpdesk phone number for the "Call helpdesk" button' })
  helpdesk() {
    return this.svc.helpdesk();
  }

  @Get('help-videos')
  @Authenticated()
  @ApiOperation({ summary: 'Active help videos in my language (screenKey optional)' })
  videos(@Query() q: VideoQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.videos(q, user);
  }

  @Get('help-videos/all')
  @RequirePermissions('announce.send')
  @ApiOperation({ summary: 'Every help video row including inactive ones (content admin)' })
  all() {
    return this.svc.adminVideos();
  }

  @Post('help-videos')
  @RequirePermissions('announce.send')
  create(@Body() dto: CreateHelpVideoDto, @CurrentUser() user: AuthUser) {
    return this.svc.createVideo(dto, user);
  }

  @Patch('help-videos/:id')
  @RequirePermissions('announce.send')
  update(@UuidParam() id: string, @Body() dto: UpdateHelpVideoDto, @CurrentUser() user: AuthUser) {
    return this.svc.updateVideo(id, dto, user);
  }

  @Post('help-videos/:id/file')
  @RequirePermissions('announce.send')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 101 * 1_048_576, files: 1 } }))
  @ApiOperation({ summary: 'Upload the MP4 (content is sniffed, up to 100 MB)' })
  upload(
    @UuidParam() id: string,
    @UploadedFile() file: { buffer: Buffer; originalname: string } | undefined,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.uploadVideo(id, file, user);
  }

  @Get('help-videos/:id/file')
  @Authenticated()
  async file(@UuidParam() id: string, @Res() res: Response) {
    const f = await this.svc.videoFile(id);
    res.setHeader('Content-Type', f.mime);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.send(f.buffer);
  }

  @Get('help/tour')
  @Authenticated()
  @ApiOperation({
    summary: 'Guided tour for this app and my role, in my language, with the seen flag',
  })
  tour(@Query() q: TourQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.currentTour(q, user);
  }

  @Post('help/tour/:code/finish')
  @HttpCode(200)
  @Authenticated()
  @ApiOperation({ summary: 'Mark the tour done or skipped (idempotent)' })
  finish(@Param('code') code: string, @Body() dto: FinishTourDto, @CurrentUser() user: AuthUser) {
    return this.svc.finishTour(code.slice(0, 60), dto.status, user);
  }
}
