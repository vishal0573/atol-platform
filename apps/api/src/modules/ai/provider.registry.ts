import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { Env } from '../../config/env.schema';
import type { AiProvider, AiProviderName } from './ai.types';
import { GeminiProvider } from './providers/gemini.provider';
import { OpenAiCompatProvider } from './providers/openai.provider';

/** Looks up the adapter for a provider name. Tests replace adapters with `FakeAiProvider` through `override`. */
@Injectable()
export class AiProviderRegistry {
  private readonly providers = new Map<AiProviderName, AiProvider>();

  constructor(config: ConfigService<Env, true>) {
    this.providers.set('gemini', new GeminiProvider(config));
    this.providers.set('openai', new OpenAiCompatProvider('openai', config));
    this.providers.set('grok', new OpenAiCompatProvider('grok', config));
  }

  get(name: AiProviderName): AiProvider | undefined {
    return this.providers.get(name);
  }

  override(provider: AiProvider): void {
    this.providers.set(provider.name, provider);
  }
}
