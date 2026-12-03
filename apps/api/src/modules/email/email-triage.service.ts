import { Injectable, Logger } from '@nestjs/common';
import { PrismaService } from '../../common/prisma/prisma.service';
import { AiService } from '../ai/ai.service';
import { PiiMasker } from '../ai/domain/pii-masker';
import { mapTriage, TRIAGE_SCHEMA, TRIAGE_SYSTEM } from '../ai/features/email-triage';
import { EmailSlaService } from './email-sla.service';

/**
 * AI classification of an incoming thread (M18 US-M18-03, ATOL-511). A suggestion that pre-sorts the inbox: it sets
 * the category, urgency and timer length and never sends or assigns anything on its own. Skips (and sends nothing to the
 * provider) when AI is off, over budget, the source is not approved (Q-26) or the mailbox has no consent.
 */
@Injectable()
export class EmailTriageService {
  private readonly logger = new Logger(EmailTriageService.name);

  constructor(
    private readonly prisma: PrismaService,
    private readonly ai: AiService,
    private readonly sla: EmailSlaService,
  ) {}

  async run(threadId: string): Promise<'CLASSIFIED' | 'SKIPPED' | 'UNAVAILABLE'> {
    const t = await this.prisma.emailThread.findUnique({
      where: { id: threadId },
      include: {
        account: { select: { aiConsent: true } },
        client: { select: { name: true } },
        emailMessages: {
          where: { direction: 'IN', isDraft: false },
          orderBy: { occurredAt: 'asc' },
          take: 1,
          include: { emailAttachments: { select: { fileName: true } } },
        },
      },
    });
    const first = t?.emailMessages[0];
    if (!t || !first || t.categoryByUser || t.aiCategory) return 'SKIPPED';
    if (t.noReplyNeeded) return 'SKIPPED';
    const reason = await this.ai.unavailableReason('email.triage', 'email', t.account.aiConsent);
    if (reason) return 'UNAVAILABLE';

    const masker = new PiiMasker({ names: [t.senderName ?? ''].filter(Boolean) });
    const domain = (t.senderAddr ?? '').split('@')[1] ?? '';
    const content = [
      `mailbox: shared`,
      `from_domain: ${domain ? masker.domainToken(domain) : 'unknown'}`,
      t.client ? `known_client: ${t.client.name}` : '',
      `subject: ${first.subject}`,
      first.emailAttachments.length
        ? `attachments: ${first.emailAttachments.map((a) => a.fileName).join(', ')}`
        : '',
      `received_at: ${first.occurredAt.toISOString()}`,
      `body_text:\n${first.bodyText.slice(0, 6000)}`,
    ]
      .filter(Boolean)
      .join('\n');
    const res = await this.ai.run({
      feature: 'email.triage',
      system: TRIAGE_SYSTEM,
      content,
      schema: TRIAGE_SCHEMA,
      maxTokens: 400,
      temperature: 0,
      source: 'email',
      sourceConsent: t.account.aiConsent,
      entity: { type: 'EmailThread', id: t.id },
      mask: { names: [t.senderName ?? ''].filter(Boolean) },
    });
    await this.prisma.emailThread.update({ where: { id: t.id }, data: { aiAttempted: true } });
    if (!res.ok) return 'UNAVAILABLE';
    const m = mapTriage(res.data);
    await this.prisma.$transaction(async (tx) => {
      await tx.emailThread.update({
        where: { id: t.id },
        data: {
          aiCategory: m.category,
          aiConfidence: m.confidence,
          urgency: m.urgency === 'HIGH' ? 'HIGH' : t.urgency,
          noReplyNeeded: m.noReplyNeeded,
          labels: [
            ...new Set([
              ...t.labels,
              ...m.labels,
              ...(m.rfq ? ['RFQ'] : []),
              ...(m.unsure ? ['unsure'] : []),
            ]),
          ],
        },
      });
      await tx.emailThreadEvent.create({
        data: {
          threadId: t.id,
          type: 'CLASSIFIED',
          data: { category: m.category, confidence: m.confidence, requestId: res.requestId },
        },
      });
    });
    if (m.noReplyNeeded) await this.sla.stop(t.id, 'CANCELLED', null, 'NO_REPLY_NEEDED');
    else if (t.assignedToId) await this.sla.arm(t.id, t.lastInboundAt ?? t.createdAt);
    this.logger.debug(`thread ${t.id} classified ${m.category}`);
    return 'CLASSIFIED';
  }
}
