import { Module } from '@nestjs/common';
import { AuditQueryController } from './audit-query.controller';
import { AuditQueryService } from './audit-query.service';

/** M14 audit log query API (ATOL-322). Writes live in common/audit. */
@Module({ controllers: [AuditQueryController], providers: [AuditQueryService] })
export class AuditQueryModule {}
