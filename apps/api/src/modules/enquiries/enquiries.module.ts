import { Module } from '@nestjs/common';
import { PlacementsModule } from '../placements/placements.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { EnquiriesController } from './enquiries.controller';
import { EnquiriesService } from './enquiries.service';

/** M03 enquiries: lifecycle, distribution, rate-sent tracking, conversion to placements. */
@Module({
  imports: [RequirementsModule, PlacementsModule],
  controllers: [EnquiriesController],
  providers: [EnquiriesService],
  exports: [EnquiriesService],
})
export class EnquiriesModule {}
