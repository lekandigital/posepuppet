// A flight and stone (Tidewater 19, 2026-12-25). A leap is ballistic and used to ask nothing of stone: until 08's sea
// stack nothing solid stood out of the water in the dolphin's own depth. Found in candidate A (bay/swim.ts, the stack
// at the burst's pace): the stone's own push and nose-ease up the stack's sloping flank made the surface breach rule
// true, the dolphin leapt, and flew through the rock. What holds now:
//   - a flight (a surface breach, the verb's leap, a hop) is not begun where its arc would pass through stone;
//   - against stone a surface breach is the player's to ask for (the climb ordered), never the stone's own doing;
//   - at the surface, stone that slopes up out of the water is a wall, not a floor: the nose is not eased up along it,
//     and a body lifted out of it and held down again by the surface is moved out of it sideways;
//   - a leap in open water, and a leap that clears stone, is the leap it always was.
// Made-up stone, so every figure can be read off the shape. The real stack, in both worlds: stack.ts (in a tree that has 08).
import { ok, done } from '../_t';
import { SIM, DEEP_SIM, type SwimIntent } from '../../../src/dolphin/sim';
import type { TriSource } from '../../../src/arcade/underwater/solids';
import { box, setOf, rig, bodyClear, type Rig } from './_shapes';

const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const flat = (y: number) => () => y;
/** a rock with a flank that slopes up out of the water: a prism across x from -8 to 8, its section (z, y): a wall from the bed
 *  to 6 m under at z 30, then a face rising to 6 m over the water at z 38 (56 degrees: it crosses the surface at z 33.7), a wall behind */
function ramp(): TriSource {
  const X0 = -8, X1 = 8, S: [number, number][] = [[30, -20], [38, -20], [38, 6], [30, -6]];
  const p: number[] = [];
  for (const x of [X0, X1]) for (const [z, y] of S) p.push(x, y, z);
  // 0..3 at X0, 4..7 at X1; faces wound outward
  const idx = [0, 2, 1, 0, 3, 2, 4, 5, 6, 4, 6, 7, 0, 1, 5, 0, 5, 4, 1, 2, 6, 1, 6, 5, 2, 3, 7, 2, 7, 6, 3, 0, 4, 3, 4, 7];
  return { pos: new Float32Array(p), idx: new Uint16Array(idx) };
}
const RAMP = setOf([{ src: [ramp()] }], flat(-20));
/** a stack with upright faces: 8 m square, from the bed to 15 m over the water, its near face at z 30 */
const TOWER = setOf([{ src: [box(-4, -20, 30, 4, 15, 38)] }], flat(-20));
const OPEN = setOf([{ src: [box(900, -20, 900, 901, -19, 901)] }], flat(-20)); // stone, but nowhere near

/** run, measuring from OUTSIDE the simulation at every step: flights begun, steps in the air and in the water with a part of the body in stone, least water */
function fly(r: Rig, set: typeof RAMP, seconds: number, intent: (t: number) => Partial<SwimIntent>): { flights: number; airSteps: number; airIn: number; swimIn: number; least: number; leastAir: number; refused: number } {
  let flights = 0, airSteps = 0, airIn = 0, swimIn = 0, least = Infinity, leastAir = Infinity, last = r.sim.state.phase;
  const steps = Math.round(seconds / SIM.DT);
  for (let k = 0; k < steps; k++) {
    r.run(SIM.DT, () => intent(k * SIM.DT));
    const c = bodyClear(r.sim, set), ph = r.sim.state.phase;
    if (ph === 'air') { airSteps++; if (last !== 'air') flights++; if (c < 0) airIn++; if (c < leastAir) leastAir = c; } else if (c < 0) swimIn++;
    if (c < least) least = c;
    last = ph;
  }
  return { flights, airSteps, airIn, swimIn, least: r2(least), leastAir: r2(leastAir), refused: r.sim.deep ? r.sim.deep.arcRefused : 0 };
}
const BURST = { swim: 1, burst: true }, CLIMB = { swim: 1, burst: true, pitch: -1 };

