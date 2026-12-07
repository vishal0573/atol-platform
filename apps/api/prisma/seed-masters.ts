import { Prisma, PrismaClient, ReasonType, VehicleCategory } from '@prisma/client';

/**
 * Demo master data (M02 / M01 extras). Every write is an upsert or find-or-create, so re-running is safe.
 * Called from seed.ts after the org structure exists.
 */

type Loc = {
  name: string;
  hi: string;
  state: string;
  district?: string;
  pin: string;
  lat: number;
  lng: number;
  aliases: string[];
};

const LOCATIONS: Loc[] = [
  {
    name: 'Mumbai',
    hi: 'मुंबई',
    state: 'Maharashtra',
    district: 'Mumbai',
    pin: '400001',
    lat: 18.9387,
    lng: 72.8353,
    aliases: ['Bombay', 'मुंबई'],
  },
  {
    name: 'Pune',
    hi: 'पुणे',
    state: 'Maharashtra',
    district: 'Pune',
    pin: '411001',
    lat: 18.5204,
    lng: 73.8567,
    aliases: ['Poona', 'पुणे'],
  },
  {
    name: 'Nashik',
    hi: 'नाशिक',
    state: 'Maharashtra',
    district: 'Nashik',
    pin: '422001',
    lat: 19.9975,
    lng: 73.7898,
    aliases: ['Nasik', 'नासिक'],
  },
  {
    name: 'Nagpur',
    hi: 'नागपुर',
    state: 'Maharashtra',
    district: 'Nagpur',
    pin: '440001',
    lat: 21.1458,
    lng: 79.0882,
    aliases: ['नागपुर'],
  },
  {
    name: 'Delhi',
    hi: 'दिल्ली',
    state: 'Delhi',
    district: 'New Delhi',
    pin: '110001',
    lat: 28.6139,
    lng: 77.209,
    aliases: ['New Delhi', 'नई दिल्ली', 'दिल्ली'],
  },
  {
    name: 'Gurugram',
    hi: 'गुरुग्राम',
    state: 'Haryana',
    district: 'Gurugram',
    pin: '122001',
    lat: 28.4595,
    lng: 77.0266,
    aliases: ['Gurgaon', 'गुड़गांव'],
  },
  {
    name: 'Jaipur',
    hi: 'जयपुर',
    state: 'Rajasthan',
    district: 'Jaipur',
    pin: '302001',
    lat: 26.9124,
    lng: 75.7873,
    aliases: ['जयपुर'],
  },
  {
    name: 'Ahmedabad',
    hi: 'अहमदाबाद',
    state: 'Gujarat',
    district: 'Ahmedabad',
    pin: '380001',
    lat: 23.0225,
    lng: 72.5714,
    aliases: ['Amdavad', 'अहमदाबाद'],
  },
  {
    name: 'Surat',
    hi: 'सूरत',
    state: 'Gujarat',
    district: 'Surat',
    pin: '395003',
    lat: 21.1702,
    lng: 72.8311,
    aliases: ['सूरत'],
  },
  {
    name: 'Chennai',
    hi: 'चेन्नई',
    state: 'Tamil Nadu',
    district: 'Chennai',
    pin: '600001',
    lat: 13.0827,
    lng: 80.2707,
    aliases: ['Madras', 'चेन्नई'],
  },
  {
    name: 'Bengaluru',
    hi: 'बेंगलुरु',
    state: 'Karnataka',
    district: 'Bengaluru Urban',
    pin: '560001',
    lat: 12.9716,
    lng: 77.5946,
    aliases: ['Bangalore', 'Blr', 'बेंगलुरु', 'बैंगलोर'],
  },
  {
    name: 'Hyderabad',
    hi: 'हैदराबाद',
    state: 'Telangana',
    district: 'Hyderabad',
    pin: '500001',
    lat: 17.385,
    lng: 78.4867,
    aliases: ['Hyd', 'हैदराबाद'],
  },
  {
    name: 'Kolkata',
    hi: 'कोलकाता',
    state: 'West Bengal',
    district: 'Kolkata',
    pin: '700001',
    lat: 22.5726,
    lng: 88.3639,
    aliases: ['Calcutta', 'कोलकाता'],
  },
  {
    name: 'Lucknow',
    hi: 'लखनऊ',
    state: 'Uttar Pradesh',
    district: 'Lucknow',
    pin: '226001',
    lat: 26.8467,
    lng: 80.9462,
    aliases: ['लखनऊ'],
  },
  {
    name: 'Indore',
    hi: 'इंदौर',
    state: 'Madhya Pradesh',
    district: 'Indore',
    pin: '452001',
    lat: 22.7196,
    lng: 75.8577,
    aliases: ['इंदौर'],
  },
];

