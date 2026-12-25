// Real tapes as regressions (09 Playtest Lab): the five landmark tapes of real people, replayed
// against every detector that should ignore them, and against the one that should count them.
//
//   node tools/playtest/tests/lab-tapes.mjs
//
//   lean_fb-lite, lean_lr-lite   a person leaning forward and back, and left and right: no kicks, no strokes, no flaps
//   row-performer-full           a performer standing, six pulls with rests: six strokes; no kicks, no flaps
//   rowing_fast-full             a man framed from the knees up, about 24 quick strokes: 24 strokes; no kicks, no flaps
//   fly-performer-lite           a performer beating his arms as wings: no kicks, no strokes (and wing beats, once 05's detector exists)
//
// The tapes are private and live only on the Mac (PLAYTEST_TAPES, default the playtest worktree's
// .local): where they are absent the test says so and passes. Nothing of a tape is printed but counts.
//
// Each line has a TARGET (what is right) and, where today's detectors miss it, a KNOWN figure
// (what they count today, measured 2026-12-09). A count at its target is `ok`; one that misses the
// target but is no worse than the known figure is `known` (reported every time, never hidden, not a
// failure); one that is WORSE than the known figure is a regression and fails. When a detector is
// mended, lower its known figure here: that is the ratchet. After Lekan's own recordings arrive
// (tools/playtest/intake.mjs) their clips join `EXTRA` below with their own targets.
//
// The detectors are run with the configuration the game gives them: the dolphin's profile (kick
// detector v2, either source); the rowing profile (03 Oars' stroke detector v2 and torso-only kicks
// where the tree has it, else what Keel's game runs while rowing, which is the dolphin's profile);
// the legs detector (01) and the flap detector (05) where the tree has them.
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { loadOffline } from '../lib/bundle.mjs';
import { createPerformer } from '../lib/performer.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const TAPES = process.env.PLAYTEST_TAPES ?? '/Users/lekan/Dev/posepuppet-playtest/.local/playtest/tapes';
// clips cut from Lekan's own recordings by tools/playtest/intake.mjs live in a second private folder, outside every
// worktree; their targets are in lab-tapes.extra.json beside this file (names and counts only)
const INTAKE = process.env.PLAYTEST_INTAKE_TAPES ?? `${process.env.HOME}/.local/state/posepuppet/tapes`;
const EXTRA_FILE = resolve(HERE, 'lab-tapes.extra.json');
const { landmarksToSignals, createChain } = await loadOffline();

// ---- which detectors does this tree have? (asked of the core itself, with a second of a synthetic body)
const probe = (config) => { const p = createPerformer({ seed: 1 }), c = createChain({ config }); let s; for (let i = 0; i < 40; i++) { const { frame } = p.step(1 / 30, {}); frame.tsMs = Math.round((i * 1000) / 30); s = c.push(frame); } return s; };
const HAVE = {
  strokeV2: (() => { try { const s = probe({ stroke: { v2: { stance: 'facing', reach: 0 } } }); return !!(s.stroke && s.stroke.length !== undefined); } catch { return false; } })(),
  legs: (() => { try { return !!probe({ legs: { on: true } }).legs; } catch { return false; } })(),
  flap: (() => { try { return !!probe({ flap: { on: true } }).flap; } catch { return false; } })(),
};
const DOLPHIN = { swim: { v2: { source: 'either' } }, ...(HAVE.legs ? { legs: { on: true } } : {}), ...(HAVE.flap ? { flap: { on: true } } : {}) };
const ROWING = HAVE.strokeV2 ? { ...DOLPHIN, stroke: { v2: { stance: 'facing', reach: 0 } }, swim: { v2: { source: 'torso' } } } : DOLPHIN;

// ---- the targets. [tape, profile, what, target, tolerance, known today (per detector generation)]
const T = [
  ['lean_fb-lite', 'dolphin', 'kicks', 0, 0, 0], ['lean_lr-lite', 'dolphin', 'kicks', 0, 0, 0],
  ['lean_fb-lite', 'rowing', 'strokes', 0, 0, HAVE.strokeV2 ? 1 : 0], ['lean_lr-lite', 'rowing', 'strokes', 0, 0, 0],
  ['row-performer-full', 'dolphin', 'kicks', 0, 0, 3], ['rowing_fast-full', 'dolphin', 'kicks', 0, 0, 18],
  ['row-performer-full', 'rowing', 'kicks', 0, 0, HAVE.strokeV2 ? 2 : 3], ['rowing_fast-full', 'rowing', 'kicks', 0, 0, HAVE.strokeV2 ? 4 : 18],
  ['row-performer-full', 'rowing', 'strokes', 6, 0, HAVE.strokeV2 ? 6 : 10], ['rowing_fast-full', 'rowing', 'strokes', 24, 1, HAVE.strokeV2 ? 24 : 23],
  ['fly-performer-lite', 'dolphin', 'kicks', 0, 0, 1], ['fly-performer-lite', 'rowing', 'strokes', 0, 0, HAVE.strokeV2 ? 0 : 3],
  ...(HAVE.flap ? [['lean_fb-lite', 'dolphin', 'flaps', 0, 0, 0], ['lean_lr-lite', 'dolphin', 'flaps', 0, 0, 0], ['row-performer-full', 'dolphin', 'flaps', 0, 0, 0], ['rowing_fast-full', 'dolphin', 'flaps', 0, 0, 0]] : []),
  ...(HAVE.legs ? ['lean_fb-lite', 'lean_lr-lite', 'row-performer-full', 'rowing_fast-full', 'fly-performer-lite'].map((t) => [t, 'dolphin', 'hops', 0, 0, null]) : []),
];
if (existsSync(EXTRA_FILE)) { try { for (const x of JSON.parse(readFileSync(EXTRA_FILE, 'utf8'))) T.push([x.tape, x.profile ?? 'dolphin', x.what, x.target, x.tolerance ?? 0, x.known ?? null]); } catch (e) { console.log(`(could not read ${EXTRA_FILE}: ${e.message})`); } }

