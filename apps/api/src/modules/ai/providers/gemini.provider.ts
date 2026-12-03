import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { GoogleGenAI } from '@google/genai';
import type { Env } from '../../../config/env.schema';
import type { AiCompletionRequest, AiCompletionResult, AiProvider } from '../ai.types';

/** Gemini through the official unified SDK (ADR-006). Disabled (not configured) without GEMINI_API_KEY. */
@Injectable()
export class GeminiProvider implements AiProvider {
  readonly name = 'gemini' as const;
  private client?: GoogleGenAI;

  constructor(private readonly config: ConfigService<Env, true>) {}

  isConfigured(): boolean {
    return !!this.config.get('GEMINI_API_KEY', { infer: true });
  }

  async complete(req: AiCompletionRequest): Promise<AiCompletionResult> {
    const apiKey = this.config.get('GEMINI_API_KEY', { infer: true });
    if (!apiKey) throw new Error('GEMINI_API_KEY is not set');
    this.client ??= new GoogleGenAI({ apiKey });
    const res = await this.client.models.generateContent({
      model: req.model,
      contents: req.user,
      config: {
        systemInstruction: req.system,
        maxOutputTokens: req.maxTokens,
        temperature: req.temperature,
        ...(req.json ? { responseMimeType: 'application/json' } : {}),
        httpOptions: { timeout: req.timeoutMs },
      },
    });
    return {
      text: res.text ?? '',
      tokensIn: res.usageMetadata?.promptTokenCount ?? 0,
      tokensOut: res.usageMetadata?.candidatesTokenCount ?? 0,
      model: req.model,
    };
  }
}
