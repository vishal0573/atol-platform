import { Language, Prisma, PrismaClient } from '@prisma/client';
import { WA_TEMPLATES, type SeedTemplate } from './seed-data/wa-templates';

/** Used by the blacklist module's staff notices (not in the vendor-facing catalogue). */
const EXTRA_TEMPLATES: SeedTemplate[] = [
  {
    wa: 'WA-X1',
    code: 'blacklist_decision',
    category: 'UTILITY',
    EN: {
      body: 'Blacklist update ({{kind}}): {{entity}}.',
      buttons: [],
    },
    HI: {
      body: 'ब्लैकलिस्ट अपडेट ({{kind}}): {{entity}}।',
      buttons: [],
    },
  },
];

const HOUR = 3_600_000;
const names = (body: string): string[] => {
  const out: string[] = [];
  for (const m of body.matchAll(/{{\s*(\w+)\s*}}/g))
    if (!out.includes(m[1] as string)) out.push(m[1] as string);
  return out;
};

/**
 * WhatsApp reference data: the 31 catalogue templates in English and Hindi (docs/design/05, status DRAFT until they are
 * submitted to and approved by Meta; only APPROVED ones can be sent) and the bilingual quick replies. Idempotent; the
 * status, Meta ids and rejection reasons of existing templates are never touched, only draft wording is refreshed.
 */
export async function seedWhatsAppReference(prisma: PrismaClient): Promise<void> {
  for (const t of [...WA_TEMPLATES, ...EXTRA_TEMPLATES]) {
    for (const language of ['EN', 'HI'] as const) {
      const v = t[language];
      const data = {
        category: t.category,
        body: v.body,
        variables: names(t.EN.body), // positional order follows the English wording
        buttons: v.buttons.length ? (v.buttons as unknown as Prisma.InputJsonValue) : undefined,
        waTemplateName: `atol_${t.code}_${language === 'HI' ? 'hi' : 'en'}`,
      };
      const existing = await prisma.messageTemplate.findUnique({
        where: { code_language: { code: t.code, language } },
        select: { id: true, providerStatus: true },
      });
      if (!existing) {
        await prisma.messageTemplate.create({
          data: { code: t.code, language, channel: 'WHATSAPP', providerStatus: 'DRAFT', ...data },
        });
      } else if (existing.providerStatus === 'DRAFT') {
        await prisma.messageTemplate.update({ where: { id: existing.id }, data });
      }
    }
  }

  const QUICK: { code: string; EN: [string, string]; HI: [string, string] }[] = [
    {
      code: 'greeting',
      EN: ['Greeting', 'Hello, this is ATOL. How can we help you?'],
      HI: ['नमस्ते', 'नमस्ते, ATOL से बोल रहे हैं। बताइए, हम आपकी क्या मदद करें?'],
    },
    {
      code: 'send_rate',
      EN: ['Ask for rate', 'Please send your best rate per vehicle.'],
      HI: ['रेट माँगें', 'कृपया हर गाड़ी का अपना सबसे अच्छा रेट भेजें।'],
    },
    {
      code: 'send_vehicle',
      EN: [
        'Ask for vehicle details',
        'Please send the vehicle number and the driver mobile number.',
      ],
      HI: ['गाड़ी की जानकारी माँगें', 'कृपया गाड़ी का नंबर और ड्राइवर का मोबाइल नंबर भेजें।'],
    },
    {
      code: 'will_call',
      EN: ['We will call you', 'We will call you shortly.'],
      HI: ['हम कॉल करेंगे', 'हम आपको थोड़ी देर में कॉल करेंगे।'],
    },
    {
      code: 'closed',
      EN: ['Requirement closed', 'This requirement is closed now. Thank you.'],
      HI: ['रिक्वायरमेंट बंद', 'यह रिक्वायरमेंट अब बंद हो चुकी है। धन्यवाद।'],
    },
    {
      code: 'thanks',
      EN: ['Thank you', 'Thank you for your reply.'],
      HI: ['धन्यवाद', 'आपके जवाब के लिए धन्यवाद।'],
    },
  ];
  for (const q of QUICK) {
    for (const language of ['EN', 'HI'] as const) {
      const [title, body] = q[language];
      await prisma.quickReply.upsert({
        where: {
          code_language_channel: {
            code: q.code,
            language: language as Language,
            channel: 'WHATSAPP',
          },
        },
        create: { code: q.code, language, channel: 'WHATSAPP', title, body },
        update: { title, body },
      });
    }
  }
}

