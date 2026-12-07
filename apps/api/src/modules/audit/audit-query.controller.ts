import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import type { Response } from 'express';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import { AuditQueryService } from './audit-query.service';
import { CursorQueryDto } from '../../common/dto/pagination.dto';
import { AuditActorQueryDto, AuditExportQueryDto, AuditQueryDto } from './dto/audit.dto';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit')
export class AuditQueryController {
  constructor(private readonly svc: AuditQueryService) {}

  @Get()
  @RequirePermissions('audit.view')
  @ApiOperation({
    summary: 'Search the audit log (cursor feed, newest first, max 12 months per query)',
  })
  list(@Query() q: AuditQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(q, user);
  }

  @Get('actors')
  @RequirePermissions('audit.view')
  @ApiOperation({ summary: 'Find users by name, mobile or email for the actor filter' })
  actors(@Query() q: AuditActorQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.actors(q, user);
  }

  @Get('export')
  @RequirePermissions('audit.view', 'export.run')
  @ApiOperation({
    summary:
      'Excel export of the filtered log (max 5000 entries, masked like the list, audited as EXPORT)',
  })
  async export(
    @Query() q: AuditExportQueryDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.svc.exportXlsx(q, user);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': 'attachment; filename="atol-audit.xlsx"',
      'X-Export-Rows': String(out.rows),
      'X-Export-Capped': String(out.capped),
      'Access-Control-Expose-Headers': 'Content-Disposition, X-Export-Rows, X-Export-Capped',
    });
    return new StreamableFile(out.buffer);
  }

  @Get('records/:entity/:id')
  @RequirePermissions('audit.record_history')
  @ApiOperation({
    summary:
      'Change history of one record (vendor, client, enquiry, placement, quote, task); 404 outside the caller scope, confidential values masked',
  })
  history(
    @Param('entity') entity: string,
    @UuidParam() id: string,
    @Query() q: CursorQueryDto,
    @CurrentUser() user: AuthUser,
  ) {
    return this.svc.recordHistory(entity, id, q, user);
  }

  @Get(':id')
  @RequirePermissions('audit.view')
  @ApiOperation({
    summary: 'One entry with before/after and field diff; confidential values masked',
  })
  get(@UuidParam() id: string, @CurrentUser() user: AuthUser) {
    return this.svc.get(id, user);
  }
}
