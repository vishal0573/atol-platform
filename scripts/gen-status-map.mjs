// Generates the web status map from the master status table in docs/design/03-design-system.md section 2.2:
//   apps/web/src/theme/statusMap.generated.ts  (colour + AntD icon per status)
//   apps/web/src/locales/{en,hi}/status.json   (labels)
// The mobile app has the same generator in Python (apps/mobile/tool/gen_status_tokens.py), reading the same table.
// Run `node scripts/gen-status-map.mjs` to write the files, `--check` to fail when they are out of date.
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const check = process.argv.includes('--check');
const doc = readFileSync(join(root, 'docs/design/03-design-system.md'), 'utf8');

// Same row filter as the mobile generator: 9 cells, a `#hex` Solid cell and a backticked Material icon.
const rows = [];
for (const line of doc.split(/\r?\n/)) {
  if (!line.startsWith('|')) continue;
  const c = line
    .trim()
    .replace(/^\||\|$/g, '')
    .split('|')
    .map((x) => x.trim());
  if (c.length === 9 && c[5].startsWith('`#') && c[8].startsWith('`')) rows.push(c);
}
if (!rows.length) {
  console.error('gen-status-map: no status rows found in docs/design/03-design-system.md');
  process.exit(1);
}

const slug = (s) =>
  s
    .replace(/\(.*?\)/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
const tick = (s) => s.replace(/^`|`$/g, '');

/** entity -> status -> { en, hi, colour, icon }, in table order. */
const map = {};
for (const [entity, key, en, hi, colour, , , antd] of rows) {
  const e = slug(entity);
  const k = tick(key);
  map[e] ??= {};
  if (map[e][k]) {
    console.error(`gen-status-map: duplicate status ${e}.${k} in the master table`);
    process.exit(1);
  }
  map[e][k] = { en, hi, colour: colour.toLowerCase(), icon: tick(antd) };
}

const ts = `// GENERATED from docs/design/03-design-system.md section 2.2 by scripts. Do not edit by hand.
import type { StatusColour } from './tokens';

export interface StatusDef {
  colour: StatusColour;
  icon: string;
}

export const STATUS_MAP = {
${Object.entries(map)
  .map(
    ([e, statuses]) =>
      `  ${e}: {\n${Object.entries(statuses)
        .map(
          ([k, v]) =>
            `    ${k}: {\n      colour: '${v.colour}',\n      icon: '${v.icon}',\n    },\n`,
        )
        .join('')}  },\n`,
  )
  .join(
    '',
  )}} as const satisfies Record<string, Record<string, { colour: StatusColour; icon: string }>>;

export type StatusEntity = keyof typeof STATUS_MAP;
`;

const labels = (lang) =>
  JSON.stringify(
    {
      status: Object.fromEntries(
        Object.entries(map).map(([e, s]) => [
          e,
          Object.fromEntries(Object.entries(s).map(([k, v]) => [k, v[lang]])),
        ]),
      ),
    },
    null,
    2,
  ) + '\n';

const outputs = [
  ['apps/web/src/theme/statusMap.generated.ts', ts],
  ['apps/web/src/locales/en/status.json', labels('en')],
  ['apps/web/src/locales/hi/status.json', labels('hi')],
];

const stale = [];
for (const [rel, content] of outputs) {
  const file = join(root, rel);
  let current = null;
  try {
    current = readFileSync(file, 'utf8').replace(/\r\n/g, '\n');
  } catch {
    /* missing */
  }
  if (current === content) continue;
  stale.push(rel);
  if (!check) {
    mkdirSync(dirname(file), { recursive: true });
    writeFileSync(file, content);
  }
}

if (check && stale.length) {
  console.error(
    `gen-status-map: out of date with the master status table (docs/design/03-design-system.md 2.2):\n  ${stale.join('\n  ')}\nRun: node scripts/gen-status-map.mjs`,
  );
  process.exit(1);
}
console.log(
  `gen-status-map: ${rows.length} statuses, ${check ? 'files up to date' : stale.length ? `wrote ${stale.length} file(s)` : 'files already up to date'}`,
);
