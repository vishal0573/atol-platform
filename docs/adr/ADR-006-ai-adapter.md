# ADR-006: Provider-agnostic AI adapter with guardrails

- Status: Accepted
- Date: 2026-12-03
- Related: [05-integrations](../architecture/05-integrations.md) section 4, [06-security-and-permissions](../architecture/06-security-and-permissions.md)

## Context

AI assists email triage and drafting, rate extraction from WhatsApp, translation, summaries, vendor suggestions and "ask in plain language". ATOL wants to switch between Gemini, OpenAI and Grok (free tiers for the pilot, paid later), cap monthly cost, protect personal data, and keep humans in control.

## Decision

All AI calls go through a single `AiService` using an `AiProvider` interface with adapters for Gemini (`@google/genai`), OpenAI (`openai`) and xAI (the OpenAI-compatible client with `baseURL`). Provider and model per feature are runtime settings. Every call passes one pipeline: feature gate and consent, budget/quota check, permission-aware context building, PII masking, call with timeout/retry, zod validation of structured output (one repair retry), optional fallback provider, and logging to `ai_requests` (tokens, cost, latency, masked-prompt hash, outcome; no raw prompts).

Invariants: AI never sends, selects a vendor or changes a rate; results are drafts or suggestions; when AI is unavailable or over budget the product keeps working manually.

## Consequences

- Positive: provider switch without deploy, cost control, auditability, safer data handling, testable with a stub provider.
- Negative: features are limited to what all providers support; price/token accounting and prompt tuning per provider; cross-border processing requires consent and masking (DPDP).
- Analytics questions map to whitelisted aggregate queries (no model-written SQL).

## Alternatives considered

| Option | Why not |
|---|---|
| Hard-wire one provider | lock-in, pricing and availability risk |
| LangChain-style framework | heavy abstraction for 9 small features; an adapter plus zod is enough |
| Self-hosted open models | no GPU or budget on a single VPS; revisit if volumes justify |
