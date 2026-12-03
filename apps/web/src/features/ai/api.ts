import { useMutation, useQuery } from '@tanstack/react-query';
import { api } from '@/api/axios';
import { toAppError } from '@/api/problem';

export type AiOutcome = 'ACCEPTED' | 'EDITED' | 'REJECTED';

export const AI_FEATURES = [
  'email.triage',
  'email.extract',
  'email.draft',
  'email.summarise',
  'enquiry.parse',
  'text.translate',
  'summary.daily',
] as const;
export type AiFeature = (typeof AI_FEATURES)[number];
export const AI_PROVIDERS = ['gemini', 'openai', 'grok'] as const;
export type AiProvider = (typeof AI_PROVIDERS)[number];

export interface AiUsage {
  month: string;
  budgetPaise: number;
  spentPaise: number;
  percent: number;
  byFeature: {
    feature: string;
    calls: number;
    costPaise: number;
    tokensIn: number;
    tokensOut: number;
    outcomes: Record<string, number>;
  }[];
  daily: { date: string; feature: string; provider: string; calls: number; costPaise: number }[];
}

export interface AiSettings {
  enabled: boolean;
  envEnabled: boolean;
  provider: AiProvider;
  fallbackProvider: AiProvider | null;
  models: Record<AiProvider, string>;
  features: Record<AiFeature, boolean>;
  monthlyBudgetPaise: number;
  alertPercent: number;
  dailyQuotaPerFeature: number;
  sources: { email: boolean; whatsapp: boolean };
  briefing: { enabled: boolean; time: string };
  prices: Record<string, { inPaisePerM: number; outPaisePerM: number }>;
  providersConfigured: Record<AiProvider, boolean>;
  availableNow: boolean;
}

export interface BriefingBullet {
  text: string;
  refs: string[];
}
export interface BriefingContent {
  language: 'en' | 'hi';
  headline: string;
  sections: { title: string; bullets: BriefingBullet[] }[];
  suggested_actions?: BriefingBullet[];
  refMap: Record<string, { type: string; id: string }>;
}
export interface Briefing {
  id: string;
  forDate: string;
  language: string;
  source: 'AI' | 'PLAIN';
  content: BriefingContent;
  aiRequestId: string | null;
}

export interface TranslateResult {
  original: string;
  translation: string;
  detectedLanguage: string | null;
  truncated: boolean;
  requestId: string;
}

export const aiKeys = {
  usage: ['ai', 'usage'] as const,
  settings: ['ai', 'settings'] as const,
  briefing: ['ai', 'briefing'] as const,
};

export const useAiUsage = (enabled = true) =>
  useQuery({
    queryKey: aiKeys.usage,
    enabled,
    queryFn: async () => (await api.get<AiUsage>('/ai/usage')).data,
  });

export const useAiSettings = (enabled = true) =>
  useQuery({
    queryKey: aiKeys.settings,
    enabled,
    queryFn: async () => (await api.get<AiSettings>('/ai/settings')).data,
  });

/** Today's briefing for the caller; `null` before it is generated. */
export const useBriefing = (enabled = true) =>
  useQuery({
    queryKey: aiKeys.briefing,
    enabled,
    meta: { silent: true },
    queryFn: async () => (await api.get<Briefing | null>('/ai/briefing')).data ?? null,
  });

export const generateBriefing = async (force: boolean) =>
  (await api.post<Briefing>('/ai/briefing', undefined, { params: { force } })).data;

/** Records what the person did with an AI suggestion (the server also records it on send / discard). */
export const recordOutcome = async (requestId: string, outcome: AiOutcome) =>
  (await api.post(`/ai/requests/${requestId}/outcome`, { outcome })).data;

export const useTranslate = () =>
  useMutation({
    mutationFn: async (v: { text: string; to: 'en' | 'hi' }) =>
      (await api.post<TranslateResult>('/ai/translate', { text: v.text, from: 'auto', to: v.to }))
        .data,
  });

/** i18n key of the "AI is not available" explanation for an error, or null when the error is something else. */
export function aiUnavailableKey(e: unknown): string | null {
  const code = toAppError(e).code;
  switch (code) {
    case 'AI_DISABLED':
    case 'AI_BUDGET_EXHAUSTED':
    case 'AI_NOT_CONSENTED':
    case 'AI_OUTPUT_INVALID':
    case 'PROVIDER_UNAVAILABLE':
    case 'LANGUAGE_NOT_SUPPORTED':
      return `ai.unavailable.${code.toLowerCase()}`;
    default:
      return null;
  }
}
