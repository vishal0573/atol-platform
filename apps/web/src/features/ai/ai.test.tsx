import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { App as AntdApp } from 'antd';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AppError } from '@/api/problem';
import { useAuthStore } from '@/stores/authStore';

const get = vi.fn();
const post = vi.fn();
const put = vi.fn();
vi.mock('@/api/axios', () => ({
  api: {
    get: (...a: unknown[]) => get(...a),
    post: (...a: unknown[]) => post(...a),
    put: (...a: unknown[]) => put(...a),
  },
  withIdempotencyKey: (key: string, c: object = {}) => ({
    ...c,
    headers: { 'Idempotency-Key': key },
  }),
}));

import type { AiSettings } from './api';
import { aiSettingsSchema, SettingsForm, toFormValues, toPayload } from './AiAdminPage';
import { BriefingCard } from './BriefingCard';
import { TranslateButton } from './TranslateButton';

const asUser = (permissions: string[]) =>
  useAuthStore.setState({ me: { id: 'u', name: 'U', permissions }, status: 'authenticated' });

function renderIn(ui: React.ReactElement) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={client}>
      <AntdApp>
        <MemoryRouter>{ui}</MemoryRouter>
      </AntdApp>
    </QueryClientProvider>,
  );
}

const SETTINGS: AiSettings = {
  enabled: true,
  envEnabled: true,
  provider: 'gemini',
  fallbackProvider: null,
  models: { gemini: 'g', openai: 'o', grok: 'k' },
  features: {
    'email.triage': true,
    'email.extract': true,
    'email.draft': true,
    'email.summarise': true,
    'enquiry.parse': true,
    'text.translate': true,
    'summary.daily': true,
  },
  monthlyBudgetPaise: 500_000,
  alertPercent: 80,
  dailyQuotaPerFeature: 2000,
  sources: { email: false, whatsapp: false },
  briefing: { enabled: true, time: '07:30' },
  prices: {},
  providersConfigured: { gemini: true, openai: false, grok: false },
  availableNow: true,
};

beforeEach(() => {
  vi.clearAllMocks();
  asUser(['ai.use', 'ai.briefing', 'config.ai']);
  put.mockResolvedValue({ data: SETTINGS });
  get.mockResolvedValue({ data: null });
});

describe('AI budget screen validation', () => {
  it('rejects a limit of zero, a negative limit and an alert level outside 10-99', () => {
    const base = toFormValues(SETTINGS);
    const bad = (over: object) => aiSettingsSchema.safeParse({ ...base, ...over });
    expect(bad({}).success).toBe(true);
    expect(bad({ budgetRupees: 0 }).success).toBe(false);
    expect(bad({ budgetRupees: -5 }).success).toBe(false);
    expect(bad({ alertPercent: 5 }).success).toBe(false);
    expect(bad({ alertPercent: 100 }).success).toBe(false);
    expect(bad({ dailyQuotaPerFeature: -1 }).success).toBe(false);
    expect(bad({ briefingTime: '25:00' }).success).toBe(false);
  });

  it('sends only the changed keys, in paise', () => {
    const v = aiSettingsSchema.parse({ ...toFormValues(SETTINGS), budgetRupees: 7500 });
    expect(toPayload(v, SETTINGS)).toEqual({ monthlyBudgetPaise: 750_000 });
  });

  it('shows the error under the field and does not save an invalid limit', async () => {
    renderIn(<SettingsForm s={SETTINGS} />);
    const cap = screen.getByRole('spinbutton', { name: /Monthly limit/ });
    await userEvent.clear(cap);
    await userEvent.type(cap, '0');
    await userEvent.click(screen.getByRole('button', { name: /Save/ }));
    expect(await screen.findByText(/at least 1/i)).toBeInTheDocument();
    expect(put).not.toHaveBeenCalled();
  });

  it('saves a valid new limit as paise through PUT /ai/settings', async () => {
    renderIn(<SettingsForm s={SETTINGS} />);
    const cap = screen.getByRole('spinbutton', { name: /Monthly limit/ });
    await userEvent.clear(cap);
    await userEvent.type(cap, '7500');
    await userEvent.click(screen.getByRole('button', { name: /Save/ }));
    await waitFor(() => expect(put).toHaveBeenCalledTimes(1));
    expect(put).toHaveBeenCalledWith('/ai/settings', { monthlyBudgetPaise: 750_000 });
  });
});

