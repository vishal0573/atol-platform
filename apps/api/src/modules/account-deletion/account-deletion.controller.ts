import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Res,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthUser } from '../../common/auth-user';
import {
  Authenticated,
  CurrentUser,
  RequirePermissions,
} from '../../common/decorators/auth.decorators';
import { AccountDeletionService } from './account-deletion.service';
import {
  AccountDeletionListQueryDto,
  CompleteAccountDeletionDto,
  RejectAccountDeletionDto,
  RequestAccountDeletionDto,
} from './dto/account-deletion.dto';

@ApiTags('me')
@ApiBearerAuth()
@Controller('me/account-deletion')
export class MeAccountDeletionController {
  constructor(private readonly service: AccountDeletionService) {}

  @Post()
  @Authenticated()
  @ApiOperation({ summary: 'Ask for my account to be deleted (idempotent while one is pending)' })
  async request(
    @CurrentUser() user: AuthUser,
    @Body() dto: RequestAccountDeletionDto,
    @Res({ passthrough: true }) res: Response,
  ) {
    const { row, created } = await this.service.request(user, dto.reason);
    res.status(created ? 201 : 200);
    return row;
  }

  @Get()
  @Authenticated()
  @ApiOperation({ summary: 'My latest deletion request (204 when none)' })
  async latest(@CurrentUser() user: AuthUser, @Res({ passthrough: true }) res: Response) {
    const row = await this.service.latest(user.id);
    if (!row) {
      res.status(204);
      return undefined;
    }
    return row;
  }

  @Delete()
  @Authenticated()
  @HttpCode(204)
  @ApiOperation({ summary: 'Cancel my pending deletion request' })
  async cancel(@CurrentUser() user: AuthUser): Promise<void> {
    await this.service.cancel(user);
  }
}

@ApiTags('access')
@ApiBearerAuth()
@Controller('admin/account-deletion-requests')
export class AdminAccountDeletionController {
  constructor(private readonly service: AccountDeletionService) {}

  @Get()
  @RequirePermissions('access.sessions')
  @ApiOperation({ summary: 'Account deletion requests, oldest pending first' })
  list(@Query() query: AccountDeletionListQueryDto) {
    return this.service.list(query);
  }

  @Post(':id/complete')
  @RequirePermissions('access.sessions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Deactivate and anonymise the user, keep business history' })
  complete(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CompleteAccountDeletionDto,
  ) {
    return this.service.complete(actor, id, dto.note);
  }

  @Post(':id/reject')
  @RequirePermissions('access.sessions')
  @HttpCode(200)
  @ApiOperation({ summary: 'Reject a request with a note' })
  reject(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: RejectAccountDeletionDto,
  ) {
    return this.service.reject(actor, id, dto.note);
  }
}
