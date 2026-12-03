import { Module } from '@nestjs/common';
import { RequirementsModule } from '../requirements/requirements.module';
import { AllocationsService } from './allocations.service';
import { PlacementsController, VendorRequirementsController } from './placements.controller';
import { PlacementsService } from './placements.service';
import { VendorRequirementsService } from './vendor-requirements.service';

/** M04 placements: lifecycle, allocation lines, vehicle/driver capture and the partner read model. */
@Module({
  imports: [RequirementsModule],
  controllers: [PlacementsController, VendorRequirementsController],
  providers: [PlacementsService, AllocationsService, VendorRequirementsService],
  exports: [PlacementsService, AllocationsService],
})
export class PlacementsModule {}
