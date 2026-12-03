import { createReadStream } from 'node:fs';
import { PrismaClient } from '@prisma/client';
import { Workbook } from 'exceljs';

/**
 * Loads the India Post PIN directory from a CSV file you already have (this script never downloads anything).
 *
 *   pnpm pincodes:load <path/to/file.csv> [datasetVersion]
 *
 * Accepted headers (case-insensitive): pincode|pin, officename|office_name, district|districtname,
 * statename|state, latitude|lat, longitude|lng|long. Re-running is safe (duplicates are skipped).
 */

const BATCH = 2000;
const alias: Record<string, string[]> = {
  pin: ['pincode', 'pin', 'pin_code'],
  officeName: ['officename', 'office_name', 'office'],
  district: ['district', 'districtname', 'district_name'],
  state: ['statename', 'state', 'state_name'],
  lat: ['latitude', 'lat'],
  lng: ['longitude', 'lng', 'long'],
};

export interface PinRow {
  pin: string;
  officeName: string;
  district: string;
  state: string;
  lat: number | null;
  lng: number | null;
}

export function mapHeader(headers: string[]): Partial<Record<keyof PinRow, number>> {
  const norm = headers.map((h) => h.trim().toLowerCase().replace(/\s+/g, ''));
  const out: Partial<Record<keyof PinRow, number>> = {};
  for (const [key, names] of Object.entries(alias)) {
    const i = norm.findIndex((h) => names.includes(h));
    if (i >= 0) out[key as keyof PinRow] = i;
  }
  return out;
}

const title = (s: string) =>
  s.toLowerCase().replace(/(^|[\s(-])([a-z])/g, (_m, a: string, b: string) => a + b.toUpperCase());

function coord(v: string | undefined, lo: number, hi: number): number | null {
  const n = Number(v);
  return v && Number.isFinite(n) && n >= lo && n <= hi ? n : null;
}

/** Returns null for rows that cannot be loaded (bad PIN, missing office/state). */
export function toPinRow(
  cells: string[],
  map: Partial<Record<keyof PinRow, number>>,
): PinRow | null {
  const get = (k: keyof PinRow) =>
    map[k] === undefined ? undefined : cells[map[k] as number]?.trim();
  const pin = get('pin') ?? '';
  const officeName = get('officeName') ?? '';
  const state = get('state') ?? '';
  if (!/^[1-9][0-9]{5}$/.test(pin) || !officeName || !state) return null;
  return {
    pin,
    officeName: officeName.slice(0, 120),
    district: title(get('district') ?? '').slice(0, 100),
    state: title(state).slice(0, 60),
    lat: coord(get('lat'), 6, 38),
    lng: coord(get('lng'), 68, 98),
  };
}

async function main(): Promise<void> {
  const file = process.argv[2];
  if (!file) {
    console.error('Usage: pnpm pincodes:load <path/to/file.csv> [datasetVersion]');
    process.exitCode = 1;
    return;
  }
  const datasetVersion = (process.argv[3] ?? new Date().toISOString().slice(0, 10)).slice(0, 20);
  try {
    process.loadEnvFile('.env');
  } catch {
    /* env supplied by the shell */
  }
  const prisma = new PrismaClient();
  const sheet = await new Workbook().csv.read(createReadStream(file));
  let map: Partial<Record<keyof PinRow, number>> = {};
  let batch: PinRow[] = [];
  let loaded = 0;
  let skipped = 0;
  let bad = 0;
  const flush = async () => {
    if (!batch.length) return;
    const r = await prisma.pincode.createMany({
      data: batch.map((b) => ({ ...b, datasetVersion })),
      skipDuplicates: true,
    });
    loaded += r.count;
    skipped += batch.length - r.count;
    batch = [];
  };
  let headerSeen = false;
  const rows: string[][] = [];
  sheet.eachRow((row) => {
    rows.push((row.values as unknown[]).slice(1).map((v) => (v == null ? '' : String(v))));
  });
  for (const cells of rows) {
    if (!headerSeen) {
      map = mapHeader(cells);
      if (map.pin === undefined || map.officeName === undefined || map.state === undefined) {
        throw new Error('CSV needs pincode, officename and statename columns');
      }
      headerSeen = true;
      continue;
    }
    const r = toPinRow(cells, map);
    if (!r) {
      bad++;
      continue;
    }
    batch.push(r);
    if (batch.length >= BATCH) await flush();
  }
  await flush();
  await prisma.$disconnect();
  console.log(
    `PIN load done (dataset ${datasetVersion}): ${loaded} added, ${skipped} already present, ${bad} rows rejected.`,
  );
}

if (require.main === module) {
  main().catch((e) => {
    console.error(e);
    process.exitCode = 1;
  });
}
