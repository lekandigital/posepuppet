// Turns in a column gap, and a retreat at speed (Tidewater 19, 2026-12-25). By real keys through the game's own
// controls, at the real colonnade, in whichever world the tree builds (TW_WORLD=legacy for the original island).
//   - the slalom: in through one gap of a row of the colonnade and out through the next, down the whole row, the
//     turn begun INSIDE each gap (the next gap is steered for the moment the middle of this one is reached), at the
//     cruise and on the burst, in Full and Expert. A gap counts only if the body's reference point was between its two
//     columns (within their line) when it was threaded;
//   - a column met head on at the burst's pace and left behind: straight at a standing column of the west row from the
//     open sand, the first stone touched being THAT column (within 2.6 m of its middle) at 7 m/s or more; a second
//     later the hand turns for open water with the burst still held: ten metres off within six seconds, never inside
//     stone, no step refused. (A column is slid round, not stopped at: the press into a wall and the way out of it at
//     speed are glance.ts's and the page's deep-glance-fast and deep-block-wall-fast.)
// Every frame is measured from OUTSIDE the simulation: the body's own spheres against the stone itself.
import { ok, done } from '../_t';
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
import { DEEP_SIM } from '../../../src/dolphin/sim';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const st = await makeStage();
const R = st.ruins as Any;
if (!R || !R.columns || R.columns.length < 4) { ok('SKIPPED: this world has no colonnade', true); done(); }
const w = st.w;
console.log(`# world: ${w.name}; ${R.columns.length} standing columns; rows at x ${R.rows.west} and ${R.rows.east}`);
const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const KEYS = { seed: 1, rates: { leanX: 40, leanY: 40, crouch: 2, tall: 2, armsOut: 2.5, armsUp: 2.5, handsFwd: 2.5, yaw: 90, stepX: 0.8 } };
const n = { x: 0, y: 0, z: 0 };
const B = DEEP_SIM.BODY;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

interface Meas { frames: number; inStone: number; least: number; touches: number; holds: number; backOffs: number; stuckS: number }
function run(start: { x: number; y: number; z: number; yaw: number }, assist: string, seconds: number, policy: (s: Any, t: number, mem: Any) => Any): { m: Meas; mem: Any } {
  const world = st.world({ start }) as Any;
  const inner = world.onFrame;
  const m: Meas = { frames: 0, inStone: 0, least: 99, touches: 0, holds: 0, backOffs: 0, stuckS: 0 };
  world.onFrame = (cam: Any, s: Any, t: number, view: Any) => {
    inner(cam, s, t, view);
    m.frames++;
    const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch);
    const fx = sy * cp, fy = -sp, fz = cy * cp, cr = Math.cos(s.roll), sr = Math.sin(s.roll);
    const ux = sy * sp * cr + cy * sr, uy = cp * cr, uz = cy * sp * cr - sy * sr;
    let least = 99;
    for (let i = 0; i < B.length; i++) { const b = B[i]!; const d = st.set.sample(s.x + fx * b[0] + ux * b[1], s.y + fy * b[0] + uy * b[1], s.z + fz * b[0] + uz * b[1], n) - b[2]; if (d < least) least = d; }
    if (least < 0) m.inStone++;
    if (least < m.least) m.least = least;
  };
  const seen = (s: Any, t: number, mem: Any): Any => {
    const D = s.arcade.deep;
    if (D) { m.touches = D.touches ?? 0; m.holds = D.pinch ? D.pinch.holds : 0; m.backOffs = D.pinch ? D.pinch.backOffs : 0; }
    // (a second without a quarter of a metre made is a second stuck)
    if (!mem.p || t - mem.p.t >= 1) { if (mem.p && Math.hypot(s.x - mem.p.x, s.y - mem.p.y, s.z - mem.p.z) < 0.25 && !mem.resting) m.stuckS += t - mem.p.t; mem.p = { x: s.x, y: s.y, z: s.z, t }; }
    return policy(s, t, mem);
  };
  const r = playOffline({ name: 'gap', seconds, flags: `assist=${assist}`, performer: KEYS, policy: seen } as never, { world });
  m.least = r2(m.least);
  return { m, mem: r.mem as Any };
}
/** the keys for a heading and a depth, as a keyboard player holds them: the turn key let go as the nose comes round */
function keysFor(s: Any, mem: Any, t: number, tx: number, tz: number, ty: number, fast: boolean): string[] {
  const dl = mem.lt === undefined ? 1 / 30 : Math.max(1e-3, t - mem.lt); mem.lt = t;
  const turn = wrap(Math.atan2(tx - s.x, tz - s.z) - s.yaw);
  const rate = mem.yaw === undefined ? 0 : wrap(s.yaw - mem.yaw) / dl; mem.yaw = s.yaw;
  const lead = wrap(turn - rate * 0.2);
  const k: string[] = [];
  if (Math.abs(lead) > 0.05) k.push(lead * (s.steer ?? 1) > 0 ? 'KeyD' : 'KeyA');
  const sink = Math.max(-6, Math.min(6, s.y - ty));
  const e = Math.asin(Math.max(-0.8, Math.min(0.8, sink / Math.max(s.speed, 2.5)))) - s.pitch;
  if (e > 0.07) k.push('KeyW'); else if (e < -0.07) k.push('KeyS');
  if (fast) { k.push('Space'); k.push('ShiftLeft'); } else if (s.speed < 5.2) k.push('Space');
  return k;
}

