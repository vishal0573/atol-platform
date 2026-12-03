import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { AuthUser } from '../../common/auth-user';
import type { Env } from '../../config/env.schema';
import { SettingsService } from '../config/settings.service';
import type { AiSettingsDto } from './dto/ai.dto';
import { AiService } from './ai.service';
import { AiProviderRegistry } from './provider.registry';

const MAP: Record<Exclude<keyof AiSettingsDto, 'reason'>, string> = {
  enabled: 'ai.enabled',
  provider: 'ai.provider',
  fallbackProvider: 'ai.fallbackProvider',
  models: 'ai.models',
  features: 'ai.features',
  monthlyBudgetPaise: 'ai.monthlyBudgetPaise',
  alertPercent: 'ai.alertPercent',
  dailyQuotaPerFeature: 'ai.dailyQuotaPerFeature',
  sources: 'ai.sources',
  briefing: 'ai.briefing',
  prices: 'ai.prices',
};

/** Admin view of the AI settings (ATOL-524): thin layer over the settings registry, so every change is validated and audited. */
@Injectable()
export class AiSettingsService {
  constructor(
    private readonly settings: SettingsService,
    private readonly registry: AiProviderRegistry,
    private readonly config: ConfigService<Env, true>,
    private readonly ai: AiService,
  ) {}

  async get() {
    const [
      enabled,
      provider,
      fallbackProvider,
      models,
      features,
      budget,
      alertPercent,
      quota,
      sources,
      briefing,
      prices,
    ] = await Promise.all([
      this.settings.get('ai.enabled'),
      this.settings.get('ai.provider'),
      this.settings.get('ai.fallbackProvider'),
      this.settings.get('ai.models'),
      this.settings.get('ai.features'),
      this.settings.get('ai.monthlyBudgetPaise'),
      this.settings.get('ai.alertPercent'),
      this.settings.get('ai.dailyQuotaPerFeature'),
      this.settings.get('ai.sources'),
      this.settings.get('ai.briefing'),
      this.settings.get('ai.prices'),
    ]);
    return {
      enabled,
      envEnabled: this.config.get('AI_ENABLED', { infer: true }),
      provider,
      fallbackProvider,
      models,
      features,
      monthlyBudgetPaise: budget,
      alertPercent,
      dailyQuotaPerFeature: quota,
      sources,
      briefing,
      prices,
      providersConfigured: {
        gemini: !!this.registry.get('gemini')?.isConfigured(),
        openai: !!this.registry.get('openai')?.isConfigured(),
        grok: !!this.registry.get('grok')?.isConfigured(),
      },
      availableNow: (await this.ai.unavailableReason('email.draft')) === null,
    };
  }

  /** Writes only the supplied keys, each validated and audited by the settings service. */
  async update(actor: AuthUser, dto: AiSettingsDto) {
    for (const [field, key] of Object.entries(MAP)) {
      const value = (dto as unknown as Record<string, unknown>)[field];
      if (value === undefined) continue;
      await this.settings.set(actor, key, value, { scope: 'GLOBAL' }, dto.reason);
    }
    return this.get();
  }
}
