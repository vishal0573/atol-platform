import { PrismaClient } from '@prisma/client';

const DAY = 86_400_000;
const rupees = (n: number) => BigInt(n) * 100n;

/**
 * Demo quotes and rate history (idempotent; runs after the demand seed, never in production).
 *  - Completed placements PLC-DEMO-H01..H08 on Mumbai-Pune with rate_history rows, so the benchmark has data:
 *    sample rates in rupees (days ago): 17000 (3), 16500 (10), 18000 (40), 17500 (70), 16000 (130),
 *    15500 (260), 15000 (380), 19000 (500 - older than 12 months, only "last placed" ever sees it).
 *  - Quotes on PLC-DEMO-001 (3 vendors, one revised) and on ENQ-DEMO-002 line 1 (2 vendors).
 */
export async function seedQuotes(prisma: PrismaClient): Promise<void> {
  const now = Date.now();
  const mumbai = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
  const ops = await prisma.employee.findUniqueOrThrow({
    where: { email: 'exec.mumbai@atol.local' },
  });
  const client = await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } });
  const loc = async (n: string) =>
    (await prisma.location.findFirstOrThrow({ where: { name: n } })).id;
  const route = await prisma.route.findFirstOrThrow({
    where: { originId: await loc('Mumbai'), destinationId: await loc('Pune') },
  });
  const truck = await prisma.vehicleType.findFirstOrThrow({
    where: { isActive: true },
    orderBy: { name: 'asc' },
  });
  const vendors = await prisma.vendor.findMany({
    where: { code: { in: ['SV-OWN-1', 'SV-BRK-1', 'DEMO-V1'] } },
    orderBy: { code: 'asc' },
  });
  const byCode = new Map(vendors.map((v) => [v.code as string, v]));
  const broker = byCode.get('SV-BRK-1');

  // ---------------------------------------------------------------- rate history
  const history: [number, number][] = [
    [3, 17000],
    [10, 16500],
    [40, 18000],
    [70, 17500],
    [130, 16000],
    [260, 15500],
    [380, 15000],
    [500, 19000],
  ];
  for (const [i, [daysAgo, rate]] of history.entries()) {
    const number = `PLC-DEMO-H0${i + 1}`;
    const at = new Date(now - daysAgo * DAY);
    const p = await prisma.placement.upsert({
      where: { number },
      create: {
        number,
        clientId: client.id,
        branchId: mumbai.id,
        ownerId: ops.id,
        routeId: route.id,
        vehicleTypeId: truck.id,
        qtyRequired: 1,
        qtyConfirmed: 1,
        status: 'COMPLETED',
        postedAt: new Date(at.getTime() - DAY),
        loadingAt: at,
        deadlineAt: new Date(at.getTime() - 3_600_000),
        closedAt: at,
        remarks: 'Demo: completed placement for rate benchmarks',
      },
      update: {},
    });
    if (await prisma.rateHistory.count({ where: { placementId: p.id } })) continue;
    const line = await prisma.placementAllocation.upsert({
      where: { placementId_lineNo: { placementId: p.id, lineNo: 1 } },
      create: {
        placementId: p.id,
        lineNo: 1,
        source: 'BROKER',
        vendorId: broker?.id,
        ratePaise: rupees(rate),
        status: 'COMPLETED',
        confirmedAt: at,
        completedAt: at,
      },
      update: {},
    });
    await prisma.rateHistory.create({
      data: {
        placedAt: at,
        placementId: p.id,
        allocationId: line.id,
        routeId: route.id,
        vehicleTypeId: truck.id,
        vendorId: broker?.id,
        branchId: mumbai.id,
        clientId: client.id,
        ratePaise: rupees(rate),
        sourceVehicle: 'BROKER',
      },
    });
  }

  // ---------------------------------------------------------------- demo quotes
  const plc = await prisma.placement.findUnique({ where: { number: 'PLC-DEMO-001' } });
  const enq = await prisma.enquiry.findUnique({
    where: { number: 'ENQ-DEMO-002' },
    include: { enquiryLines: { orderBy: { lineNo: 'asc' } } },
  });

  const recipient = async (
    target: { placementId?: string; enquiryId?: string },
    vendorId: string,
  ) => {
    const where = target.placementId
      ? { placementId_vendorId: { placementId: target.placementId, vendorId } }
      : { enquiryId_vendorId: { enquiryId: target.enquiryId as string, vendorId } };
    await prisma.requirementRecipient.upsert({
      where,
      create: {
        ...target,
        kind: 'VENDOR',
        vendorId,
        channel: 'WHATSAPP',
        contactStatus: 'QUOTED',
        deliveryStatus: 'DELIVERED',
        respondedAt: new Date(now - 30 * 60_000),
      },
      update: {},
    });
  };

  const quote = async (
    key: string,
    target: { placementId?: string; enquiryId?: string; enquiryLineId?: string },
    vendorId: string,
    rate: number,
    opts: { revisedFrom?: number; source?: 'APP' | 'PHONE'; qty?: number } = {},
  ) => {
    const source = opts.source ?? 'APP';
    const seeded = await prisma.quote.findUnique({ where: { clientRequestId: key } });
    if (seeded) {
      // re-seeding puts a demo quote back to its seeded rate and revision trail (undoes manual tweaks and tests)
      const wanted = opts.revisedFrom ? 2 : 1;
      if (
        seeded.ratePaise !== rupees(rate) ||
        seeded.revisionNo !== wanted ||
        seeded.status !== 'SUBMITTED'
      ) {
        await prisma.$transaction([
          prisma.quoteRevision.deleteMany({ where: { quoteId: seeded.id } }),
          prisma.quote.update({
            where: { id: seeded.id },
            data: {
              ratePaise: rupees(rate),
              qtyAvailable: opts.qty ?? 1,
              source,
              isAssisted: source === 'PHONE',
              revisionNo: wanted,
              status: 'SUBMITTED',
              lockedAt: null,
            },
          }),
          ...(opts.revisedFrom
            ? [
                prisma.quoteRevision.create({
                  data: {
                    quoteId: seeded.id,
                    revisionNo: 1,
                    ratePaise: rupees(opts.revisedFrom),
                    qtyAvailable: opts.qty ?? 1,
                    availability: 'NOW',
                    source,
                  },
                }),
              ]
            : []),
          prisma.quoteRevision.create({
            data: {
              quoteId: seeded.id,
              revisionNo: wanted,
              ratePaise: rupees(rate),
              qtyAvailable: opts.qty ?? 1,
              availability: 'NOW',
              source,
            },
          }),
        ]);
      }
      return;
    }
    const q = await prisma.quote.create({
      data: {
        ...target,
        vendorId,
        ratePaise: rupees(rate),
        qtyAvailable: opts.qty ?? 1,
        source,
        isAssisted: source === 'PHONE',
        revisionNo: opts.revisedFrom ? 2 : 1,
        clientRequestId: key,
        receivedAt: new Date(now - 20 * 60_000),
      },
    });
    const rev = (revisionNo: number, r: number) =>
      prisma.quoteRevision.create({
        data: {
          quoteId: q.id,
          revisionNo,
          ratePaise: rupees(r),
          qtyAvailable: opts.qty ?? 1,
          availability: 'NOW',
          source,
        },
      });
    if (opts.revisedFrom) await rev(1, opts.revisedFrom);
    await rev(opts.revisedFrom ? 2 : 1, rate);
  };

  if (plc && broker) {
    const own = byCode.get('SV-OWN-1');
    const demo = byCode.get('DEMO-V1');
    const set: [
      typeof broker | undefined,
      string,
      number,
      { revisedFrom?: number; source?: 'PHONE' },
    ][] = [
      [own, 'seed-plc1-own', 16800, {}],
      [broker, 'seed-plc1-brk', 17400, { revisedFrom: 18000 }],
      [demo, 'seed-plc1-demo', 17900, { source: 'PHONE' }],
    ];
    for (const [v, key, rate, o] of set) {
      if (!v) continue;
      await recipient({ placementId: plc.id }, v.id);
      await quote(key, { placementId: plc.id }, v.id, rate, o);
    }
    if (plc.status === 'POSTED')
      await prisma.placement.update({ where: { id: plc.id }, data: { status: 'QUOTES_RECEIVED' } });
  }
  const line = enq?.enquiryLines[0];
  if (enq && line && broker) {
    const own = byCode.get('SV-OWN-1');
    for (const [v, key, rate] of [
      [own, 'seed-enq2-own', 16200],
      [broker, 'seed-enq2-brk', 16900],
    ] as const) {
      if (!v) continue;
      await recipient({ enquiryId: enq.id }, v.id);
      await quote(key, { enquiryId: enq.id, enquiryLineId: line.id }, v.id, rate);
    }
    if (enq.status === 'POSTED') {
      await prisma.enquiry.update({
        where: { id: enq.id },
        data: { status: 'QUOTING', firstQuoteAt: new Date(now - 20 * 60_000) },
      });
    }
  }
}
