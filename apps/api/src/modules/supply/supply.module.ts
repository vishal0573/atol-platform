import { Module } from '@nestjs/common';
import { MatchingModule } from './matching/matching.module';
import {
  DriversController,
  MatchingController,
  OwnFleetController,
  VehiclesController,
  VendorsController,
} from './supply.controller';
import { DriversService, OwnFleetService, VehiclesService } from './vehicles.service';
import { VendorsService } from './vendors.service';

/** M05 supply network: vendors, owner-broker links, vendor routes, vehicles, drivers, own fleet. */
@Module({
  imports: [MatchingModule],
  controllers: [
    VendorsController,
    VehiclesController,
    DriversController,
    OwnFleetController,
    MatchingController,
  ],
  providers: [VendorsService, VehiclesService, DriversService, OwnFleetService],
  exports: [MatchingModule, VendorsService],
})
export class SupplyModule {}
