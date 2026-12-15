import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { IntegrationTester } from './integration-tester';
import { IntegrationsAdminService } from './integrations-admin.service';
import { IntegrationsController } from './integrations.controller';

/** API-only part of Administration > Integrations: needs AuthModule for re-authentication, so workers skip it. */
@Module({
  imports: [AuthModule],
  controllers: [IntegrationsController],
  providers: [IntegrationsAdminService, IntegrationTester],
})
export class IntegrationsAdminModule {}
