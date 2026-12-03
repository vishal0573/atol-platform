import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiPropertyOptional, ApiTags } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { IsBoolean, IsIn, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import type { AuthUser } from '../../common/auth-user';
import { CurrentUser, RequirePermissions } from '../../common/decorators/auth.decorators';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import { MapsDistanceService } from './maps-distance.service';
import { MapsPointsService } from './maps-points.service';

class MapPointsQueryDto {
  @ApiPropertyOptional({ enum: ['all', 'vendors', 'requirements'] })
  @IsOptional()
  @IsIn(['all', 'vendors', 'requirements'])
  kind: 'all' | 'vendors' | 'requirements' = 'all';
  @ApiPropertyOptional() @IsOptional() @IsUUID() branchId?: string;
  @ApiPropertyOptional({ enum: ['OWNER', 'BROKER', 'BROKER_OWNER'] })
  @IsOptional()
  @IsIn(['OWNER', 'BROKER', 'BROKER_OWNER'])
  vendorType?: 'OWNER' | 'BROKER' | 'BROKER_OWNER';
  @ApiPropertyOptional({ default: 500 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(1000)
  limit: number = 500;
}

class DistanceQueryDto {
  @ApiPropertyOptional() @IsOptional() @IsUUID() routeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() originId?: string;
  @ApiPropertyOptional() @IsOptional() @IsUUID() destinationId?: string;
  @ApiPropertyOptional({
    description: 'Ask for a fresh lookup (needs masters.manage); queued, not instant',
  })
  @IsOptional()
  @Transform(({ value }) => value === 'true' || value === true)
  @IsBoolean()
  refresh?: boolean;
}

@ApiTags('geo')
@ApiBearerAuth()
@Controller('geo')
export class MapsController {
  constructor(
    private readonly points: MapsPointsService,
    private readonly distance: MapsDistanceService,
    private readonly prisma: PrismaService,
  ) {}

  @Get('map-points')
  @RequirePermissions('maps.view')
  @ApiOperation({
    summary:
      'Vendors and open requirements with coordinates in my scope, plus those not on the map',
  })
  mapPoints(@Query() q: MapPointsQueryDto, @CurrentUser() user: AuthUser) {
    return this.points.points(q, user);
  }

  @Get('distance')
  @RequirePermissions('maps.view')
  @ApiOperation({
    summary:
      'Cached road distance of a route (by routeId or origin + destination); refresh queues a lookup',
  })
  async dist(@Query() q: DistanceQueryDto, @CurrentUser() user: AuthUser) {
    const route = await this.prisma.route.findFirst({
      where: q.routeId
        ? { id: q.routeId }
        : { originId: q.originId ?? '-', destinationId: q.destinationId ?? '-' },
    });
    if (!route) throw new AppException('NOT_FOUND');
    let queued = false;
    if (q.refresh) {
      if (!user.permissions.has('masters.manage')) throw new AppException('FORBIDDEN');
      if (!this.distance.enabled) throw new AppException('PROVIDER_UNAVAILABLE');
      queued = await this.distance.enqueue(route.id, true);
    } else if (route.distanceKm === null && this.distance.enabled) {
      queued = await this.distance.enqueue(route.id);
    }
    return {
      routeId: route.id,
      distanceKm: route.distanceKm === null ? null : Number(route.distanceKm),
      source: route.distanceSource,
      fetchedAt: route.distanceFetchedAt,
      queued,
      enabled: this.distance.enabled,
    };
  }
}