describe('settings for an MD / Director', () => {
  it('sends the change for approval instead of saving it', async () => {
    useAuthStore.setState({
      me: {
        id: 'u',
        name: 'U',
        permissions: [],
        roles: [{ code: 'MD', name: 'MD', dataScope: 'COMPANY' }],
      },
      status: 'authenticated',
    });
    post.mockResolvedValue({ data: { id: 'c1', status: 'PENDING' } });
    renderIn(<SettingsForm s={SETTINGS} />);
    expect(screen.getByTestId('change-notice')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Save' })).toBeNull();
    const cap = screen.getByRole('spinbutton', { name: /Monthly limit/ });
    await userEvent.clear(cap);
    await userEvent.type(cap, '7500');
    await userEvent.click(screen.getByRole('button', { name: 'Send for approval' }));
    const dialog = await screen.findByRole('dialog');
    await userEvent.type(dialog.querySelector('textarea')!, 'Raise the monthly limit');
    await userEvent.click(
      Array.from(dialog.querySelectorAll('button')).find((b) =>
        /Send for approval/.test(b.textContent ?? ''),
      )!,
    );
    await waitFor(() => expect(post).toHaveBeenCalled());
    expect(post.mock.calls[0]?.[0]).toBe('/change-requests');
    expect(post.mock.calls[0]?.[1]).toEqual({
      kind: 'AI_SETTINGS',
      payload: { values: { monthlyBudgetPaise: 750_000 } },
      reason: 'Raise the monthly limit',
    });
    expect(put).not.toHaveBeenCalled();
    useAuthStore.setState({ me: null });
  });
});

describe('translate action', () => {
  it('translates a message, keeps the original, labels it as a suggestion and records feedback', async () => {
    post.mockImplementation((url: string) =>
      url === '/ai/translate'
        ? Promise.resolve({
            data: {
              original: 'Please send the rate',
              translation: 'कृपया रेट भेजें',
              detectedLanguage: 'en',
              truncated: false,
              requestId: 'r1',
            },
          })
        : Promise.resolve({ data: {} }),
    );
    renderIn(<TranslateButton text="Please send the rate" />);
    await userEvent.click(screen.getByRole('button', { name: /Translate/ }));
    await userEvent.click(await screen.findByText('Translate to Hindi'));
    expect(await screen.findByTestId('translation')).toHaveTextContent('कृपया रेट भेजें');
    expect(post).toHaveBeenCalledWith('/ai/translate', {
      text: 'Please send the rate',
      from: 'auto',
      to: 'hi',
    });
    expect(screen.getByText('AI suggestion')).toBeInTheDocument();
    expect(screen.getByText(/original message is unchanged/i)).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: /Helpful/ }));
    await waitFor(() =>
      expect(post).toHaveBeenCalledWith('/ai/requests/r1/outcome', { outcome: 'ACCEPTED' }),
    );
  });

  it('explains when the monthly limit is used up and changes nothing', async () => {
    post.mockRejectedValue(new AppError({ status: 503, code: 'AI_BUDGET_EXHAUSTED' }));
    renderIn(<TranslateButton text="Hello" />);
    await userEvent.click(screen.getByRole('button', { name: /Translate/ }));
    await userEvent.click(await screen.findByText('Translate to English'));
    expect(await screen.findByText(/AI limit is used up/)).toBeInTheDocument();
    expect(screen.queryByTestId('translation')).toBeNull();
  });

  it('is hidden without ai.use', () => {
    asUser(['email.inbox']);
    renderIn(<TranslateButton text="Hello" />);
    expect(screen.queryByRole('button', { name: /Translate/ })).toBeNull();
  });
});

describe('briefing card', () => {
  it('is hidden without ai.briefing and does not call the API', () => {
    asUser(['email.inbox']);
    renderIn(<BriefingCard />);
    expect(screen.queryByTestId('briefing-card')).toBeNull();
    expect(get).not.toHaveBeenCalled();
  });

  it('shows the plain-list notice when AI was not used', async () => {
    get.mockResolvedValue({
      data: {
        id: 'b1',
        forDate: '2026-12-04',
        language: 'en',
        source: 'PLAIN',
        aiRequestId: null,
        content: {
          language: 'en',
          headline: '3 items need action',
          sections: [{ title: 'Email', bullets: [{ text: '2 emails overdue', refs: [] }] }],
          refMap: {},
        },
      },
    });
    renderIn(<BriefingCard />);
    expect(await screen.findByText('3 items need action')).toBeInTheDocument();
    expect(screen.getByText(/plain list of today's figures/)).toBeInTheDocument();
  });

  it('offers to generate when there is no briefing yet', async () => {
    renderIn(<BriefingCard />);
    expect(
      await screen.findByRole('button', { name: /Make today's briefing/ }),
    ).toBeInTheDocument();
  });
});
