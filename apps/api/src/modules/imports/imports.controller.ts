import {
  Body,
  Controller,
  Get,
  Headers,
  HttpCode,
  Param,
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
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { pickLang } from '../../common/filters/all-exceptions.filter';
import { UuidParam } from '../../common/decorators/uuid-param';
import { ApproveImportDto, ImportListQueryDto, UploadImportDto } from './dto/imports.dto';
import { IMPORT_MAX_BYTES } from './import.types';
import { ImportsService } from './imports.service';

/** Row messages follow the request's Accept-Language; the profile language is only the fallback. */
const forRequest = (user: AuthUser, acceptLanguage?: string): AuthUser =>
  acceptLanguage ? { ...user, language: pickLang(acceptLanguage) } : user;

const attachment = (name: string) => `attachment; filename="${name.replace(/[^\w.-]/g, '_')}"`;

@ApiTags('imports')
@ApiBearerAuth()
@Controller('imports')
export class ImportsController {
  constructor(private readonly svc: ImportsService) {}

  @Get('types')
  @RequirePermissions('import.run')
  @ApiOperation({
    summary: 'Import centre: importable masters in load order, with prerequisites and last run',
  })
  types(@CurrentUser() user: AuthUser) {
    return this.svc.listTypes(user);
  }

  @Get('templates/:type')
  @RequirePermissions('import.run')
  @ApiOperation({ summary: 'Download the .xlsx template (Data, Example, README EN+HI, Lists)' })
  async template(
    @Param('type') type: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const buf = await this.svc.template(type, user);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': attachment(`atol-${type}-template.xlsx`),
    });
    return new StreamableFile(buf);
  }

  @Get()
  @RequirePermissions('import.run')
  @ApiOperation({ summary: 'Import history' })
  history(@Query() q: ImportListQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.history(q, user);
  }

  @Post(':type')
  @RequirePermissions('import.run')
  @HttpCode(202)
  @ApiConsumes('multipart/form-data')
  @ApiBody({
    schema: {
      type: 'object',
      properties: {
        file: { type: 'string', format: 'binary' },
        skipPrerequisiteReason: { type: 'string' },
      },
      required: ['file'],
    },
  })
  @ApiOperation({
    summary: 'Upload .xlsx/.csv (max 10 MB / 20,000 rows); validated at once, returns the preview',
  })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: IMPORT_MAX_BYTES, files: 1 } }))
  upload(
    @Param('type') type: string,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body() dto: UploadImportDto,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.svc.upload(type, file, dto, forRequest(user, acceptLanguage));
  }

  @Get(':id')
  @RequirePermissions('import.run')
  @ApiOperation({ summary: 'Status, counts, first 50 errors, preview rows, errorFileId' })
  get(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.svc.view(id, forRequest(user, acceptLanguage));
  }

  @Get(':id/error-file')
  @RequirePermissions('import.run')
  @ApiOperation({
    summary: 'Download the error workbook (row numbers, reasons and hints in English and Hindi)',
  })
  async errorFile(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const f = await this.svc.errorFile(id, user);
    res.set({ 'Content-Type': f.mime, 'Content-Disposition': attachment(f.fileName) });
    return new StreamableFile(f.buffer);
  }

  @Post(':id/approve')
  @RequirePermissions('import.run')
  @HttpCode(200)
  @ApiOperation({ summary: 'Commit all rows in one transaction (blocked while errors exist)' })
  approve(
    @UuidParam() id: string,
    @Body() dto: ApproveImportDto,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.svc.approve(id, dto, forRequest(user, acceptLanguage));
  }

  @Post(':id/reject')
  @RequirePermissions('import.run')
  @HttpCode(200)
  reject(
    @UuidParam() id: string,
    @CurrentUser() user: AuthUser,
    @Headers('accept-language') acceptLanguage?: string,
  ) {
    return this.svc.reject(id, forRequest(user, acceptLanguage));
  }
}