// ================================================================ the slalom down a row of the colonnade
{
  const cols: number[][] = R.columns;
  // (the row that has the more columns still standing: the west one on the original island, the east one in Moanara)
  const gapsOf = (rowX: number): { x: number; z: number; half: number }[] => {
    const row = cols.filter((c) => Math.abs(c[0]! - rowX) < 1.2).sort((a, b) => a[1]! - b[1]!);
    const g: { x: number; z: number; half: number }[] = [];
    for (let i = 0; i + 1 < row.length; i++) { const dz = row[i + 1]![1]! - row[i]![1]!; if (dz > 2.2 && dz < 12) g.push({ x: (row[i]![0]! + row[i + 1]![0]!) / 2, z: (row[i]![1]! + row[i + 1]![1]!) / 2, half: dz / 2 }); }
    return g;
  };
  const gw = gapsOf(R.rows.west as number), ge = gapsOf(R.rows.east as number);
  const gaps = ge.length > gw.length ? ge : gw, which = ge.length > gw.length ? 'east' : 'west';
  console.log(`# the ${which} row: ${gaps.length} gaps of ${gaps.map((g) => r2(g.half * 2)).join(', ')} m between their columns' middles`);
  const axisX = R.axis.x as number;
  if (gaps.length < 2) ok(`SKIPPED: this world's colonnade has no row with two gaps between standing columns (${R.columns.length} standing)`, true);
  else for (const [assist, fast] of [['full', false], ['expert', false], ['full', true], ['expert', true]] as const) {
    const g0 = gaps[0]!;
    const y0 = w.bareGround(axisX, g0.z - 8) + 2.4;
    const { m, mem } = run({ x: axisX, y: y0, z: g0.z - 9, yaw: 0 }, assist, 150, (s, t, me) => {
      if (me.i === undefined) Object.assign(me, { i: 0, side: -1, threaded: [], turnIn: [], t0: t });
      // the points: the middle of each gap in turn; between two gaps, nothing: the next gap is steered for at once
      const g = gaps[me.i];
      if (!g) { me.done = true; me.seconds = r2(t - me.t0); return { tag: 'done', done: true, keys: [], noBody: true }; }
      const ty = w.bareGround(g.x, g.z) + 2.4;
      const d = Math.hypot(s.x - g.x, s.z - g.z);
      if (d < 1.3 && Math.abs(s.z - g.z) < g.half - 0.5) {
        // threaded: between its two columns. How hard it was turning there (the next gap is on the same row: a turn of more than a right angle)
        me.threaded.push(me.i); me.turnIn.push(r2(Math.abs(me.rateNow ?? 0))); me.i++; me.tLeg = t;
        return { tag: 'next gap', keys: keysFor(s, me, t, g.x, g.z, ty, fast), noBody: true };
      }
      if (me.tLeg !== undefined && t - me.tLeg > 40) { me.gaveUp = me.i; me.done = true; return { tag: 'gave up', done: true, keys: [], noBody: true }; }
      if (me.tLeg === undefined) me.tLeg = t;
      const k = keysFor(s, me, t, g.x, g.z, ty, fast);
      me.rateNow = me.yawPrev2 === undefined ? 0 : wrap(s.yaw - me.yawPrev2) * 30; me.yawPrev2 = s.yaw;
      return { tag: `gap ${me.i}`, keys: k, noBody: true };
    });
    // (on the burst a dolphin does not come round a column into the next gap five metres on: it swings wide and comes
    // back when it can. What is asked there is that at least two gaps are threaded at that pace, and that nothing goes wrong.)
    const threaded = (mem.threaded || []).length;
    ok(`KEYBOARD, ${assist} assist, ${fast ? `on the burst: the slalom down the ${which} row: at least two of its ${gaps.length} gaps threaded between their columns at that pace (a turn of more than a right angle at nine metres a second is wider than a gap)` : `at the cruise: the slalom down the ${which} row: every one of its ${gaps.length} gaps threaded between its two columns, the turn for the next begun inside it`}; never inside stone at any frame; never stuck`, (fast ? threaded >= 2 : !!mem.done && mem.gaveUp === undefined && threaded === gaps.length) && m.inStone === 0 && m.least > 0.02 && m.stuckS < 3, { gapsThreaded: (mem.threaded || []).length, of: gaps.length, seconds: mem.seconds ?? null, leastWaterToStoneM: m.least, framesInStone: m.inStone, touchesOfStone: m.touches, stepsNotMade: m.holds, backedOffSteps: m.backOffs, stuckS: r2(m.stuckS), turnRateInEachGapRadS: mem.turnIn });
  }
}

