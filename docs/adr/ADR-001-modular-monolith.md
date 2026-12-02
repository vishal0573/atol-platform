# ADR-001: Modular monolith (NestJS) with a separate worker process

- Status: Accepted
- Date: 2026-12-03
- Deciders: Splicity Dynamics architecture lead, project lead
- Related: [01-system-architecture](../architecture/01-system-architecture.md), [09-backend-internal-architecture](../architecture/09-backend-internal-architecture.md)

## Context

The platform spans about 25 business modules (enquiries, placements, supply network, quotes, tasks/escalation, messaging, WhatsApp, email, AI, analytics, ...). Delivery is 16 weeks with a small team, on one client-owned VPS, with strong transactional coupling (a placement confirmation touches allocation, rate history, tokens, tasks, audit and messages). Timers and messaging must be reliable, but load is modest (doc 12: about 10 req/s peak).

## Decision

Build one NestJS (TypeScript, Node 20) codebase organised as a **modular monolith**: one module per business area with a public service barrel, no cross-module database access, and domain events (via a transactional outbox) for side effects. Run it as two PM2 processes from the same build: `atol-api` (HTTP + Socket.IO) and `atol-worker` (BullMQ processors, schedulers). Module boundaries are enforced in CI (dependency-cruiser / eslint-plugin-boundaries).

## Consequences

- Positive: one deployable, one DB transaction per use case, no distributed transactions or network failure modes between modules, simple local dev and operations, shared types; business logic shared between API and worker.
- Positive: a module (e.g. messaging, analytics) can later be extracted because it already communicates through services/events and owns its tables.
- Negative: discipline is required to keep boundaries (mitigated by lint rules and the scope-registry tests); a bug in one module can affect the process (mitigated by PM2 cluster and the separate worker process).
- Scale path is vertical first, then separate DB/Redis/worker hosts (doc 12 section 7), not service-per-module.

## Alternatives considered

| Option | Why not |
|---|---|
| Microservices | operational overhead, distributed transactions, 16-week timeline, one-VPS hosting |
| Single process (API + jobs together) | slow jobs and bursts would compete with request handling; independent reload/scale is cheap with the same codebase |
| Serverless functions | unfit for long-lived Socket.IO, BullMQ workers and the client's self-hosted infrastructure |
