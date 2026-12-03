import { PrismaClient, VendorType } from '@prisma/client';

/**
 * Demo supply network (M05): vendors with Hindi-friendly firm names, contacts with consent, route mapping on the
 * seeded routes, own-fleet vehicles for the Mumbai branch, drivers. Idempotent (upserts / find-or-create).
 * Demo data only: seed.ts skips it in production.
 */
interface Org {
  branches: Record<string, { id: string }>;
  regions: Record<string, string>;
}

interface VendorSeed {
  code: string;
  type: VendorType;
  firm: string;
  branch: string;
  city: string;
  contact: [name: string, mobile: string];
  routes: {
    from: string;
    to: string;
    preferred?: boolean;
    withReturn?: boolean;
    types?: string[];
  }[];
  regionRoutes?: { origin?: string; dest?: string }[];
  owners?: string[];
  app?: boolean;
}

// vehicle type keys are "CATEGORY name", e.g. "CONTAINER 20ft"
const VENDORS: VendorSeed[] = [
  {
    code: 'SV-OWN-1',
    type: 'OWNER',
    firm: 'Jai Bhawani Roadlines',
    branch: 'MUM',
    city: 'Mumbai',
    contact: ['Ramesh Patil', '919920100001'],
    routes: [
      { from: 'Mumbai', to: 'Delhi', preferred: true, types: ['CONTAINER 20ft', 'CONTAINER 24ft'] },
    ],
    app: true,
  },
  {
    code: 'SV-OWN-2',
    type: 'OWNER',
    firm: 'Shree Khodiyar Transport',
    branch: 'MUM',
    city: 'Ahmedabad',
    contact: ['Bharatbhai Desai', '919920100002'],
    routes: [{ from: 'Mumbai', to: 'Ahmedabad', withReturn: true }],
  },
  {
    code: 'SV-OWN-3',
    type: 'OWNER',
    firm: 'Sardar Carriers',
    branch: 'DEL',
    city: 'Delhi',
    contact: ['Gurpreet Singh', '919920100003'],
    routes: [{ from: 'Delhi', to: 'Mumbai' }],
    owners: [],
  },
  {
    code: 'SV-BRK-1',
    type: 'BROKER',
    firm: 'Maa Durga Logistics',
    branch: 'MUM',
    city: 'Mumbai',
    contact: ['Sunil Yadav', '919920100004'],
    routes: [
      { from: 'Mumbai', to: 'Delhi', preferred: true },
      { from: 'Mumbai', to: 'Pune', withReturn: true },
    ],
    owners: ['SV-OWN-1', 'SV-OWN-2'],
    app: true,
  },
  {
    code: 'SV-BRK-2',
    type: 'BROKER',
    firm: 'Balaji Cargo Movers',
    branch: 'DEL',
    city: 'Delhi',
    contact: ['Anil Kumar Gupta', '919920100005'],
    routes: [{ from: 'Delhi', to: 'Jaipur', withReturn: true }],
    regionRoutes: [{ origin: 'DEL-R' }],
  },
  {
    code: 'SV-BRK-3',
    type: 'BROKER',
    firm: 'Ganpati Freight Agency',
    branch: 'PUN',
    city: 'Pune',
    contact: ['Vikas Jadhav', '919920100006'],
    routes: [],
    regionRoutes: [{ origin: 'MUM-R', dest: 'DEL-R' }],
  },
  {
    code: 'SV-BO-1',
    type: 'BROKER_OWNER',
    firm: 'Om Sai Transport Co',
    branch: 'MUM',
    city: 'Mumbai',
    contact: ['Mahesh Shinde', '919920100007'],
    routes: [
      { from: 'Mumbai', to: 'Delhi' },
      { from: 'Mumbai', to: 'Ahmedabad' },
    ],
    owners: ['SV-OWN-3'],
    app: true,
  },
  {
    code: 'SV-BO-2',
    type: 'BROKER_OWNER',
    firm: 'Kaveri Lorry Service',
    branch: 'CHE',
    city: 'Chennai',
    contact: ['Murugan Selvam', '919920100008'],
    routes: [{ from: 'Chennai', to: 'Bengaluru', withReturn: true }],
  },
];

const OWN_FLEET = [
  {
    regNo: 'MH04AB1234',
    type: 'CONTAINER 20ft',
    city: 'Mumbai',
    driver: ['Santosh Kamble', '919930200001'],
  },
  {
    regNo: 'MH04CD5678',
    type: 'CONTAINER 24ft',
    city: 'Mumbai',
    driver: ['Rajesh Mane', '919930200002'],
  },
  {
    regNo: 'MH43EF9012',
    type: 'OPEN 20ft',
    city: 'Mumbai',
    driver: ['Dinesh More', '919930200003'],
  },
];

