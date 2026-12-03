import { ConfigService } from '@nestjs/config';
import { AiProviderRegistry } from './provider.registry';
import { FakeAiProvider } from './providers/fake.provider';

describe('provider registry', () => {
  const cfg = { get: () => undefined } as unknown as ConfigService<never, true>;

  it('ships without credentials: no provider is configured', () => {
    const r = new AiProviderRegistry(cfg as never);
    expect(r.get('gemini')?.isConfigured()).toBe(false);
    expect(r.get('openai')?.isConfigured()).toBe(false);
    expect(r.get('grok')?.isConfigured()).toBe(false);
  });

  it('switching the provider means the next lookup returns the other adapter', () => {
    const r = new AiProviderRegistry(cfg as never);
    const a = new FakeAiProvider('gemini');
    const b = new FakeAiProvider('openai');
    r.override(a);
    r.override(b);
    expect(r.get('gemini')).toBe(a);
    expect(r.get('openai')).toBe(b);
  });
});
