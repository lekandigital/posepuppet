// Rowing physics (src/arcade/craft/row/RowPhysics.ts) — 03 Oars' area.
//   npx tsx test/arcade/row/physics.ts
import { ok, done } from '../_t';

{
  const { SCULL, ROWBOAT, rowState, rowStep, makeRower, rowerStep } = await import('../../../src/arcade/craft/row/RowPhysics');
  type Hull = typeof SCULL;
  const row = (h: Hull, seconds: number, it: Partial<{ rate: number; ampL: number; ampR: number; steer: number; hold: boolean }>, s = rowState(), r = makeRower()) => {
    const intent = { rate: 0, ampL: 1, ampR: 1, steer: 0, hold: false, finishNow: false, ...it };
    let peak = 0, low = 1e9;
    for (let i = 0; i < seconds * 120; i++) { rowerStep(h, r, intent, 1 / 120); rowStep(h, s, r.oars, 1 / 120); if (i > (seconds - 6) * 120) { peak = Math.max(peak, s.u); low = Math.min(low, s.u); } }
    return { s, r, peak, low };
  };
  const a = row(SCULL, 60, { rate: 20 / 60 });
  const b = row(SCULL, 60, { rate: 28 / 60 });
  const c = row(SCULL, 60, { rate: 36 / 60 });
  const mean = (x: { peak: number; low: number }) => (x.peak + x.low) / 2;
  ok('single scull: a steady 20 strokes a minute settles between 2.5 and 4 m/s', mean(a) > 2.5 && mean(a) < 4, { mean: +mean(a).toFixed(2) });
  ok('rowing faster is faster: 20 < 28 < 36 strokes a minute', mean(a) < mean(b) && mean(b) < mean(c), [mean(a), mean(b), mean(c)].map((v) => +v.toFixed(2)));
  ok('even flat out the scull stays under a world-class 5.5 m/s', c.peak < 5.5, +c.peak.toFixed(2));
  ok('the boat surges on every stroke (speed is higher after the drive than before the catch)', a.peak - a.low > 0.25, +(a.peak - a.low).toFixed(2));
  const short = row(SCULL, 60, { rate: 28 / 60, ampL: 0.4, ampR: 0.4 });
  ok('short strokes are slower than long ones at the same rate', mean(short) < mean(b) - 0.3, [+mean(short).toFixed(2), +mean(b).toFixed(2)]);
  const rb = row(ROWBOAT, 60, { rate: 26 / 60 });
  ok('the rowboat is a different boat: slower than the scull, and held near its hull speed (2.4 m/s)', mean(rb) < mean(b) - 0.8 && rb.peak < 2.9 && mean(rb) > 1.2, { mean: +mean(rb).toFixed(2), peak: +rb.peak.toFixed(2) });
  // run on, then hold water
  const run = row(SCULL, 30, { rate: 28 / 60 });
  const u0 = run.s.u;
  const glide = row(SCULL, 4, { rate: 0 }, run.s, run.r);
  ok('stop rowing and she runs on: still above half speed after four seconds', glide.s.u > 0.5 * u0 && glide.s.u < u0, [+u0.toFixed(2), +glide.s.u.toFixed(2)]);
  const run2 = row(SCULL, 30, { rate: 28 / 60 });
  const held = row(SCULL, 4, { hold: true }, run2.s, run2.r);
  ok('holding water stops her much sooner than gliding', held.s.u < 0.45 * glide.s.u, [+glide.s.u.toFixed(2), +held.s.u.toFixed(2)]);
  // steering: more pressure on one side
  const right = row(SCULL, 12, { rate: 26 / 60, steer: 1 });
  const left = row(SCULL, 12, { rate: 26 / 60, steer: -1 });
  ok('leaning right turns the boat to the right of the screen (heading ψ decreases), left the other way', right.s.psi < -0.4 && left.s.psi > 0.4, [+right.s.psi.toFixed(2), +left.s.psi.toFixed(2)]);
  ok('a straight pull keeps her straight', Math.abs(a.s.psi) < 0.02 && Math.abs(a.s.x) < 1, [+a.s.psi.toFixed(3), +a.s.x.toFixed(2)]);
  const run3 = row(SCULL, 30, { rate: 28 / 60 });
  const u3 = run3.s.u;
  const drag = row(SCULL, 5, { rate: 0, steer: 1 }, run3.s, run3.r);
  ok('not rowing and leaning right trails the right blade: she slows and swings right', drag.s.psi < -0.5 && drag.s.u < 0.6 * u3, { psi: +drag.s.psi.toFixed(2), u: [+u3.toFixed(2), +drag.s.u.toFixed(2)] });
  ok('nothing blows up: finite state after a minute of sprinting with hard steering', Number.isFinite(row(ROWBOAT, 60, { rate: 40 / 60, steer: 1 }).s.x));
}

done();