console.log(`lab-tapes: detectors in this tree: kick v2, stroke ${HAVE.strokeV2 ? 'v2 (03 Oars)' : 'v1 (03 Oars\' v2 is not in this tree)'}, legs ${HAVE.legs ? 'yes (01 The Verb)' : 'not in this tree'}, flap ${HAVE.flap ? 'yes (05 Bird)' : 'not in this tree'}`);
if (!existsSync(TAPES) && !existsSync(INTAKE)) { console.log(`lab-tapes: skip: the private tapes are not on this machine (${TAPES}); they are on the Mac only. 0 checked.`); process.exit(0); }
const where = new Map();
for (const d of [TAPES, INTAKE]) if (existsSync(d)) for (const f of readdirSync(d).filter((x) => x.endsWith('.json'))) where.set(f.replace(/\.json$/, ''), resolve(d, f));
const have = new Set(where.keys());
const cache = new Map();
const counts = (tape, profile) => {
  const key = `${tape}:${profile}`;
  if (cache.has(key)) return cache.get(key);
  const j = JSON.parse(readFileSync(where.get(tape), 'utf8'));
  const t0 = j.frames[0].tsMs;
  const { signals } = landmarksToSignals(j.frames.map((f) => ({ ...f, tsMs: f.tsMs - t0 })), { mirror: true, ppc: true, config: profile === 'rowing' ? ROWING : DOLPHIN });
  const s = signals.at(-1);
  const out = { kicks: s.swim ? s.swim.count : null, strokes: s.stroke ? s.stroke.count : null, flaps: s.flap ? s.flap.count : null, hops: s.legs ? s.legs.hops : null };
  cache.set(key, out);
  return out;
};
let ok = 0, known = 0, bad = 0, skipped = 0;
const rows = [];
for (const [tape, profile, what, target, tol, was] of T) {
  if (!have.has(tape)) { skipped++; console.log(`skip  ${tape}: not on this machine`); continue; }
  const n = counts(tape, profile)[what];
  if (n === null) { skipped++; console.log(`skip  ${tape} as ${profile}: this tree's core gives no ${what}`); continue; }
  const miss = Math.abs(n - target);
  const line = `${tape} · ${profile} profile · ${what}: ${n} (target ${target}${tol ? ` ± ${tol}` : ''})`;
  rows.push({ tape, profile, what, observed: n, target, tolerance: tol, known: was, result: miss <= tol ? 'at target' : was !== null && miss <= Math.abs(was - target) ? 'known miss' : 'REGRESSION' });
  if (miss <= tol) { ok++; console.log(`ok    ${line}`); }
  else if (was !== null && miss <= Math.abs(was - target)) { known++; console.log(`known ${line}: misses its target, no worse than the ${was} recorded on 2026-12-09`); }
  else { bad++; console.log(`FAIL  ${line}: WORSE than the ${was ?? 'target'} recorded: a detector has regressed on real footage`); }
}
// counted and REPORTED, with no target (2026-12-24): what a detector makes of the movement it is FOR, on a tape nobody
// has counted by eye. Not judged: a number here is neither right nor wrong until a person counts the tape.
const SEEN = HAVE.flap ? [['fly-performer-lite', 'dolphin', 'flaps', 'the performer beating his arms as wings: nobody has counted his beats by eye, and this is the dolphin\'s profile, not 05\'s own flight']] : [];
for (const [tape, profile, what, why] of SEEN) { if (!have.has(tape)) continue; const n = counts(tape, profile)[what]; rows.push({ tape, profile, what, observed: n, target: null, result: 'seen, no target' }); console.log(`seen  ${tape} · ${profile} profile · ${what}: ${n} (no target: ${why})`); }
// --json=<new file>: the rows (names and counts only: nothing of a tape), for the split table
const jsonTo = (process.argv.find((a) => a.startsWith('--json=')) ?? '').slice(7);
if (jsonTo) { if (existsSync(jsonTo)) { console.error(`lab-tapes: ${jsonTo} exists: nothing is written over`); process.exit(2); } const { writeFileSync } = await import('node:fs'); writeFileSync(jsonTo, JSON.stringify({ at: new Date().toISOString(), detectors: HAVE, ok: bad === 0, text: `${ok} at target, ${known} known misses, ${bad} regressions, ${skipped} skipped`, rows }, null, 1), { flag: 'wx' }); }
console.log(`\nlab-tapes: ${ok} at target, ${known} known misses (reported, not hidden), ${bad} regressions, ${skipped} skipped`);
process.exit(bad ? 1 : 0);
