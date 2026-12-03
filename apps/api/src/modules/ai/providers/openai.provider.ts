import { ConfigService } from '@nestjs/config';
import OpenAI from 'openai';
import type { Env } from '../../../config/env.schema';
import type {
  AiCompletionRequest,
  AiCompletionResult,
  AiProvider,
  AiProviderName,
} from '../ai.types';

/**
 * OpenAI and xAI (Grok) share one adapter: xAI is OpenAI-compatible, only the base URL and key differ (ADR-006,
 * package catalog). Disabled without the provider's key.
 */
export class OpenAiCompatProvider implements AiProvider {
  private client?: OpenAI;

  constructor(
    readonly name: Extract<AiProviderName, 'openai' | 'grok'>,
    private readonly config: ConfigService<Env, true>,
  ) {}

  private get key(): string | undefined {
    return this.config.get(this.name === 'openai' ? 'OPENAI_API_KEY' : 'XAI_API_KEY', {
      infer: true,
    });
  }

  private get baseURL(): string | undefined {
    return this.name === 'grok'
      ? this.config.get('XAI_BASE_URL', { infer: true })
      : this.config.get('OPENAI_BASE_URL', { infer: true });
  }

  isConfigured(): boolean {
    return !!this.key;
  }

  async complete(req: AiCompletionRequest): Promise<AiCompletionResult> {
    if (!this.key) throw new Error(`${this.name} key is not set`);
    this.client ??= new OpenAI({ apiKey: this.key, baseURL: this.baseURL, maxRetries: 0 });
    const res = await this.client.chat.completions.create(
      {
        model: req.model,
        messages: [
          { role: 'system', content: req.system },
          { role: 'user', content: req.user },
        ],
        max_tokens: req.maxTokens,
        temperature: req.temperature,
        ...(req.json ? { response_format: { type: 'json_object' as const } } : {}),
      },
      { timeout: req.timeoutMs },
    );
    return {
      text: res.choices[0]?.message?.content ?? '',
      tokensIn: res.usage?.prompt_tokens ?? 0,
      tokensOut: res.usage?.completion_tokens ?? 0,
      model: req.model,
    };
  }
}
