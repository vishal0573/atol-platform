import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { Controller, Get } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ApiOkResponse, ApiTags } from '@nestjs/swagger';
import { SkipThrottle } from '@nestjs/throttler';
import { Public } from '../common/decorators/auth.decorators';
import { PrismaService } from '../common/prisma/prisma.service';
import type { Env } from '../config/env.schema';

const PKG_VERSION: string = (
  JSON.parse(readFileSync(join(__dirname, '..', '..', 'package.json'), 'utf8')) as {
    version: string;
  }
).version;

export interface VersionInfo {
  name: string;
  version: string;
  gitSha: string;
  buildTime: string | null;
  environment: string;
  /** Latest applied database migration (name and how many are applied); null when it cannot be read. */
  migration: { latest: string; applied: number } | null;
}

/**
 * Public build identity for deploy checks and support (`GET /api/v1/version`). Contains no secrets: only the release
 * version, commit, build time and the migration level, so a deploy script can confirm the new code and schema are live.
 */
@ApiTags('health')
@Controller('version')
export class VersionController {
  constructor(
    private readonly config: ConfigService<Env, true>,
    private readonly prisma: PrismaService,
  ) {}

  @Get()
  @Public()
  @SkipThrottle()
  @ApiOkResponse({ description: 'Build and migration level' })
  async version(): Promise<VersionInfo> {
    return {
      name: 'atol-api',
      version: PKG_VERSION,
      gitSha: this.config.get('GIT_SHA', { infer: true }),
      buildTime: (this.config.get('BUILD_TIME', { infer: true }) as string | undefined) ?? null,
      environment: this.config.get('APP_ENV', { infer: true }),
      migration: await this.migrationLevel(),
    };
  }

  private async migrationLevel(): Promise<VersionInfo['migration']> {
    try {
      const rows = await this.prisma.$queryRaw<{ latest: string | null; applied: bigint }[]>`
        SELECT (SELECT migration_name FROM _prisma_migrations WHERE finished_at IS NOT NULL
                ORDER BY finished_at DESC, migration_name DESC LIMIT 1) AS latest,
               count(*) FILTER (WHERE finished_at IS NOT NULL) AS applied
        FROM _prisma_migrations`;
      const row = rows[0];
      return row?.latest ? { latest: row.latest, applied: Number(row.applied) } : null;
    } catch {
      return null;
    }
  }
}
