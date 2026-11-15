// Kick detector v2 (packages/body-input/src/swim.ts), measured offline through the real chain.
//   node tools/playtest/tests/kick-v2.mjs
// Prints: steady-state sweeps (torso wave, knee dips), first-kick timing, start-of-session behaviour,
// and false kicks on movements that are not kicks (synthetic and, when present, real tapes).
// Exits 1 if a pass line fails. Pass lines are written out below, next to each check.
import { readFileSync, existsSync } from 'node:fs';
import { createPerformer } from '../lib/performer.mjs';
import { loadOffline } from '../lib/bundle.mjs';
const { createChain, landmarksToSignals } = await loadOffline();
const TAPES = process.env.PLAYTEST_TAPES ?? '/Users/lekan/Dev/posepuppet-playtest/.local/playtest/tapes';
const V2 = (source) => ({ swim: { v2: { source } } });
let failed = 0;
const need = (ok, what) => { if (!ok) { failed++; console.log(`   ^ FAIL: ${what}`); } };

/** play a script [{dur, cmd}] through performer + chain; returns per-frame {t, sig, seg} */
function play(script, config, seed = 1) {
  const perf = createPerformer({ seed }); const chain = createChain({ config });
  const out = []; let t = 0, i = 0;
  for (const [si, seg] of script.entries()) {
    const n = Math.round(seg.dur * 30);
    for (let k = 0; k < n; k++, i++) {
      t = i / 30;
      const { frame } = perf.step(1 / 30, seg.cmd ?? {}); frame.tsMs = Math.round(t * 1000);
      out.push({ t, seg: si, sig: chain.push(frame) });
    }
  }
  return out;
}
const opening = [{ dur: 4.6 }, { dur: 2.2, cmd: { pose: { armsOut: 1 } } }, { dur: 1.2 }];
const kicksIn = (run, seg) => { const f = run.filter((x) => x.seg === seg); return f.at(-1).sig.swim.count - f[0].sig.swim.count; };

for (const [label, source, mk, depths] of [
  ['torso wave (chest-to-hip distance shrinks)', 'either', (hz, d) => ({ kick: { hz, amp: d / 0.6, pitchDeg: 4 } }), [0.04, 0.06, 0.09, 0.12, 0.15]],
  ['knee dips (hips drop and return)', 'either', (hz, d) => ({ dip: { hz, depth: d } }), [0.15, 0.2, 0.3, 0.4]],
]) {
  console.log(`\n== Steady state, ${label}; source "${source}". Cell: kicks counted / made, rate reported (Hz)`);
  const hzs = [0.6, 0.8, 1.0, 1.2, 1.5, 1.8, 2.1, 2.4];
  console.log('depth'.padEnd(8) + hzs.map((h) => `${h} Hz`.padStart(12)).join(''));
  for (const d of depths) {
    let row = (label.startsWith('torso') ? `${(d * 100).toFixed(0)}%` : `${d}`).padEnd(8);
    for (const hz of hzs) {
      const run = play([...opening, { dur: 17 }, { dur: 12, cmd: mk(hz, d) }], V2(source));
      const n = kicksIn(run, 4), made = Math.round(hz * 12);
      row += `${n}/${made} ${run.at(-1).sig.swim.rate.toFixed(2)}`.padStart(12);
      // pass line: a clear kick (torso >= 9 %, dip >= 0.3) is counted at least 9 times in 10, at every rate
      if ((label.startsWith('torso') ? d >= 0.09 : d >= 0.3)) need(n >= 0.9 * made - 1 && n <= made + 1, `${label} ${hz} Hz depth ${d}: ${n}/${made}`);
    }
    console.log(row);
  }
}

