import { Controller, Get, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { SlaReportQueryDto } from '../tasks/dto/tasks.dto';
import { AdoptionExportService } from './adoption-export.service';
import { AdoptionReportService } from './adoption-report.service';
import { AdoptionListQueryDto } from './dto/adoption.dto';
import { WaResponseListQueryDto, WaResponseQueryDto } from './dto/wa-response.dto';
import { XLSX_MIME } from './export-guard';
import { SlaReportExportService } from './sla-report-export.service';
import { WaResponseExportService } from './wa-response-export.service';
import { WaResponseReportService } from './wa-response-report.service';

type Out = { buffer: Buffer; rows: number; filename: string };

@ApiTags('reports')
@ApiBearerAuth()
@Controller('reports')
export class ReportsController {
  constructor(
    private readonly sla: SlaReportExportService,
    private readonly wa: WaResponseReportService,
    private readonly waExport: WaResponseExportService,
    private readonly adoption: AdoptionReportService,
    private readonly adoptionExport: AdoptionExportService,
  ) {}

  private file(res: Response, out: Out): StreamableFile {
    res.set({
      'Content-Type': XLSX_MIME,
      'Content-Disposition': `attachment; filename="${out.filename}"`,
      'X-Export-Rows': String(out.rows),
      'Access-Control-Expose-Headers': 'Content-Disposition, X-Export-Rows',
    });
    return new StreamableFile(out.buffer);
  }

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
    return this.file(res, await this.sla.export(q, user));
  }

  @Get('wa-response')
  @RequirePermissions('wa.report')
  @ApiOperation({
    summary:
      'WhatsApp inbox response report (US-M17-10): conversations, median first-reply time, % replied within the timer, unanswered, in total, by person and by branch; data scope applies',
  })
  waResponse(@Query() q: WaResponseQueryDto, @CurrentUser() user: AuthUser) {
    return this.wa.report(q, user);
  }

  @Get('wa-response/conversations')
  @RequirePermissions('wa.report')
  @ApiOperation({
    summary:
      'Drill-down of the response report: the conversations behind one number (metric, person, branch), paged',
  })
  waResponseList(@Query() q: WaResponseListQueryDto, @CurrentUser() user: AuthUser) {
    return this.wa.list(q, user);
  }

  @Get('wa-response/export')
  @RequirePermissions('wa.report', 'reports.export')
  @ApiOperation({
    summary: 'Excel of the response report; audited as EXPORT, 3 at a time per user',
  })
  async waResponseExport(
    @Query() q: WaResponseListQueryDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.file(res, await this.waExport.export(q, user));
  }

  @Get('app-adoption')
  @RequirePermissions('quotes.adoption')
  @ApiOperation({
    summary:
      'Broker app adoption by onboarding branch (US-M13-13): brokers, with app, active in 30 days, phone-only',
  })
  appAdoption(@CurrentUser() user: AuthUser) {
    return this.adoption.byBranch(user);
  }

  @Get('app-adoption/phone-only')
  @RequirePermissions('quotes.adoption')
  @ApiOperation({
    summary:
      'The phone-only brokers behind the count (no app, or not active in 30 days), paged; phone numbers need finder.contact, otherwise masked',
  })
  phoneOnly(@Query() q: AdoptionListQueryDto, @CurrentUser() user: AuthUser) {
    return this.adoption.phoneOnly(user, q);
  }

  @Get('app-adoption/phone-only/export')
  @RequirePermissions('quotes.adoption', 'reports.export')
  @ApiOperation({
    summary:
      'Excel of the phone-only brokers for field visits; audited as EXPORT (records whether phone numbers were included)',
  })
  async phoneOnlyExport(
    @Query() q: AdoptionListQueryDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    return this.file(res, await this.adoptionExport.export(q, user));
  }
}