export async function seedSupply(prisma: PrismaClient, org: Org): Promise<void> {
  const loc = async (name: string) =>
    (await prisma.location.findFirstOrThrow({ where: { name }, select: { id: true } })).id;
  const typeId = new Map<string, string>();
  for (const t of await prisma.vehicleType.findMany()) typeId.set(`${t.category} ${t.name}`, t.id);
  const now = new Date();

  const ids = new Map<string, string>();
  for (const v of VENDORS) {
    const branchId = (org.branches[v.branch] as { id: string }).id;
    const vendor = await prisma.vendor.upsert({
      where: { code: v.code },
      create: {
        code: v.code,
        type: v.type,
        firm: v.firm,
        status: 'ACTIVE',
        appStatus: v.app ? 'ACTIVE' : 'NOT_INVITED',
        language: 'HI',
        baseLocationId: await loc(v.city),
        onboardingBranchId: branchId,
        score: 60 + (v.code.charCodeAt(v.code.length - 1) % 30),
        lastActivityAt: now,
        approvedAt: now,
      },
      update: { status: 'ACTIVE', onboardingBranchId: branchId },
    });
    ids.set(v.code, vendor.id);
    await prisma.vendorContact.upsert({
      where: { mobile: v.contact[1] },
      create: {
        vendorId: vendor.id,
        name: v.contact[0],
        mobile: v.contact[1],
        whatsapp: v.contact[1],
        isPrimary: true,
        waOptInAt: now,
      },
      update: { vendorId: vendor.id },
    });

    const wanted: {
      routeId: string | null;
      originRegionId: string | null;
      destRegionId: string | null;
      isPreferred: boolean;
      vehicleTypeIds: string[];
    }[] = [];
    for (const r of v.routes) {
      const types = (r.types ?? []).map((k) => typeId.get(k)).filter((x): x is string => !!x);
      const pairs: [string, string][] = [[r.from, r.to]];
      if (r.withReturn) pairs.push([r.to, r.from]);
      for (const [from, to] of pairs) {
        const route = await prisma.route.findFirstOrThrow({
          where: { originId: await loc(from), destinationId: await loc(to) },
          select: { id: true },
        });
        wanted.push({
          routeId: route.id,
          originRegionId: null,
          destRegionId: null,
          isPreferred: !!r.preferred && from === r.from,
          vehicleTypeIds: types,
        });
      }
    }
    for (const rr of v.regionRoutes ?? [])
      wanted.push({
        routeId: null,
        originRegionId: rr.origin ? (org.regions[rr.origin] ?? null) : null,
        destRegionId: rr.dest ? (org.regions[rr.dest] ?? null) : null,
        isPreferred: false,
        vehicleTypeIds: [],
      });
    for (const w of wanted) {
      const found = await prisma.vendorRoute.findFirst({
        where: {
          vendorId: vendor.id,
          routeId: w.routeId,
          originRegionId: w.originRegionId,
          destRegionId: w.destRegionId,
        },
      });
      if (!found)
        await prisma.vendorRoute.create({
          data: {
            vendorId: vendor.id,
            ...w,
            approvedBranchId: w.isPreferred ? branchId : null,
          },
        });
    }
  }

  for (const v of VENDORS) {
    for (const ownerCode of v.owners ?? []) {
      const ownerId = ids.get(ownerCode) as string;
      const brokerId = ids.get(v.code) as string;
      await prisma.ownerBrokerLink.upsert({
        where: { ownerId_brokerId: { ownerId, brokerId } },
        create: { ownerId, brokerId, since: now },
        update: { isActive: true },
      });
    }
  }

  // Own fleet (Mumbai branch) with drivers
  const mum = (org.branches['MUM'] as { id: string }).id;
  for (const f of OWN_FLEET) {
    const vehicleTypeId = typeId.get(f.type) as string;
    const driverMobile = f.driver[1] as string;
    let driver = await prisma.driver.findFirst({ where: { mobile: driverMobile } });
    driver ??= await prisma.driver.create({
      data: {
        name: f.driver[0] as string,
        mobile: driverMobile,
        licenceNo: `MH04${f.regNo.slice(-4)}2020`,
        licenceExpiry: new Date(Date.UTC(now.getUTCFullYear() + 2, 5, 30)),
        isOwnFleet: true,
        homeBranchId: mum,
      },
    });
    const vehicle = await prisma.vehicle.upsert({
      where: { regNo: f.regNo },
      create: {
        regNo: f.regNo,
        vehicleTypeId,
        isOwnFleet: true,
        homeBranchId: mum,
        currentLocationId: await loc(f.city),
        status: 'AVAILABLE',
      },
      update: { homeBranchId: mum },
    });
    const logs = await prisma.ownFleetStatusLog.count({ where: { vehicleId: vehicle.id } });
    if (!logs)
      await prisma.ownFleetStatusLog.create({
        data: {
          vehicleId: vehicle.id,
          status: 'AVAILABLE',
          locationId: await loc(f.city),
          driverId: driver.id,
          fromAt: now,
        },
      });
  }

  // An owner's vehicle and driver
  const owner1 = ids.get('SV-OWN-1') as string;
  const reg = 'MH12GH3456';
  await prisma.vehicle.upsert({
    where: { regNo: reg },
    create: {
      regNo: reg,
      vehicleTypeId: typeId.get('CONTAINER 20ft') as string,
      ownerVendorId: owner1,
    },
    update: {},
  });
  if (!(await prisma.driver.findFirst({ where: { mobile: '919930200010' } })))
    await prisma.driver.create({
      data: {
        name: 'Prakash Jagtap',
        mobile: '919930200010',
        licenceNo: 'MH1220190012345',
        vendorId: owner1,
      },
    });
}
