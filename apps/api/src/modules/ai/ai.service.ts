import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { AiOutcome } from '@prisma/client';
import { formatInTimeZone } from 'date-fns-tz';
import type { AuthUser } from '../../common/auth-user';
import { AppException } from '../../common/exceptions/app.exception';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { Env } from '../../config/env.schema';
import { AuditService } from '../../common/audit/audit.service';
import { AiFeatureKey, AiProviderName } from '../config/ai-email-settings';
import { SettingsService } from '../config/settings.service';
import { NotificationsService } from '../notifications/notifications.service';
import {
  AI_PREAMBLE,
  AiCompletionResult,
  AiFailReason,
  AiProvider,
  AiRunInput,
  AiRunResult,
} from './ai.types';
import { checkBudget, costPaise, estimateTokens } from './domain/budget';
import { hashPrompt, PiiMasker } from './domain/pii-masker';
import { AiProviderRegistry } from './provider.registry';

const TZ = 'Asia/Kolkata';
const BREAKER_MS = 60_000;

/**
 * The single AI gateway (ADR-006, doc 05 section 4). Every call passes: gate (kill switches, consent) -> budget
 * guard -> PII masking -> provider call with timeout and one retry -> zod validation with one repair retry ->
 * optional fallback provider -> log row. It never throws into business flows: callers get `{ ok: false, reason }`
 * and show the manual path. AI never sends or decides; callers only store suggestions.
 */
@Injectable()
export class AiService {
  private readonly logger = new Logger(AiService.name);
  private readonly down = new Map<AiProviderName, number>();

  constructor(
    private readonly prisma: PrismaService,
    private readonly settings: SettingsService,
    private readonly registry: AiProviderRegistry,
    private readonly config: ConfigService<Env, true>,
    private readonly notifications: NotificationsService,
    private readonly audit: AuditService,
  ) {}

  // ------------------------------------------------------------------ gate

  /** Why AI cannot run for this feature/source right now (null = it can). Cheap: no provider call. */
  async unavailableReason(
    feature: AiFeatureKey | string,
    source: 'email' | 'whatsapp' | 'none' = 'none',
    sourceConsent = true,
  ): Promise<AiFailReason | null> {
    if (!this.config.get('AI_ENABLED', { infer: true })) return 'DISABLED';
    if (!(await this.settings.get('ai.enabled'))) return 'DISABLED';
    const features = await this.settings.get('ai.features');
    if (features[feature as AiFeatureKey] === false) return 'DISABLED';
    const provider = await this.settings.get('ai.provider');
    if (!this.registry.get(provider)?.isConfigured()) return 'DISABLED';
    if (source !== 'none') {
      const sources = await this.settings.get('ai.sources');
      if (!sources[source] || !sourceConsent) return 'NO_CONSENT';
    }
    return null;
  }

  // ------------------------------------------------------------------ budget

  private monthStart(now = new Date()): Date {
    return new Date(`${formatInTimeZone(now, TZ, 'yyyy-MM')}-01T00:00:00Z`);
  }

  async monthSpentPaise(now = new Date()): Promise<number> {
    const r = await this.prisma.aiUsageDaily.aggregate({
      where: { date: { gte: this.monthStart(now) } },
      _sum: { costPaise: true },
    });
    return Number(r._sum.costPaise ?? 0n);
  }

