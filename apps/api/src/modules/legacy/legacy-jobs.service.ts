import { Injectable, Logger, OnApplicationBootstrap } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import { TimersService } from '../requirements/timers.service';
import { LegacyConfig } from './legacy.config';
import { LEGACY_SCHEDULER_ID } from './legacy.constants';

/** Registers the repeatable `legacy-tick` job (every sync interval) when the integration is on; off means no job at all. */
@Injectable()
export class LegacyJobs implements OnApplicationBootstrap {
  private readonly logger = new Logger(LegacyJobs.name);

  constructor(
    private readonly cfg: LegacyConfig,
    private readonly config: ConfigService<Env, true>,
    private readonly settings: SettingsService,
    private readonly timers: TimersService,
  ) {}

  async onApplicationBootstrap(): Promise<void> {
    if (this.config.get('NODE_ENV', { infer: true }) === 'test') return;
    if (!this.cfg.enabled) return;
    const every = (await this.settings.resolve('legacy.syncIntervalMin')).value as number;
    await this.timers.scheduleRepeat('legacy-tick', LEGACY_SCHEDULER_ID, every * 60_000);
    this.logger.log(`legacy sync scheduled every ${every} min (mode ${this.cfg.mode})`);
  }
}
