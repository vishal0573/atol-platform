import { Body, Controller, Get, HttpCode, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { UuidParam } from '../../common/decorators/uuid-param';
import {
  CreateListOptionDto,
  ListOptionListQueryDto,
  ReorderListOptionsDto,
  UpdateListOptionDto,
} from './dto/list-options.dto';
import { ListOptionsService } from './list-options.service';

/** Administration > Masters > Lists (D-114). Pickers read `/lookups/options` instead. */
@ApiTags('masters')
@ApiBearerAuth()
@Controller('list-options')
export class ListOptionsController {
  constructor(private readonly svc: ListOptionsService) {}

  @Get('lists')
  @RequirePermissions('masters.view')
  @ApiOperation({ summary: 'Catalogue of option lists: key, kind (fixed|open) and counts' })
  lists() {
    return this.svc.lists();
  }

  @Get()
  @RequirePermissions('masters.view')
  list(@Query() q: ListOptionListQueryDto) {
    return this.svc.list(q);
  }

  @Post('reorder')
  @HttpCode(200)
  @RequirePermissions('masters.manage')
  @ApiOperation({ summary: 'Set the order of a list (ids in the new order)' })
  reorder(@Body() dto: ReorderListOptionsDto) {
    return this.svc.reorder(dto);
  }

  @Post()
  @RequirePermissions('masters.manage')
  @ApiOperation({ summary: 'Add a value to an open list' })
  create(@Body() dto: CreateListOptionDto, @CurrentUser() user: AuthUser) {
    return this.svc.create(dto, user);
  }

  @Patch(':id')
  @RequirePermissions('masters.manage')
  @ApiOperation({
    summary: 'Relabel or reorder; hide or show on open lists. The code never changes.',
  })
  update(@UuidParam() id: string, @Body() dto: UpdateListOptionDto) {
    return this.svc.update(id, dto);
  }
}
