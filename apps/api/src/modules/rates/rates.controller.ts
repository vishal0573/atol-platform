import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { BenchmarkQueryDto, RateHistoryQueryDto } from './dto/rates.dto';
import { RatesService } from './rates.service';

/** Rates and intelligence (M09, doc 03 section 6.11). Vendor (buy) rates are confidential: `rates.view` only. */
@ApiTags('rates')
@ApiBearerAuth()
@Controller('rates')
export class RatesController {
  constructor(private readonly svc: RatesService) {}

  @Get('benchmark')
  @RequirePermissions('rates.view')
  @ApiOperation({
    summary:
      'Last placed, month-to-date, 1/3/6/12-month averages, min/max/median, same month last year and sample size for a route and vehicle type (completed placements only; `empty: true` when no history)',
  })
  benchmark(@Query() q: BenchmarkQueryDto) {
    return this.svc.benchmarkFor(q);
  }

  @Get('history')
  @RequirePermissions('rates.view')
  @ApiOperation({ summary: 'Completed-placement rates, newest first' })
  history(@Query() q: RateHistoryQueryDto, @CurrentUser() user: AuthUser) {
    return this.svc.history(q, user);
  }
}
