# 04 - Jobs, Timers, Escalation and Matching

Status: draft v0.1. Queue library: BullMQ 5 on Redis 7 (`@nestjs/bullmq`). Workers are the same codebase started with `main.worker.ts` (PM2 app `atol-worker`, doc 07/09). Entities refer to [02-data-model](./02-data-model.md); settings keys live in `settings`.

## 1. Rules for every job

| Rule | Detail |
|---|---|
| Idempotent | Deterministic `jobId` where a job must exist at most once; processors re-read DB state first and exit if the work is already done (`status`, `timerVersion`, unique constraints). Provider calls carry the provider idempotency key (`messages.idempotency_key`). |
| Job id format | BullMQ rejects `:` in custom ids, so ids use `_` separators: `esc_{taskId}_{level}_v{timerVersion}` (techdoc's colon notation maps to this). |
| Outbox first | Jobs that follow a business write are enqueued **from the outbox dispatcher** (doc 09 section 6), not inline, so a Redis outage never loses them. `outboxes` row -> `OutboxDispatcher` (every 1 s + `NOTIFY`) -> `queue.add(name, payload, {jobId})`. |
| Retry | Per-queue defaults below; exponential backoff with jitter. Non-retryable errors (`UnrecoverableError`: validation, 4xx from provider, blacklisted) fail immediately. |
| Dead letters | `removeOnFail: { age: 14 d, count: 5000 }`. A global `QueueEvents` listener sends failed-after-final-attempt jobs to Sentry and bumps a `jobs_failed_total{queue,job}` metric. Admins retry from Bull Board (`/admin/queues`). |
| Completed jobs | `removeOnComplete: { age: 1 d, count: 1000 }` (timers: `age 7 d` for audit of escalations). |
| Time | All schedules in `Asia/Kolkata` using BullMQ job schedulers (`upsertJobScheduler`) with `tz`. Booted idempotently at worker start. |
| Payload | Ids and small params only (never PII bodies); processors load fresh data. Max payload 10 KB. |
| Observability | Every processor logs `{jobId, queue, name, attempt, entityId}` via pino child logger and creates a Sentry span; metrics `job_duration_seconds`, `queue_waiting`, `queue_failed`. |
| Graceful shutdown | PM2 `kill_timeout 30000`; worker calls `worker.close()` so in-flight jobs finish or are returned. |

## 2. Queue catalogue

| Queue | Concurrency | Attempts / backoff | Limiter | Purpose |
|---|---|---|---|---|
| `outbox` | 1 (dispatcher loop) | 5 / fixed 2 s | - | dispatch outbox rows |
| `matching` | 5 | 3 / exp 5 s | - | distribute requirements |
| `messaging` | 10 | 5 / exp 10 s (cap 5 min) | 70/s (Meta throughput headroom); SMS 20/s | all outbound messages |
| `timers` | 20 | 3 / exp 3 s | - | task clocks, escalation, rate-not-updated |
| `webhooks` | 10 | 5 / exp 5 s | - | process verified webhook events |
| `email-sync` | 4 | 5 / exp 30 s | per mailbox serialised (group key = account id; one job at a time per account via `jobId=poll_{accountId}`) | Zoho poll/send |
| `ai` | 3 | 2 / exp 10 s | provider RPM from settings | AI features |
| `imports` | 2 | 2 / fixed 10 s | - | Excel validate/commit |
| `reports` | 2 | 2 / exp 30 s | - | exports, scheduled reports, digests |
| `analytics` | 1 | 2 / fixed 60 s | - | aggregates, MVs, scorecards |
| `integration` | 2 | 5 / exp 60 s | - | legacy sync, file exchange, distance fetch |
| `maintenance` | 1 | 2 / fixed 60 s | - | partitions, purge, backups check, token cleanup |

## 3. Job catalogue

`jobId` shows idempotency; "sched" = repeatable job scheduler.

### 3.1 outbox

| Job | Payload | Schedule | Idempotency |
|---|---|---|---|
| `dispatch` | none (loop reads `outboxes WHERE status='PENDING' AND available_at<=now() ORDER BY id LIMIT 200 FOR UPDATE SKIP LOCKED`) | sched every 1 s + on PG `NOTIFY outbox` | row marked `DISPATCHED` after `queue.add` with `jobId=outbox_{rowId}`; add is idempotent on jobId |

### 3.2 matching

| Job | Payload | Trigger | Retry / idempotency |
|---|---|---|---|
| `distribute-requirement` | `{kind:'ENQUIRY'|'PLACEMENT', id, version, reason:'POST'|'EDIT'|'WIDEN'|'MANUAL_ADD'}` | `placement.posted`, `enquiry.posted`, edit, "widen to regions" | `jobId=dist_{kind}_{id}_v{version}_{reason}`; recipients unique `(placement|enquiry, vendor)` so reruns never duplicate; messages keyed `req_{id}_v{version}_{vendorId}_{template}` |
| `match-preview` | `{kind, id}` | `?dryRun=true` | synchronous path (service call), no job |

### 3.3 messaging

| Job | Payload | Trigger | Rules |
|---|---|---|---|
| `send` | `{messageId}` (a `messages` row in `QUEUED`) | any notification | Channel switch: WhatsApp -> `WhatsAppProvider.sendTemplate/sendText`; checks opt-out, 24 h window, template approved; writes `provider_msg_id`, `sent_at`. `jobId=msg_{messageId}`. 5 attempts; permanent errors (131026 undeliverable, template paused) set `FAILED` and trigger fallback |
| `fallback-sms` | `{messageId}` | WhatsApp `FAILED`/undelivered after `messaging.fallbackAfterMin` (default 10) for critical/OTP | creates a new `messages` row (`fallback_of`) with SMS template; `jobId=fb_{messageId}` |
| `push` | `{messageId}` | FCM channel | removes invalid tokens (`registration-token-not-registered`) from `devices.fcm_token` |
| `reconcile-status` | `{}` | sched every 10 min | finds `SENT` older than 30 min without delivery webhook and polls provider (WhatsApp has no status poll: marks `UNKNOWN`-> keeps SENT) / MSG91 report API; recomputes cost |
| `reminder` | `{requirementKind,id}` | sched via timers (below) | caps: `messaging.maxRemindersPerVendor` (default 2) and quiet hours 21:00-07:00 IST for non-critical |
| `ack-quote-confirmation` | `{quoteId}` | assisted quote saved | WhatsApp "your rate recorded" to vendor; `jobId=qconf_{quoteId}_{revisionNo}` |

### 3.4 timers (see section 4)

| Job | Payload | Schedule | Notes |
|---|---|---|---|
| `task-ack-due` | `{taskId, timerVersion}` | delayed to `ack_due_at` | if still unacknowledged -> fire level 0 (reminder to assignee/backup) |
| `escalate` | `{taskId, level, timerVersion}` | delayed per policy | `jobId=esc_{taskId}_{level}_v{timerVersion}` |
| `quote-deadline` | `{kind,id}` | delayed to `quote_deadline_at` | moves enquiry to `UNDER_EVALUATION` (placement stays open; it only gets the overdue/critical treatment), notifies owner "deadline reached", creates RATE_TO_CLIENT clock; `jobId=qdl_{kind}_{id}_v{version}` |
| `no-quote-nudge` | `{kind,id}` | delayed to `first_quote_expected` | if zero quotes: alert branch/owner, suggest widen/extend; `jobId=nq_{kind}_{id}` |
| `rate-not-updated` | `{enquiryId}` | delayed to `rate_due_at` | if `rate_sent_at IS NULL` -> status `RATE_NOT_UPDATED`, alert marketing owner + manager, counts under loss reason; `jobId=rnu_{enquiryId}_v{version}` |
| `placement-confirm-due` | `{placementId}` | delayed to `reporting_at - setting` | alerts when allocations not confirmed before reporting time |
| `placement-deadline-missed` | `{placementId}` | delayed to `deadline_at` | placement stays open, turns red, escalates as `FAILED_PLACEMENT`; never auto-closed |
| `email-sla-due` | `{threadId, level}` | delayed to `sla_due_at` | reminder then escalation via same chain |
| `promise-due` | `{promiseId}` | delayed to promise `due_at - 15 min` | reminds owner; marks `MISSED` at due |
| `followup-due` | `{followUpId}` | delayed | calendar reminders |
| `sweep` | `{}` | sched every 10 min (+ nightly full at 03:00) | recreate missing timers (section 4.6) |
| `expire-quote-tokens` | `{}` | sched hourly | expires unused links/tokens; sets quotes `EXPIRED` when the requirement is closed/cancelled; applies `quotes.late_policy` (`ACCEPT_FLAG` default, `REJECT`, `ACCEPT_UNTIL_SELECTED`) |
| `enquiry-expire` | `{enquiryId}` | delayed to quote deadline + grace (default 2 h) | `POSTED -> EXPIRED` when no quote and no action; owner alerted (never silent) |
| `blacklist-effective` | `{entryId}` | delayed to `effective_from` / `until` | `APPROVED_SCHEDULED -> ACTIVE`; `ACTIVE -> EXPIRED` at suspension end |
| `vendor-inactivity` | `{}` | sched daily 04:00 | flags vendors without activity > `vendors.inactiveDays` (default 180) -> status `INACTIVE` suggestion + approval request |

### 3.5 webhooks

| Job | Payload | Notes |
|---|---|---|
| `process-whatsapp` | `{webhookEventId}` | splits into inbound messages (-> `wa_conversations/wa_messages`, link vendor by phone, set `last_inbound_at`, create WA_REPLY task, AI extract-rate enqueue if text looks like a rate), statuses (update `messages`, cost from `pricing`), template status, quality updates; `jobId=whk_{eventId}` |
| `process-flow-response` | `{webhookEventId}` | creates quote from Flow submission (idempotent via `quotes.client_request_id = flow token + msg id`) |
| `process-msg91` | `{webhookEventId}` | SMS DLR |
| `download-wa-media` | `{waMessageId, mediaId}` | fetch media (token-auth'd Graph URL) -> storage -> `file_objects` |

### 3.6 email-sync

| Job | Payload | Schedule | Notes |
|---|---|---|---|
| `poll-mailbox` | `{accountId}` | sched every 90 s per active account (scheduler id `poll_{accountId}`) | incremental by `sync_cursor` (last message id/received time); creates `email_messages`, builds thread by Message-ID/In-Reply-To/References (fallback normalised subject + participants within 7 days), downloads attachments, enqueues `ai.triage-email` if `ai_consent`, creates reply task + SLA timer for inbound client mail, updates `last_sync_at`. Backoff on 429; token refresh on 401 |
| `process-message` | `{emailMessageId}` | after poll | rules assign owner (account owner / client account owner / branch) |
| `send-reply` | `{emailMessageId}` | user "Send" | Zoho send API (or SMTP fallback), sets Sent folder; `jobId=send_{emailMessageId}`; marks thread `REPLIED`, sets `first_responded_at` |
| `refresh-oauth` | `{accountId}` | sched every 45 min | refresh token before expiry |
| `daily-digest` | `{employeeId}` | sched 08:30 IST per manager | unanswered, promises due, top clients waiting (-> `reports`) |

### 3.7 ai

| Job | Payload | Notes |
|---|---|---|
| `triage-email` | `{emailMessageId}` | sets `ai_category`, urgency, client match, extracted lines; stored on thread (`summary`/draft enquiry JSON on thread metadata); nothing auto-created |
| `extract-rate` | `{waMessageId}` | writes `wa_messages.ai_extract`; UI offers "Create quote?" |
| `draft-reply`, `summarise`, `translate` | `{threadId|text, language, userId}` | normally synchronous via API; async variant for long threads |
| `detect-promises` | `{emailMessageId}` | outgoing mail -> `email_promises` + `FollowUp` + `promise-due` job |
| `insights` | `{scope}` | nightly 05:00 daily briefing materialisation; `rate.anomaly` runs synchronously on quote write |
| `vendor-suggest` | `{placementId}` | on demand |

All `ai` jobs: pass `AiService.run(feature,...)` (masking, budget, logging, fallback). `AI_BUDGET_EXHAUSTED` -> job completes with `{skipped:true}` (no retry); the UI shows "AI busy - please do it manually".

### 3.8 imports / reports / analytics / integration / maintenance

| Queue.Job | Payload | Schedule / trigger | Notes |
|---|---|---|---|
| `imports.validate` | `{batchId}` | upload | exceljs stream read, per-row DTO validation, duplicate check, writes counts + error file; no data committed |
| `imports.commit` | `{batchId}` | approve | single transaction (chunked savepoints), all-or-nothing; `jobId=impc_{batchId}` |
| `reports.export-file` | `{exportId}` | `POST /exports` | exceljs/pdfmake streaming to storage; emits `export.ready` |
| `reports.scheduled-report` | `{scheduleId}` | cron from `report_schedules` (job scheduler per schedule) | |
| `reports.daily-summary` | `{scope}` | sched 08:00 IST | MD/Directors/managers digest via WhatsApp/email/push |
| `analytics.refresh-aggregates` | `{from?,to?}` | sched every 15 min (today) | idempotent upserts into `agg_daily_*` |
| `analytics.refresh-mat-views` | `{}` | sched nightly 02:30 IST (D-84) | `REFRESH MATERIALIZED VIEW CONCURRENTLY` both MVs; skip if previous still running (`jobId=mv_refresh`) |
| `analytics.rebuild` | `{from,to}` | nightly 02:30 (last 3 days) + manual | |
| `analytics.nightly-scorecards` | `{}` | sched 03:30 | vendor/branch/employee scorecards for DAY/WEEK/MONTH |
| `integration.distance-fetch` | `{routeId}` | route create/edit | Google Distance Matrix, caches in `routes.distance_km`; quota guard |
| `integration.legacy-sync` | `{entity,mode}` | sched (API: every 15 min; FILE: on drop + 5 min poll of inbox folder) | writes `legacy_sync_logs` |
| `integration.legacy-token-reconcile` | `{}` | nightly | expire/revoke tokens of cancelled placements |
| `maintenance.create-partitions` | `{}` | sched monthly 25th 01:00 | creates next 3 months for `rate_history`, `audit_log` |
| `maintenance.purge-expired` | `{}` | nightly 03:15 | idempotency keys, OTP, tokens, old signed URLs |
| `maintenance.backup-status` | `{}` | daily 07:00 | reads `/data/backups/status.json` written by cron; alerts failures, weekly "all good" |
| `maintenance.templates-sync` | `{}` | sched hourly | pull Meta template status |
| `maintenance.health-digest` | `{}` | daily 08:00 | admin digest: WA failure rate, AI budget, email lag, overdue timers |

## 4. Timer and escalation algorithm

### 4.1 Concepts

| Term | Meaning |
|---|---|
| Task | `tasks` row owned by an `assignee` (+ optional `backup`), with `ack_due_at`, `due_at`, `policy` (snapshot of the escalation ladder at creation), `escalation_level`, `timer_version`. |
| Clock | Working-time-aware duration. Placement ack/quote timers default **wall-clock 24x7** (`timers.placement.respectWorkingHours=false`); enquiry/email/rate-to-client timers default **working-hours** (`true`). Both configurable per task type x priority. |
| Working hours | `branch_working_hours` (per weekday, local time of `branches.timezone`) minus `holidays` (company -> zone -> branch precedence union). A day with `is_off` or holiday has zero capacity. |
| Ladder | Ordered list of escalation levels from the policy: `[{level, afterMin, targetRank}]`. |

Default ladder (aligned with `docs/product/04-business-rules-and-states.md` section 3; settings key `timers.escalation.<taskType>.<priority>`; all values configurable, working-hours defaults 09:30-18:30 Mon-Sat are Assumed until Q-09/Q-12 are answered):

| `escalation_level` | Placement (task created at T) | Immediate enquiry / email (stretched) | Large / contract enquiry (stretched) | Notified | Effect |
|---|---|---|---|---|---|
| 0 (reminder) | T+10 min | 25 % of ack window (30 min -> 7.5 min) | 25 % of 4 h | assignee + backup | task reminder (push/desktop/WhatsApp), `escalations` row level 0 |
| 1 | T+20 min | 50 % | 50 % | Branch Manager | `escalation_level=1` |
| 2 | T+30 min | 75 % | 75 % | Regional Manager | branch shows red |
| 3 | T+40 min | 100 % of ack window | 100 % | Zonal Head | |
| 4 (critical) | at quote/placement **deadline** | at quote deadline | at quote deadline | GM / VP | `overdue=true`, never auto-closed; MD/Directors see it on dashboards and the daily summary; admin may append levels 5-6 (Directors, MD) to the ladder |

Rules: the same ladder runs when a vehicle fails after marketing ordered it (`FAILED_PLACEMENT`). `URGENT` halves and `CRITICAL` quarters the acknowledgement and first-quote timers (Assumed). Offsets are measured from task creation; paused time is excluded. `escalation_level` only increases and is mirrored into `task_escalations.level`. The product doc is the source of truth for names and values; keep this table in sync with it.

### 4.2 Working-time arithmetic

```ts
// libs/timers/working-time.ts (date-fns-tz; no hand-rolled tz math)
function addWorkingMinutes(start: Date, minutes: number, cal: BranchCalendar): Date {
  // cal: { tz, hoursByWeekday: {open,close}|null[7], holidays: Set<'YYYY-MM-DD'> }
  let cursor = start, remaining = minutes;
  while (remaining > 0) {
    const local = toZonedTime(cursor, cal.tz);
    const day = cal.windowFor(local);              // null if off/holiday
    if (!day) { cursor = startOfNextDay(local, cal.tz); continue; }
    const [open, close] = [atLocal(local, day.open), atLocal(local, day.close)];
    if (cursor < open) cursor = open;
    if (cursor >= close) { cursor = startOfNextDay(local, cal.tz); continue; }
    const room = differenceInMinutes(close, cursor);
    const use = Math.min(room, remaining);
    cursor = addMinutes(cursor, use); remaining -= use;
    if (remaining > 0) cursor = startOfNextDay(local, cal.tz);
  }
  return cursor;                                    // Date (UTC instant)
}
function workingMinutesBetween(a: Date, b: Date, cal): number { /* symmetric, used for SLA reports and paused-time exclusion */ }
```

Wall-clock timers use `addMinutes`. Guard: max 60 days of iteration, else `BranchCalendarMisconfigured` alert (a branch with no working days).

### 4.3 Creating a task and scheduling the ladder

```
createTask(input):                              // in the business transaction
  policy   = resolvePolicy(type, priority, branch)       // from settings; snapshot into task.policy
  ackDueAt = clock(policy).add(createdAt, policy.ackMin)
  INSERT task(status=OPEN, overdue=false, escalation_level=0, timer_version=1, ack_due_at, due_at, policy)
  INSERT outbox(topic='task.created', {taskId, timerVersion:1})
on outbox 'task.created' (dispatcher) -> timers.scheduleLadder(taskId):
  for level in policy.levels: 
     fireAt = clock(policy).add(ackDueAt, level.afterMin)
     queue.add('escalate', {taskId, level, timerVersion}, {jobId: esc_{id}_{level}_v{n}, delay: fireAt-now})
  queue.add('task-ack-due', {...}, {jobId: ack_{id}_v{n}, delay: ackDueAt-now})
```

Only the **next** level need exist in Redis; scheduling the whole ladder up front is chosen because the sweeper can then verify completeness with a few `getJob` calls and a Redis loss only requires the sweeper to recreate by policy. Memory cost is negligible (< 10 jobs per task).

### 4.4 Escalation processor

```
escalate(taskId, level, timerVersion):
  task = load(taskId)
  if !task or task.timer_version != timerVersion: return                  // stale job
  if task.status in (COMPLETED, CANCELLED, PAUSED): return       # ACKNOWLEDGED stops only the acknowledgement levels (policy flag)
  // PAUSED: the pause handler already removed pending jobs; defensive exit
  if level <= task.escalation_level: return                                  // already fired
  chain = resolveChain(task)                                             // section 4.5
  target = chain.targetForLevel(level)       // may differ from policy rank when levels are skipped
  fired = INSERT task_escalations(task_id, level, ...) ON CONFLICT (task_id, level) DO NOTHING RETURNING id
  if !fired: return                                                        // another worker did it
  UPDATE tasks SET escalation_level = level, overdue = (level >= 4 OR due_at < now()) WHERE id=? AND escalation_level < level
  recipients = {target} ∪ (notifyCc: previous levels' people if policy.ccPrevious)
  for r in recipients: createMessage(channels=[PUSH, WHATSAPP, DESKTOP], idem="esc_{taskId}_{level}_{r.id}", template='ESCALATION_L{level}')
  INSERT task_events(ESCALATED event), emit socket 'task.escalated' to user:{target}, branch:{task.branch}, scope rooms
  audit_log(system actor)
```

* Acknowledge (`POST /tasks/{id}/acknowledge`): in one transaction set `acknowledged_at/by`, `status=ACKNOWLEDGED`, bump `timer_version` only if the policy keeps a **completion** ladder (type `QUOTE_COLLECTION` after ack uses `due_at` ladder); then `queue.remove` of `esc_*` jobs that belong to the ack ladder (`getJob` by deterministic id) and schedule the completion ladder with the new version. A job that slips through is harmless because it re-reads state (stale `timer_version`).
* Complete/cancel: bump `timer_version`, remove known job ids, set `completed_at`.
* Pause: record `paused_at`, remove pending jobs, bump version. Resume: `paused_total_sec += now - paused_at`; recompute remaining time of each level = `max(0, original fireAt - pausedAt)` re-added to now through the clock; reschedule with the new version.
* Reassign: `escalation_level` is **not** reset (it never decreases); the new owner is notified, the ladder continues from the current level, new `assignee/backup`, old escalation rows kept; ladder rescheduled with version bump; history keeps previous owners (`task_events`).

### 4.5 Chain resolution and skipped levels

```
resolveChain(task) -> Chain:
  people = []
  people += task.assignee            # level 0 target
  people += task.backup (if set)     # level 1 target
  e = task.assignee
  seen = {assignee.id, backup?.id}
  while e.manager and hops < 12:
      e = e.manager
      push candidate e
  # geographic fallback when manager links are missing/vacant:
  fallbacks = [branch.managerEmployee, region.managerEmployee, zone.headEmployee, company heads by rank]
  candidates = unique(people ++ walk(manager chain) ++ fallbacks) ordered by designation.level.rank DESC (staff->MD)

  eligible(c):
     c.status in (ACTIVE)                                    # EXITED/INACTIVE => vacant => skip
     and verticalLevel(c.vertical, c.designation.level).is_enabled   # R-43 switched-off level => skip
     and c.id not in seen
  # leave handling:
  resolve(c): if c.status == ON_LEAVE or has active Delegation(now): return active delegate (if eligible) else null
  for each ladder level L with targetRank R:
      candidate = first eligible resolved person with rank == R in the ordered list,
                  else the next-higher eligible rank (skipped level)   # "skipped vacant levels"
      record skipped = ranks between that were skipped (stored in task_escalations.skipped_levels)
      avoid duplicates: if candidate already notified at a lower level, advance to next higher unnotified person
  return Chain
```

Rules: (1) A level is skipped when it is switched off for the person's vertical or no active employee holds it in the chain; (2) an `ON_LEAVE` person is replaced by an active delegation, else their standing `delegate_id`, else skipped; (3) the same person is never notified twice for one task; (4) Marketing tasks follow the marketing chain (marketing exec -> Directors/head office until VP-RM levels are switched on); (5) if the chain is exhausted, the last level re-notifies the highest eligible person once and raises an admin alert (`ESCALATION_CHAIN_EXHAUSTED`).

```mermaid
sequenceDiagram
  participant API
  participant OB as Outbox dispatcher
  participant TQ as timers queue
  participant W as Worker
  participant DB
  participant MQ as messaging queue
  API->>DB: INSERT task + outbox(task.created)
  OB->>TQ: add ack_due + escalate L1..Ln (delayed, deterministic ids)
  Note over TQ: time passes
  TQ->>W: escalate(task, L2, v1)
  W->>DB: load task, resolveChain, INSERT escalation (ON CONFLICT DO NOTHING)
  W->>MQ: messages for target (idem key)
  W->>DB: task_events, escalation_level=2
  API->>DB: POST acknowledge (timer_version++)
  API->>TQ: remove esc_* ids (best effort)
  TQ->>W: escalate(task, L3, v1)
  W->>DB: stale version -> exit
```

### 4.6 Sweeper (Redis-loss safety)

`timers.sweep` every 10 minutes (and a full pass at 03:00):

1. `SELECT id, timer_version, policy, ack_due_at, escalation_level FROM tasks WHERE status IN ('OPEN','ACKNOWLEDGED') AND completed_at IS NULL` (indexed `status, due_at`).
2. For each task and each ladder level `> escalation_level` whose `fireAt` is in the future (or overdue and no escalation row): `queue.getJob(esc_{id}_{level}_v{n})`; if missing -> re-add (overdue ones with `delay: 0`, so a Redis flush results in immediate catch-up).
3. Same for `quote-deadline`, `rate-not-updated`, `placement-*`, `email-sla-due` against their source rows (`enquiries.status IN (...)`, etc.).
4. Emit `sweep_recreated_total{type}`; if > 0 raise a Sentry warning (Redis data loss indicator).

Redis persistence: AOF `appendfsync everysec`, `maxmemory-policy noeviction` (queues must not be evicted); separate logical DB index for cache (db 1) with its own eviction handled by cache-manager TTLs (doc 12).

### 4.7 Rate-not-updated, deadlines, reminders

* Enquiry post: schedule `quote-deadline` and `no-quote-nudge` (first quote expected). **`rate-not-updated` is scheduled when the first quote arrives** (enquiry `POSTED -> QUOTING`): `rate_due_at = first_quote_at + limit` (default 4 h immediate enquiry, 24 h large/contract, working time). `POST /enquiries/{id}/rate-sent` (status `RATE_SENT_TO_CLIENT`) removes the pending job and bumps `version`. The job only acts if the enquiry is `QUOTING` or `UNDER_EVALUATION` and `rate_sent_at IS NULL`; late marking is still allowed from `RATE_NOT_UPDATED`.
* Placement post: schedule `quote-deadline`, `placement-deadline-missed`, `placement-confirm-due`.
* Vendor reminders: `reminder` jobs at 50% and 90% of the quote window to recipients without a quote (cap per vendor per day, skipping vendors who already quoted/declined and those with `wa_opt_out_at`).
* Editing deadlines (`extend-deadline`) bumps `version` and re-adds jobs with new ids; old jobs exit on version check.

## 5. Matching algorithm

Service `MatchingService.distribute(kind, id)` in the `matching` queue. Pure function `computeRecipients(input, repo)` is unit-testable; side effects (rows, outbox) are applied after.

```
input: requirement { kind, id, type (SINGLE|MULTIPLE|RFQ|CONTRACT|PLACEMENT), duration, priority,
                     lines[{routeId, vehicleTypeId, qty}], branchId }
settings: matching.maxVendorRecipients (50), matching.ownFleetFirst (true), matching.includeReturnRoute (true),
          matching.regionFallback (true), matching.preferApprovedFirst (true), push.firstForAppUsers (true)

computeRecipients(req):
  # 1. Type gate (R-06..R-09)
  brokersAllowed = req.kind == PLACEMENT or (req.type in (SINGLE, MULTIPLE) and req.duration == IMMEDIATE)
  if req.type in (RFQ, CONTRACT) or not brokersAllowed: brokerList = []          # server-enforced

  result = { vendors: [], branches: [], employees: [], ownFleet: [], warnings: [] }

  # 2. Internal recipients
  branches  = { req.branch (origin branch) }
  branches += branchesCovering(originLocation, role=SERVICE)
  branches += branchesCovering(destLocation,  role=SERVICE)
  branches += branchesCovering(originLocation|destLocation, role=RETURN_HUB)      # return-vehicle branches
  if req.type in (RFQ, CONTRACT): branches += RMs and Zonal Heads of those branches         # R-07 / contract rule
  employees += BranchManagers(branches) + assigned operations executive + (RM if URGENT/CRITICAL)
  
  # 3. Own fleet first (R-47)
  if settings.ownFleetFirst and req.kind == PLACEMENT:
      cands = vehicles WHERE is_own_fleet AND status=AVAILABLE AND vehicle_type = req.vehicleType
              AND (home_branch in branches OR current_location near origin)         # near = same location / coverage region
              AND NOT blacklisted(vehicle) AND driver available
      result.ownFleet = rank(cands by distance, then idle time)                      # offered as a TASK to the executive; vendors are still contacted in parallel

  # 4. Vendor candidates (only if brokersAllowed)
  routeIds      = { line.routeId } ∪ ({ route.returnRouteId } if includeReturnRoute)
  originRegions = regionsOf(origin) ; destRegions = regionsOf(destination)      # regionsOf(loc) = regions of branches that cover loc
  rows = SELECT vr.*, v.* FROM vendor_routes vr JOIN vendors v
         WHERE vr.is_active AND v.status = 'ACTIVE' AND v.is_active AND v.deleted_at IS NULL
           AND ( vr.route_id IN routeIds
                 OR (vr.origin_region_id IN originRegions OR vr.dest_region_id IN destRegions
                     OR (vr.origin_region_id IN destRegions AND vr.dest_region_id IN originRegions)) )   # both ends + return direction
           AND (vr.vehicle_type_ids = '{}' OR line.vehicleTypeId = ANY(vr.vehicle_type_ids))
  # owners linked under matched brokers are reachable too; owners can also match directly
  owners  = owner_broker_links(active) where broker in rows.vendor  -> add as candidates tagged via='BROKER_LINK' (only if owner has routes OR setting matching.includeLinkedOwners)
  candidates = dedupe by vendor_id keeping the strongest match reason
                 (exact route > return route > origin region > destination region > broker link)

  # 5. Filters
  drop if blacklist(vendor) or blacklist(owner) active;          drop if vendor/contact opted out (wa_opt_out_at) and no app;
  drop if no reachable contact (no WhatsApp number and appStatus != ACTIVE);
  drop if vendor already a recipient of this requirement (idempotent rerun);
  drop if over reminder/day cap

  # 6. Order (R-15 approved list first)
  score(c) = 1000*isApprovedForBranch(c, req.branch)   # vr.approved_branch_id == req.branch or null+preferred
           +  500*c.vr.is_preferred
           +  matchStrength(c) * 100                    # route=5, return=4, origin=3, dest=2, link=1
           +   v.score                                  # 0..100 scorecard (response, win, reliability)
           +   recencyBonus(v.last_activity_at)         # inactive vendors sink
  sort desc; take first settings.maxVendorRecipients; if truncated: warnings += 'RECIPIENT_LIMIT'
  if empty: warnings += 'NO_VENDOR_MATCH' and suggest widening (regionFallback=false->true) ; alert branch

  # 7. Channel plan (cost control)
  for each vendor: channel = PUSH if appStatus==ACTIVE and settings.pushFirst and priority != CRITICAL
                   else WHATSAPP (template REQ_NEW_{PLACEMENT|ENQUIRY}_{lang});  PUSH + WHATSAPP for CRITICAL
  return result
```

Persistence step (one transaction): upsert `requirement_recipients` (`match_trace` stores rule + score), create `messages` rows (idempotency key `req_{id}_v{version}_{vendorId}_{template}`), write outbox `matching.completed`; then the dispatcher enqueues `messaging.send` per message. Edit after posting re-runs matching with `reason=EDIT`: existing recipients get an "updated requirement" message; new matches get the full message; removed ones are left untouched. WhatsApp quality guard: if `phone_number_quality = RED`, throttle bulk sends to 10/s and alert admin.

Unit-test matrix (Jest): contract never reaches brokers; return-route vendor included; both-end regions; blacklisted owner excludes vehicles/vendors; preferred ordering; limit truncation; idempotent rerun adds zero rows; broker + owner dedupe.

## 6. Sequence: posting a placement end to end

```mermaid
sequenceDiagram
  participant U as Marketing user
  participant API
  participant DB
  participant OB as Outbox
  participant MQ as matching/messaging/timers
  participant V as Vendor (WhatsApp/app)
  U->>API: POST /placements (postNow)
  API->>DB: tx: placement, task(s), outbox(placement.posted)
  API-->>U: 201 (<2 s)
  OB->>MQ: matching.distribute-requirement
  MQ->>DB: recipients + messages (idempotent)
  MQ->>V: WhatsApp template / FCM push (<10 s)
  OB->>MQ: timers.scheduleLadder, quote-deadline, nudges
  V->>API: POST /quotes (app/link/Flow)
  API->>DB: quote + benchmark + audit
  API-->>U: socket quote.created (<5 s)
```
