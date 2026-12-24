// The last leap as the game measures it (07 Glass, the approved design): approved/leap.ts cuts a real record of the
// dolphin's height onto the teaching guide's grid, and never makes a curve up.
import { ok, done } from '../_t';
import { LeapRecorder, STEP_S, SPAN_S, MIN_LEAP_M } from '../../../src/arcade/ui/approved/leap';
import { TARGET, METER_TARGET } from '../../../src/arcade/ui/approved/model';

const near = (a: number, b: number, e = 0.02): boolean => Math.abs(a - b) <= e;

ok('the guide is the design\'s: fourteen heights 150 ms apart, down to 1.12 m and up to 1.39 m, over 1.95 s',
  TARGET.length === 14 && STEP_S === 0.15 && near(SPAN_S, 1.95, 1e-9) && Math.min(...TARGET) === -1.12 && Math.max(...TARGET) === 1.39 && TARGET[0] === 0 && METER_TARGET === 0.68);

/** a dolphin that swims level, dives, rises and leaves the water: height above the mean waterline at time t.
 *  The curve is the guide itself, laid so that its top comes at `top` seconds. */
const guideAt = (t: number, top: number): number => {
  const u = (t - (top - SPAN_S)) / STEP_S;
  if (u <= 0) return TARGET[0];
  if (u >= TARGET.length - 1) return TARGET[TARGET.length - 1] - 4.9 * (t - top) * (t - top); // falling again after the top
  const i = Math.floor(u), f = u - i;
  return TARGET[i] + (TARGET[i + 1] - TARGET[i]) * f;
};
function run(r: LeapRecorder, o: { top: number; from?: number; to?: number; effort?: number; tier?: number; scale?: number; hz?: number }): void {
  const hz = o.hz ?? 60, scale = o.scale ?? 1;
  for (let t = o.from ?? 0; t <= (o.to ?? o.top + 1.2); t += 1 / hz) {
    const h = guideAt(t, o.top) * scale;
    r.sample(t, h, h > 0.02, o.effort ?? 0.68, o.tier ?? 0);
  }
}

const a = new LeapRecorder();
ok('before anything has leapt there is no trace, and none is invented', a.last === null && a.leaps === 0);
run(a, { top: 6, effort: 0.68, tier: 2 });
const got = a.last;
ok('a leap that lands leaves fourteen measured heights', !!got && !!got.samples && got.samples.length === 14 && a.leaps === 1, got);
ok('they are the heights the simulation had, on the guide\'s grid, ending at the top of the leap',
  !!got && !!got.samples && got.samples.every((h, i) => near(h, TARGET[i], 0.03)), got?.samples);
ok('a leap that matches the guide reads at the white mark on Dive and on Burst',
  !!got && near(got.meters[1], METER_TARGET, 0.02) && near(got.meters[2], METER_TARGET, 0.02), got?.meters);
ok('Swim is the kick effort the controls reported before the dive (here a steady 0.68)', !!got && near(got.meters[0], 0.68, 0.01), got?.meters);
ok('the tier is the one the game gave (Swell), in the game\'s words', got?.tier === 'Swell');

const b = new LeapRecorder();
run(b, { top: 6, scale: 0.4, effort: 0.3 });
ok('a shallower, lower leap reads lower on both, and is not rounded up to the guide',
  !!b.last && b.last.meters[1] < 0.3 && b.last.meters[2] < 0.3 && near(Math.min(...(b.last.samples ?? [0])), -1.12 * 0.4, 0.03), b.last);
ok('with no tier from the game (a build without 01) none is claimed', b.last?.tier === '');

const c = new LeapRecorder();
run(c, { top: 1.0, from: 0.4 });
ok('a leap with less than 1.95 s of record behind its top gives no trace (the panel then shows the guide alone)', c.last === null && c.leaps === 1);

const d = new LeapRecorder();
for (let t = 0; t < 5; t += 1 / 60) d.sample(t, -0.4 + 0.1 * Math.sin(t * 3), false, 0.5);
ok('swimming without leaving the water is not a leap', d.last === null && d.leaps === 0);
for (let t = 5; t < 5.3; t += 1 / 60) d.sample(t, MIN_LEAP_M * 0.5, true, 0.5);
d.sample(5.31, -0.1, false, 0.5);
ok('nor is a rise smaller than the game\'s own threshold for a jump', d.last === null && d.leaps === 0);

run(a, { top: 20, from: 12, scale: 0.5 });
ok('a second leap replaces the first', a.leaps === 2 && !!a.last && near(a.last.meters[2], METER_TARGET * 0.5, 0.03));
a.reset();
ok('a new outing starts with no last leap', a.last === null && a.leaps === 0);

const e = new LeapRecorder();
run(e, { top: 6, hz: 20 });
ok('at 20 frames a second the same leap gives the same curve (it is resampled, not counted in frames)', !!e.last && !!e.last.samples && e.last.samples.every((h, i) => near(h, TARGET[i], 0.06)), e.last?.samples);
run(e, { top: 3, from: 0 });
ok('a simulation that starts again (its clock goes back) does not mix two records', e.leaps === 2);
done();
