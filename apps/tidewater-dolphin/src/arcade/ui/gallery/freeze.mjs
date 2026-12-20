// freeze.mjs — Original Tidewater is frozen (07 Glass). Its definition is four stylesheets; this
// records their checksums beside the reference captures, and test/arcade/ui/original-frozen.ts
// fails when one of them changes without the record being renewed on purpose.
//
//   node src/arcade/ui/gallery/freeze.mjs            show what is recorded and what is on disk
//   node src/arcade/ui/gallery/freeze.mjs --write    record what is on disk (only after shots.mjs
//        --styles=original --against=src/arcade/ui/gallery/reference/original has said "same", or
//        after new reference captures were taken deliberately and looked at)
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
export const FILES = ['tokens.css', 'glass.css', 'play.css', 'cards.css'];
const record = resolve(HERE, 'reference/original/FROZEN.json');
const now = Object.fromEntries(FILES.map((f) => [f, createHash('sha256').update(readFileSync(resolve(HERE, '..', f))).digest('hex')]));
const had = existsSync(record) ? JSON.parse(readFileSync(record, 'utf8')) : null;
for (const f of FILES) console.log(`${had && had.files[f] === now[f] ? 'same   ' : 'CHANGED'} ${f} ${now[f].slice(0, 16)}`);
if (process.argv.includes('--write')) {
  writeFileSync(record, JSON.stringify({ what: 'Original Tidewater: the stylesheets that define it, as they stood when the reference captures in this folder last matched', recorded: new Date().toISOString(), files: now }, null, 1) + '\n');
  console.log(`recorded in ${record}`);
}
