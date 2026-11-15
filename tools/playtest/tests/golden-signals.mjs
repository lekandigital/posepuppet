// Golden body signals: proves that the DEFAULT body-input configuration (the one Tiny Skies /
// Flight, Rowing and every approved game runs on) still produces byte-identical BodySignals after
// a change to packages/body-input or packages/pose-runtime continuity.
//
//   node tools/playtest/tests/golden-signals.mjs            compare with golden-signals.json (exit 1 on any difference)
//   node tools/playtest/tests/golden-signals.mjs --write    record the current output as the baseline
//
// Inputs: every synthetic routine in lib/choreo.mjs, plus (when present on this machine) the
// private landmark tapes extracted from real footage. Only SHA-256 digests of the canonical signal
// streams are stored, never landmarks or signals.
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { synthesize } from '../lib/synth.mjs';
import { CHOREOS, SMOKE } from '../lib/choreo.mjs';
import { loadOffline } from '../lib/bundle.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const GOLD = resolve(HERE, 'golden-signals.json');
const TAPES = process.env.PLAYTEST_TAPES ?? '/Users/lekan/Dev/posepuppet-playtest/.local/playtest/tapes';
const { landmarksToSignals, canonicalStreamJSON } = await loadOffline();
const sha = (s) => createHash('sha256').update(s).digest('hex');

const out = {};
for (const [name, ch] of [...Object.entries(CHOREOS), ['smoke', SMOKE]]) {
  const tape = synthesize(ch);
  for (const ppc of [true, false]) {
    const { signals } = landmarksToSignals(tape.frames, { mirror: false, ppc });
    out[`synthetic:${name}:ppc=${ppc}`] = { n: signals.length, sha256: sha(canonicalStreamJSON(signals)) };
  }
}
if (existsSync(TAPES)) {
  for (const f of readdirSync(TAPES).filter((x) => x.endsWith('.json')).sort()) {
    const j = JSON.parse(readFileSync(resolve(TAPES, f), 'utf8'));
    const t0 = j.frames[0].tsMs;
    const frames = j.frames.map((fr) => ({ ...fr, tsMs: fr.tsMs - t0 }));
    const { signals } = landmarksToSignals(frames, { mirror: true, ppc: true });
    out[`tape:${f.replace(/\.json$/, '')}`] = { n: signals.length, sha256: sha(canonicalStreamJSON(signals)) };
  }
}

if (process.argv.includes('--write')) {
  writeFileSync(GOLD, JSON.stringify(out, null, 1) + '\n');
  console.log(`golden-signals: wrote ${Object.keys(out).length} digests`);
  process.exit(0);
}
const gold = JSON.parse(readFileSync(GOLD, 'utf8'));
let bad = 0, checked = 0;
for (const [k, v] of Object.entries(gold)) {
  if (!out[k]) { console.log(`skip  ${k} (input not on this machine)`); continue; }
  checked++;
  if (out[k].sha256 !== v.sha256 || out[k].n !== v.n) { bad++; console.log(`DIFF  ${k}`); }
}
console.log(`golden-signals: ${checked - bad}/${checked} streams byte-identical to the baseline${bad ? ' — DEFAULT BEHAVIOUR CHANGED' : ''}`);
process.exit(bad ? 1 : 0);
