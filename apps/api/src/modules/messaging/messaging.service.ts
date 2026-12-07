import { InjectQueue } from '@nestjs/bullmq';
import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { Prisma } from '@prisma/client';
import { Queue, UnrecoverableError } from 'bullmq';
import { PrismaService } from '../../common/prisma/prisma.service';
import type { Env } from '../../config/env.schema';
import { AppException } from '../../common/exceptions/app.exception';
import { hasConsent } from '../supply/domain/consent';
import { resolveTemplateCode } from '../whatsapp/domain/template-render';
import {
  EnqueueMessageInput,
  EnqueueResult,
  MESSAGING_QUEUE,
  MessageChannel,
  ProviderError,
  ProviderMessage,
  SEND_JOB,
} from './messaging.types';
import { ProviderRegistry } from './providers/provider.registry';

/** Opted out and not opted back in since (a free-form session reply is allowed to a contact who never opted in). */
const hasOptedOut = (c: { waOptInAt: Date | null; waOptOutAt: Date | null }): boolean =>
  c.waOptOutAt !== null &&
  (c.waOptInAt === null || c.waOptOutAt.getTime() >= c.waOptInAt.getTime());

/** A staff reply typed inside the 24 h window (inbox): user-initiated, so it needs "not opted out", not opt-in. */
const isSessionText = (payload: unknown): boolean =>
  !!payload && typeof (payload as Record<string, unknown>)['sessionText'] === 'string';

/** Longest a finished send waits for others to share its status UPDATE. */
const SENT_FLUSH_MS = 10;

export type SendGuard = (m: {
  id: string;
  channel: MessageChannel;
  payload: Record<string, unknown>;
}) => Promise<string | null>;

export type DeliverOutcome = 'SENT' | 'SKIPPED' | 'SUPPRESSED' | 'FAILED';

const NEEDS_CONSENT: ReadonlySet<MessageChannel> = new Set(['WHATSAPP', 'SMS']);

/**
 * Messaging queue front door (ATOL-321). `enqueue` writes the `messages` row (the log of record) and a BullMQ job
 * `msg_{messageId}`; the worker calls `deliver`. Idempotent on `idempotencyKey`; WhatsApp / SMS to a vendor contact
 * without consent is recorded as SUPPRESSED and never sent.
 */
@Injectable()
export class MessagingService {
  private readonly logger = new Logger(MessagingService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly config: ConfigService<Env, true>,
    private readonly providers: ProviderRegistry,
    @InjectQueue(MESSAGING_QUEUE) private readonly queue: Queue,
  ) {
    // Without a listener a Redis problem becomes an unhandled 'error' event; messages stay QUEUED instead.
    this.queue.on('error', (err) => this.logger.warn(`messaging queue error: ${err.message}`));
  }

  private readonly failureHooks: ((messageId: string) => Promise<void>)[] = [];

  /** Called once when a message ends FAILED after its last attempt (the SMS and push fallbacks register here). */
  onFinalFailure(fn: (messageId: string) => Promise<void>): void {
    this.failureHooks.push(fn);
  }

  private readonly sendGuards: SendGuard[] = [];

  /**
   * Called just before a QUEUED message is handed to its provider. A guard returns an error code to hold the message
   * (it is recorded SUPPRESSED with that code and never sent), or null to let it go. The push follow-up uses this to
   * drop a delayed WhatsApp copy whose push was seen or whose requirement closed.
   */
  onBeforeSend(fn: SendGuard): void {
    this.sendGuards.push(fn);
  }

  /** Records a still-QUEUED message as SUPPRESSED (with `code`) and drops its job. Returns false when it already left. */
  async cancelQueued(messageId: string, code: string): Promise<boolean> {
    const r = await this.prisma.message.updateMany({
      where: { id: messageId, status: 'QUEUED' },
      data: { status: 'SUPPRESSED', errorCode: code.slice(0, 40) },
    });
    if (r.count)
      await this.queue
        .getJob(`msg_${messageId}`)
        .then((j) => j?.remove())
        .catch(() => undefined); // an active job simply finds the row no longer QUEUED
    return r.count > 0;
  }

