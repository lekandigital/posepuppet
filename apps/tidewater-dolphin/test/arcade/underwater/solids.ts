// The solid volumes (Tidewater 19): distances that are right, insides that are stone, water that is water.
import { ok, done } from '../_t';
import { SOLID, SolidSet, buildSolid, buildSolidNow } from '../../../src/arcade/underwater/solids';
import { box, IDENT, yawAt, setOf } from './_shapes';

const flat = (y: number) => () => y;
const n = { x: 0, y: 0, z: 0 };

// ---- a closed block 2 x 3 x 2 m standing on the bed at y = -10
{
  const g = buildSolidNow([box(-1, -10, -1, 1, -7, 1)], IDENT, { id: 'block', group: 0, groundAt: flat(-10) });
  const set = new SolidSet(); set.add(g);
  const cases: [number, number, number, number][] = [[1.5, -8.5, 0, 0.5], [1.3, -8.5, 0, 0.3], [0, -6.6, 0, 0.4], [-1.6, -8, 0.2, 0.6], [0, -8.5, 1.25, 0.25], [1.4, -8.5, 1.4, Math.hypot(0.4, 0.4)]];
  let worst = 0;
  for (const [x, y, z, want] of cases) worst = Math.max(worst, Math.abs(set.sample(x, y, z) - want));
  ok('distance to a block is right within 4 cm at six points beside, above and off its edge', worst < 0.04, { worstErrM: +worst.toFixed(3) });
  ok('inside the block the distance is negative', set.sample(0, -8.5, 0) < -0.5 && set.sample(0.6, -8.5, 0.5) < 0, { centre: +set.sample(0, -8.5, 0).toFixed(2) });
  const want = (2 * 3 * 2) / SOLID.CELL ** 3;
  ok('the stone inside is about the block\'s own volume (sealed by flooding from outside)', g.inside > want * 0.75 && g.inside < want * 1.6, { cells: g.inside, of: Math.round(want) });
  set.sample(1.4, -8.5, 0, n);
  ok('the way out of a face is its normal', n.x > 0.98 && Math.abs(n.y) < 0.1 && Math.abs(n.z) < 0.1, { n: [+n.x.toFixed(2), +n.y.toFixed(2), +n.z.toFixed(2)] });
  set.sample(0, -6.7, 0, n);
  ok('…and of the top, up', n.y > 0.98, { ny: +n.y.toFixed(2) });
  ok('far from everything the answer is FAR, and nothing is written', set.sample(40, -8, 40) === SOLID.FAR && set.sample(1.5, 5, 0) === SOLID.FAR);
  ok('beyond the band the answer is at least the band', set.sample(2.6, -8.5, 0) >= SOLID.BAND - 1e-6, { d: +set.sample(2.6, -8.5, 0).toFixed(2) });
  set.setGroup(0, false);
  ok('a group switched off is not there at all', set.sample(0, -8.5, 0) === SOLID.FAR && set.sample(1.3, -8.5, 0) === SOLID.FAR);
  set.setGroup(0, true);
  ok('…and is back when it is switched on', set.sample(0, -8.5, 0) < 0);
  // the same build twice, and built in slices
  const g2 = buildSolidNow([box(-1, -10, -1, 1, -7, 1)], IDENT, { id: 'block', group: 0, groundAt: flat(-10) });
  let same = g.d.length === g2.d.length; for (let i = 0; same && i < g.d.length; i++) same = g.d[i] === g2.d[i];
  ok('two builds of the same thing are identical, cell for cell', same);
  const it = buildSolid([box(-1, -10, -1, 1, -7, 1)], IDENT, { id: 'block', group: 0, groundAt: flat(-10), slice: 2 });
  let slices = 0, g3 = null; for (;;) { const r = it.next(); if (r.done) { g3 = r.value; break; } slices++; }
  let same3 = g3.d.length === g.d.length; for (let i = 0; same3 && i < g.d.length; i++) same3 = g.d[i] === g3.d[i];
  ok('a build spread over slices gives the same grid', same3 && slices >= 5, { slices });
}

