import { Module } from '@nestjs/common';
import { NotificationsModule } from '../notifications/notifications.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { MapsController } from './maps.controller';
import { MapsDistanceService } from './maps-distance.service';
import { MapsPointsService } from './maps-points.service';

/** M22 maps: Google road distance with a per-route cache and cost log (ATOL-629), map data for the views (ATOL-630, 631). */
@Module({
  imports: [NotificationsModule, RequirementsModule],
  controllers: [MapsController],
  providers: [MapsDistanceService, MapsPointsService],
  exports: [MapsDistanceService],
})
export class MapsModule {}
