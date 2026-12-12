import { BarChart } from 'echarts/charts';
import { GridComponent, TooltipComponent } from 'echarts/components';
import * as echarts from 'echarts/core';
import { CanvasRenderer } from 'echarts/renderers';
import { z } from 'zod';
import { formatIndianNumber } from '@atol/shared';
import { vmsg } from '@/components/Form';
import { AI_PROVIDERS, type AiSettings } from './api';

echarts.use([BarChart, GridComponent, TooltipComponent, CanvasRenderer]);
export const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, 'val.invalid_format');
export const whole = (min: number, max: number) =>
  z
    .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
    .int('val.integer')
    .min(min, vmsg('val.min', { min }))
    .max(max, vmsg('val.max', { max }));

export const BUDGET_RUPEES = { min: 1, max: 1_000_000_000 } as const;

/** Mirrors the API registry ranges (apps/api config/ai-email-settings.ts); the server stays the authority. */
export const aiSettingsSchema = z.object({
  enabled: z.boolean(),
  provider: z.enum(AI_PROVIDERS),
  fallbackProvider: z.enum(AI_PROVIDERS).nullable(),
  budgetRupees: z
    .number({ invalid_type_error: 'val.required', required_error: 'val.required' })
    .min(BUDGET_RUPEES.min, vmsg('val.min', { min: BUDGET_RUPEES.min }))
    .max(BUDGET_RUPEES.max, vmsg('val.max', { max: formatIndianNumber(BUDGET_RUPEES.max) })),
  alertPercent: whole(10, 99),
  dailyQuotaPerFeature: whole(0, 1_000_000),
  features: z.record(z.boolean()),
  sources: z.object({ email: z.boolean(), whatsapp: z.boolean() }),
  briefingEnabled: z.boolean(),
  briefingTime: hhmm,
  reason: z.string().trim().max(300).optional(),
});
export type AiSettingsValues = z.input<typeof aiSettingsSchema>;

export const toFormValues = (s: AiSettings): AiSettingsValues => ({
  enabled: s.enabled,
  provider: s.provider,
  fallbackProvider: s.fallbackProvider,
  budgetRupees: s.monthlyBudgetPaise / 100,
  alertPercent: s.alertPercent,
  dailyQuotaPerFeature: s.dailyQuotaPerFeature,
  features: s.features,
  sources: s.sources,
  briefingEnabled: s.briefing.enabled,
  briefingTime: s.briefing.time,
  reason: '',
});

/** Only the keys that changed are sent, so the audit log shows real changes. */
export function toPayload(v: z.output<typeof aiSettingsSchema>, s: AiSettings) {
  const out: Record<string, unknown> = {};
  if (v.enabled !== s.enabled) out.enabled = v.enabled;
  if (v.provider !== s.provider) out.provider = v.provider;
  if (v.fallbackProvider !== s.fallbackProvider) out.fallbackProvider = v.fallbackProvider;
  const paise = Math.round(v.budgetRupees * 100);
  if (paise !== s.monthlyBudgetPaise) out.monthlyBudgetPaise = paise;
  if (v.alertPercent !== s.alertPercent) out.alertPercent = v.alertPercent;
  if (v.dailyQuotaPerFeature !== s.dailyQuotaPerFeature)
    out.dailyQuotaPerFeature = v.dailyQuotaPerFeature;
  if (JSON.stringify(v.features) !== JSON.stringify(s.features)) out.features = v.features;
  if (JSON.stringify(v.sources) !== JSON.stringify(s.sources)) out.sources = v.sources;
  if (v.briefingEnabled !== s.briefing.enabled || v.briefingTime !== s.briefing.time)
    out.briefing = { enabled: v.briefingEnabled, time: v.briefingTime };
  if (v.reason) out.reason = v.reason;
  return out;
}

export const SERVER_FIELD: Record<string, keyof AiSettingsValues> = {
  'ai.monthlyBudgetPaise': 'budgetRupees',
  monthlyBudgetPaise: 'budgetRupees',
  'ai.alertPercent': 'alertPercent',
  alertPercent: 'alertPercent',
  'ai.dailyQuotaPerFeature': 'dailyQuotaPerFeature',
  dailyQuotaPerFeature: 'dailyQuotaPerFeature',
  'ai.briefing': 'briefingTime',
  briefing: 'briefingTime',
};
