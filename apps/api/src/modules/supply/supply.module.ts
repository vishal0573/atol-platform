import { Module } from '@nestjs/common';
import { MastersModule } from '../masters/masters.module';
import { MatchingModule } from './matching/matching.module';
import {
  DriversController,
  MatchingController,
  OwnFleetController,
  VehiclesController,
  VendorsController,
} from './supply.controller';
import { DriversService, OwnFleetService, VehiclesService } from './vehicles.service';
import { VendorVehiclesController } from './vendor-vehicles.controller';
import { VendorVehiclesService } from './vendor-vehicles.service';
import { VendorsService } from './vendors.service';

/** M05 supply network: vendors, owner-broker links, vendor routes, vehicles, drivers, own fleet. */
@Module({
  imports: [MatchingModule, MastersModule],
  controllers: [
    VendorsController,
    VehiclesController,
    DriversController,
    OwnFleetController,
    MatchingController,
    VendorVehiclesController,
  ],
  providers: [
    VendorsService,
    VehiclesService,
    DriversService,
    OwnFleetService,
    VendorVehiclesService,
  ],
  exports: [MatchingModule, VendorsService],
})
export class SupplyModule {}