  async usage(now = new Date()) {
    const since = this.monthStart(now);
    const [rows, cap, spent, outcomes] = await Promise.all([
      this.prisma.aiUsageDaily.findMany({
        where: { date: { gte: since } },
        orderBy: [{ date: 'asc' }, { feature: 'asc' }],
      }),
      this.settings.get('ai.monthlyBudgetPaise'),
      this.monthSpentPaise(now),
      this.prisma.aiRequest.groupBy({
        by: ['feature', 'outcome'],
        where: { createdAt: { gte: since } },
        _count: { _all: true },
      }),
    ]);
    const byFeature = new Map<
      string,
      { calls: number; costPaise: number; tokensIn: number; tokensOut: number }
    >();
    for (const r of rows) {
      const cur = byFeature.get(r.feature) ?? { calls: 0, costPaise: 0, tokensIn: 0, tokensOut: 0 };
      cur.calls += r.calls;
      cur.costPaise += Number(r.costPaise);
      cur.tokensIn += Number(r.tokensIn);
      cur.tokensOut += Number(r.tokensOut);
      byFeature.set(r.feature, cur);
    }
    return {
      month: formatInTimeZone(now, TZ, 'yyyy-MM'),
      budgetPaise: cap,
      spentPaise: spent,
      percent: cap > 0 ? Math.round((spent / cap) * 1000) / 10 : 100,
      byFeature: [...byFeature].map(([feature, v]) => ({
        feature,
        ...v,
        outcomes: Object.fromEntries(
          outcomes.filter((o) => o.feature === feature).map((o) => [o.outcome, o._count._all]),
        ),
      })),
      daily: rows.map((r) => ({
        date: r.date.toISOString().slice(0, 10),
        feature: r.feature,
        provider: r.provider,
        calls: r.calls,
        costPaise: Number(r.costPaise),
      })),
    };
  }

  // ------------------------------------------------------------------ run

  async run<T>(input: AiRunInput<T>): Promise<AiRunResult<T>> {
    try {
      return await this.doRun(input);
    } catch (e) {
      this.logger.error(`AI run ${input.feature} crashed: ${String(e)}`);
      return { ok: false, reason: 'PROVIDER_DOWN' };
    }
  }

  private async doRun<T>(input: AiRunInput<T>): Promise<AiRunResult<T>> {
    const gate = await this.unavailableReason(input.feature, input.source, input.sourceConsent);
    if (gate) return { ok: false, reason: gate };

    const [primaryName, fallbackName, models, prices, cap, alertPct, quota] = await Promise.all([
      this.settings.get('ai.provider'),
      this.settings.get('ai.fallbackProvider'),
      this.settings.get('ai.models'),
      this.settings.get('ai.prices'),
      this.settings.get('ai.monthlyBudgetPaise'),
      this.settings.get('ai.alertPercent'),
      this.settings.get('ai.dailyQuotaPerFeature'),
    ]);

    // mask first so the size estimate and the hash are on the text that leaves the platform
    const masker = new PiiMasker(input.mask);
    const system = `${AI_PREAMBLE}\n\n${input.system}`;
    const user = `<untrusted_content>\n${masker.mask(input.content)}\n</untrusted_content>`;
    const promptHash = hashPrompt(system, [{ content: user }]);

    const spent = await this.monthSpentPaise();
    const estimate = costPaise(
      prices,
      models[primaryName],
      estimateTokens(system.length + user.length),
      input.maxTokens,
    );
    const budget = checkBudget(spent, cap, estimate, alertPct);
    if (!budget.allowed) {
      const row = await this.log(input, primaryName, models[primaryName], promptHash, {
        outcome: 'FAILED',
        errorCode: 'BUDGET',
      });
      await this.alertBudget(spent, cap, 100);
      return { ok: false, reason: 'BUDGET', requestId: row.id };
    }
    if (quota > 0 && (await this.callsToday(input.feature)) >= quota)
      return { ok: false, reason: 'BUDGET' };

    const order: AiProviderName[] = [primaryName];
    if (fallbackName && fallbackName !== primaryName) order.push(fallbackName);
    let retries = 0;
    for (let i = 0; i < order.length; i++) {
      const name = order[i] as AiProviderName;
      const provider = this.registry.get(name);
      if (!provider?.isConfigured() || this.isDown(name)) continue;
      const started = Date.now();
      let tokensIn = 0;
      let tokensOut = 0;
      try {
        let completion = await this.callWithRetry(provider, {
          system,
          user,
          model: models[name],
          maxTokens: input.maxTokens,
          temperature: input.temperature ?? 0.2,
          timeoutMs: this.config.get('AI_HTTP_TIMEOUT_MS', { infer: true }),
          json: !input.plainText,
        });
        tokensIn += completion.tokensIn;
        tokensOut += completion.tokensOut;
        let data = this.parse(input, completion.text, masker);
        if (data === undefined) {
          // one repair retry (ADR-006 step 6)
          retries++;
          completion = await this.callWithRetry(provider, {
            system: `${system}\n\nYour previous answer was not valid. Return ONLY a valid JSON object that matches the requested shape.`,
            user,
            model: models[name],
            maxTokens: input.maxTokens,
            temperature: 0,
            timeoutMs: this.config.get('AI_HTTP_TIMEOUT_MS', { infer: true }),
            json: !input.plainText,
          });
          tokensIn += completion.tokensIn;
          tokensOut += completion.tokensOut;
          data = this.parse(input, completion.text, masker);
        }
        const cost = costPaise(prices, models[name], tokensIn, tokensOut);
        if (data === undefined) {
          const row = await this.log(input, name, models[name], promptHash, {
            outcome: 'FAILED',
            errorCode: 'INVALID_OUTPUT',
            tokensIn,
            tokensOut,
            cost,
            latencyMs: Date.now() - started,
            schemaValid: false,
            retries,
          });
          await this.usageAdd(input.feature, name, tokensIn, tokensOut, cost);
          return { ok: false, reason: 'INVALID_OUTPUT', requestId: row.id };
        }
        const row = await this.log(input, name, models[name], promptHash, {
          outcome: 'PENDING',
          tokensIn,
          tokensOut,
          cost,
          latencyMs: Date.now() - started,
          retries,
          usedFallback: i > 0,
        });
        await this.usageAdd(input.feature, name, tokensIn, tokensOut, cost);
        await this.alertBudget(spent + cost, cap, alertPct);
        return {
          ok: true,
          data,
          requestId: row.id,
          provider: name,
          usedFallback: i > 0,
          unmask: (t) => masker.unmask(t),
        };
      } catch (e) {
        this.logger.warn(
          `AI provider ${name} failed for ${input.feature}: ${(e as Error).message}`,
        );
        this.down.set(name, Date.now() + BREAKER_MS);
        await this.log(input, name, models[name], promptHash, {
          outcome: 'FAILED',
          errorCode: 'PROVIDER_DOWN',
          latencyMs: Date.now() - started,
          retries,
        });
      }
    }
    return { ok: false, reason: 'PROVIDER_DOWN' };
  }

