// i18n:check - fails when a key exists in en but not hi (or the reverse), when placeholders differ,
// when a Hindi value is empty, or when an API error code has no err.<code> key.
// Locale files: src/locales/{en,hi}/*.json (each file holds top-level segments; all files are merged).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ERROR_CODES, FIELD_ERROR_CODES } from '@atol/shared';

const root = join(dirname(fileURLToPath(import.meta.url)), '..', 'src', 'locales');
const LANGS = ['en', 'hi'];

function flatten(obj, prefix = '', out = {}) {
  for (const [k, v] of Object.entries(obj)) {
    const key = prefix ? `${prefix}.${k}` : k;
    if (v && typeof v === 'object') flatten(v, key, out);
    else out[key] = String(v);
  }
  return out;
}

function load(lang) {
  const out = {};
  for (const file of readdirSync(join(root, lang)).filter((f) => f.endsWith('.json'))) {
    const flat = flatten(JSON.parse(readFileSync(join(root, lang, file), 'utf8')));
    for (const [k, v] of Object.entries(flat)) {
      if (k in out)
        problems.push(
          `[${lang}] duplicate key "${k}" (also defined in another file; seen in ${file})`,
        );
      out[k] = v;
    }
  }
  return out;
}

const placeholders = (s) =>
  [...s.matchAll(/{{\s*([\w.]+)\s*}}/g)]
    .map((m) => m[1])
    .sort()
    .join(',');
const problems = [];
const data = Object.fromEntries(LANGS.map((l) => [l, load(l)]));
const [a, b] = LANGS;

for (const key of Object.keys(data[a])) {
  if (!(key in data[b])) problems.push(`missing in ${b}: ${key}`);
}
for (const key of Object.keys(data[b])) {
  if (!(key in data[a])) problems.push(`missing in ${a}: ${key}`);
}
for (const key of Object.keys(data[a])) {
  if (!(key in data[b])) continue;
  if (data[b][key].trim() === '' || data[a][key].trim() === '')
    problems.push(`empty value: ${key}`);
  if (placeholders(data[a][key]) !== placeholders(data[b][key])) {
    problems.push(
      `placeholder mismatch: ${key} (${a}: ${placeholders(data[a][key])} | ${b}: ${placeholders(data[b][key])})`,
    );
  }
}
// Every server error code must be localised in both languages (design 10 s5 rule 8).
for (const code of Object.keys(ERROR_CODES)) {
  const key = `err.${code.toLowerCase()}`;
  for (const l of LANGS)
    if (!(key in data[l])) problems.push(`error code not localised in ${l}: ${key}`);
}

// Error-code drift: shared catalogue <-> API errors.json <-> web err/val <-> mobile ARB err_*.
const repo = join(root, '..', '..', '..', '..');
for (const l of LANGS) {
  const api = JSON.parse(
    readFileSync(join(repo, 'apps', 'api', 'src', 'i18n', l, 'errors.json'), 'utf8'),
  );
  const business = Object.keys(api).filter((k) => k !== 'detail' && k !== 'fields');
  const fields = Object.keys(api.fields ?? {});
  for (const c of Object.keys(ERROR_CODES))
    if (!business.includes(c)) problems.push(`API errors.json (${l}) lacks business code ${c}`);
  for (const c of business)
    if (!(c in ERROR_CODES))
      problems.push(`API errors.json (${l}) code ${c} is not in shared ERROR_CODES`);
  for (const c of FIELD_ERROR_CODES)
    if (!fields.includes(c)) problems.push(`API errors.json (${l}) lacks field code ${c}`);
  for (const c of fields)
    if (!FIELD_ERROR_CODES.includes(c))
      problems.push(`API errors.json (${l}) field code ${c} is not in shared FIELD_ERROR_CODES`);
  for (const c of Object.keys(api.detail ?? {}))
    if (!(c in ERROR_CODES))
      problems.push(`API errors.json (${l}) detail.${c} is not a business code`);
  for (const c of FIELD_ERROR_CODES) {
    const key = `val.${c.toLowerCase()}`;
    if (!(key in data[l])) problems.push(`field code not localised on web (${l}): ${key}`);
  }
  // API notif.json mirrors the web `notif.*` keys and uses the same {{x}} placeholders (i18next style, one style everywhere).
  const apiNotif = flatten(
    JSON.parse(readFileSync(join(repo, 'apps', 'api', 'src', 'i18n', l, 'notif.json'), 'utf8')),
    'notif',
  );
  for (const [k, v] of Object.entries(apiNotif)) {
    if (/(?<!{){\w+}(?!})/.test(v)) problems.push(`API notif.json (${l}) ${k} uses {x}; use {{x}}`);
    if (!(k in data[l])) problems.push(`API notif.json (${l}) key ${k} is missing on web`);
    else if (placeholders(v) !== placeholders(data[l][k]))
      problems.push(`API notif.json (${l}) ${k} placeholders differ from web`);
  }
  for (const k of Object.keys(data[l]))
    if (k.startsWith('notif.') && !(k in apiNotif))
      problems.push(`web ${k} (${l}) is missing in API notif.json`);
  const arb = JSON.parse(
    readFileSync(join(repo, 'apps', 'mobile', 'l10n', `app_${l}.arb`), 'utf8'),
  );
  for (const c of Object.keys(ERROR_CODES)) {
    const key = `err_${c.toLowerCase()}`;
    if (!(key in arb)) problems.push(`error code missing in mobile app_${l}.arb: ${key}`);
  }
}

// A field error code thrown in API source (`{ field: ..., code: 'X' }`) must be in the shared FIELD_ERROR_CODES, so it has
// a message in the API catalogue and the web texts (checked above for every code in that list).
function sourceFiles(dir) {
  return readdirSync(dir, { withFileTypes: true }).flatMap((e) => {
    const full = join(dir, e.name);
    if (e.isDirectory()) return sourceFiles(full);
    return e.name.endsWith('.ts') && !e.name.endsWith('.spec.ts') ? [full] : [];
  });
}
const thrown = new Map();
for (const file of sourceFiles(join(repo, 'apps', 'api', 'src'))) {
  const text = readFileSync(file, 'utf8');
  for (const m of text.matchAll(/\bfield:[^{}]*?,\s*code:\s*'([A-Z][A-Z0-9_]*)'/g)) {
    if (!thrown.has(m[1]))
      thrown.set(
        m[1],
        file
          .slice(repo.length + 1)
          .split(sep)
          .join('/'),
      );
  }
}
for (const [code, file] of thrown)
  if (!FIELD_ERROR_CODES.includes(code) && !(code in ERROR_CODES))
    problems.push(`field code ${code} is thrown in ${file} but is not in shared FIELD_ERROR_CODES`);

if (problems.length) {
  console.error(`i18n:check FAILED (${problems.length})`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log(`i18n:check OK - ${Object.keys(data[a]).length} keys, ${LANGS.join(' + ')} in sync`);
