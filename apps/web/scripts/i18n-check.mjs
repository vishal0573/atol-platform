// i18n:check - fails when a key exists in en but not hi (or the reverse), when placeholders differ,
// when a Hindi value is empty, or when an API error code has no err.<code> key.
// Locale files: src/locales/{en,hi}/*.json (each file holds top-level segments; all files are merged).
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ERROR_CODES } from '@atol/shared';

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

if (problems.length) {
  console.error(`i18n:check FAILED (${problems.length})`);
  for (const p of problems) console.error('  - ' + p);
  process.exit(1);
}
console.log(`i18n:check OK - ${Object.keys(data[a]).length} keys, ${LANGS.join(' + ')} in sync`);