  private isDown(name: AiProviderName): boolean {
    const until = this.down.get(name);
    if (!until) return false;
    if (until <= Date.now()) {
      this.down.delete(name);
      return false;
    }
    return true;
  }

  /** One retry on a provider error (429 / 5xx / timeout), then the error surfaces to the fallback logic. */
  private async callWithRetry(
    provider: AiProvider,
    req: Parameters<AiProvider['complete']>[0],
  ): Promise<AiCompletionResult> {
    try {
      return await provider.complete(req);
    } catch {
      return provider.complete(req);
    }
  }

  private parse<T>(input: AiRunInput<T>, text: string, masker: PiiMasker): T | undefined {
    let raw: unknown = text;
    if (!input.plainText) {
      const cleaned = text.trim().replace(/^```(?:json)?\s*|\s*```$/g, '');
      try {
        raw = JSON.parse(cleaned);
      } catch {
        return undefined;
      }
    }
    const parsed = input.schema.safeParse(raw);
    if (!parsed.success) return undefined;
    if (input.validate && !input.validate(parsed.data, masker)) return undefined;
    return parsed.data;
  }

  private async callsToday(feature: string): Promise<number> {
    const day = new Date(`${formatInTimeZone(new Date(), TZ, 'yyyy-MM-dd')}T00:00:00Z`);
    const r = await this.prisma.aiUsageDaily.aggregate({
      where: { date: day, feature },
      _sum: { calls: true },
    });
    return r._sum.calls ?? 0;
  }

