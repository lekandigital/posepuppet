// The rower who follows the body (src/arcade/craft/row/RowPhysics.ts rowerFollow), and what a stroke
// is worth to the boat (src/arcade/craft/row/run.ts) — 03 Oars' area.
//   npx tsx test/arcade/row/follow.ts
//
// The body's stroke is given here as the tracker reports it (packages/body-input stroke v2): a
// measured phase, 0 at the catch, rising to 0.5 × the stroke's length through the pull, resting
// there while the hands rest at the finish, then 0.5 to 1 through the recovery; thirty times a second.
import { ok, done } from '../_t';
import { SCULL, ROWBOAT, rowState, rowStep, makeRower, makeFollower, rowerFollow, rowerStep, type RowHull } from '../../../src/arcade/craft/row/RowPhysics';
import { Run } from '../../../src/arcade/craft/row/run';

const sm = (x: number): number => x * x * (3 - 2 * x);
/** where the hands are, `rest` = the share of the cycle they rest at the finish */
function phaseAt(t: number, spm: number, len = 1, rest = 0.12): number {
  const T = 60 / spm, u = (t % T) / T;
  if (u < 1 / 3) return Math.max(0.5 * len * sm(u * 3), 0.02);
  if (u < 1 / 3 + rest) return 0.5 * len;
  return 0.5 + 0.499 * sm((u - 1 / 3 - rest) / (2 / 3 - rest));
}
interface Opt { spm: number; effort?: number; steer?: number; len?: number; rest?: number; seconds: number; strokes?: number; s?: ReturnType<typeof rowState> }
function row(h: RowHull, o: Opt) {
  const s = o.s ?? rowState(), r = makeRower(), f = makeFollower();
  let lo = 9, hi = 0, ph = 0, minU = 9;
  const T = 60 / o.spm;
  for (let i = 0; i < o.seconds * 120; i++) {
    const t = i / 120;
    const rowing = o.strokes === undefined || t < o.strokes * T;
    if (i % 4 === 0) ph = phaseAt(t, o.spm, o.len ?? 1, o.rest ?? 0.12);
    rowerFollow(h, r, f, { active: rowing, phase: rowing ? ph : 0, rate: o.spm / 60, effort: o.effort ?? 1, steer: o.steer ?? 0, hold: false, u: s.u }, 1 / 120);
    rowStep(h, s, r.oars, 1 / 120);
    minU = Math.min(minU, s.u);
    if (t > o.seconds - 6) { lo = Math.min(lo, s.u); hi = Math.max(hi, s.u); }
  }
  return { s, r, mean: (lo + hi) / 2, surge: hi - lo, minU };
}
const r2 = (x: number): number => Math.round(x * 100) / 100;

