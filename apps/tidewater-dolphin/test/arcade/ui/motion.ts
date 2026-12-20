// Enhanced's motion: the same surface at rest, short interactions that can be interrupted (07 Glass).
import { ok, done } from '../_t';
import { Spring, TravellingLens, Press, arriving } from '../../../src/arcade/ui/astra/motion';

const dt = 1 / 60;
{
  const s = new Spring(0);
  for (let i = 0; i < 240; i++) s.step(10, dt, 300, 30);
  ok('a spring arrives', Math.abs(s.x - 10) < 0.01 && Math.abs(s.v) < 0.05, { x: s.x, v: s.v });
  const big = new Spring(0); big.step(1, 5, 900, 10);
  ok('a very long frame cannot throw it', Number.isFinite(big.x) && Math.abs(big.x) < 3, big.x);
}

const A = { x0: 10, y0: 100, x1: 110, y1: 140 }, B = { x0: 210, y0: 100, x1: 310, y1: 140 }, track = { x0: 6, y0: 96, x1: 314, y1: 144 };
{
  const lens = new TravellingLens();
  const first = lens.step(A, dt, false, 1400, track);
  ok('where it first appears, it simply is', first.x0 === A.x0 && first.x1 === A.x1 && first.bend === 0 && first.glint === 0);
  let rest = true;
  for (let i = 0; i < 30; i++) { const m = lens.step(A, dt, false, 1400, track); if (m.x0 !== A.x0 || m.x1 !== A.x1 || m.y0 !== A.y0 || m.y1 !== A.y1 || m.bend !== 0 || m.glint !== 0) rest = false; }
  ok('at rest it is exactly the box it was given: no bend, no light (Astra)', rest);
  // the choice moves right
  let widest = 0, thinnest = 1e9, leadFirst = false, maxBend = 0, maxGlint = 0, out = false, f = 0, settledAt = -1;
  for (f = 0; f < 120; f++) {
    const m = lens.step(B, dt, false, 1400, track);
    widest = Math.max(widest, m.x1 - m.x0); thinnest = Math.min(thinnest, m.y1 - m.y0);
    if (f === 3 && (m.x1 - A.x1) > 1.5 * (m.x0 - A.x0) && m.x1 > A.x1 + 5) leadFirst = true;
    maxBend = Math.max(maxBend, m.bend); maxGlint = Math.max(maxGlint, m.glint);
    if (m.x0 < track.x0 - 1e-6 || m.x1 > track.x1 + 1e-6) out = true;
    if (settledAt < 0 && m.x0 === B.x0 && m.x1 === B.x1 && m.bend === 0) settledAt = f;
  }
  ok('the edge toward the new choice sets off first', leadFirst);
  ok('so it stretches toward the choice on the way', widest > 1.25 * (B.x1 - B.x0), widest);
  ok('and thins a little while stretched', thinnest < (B.y1 - B.y0) - 0.5, thinnest);
  ok('its rim bends harder and carries a light only while it moves', maxBend > 0.5 && maxGlint > 0.15, { maxBend, maxGlint });
  ok('it never leaves its row', !out);
  ok('it settles exactly on the choice, within a second', settledAt > 0 && settledAt < 60, settledAt);
}
{
  // interrupted mid-flight: a new choice takes over at once
  const lens = new TravellingLens();
  lens.step(A, dt, false, 1400, track);
  for (let i = 0; i < 6; i++) lens.step(B, dt, false, 1400, track);
  let m = lens.step(A, dt, false, 1400, track);
  for (let i = 0; i < 120; i++) m = lens.step(A, dt, false, 1400, track);
  ok('interrupted on the way, it goes back and settles exactly', m.x0 === A.x0 && m.x1 === A.x1 && m.bend === 0 && m.glint === 0, m);
}
{
  const lens = new TravellingLens();
  lens.step(A, dt, true, 1400, track);
  const m = lens.step(B, dt, true, 1400, track);
  ok('reduced motion: the choice is shown at once, nothing travels', m.x0 === B.x0 && m.x1 === B.x1 && m.bend === 0 && m.glint === 0);
}
{
  const p = new Press();
  let m = p.step(false, dt, false);
  ok('a control left alone is exactly itself', m.give === 0 && m.bend === 0 && m.glint === 0);
  for (let i = 0; i < 12; i++) m = p.step(true, dt, false);
  ok('pressed, it gives', m.give > 0.8, m.give);
  let low = 1, frames = 0, back = false;
  for (let i = 0; i < 120; i++) { m = p.step(false, dt, false); low = Math.min(low, m.give); frames++; if (m.give === 0 && m.bend === 0 && m.glint === 0) { back = true; break; } }
  ok('let go, it springs back past its rest once', low < -0.05 && low > -0.4, low);
  ok('and is exactly itself again within a second', back && frames < 60, frames);
  const r = new Press();
  const d = r.step(true, dt, true), u = r.step(false, dt, true);
  ok('reduced motion: pressed is a steady lit rim, nothing moves', d.give === 0 && d.bend === 0 && d.glint > 0 && u.give === 0 && u.glint === 0);
}
ok('a pane that has arrived bends nothing extra', arriving(1, false) === 0);
ok('a pane arriving bends its edge harder the less of it is there', arriving(0.2, false) > arriving(0.8, false) && arriving(0.8, false) > 0);
ok('reduced motion: arriving is a plain fade', arriving(0.3, true) === 0);

done();
