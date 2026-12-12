import { Controller, Get, Header } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { RequirePermissions } from '../../common/decorators/auth.decorators';
import { IntegrationsService } from './integrations.service';

@ApiTags('config')
@ApiBearerAuth()
@Controller('admin/integrations')
export class IntegrationsController {
  constructor(private readonly integrations: IntegrationsService) {}

  @Get()
  @Header('Cache-Control', 'no-store')
  @RequirePermissions('config.manage')
  @ApiOperation({
    summary:
      'Which integrations are on and configured; secrets show only the last 4 characters (read-only, no reveal)',
  })
  list() {
    return this.integrations.list();
  }
}