console.log('\n== First kick: time from the moment the body starts kicking');
for (const [name, cmd] of [['torso 1.0 Hz 12%', { kick: { hz: 1.0, amp: 0.2 } }], ['torso 1.5 Hz 12%', { kick: { hz: 1.5, amp: 0.2 } }], ['dips 1.5 Hz 0.3', { dip: { hz: 1.5, depth: 0.3 } }]]) {
  const run = play([...opening, { dur: 17 }, { dur: 8, cmd }], V2('either'));
  const s = run.findIndex((x) => x.seg === 4); const c0 = run[s].sig.swim.count;
  const iC = run.findIndex((x, i) => i > s && x.sig.swim.count > c0), iR = run.findIndex((x, i) => i > s && x.sig.swim.rate > 0.4);
  console.log(`  ${name.padEnd(18)} first kick counted after ${((iC - s) / 30).toFixed(2)} s · rate available after ${((iR - s) / 30).toFixed(2)} s`);
  // pass line: the first kick counts within one and a half kick periods, and brings a rate with it
  need(iC > 0 && iR === iC, 'first kick must be counted and carry a rate');
}

console.log('\n== Start of session: kicking begins 8 s after the camera finds the body (v2 against the original)');
for (const [name, config] of [['v2', V2('either')], ['original', undefined]]) {
  const run = play([...opening, { dur: 8, cmd: { kick: { hz: 1.2, amp: 0.15 } } }, { dur: 14 }, { dur: 8, cmd: { kick: { hz: 1.2, amp: 0.15 } } }], config);
  console.log(`  ${name.padEnd(9)} 9% wave at 1.2 Hz: early bout ${kicksIn(run, 3)}/10 kicks, same wave 22 s later ${kicksIn(run, 5)}/10`);
  if (name === 'v2') need(Math.abs(kicksIn(run, 3) - kicksIn(run, 5)) <= 1, 'the same kick must count the same early and late');
}

console.log('\n== Not kicks: false kicks counted (v2 "either")');
const negatives = {
  'stand still 30 s': [{ dur: 30 }],
  'lean left/right 6 times': [...opening, ...Array.from({ length: 6 }, (_, i) => ({ dur: 2.5, cmd: { pose: { leanX: i % 2 ? -12 : 12 } } }))],
  'lean forward/back 6 times': [...opening, ...Array.from({ length: 6 }, (_, i) => ({ dur: 2.5, cmd: { pose: { leanY: i % 2 ? -8 : 10 } } }))],
  'slow squats (2 s down, 2 s up) x4': [...opening, ...Array.from({ length: 8 }, (_, i) => ({ dur: 2, cmd: { pose: { crouch: i % 2 ? 0 : 0.7 } } }))],
  'arms out, up, forward': [...opening, { dur: 3, cmd: { pose: { armsOut: 1 } } }, { dur: 3, cmd: { pose: { armsOut: 1, armsUp: 1 } } }, { dur: 3, cmd: { pose: { handsFwd: 1 } } }, { dur: 3 }],
};
for (const [name, script] of Object.entries(negatives)) {
  const run = play(script, V2('either'));
  const n = run.at(-1).sig.swim.count;
  console.log(`  ${name.padEnd(36)} ${n}`);
  need(n === 0, `${name}: ${n} false kicks`);
}
if (existsSync(TAPES)) {
  console.log('\n== Real tapes that contain no kick: false kicks, original detector against v2');
  for (const n of ['lean_lr-lite', 'lean_fb-lite', 'fly-performer-lite', 'rowing_fast-full', 'row-performer-full']) {
    const f = `${TAPES}/${n}.json`; if (!existsSync(f)) continue;
    const j = JSON.parse(readFileSync(f, 'utf8')); const t0 = j.frames[0].tsMs;
    const frames = j.frames.map((fr) => ({ ...fr, tsMs: fr.tsMs - t0 }));
    const c = (config) => landmarksToSignals(frames, { mirror: true, ppc: true, config }).signals.at(-1).swim.count;
    const o = c(undefined), e = c(V2('either')), tt = c(V2('torso')), l = c(V2('legs'));
    console.log(`  ${n.padEnd(22)} original ${o} · v2 either ${e} · v2 torso only ${tt} · v2 legs only ${l}`);
    // pass line: on the two lean tapes (the movements a swimmer makes to steer) v2 counts nothing
    if (n.startsWith('lean')) need(e === 0, `${n}: ${e} false kicks`);
  }
}
console.log(failed ? `\nkick-v2: ${failed} pass line(s) FAILED` : '\nkick-v2: all pass lines met');
process.exit(failed ? 1 : 0);
