import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { PrismaClient } from '@prisma/client';
import { ClsService } from 'nestjs-cls';
import { AuditedClient, createAuditedClient } from '../audit/audit.extension';
import type { Env } from '../../config/env.schema';

/**
 * Raw Prisma client (system access, no audit capture). Application code that changes audited entities should
 * use `prisma.audited` so create/update/delete land in audit_log in the same transaction (ATOL-109).
 */
@Injectable()
export class PrismaService extends PrismaClient implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(PrismaService.name);
  readonly audited: AuditedClient;

  constructor(config: ConfigService<Env, true>, cls: ClsService) {
    super({ datasourceUrl: config.get('DATABASE_URL', { infer: true }) });
    this.audited = createAuditedClient(this, cls);
  }

  async onModuleInit(): Promise<void> {
    await this.$connect();
    this.logger.log('Database connected');
  }

  async onModuleDestroy(): Promise<void> {
    await this.$disconnect();
  }
}
