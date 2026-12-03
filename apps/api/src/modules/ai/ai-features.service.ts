import { Injectable } from '@nestjs/common';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { AiService } from './ai.service';
import { aiException } from './ai-errors';
import { PiiMasker } from './domain/pii-masker';
import { EnquiryPrefillService } from './enquiry-prefill.service';
import {
  detectScript,
  preservesFacts,
  TRANSLATE_SCHEMA,
  TRANSLATE_SYSTEM,
} from './features/translate';

const MAX_TRANSLATE = 3000;
const MAX_PARSE = 10_000;

/** User-facing AI actions that are not tied to email (M19 US-M19-01, US-M19-03). Suggestions only. */
@Injectable()
export class AiFeaturesService {
  constructor(
    private readonly ai: AiService,
    private readonly prefill: EnquiryPrefillService,
  ) {}

  /** Hindi <-> English (US-M19-03). Original is returned unchanged next to the translation. */
  async translate(user: AuthUser, dto: { text: string; from?: string; to: string }) {
    if (dto.to !== 'en' && dto.to !== 'hi') throw new AppException('LANGUAGE_NOT_SUPPORTED');
    const script = detectScript(dto.text);
    if (script === 'other' || (dto.from && !['auto', 'en', 'hi'].includes(dto.from)))
      throw new AppException('LANGUAGE_NOT_SUPPORTED');
    const text = dto.text.slice(0, MAX_TRANSLATE);
    const reference = new PiiMasker().mask(text);
    const res = await this.ai.run({
      feature: 'text.translate',
      system: `${TRANSLATE_SYSTEM}\nTarget language: ${dto.to === 'hi' ? 'Hindi' : 'English'}. Source language: ${dto.from && dto.from !== 'auto' ? dto.from : 'auto-detect'}.`,
      content: text,
      schema: TRANSLATE_SCHEMA,
      maxTokens: 1500,
      temperature: 0.1,
      userId: user.id,
      validate: (d) => preservesFacts(reference, d.translation),
    });
    if (!res.ok) throw aiException(res.reason);
    return {
      original: dto.text,
      translation: res.unmask(res.data.translation),
      detectedLanguage: res.data.detected_source_language ?? null,
      truncated: dto.text.length > MAX_TRANSLATE,
      requestId: res.requestId,
    };
  }

  /** Paste-to-enquiry (US-M19-01): returns a prefill for the form; nothing is created. */
  async parseEnquiry(user: AuthUser, text: string) {
    const body = text.slice(0, MAX_PARSE);
    const res = await this.prefill.build(
      { source: 'paste', body },
      { userId: user.id, source: 'none' },
    );
    if (!res.ok) throw aiException(res.reason);
    return {
      requestId: res.requestId,
      truncated: text.length > MAX_PARSE,
      aiFilled: true,
      ...res.prefill,
    };
  }
}
