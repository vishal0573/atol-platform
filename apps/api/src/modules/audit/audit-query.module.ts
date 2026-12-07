import { Module } from '@nestjs/common';
import { RequirementsModule } from '../requirements/requirements.module';
import { AuditQueryController } from './audit-query.controller';
import { AuditQueryService } from './audit-query.service';

/** M14 audit log query API (ATOL-322). Writes live in common/audit. */
@Module({
  imports: [RequirementsModule],
  controllers: [AuditQueryController],
  providers: [AuditQueryService],
})
export class AuditQueryModule {}
