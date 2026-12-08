import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import type { AuthUser } from '../../common/auth-user';
import {
  Authenticated,
  CurrentUser,
  RequirePermissions,
  CoveredByChangeKind,
} from '../../common/decorators/auth.decorators';
import {
  CreateRoleDto,
  RoleListQueryDto,
  SetRoleFieldGroupsDto,
  SetRolePermissionsDto,
  SetUserRolesDto,
  UpdateRoleDto,
  UserListQueryDto,
} from './dto/access.dto';
import { RolesService } from './roles.service';

@ApiTags('access')
@ApiBearerAuth()
@Controller()
export class AccessController {
  constructor(private readonly roles: RolesService) {}

  @Get('permissions')
  @RequirePermissions('access.roles')
  @ApiOperation({ summary: 'Permission catalogue' })
  permissions() {
    return this.roles.listPermissions();
  }

  @Get('field-groups')
  @RequirePermissions('access.roles')
  @ApiOperation({ summary: 'Confidential field group catalogue' })
  fieldGroups() {
    return this.roles.listFieldGroups();
  }

  @Get('roles')
  @RequirePermissions('access.roles')
  @ApiOperation({ summary: 'Roles with permission and user counts' })
  list(@Query() query: RoleListQueryDto) {
    return this.roles.list(query);
  }

  @Post('roles')
  @RequirePermissions('access.roles')
  @CoveredByChangeKind('ROLE_ADMIN')
  @ApiOperation({ summary: 'Create a role' })
  create(@CurrentUser() actor: AuthUser, @Body() dto: CreateRoleDto) {
    return this.roles.create(actor, dto);
  }

  @Get('roles/:id')
  @RequirePermissions('access.roles')
  get(@Param('id', ParseUUIDPipe) id: string) {
    return this.roles.get(id);
  }

  @Patch('roles/:id')
  @RequirePermissions('access.roles')
  @CoveredByChangeKind('ROLE_ADMIN')
  @ApiOperation({ summary: 'Edit name, description, data scope; deactivate with isActive=false' })
  update(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
  ) {
    return this.roles.update(actor, id, dto);
  }

  @Delete('roles/:id')
  @RequirePermissions('access.roles')
  @CoveredByChangeKind('ROLE_ADMIN')
  @ApiOperation({
    summary: 'Deactivate a role (never hard-deleted); refused for system roles and roles in use',
  })
  deactivate(@CurrentUser() actor: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.roles.deactivate(actor, id);
  }

  @Put('roles/:id/permissions')
  @RequirePermissions('access.roles')
  @CoveredByChangeKind('ROLE_PERMISSIONS')
  @ApiOperation({ summary: 'Replace the permission set; returns the affected user count' })
  setPermissions(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetRolePermissionsDto,
  ) {
    return this.roles.setPermissions(actor, id, dto.codes);
  }

  @Put('roles/:id/field-groups')
  @RequirePermissions('access.field_groups')
  @CoveredByChangeKind('ROLE_FIELD_GROUPS')
  @ApiOperation({
    summary: 'Replace the confidential field groups; returns the affected user count',
  })
  setFieldGroups(
    @CurrentUser() actor: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetRoleFieldGroupsDto,
  ) {
    return this.roles.setFieldGroups(actor, id, dto.codes);
  }

  @Get('users')
  @Authenticated() // access.roles OR access.sessions, checked in the service (the guard needs all)
  @ApiOperation({ summary: 'User directory (scoped): search name, email or mobile' })
  users(@CurrentUser() actor: AuthUser, @Query() query: UserListQueryDto) {
    return this.roles.listUsers(actor, query);
  }

  @Get('users/:userId/roles')
  @RequirePermissions('access.roles')
  userRoles(@CurrentUser() actor: AuthUser, @Param('userId', ParseUUIDPipe) userId: string) {
    return this.roles.getUserRoles(actor, userId);
  }

  @Put('users/:userId/roles')
  @RequirePermissions('access.roles')
  @CoveredByChangeKind('ROLE_ADMIN')
  @HttpCode(200)
  @ApiOperation({
    summary: "Replace a user's roles; signs the user out everywhere when the set changes",
  })
  setUserRoles(
    @CurrentUser() actor: AuthUser,
    @Param('userId', ParseUUIDPipe) userId: string,
    @Body() dto: SetUserRolesDto,
  ) {
    return this.roles.setUserRoles(actor, userId, dto);
  }
}
