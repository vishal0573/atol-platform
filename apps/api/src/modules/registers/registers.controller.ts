import { Controller, Get, Param, Query, Res, StreamableFile } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { RegisterExportQueryDto, RegisterQueryDto } from './dto/registers.dto';
import { RegistersService } from './registers.service';

@ApiTags('registers')
@ApiBearerAuth()
@Controller('registers')
export class RegistersController {
  constructor(private readonly svc: RegistersService) {}

  @Get(':name')
  @RequirePermissions('reports.registers')
  @ApiOperation({
    summary:
      'Register (enquiries, placements, failed-placements, lost-business, quotes): paged, scope-filtered, confidential columns removed; `columns` lists what this role may draw',
  })
  list(@Param('name') name: string, @Query() q: RegisterQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.list(name, q, user);
  }

  @Get(':name/export')
  @RequirePermissions('reports.registers', 'reports.export')
  @ApiOperation({
    summary:
      'Excel or CSV of the filtered register (same filters, permitted columns only, max 10,000 rows, audited as EXPORT, 3 at a time per user)',
  })
  async export(
    @Param('name') name: string,
    @Query() q: RegisterExportQueryDto,
    @CurrentUser() user: AuthUser,
    @Res({ passthrough: true }) res: Response,
  ) {
    const out = await this.svc.export(name, q, user);
    res.set({
      'Content-Type':
        out.format === 'csv'
          ? 'text/csv; charset=utf-8'
          : 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
      'Content-Disposition': `attachment; filename="${out.filename}"`,
      'X-Export-Rows': String(out.rows),
      'Access-Control-Expose-Headers': 'Content-Disposition, X-Export-Rows',
    });
    return new StreamableFile(out.buffer);
  }
}
