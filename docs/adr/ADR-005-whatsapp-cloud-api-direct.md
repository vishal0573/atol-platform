# ADR-005: Integrate the Meta WhatsApp Cloud API directly (no BSP)

- Status: Accepted
- Date: 2026-12-03
- Related: [05-integrations](../architecture/05-integrations.md) section 1

## Context

WhatsApp is the most important channel for ATOL (broker alerts, one-tap quotes via Flows, shared inbox, staff escalations, OTP). Volumes are tens to hundreds of thousands of messages a month, billed per delivered message by category. ATOL owns the Meta Business account and wants the lowest cost and no vendor lock-in.

## Decision

Integrate with the **Meta WhatsApp Cloud API** directly from a `WhatsAppProvider` adapter (axios and a typed client; Graph API v20+), using ATOL's own Business Manager, WABA and a system-user token. Use approved **templates** outside the 24-hour window, **Flows** for the one-tap quote, webhooks for inbound messages/statuses/template updates, and log every message with status and cost. No unofficial libraries or WhatsApp Web automation.

## Consequences

- Positive: no BSP margin or monthly fee; full access to templates, Flows, quality ratings and pricing data; ownership stays with ATOL.
- Negative: we build and operate template lifecycle, webhook verification, Flow encryption, 24-hour window logic, throughput limiting and cost tracking ourselves; Meta approval lead times (verification 1-2 weeks, templates 1-3 days) are on the critical path; no BSP support line.
- Mitigations: adapter and mock for local/staging, queue limiter (70/s), idempotent sends, SMS fallback, quality-rating monitoring, templates submitted early.

## Alternatives considered

| Option | Why not |
|---|---|
| BSP (Gupshup, Interakt, Twilio, ...) | recurring fees and markup, an extra dependency, Flows/inbox features lag; not wanted by ATOL |
| WhatsApp Business app / WhatsApp Web automation | policy violation, number bans, no API guarantees |
| SMS only | brokers live on WhatsApp; higher cost per useful interaction (kept as fallback) |