// ---- a scan with no bottom: stone when the bed closes it, hollow when it hangs clear of the bed
{
  const sunk = buildSolidNow([box(-1.5, -10.4, -1.5, 1.5, -7.5, 1.5, ['bottom'])], IDENT, { id: 'scan', group: 0, groundAt: flat(-10) });
  const s1 = new SolidSet(); s1.add(sunk);
  ok('an open-bottomed scan sunk into the bed is stone inside (the bed seals it)', s1.sample(0, -8.8, 0) < -0.5, { centre: +s1.sample(0, -8.8, 0).toFixed(2), inside: sunk.inside });
  const hung = buildSolidNow([box(-1.5, -8.5, -1.5, 1.5, -5.5, 1.5, ['bottom'])], IDENT, { id: 'hung', group: 0, groundAt: flat(-10) });
  const s2 = new SolidSet(); s2.add(hung);
  ok('the same shape hung clear of the bed is a shell with water in it (what is open is open)', s2.sample(0, -7, 0) > 0.5, { centre: +s2.sample(0, -7, 0).toFixed(2) });
}

// ---- a thin sheet: a distance on both sides, no inside
{
  const sheet = { pos: new Float32Array([-2, -6, -2, 2, -6, -2, 2, -6, 2, -2, -6, 2]), idx: new Uint16Array([0, 1, 2, 0, 2, 3]) };
  const set = setOf([{ src: [sheet] }], flat(-12));
  ok('a sheet one triangle thick is met from above and from below', Math.abs(set.sample(0, -5.6, 0) - 0.4) < 0.03 && Math.abs(set.sample(0, -6.5, 0) - 0.5) < 0.03, { above: +set.sample(0, -5.6, 0).toFixed(2), below: +set.sample(0, -6.5, 0).toFixed(2) });
  set.sample(0, -6.4, 0, n);
  ok('…and the way out from below it is down', n.y < -0.95, { ny: +n.y.toFixed(2) });
}

// ---- a pavilion (four pillars and a roof), turned 30 degrees: the model of the temple's case
{
  const src = [box(-3, 0, -3, -2.2, 4, -2.2), box(2.2, 0, -3, 3, 4, -2.2), box(-3, 0, 2.2, -2.2, 4, 3), box(2.2, 0, 2.2, 3, 4, 3), box(-3.4, 4, -3.4, 3.4, 5, 3.4)];
  const m = yawAt(Math.PI / 6, 10, -15, 20);
  const set = setOf([{ src, m }], flat(-15));
  ok('under the roof, between the pillars, is open water at its own depth', set.sample(10, -13, 20) >= SOLID.BAND - 1e-6 && set.sample(10, -11.9, 20) >= SOLID.BAND - 1e-6, { mid: +set.sample(10, -13, 20).toFixed(2) });
  ok('the roof is stone, and the pillars are', set.sample(10, -10.5, 20) < 0 && set.sample(10 + Math.cos(Math.PI / 6) * 2.6 + Math.sin(Math.PI / 6) * 2.6, -13, 20 - Math.sin(Math.PI / 6) * 2.6 + Math.cos(Math.PI / 6) * 2.6) < 0);
  const ceil = set.ceilingAbove(10, -14, 20, 10);
  ok('the roof is found above a point inside (its underside is 4 m over the floor)', Math.abs(ceil - (-11)) < 0.45, { ceilingY: +ceil.toFixed(2) });
  ok('and there is none above a point beside the pavilion', set.ceilingAbove(18, -14, 20, 10) === Infinity);
}

// ---- many grids: the plan index finds the right one
{
  const parts = [];
  for (let i = 0; i < 12; i++) parts.push({ src: [box(-0.5, -10, -0.5, 0.5, -6, 0.5)], m: yawAt(i * 0.3, i * 7, 0, (i % 3) * 9), group: i % 2 });
  const set = setOf(parts, flat(-10));
  let all = true;
  for (let i = 0; i < 12; i++) all = all && set.sample(i * 7, -8, (i % 3) * 9) < 0 && set.sample(i * 7 + 3.5, -8, (i % 3) * 9 + 4.5) > 0.5;
  ok('twelve columns over 80 m: each is stone where it stands and water between', all);
  set.setGroup(1, false);
  ok('switching one group off leaves the other standing', set.sample(0, -8, 0) < 0 && set.sample(7, -8, 9) === SOLID.FAR);
  const a0 = set.stats.asked;
  const t0 = Date.now();
  let acc = 0;
  for (let k = 0; k < 400000; k++) acc += set.sample((k % 800) * 0.1, -8, (k % 270) * 0.1, n) < 0 ? 1 : 0;
  const ns = ((Date.now() - t0) * 1e6) / 400000;
  ok('a question costs well under a microsecond', ns < 600 && set.stats.asked - a0 === 400000 && acc > 0, { nsEach: Math.round(ns) });
}
done();
