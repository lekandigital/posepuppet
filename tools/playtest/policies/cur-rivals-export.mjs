#!/usr/bin/env node
// Turn runs made by cur-rival.mjs into the game's rival data.
//   node tools/playtest/policies/cur-rivals-export.mjs <run dir> [<run dir> …]
// Each run dir is a play.mjs output folder (its player.json holds the recorded run). Writes
// apps/tidewater-dolphin/src/arcade/progress/rivals.data.ts: the runs ordered slowest first, given
// names and skill 1…n. (Not a policy: play.mjs never loads it. It lives here because this directory
// is where 02's playtest files belong.)
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const NAMES = [['wren', 'Wren'], ['tamsin', 'Tamsin'], ['odo', 'Odo'], ['maren', 'Maren'], ['skerry', 'Skerry']];
const dirs = process.argv.slice(2);
if (!dirs.length) { console.error('usage: cur-rivals-export.mjs <run dir> …'); process.exit(2); }
const runs = [];
for (const d of dirs) {
  const pj = JSON.parse(readFileSync(resolve(d, 'player.json'), 'utf8'));
  const r = pj.mem && pj.mem.result;
  if (!r || !Array.isArray(r.path) || r.path.length < 40) { console.error(`${d}: no recorded run`); continue; }
  runs.push(r);
}
if (!runs.length) { console.error('no runs'); process.exit(1); }
runs.sort((a, b) => b.seconds - a.seconds);
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const rivals = runs.slice(0, NAMES.length).map((r, i) => {
  // version 1 paths are [t, x, y, z]: the heading is taken from the motion
  const n = r.path.length / 4, samples = [];
  for (let k = 0; k < n; k++) {
    const a = Math.max(0, k - 1) * 4, b = Math.min(n - 1, k + 1) * 4;
    const dx = r.path[b + 1] - r.path[a + 1], dz = r.path[b + 3] - r.path[a + 3];
    samples.push(r2(r.path[k * 4]), r1(r.path[k * 4 + 1]), r1(r.path[k * 4 + 2]), r1(r.path[k * 4 + 3]), r2(Math.hypot(dx, dz) > 0.05 ? Math.atan2(dx, dz) : 0));
  }
  const [id, name] = NAMES[i];
  return { id, name, on: 'passage:wreck-temple', kind: 'swim', skill: i + 1, number: r.seconds, unit: 's', better: 'lower', run: { v: 1, on: 'passage:wreck-temple', kind: 'swim', seconds: r.seconds, number: r.seconds, unit: 's', date: r.date, by: id, hz: 4, samples } };
});
const here = dirname(fileURLToPath(import.meta.url));
const out = resolve(here, '../../../apps/tidewater-dolphin/src/arcade/progress/rivals.data.ts');
const head = readFileSync(out, 'utf8').split('export const RIVALS')[0];
writeFileSync(out, `${head}export const RIVALS: Rival[] = ${JSON.stringify(rivals)};\n`);
console.log(`wrote ${rivals.length} rivals to ${out}: ${rivals.map((r) => `${r.name} ${r.number} s`).join(', ')}`);
