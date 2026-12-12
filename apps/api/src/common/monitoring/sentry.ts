import * as Sentry from '@sentry/nestjs';
import { Worker } from 'bullmq';
import { isClientError, scrubBreadcrumb, scrubEvent } from './scrub';

export interface SentryEnv {
  SENTRY_DSN?: string;
  SENTRY_TRACES_SAMPLE_RATE?: string;
  APP_ENV?: string;
  GIT_SHA?: string;
}

let enabled = false;

/** Whether Sentry was initialised (DSN set). With no DSN nothing is sent and nothing touches the network. */
export function sentryEnabled(): boolean {
  return enabled;
}

/** Builds the SDK options, or null when the DSN is empty (monitoring off). */
export function buildSentryOptions(env: SentryEnv): Sentry.NodeOptions | null {
  const dsn = env.SENTRY_DSN?.trim();
  if (!dsn) return null;
  const rate = Number(env.SENTRY_TRACES_SAMPLE_RATE);
  return {
    dsn,
    environment: env.APP_ENV || 'local',
    release: env.GIT_SHA && env.GIT_SHA !== 'dev' ? env.GIT_SHA : undefined,
    sendDefaultPii: false,
    tracesSampleRate: Number.isFinite(rate) ? Math.min(Math.max(rate, 0), 1) : 0,
    beforeSend: (event, hint) => scrubEvent(event, hint),
    beforeBreadcrumb: (b) => scrubBreadcrumb(b),
  };
}

/** Called once, before anything else is imported (see instrument.ts). Returns true when monitoring is on. */
export function initSentry(env: SentryEnv): boolean {
  const options = buildSentryOptions(env);
  if (!options) {
    enabled = false;
    return false;
  }
  Sentry.init(options);
  enabled = true;
  hookBullmqFailures();
  return true;
}

/** Reports a 5xx / unhandled error. 4xx HttpExceptions are never sent. */
export function captureServerError(exception: unknown, context?: Record<string, string>): void {
  if (!enabled || isClientError(exception)) return;
  Sentry.withScope((scope) => {
    for (const [k, v] of Object.entries(context ?? {})) scope.setTag(k, v);
    Sentry.captureException(exception);
  });
}

/** Reports a BullMQ job that failed for good (all attempts used). */
export function captureJobFailure(
  queue: string,
  job:
    { id?: string; name?: string; attemptsMade?: number; opts?: { attempts?: number } } | undefined,
  err: unknown,
): void {
  if (!enabled) return;
  const max = job?.opts?.attempts ?? 1;
  if ((job?.attemptsMade ?? max) < max) return; // will be retried
  Sentry.withScope((scope) => {
    scope.setTag('queue', queue);
    scope.setTag('job', job?.name ?? 'unknown');
    scope.setContext('job', { id: job?.id, attemptsMade: job?.attemptsMade });
    Sentry.captureException(err);
  });
}

/** One central hook so every BullMQ worker (current and future) reports final failures without per-worker code. */
function hookBullmqFailures(): void {
  const proto = Worker.prototype as unknown as {
    emit: (...a: unknown[]) => boolean;
    __sentry?: boolean;
  };
  if (proto.__sentry) return;
  proto.__sentry = true;
  const original = proto.emit;
  proto.emit = function (this: Worker, event: unknown, ...args: unknown[]): boolean {
    if (event === 'failed') {
      try {
        captureJobFailure(this.name, args[0] as never, args[1]);
      } catch {
        /* monitoring must never break job handling */
      }
    }
    return original.call(this, event, ...args);
  };
}

/** Test helper. */
export function resetSentryForTests(): void {
  enabled = false;
}