const PINCODES = [
  {
    pin: '400001',
    officeName: 'Mumbai GPO',
    district: 'Mumbai',
    state: 'Maharashtra',
    lat: 18.9387,
    lng: 72.8353,
  },
  {
    pin: '411001',
    officeName: 'Pune City',
    district: 'Pune',
    state: 'Maharashtra',
    lat: 18.5204,
    lng: 73.8567,
  },
  {
    pin: '110001',
    officeName: 'Connaught Place',
    district: 'New Delhi',
    state: 'Delhi',
    lat: 28.6315,
    lng: 77.2167,
  },
  {
    pin: '560001',
    officeName: 'Bangalore GPO',
    district: 'Bengaluru Urban',
    state: 'Karnataka',
    lat: 12.9784,
    lng: 77.6099,
  },
  {
    pin: '600001',
    officeName: 'Chennai GPO',
    district: 'Chennai',
    state: 'Tamil Nadu',
    lat: 13.0878,
    lng: 80.2785,
  },
  {
    pin: '700001',
    officeName: 'Kolkata GPO',
    district: 'Kolkata',
    state: 'West Bengal',
    lat: 22.5726,
    lng: 88.3639,
  },
  {
    pin: '380001',
    officeName: 'Ahmedabad GPO',
    district: 'Ahmedabad',
    state: 'Gujarat',
    lat: 23.0258,
    lng: 72.5873,
  },
];

const VEHICLES: {
  category: VehicleCategory;
  name: string;
  lengthFt?: number;
  body?: string;
  axle?: string;
  capacityT?: number;
}[] = [
  { category: 'OPEN', name: '14ft', lengthFt: 14, body: 'Open', capacityT: 3.5 },
  { category: 'OPEN', name: '17ft', lengthFt: 17, body: 'Open', capacityT: 7 },
  { category: 'OPEN', name: '20ft', lengthFt: 20, body: 'Open', capacityT: 9 },
  { category: 'OPEN', name: '24ft', lengthFt: 24, body: 'Open', capacityT: 15 },
  { category: 'CONTAINER', name: '20ft', lengthFt: 20, body: 'Closed', capacityT: 9 },
  { category: 'CONTAINER', name: '24ft', lengthFt: 24, body: 'Closed', capacityT: 15 },
  {
    category: 'CONTAINER',
    name: '32ft SXL',
    lengthFt: 32,
    body: 'Closed',
    axle: 'Single',
    capacityT: 7,
  },
  {
    category: 'CONTAINER',
    name: '32ft MXL',
    lengthFt: 32,
    body: 'Closed',
    axle: 'Multi',
    capacityT: 15,
  },
  {
    category: 'TRAILER',
    name: '40ft Trailer',
    lengthFt: 40,
    body: 'Flatbed',
    axle: 'Multi',
    capacityT: 30,
  },
  {
    category: 'TRAILER',
    name: '40ft Low-bed Trailer',
    lengthFt: 40,
    body: 'Low-bed',
    axle: 'Multi',
    capacityT: 35,
  },
];

