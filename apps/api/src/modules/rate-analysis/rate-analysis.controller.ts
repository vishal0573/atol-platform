import { Controller, Get, Param, ParseUUIDPipe, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { ExceptionsQueryDto, SeasonalQueryDto, SummaryQueryDto } from './dto/rate-analysis.dto';
import { RateAnalysisService } from './rate-analysis.service';

/** Rate analysis (M09, ATOL-605) and the unresolved rows of a historical import (ATOL-633). All figures are vendor rates. */
@ApiTags('rates')
@ApiBearerAuth()
@Controller('rates')
export class RateAnalysisController {
  constructor(private readonly svc: RateAnalysisService) {}

  @Get('analysis/seasonal')
  @RequirePermissions('rates.analysis', 'rates.view')
  @ApiOperation({
    summary:
      'Monthly average rates and the same data by calendar month across years (seasonal index)',
  })
  seasonal(@Query() q: SeasonalQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.seasonal(user, q);
  }

  @Get('analysis/summary')
  @RequirePermissions('rates.analysis', 'rates.view')
  @ApiOperation({
    summary: 'Average, median, min, max and spread by region, zone, branch, broker or route',
  })
  summary(@Query() q: SummaryQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.summary(user, q);
  }

  @Get('analysis/exceptions')
  @RequirePermissions('rates.analysis', 'rates.view')
  @ApiOperation({
    summary: 'Rates beyond N standard deviations of their route and vehicle type mean',
  })
  exceptions(@Query() q: ExceptionsQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.exceptions(user, q);
  }

  @Get('import/:batchId/unresolved')
  @RequirePermissions('rates.import')
  @ApiOperation({
    summary:
      'Rows of a historical rate import whose route, vehicle type, branch or vendor did not resolve',
  })
  unresolved(@Param('batchId', ParseUUIDPipe) batchId: string, @CurrentUser() user: AuthUser) {
    return this.svc.unresolved(batchId, user);
  }
}
