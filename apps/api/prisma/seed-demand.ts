import { PrismaClient } from '@prisma/client';

type Hasher = (plain: string) => Promise<string>;

const HOUR = 3_600_000;

/**
 * Demo enquiries and placements for Mumbai (idempotent: fixed `*-DEMO-nnn` numbers, upserts by number; allocation
 * lines by placement + line). Runs after the master and supply seeds. Never used in production.
 */
export async function seedDemand(
  prisma: PrismaClient,
  roleIds: Map<string, string>,
  hash: Hasher,
  /** Password for the demo sign-in; the UAT demo mode passes its own instead of the published one. */
  password = 'Demo@12345',
): Promise<void> {
  const mumbai = await prisma.branch.findFirstOrThrow({ where: { code: 'MUM' } });
  const ops = await prisma.employee.findUniqueOrThrow({
    where: { email: 'exec.mumbai@atol.local' },
  });
  const mkt = await prisma.employee.findUniqueOrThrow({
    where: { email: 'mkt.mumbai@atol.local' },
  });

  // sign-in for the marketing executive (owner of the demo enquiries)
  const mktUser = await prisma.user.upsert({
    where: { employeeId: mkt.id },
    create: {
      type: 'STAFF',
      employeeId: mkt.id,
      mobile: mkt.mobile,
      email: 'mkt.mumbai@atol.local',
      passwordHash: await hash(password),
      language: 'EN',
    },
    update: { status: 'ACTIVE', failedLogins: 0, lockedUntil: null },
  });
  const mktRole = roleIds.get('MKT_EXEC');
  if (mktRole) {
    await prisma.userRole.upsert({
      where: { userId_roleId: { userId: mktUser.id, roleId: mktRole } },
      create: { userId: mktUser.id, roleId: mktRole },
      update: {},
    });
  }

  const client = await prisma.client.findFirstOrThrow({ where: { code: 'DEMO-C1' } });
  const contact = await prisma.clientContact.findFirst({ where: { clientId: client.id } });
  const locId = async (n: string) =>
    (await prisma.location.findFirstOrThrow({ where: { name: n } })).id;
  const route = async (from: string, to: string) =>
    prisma.route.findFirstOrThrow({
      where: { originId: await locId(from), destinationId: await locId(to) },
    });
  const mumPune = await route('Mumbai', 'Pune');
  const mumAhd = await route('Mumbai', 'Ahmedabad');
  const vt = await prisma.vehicleType.findMany({
    where: { isActive: true },
    orderBy: { name: 'asc' },
    take: 2,
  });
  const truck = vt[0]?.id as string;
  const truck2 = (vt[1] ?? vt[0])?.id as string;
  const now = Date.now();

  const enquiry = async (
    number: string,
    d: Record<string, unknown>,
    lines: {
      routeId: string;
      vehicleTypeId: string;
      qty: number;
      loadingAt: Date;
      targetRatePaise?: bigint;
    }[],
  ) => {
    const base = {
      clientId: client.id,
      clientContactId: contact?.id,
      branchId: mumbai.id,
      ownerId: mkt.id,
      createdBy: mktUser.id,
      ...d,
    } as never;
    const e = await prisma.enquiry.upsert({
      where: { number },
      create: { number, ...(base as object) } as never,
      update: {},
    });
    if (!(await prisma.enquiryLine.count({ where: { enquiryId: e.id } }))) {
      await prisma.enquiryLine.createMany({
        data: lines.map((l, i) => ({
          ...l,
          enquiryId: e.id,
          lineNo: i + 1,
          createdBy: mktUser.id,
        })),
      });
    }
    return e;
  };

  await enquiry(
    'ENQ-DEMO-001',
    { type: 'SINGLE', status: 'DRAFT', remarks: 'Demo: draft, not yet posted' },
    [
      {
        routeId: mumPune.id,
        vehicleTypeId: truck,
        qty: 1,
        loadingAt: new Date(now + 48 * HOUR),
        targetRatePaise: 1800000n,
      },
    ],
  );
  await enquiry(
    'ENQ-DEMO-002',
    {
      type: 'MULTIPLE',
      status: 'POSTED',
      priority: 'URGENT',
      postedAt: new Date(now - 1 * HOUR),
      quoteDeadlineAt: new Date(now + 3 * HOUR),
      remarks: 'Demo: posted, waiting for quotes',
    },
    [
      { routeId: mumPune.id, vehicleTypeId: truck, qty: 2, loadingAt: new Date(now + 24 * HOUR) },
      { routeId: mumAhd.id, vehicleTypeId: truck2, qty: 1, loadingAt: new Date(now + 30 * HOUR) },
    ],
  );
  await enquiry(
    'ENQ-DEMO-003',
    {
      type: 'SINGLE',
      status: 'RATE_NOT_UPDATED',
      postedAt: new Date(now - 30 * HOUR),
      quoteDeadlineAt: new Date(now - 26 * HOUR),
      firstQuoteAt: new Date(now - 28 * HOUR),
      rateDueAt: new Date(now - 24 * HOUR),
      clientRatePaise: 2250000n,
      remarks: 'Demo: quotes in, rate to client overdue (flagged)',
    },
    [
      {
        routeId: mumAhd.id,
        vehicleTypeId: truck,
        qty: 1,
        loadingAt: new Date(now + 20 * HOUR),
        targetRatePaise: 2200000n,
      },
    ],
  );
  await enquiry(
    'ENQ-DEMO-004',
    {
      type: 'RFQ',
      duration: 'M6',
      status: 'POSTED',
      postedAt: new Date(now - 2 * HOUR),
      quoteDeadlineAt: new Date(now + 3 * 24 * HOUR),
      contractMonths: 6,
      contractMonthlyQty: 20,
      remarks: 'Demo: six month RFQ, internal only',
    },
    [
      {
        routeId: mumPune.id,
        vehicleTypeId: truck,
        qty: 20,
        loadingAt: new Date(now + 10 * 24 * HOUR),
      },
    ],
  );

  const placement = async (number: string, d: Record<string, unknown>) =>
    prisma.placement.upsert({
      where: { number },
      create: {
        number,
        clientId: client.id,
        branchId: mumbai.id,
        ownerId: ops.id,
        routeId: mumPune.id,
        vehicleTypeId: truck,
        createdBy: mktUser.id,
        ...(d as object),
      } as never,
      update: {},
    });

  await placement('PLC-DEMO-001', {
    qtyRequired: 3,
    status: 'POSTED',
    postedAt: new Date(now - HOUR),
    loadingAt: new Date(now + 20 * HOUR),
    deadlineAt: new Date(now + 6 * HOUR),
    quoteDeadlineAt: new Date(now + 3 * HOUR),
    loadingPoint: 'Bhiwandi warehouse',
    unloadingPoint: 'Chakan MIDC',
    clientRatePaise: 2000000n,
  });
  const partial = await placement('PLC-DEMO-002', {
    qtyRequired: 5,
    qtyConfirmed: 3,
    status: 'PARTIALLY_PLACED',
    priority: 'URGENT',
    postedAt: new Date(now - 5 * HOUR),
    loadingAt: new Date(now + 8 * HOUR),
    deadlineAt: new Date(now + 4 * HOUR),
    loadingPoint: 'Taloja MIDC',
    unloadingPoint: 'Hinjewadi',
    clientRatePaise: 1900000n,
  });
  const vendors = await prisma.vendor.findMany({
    where: { code: { in: ['SV-OWN-1', 'SV-BRK-1'] } },
    orderBy: { code: 'asc' },
  });
  const lines = [
    { v: vendors[0], reg: 'MH04AB1201', drv: 'Santosh Yadav', mob: '919822200001' },
    { v: vendors[0], reg: 'MH04AB1202', drv: 'Ravi Shinde', mob: '919822200002' },
    { v: vendors[1], reg: 'MH43CD7788', drv: 'Imran Sheikh', mob: '919822200003' },
  ];
  for (const [i, l] of lines.entries()) {
    if (!l.v) continue;
    await prisma.placementAllocation.upsert({
      where: { placementId_lineNo: { placementId: partial.id, lineNo: i + 1 } },
      create: {
        placementId: partial.id,
        lineNo: i + 1,
        source: (l.v.code ?? '').startsWith('SV-OWN') ? 'OWNER' : 'BROKER',
        vendorId: l.v.id,
        ratePaise: 1650000n,
        status: 'CONFIRMED',
        vehicleRegNo: l.reg,
        driverName: l.drv,
        driverMobile: l.mob,
        confirmedAt: new Date(now - 2 * HOUR),
        confirmedById: ops.id,
        createdBy: mktUser.id,
      },
      update: {},
    });
  }
}
