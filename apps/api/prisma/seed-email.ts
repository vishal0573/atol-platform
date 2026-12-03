import { createHash } from 'node:crypto';
import { PrismaClient } from '@prisma/client';

const MIN = 60_000;
const key = (s: string) => createHash('sha256').update(s).digest('hex');
const hashOf = (s: string) => createHash('sha256').update(s).digest('hex');

/**
 * Demo email: one shared mailbox with three threads (a fresh enquiry, an answered rate request, an overdue complaint)
 * and a few AI usage rows for the admin usage screen. Idempotent (fixed addresses and message ids). Demo only.
 */
export async function seedEmail(prisma: PrismaClient): Promise<void> {
  const exec = await prisma.employee.findUnique({ where: { email: 'exec.mumbai@atol.local' } });
  const mumbai = await prisma.branch.findFirst({ where: { code: 'MUM' } });
  if (!exec || !mumbai) return;

  const account = await prisma.emailAccount.upsert({
    where: { address: 'sales@atol.local' },
    create: {
      address: 'sales@atol.local',
      displayName: 'ATOL Sales (demo)',
      provider: 'ZOHO_API',
      branchId: mumbai.id,
      ownerEmployeeId: exec.id,
      aiConsent: true,
      isActive: true,
      status: 'CONNECTED',
    },
    update: {},
  });

  const now = Date.now();
  const demo = async (
    n: string,
    spec: {
      subject: string;
      fromName: string;
      fromAddr: string;
      body: string;
      agoMin: number;
      category: 'ENQUIRY' | 'RATE_REQUEST' | 'COMPLAINT';
      replied?: boolean;
      overdue?: boolean;
    },
  ) => {
    const providerMsgId = `demo-${n}`;
    if (
      await prisma.emailMessage.findUnique({
        where: { accountId_providerMsgId: { accountId: account.id, providerMsgId } },
      })
    )
      return;
    const at = new Date(now - spec.agoMin * MIN);
    const mid = `<demo-${n}@client.example>`;
    const due = new Date(at.getTime() + 240 * MIN);
    const thread = await prisma.emailThread.create({
      data: {
        accountId: account.id,
        threadKey: key(mid),
        subject: spec.subject,
        senderAddr: spec.fromAddr,
        senderName: spec.fromName,
        assignedToId: exec.id,
        status: spec.replied ? 'REPLIED' : 'IN_PROGRESS',
        aiCategory: spec.category,
        aiConfidence: 0.9,
        slaMinutes: 240,
        slaStartedAt: at,
        slaDueAt: due,
        overdue: !!spec.overdue,
        firstRespondedAt: spec.replied ? new Date(at.getTime() + 55 * MIN) : null,
        lastMessageAt: at,
        lastInboundAt: at,
        messageCount: 1,
        aiAttempted: true,
        urgency: spec.category === 'COMPLAINT' ? 'HIGH' : 'NORMAL',
      },
    });
    await prisma.emailMessage.create({
      data: {
        threadId: thread.id,
        accountId: account.id,
        providerMsgId,
        messageIdHeader: mid,
        references: [],
        direction: 'IN',
        fromAddr: spec.fromAddr,
        toAddrs: [account.address],
        ccAddrs: [],
        bccAddrs: [],
        subject: spec.subject,
        bodyText: spec.body,
        occurredAt: at,
      },
    });
  };

  await demo('enq', {
    subject: 'Need 2 trucks Mumbai to Pune tomorrow',
    fromName: 'Demo Buyer',
    fromAddr: 'buyer@demo-client.example',
    body: 'Hello, we need 2 x 32 ft MXL trucks from Mumbai to Pune tomorrow morning, 18 tonnes steel coils. Please quote.',
    agoMin: 35,
    category: 'ENQUIRY',
  });
  await demo('rate', {
    subject: 'Rate for Delhi to Jaipur FTL',
    fromName: 'Demo Logistics',
    fromAddr: 'ops@demo-logistics.example',
    body: 'Please share your current rate for a 20 ft truck Delhi to Jaipur.',
    agoMin: 600,
    category: 'RATE_REQUEST',
    replied: true,
  });
  await demo('complaint', {
    subject: 'Delay in last delivery',
    fromName: 'Demo Customer',
    fromAddr: 'qa@demo-customer.example',
    body: 'Our last consignment arrived 2 days late. Please explain and confirm what you will do.',
    agoMin: 900,
    category: 'COMPLAINT',
    overdue: true,
  });

  // a week of AI usage for the admin screen (small figures, paise)
  const today = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  for (let d = 0; d < 7; d++) {
    const date = new Date(today.getTime() - d * 86_400_000);
    for (const [feature, calls, cost] of [
      ['email.triage', 12, 40],
      ['email.draft', 4, 60],
      ['text.translate', 3, 15],
    ] as const) {
      await prisma.aiUsageDaily.upsert({
        where: { date_feature_provider: { date, feature, provider: 'gemini' } },
        create: {
          date,
          feature,
          provider: 'gemini',
          calls,
          tokensIn: BigInt(calls * 900),
          tokensOut: BigInt(calls * 200),
          costPaise: BigInt(cost),
        },
        update: {},
      });
    }
  }
  if (
    !(await prisma.aiRequest.findFirst({
      where: { feature: 'email.triage', maskedPromptHash: hashOf('demo-seed') },
    }))
  )
    await prisma.aiRequest.create({
      data: {
        feature: 'email.triage',
        provider: 'gemini',
        model: 'demo',
        tokensIn: 900,
        tokensOut: 120,
        costPaise: BigInt(4),
        latencyMs: 640,
        maskedPromptHash: hashOf('demo-seed'),
        outcome: 'ACCEPTED',
      },
    });
}