// ================================================================ the flank that slopes up out of the water, at the burst's pace
for (const assist of ['full', 'standard', 'expert'] as const) {
  // level at it, a metre under: nobody asks for a leap
  const a = rig({ depth: 20, set: RAMP, assist, at: [0, -1.4, 6], speed: 9 });
  const A = fly(a, RAMP, 7, () => BURST);
  ok(`${assist}: held level at the sloping flank at the burst's pace for seven seconds: it does not leap (nobody asked), and no part of the body is in the stone at any step, in the water or out of it`, A.flights === 0 && a.sim.state.breachCount === 0 && A.swimIn === 0 && A.least > 0.03, { ...A, y: r2(a.sim.state.y), pitch: r2(a.sim.state.pitch) });
  ok('…and the nose is not standing up against it (the stone under it at the surface is a wall there, not a floor to rise along)', a.sim.state.pitch > -0.35, { pitch: r2(a.sim.state.pitch) });
  // the climb held into it: a leap is asked for, and its arc is the stone's
  const b = rig({ depth: 20, set: RAMP, assist, at: [0, -1.4, 6], speed: 9 });
  const B = fly(b, RAMP, 7, () => CLIMB);
  ok(`${assist}: the climb held into the same flank: every leap that is made is clear of the stone at every step of its flight, and the body is never in it in the water`, B.airIn === 0 && B.swimIn === 0 && B.least > 0.02, B);
}
// ================================================================ a stack with upright faces
{
  // far off, the climb held: the leap is made in open water short of the stack, as it always was
  const a = rig({ depth: 20, set: TOWER, at: [0, -1.4, -40], speed: 9 });
  const A = fly(a, TOWER, 3.2, () => CLIMB);
  ok('the climb held sixty metres short of an upright stack: it leaps (the arc is all open water), and nothing is refused', A.flights >= 1 && A.refused === 0 && A.airIn === 0, A);
  // from 6 to 16 m: each leap either clears or is not made
  let worstAir = Infinity, refusedSome = 0, inStone = 0, flights = 0;
  const rows: Record<string, unknown> = {};
  for (const from of [6, 8, 10, 12, 14, 16, 18, 22]) {
    const b = rig({ depth: 20, set: TOWER, at: [0, -1.0, 30 - from], speed: 9 });
    const B = fly(b, TOWER, 6, () => CLIMB);
    rows[`${from} m`] = `${B.flights} flight(s), ${B.refused} refused, least in the air ${B.leastAir}, least ${B.least}`;
    worstAir = Math.min(worstAir, B.leastAir); refusedSome += B.refused > 0 ? 1 : 0; inStone += B.airIn + B.swimIn; flights += B.flights;
  }
  ok('the climb held at the burst\'s pace from 6 to 22 m short of the stack\'s face, eight starts: no step of any flight, and no step in the water, has a part of the body in the stone; the leaps that would have met it were not begun', inStone === 0 && refusedSome >= 3 && worstAir > 0, { ...rows, leastInTheAirM: r2(worstAir), startsWithALeapRefused: refusedSome, flightsMade: flights });
  // beside it: the same leap as with no stone at all
  const mk = (set: typeof TOWER): Rig => rig({ depth: 20, set, at: [9, -1.0, 14], speed: 9 });
  const c = mk(TOWER), d = mk(OPEN);
  let same = true, air = 0;
  for (let k = 0; k < Math.round(5 / SIM.DT); k++) {
    c.run(SIM.DT, () => CLIMB); d.run(SIM.DT, () => CLIMB);
    const p = c.sim.state, q = d.sim.state;
    if (p.x !== q.x || p.y !== q.y || p.z !== q.z || p.phase !== q.phase || p.pitch !== q.pitch) same = false;
    if (p.phase === 'air') air++;
  }
  ok('a leap past the stack, five metres clear of its side: the same leap, step for step, as with no stone there', same && air > 60 && c.sim.deep!.arcRefused === 0, { stepsInTheAir: air, refused: c.sim.deep!.arcRefused });
  // away from it, touching it: still a leap
  const e = rig({ depth: 20, set: TOWER, at: [0, -1.0, 28.3], yaw: Math.PI, speed: 9 });
  const touching = bodyClear(e.sim, TOWER);
  const E = fly(e, TOWER, 2.5, () => CLIMB);
  ok('a leap AWAY from the stack, begun with the flukes against its face: it is made (the air asked for round the body grows from none where it leaves the water)', touching < 0.2 && E.flights >= 1 && E.airIn === 0 && E.refused === 0, { flukesToStoneAtTheStartM: r2(touching), ...E });
}
// ================================================================ the verb's own leap, and the hop
{
  const a = rig({ depth: 20, set: TOWER, at: [0, -6, 24], speed: 5 });
  const took = a.sim.launch(8);
  const A = fly(a, TOWER, 4, () => ({}));
  ok('the verb\'s leap from six metres down, six metres short of the stack and pointed at it: it is taken up, climbs, and at the surface is NOT made (the dolphin has come up beside the stone); never in the stone', took && A.flights === 0 && A.refused >= 1 && A.swimIn === 0 && A.least > 0.02 && a.sim.verb!.launch === null, A);
  const b = rig({ depth: 20, set: OPEN, at: [0, -6, 24], speed: 5 });
  b.sim.launch(8);
  const B = fly(b, OPEN, 4, () => ({}));
  ok('…the same leap with no stone ahead is a leap', B.flights === 1 && B.refused === 0, B);
  const c = rig({ depth: 20, set: TOWER, at: [0, SIM.SURFACE_Y, 26], speed: 6 });
  const hopped = c.sim.hop(1);
  ok('a hop three metres short of the stack\'s face and pointed at it: refused, and the speed is left as it was', !hopped && c.sim.deep!.arcRefused === 1 && c.sim.state.speed === 6 && c.sim.state.phase === 'swim', { speed: c.sim.state.speed });
  const d = rig({ depth: 20, set: TOWER, at: [0, SIM.SURFACE_Y, 0], speed: 6 });
  ok('…the same hop thirty metres short of it is a hop', d.sim.hop(1) && d.sim.verb!.hopping && d.sim.deep!.arcRefused === 0);
}
// ================================================================ open water: the layer changes no leap
{
  const mk = (deep: boolean): Rig => rig({ depth: 20, deep, set: deep ? OPEN : null, at: [0, -1.3, 0], speed: 9 });
  const a = mk(false), b = mk(true);
  let same = true, air = 0;
  for (let k = 0; k < Math.round(8 / SIM.DT); k++) {
    const it = k * SIM.DT < 3 ? CLIMB : BURST;
    a.run(SIM.DT, () => it); b.run(SIM.DT, () => it);
    const p = a.sim.state, q = b.sim.state;
    if (p.x !== q.x || p.y !== q.y || p.z !== q.z || p.phase !== q.phase) same = false;
    if (q.phase === 'air') air++;
  }
  ok('in open water a breach with the layer on is the breach of the parent build, step for step (eight seconds, the climb held three)', same && air > 60 && b.sim.state.breachCount === a.sim.state.breachCount && a.sim.state.breachCount >= 1, { stepsInTheAir: air, breaches: b.sim.state.breachCount });
}
void DEEP_SIM;
done();
