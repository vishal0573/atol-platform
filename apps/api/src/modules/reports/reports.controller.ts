import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { SlaReportQueryDto } from '../tasks/dto/tasks.dto';
import { SlaReportExportService } from './sla-report-export.service';

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(private readonly sla: SlaReportExportService) {}

  @Get('sla/export')
  @RequirePermissions('tasks.sla_report', 'reports.export')
  @ApiOperation({
    summary:
      'Excel of the SLA breach report (same filters and data scope as GET /escalations/sla-report; audited as EXPORT, 3 at a time per user)',
  })
  async slaExport(
    @Query() q: SlaReportQueryDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.sla.export(q, user);
    res.set({
      'Content-Type': 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${out.filename}"`,
      'X-Export-Rows': String(out.rows),
      'Access-Control-Expose-Headers': 'Content-Disposition, X-Export-Rows',
    });
    return new StreamableFile(out.buffer);
  }
}
