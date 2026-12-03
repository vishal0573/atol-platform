import type {
  AiCompletionRequest,
  AiCompletionResult,
  AiProvider,
  AiProviderName,
} from '../ai.types';

export type FakeHandler = (req: AiCompletionRequest) => string | Promise<string>;

/** In-memory provider for tests and local demos: records every request it receives (masked text only). */
export class FakeAiProvider implements AiProvider {
  readonly calls: AiCompletionRequest[] = [];
  configured = true;
  failNext = 0;

  constructor(
    readonly name: AiProviderName,
    public handler: FakeHandler = () => '{}',
  ) {}

  isConfigured(): boolean {
    return this.configured;
  }

  async complete(req: AiCompletionRequest): Promise<AiCompletionResult> {
    this.calls.push(req);
    if (this.failNext > 0) {
      this.failNext--;
      throw new Error('fake provider failure');
    }
    const text = await this.handler(req);
    return {
      text,
      tokensIn: Math.ceil((req.system.length + req.user.length) / 4),
      tokensOut: Math.ceil(text.length / 4),
      model: req.model,
    };
  }
}
