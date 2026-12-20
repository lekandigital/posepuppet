// Original Tidewater cannot be restyled silently, and the other two styles cannot leak into it (07 Glass).
import { ok, done } from '../_t';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const ui = resolve(dirname(fileURLToPath(import.meta.url)), '../../../src/arcade/ui');
const frozen = JSON.parse(readFileSync(resolve(ui, 'gallery/reference/original/FROZEN.json'), 'utf8')) as { files: Record<string, string> };
for (const [f, sha] of Object.entries(frozen.files)) {
  const now = createHash('sha256').update(readFileSync(resolve(ui, f))).digest('hex');
  ok(`Original Tidewater: ${f} is as recorded`, now === sha, now === sha ? null : 'changed. If on purpose: shots.mjs --styles=original --against=src/arcade/ui/gallery/reference/original must say "same" (or take and look at new references), then node src/arcade/ui/gallery/freeze.mjs --write');
}
ok('four stylesheets define it', Object.keys(frozen.files).join() === 'tokens.css,glass.css,play.css,cards.css');

// ---- Astra and Enhanced are scoped: with their attribute absent, not one of their rules applies
const css = readFileSync(resolve(ui, 'styles/astra.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
const loose: string[] = [];
let rules = 0;
for (const m of css.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
  const head = m[1].trim();
  if (!head || head.startsWith('@')) continue;
  for (const sel of head.split(',').map((x) => x.trim()).filter(Boolean)) { rules++; if (!/^html\[data-ba-astra/.test(sel)) loose.push(sel); }
}
ok('every rule of the Astra stylesheet is under html[data-ba-astra…]', rules > 20 && loose.length === 0, { rules, loose: loose.slice(0, 5) });
// ---- Astra Reference is scoped the same way, under its own style's attribute
const refAll = readFileSync(resolve(ui, 'reference/reference.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
// (its own animations are named for it and used only by its own rules: their steps are not rules of the page)
const refFrames = Array.from(refAll.matchAll(/@keyframes\s+([\w-]+)/g)).map((m) => m[1]);
const ref = refAll.replace(/@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g, '');
const looseRef: string[] = [];
let refRules = 0;
for (const m of ref.matchAll(/([^{}]+)\{[^{}]*\}/g)) {
  const head = m[1].trim();
  if (!head || head.startsWith('@')) continue;
  for (const sel of head.split(',').map((x) => x.trim()).filter(Boolean)) { refRules++; if (!/^html\[data-ba-glass='reference'\]/.test(sel)) looseRef.push(sel); }
}
ok('every rule of the Astra Reference stylesheet is under html[data-ba-glass=\'reference\']', refRules > 60 && looseRef.length === 0, { rules: refRules, loose: looseRef.slice(0, 5) });
ok('and any animation it defines carries its own name (rf-…)', refFrames.every((n) => n.startsWith('rf-')), refFrames);
for (const f of Object.keys(frozen.files)) {
  const src = readFileSync(resolve(ui, f), 'utf8');
  ok(`${f} knows nothing of the other styles`, !/data-ba-astra|data-ba-glass/.test(src));
}
done();