  /** Makes a delayed message due now (its delay was only a courtesy wait). No-op when it is not delayed. */
  async sendNow(messageId: string): Promise<void> {
    await this.queue
      .getJob(`msg_${messageId}`)
      .then(async (j) => {
        if (j && (await j.isDelayed())) await j.promote();
      })
      .catch((e: unknown) => this.logger.warn(`could not promote ${messageId}: ${String(e)}`));
  }

  get maxAttempts(): number {
    return this.config.get('MESSAGING_MAX_ATTEMPTS', { infer: true });
  }

  async enqueue(input: EnqueueMessageInput): Promise<EnqueueResult> {
    const existing = await this.prisma.message.findUnique({
      where: { idempotencyKey: input.idempotencyKey },
      select: { id: true, status: true },
    });
    if (existing) {
      if (existing.status === 'QUEUED')
        await this.addJob(existing.id, input.delayMs, undefined, input.priority);
      return { messageId: existing.id, status: existing.status, duplicate: true };
    }
    const { address, language, contactConsent, contactOptedOut, branchId } =
      await this.resolveRecipient(input);
    const template = input.templateCode
      ? await this.prisma.messageTemplate.findFirst({
          where: { code: resolveTemplateCode(input.templateCode), language, isActive: true },
          select: { id: true },
        })
      : null;
    const session = isSessionText(input.payload) || input.channel === 'SMS';
    const suppressed =
      NEEDS_CONSENT.has(input.channel) &&
      (session ? contactOptedOut === true : contactConsent === false);
    const payload = {
      ...(input.payload ?? {}),
      ...(input.templateCode ? { templateCode: input.templateCode } : {}),
    };
    let row: { id: string; status: EnqueueResult['status'] };
    try {
      row = await this.prisma.message.create({
        data: {
          channel: input.channel,
          templateId: template?.id,
          recipientVendorContactId: input.recipient.vendorContactId,
          recipientEmployeeId: input.recipient.employeeId,
          recipientAddress: address,
          language,
          entityType: input.entityType,
          entityId: input.entityId,
          branchId,
          payload: payload as Prisma.InputJsonValue,
          idempotencyKey: input.idempotencyKey,
          createdBy: input.createdBy,
          ...(suppressed ? { status: 'SUPPRESSED', errorCode: 'NO_CONSENT' } : {}),
        },
        select: { id: true, status: true },
      });
    } catch (e) {
      if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
        const again = await this.prisma.message.findUniqueOrThrow({
          where: { idempotencyKey: input.idempotencyKey },
          select: { id: true, status: true },
        });
        return { messageId: again.id, status: again.status, duplicate: true };
      }
      throw e;
    }
    if (!suppressed) await this.addJob(row.id, input.delayMs, undefined, input.priority);
    return { messageId: row.id, status: row.status, duplicate: false };
  }

  /** Puts a FAILED message back in the queue (manual retry from the delivery log). */
  async retry(messageId: string): Promise<void> {
    const r = await this.prisma.message.updateMany({
      where: { id: messageId, status: 'FAILED' },
      data: { status: 'QUEUED', failedAt: null, error: null, errorCode: null, attempts: 0 },
    });
    if (r.count) await this.addJob(messageId, undefined, `r${Date.now()}`);
  }

  private jobOptions(messageId: string, delayMs?: number, tag?: string, priority?: number) {
    return {
      jobId: tag ? `msg_${messageId}_${tag}` : `msg_${messageId}`,
      delay: delayMs,
      ...(priority ? { priority } : {}),
      attempts: this.maxAttempts,
      backoff: {
        type: 'exponential' as const,
        delay: this.config.get('MESSAGING_BACKOFF_MS', { infer: true }),
        jitter: 0.2,
      },
      removeOnComplete: { age: 3600, count: 1000 },
      removeOnFail: { age: 14 * 86_400, count: 5000 },
    };
  }

  /** Redis down must not lose the message: the row stays QUEUED (a sweeper / retry endpoint can re-add it). */
  private async addJob(
    messageId: string,
    delayMs?: number,
    tag?: string,
    priority?: number,
  ): Promise<void> {
    try {
      await this.queue.add(
        SEND_JOB,
        { messageId },
        this.jobOptions(messageId, delayMs, tag, priority),
      );
    } catch (e) {
      this.logger.error(`Could not queue message ${messageId}: ${(e as Error).message}`);
    }
  }

  /** Same as `addJob` for many messages: one round trip to Redis (ATOL-702). */
  private async addJobs(
    jobs: { messageId: string; delayMs?: number; priority?: number }[],
  ): Promise<void> {
    if (!jobs.length) return;
    try {
      await this.queue.addBulk(
        jobs.map((j) => ({
          name: SEND_JOB,
          data: { messageId: j.messageId },
          opts: this.jobOptions(j.messageId, j.delayMs, undefined, j.priority),
        })),
      );
    } catch (e) {
      this.logger.error(`Could not queue ${jobs.length} message(s): ${(e as Error).message}`);
    }
  }

  /**
   * Bulk form of `enqueue` for one requirement fan-out (ATOL-702, D-LT-1): the same rules and the same rows, but the
   * duplicate check, recipient lookups and template lookups are one query each, the rows are one INSERT and the jobs
   * one `addBulk`. Returns one entry per input in the same order; `null` marks an input that could not be resolved
   * (unknown contact, no address), which is logged and never stops the others.
   */
  async enqueueMany(inputs: EnqueueMessageInput[]): Promise<(EnqueueResult | null)[]> {
    const results: (EnqueueResult | null)[] = inputs.map(() => null);
    if (!inputs.length) return results;

    // a key repeated inside the batch is created once; the repeats get the same result
    const firstOf = new Map<string, number>();
    inputs.forEach((i, ix) => {
      if (!firstOf.has(i.idempotencyKey)) firstOf.set(i.idempotencyKey, ix);
    });
    const existing = await this.prisma.message.findMany({
      where: { idempotencyKey: { in: [...firstOf.keys()] } },
      select: { id: true, status: true, idempotencyKey: true },
    });
    const known = new Map(existing.map((m) => [m.idempotencyKey, m]));
    const jobs: { messageId: string; delayMs?: number; priority?: number }[] = [];
    const todo: number[] = [];
    for (const [key, ix] of firstOf) {
      const m = known.get(key);
      if (!m) {
        todo.push(ix);
        continue;
      }
      results[ix] = { messageId: m.id, status: m.status, duplicate: true };
      if (m.status === 'QUEUED')
        jobs.push({
          messageId: m.id,
          delayMs: inputs[ix]?.delayMs,
          priority: inputs[ix]?.priority,
        });
    }

    if (todo.length) {
      const resolved = await this.resolveMany(todo.map((ix) => inputs[ix] as EnqueueMessageInput));
      const rows: Prisma.MessageCreateManyInput[] = [];
      const rowOf: { ix: number; suppressed: boolean }[] = [];
      todo.forEach((ix, n) => {
        const input = inputs[ix] as EnqueueMessageInput;
        const r = resolved[n];
        if (!r) return;
        const session = isSessionText(input.payload) || input.channel === 'SMS';
        const suppressed =
          NEEDS_CONSENT.has(input.channel) &&
          (session ? r.contactOptedOut === true : r.contactConsent === false);
        rows.push({
          channel: input.channel,
          templateId: r.templateId,
          recipientVendorContactId: input.recipient.vendorContactId,
          recipientEmployeeId: input.recipient.employeeId,
          recipientAddress: r.address,
          language: r.language,
          entityType: input.entityType,
          entityId: input.entityId,
          branchId: r.branchId,
          payload: {
            ...(input.payload ?? {}),
            ...(input.templateCode ? { templateCode: input.templateCode } : {}),
          } as Prisma.InputJsonValue,
          idempotencyKey: input.idempotencyKey,
          createdBy: input.createdBy,
          ...(suppressed ? { status: 'SUPPRESSED', errorCode: 'NO_CONSENT' } : {}),
        });
        rowOf.push({ ix, suppressed });
      });
      if (rows.length) {
        // a concurrent writer of the same key wins the row: `skipDuplicates`, then read those back
        const created = await this.prisma.message.createManyAndReturn({
          data: rows,
          skipDuplicates: true,
          select: { id: true, status: true, idempotencyKey: true },
        });
        const byKey = new Map(created.map((m) => [m.idempotencyKey, m]));
        const lost = rows.filter((r) => !byKey.has(r.idempotencyKey)).map((r) => r.idempotencyKey);
        const raced = lost.length
          ? new Map(
              (
                await this.prisma.message.findMany({
                  where: { idempotencyKey: { in: lost } },
                  select: { id: true, status: true, idempotencyKey: true },
                })
              ).map((m) => [m.idempotencyKey, m]),
            )
          : new Map<
              string,
              { id: string; status: EnqueueResult['status']; idempotencyKey: string }
            >();
        for (const { ix, suppressed } of rowOf) {
          const key = (inputs[ix] as EnqueueMessageInput).idempotencyKey;
          const fresh = byKey.get(key);
          const m = fresh ?? raced.get(key);
          if (!m) continue;
          results[ix] = { messageId: m.id, status: m.status, duplicate: !fresh };
          if (fresh && !suppressed)
            jobs.push({
              messageId: m.id,
              delayMs: inputs[ix]?.delayMs,
              priority: inputs[ix]?.priority,
            });
        }
      }
    }
    // repeats of a key inside the batch share the first one's result
    inputs.forEach((i, ix) => {
      const first = firstOf.get(i.idempotencyKey) as number;
      if (first !== ix) {
        const r = results[first];
        results[ix] = r ? { ...r, duplicate: true } : null;
      }
    });
    await this.addJobs(jobs);
    return results;
  }

  /**
   * Recipient, template and branch lookups for a batch, one query per kind. Mirrors `resolveRecipient`; an input that
   * cannot be resolved gives `null` (logged).
   */
  private async resolveMany(inputs: EnqueueMessageInput[]) {
    const contactIds = [
      ...new Set(inputs.map((i) => i.recipient.vendorContactId).filter((x): x is string => !!x)),
    ];
    const employeeIds = [
      ...new Set(
        inputs
          .filter((i) => !i.recipient.vendorContactId)
          .map((i) => i.recipient.employeeId)
          .filter((x): x is string => !!x),
      ),
    ];
    const [contacts, employees] = await Promise.all([
      contactIds.length
        ? this.prisma.vendorContact.findMany({
            where: { id: { in: contactIds } },
            select: {
              id: true,
              mobile: true,
              whatsapp: true,
              isActive: true,
              waOptInAt: true,
              waOptOutAt: true,
              vendor: { select: { language: true, onboardingBranchId: true } },
              users: { select: { id: true } },
            },
          })
        : [],
      employeeIds.length
        ? this.prisma.employee.findMany({
            where: { id: { in: employeeIds } },
            select: {
              id: true,
              mobile: true,
              language: true,
              homeBranchId: true,
              users: { select: { id: true } },
            },
          })
        : [],
    ]);
    const contactById = new Map(contacts.map((c) => [c.id, c]));
    const employeeById = new Map(employees.map((e) => [e.id, e]));

    type Partial_ = {
      address?: string;
      language: EnqueueMessageInput['language'];
      contactConsent?: boolean;
      contactOptedOut?: boolean;
      branchId?: string;
    };
    const partial = inputs.map((input): Partial_ | null => {
      const r = input.recipient;
      let language = input.language;
      let address = r.address;
      let contactConsent: boolean | undefined;
      let contactOptedOut: boolean | undefined;
      let branchId = input.branchId;
      if (r.vendorContactId) {
        const c = contactById.get(r.vendorContactId);
        if (!c) return null;
        language ??= c.vendor.language;
        contactConsent = c.isActive && hasConsent(c);
        contactOptedOut = !c.isActive || hasOptedOut(c);
        branchId ??= c.vendor.onboardingBranchId ?? undefined;
        address ??=
          input.channel === 'PUSH'
            ? c.users
              ? `user:${c.users.id}`
              : undefined
            : input.channel === 'WHATSAPP'
              ? (c.whatsapp ?? c.mobile)
              : c.mobile;
      } else if (r.employeeId) {
        const e = employeeById.get(r.employeeId);
        if (!e) return null;
        language ??= e.language;
        branchId ??= e.homeBranchId ?? undefined;
        address ??=
          input.channel === 'PUSH' ? (e.users ? `user:${e.users.id}` : undefined) : e.mobile;
      }
      if (!address) return null;
      return { address, language, contactConsent, contactOptedOut, branchId };
    });

    // the requirement's branch (one lookup per entity) and the approved template per code + language
    const entities = new Map<string, Promise<string | undefined>>();
    const tmplKeys = new Map<string, { code: string; language: string }>();
    inputs.forEach((input, n) => {
      const p = partial[n];
      if (!p) return;
      if (!p.branchId && input.entityType && input.entityId) {
        const k = `${input.entityType}:${input.entityId}`;
        if (!entities.has(k))
          entities.set(k, this.branchOfEntity(input.entityType, input.entityId));
      }
      if (input.templateCode) {
        const code = resolveTemplateCode(input.templateCode);
        const language = p.language ?? 'EN';
        tmplKeys.set(`${code}|${language}`, { code, language });
      }
    });
    const templates = tmplKeys.size
      ? await this.prisma.messageTemplate.findMany({
          where: {
            isActive: true,
            OR: [...tmplKeys.values()].map((t) => ({
              code: t.code,
              language: t.language as never,
            })),
          },
          select: { id: true, code: true, language: true },
        })
      : [];
    const templateIds = new Map<string, string>();
    for (const t of templates) {
      const k = `${t.code}|${t.language}`;
      if (!templateIds.has(k)) templateIds.set(k, t.id);
    }
    const branchOf = new Map<string, string | undefined>();
    for (const [k, v] of entities) branchOf.set(k, await v);

    return inputs.map((input, n) => {
      const p = partial[n];
      if (!p) {
        this.logger.warn(`enqueueMany: recipient of ${input.idempotencyKey} cannot be resolved`);
        return null;
      }
      const language = p.language ?? 'EN';
      return {
        address: p.address as string,
        language,
        contactConsent: p.contactConsent,
        contactOptedOut: p.contactOptedOut,
        branchId:
          p.branchId ??
          (input.entityType && input.entityId
            ? branchOf.get(`${input.entityType}:${input.entityId}`)
            : undefined),
        templateId: input.templateCode
          ? templateIds.get(`${resolveTemplateCode(input.templateCode)}|${language}`)
          : undefined,
      };
    });
  }

  private async resolveRecipient(input: EnqueueMessageInput) {
    const r = input.recipient;
    let language = input.language;
    let address = r.address;
    let contactConsent: boolean | undefined;
    let contactOptedOut: boolean | undefined;
    let branchId = input.branchId;
    if (r.vendorContactId) {
      const c = await this.prisma.vendorContact.findUnique({
        where: { id: r.vendorContactId },
        select: {
          mobile: true,
          whatsapp: true,
          isActive: true,
          waOptInAt: true,
          waOptOutAt: true,
          vendor: { select: { language: true, onboardingBranchId: true } },
          users: { select: { id: true } },
        },
      });
      if (!c) throw new AppException('NOT_FOUND');
      language ??= c.vendor.language;
      contactConsent = c.isActive && hasConsent(c);
      contactOptedOut = !c.isActive || hasOptedOut(c);
      branchId ??= c.vendor.onboardingBranchId ?? undefined;
      address ??=
        input.channel === 'PUSH'
          ? c.users
            ? `user:${c.users.id}`
            : undefined
          : input.channel === 'WHATSAPP'
            ? (c.whatsapp ?? c.mobile)
            : c.mobile;
    } else if (r.employeeId) {
      const e = await this.prisma.employee.findUnique({
        where: { id: r.employeeId },
        select: {
          mobile: true,
          language: true,
          homeBranchId: true,
          users: { select: { id: true } },
        },
      });
      if (!e) throw new AppException('NOT_FOUND');
      language ??= e.language;
      branchId ??= e.homeBranchId ?? undefined;
      address ??=
        input.channel === 'PUSH' ? (e.users ? `user:${e.users.id}` : undefined) : e.mobile;
    }
    if (!address)
      throw new AppException('VALIDATION_FAILED', undefined, {
        errors: [{ field: 'recipient', code: 'REQUIRED' }],
      });
    branchId ??= await this.branchOfEntity(input.entityType, input.entityId);
    return { address, language: language ?? 'EN', contactConsent, contactOptedOut, branchId };
  }

  /** Cost / reporting branch of the requirement the message is about. */
  private async branchOfEntity(type?: string, id?: string): Promise<string | undefined> {
    if (!type || !id) return undefined;
    try {
      const row =
        type === 'Enquiry'
          ? await this.prisma.enquiry.findUnique({ where: { id }, select: { branchId: true } })
          : type === 'Placement'
            ? await this.prisma.placement.findUnique({ where: { id }, select: { branchId: true } })
            : null;
      return row?.branchId;
    } catch {
      return undefined; // not a uuid / unknown entity: cost is simply unattributed
    }
  }

  /**
   * One delivery attempt for a queued message (called by the worker). Idempotent: only QUEUED messages are sent.
   * Retryable errors rethrow so BullMQ backs off; permanent ones and the last attempt mark the row FAILED.
   *
   * ATOL-702 (D-LT-6): the message and its contact's consent come back in one query, and the SENT update of
   * concurrent deliveries is written as one UPDATE (`markSent`); the job only completes after that UPDATE committed.
   */
  async deliver(
    messageId: string,
    attempt: { made: number; max: number } = { made: 0, max: this.maxAttempts },
    checkpoint?: DeliveryCheckpoint,
  ): Promise<DeliverOutcome> {
    const [msg] = await this.prisma.$queryRaw<DeliverRow[]>`
      SELECT m.id, m.channel::text AS channel, m.status::text AS status,
             m.recipient_vendor_contact_id AS "recipientVendorContactId",
             m.recipient_address AS "recipientAddress", m.language::text AS language, m.payload,
             m.idempotency_key AS "idempotencyKey",
             c.id IS NOT NULL AS "hasContact", c.is_active AS "contactActive",
             c.wa_opt_in_at AS "waOptInAt", c.wa_opt_out_at AS "waOptOutAt"
        FROM messages m
        LEFT JOIN vendor_contacts c ON c.id = m.recipient_vendor_contact_id
       WHERE m.id = ${messageId}::uuid`;
    if (!msg || msg.status !== 'QUEUED') return 'SKIPPED';
    // An earlier attempt already handed this message to the provider but could not record it (database error after
    // the send): record it now and never send again.
    if (checkpoint?.sent) {
      await this.markSent(checkpoint.sent);
      return 'SENT';
    }

    const channel = msg.channel as MessageChannel;
    if (NEEDS_CONSENT.has(channel) && msg.recipientVendorContactId) {
      const c = msg.hasContact
        ? { isActive: !!msg.contactActive, waOptInAt: msg.waOptInAt, waOptOutAt: msg.waOptOutAt }
        : null;
      const allowed =
        c &&
        c.isActive &&
        (isSessionText(msg.payload) || channel === 'SMS' ? !hasOptedOut(c) : hasConsent(c));
      if (!allowed) {
        await this.prisma.message.update({
          where: { id: msg.id },
          data: { status: 'SUPPRESSED', errorCode: 'NO_CONSENT' },
        });
        return 'SUPPRESSED';
      }
    }

    const payload = (msg.payload ?? {}) as Record<string, unknown>;
    for (const guard of this.sendGuards) {
      const hold = await guard({ id: msg.id, channel, payload });
      if (hold) {
        await this.prisma.message.updateMany({
          where: { id: msg.id, status: 'QUEUED' },
          data: { status: 'SUPPRESSED', errorCode: hold.slice(0, 40) },
        });
        return 'SUPPRESSED';
      }
    }
    let sent: SentUpdate;
    try {
      const res = await this.providers.for(channel).send({
        id: msg.id,
        channel,
        address: msg.recipientAddress,
        language: msg.language as ProviderMessage['language'],
        templateCode:
          typeof payload['templateCode'] === 'string' ? payload['templateCode'] : undefined,
        payload,
        idempotencyKey: msg.idempotencyKey,
      });
      sent = {
        id: msg.id,
        providerMsgId: res.providerMsgId,
        costCategory: res.costCategory ?? null,
        billable:
          (res.billable ?? (res.costPaise ? true : undefined)) === undefined
            ? null
            : String(res.billable ?? true),
        costPaise: res.costPaise !== undefined ? String(res.costPaise) : null,
        payload: res.languageUsed
          ? JSON.stringify({ ...payload, languageUsed: res.languageUsed })
          : null,
      };
    } catch (e) {
      const pe = e instanceof ProviderError ? e : undefined;
      const retryable = pe ? pe.retryable : true;
      const last = attempt.made + 1 >= attempt.max;
      const failed = !retryable || last;
      await this.prisma.message.update({
        where: { id: msg.id },
        data: {
          attempts: { increment: 1 },
          errorCode: (pe?.code ?? 'SEND_ERROR').slice(0, 40),
          error: (e as Error).message.slice(0, 500),
          ...(failed ? { status: 'FAILED', failedAt: new Date() } : {}),
        },
      });
      if (failed)
        for (const hook of this.failureHooks)
          await hook(msg.id).catch((err) =>
            this.logger.warn(`failure hook for ${msg.id}: ${String(err)}`),
          );
      if (!retryable) throw new UnrecoverableError((e as Error).message);
      throw e;
    }
    // The provider has the message. From here a failure is a bookkeeping failure, never a reason to send again: the
    // result is saved on the job first, so a retry (after a database error below) only records it.
    await checkpoint
      ?.save(sent)
      .catch((e: unknown) =>
        this.logger.warn(`could not checkpoint the send of ${msg.id}: ${String(e)}`),
      );
    await this.markSent(sent);
    return 'SENT';
  }

  // ------------------------------------------------------------------ batched SENT updates

  private sentQueue: {
    item: SentUpdate;
    at: Date;
    resolve: () => void;
    reject: (e: unknown) => void;
  }[] = [];
  private sentTimer?: NodeJS.Timeout;

  /**
   * Records a successful send. Deliveries that finish within a few milliseconds of each other share one UPDATE
   * (the worker runs `MESSAGING_CONCURRENCY` jobs at once); the returned promise settles after that UPDATE, so a job
   * is never acknowledged before its row says SENT and a failed batch fails each of its jobs (BullMQ retries them).
   */
  private markSent(item: SentUpdate): Promise<void> {
    return new Promise<void>((resolve, reject) => {
      this.sentQueue.push({ item, at: new Date(), resolve, reject });
      const max = this.config.get('MESSAGING_CONCURRENCY', { infer: true }) ?? 10;
      if (this.sentQueue.length >= max) {
        void this.flushSent();
      } else if (!this.sentTimer) {
        this.sentTimer = setTimeout(() => void this.flushSent(), SENT_FLUSH_MS);
      }
    });
  }

  private async flushSent(): Promise<void> {
    if (this.sentTimer) clearTimeout(this.sentTimer);
    this.sentTimer = undefined;
    const batch = this.sentQueue.splice(0);
    if (!batch.length) return;
    try {
      await this.prisma.$executeRaw`
        UPDATE messages m SET
          status = 'SENT'::"DeliveryStatus", sent_at = v.sent_at, provider_msg_id = v.provider_msg_id,
          attempts = m.attempts + 1, error = NULL, error_code = NULL, updated_at = now(),
          cost_category = COALESCE(v.cost_category, m.cost_category),
          billable = COALESCE(v.billable, m.billable),
          cost_paise = COALESCE(v.cost_paise, m.cost_paise),
          payload = COALESCE(v.payload, m.payload)
        FROM unnest(
          ${batch.map((b) => b.item.id)}::uuid[], ${batch.map((b) => b.at)}::timestamptz[],
          ${batch.map((b) => b.item.providerMsgId)}::text[], ${batch.map((b) => b.item.costCategory)}::text[],
          ${batch.map((b) => b.item.billable)}::text[]::boolean[], ${batch.map((b) => b.item.costPaise)}::text[]::bigint[],
          ${batch.map((b) => b.item.payload)}::text[]::jsonb[]
        ) AS v(id, sent_at, provider_msg_id, cost_category, billable, cost_paise, payload)
        WHERE m.id = v.id`;
      for (const b of batch) b.resolve();
    } catch (e) {
      for (const b of batch) b.reject(e);
    }
  }
}

/**
 * Where the worker keeps the provider's answer between attempts of one job (the BullMQ job data): with it, a job that
 * failed after the provider accepted the message is recorded on retry instead of being sent twice.
 */
export interface DeliveryCheckpoint {
  sent?: SentUpdate;
  save(sent: SentUpdate): Promise<void>;
}

export interface SentUpdate {
  id: string;
  providerMsgId: string;
  costCategory: string | null;
  /** 'true' / 'false' / null: sent as text and cast, so one array type serves every row. */
  billable: string | null;
  costPaise: string | null;
  payload: string | null;
}

interface DeliverRow {
  id: string;
  channel: string;
  status: string;
  recipientVendorContactId: string | null;
  recipientAddress: string;
  language: string;
  payload: unknown;
  idempotencyKey: string;
  hasContact: boolean;
  contactActive: boolean | null;
  waOptInAt: Date | null;
  waOptOutAt: Date | null;
}
