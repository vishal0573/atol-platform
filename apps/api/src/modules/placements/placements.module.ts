import { Module } from '@nestjs/common';
import { LegacyCoreModule } from '../legacy/legacy.module';
import { RatesModule } from '../rates/rates.module';
import { RequirementsModule } from '../requirements/requirements.module';
import { TasksModule } from '../tasks/tasks.module';
import { AllocationsService } from './allocations.service';
import { PlacementsController, VendorRequirementsController } from './placements.controller';
import { PlacementsService } from './placements.service';
import { VendorRequirementsService } from './vendor-requirements.service';

/** M04 placements: lifecycle, allocation lines, vehicle/driver capture and the partner read model. */
@Module({
  imports: [RequirementsModule, RatesModule, TasksModule, LegacyCoreModule],
  controllers: [PlacementsController, VendorRequirementsController],
  providers: [PlacementsService, AllocationsService, VendorRequirementsService],
  exports: [PlacementsService, AllocationsService],
})
export class PlacementsModule {}