// ================================================================ a column met head on at the burst's pace, and left behind
{
  const cols: number[][] = R.columns;
  // (a column of the west row, come at from the open sand to the west of it: nothing else stands on that line)
  const westRow = cols.filter((q) => Math.abs(q[0]! - (R.rows.west as number)) < 1.2).sort((a, b) => a[1]! - b[1]!);
  const c = westRow[1] ?? westRow[0] ?? cols[0]!;
  const cx = c[0]!, cz = c[1]!;
  for (const assist of ['full', 'standard', 'expert'] as const) {
    // from 26 m to the west of the column, straight at it on the burst
    const sx = cx - 26, sz = cz, y = w.bareGround(cx - 2, cz) + 2.4;
    const { m, mem } = run({ x: sx, y: Math.max(y, w.bareGround(sx, sz) + 1.5), z: sz, yaw: Math.PI / 2 }, assist, 40, (s, t, me) => {
      const D = s.arcade.deep;
      if (me.phase === undefined) Object.assign(me, { phase: 'in', touches0: D.touches });
      const d = Math.hypot(s.x - cx, s.z - cz);
      if (me.phase === 'in') {
        if (D.touches > me.touches0 && me.metAt === undefined) { me.metAt = t; me.metSpeed = r2(me.lastSpeed ?? s.speed); me.metD = r2(d); }
        me.lastSpeed = s.speed;
        if (me.metAt !== undefined && t - me.metAt > 1.0) { me.phase = 'away'; me.awayAt = t; }
        return { tag: 'at the column', keys: keysFor(s, me, t, cx, cz, y, true), noBody: true };
      }
      // away: back the way it came, the burst still held
      if (d > 10 && me.clearAt === undefined) { me.clearAt = r2(t - me.awayAt); me.clearSpeed = r2(s.speed); }
      if (me.clearAt !== undefined && t - me.awayAt > me.clearAt + 0.5) return { tag: 'done', done: true, keys: [], noBody: true };
      return { tag: 'retreat', keys: keysFor(s, me, t, sx - 20, sz, y, true), noBody: true };
    });
    ok(`KEYBOARD, ${assist} assist: straight at a standing column on the burst: THAT column is the first stone met, at 7 m/s or more; a second later the hand turns for open water with the burst held, and the dolphin is ten metres off the column within six seconds, never inside stone, never stuck`, mem.metAt !== undefined && mem.metSpeed >= 7 && mem.metD < 2.6 && mem.clearAt !== undefined && mem.clearAt < 6 && m.inStone === 0 && m.least > 0.02 && m.stuckS < 1.5, { speedAtFirstTouchMS: mem.metSpeed ?? null, metresFromItsMiddleAtTheTouch: mem.metD ?? null, tenMetresOffAfterS: mem.clearAt ?? null, speedThenMS: mem.clearSpeed ?? null, leastWaterToStoneM: m.least, framesInStone: m.inStone, stepsNotMade: m.holds, backedOffSteps: m.backOffs });
  }
}
done();
