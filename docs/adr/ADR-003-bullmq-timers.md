# ADR-003: BullMQ delayed jobs for timers and escalation, with outbox and sweeper

- Status: Accepted
- Date: 2026-12-03
- Related: [04-jobs-timers-escalation](../architecture/04-jobs-timers-escalation.md)

## Context

Every requirement has a clock: acknowledgement, quote deadlines, "rate not updated", placement deadlines, email reply SLAs and a multi-level escalation ladder up a 9-level hierarchy that skips vacant or switched-off levels, honours delegates and (for some timers) branch working hours and holidays. Timers must survive restarts, fire close to on time (target < 30 s lateness), be cancellable on acknowledgement, and never double-notify.

## Decision

Implement all timers as **BullMQ 5 delayed jobs on Redis 7** with deterministic job ids (`esc_{taskId}_{level}_v{timerVersion}`) and idempotent processors:

1. The business transaction writes an **outbox** row; a dispatcher enqueues timer jobs (nothing is lost if Redis is down at commit time).
2. Processors re-read the task, check `status` and `timer_version`, insert the escalation row with `ON CONFLICT DO NOTHING`, then notify; stale jobs exit.
3. Working-hours arithmetic runs at **scheduling time** (`date-fns-tz`), so BullMQ only needs absolute delays.
4. A **sweeper** job (every 10 minutes and nightly) recreates missing jobs from the DB, so Redis data loss is recoverable; Redis runs AOF `everysec` with `noeviction`.
5. Cancellation bumps `timer_version` and removes known job ids best-effort; correctness never depends on removal.

## Consequences

- Positive: precise, persistent, retryable timers with a dashboard (Bull Board), the same infrastructure for messaging/email/AI queues, no extra scheduler service.
- Positive: the DB is the source of truth; Redis is rebuildable.
- Negative: more moving parts than a cron poll; needs the sweeper and idempotency discipline; BullMQ ids cannot contain `:` (notation adapted); pause/resume needs recomputation of remaining time.
- Redis must be monitored (memory, evictions = 0, persistence).

## Alternatives considered

| Option | Why not |
|---|---|
| Postgres polling (`due_at <= now()` every N s) | simple, but needs frequent scans, no retry/backoff dashboard, harder per-level scheduling; kept only as the sweeper cross-check |
| `pg-boss` | viable and Redis-free, but BullMQ gives rate limiting, schedulers, ecosystem and Bull Board; Redis is needed anyway for the Socket.IO adapter and cache |
| `@nestjs/schedule` cron | not persistent or cluster safe, cannot express per-task delays |
| Temporal / workflow engine | operationally heavy for one VPS |
