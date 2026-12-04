import { Module } from '@nestjs/common';
import { BlacklistModule } from '../blacklist/blacklist.module';
import { SupplyModule } from '../supply/supply.module';
import { ApprovalsController } from './approvals.controller';
import { ApprovalsService } from './approvals.service';

/** US-M21-08: one "pending approvals in my scope" list over vendor onboarding and blacklist decisions. */
@Module({
  imports: [SupplyModule, BlacklistModule],
  controllers: [ApprovalsController],
  providers: [ApprovalsService],
})
export class ApprovalsModule {}
