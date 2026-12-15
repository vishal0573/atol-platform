import { Module } from '@nestjs/common';
import { MapsModule } from '../maps/maps.module';
import { ClientsService } from './clients.service';
import {
  ClientsController,
  LocationsController,
  PincodesController,
  ReasonCodesController,
  RoutesController,
  VehicleTypesController,
} from './masters.controller';
import { ListOptionsController } from './list-options.controller';
import { ListOptionsModule } from './list-options.module';
import { LookupsController } from './lookups.controller';
import { LookupsService } from './lookups.service';
import { LocationsService } from './locations.service';
import { PincodesService } from './pincodes.service';
import { ReasonCodesService } from './reason-codes.service';
import { RoutesService } from './routes.service';
import { VehicleTypesService } from './vehicle-types.service';

/** M02 master data + M22 PIN lookup. */
@Module({
  imports: [MapsModule, ListOptionsModule],
  controllers: [
    LocationsController,
    PincodesController,
    RoutesController,
    VehicleTypesController,
    ReasonCodesController,
    ClientsController,
    LookupsController,
    ListOptionsController,
  ],
  providers: [
    LocationsService,
    PincodesService,
    RoutesService,
    VehicleTypesService,
    ReasonCodesService,
    ClientsService,
    LookupsService,
  ],
  exports: [LocationsService, PincodesService],
})
export class MastersModule {}