const REASONS: [ReasonType, string, string, string][] = [
  ['CANCEL', 'CLIENT_CANCELLED', 'Client cancelled the load', 'ग्राहक ने लोड रद्द किया'],
  ['CANCEL', 'DUPLICATE_ENQUIRY', 'Duplicate enquiry', 'दोहराई गई इन्क्वायरी'],
  ['CANCEL', 'WRONG_DETAILS', 'Wrong details entered', 'गलत जानकारी दर्ज हुई'],
  ['FAIL', 'NO_VEHICLE', 'No vehicle available', 'गाड़ी उपलब्ध नहीं'],
  ['FAIL', 'VEHICLE_BREAKDOWN', 'Vehicle breakdown', 'गाड़ी खराब हुई'],
  ['FAIL', 'VENDOR_NO_SHOW', 'Vendor did not arrive', 'वेंडर नहीं पहुँचा'],
  ['LOST', 'RATE_HIGH', 'Our rate was higher', 'हमारा रेट ज़्यादा था'],
  ['LOST', 'COMPETITOR', 'Gone to a competitor', 'प्रतिस्पर्धी को चला गया'],
  ['LOST', 'RATE_NOT_UPDATED', 'Rate not sent in time', 'रेट समय पर नहीं भेजा'],
  ['LOST', 'NO_RESPONSE', 'Client did not respond', 'ग्राहक ने जवाब नहीं दिया'],
  ['BLACKLIST', 'FRAUD', 'Fraud or fake documents', 'धोखाधड़ी या नकली कागज़ात'],
  ['BLACKLIST', 'CARGO_DAMAGE', 'Cargo damage or theft', 'माल को नुकसान या चोरी'],
  ['BLACKLIST', 'REPEATED_BACKOUT', 'Repeated back-outs', 'बार-बार मना करना'],
  ['LATE_QUOTE', 'LOW_SUPPLY', 'Low supply on the route', 'रूट पर गाड़ियाँ कम'],
  ['LATE_QUOTE', 'VENDOR_SLOW', 'Vendors replied late', 'वेंडरों ने देर से जवाब दिया'],
  ['CLOSE', 'COMPLETED', 'Completed', 'पूरा हुआ'],
  ['BACKOUT', 'BETTER_LOAD', 'Got a better load', 'बेहतर लोड मिला'],
  ['BACKOUT', 'RATE_DISPUTE', 'Rate dispute', 'रेट पर विवाद'],
  ['PAUSE', 'AWAITING_CLIENT', 'Waiting for the client', 'ग्राहक का इंतज़ार'],
  ['PAUSE', 'AWAITING_DOCS', 'Waiting for documents', 'कागज़ात का इंतज़ार'],
];

const ROUTES: [string, string, number][] = [
  ['Mumbai', 'Delhi', 1400],
  ['Mumbai', 'Pune', 150],
  ['Mumbai', 'Ahmedabad', 530],
  ['Delhi', 'Jaipur', 280],
  ['Chennai', 'Bengaluru', 345],
  ['Kolkata', 'Delhi', 1530],
];

const CLIENTS = [
  {
    code: 'DEMO-C1',
    name: 'Shree Ganesh Industries',
    city: 'Mumbai',
    gstin: '27AAPFU0939F1ZV',
    contact: ['Ramesh Patil', '919811100001'],
  },
  {
    code: 'DEMO-C2',
    name: 'Bharat Auto Components',
    city: 'Pune',
    gstin: null,
    contact: ['Sunita Kulkarni', '919811100002'],
  },
  {
    code: 'DEMO-C3',
    name: 'Rajdhani Foods Pvt Ltd',
    city: 'Delhi',
    gstin: null,
    contact: ['Amit Sharma', '919811100003'],
  },
];

