#!/usr/bin/env node
// Hindi glossary check (decision D-86 item 8). docs/design/04-i18n-and-hindi-glossary.md is the source of
// truth for Hindi terms; this script fails CI when app strings drift from it.
//
// What it does
//   1. Parses the glossary tables (section 3) into an EN -> HI term table (`--table` prints it as JSON).
//   2. Scans every Hindi resource for BANNED variants (a word the glossary replaces with another one).
//      Resources: web locales/hi, API i18n/hi, mobile l10n/app_hi.arb, and Hindi text in prisma seed files.
//   3. Flags Hindi values that are identical to English (untranslated), or have Latin words but no
//      Devanagari at all, unless every Latin word is in the ALLOWED_LATIN list (brands, units, codes).
//   4. Verifies each BANNED preferred term really appears in the glossary (so the rules cannot drift
//      away from the doc).
//
// Report-only (listed, never failing): WhatsApp template bodies (seed-data/wa-templates.ts, generated from the
// notification catalogue and sent to Meta for approval) and DLT SMS texts between the markers
//   // glossary-check: off ...   and   // glossary-check: on
// in seed files. These must not be edited here; the native reviewer is told about them.
//
// Run: node scripts/check-hindi-glossary.mjs [--table] [--quiet]
import { readdirSync, readFileSync, existsSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const GLOSSARY = join(root, 'docs', 'design', '04-i18n-and-hindi-glossary.md');
const DEV = '\\u0900-\\u097F';

// ---------------------------------------------------------------------------------------------
// Banned Hindi variants. `re` is matched against Hindi text (left-bounded by non-Devanagari unless
// the pattern says otherwise). `use` is the glossary term to write instead.
// ---------------------------------------------------------------------------------------------
const L = `(?<![${DEV}])`; // not preceded by a Devanagari letter
const R = `(?![${DEV}])`; // not followed by a Devanagari letter
const BANNED = [
  { re: `${L}साइन[\\s\\u2010\\u2011-]*इन`, use: 'लॉगिन', why: 'Sign in = लॉगिन करें (row 149)' },
  { re: `${L}साइन[\\s\\u2010\\u2011-]*आउट`, use: 'लॉगआउट', why: 'Sign out = लॉगआउट करें (row 150)' },
  { re: `${L}लॉग[\\s\\u2010\\u2011-]+इन`, use: 'लॉगिन', why: 'write लॉगिन as one word' },
  { re: `${L}लॉग[\\s\\u2010\\u2011-]+आउट`, use: 'लॉगआउट', why: 'write लॉगआउट as one word' },
  { re: `${L}शाखा`, use: 'ब्रांच', why: 'Branch = ब्रांच (row 36)' },
  {
    re: `${L}(?:पूछताछ|एन्क्वायरी|एनक्वायरी|इंक्वायरी|इन्क्वारी)`,
    use: 'इन्क्वायरी',
    why: 'Enquiry = इन्क्वायरी (row 1)',
  },
  { re: `${L}टास्क`, use: 'काम', why: 'Tasks = काम (row 176)' },
  { re: `${L}यूजर`, use: 'यूज़र', why: 'User = यूज़र (nukta)' },
  {
    re: `${L}(?:उपयोगकर्ता|प्रयोगकर्ता)`,
    use: 'यूज़र',
    why: 'User = यूज़र; avoid Sanskrit forms (style rule 2)',
  },
  { re: `${L}वाहन`, use: 'गाड़ी', why: 'Vehicle = गाड़ी (row 4)' },
  { re: `${L}(?<!-)दर${R}(?!-)`, use: 'रेट', why: 'Rate = रेट (row 5); for a ratio say प्रतिशत' },
  { re: `${L}प्रबंधक`, use: 'मैनेजर', why: 'Branch/Regional Manager = मैनेजर (rows 51-52)' },
  { re: `${L}बेड़ा`, use: 'अपनी गाड़ियाँ', why: 'Own fleet = अपनी गाड़ियाँ (row 13)' },
  { re: `${L}लीग\\s*तालिका`, use: 'रैंकिंग', why: 'League table = ब्रांच रैंकिंग (row 228)' },
  { re: `${L}कार्यकारी`, use: 'एक्ज़ीक्यूटिव', why: 'Executive = एक्ज़ीक्यूटिव (rows 53-54)' },
  { re: `(?<!वेब )${L}पोर्टल`, use: 'वेब पोर्टल', why: 'Web portal = वेब पोर्टल (row 264)' },
  { re: `${L}ड्रिल`, use: 'गहराई से विश्लेषण', why: 'Drill-down = गहराई से विश्लेषण (row 267)' },
  { re: `${L}छोड़ चुके`, use: 'नौकरी छोड़ दी, यह दर्ज करें', why: 'Mark as exited (row 266)' },
  { re: `${L}ऑफ़िस`, use: 'ऑफिस', why: 'ऑफिस (style rule 2)' },
  { re: `${L}ब्रान्च`, use: 'ब्रांच', why: 'spelling: ब्रांच' },
  { re: `${L}क्वोटेशन|${L}कोटेसन`, use: 'कोटेशन', why: 'spelling: कोटेशन' },
  { re: `${L}रिक्वायरमेन्ट`, use: 'रिक्वायरमेंट', why: 'spelling: रिक्वायरमेंट' },
  { re: `${L}प्रस्ताव`, use: 'कोटेशन', why: 'style rule 2: avoid प्रस्ताव' },
  { re: `${L}दलाल`, use: 'ब्रोकर', why: 'UI term is ब्रोकर (row 7)' },
  { re: `${L}ट्रैफ़िक`, use: 'ट्रैफिक', why: 'ट्रैफिक (rows 53, 132)' },
];

// Latin words that may stay in Hindi text (brands, units, codes, acronyms). Matched case-insensitively
// per whole word. A Hindi value identical to English is accepted only if every Latin word is here.
const ALLOWED_LATIN = new Set(
  (
    'ATOL WhatsApp OTP UPI GST GSTIN PAN PIN RFQ SMS AI PDF CSV XLSX Excel Zoho Gmail Google Maps Meta ' +
    'IST IMEI IFSC RC ID IDs URL API HTTP HTTPS UTC FY MTD MT kg km ft L Cr CR APK IP AM PM ' +
    'LR POD ETA KPI TAT SLA OK EN HI Flutter Android iOS Windows Chrome Edge Firefox Safari Dart ' +
    'Excel Word DLT FCM SSO MD RM BM HO TMS ERP CRM ' +
    'No Yes Gemini OpenAI Grok PUC KYC Cc MB YYYY MM DD n O D'
  )
    .split(/\s+/)
    .map((w) => w.toLowerCase()),
);
// Hindi values that legitimately equal English (exact text, after trim).
const IDENTICAL_OK = new Set([
  'WhatsApp',
  'SMS',
  'OTP',
  'ATOL',
  'Excel',
  'PDF',
  'CSV',
  'Zoho',
  'Gmail',
]);
// Whole keys (any app) that are language names or example data; extend with care.
const KEY_ALLOW = [
  /(^|[._])(language_hi|lang_hi|lang_en|hindi|english|example|sample|placeholder_example)$/i,
];

// ---------------------------------------------------------------------------------------------
const problems = [];
const notes = []; // report-only
const flatten = (obj, prefix = '', out = {}) => {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
};
const readJsonDir = (dir) => {
  const out = {};
  if (!existsSync(dir)) return out;
  for (const f of readdirSync(dir)
    .filter((x) => x.endsWith('.json'))
    .sort()) {
    const flat = flatten(JSON.parse(readFileSync(join(dir, f), 'utf8')));
    for (const [k, v] of Object.entries(flat)) out[k] = { value: v, file: join(dir, f) };
  }
  return out;
};
const rel = (p) => relative(root, p).replaceAll('\\', '/');

// 1. Glossary term table ----------------------------------------------------------------------
function parseGlossary() {
  const text = readFileSync(GLOSSARY, 'utf8');
  const terms = [];
  let section = '';
  for (const line of text.split(/\r?\n/)) {
    const h = line.match(/^###\s+(\d+\.\d+)\s+(.*)/);
    if (h) section = `${h[1]} ${h[2]}`;
    const m = line.match(/^\|\s*(\d+)\s*\|([^|]+)\|([^|]+)\|([^|]*)\|\s*$/);
    if (m)
      terms.push({
        no: Number(m[1]),
        section,
        en: m[2].trim(),
        hi: m[3].trim(),
        hinglish: m[4].trim(),
      });
  }
  return { text, terms };
}
const { text: glossaryText, terms } = parseGlossary();
if (process.argv.includes('--table')) {
  console.log(JSON.stringify(terms, null, 2));
  process.exit(0);
}
if (terms.length < 200)
  problems.push(`glossary parse: only ${terms.length} terms found in ${rel(GLOSSARY)}`);
const nos = terms.map((t) => t.no);
if (new Set(nos).size !== nos.length) problems.push('glossary: duplicate row numbers');
for (let i = 1; i < nos.length; i++)
  if (nos[i] !== nos[i - 1] + 1)
    problems.push(`glossary: row numbers not sequential at ${nos[i - 1]} -> ${nos[i]}`);

// 4. rules must point at terms that exist in the glossary
for (const b of BANNED) {
  if (!glossaryText.includes(b.use))
    problems.push(`rule drift: preferred term "${b.use}" is not in the glossary (${b.why})`);
}

// 2/3. Scan --------------------------------------------------------------------------------------
const bannedRes = BANNED.map((b) => ({ ...b, rx: new RegExp(b.re, 'gu') }));
function checkBanned(where, text, sink = problems) {
  for (const b of bannedRes) {
    b.rx.lastIndex = 0;
    const m = b.rx.exec(text);
    if (m) sink.push(`banned "${m[0]}" -> ${b.use} (${b.why}): ${where}  «${text.slice(0, 90)}»`);
  }
}
const latinWords = (s) =>
  s
    .replace(/\{\{?[^}]*\}?\}|\{[^}]*\}|\$\{[^}]*\}|%[sd]/g, ' ') // placeholders
    .replace(/https?:\/\/\S+|\S+@\S+/g, ' ')
    .match(/[A-Za-z][A-Za-z']*/g) || [];
const hasDev = (s) => new RegExp(`[${DEV}]`).test(s);
function checkUntranslated(where, key, hi, en) {
  if (KEY_ALLOW.some((r) => r.test(key))) return;
  const v = hi.trim();
  const bad = latinWords(v).filter((w) => !ALLOWED_LATIN.has(w.toLowerCase()));
  if (bad.length === 0) return; // only allowed tokens / numbers / symbols
  if (en !== undefined && v === en.trim() && !IDENTICAL_OK.has(v))
    problems.push(`untranslated (same as English): ${where}  «${v.slice(0, 80)}»`);
  else if (!hasDev(v))
    problems.push(
      `no Devanagari (Latin words ${bad.slice(0, 4).join(', ')}): ${where}  «${v.slice(0, 80)}»`,
    );
}

// web + api JSON
for (const [name, enDir, hiDir] of [
  ['web', 'apps/web/src/locales/en', 'apps/web/src/locales/hi'],
  ['api', 'apps/api/src/i18n/en', 'apps/api/src/i18n/hi'],
]) {
  const en = readJsonDir(join(root, enDir));
  const hi = readJsonDir(join(root, hiDir));
  for (const [k, { value, file }] of Object.entries(hi)) {
    const where = `${rel(file)} ${k}`;
    checkBanned(where, value);
    checkUntranslated(where, k, value, en[k]?.value);
  }
}
// mobile ARB
{
  const enArb = JSON.parse(readFileSync(join(root, 'apps/mobile/l10n/app_en.arb'), 'utf8'));
  const hiArb = JSON.parse(readFileSync(join(root, 'apps/mobile/l10n/app_hi.arb'), 'utf8'));
  for (const [k, v] of Object.entries(hiArb)) {
    if (k.startsWith('@') || typeof v !== 'string') continue;
    const where = `apps/mobile/l10n/app_hi.arb ${k}`;
    checkBanned(where, v);
    checkUntranslated(where, k, v, enArb[k]);
  }
}
// seeds (Devanagari string literals), with report-only regions
function scanSeed(file, { reportOnly = false } = {}) {
  const p = join(root, file);
  if (!existsSync(p)) return;
  let off = reportOnly;
  readFileSync(p, 'utf8')
    .split(/\r?\n/)
    .forEach((line, i) => {
      if (/glossary-check:\s*off/.test(line)) off = true;
      else if (/glossary-check:\s*on/.test(line)) off = reportOnly;
      if (!hasDev(line) || line.trim().startsWith('//')) return;
      checkBanned(`${file}:${i + 1}`, line.trim(), off ? notes : problems);
    });
}
scanSeed('apps/api/prisma/seed-s6.ts');
scanSeed('apps/api/prisma/seed-whatsapp.ts');
scanSeed('apps/api/prisma/seed-masters.ts');
scanSeed('apps/api/prisma/seed-data/wa-templates.ts', { reportOnly: true });
// client-facing training and UAT material follows the same glossary
for (const dir of ['docs/training/hi', 'docs/training', 'docs/uat']) {
  const d = join(root, dir);
  if (!existsSync(d)) continue;
  for (const f of readdirSync(d)) if (f.endsWith('.md')) scanSeed(`${dir}/${f}`);
}

// ---------------------------------------------------------------------------------------------
if (notes.length && !process.argv.includes('--quiet')) {
  console.log(
    `hindi-glossary: ${notes.length} report-only deviation(s) in approved/registered templates (not changed):`,
  );
  for (const n of notes) console.log('  ~ ' + n);
}
if (problems.length) {
  console.error(`hindi-glossary: ${problems.length} problem(s)`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log(
  `hindi-glossary: ok (${terms.length} glossary terms, ${BANNED.length} banned-variant rules)`,
);
