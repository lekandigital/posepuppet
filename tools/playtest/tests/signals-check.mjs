// Offline check: does the synthetic performer move the real body-input axes the way each
// segment intends? Prints a per-segment table and exits non-zero on a failed expectation.
//   node tools/playtest/tests/signals-check.mjs [choreo]
import { synthesize } from '../lib/synth.mjs';
import { CHOREOS } from '../lib/choreo.mjs';
import { loadOffline } from '../lib/bundle.mjs';

const names = process.argv[2] ? [process.argv[2]] : Object.keys(CHOREOS);
const { landmarksToSignals } = await loadOffline();
let failed = 0;
for (const name of names) {
  const tape = synthesize(CHOREOS[name]);
  const { signals } = landmarksToSignals(tape.frames, { mirror: false, ppc: true });
  console.log(`\n== ${name}: ${tape.frames.length} frames, ${tape.duration.toFixed(1)} s`);
  console.log('segment'.padEnd(34), 'leanX  leanY  crch  tall  out   rais  fwd  | conf  swim(n,hz)  stroke(n,spm) gait(n,cad) events');
  for (const seg of tape.segments) {
    // second half of the segment = settled response
    const idx = tape.truth.map((t, i) => [t, i]).filter(([t]) => t.seg === seg.index && t.t >= seg.start + (seg.end - seg.start) / 2).map(([, i]) => i);
    if (!idx.length) continue;
    const mean = (f) => idx.reduce((a, i) => a + f(signals[i]), 0) / idx.length;
    const last = signals[idx[idx.length - 1]];
    const evs = new Set();
    tape.truth.forEach((t, i) => { if (t.seg === seg.index) for (const e of signals[i].events) evs.add(e); });
    const ax = (k) => mean((s) => s.axes[k]).toFixed(2).padStart(5);
    console.log(
      seg.label.slice(0, 33).padEnd(34),
      ax('leanX'), ax('leanY'), ax('crouch'), ax('tallness'), ax('armsOut'), ax('armsRaised'), ax('handsForward'),
      '|', mean((s) => s.confidence).toFixed(2),
      ` ${last.swim?.count ?? '-'},${(last.swim?.rate ?? 0).toFixed(2)}`.padEnd(11),
      ` ${last.stroke?.count ?? '-'},${((last.stroke?.rate ?? 0) * 60).toFixed(0)}`.padEnd(13),
      ` ${last.gait?.count ?? '-'},${(last.gait?.cadence ?? 0).toFixed(2)}`.padEnd(11),
      [...evs].join(','),
    );
    const sg = mean((s) => s.axes.leanX);
    if (seg.pose?.leanX > 0 && !(sg > 0.3)) { failed++; console.log('   ^ FAIL leanX should be clearly positive'); }
    if (seg.pose?.leanX < 0 && !(sg < -0.3)) { failed++; console.log('   ^ FAIL leanX should be clearly negative'); }
  }
}
process.exit(failed ? 1 : 0);
