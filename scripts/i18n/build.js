// Builds src/i18n/{en,ur}.json from strings.tsv (key, English, Urdu). Run: npm run i18n:build
const fs = require('node:fs');
const path = require('node:path');

const rows = fs.readFileSync(path.join(__dirname, 'strings.tsv'), 'utf8').split(/\r?\n/).filter(Boolean);
const out = { en: {}, ur: {} };
const set = (root, key, value) => {
  const parts = key.split('.');
  let node = root;
  for (const p of parts.slice(0, -1)) node = node[p] ??= {};
  node[parts.at(-1)] = value;
};
for (const row of rows) {
  const [key, en, ur, extra] = row.split('\t');
  if (!key || !en || !ur || extra !== undefined) throw new Error(`Bad row: ${row}`);
  set(out.en, key, en);
  set(out.ur, key, ur);
}
for (const [lang, data] of Object.entries(out)) {
  fs.writeFileSync(path.join(__dirname, '../../src/i18n', `${lang}.json`), JSON.stringify(data, null, 2) + '\n');
}
console.log(`i18n: ${rows.length} strings`);
