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

  private failureHook?: (messageId: string) => Promise<void>;

  /** Called once when a message ends FAILED after its last attempt (the SMS fallback registers here, ATOL-622). */
  onFinalFailure(fn: (messageId: string) => Promise<void>): void {
    this.failureHook = fn;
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
      if (existing.status === 'QUEUED') await this.addJob(existing.id, input.delayMs);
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
    if (!suppressed) await this.addJob(row.id, input.delayMs);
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

  /** Redis down must not lose the message: the row stays QUEUED (a sweeper / retry endpoint can re-add it). */
  private async addJob(messageId: string, delayMs?: number, tag?: string): Promise<void> {
    try {
      await this.queue.add(
        SEND_JOB,
        { messageId },
        {
          jobId: tag ? `msg_${messageId}_${tag}` : `msg_${messageId}`,
          delay: delayMs,
          attempts: this.maxAttempts,
          backoff: {
            type: 'exponential',
            delay: this.config.get('MESSAGING_BACKOFF_MS', { infer: true }),
            jitter: 0.2,
          },
          removeOnComplete: { age: 3600, count: 1000 },
          removeOnFail: { age: 14 * 86_400, count: 5000 },
        },
      );
    } catch (e) {
      this.logger.error(`Could not queue message ${messageId}: ${(e as Error).message}`);
    }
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
   */
  async deliver(
    messageId: string,
    attempt: { made: number; max: number } = { made: 0, max: this.maxAttempts },
  ): Promise<DeliverOutcome> {
    const msg = await this.prisma.message.findUnique({ where: { id: messageId } });
    if (!msg || msg.status !== 'QUEUED') return 'SKIPPED';

    const channel = msg.channel as MessageChannel;
    if (NEEDS_CONSENT.has(channel) && msg.recipientVendorContactId) {
      const c = await this.prisma.vendorContact.findUnique({
        where: { id: msg.recipientVendorContactId },
        select: { isActive: true, waOptInAt: true, waOptOutAt: true },
      });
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
    try {
      const res = await this.providers.for(channel).send({
        id: msg.id,
        channel,
        address: msg.recipientAddress,
        language: msg.language,
        templateCode:
          typeof payload['templateCode'] === 'string' ? payload['templateCode'] : undefined,
        payload,
        idempotencyKey: msg.idempotencyKey,
      });
      await this.prisma.message.update({
        where: { id: msg.id },
        data: {
          status: 'SENT',
          sentAt: new Date(),
          providerMsgId: res.providerMsgId,
          attempts: { increment: 1 },
          error: null,
          errorCode: null,
          ...(res.costCategory ? { costCategory: res.costCategory } : {}),
          ...((res.billable ?? (res.costPaise ? true : undefined)) !== undefined
            ? { billable: res.billable ?? true }
            : {}),
          ...(res.costPaise !== undefined ? { costPaise: BigInt(res.costPaise) } : {}),
          ...(res.languageUsed
            ? { payload: { ...payload, languageUsed: res.languageUsed } as Prisma.InputJsonValue }
            : {}),
        },
      });
      return 'SENT';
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
      if (failed && this.failureHook)
        await this.failureHook(msg.id).catch((err) =>
          this.logger.warn(`failure hook for ${msg.id}: ${String(err)}`),
        );
      if (!retryable) throw new UnrecoverableError((e as Error).message);
      throw e;
    }
  }
}