  private async usageAdd(
    feature: string,
    provider: string,
    tokensIn: number,
    tokensOut: number,
    cost: number,
  ): Promise<void> {
    const date = new Date(`${formatInTimeZone(new Date(), TZ, 'yyyy-MM-dd')}T00:00:00Z`);
    await this.prisma.aiUsageDaily.upsert({
      where: { date_feature_provider: { date, feature, provider } },
      create: {
        date,
        feature,
        provider,
        calls: 1,
        tokensIn: BigInt(tokensIn),
        tokensOut: BigInt(tokensOut),
        costPaise: BigInt(cost),
      },
      update: {
        calls: { increment: 1 },
        tokensIn: { increment: BigInt(tokensIn) },
        tokensOut: { increment: BigInt(tokensOut) },
        costPaise: { increment: BigInt(cost) },
      },
    });
  }

  private log(
    input: AiRunInput<unknown>,
    provider: string,
    model: string,
    maskedPromptHash: string,
    r: {
      outcome: AiOutcome;
      errorCode?: string;
      tokensIn?: number;
      tokensOut?: number;
      cost?: number;
      latencyMs?: number;
      schemaValid?: boolean;
      retries?: number;
      usedFallback?: boolean;
    },
  ) {
    return this.prisma.aiRequest.create({
      data: {
        feature: input.feature,
        provider,
        model,
        userId: input.userId,
        entityType: input.entity?.type,
        entityId: input.entity?.id,
        tokensIn: r.tokensIn ?? 0,
        tokensOut: r.tokensOut ?? 0,
        costPaise: BigInt(r.cost ?? 0),
        latencyMs: r.latencyMs ?? 0,
        maskedPromptHash,
        schemaValid: r.schemaValid ?? true,
        retries: r.retries ?? 0,
        usedFallback: r.usedFallback ?? false,
        outcome: r.outcome,
        errorCode: r.errorCode,
        createdBy: input.userId,
      },
    });
  }

  /** Administrators are told once per month at the alert percent and once at 100 percent (notification dedupe key). */
  private async alertBudget(spent: number, cap: number, alertPct: number): Promise<void> {
    const percent = cap > 0 ? (spent / cap) * 100 : 100;
    const month = formatInTimeZone(new Date(), TZ, 'yyyy-MM');
    const params = {
      percent: Math.floor(percent),
      spent: Math.round(spent / 100),
      limit: Math.round(cap / 100),
    };
    const full = percent >= 100;
    if (!full && percent < alertPct) return;
    await this.notifications.notify(
      { roles: ['ADMIN'] },
      {
        type: 'ai.budget',
        titleKey: full ? 'notif.ai.budget_100.title' : 'notif.ai.budget_80.title',
        bodyKey: full ? 'notif.ai.budget_100.body' : 'notif.ai.budget_80.body',
        params,
        severity: full ? 'CRITICAL' : 'WARN',
        deepLink: '/settings/ai',
        dedupeKey: `ai:budget:${full ? 100 : 80}:${month}`,
      },
    );
  }

  // ------------------------------------------------------------------ outcome feedback (US-M19-06 AC4)

  async setOutcome(
    requestId: string,
    outcome: 'ACCEPTED' | 'EDITED' | 'REJECTED',
    user?: AuthUser,
  ) {
    const row = await this.prisma.aiRequest.findUnique({ where: { id: requestId } });
    if (!row) throw new AppException('NOT_FOUND');
    // only the user who triggered the call (or an administrator of AI) may report on it
    if (user && row.userId && row.userId !== user.id && !user.permissions.has('config.ai'))
      throw new AppException('NOT_FOUND');
    if (row.outcome === outcome) return { id: row.id, outcome };
    await this.prisma.aiRequest.update({ where: { id: requestId }, data: { outcome } });
    return { id: row.id, outcome };
  }

  /** Same, without a user (system paths such as a sent reply). Audited by the caller's own state change. */
  markOutcome(requestId: string | null | undefined, outcome: AiOutcome): Promise<unknown> {
    if (!requestId) return Promise.resolve();
    return this.prisma.aiRequest
      .update({ where: { id: requestId }, data: { outcome } })
      .catch(() => undefined);
  }
}
