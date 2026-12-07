import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { ReassignFlagModule } from '../tasks/reassign-flag.module';
import { DelegationsService } from './delegations.service';
import { EmployeesService } from './employees.service';
import { LevelsService } from './levels.service';
import {
  BranchesController,
  EmployeesController,
  HolidaysController,
  LevelsController,
  OrgController,
  RegionsController,
  ZonesController,
} from './org.controller';
import { OrgStructureService } from './org-structure.service';
import { OrgTreeService } from './org-tree.service';
import { WorkingCalendarService } from './working-calendar.service';

/** M01 organisation: zones, regions, branches, levels, designations, employees, delegations, org tree, calendar. */
@Module({
  imports: [AuthModule, ReassignFlagModule],
  controllers: [
    ZonesController,
    RegionsController,
    BranchesController,
    HolidaysController,
    LevelsController,
    EmployeesController,
    OrgController,
  ],
  providers: [
    OrgStructureService,
    LevelsService,
    EmployeesService,
    DelegationsService,
    OrgTreeService,
    WorkingCalendarService,
  ],
  exports: [
    WorkingCalendarService,
    OrgTreeService,
    // used by the change-request kinds ORG_STRUCTURE / ORG_LEVELS / EMPLOYEES (G1, D-92)
    OrgStructureService,
    LevelsService,
    EmployeesService,
  ],
})
export class OrgModule {}