/** Demo inbox and notification inbox for the Mumbai branch (demo only; seed.ts skips it in production). Idempotent. */
export async function seedWhatsAppDemo(prisma: PrismaClient): Promise<void> {
  const mumbai = await prisma.branch.findFirst({ where: { code: 'MUM' } });
  const ops = await prisma.employee.findUnique({ where: { email: 'exec.mumbai@atol.local' } });
  if (!mumbai || !ops) return;
  const phoneNumberId = 'demo-phone-number-id';
  const now = Date.now();

  // Demo only: two UTILITY templates (EN + HI) count as Meta-approved so the reply picker has something to show. Only
  // DRAFT rows without a Meta id are promoted; a real submission, rejection or approval is never overwritten.
  for (const code of ['requirement_posted', 'inbox_reply_overdue']) {
    await prisma.messageTemplate.updateMany({
      where: { code, category: 'UTILITY', providerStatus: 'DRAFT', providerTemplateId: null },
      data: { providerStatus: 'APPROVED', providerCategory: 'UTILITY' },
    });
  }

  const vendors = await prisma.vendor.findMany({
    where: { code: { in: ['SV-OWN-1', 'SV-BRK-1'] } },
    include: {
      vendorContacts: { where: { isActive: true }, orderBy: { isPrimary: 'desc' }, take: 1 },
    },
    orderBy: { code: 'asc' },
  });

  interface Demo {
    key: string;
    phone: string;
    vendorId?: string;
    contactId?: string;
    assigned: boolean;
    status: 'NEW' | 'ASSIGNED' | 'REPLIED';
    unread: number;
    msgs: { dir: 'IN' | 'OUT'; hoursAgo: number; body: string }[];
  }
  const demos: Demo[] = [];
  const v0 = vendors[0];
  const c0 = v0?.vendorContacts[0];
  if (v0 && c0)
    demos.push({
      key: 'a',
      phone: c0.mobile,
      vendorId: v0.id,
      contactId: c0.id,
      assigned: true,
      status: 'ASSIGNED',
      unread: 1,
      msgs: [
        { dir: 'OUT', hoursAgo: 3, body: 'Please send your best rate per vehicle.' },
        { dir: 'IN', hoursAgo: 2, body: 'Bhai Mumbai Delhi 32 ft ka rate 45000 lagega' },
      ],
    });
  const v1 = vendors[1];
  const c1 = v1?.vendorContacts[0];
  if (v1 && c1)
    demos.push({
      key: 'b',
      phone: c1.mobile,
      vendorId: v1.id,
      contactId: c1.id,
      assigned: true,
      status: 'REPLIED',
      unread: 0,
      msgs: [
        { dir: 'IN', hoursAgo: 30, body: 'गाड़ी कल मिलेगी' },
        { dir: 'OUT', hoursAgo: 29, body: 'ठीक है, धन्यवाद।' },
      ],
    });
  demos.push({
    key: 'c',
    phone: '919000000099',
    assigned: false,
    status: 'NEW',
    unread: 2,
    msgs: [
      { dir: 'IN', hoursAgo: 1, body: 'Hello, do you have a 20 ft container for Pune?' },
      { dir: 'IN', hoursAgo: 0.9, body: 'Please call me' },
    ],
  });

  for (const d of demos) {
    const last = d.msgs[d.msgs.length - 1] as Demo['msgs'][number];
    const lastIn = [...d.msgs].reverse().find((m) => m.dir === 'IN');
    const lastOut = [...d.msgs].reverse().find((m) => m.dir === 'OUT');
    const at = (h: number) => new Date(now - h * HOUR);
    const conv = await prisma.waConversation.upsert({
      where: { phoneNumberId_contactPhone: { phoneNumberId, contactPhone: d.phone } },
      create: {
        phoneNumberId,
        contactPhone: d.phone,
        vendorId: d.vendorId,
        vendorContactId: d.contactId,
        branchId: mumbai.id,
        assignedToId: d.assigned ? ops.id : null,
        status: d.status,
        unreadCount: d.unread,
        lastInboundAt: lastIn ? at(lastIn.hoursAgo) : null,
        lastOutboundAt: lastOut ? at(lastOut.hoursAgo) : null,
        lastMessageAt: at(last.hoursAgo),
        firstResponseDueAt: d.status === 'REPLIED' ? null : at(last.hoursAgo - 1),
        firstRespondedAt: d.status === 'REPLIED' ? at(29) : null,
      },
      update: {},
    });
    let n = 0;
    for (const m of d.msgs) {
      n++;
      await prisma.waMessage.upsert({
        where: { providerMsgId: `demo:${d.key}:${n}` },
        create: {
          conversationId: conv.id,
          direction: m.dir,
          type: 'TEXT',
          body: m.body,
          providerMsgId: `demo:${d.key}:${n}`,
          status: m.dir === 'IN' ? 'DELIVERED' : 'READ',
          timestamp: at(m.hoursAgo),
          sentById: m.dir === 'OUT' ? ops.id : null,
        },
        update: {},
      });
    }
  }

  // A few notifications for the demo users (bell and inbox). Idempotent: each demo item is keyed by its type, so a re-run
  // never duplicates it, and it uses the real event types of the catalogue so mute and filters behave.
  const users = await prisma.user.findMany({
    where: {
      OR: [
        { email: 'exec.mumbai@atol.local' },
        { email: 'bm.mumbai@atol.local' },
        { email: 'admin@atol.local' },
      ],
    },
    select: { id: true },
  });
  // earlier seeds used a `demo.` type prefix; those rows are replaced by the catalogue types below
  await prisma.notification.deleteMany({ where: { type: { startsWith: 'demo.' } } });
  const base = [
    {
      type: 'wa.message_assigned',
      titleKey: 'notif.wa.message_assigned.title',
      bodyKey: 'notif.wa.message_assigned.body',
      severity: 'INFO' as const,
      deepLink: '/whatsapp',
      ago: 2,
      read: false,
    },
    {
      type: 'task.assigned',
      titleKey: 'notif.task.assigned.title',
      bodyKey: 'notif.task.assigned.body',
      severity: 'INFO' as const,
      params: { reqNo: 'PLC-DEMO-001' },
      deepLink: '/tasks',
      ago: 5,
      read: false,
    },
    {
      type: 'escalation.raised',
      titleKey: 'notif.escalation.raised.title',
      bodyKey: 'notif.escalation.raised.body',
      severity: 'CRITICAL' as const,
      params: { reqNo: 'PLC-DEMO-001', level: 1 },
      deepLink: '/tasks',
      ago: 8,
      read: false,
    },
    {
      type: 'wa.template',
      titleKey: 'notif.wa.template_status.title',
      bodyKey: 'notif.wa.template_status.body',
      severity: 'WARN' as const,
      params: { code: 'requirement_posted', language: 'HI', status: 'PENDING' },
      deepLink: '/whatsapp/templates',
      ago: 26,
      read: false,
    },
    {
      type: 'wa.budget',
      titleKey: 'notif.wa.budget_80.title',
      bodyKey: 'notif.wa.budget_80.body',
      severity: 'WARN' as const,
      params: { percent: 80, month: '2026-12' },
      deepLink: '/whatsapp/log',
      ago: 50,
      read: true,
    },
  ];
  for (const u of users) {
    // the demo marker lives in the entity type so real notifications of the same type are never mistaken for it
    for (const b of base) {
      const exists = await prisma.notification.count({
        where: { userId: u.id, type: b.type, entityType: 'DemoSeed' },
      });
      if (exists) continue;
      await prisma.notification.create({
        data: {
          userId: u.id,
          type: b.type,
          titleKey: b.titleKey,
          bodyKey: b.bodyKey,
          severity: b.severity,
          params: 'params' in b ? b.params : undefined,
          deepLink: b.deepLink,
          entityType: 'DemoSeed',
          readAt: b.read ? new Date(now - (b.ago - 1) * HOUR) : null,
          createdAt: new Date(now - b.ago * HOUR),
        },
      });
    }
  }
}