export async function seedMasters(
  prisma: PrismaClient,
  org: {
    levelIds: Map<number, string>;
    verticalIds: Map<string, string>;
    branches: Record<string, { id: string }>;
    zones: Record<string, string>;
  },
): Promise<void> {
  // Locations, with Hindi names as aliases so Hindi search resolves to the canonical city
  const locIds = new Map<string, string>();
  for (const l of LOCATIONS) {
    const aliases = [...new Set([...l.aliases, l.hi])];
    const row = await prisma.location.upsert({
      where: { name_state: { name: l.name, state: l.state } },
      create: {
        name: l.name,
        state: l.state,
        district: l.district,
        pin: l.pin,
        lat: l.lat,
        lng: l.lng,
        aliases,
      },
      update: { district: l.district, pin: l.pin, aliases },
      select: { id: true },
    });
    locIds.set(l.name, row.id);
  }

  for (const p of PINCODES) {
    await prisma.pincode.upsert({
      where: { pin_officeName: { pin: p.pin, officeName: p.officeName } },
      create: { ...p, datasetVersion: 'demo' },
      update: {},
    });
  }

  // Branch cities
  for (const [code, city] of [
    ['MUM', 'Mumbai'],
    ['PUN', 'Pune'],
    ['DEL', 'Delhi'],
    ['CHE', 'Chennai'],
    ['KOL', 'Kolkata'],
  ] as const) {
    const b = org.branches[code];
    if (b)
      await prisma.branch.update({ where: { id: b.id }, data: { locationId: locIds.get(city) } });
  }

  // Working hours: Mon-Sat 09:30-18:30, Sunday off (doc 04); weekday 0 = Sunday
  for (const b of Object.values(org.branches)) {
    for (let weekday = 0; weekday <= 6; weekday++) {
      await prisma.branchWorkingHour.upsert({
        where: { branchId_weekday: { branchId: b.id, weekday } },
        create: {
          branchId: b.id,
          weekday,
          opensAt: '09:30',
          closesAt: '18:30',
          isOff: weekday === 0,
        },
        update: {},
      });
    }
  }

  // Company-wide national holidays for the current and next year
  const year = new Date().getUTCFullYear();
  for (const y of [year, year + 1]) {
    for (const [md, name] of [
      ['01-26', 'Republic Day'],
      ['08-15', 'Independence Day'],
      ['10-02', 'Gandhi Jayanti'],
    ] as const) {
      const date = new Date(`${y}-${md}T00:00:00.000Z`);
      const found = await prisma.holiday.findFirst({
        where: { date, zoneId: null, branchId: null, name },
      });
      if (!found) await prisma.holiday.create({ data: { date, name } });
    }
  }

  // Vehicle types
  for (const v of VEHICLES) {
    await prisma.vehicleType.upsert({
      where: { category_name: { category: v.category, name: v.name } },
      create: v,
      update: {},
    });
  }

  // Reason codes (EN + HI)
  for (const [type, code, label, labelHi] of REASONS) {
    await prisma.reasonCode.upsert({
      where: { type_code: { type, code } },
      create: { type, code, label, labelHi },
      update: { label, labelHi },
    });
  }

  // Routes with return routes
  const upsertRoute = async (from: string, to: string, km: number, returnRouteId?: string) => {
    const originId = locIds.get(from) as string;
    const destinationId = locIds.get(to) as string;
    return prisma.route.upsert({
      where: { originId_destinationId: { originId, destinationId } },
      create: {
        originId,
        destinationId,
        distanceKm: new Prisma.Decimal(km),
        distanceSource: 'MANUAL',
        returnRouteId,
      },
      update: {},
      select: { id: true },
    });
  };
  for (const [from, to, km] of ROUTES) {
    const fwd = await upsertRoute(from, to, km);
    const back = await upsertRoute(to, from, km, fwd.id);
    await prisma.route.update({ where: { id: fwd.id }, data: { returnRouteId: back.id } });
  }

  // Marketing demo employee as client account owner
  const marketing = org.verticalIds.get('MARKETING') as string;
  const lvl9 = org.levelIds.get(9) as string;
  let desig = await prisma.designation.findFirst({
    where: { name: 'Marketing Executive', levelId: lvl9 },
  });
  desig ??= await prisma.designation.create({
    data: { name: 'Marketing Executive', levelId: lvl9, verticalId: marketing },
  });
  const mum = org.branches['MUM'] as { id: string };
  const owner = await prisma.employee.upsert({
    where: { mobile: '919800000004' },
    create: {
      code: 'EMP-0004',
      name: 'Mumbai Marketing Executive',
      mobile: '919800000004',
      email: 'mkt.mumbai@atol.local',
      verticalId: marketing,
      designationId: desig.id,
      scopeType: 'BRANCH',
      scopeId: mum.id,
      homeBranchId: mum.id,
    },
    update: {},
  });

  // Demo clients
  for (const c of CLIENTS) {
    const client = await prisma.client.upsert({
      where: { code: c.code },
      create: {
        code: c.code,
        name: c.name,
        gstin: c.gstin,
        cityId: locIds.get(c.city),
        accountOwnerId: owner.id,
      },
      update: {},
    });
    const hasContact = await prisma.clientContact.findFirst({ where: { clientId: client.id } });
    if (!hasContact) {
      await prisma.clientContact.create({
        data: {
          clientId: client.id,
          name: c.contact[0] as string,
          mobile: c.contact[1],
          isPrimary: true,
        },
      });
    }
  }
}