{
  const a = row(SCULL, { spm: 20, seconds: 60 }), b = row(SCULL, { spm: 28, seconds: 60 }), c = row(SCULL, { spm: 36, seconds: 60 });
  ok('by body, whole strokes: 20, 28 and 36 a minute settle near the stroke cycle\'s 2.9, 4.0 and 4.7 m/s (within 0.5)', Math.abs(a.mean - 2.92) < 0.5 && Math.abs(b.mean - 4.03) < 0.5 && Math.abs(c.mean - 4.74) < 0.5 && a.mean < b.mean && b.mean < c.mean, [a.mean, b.mean, c.mean].map(r2));
  ok('the hull surges within each stroke (over 0.8 m/s between the catch and the finish)', a.surge > 0.8, r2(a.surge));
  ok('one stroke is taken per stroke made (20 and 36 in a minute, give or take the one in hand)', Math.abs(a.r.strokes - 20) <= 1 && Math.abs(c.r.strokes - 36) <= 1, [a.r.strokes, c.r.strokes]);
  const rb = row(ROWBOAT, { spm: 26, seconds: 60 });
  ok('the rowboat is held near her hull speed (2.0 to 2.6 m/s at 26 a minute)', rb.mean > 2.0 && rb.mean < 2.6, r2(rb.mean));
}
{
  // hands resting at the finish for a third of the cycle: the blade is out, and nothing brakes her
  const quick = row(SCULL, { spm: 20, seconds: 60, rest: 0.02 }), slow = row(SCULL, { spm: 20, seconds: 60, rest: 0.3 });
  ok('a rest at the finish is not a brake: the same speed with the hands resting a third of the cycle', Math.abs(quick.mean - slow.mean) < 0.12, [r2(quick.mean), r2(slow.mean)]);
  const run = row(SCULL, { spm: 26, seconds: 30 });
  const u0 = run.s.u;
  // stop with the hands at the finish (phase held at 0.5): she runs on
  const s = run.s, r = makeRower(), f = makeFollower();
  for (let i = 0; i < 4 * 120; i++) { rowerFollow(SCULL, r, f, { active: true, phase: 0.5, rate: 0.4, effort: 1, steer: 0, hold: false, u: s.u }, 1 / 120); rowStep(SCULL, s, r.oars, 1 / 120); }
  ok('hands stopped at the finish for four seconds: she runs on at over half her speed', s.u > 0.5 * u0, [r2(u0), r2(s.u)]);
}
{
  const right = row(SCULL, { spm: 26, effort: 0.54, steer: 0.9, seconds: 12, rest: 0.3 });
  const left = row(SCULL, { spm: 26, effort: 0.54, steer: -0.9, seconds: 12, rest: 0.3 });
  ok('leaning right turns her right, left turns her left: over 40 degrees in twelve seconds, resting at the finish or not', right.s.psi < -0.7 && left.s.psi > 0.7, [right.s.psi, left.s.psi].map((x) => Math.round((x * 180) / Math.PI)));
  // under way: how far a lean of each size turns her, and what it costs
  const turn = (h: RowHull, steer: number): { rate: number; kept: number } => {
    const s = rowState(), r = makeRower(), f = makeFollower(); let ph = 0;
    const step = (t: number, st: number): void => { if (Math.round(t * 120) % 4 === 0) ph = phaseAt(t, 26); rowerFollow(h, r, f, { active: true, phase: ph, rate: 26 / 60, effort: 0.54, steer: st, hold: false, u: s.u }, 1 / 120); rowStep(h, s, r.oars, 1 / 120); };
    for (let i = 0; i < 30 * 120; i++) step(i / 120, 0);
    const u0 = Math.hypot(s.u, s.v), psi0 = s.psi; let sum = 0;
    for (let i = 30 * 120; i < 42 * 120; i++) { step(i / 120, steer); sum += Math.hypot(s.u, s.v); }
    return { rate: ((psi0 - s.psi) * 180) / Math.PI / 12, kept: sum / (12 * 120) / u0 };
  };
  const t3 = turn(SCULL, 0.3), t6 = turn(SCULL, 0.6), t9 = turn(SCULL, 0.9);
  ok('the scull at 3 m/s answers a lean in proportion: a third of a lean 2 to 5 degrees a second, two thirds 6 to 10, a full lean 10 to 15 (a circle of about 13 m)', t3.rate > 2 && t3.rate < 5 && t6.rate > 6 && t6.rate < 10 && t9.rate > 10 && t9.rate < 15, [t3.rate, t6.rate, t9.rate].map(r2));
  ok('and a full lean costs her under a fifth of her speed (the trailed blade drags)', t9.kept > 0.8 && t9.kept < 1, r2(t9.kept));
  const b9 = turn(ROWBOAT, 0.9);
  ok('the rowboat comes round at 7 to 11 degrees a second under a full lean', b9.rate > 7 && b9.rate < 11, r2(b9.rate));
  const straight = row(SCULL, { spm: 26, seconds: 30 });
  ok('a straight pull keeps her straight', Math.abs(straight.s.psi) < 0.02, straight.s.psi);
}
{
  // what one stroke from rest is worth, by what it looked like (run.ts: effort from quality): the
  // speed it gives her (how far she then carries is mostly the hull's doing: a scull runs on)
  const run = new Run();
  const gain = (effort: number, len: number): number => { const s = rowState(); let top = 0; const r = makeRower(), f = makeFollower(); let ph = 0; for (let i = 0; i < 3 * 120; i++) { const t = i / 120; const on = t < 2.5; if (i % 4 === 0) ph = phaseAt(t, 24, len); rowerFollow(SCULL, r, f, { active: on, phase: on ? ph : 0, rate: 0.4, effort, steer: 0, hold: false, u: s.u }, 1 / 120); rowStep(SCULL, s, r.oars, 1 / 120); top = Math.max(top, s.u); } return top; };
  const whole = gain(run.effort(1, 1), 1), arms = gain(run.effort(0.7, 1), 1), half = gain(run.effort(0.35, 0.5), 0.5), dab = gain(run.effort(0.2, 0.25), 0.25);
  ok('one whole stroke from rest gives the scull over 2.5 m/s', whole > 2.5, r2(whole));
  ok('one arms-only stroke (legs in view, no hinge) gives her about half of that', arms < 0.7 * whole && arms > 0.35 * whole, [r2(arms), r2(whole)]);
  ok('one half-length stroke gives her about a fifth of it (under a quarter)', half < 0.25 * whole, [r2(half), r2(whole)]);
  ok('a dab of a quarter of the reach gives her about a tenth (a flick is not seen as a pull at all: test/arcade/row/stroke.ts)', dab < 0.13 * whole, [r2(dab), r2(whole)]);
  // steady rowing: boat speed rises far more slowly than what is put in (as on the water)
  const steadyWhole = row(SCULL, { spm: 26, seconds: 60, effort: run.effort(1, 1) });
  const steadyHalf = row(SCULL, { spm: 26, seconds: 60, effort: run.effort(0.35, 0.5), len: 0.5 });
  ok('rowing half-length all the time is slow: under 55 % of the speed, so under half the metres for every stroke', steadyHalf.mean < 0.55 * steadyWhole.mean, [r2(steadyHalf.mean), r2(steadyWhole.mean)]);
  ok('and each half-length stroke is taken once (the blade does not go back in within a pull)', Math.abs(steadyHalf.r.strokes - 26) <= 1, steadyHalf.r.strokes);
}
{
  // not rowing: the rower who follows hands the oars to the stroke cycle's own rest, hold and trailed blade
  const run = row(SCULL, { spm: 28, seconds: 30 });
  const s = run.s, r = makeRower(), f = makeFollower();
  const u0 = s.u;
  for (let i = 0; i < 4 * 120; i++) { rowerFollow(SCULL, r, f, { active: false, phase: 0, rate: 0, effort: 1, steer: 0, hold: true, u: s.u }, 1 / 120); rowStep(SCULL, s, r.oars, 1 / 120); }
  ok('holding water stops her within four seconds', s.u < 0.25 * u0, [r2(u0), r2(s.u)]);
  const run2 = row(SCULL, { spm: 28, seconds: 30 });
  const s2 = run2.s, rr = makeRower(), ff = makeFollower();
  for (let i = 0; i < 5 * 120; i++) { rowerFollow(SCULL, rr, ff, { active: false, phase: 0, rate: 0, effort: 1, steer: 1, hold: false, u: s2.u }, 1 / 120); rowStep(SCULL, s2, rr.oars, 1 / 120); }
  ok('not rowing and leaning right trails the right blade: she swings right', s2.psi < -0.5, r2(s2.psi));
  // the stroke cycle (keyboard) is untouched by any of this
  const s3 = rowState(), r3 = makeRower();
  for (let i = 0; i < 60 * 120; i++) { rowerStep(SCULL, r3, { rate: 28 / 60, ampL: 1, ampR: 1, steer: 0, hold: false, finishNow: false }, 1 / 120); rowStep(SCULL, s3, r3.oars, 1 / 120); }
  ok('the stroke cycle (keys) is what it was: 28 a minute settles near 4.0 m/s', s3.u > 3.3 && s3.u < 4.9, r2(s3.u));
}

done();
