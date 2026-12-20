// The swim simulation's opt-in path with depth (Tidewater 19): setDeep().
// Synthetic water and simple shapes, so every number here has a reason that can be read off the shape.
import { ok, done } from '../_t';
import { SwimSim, SIM, DEEP_SIM, NEUTRAL_INTENT } from '../../../src/dolphin/sim';
import { box, yawAt, setOf, rig, bodyClear } from './_shapes';

const r2 = (v: number): number => Math.round(v * 100) / 100;
const flat = (y: number) => () => y;
const W = { swim: 1, pitch: 1 }, LEVEL = { swim: 1 }, S = { swim: 1, pitch: -1 };

// ================================================================ the deep layer: a deliberate dive stays down
{
  // the parent build: W held in Full Assist stalls at three quarters of the depth; W released floats back up
  const a = rig({ depth: 20, deep: false, at: [0, -1.3, 0] });
  a.run(8, () => W);
  const stall = a.sim.state.y, stallPitch = a.sim.state.pitch;
  a.run(12, () => LEVEL);
  ok('PARENT: W held in Full Assist stalls at 75% of the depth, nose down', Math.abs(stall - -15) < 0.4 && stallPitch > 1.4, { y: r2(stall), pitch: r2(stallPitch) });
  ok('PARENT: W released, the dolphin floats back to cruising depth', a.sim.state.y > -1.6, { y: r2(a.sim.state.y) });

  const b = rig({ depth: 20, at: [0, -1.3, 0] });
  const down = b.run(8, () => W);
  const atBed = b.sim.state.y, bedPitch = b.sim.state.pitch;
  ok('W held in Full Assist reaches the bed: the reference point skims at its clearance', atBed < -20 + DEEP_SIM.SKIM_CLEAR + 0.25 && atBed > -20 + DEEP_SIM.SKIM_CLEAR - 0.1, { y: r2(atBed), want: -20 + DEEP_SIM.SKIM_CLEAR });
  ok('…level along it, not standing on its nose', Math.abs(bedPitch) < 0.08, { pitch: r2(bedPitch) });
  ok('…and no part of the body nearer the sand than its skin', down.minBodyBed > DEEP_SIM.GROUND_SKIN - 0.01, { leastM: r2(down.minBodyBed) });
  ok('the body is in the deep layer', b.sim.deep!.on);
  b.run(1.2, () => LEVEL);
  const y0 = b.sim.state.y;
  b.run(10, () => LEVEL);
  ok('W released: it levels off and stays down (10 s, no float back)', Math.abs(b.sim.state.y - y0) < 0.15 && Math.abs(b.sim.state.pitch) < 0.02, { before: r2(y0), after: r2(b.sim.state.y) });
  // a pause: the brake holds it there
  b.run(4, () => ({ brake: true }));
  ok('a pause on the brake: still down, nearly still', Math.abs(b.sim.state.y - y0) < 0.2 && b.sim.state.speed < 0.6, { y: r2(b.sim.state.y), speed: r2(b.sim.state.speed) });
  // the climb
  const up = b.run(5, () => S, 1 / 30);
  const leftAt = up.rows.find((r) => r.y > -7.4);
  ok('S held: it climbs out of the layer within five seconds from a standstill (the layer ends above 7 m)', !!leftAt && leftAt.t - up.rows[0]!.t < 5 && !b.sim.deep!.on, { y: r2(b.sim.state.y), after: leftAt ? r2(leftAt.t - up.rows[0]!.t) : null });
  // (holding the climb right through the surface is the old breach, as it always was; let go below it and the float takes over)
  const c = rig({ depth: 20, at: [0, -15, 0] });
  c.run(1.0, () => LEVEL); c.run(1.45, () => S); c.run(8, () => LEVEL);
  ok('the climb let go below the surface: the dolphin floats up to cruising depth and stays in the water', c.sim.state.phase === 'swim' && c.sim.state.y > -1.6 && c.sim.state.y < -1.0 && c.sim.state.breachCount === 0, { y: r2(c.sim.state.y) });
}

// ---- the squat is still the squat: C held parks where it always did, with the layer or without
{
  const a = rig({ depth: 20, deep: false, at: [0, -1.3, 0] });
  const b = rig({ depth: 20, at: [0, -1.3, 0] });
  a.run(8, () => ({ swim: 1, depthTrim: 1 })); b.run(8, () => ({ swim: 1, depthTrim: 1 }));
  ok('C held (the squat) parks at the same depth as on the parent build, to the last digit', a.sim.state.y === b.sim.state.y && b.sim.state.y > -7.0 && b.sim.state.y < -5.8, { y: r2(b.sim.state.y) });
  ok('…and that is not the deep layer', !b.sim.deep!.on);
  a.run(6, () => LEVEL); b.run(6, () => LEVEL);
  ok('C let go without a burst: the float back up is the same', a.sim.state.y === b.sim.state.y, { y: r2(b.sim.state.y) });
}

// ---- open water, nothing deliberate: the layer changes nothing at all
{
  const mk = (deep: boolean) => rig({ depth: 14, deep, at: [0, -2.5, 0] });
  const a = mk(false), b = mk(true);
  const script = (s: unknown, t: number) => (t < 3 ? { swim: 1, kicks: 0 } : t < 4.5 ? { swim: 1, roll: 0.8 } : t < 6 ? { swim: 1, depthTrim: 1 } : t < 9 ? { swim: 1, burst: true } : t < 10 ? { swim: 1, pitch: -1 } : { swim: 1, roll: -0.5 });
  a.run(16, script); b.run(16, script);
  const eq = (['x', 'y', 'z', 'yaw', 'pitch', 'speed'] as const).every((k) => a.sim.state[k] === b.sim.state[k]);
  ok('swim, turn, squat, burst, climb and a leap in 14 m of open water: the same to the last digit with the layer as without', eq && a.sim.state.breachCount === b.sim.state.breachCount, { x: a.sim.state.x, breaches: b.sim.state.breachCount });
}

// ---- a squat's passing forward lean is not a deliberate descent (a waist-up player's fold tips the trunk on its way down)
{
  const b = rig({ depth: 6, at: [0, -1.3, 0] });
  // the fold: a quarter of a second of "nose down" before the squat's own depth takes over, again and again
  b.run(6, (_s, t) => ((t % 2) < 0.25 ? { swim: 1, pitch: 0.6 } : (t % 2) < 1.2 ? { swim: 1, depthTrim: 1, pitch: 0.3 } : { swim: 1 }));
  ok('three squats, each beginning with a forward tip of the trunk: never counted as a deliberate descent (the bed\'s clearance is not relaxed)', b.sim.deep!.relax === 0 && b.sim.state.y > -6 + 1.15, { relax: b.sim.deep!.relax, y: r2(b.sim.state.y) });
  b.run(0.6, () => W);
  ok('…and the nose held down for half a second with no squat is one', b.sim.deep!.relax === 1);
}
// ---- a leap that comes down in water too shallow to swim in is brought back to the water it flew over
{
  const shelf = (x: number, z: number) => (z > 30 ? -1.2 : -8); // a beach shelf: 1.2 m of water beyond z = 30
  const sampler = { inWater: (x: number, z: number) => shelf(x, z) < -1.8, shoreDistance: (x: number, z: number) => 30 - z, depthAt: (x: number, z: number) => -shelf(x, z), containmentBand: 1, terrainHeight: shelf };
  const mk = (deep: boolean): SwimSim => {
    const sim = new SwimSim(sampler as never);
    sim.setVerb(true);
    if (deep) sim.setDeep({ groundAt: shelf, solid: () => 1e6 });
    const s = sim.state; s.x = 0; s.y = -3; s.z = 27.5; s.yaw = 0; s.speed = 6; s.wvx = 0; s.wvz = 6;
    sim.launch(8);
    for (let k = 0; k < 1200; k++) sim.step({ ...NEUTRAL_INTENT, swim: 1 });
    return sim;
  };
  const parent = mk(false), mine = mk(true);
  ok('PARENT: a leap that lands on a shelf too shallow to swim in leaves the dolphin held there for good (reported to 01 and First Light)', !sampler.inWater(parent.state.x, parent.state.z), { z: r2(parent.state.z), waterM: -shelf(0, parent.state.z) });
  ok('with the layer: it is brought back along its own line to the last water it flew over, and swims on', sampler.inWater(mine.state.x, mine.state.z) && mine.deep!.landedBack === 1, { z: r2(mine.state.z), landedBack: mine.deep!.landedBack });
}

// ---- nobody steering: the dolphin comes up out of the layer by itself
{
  const b = rig({ depth: 20, at: [0, -1.3, 0] });
  b.run(6, () => W); b.run(1.5, () => LEVEL);
  const y0 = b.sim.state.y;
  b.run(2.5, () => ({ autopilot: true }));
  const y1 = b.sim.state.y;
  b.run(12, () => ({ autopilot: true }));
  ok('tracking lost for under 3 s: it holds its depth', Math.abs(y1 - y0) < 0.2, { before: r2(y0), after: r2(y1) });
  ok('lost for longer: it rises out of the layer at 1.5 m/s and stops there (never left down, never snapped up)', !b.sim.deep!.on && b.sim.state.y > -7.2 && b.sim.state.y < -6.2, { y: r2(b.sim.state.y) });
}

// ---- the other assists: no depth share to relax, the same bed, the same layer
for (const assist of ['standard', 'expert'] as const) {
  const b = rig({ depth: 20, assist, at: [0, -1.3, 0] });
  const d = b.run(8, () => W);
  b.run(assist === 'expert' ? 0.2 : 1.2, () => LEVEL);
  const y0 = b.sim.state.y;
  b.run(6, () => LEVEL);
  ok(`${assist}: the bed is reached, the body clear of it, and the depth is kept`, y0 < -18.6 && d.minBodyBed > 0.09 && Math.abs(b.sim.state.y - y0) < (assist === 'expert' ? 2.5 : 0.2), { y: r2(y0), after: r2(b.sim.state.y), leastM: r2(d.minBodyBed) });
}

// ---- a bed that slopes: the dive follows it down and comes up with it
{
  const slope = (x: number, z: number) => -10 - Math.max(0, Math.min(10, (z - 10) * 0.35)); // 10 m, falling 0.35 in 1 to 20 m, then flat
  const b = rig({ bed: slope, at: [0, -1.3, -10] });
  const d = b.run(14, () => W);
  const tail = d.rows.filter((r) => r.z > 14 && r.z < 36);
  const clear = tail.map((r) => r.y - slope(r.x, r.z));
  ok('W held down a 19 degree slope: the body follows the bed into the deep (reference 0.6 to 1.5 m over it all the way)', tail.length > 10 && Math.min(...clear) > 0.55 && Math.max(...clear) < 1.6, { least: r2(Math.min(...clear)), most: r2(Math.max(...clear)), n: tail.length });
  ok('…with no part of it in the sand', d.minBodyBed > 0.09, { leastM: r2(d.minBodyBed) });
  // and back up the same slope, level input: the rising bed lifts it
  const up = rig({ bed: slope, at: [0, slope(0, 60) + 0.9, 60], yaw: Math.PI });
  const u = up.run(9, () => LEVEL);
  ok('swimming level at the bed toward rising ground: carried up the slope, never into it', u.minBodyBed > 0.09 && up.sim.state.y > -12.5, { y: r2(up.sim.state.y), leastM: r2(u.minBodyBed) });
}

// ================================================================ stone
// a wall 6 m wide, 6 m high, half a metre thick, across the dolphin's path at z = 20
const wall = setOf([{ src: [box(-3, -16, 20, 3, -10, 20.5)] }], flat(-16));
for (const [name, speed, intent] of [['cruise (5 m/s)', 5, { swim: 1 }], ['the burst (9 m/s)', 9, { swim: 1, burst: true }]] as const) {
  const b = rig({ depth: 16, set: wall, assist: 'expert', at: [0, -13, 8], speed });
  const d = b.run(5, () => intent);
  ok(`a wall met head on at ${name}: stopped at it, on the near side`, b.sim.state.z < 20 && b.sim.state.z > 18.0 && Math.abs(b.sim.state.x) < 0.2, { z: r2(b.sim.state.z), x: r2(b.sim.state.x) });
  ok('…no part of the body ever in the stone (every step, measured against the stone itself)', d.minStone > 0.03 && bodyClear(b.sim, wall) > 0.03, { leastM: r2(d.minStone), pushes: b.sim.deep!.pushes, worstPenM: r2(b.sim.deep!.worstPenM) });
  // pressed there: no jitter
  const hold = b.run(2, () => intent, 1 / 120);
  const zs = hold.rows.map((r) => r.z);
  ok('…pressed against it: it does not shake (less than a millimetre in two seconds)', Math.max(...zs) - Math.min(...zs) < 0.001, { rangeMm: r2((Math.max(...zs) - Math.min(...zs)) * 1000) });
  // immediate reversal: turn away and swim: it leaves
  b.run(2.4, () => ({ swim: 1, roll: 1 }));
  b.run(2.5, () => ({ swim: 1 }));
  ok('…and turning away leaves at once (free of the wall, moving at swimming speed)', bodyClear(b.sim, wall) > 0.6 && b.sim.contactState().dispSpeed > 3, { clearM: r2(bodyClear(b.sim, wall)), speed: r2(b.sim.contactState().dispSpeed) });
}
{
  // fastest the dolphin ever goes (a run of skips' 10.5 m/s) in one frame hitch: 12 fixed steps back to back, as the page does
  const b = rig({ depth: 16, set: wall, assist: 'expert', at: [0, -13, 18.2], speed: 10.5 });
  let least = Infinity;
  for (let k = 0; k < 12; k++) { b.sim.step({ ...NEUTRAL_INTENT, swim: 1, burst: true }); least = Math.min(least, bodyClear(b.sim, wall)); }
  ok('a frame hitch at 10.5 m/s (twelve steps at once, 1.05 m of travel) one metre from the wall: not through it, not in it', b.sim.state.z < 20 && least > 0.03, { z: r2(b.sim.state.z), leastM: r2(least) });
  ok('(the most the body can travel in one fixed step is 9 cm; the thinnest thing it can meet is its own radius away)', 10.5 * SIM.DT < 0.09);
}
{
  // at an angle: the motion along the wall is kept, and it is the part of the heading that runs along it
  const wide = setOf([{ src: [box(-14, -16, 20, 14, -10, 20.5)] }], flat(-16));
  for (const [deg, name] of [[45, '45'], [20, '20 (glancing)'], [80, '80 (nearly square on)']] as const) {
    const a = (deg * Math.PI) / 180; // the angle between the heading and the wall's face
    const b = rig({ depth: 16, set: wide, assist: 'expert', at: [-9, -13, 20 - 6 * Math.sin(a) - 1.6], yaw: Math.PI / 2 - a });
    const d = b.run(2.6, () => ({ swim: 1 }));
    const mid = b.run(0.5, () => ({ swim: 1 }), 1 / 120);
    const along = (mid.rows[mid.rows.length - 1]!.x - mid.rows[0]!.x) / (mid.rows[mid.rows.length - 1]!.t - mid.rows[0]!.t);
    const want = 5 * Math.cos(a);
    ok(`a wall met at ${name} degrees: the dolphin slides along it at the speed its heading has along it`, Math.abs(along - want) < 0.35 && b.sim.state.z < 20 && d.minStone > 0.03, { alongMs: r2(along), want: r2(want), leastM: r2(d.minStone) });
  }
  const b = rig({ depth: 16, set: wall, assist: 'expert', at: [-2.2, -13, 14], yaw: Math.PI / 4 });
  b.run(5, () => ({ swim: 1 }));
  ok('…and off the end of a wall it swims on', b.sim.state.z > 21 || b.sim.state.x > 3.4, { x: r2(b.sim.state.x), z: r2(b.sim.state.z) });
}
{
  // Full Assist and nobody turning: the nose is turned along the wall, so nobody is parked against it
  const b = rig({ depth: 16, set: wall, assist: 'full', at: [0.3, -13, 10] });
  b.run(1.2, () => ({ swim: 1, pitch: 1 })); // (get under the layer's top so the float does not lift it over)
  const z0 = b.sim.state.z;
  b.run(9, () => ({ swim: 1 }));
  ok('Full Assist, dead on, no turn held: turned along the wall and round its end within nine seconds', b.sim.state.z > 20.6 || Math.abs(b.sim.state.x) > 3.3, { x: r2(b.sim.state.x), z: r2(b.sim.state.z), from: r2(z0) });
}

// ---- a corner (two walls at a right angle), swum into and out of
{
  const corner = setOf([{ src: [box(-4, -16, 20, 4, -10, 20.5), box(3.5, -16, 14, 4, -10, 20.5)] }], flat(-16));
  const b = rig({ depth: 16, set: corner, assist: 'expert', at: [1.5, -13, 12], yaw: 0.5 });
  const d = b.run(5, () => ({ swim: 1 }));
  const hold = b.run(1.5, () => ({ swim: 1 }), 1 / 120);
  const xs = hold.rows.map((r) => r.x), zs = hold.rows.map((r) => r.z);
  ok('into a corner and held there: it stays (it does not shoot off along a wall), no part in the stone, no shaking', b.sim.state.x > 1.5 && b.sim.state.z > 17.5 && d.minStone > 0.03 && Math.max(...xs) - Math.min(...xs) < 0.02 && Math.max(...zs) - Math.min(...zs) < 0.02, { x: r2(b.sim.state.x), z: r2(b.sim.state.z), leastM: r2(d.minStone), rangeMm: r2(Math.max(Math.max(...xs) - Math.min(...xs), Math.max(...zs) - Math.min(...zs)) * 1000) });
  b.run(3, () => ({ swim: 1, roll: -1 }));
  b.run(3, () => ({ swim: 1 }));
  ok('…and a turn held gets it out (clear of both walls)', bodyClear(b.sim, corner) > 0.8, { clearM: r2(bodyClear(b.sim, corner)), x: r2(b.sim.state.x), z: r2(b.sim.state.z) });
}

// ---- gaps: one too small for the animal, one it fits
for (const [gap, passes] of [[0.6, false], [0.8, false], [1.2, true], [2.0, true]] as const) {
  const g = setOf([{ src: [box(-4, -16, 20, -gap / 2, -8, 21), box(gap / 2, -16, 20, 4, -8, 21)] }], flat(-16));
  const b = rig({ depth: 16, set: g, assist: 'expert', at: [0, -13, 12] });
  const d = b.run(5, () => ({ swim: 1 }));
  ok(`a gap ${gap} m wide between two slabs: ${passes ? 'the dolphin swims through' : 'too small, it is stopped'} (its body is 0.80 m across the pectoral fins)`, (b.sim.state.z > 23) === passes && d.minStone > 0.03, { z: r2(b.sim.state.z), leastM: r2(d.minStone) });
}
{
  // a low slot: wide enough, not tall enough for the dorsal fin
  const g = setOf([{ src: [box(-3, -16, 20, 3, -13.6, 21), box(-3, -12.9, 20, 3, -8, 21)] }], flat(-16));
  const b = rig({ depth: 16, set: g, assist: 'expert', at: [0, -13.25, 12] });
  b.run(5, () => ({ swim: 1 }));
  ok('a slot 0.7 m high (the animal is a metre from belly to fin): stopped', b.sim.state.z < 20, { z: r2(b.sim.state.z) });
  const g2 = setOf([{ src: [box(-3, -16, 20, 3, -14.0, 21), box(-3, -12.5, 20, 3, -8, 21)] }], flat(-16));
  const c = rig({ depth: 16, set: g2, assist: 'expert', at: [0, -13.3, 12] });
  const d = c.run(5, () => ({ swim: 1 }));
  ok('a slot 1.5 m high: through, touching nothing it should not', c.sim.state.z > 23 && d.minStone > 0.03, { z: r2(c.sim.state.z), leastM: r2(d.minStone) });
}

// ---- a roof (a slab 8 m square, its underside 4 m over the bed)
{
  const roof = setOf([{ src: [box(-4, -12, 16, 4, -11, 24)] }], flat(-16));
  const b = rig({ depth: 16, set: roof, assist: 'expert', at: [0, -14, 8] });
  b.run(2.3, () => ({ swim: 1 }));
  ok('under a roof at 2 m over the bed: straight through, the water under it is open', Math.abs(b.sim.state.y - -14) < 0.1 && b.sim.state.z > 16 && b.sim.state.z < 24, { y: r2(b.sim.state.y), z: r2(b.sim.state.z) });
  const refused = !b.sim.launch(8);
  ok('a burst under the roof is refused (a leap would meet stone)', refused && b.sim.deep!.roofRefused === 1 && b.sim.verb!.launch === null);
  const d = b.run(0.9, () => ({ swim: 0.2, pitch: -1 }));
  ok('the climb held under it: held down by the underside, never in the stone', d.minStone > 0.03 && b.sim.state.y < -12.3, { y: r2(b.sim.state.y), leastM: r2(d.minStone) });
  const c = rig({ depth: 16, set: roof, assist: 'expert', at: [8, -14, 20] });
  ok('beside the roof the same burst is a launch', c.sim.launch(8) && c.sim.verb!.launch !== null);
  c.run(3, () => ({}));
  ok('…and it leaves the water', c.sim.state.breachCount === 1);
  // from above: the roof's top is a floor
  const e = rig({ depth: 16, set: roof, at: [0, -6, 17] });
  const de = e.run(2.2, () => W, 1 / 30);
  const over = de.rows.filter((r) => Math.abs(r.x) < 3.6 && r.z > 16.4 && r.z < 23.6);
  ok('dived onto from above, the roof\'s top holds the body up while it is over it', de.minStone > 0.03 && over.length > 20 && Math.min(...over.map((r) => r.y)) > -11, { lowestOverTheRoof: r2(Math.min(...over.map((r) => r.y))), roofTop: -11, leastM: r2(de.minStone) });
  const onIt = over.filter((r) => r.y < -9.6);
  ok('…and with the dive still held the nose comes up along it (from 85 degrees to under 40 within half a second: not standing on it)', onIt.length > 8 && Math.min(...onIt.map((r) => r.pitch)) < 0.7, { flattestOnTheRoofRad: r2(Math.min(...onIt.map((r) => r.pitch))), frames: onIt.length });
}

// ---- a body that finds itself inside stone (put there, or a structure switched on around it) is let out, not trapped
{
  const blockSet = setOf([{ src: [box(-2, -16, 18, 2, -10, 22)] }], flat(-16));
  const b = rig({ depth: 16, set: blockSet, assist: 'expert', at: [0.3, -12, 20.2] });
  b.run(2.5, () => ({ swim: 1 }));
  ok('placed in the middle of a block: out of it within 2.5 s', bodyClear(b.sim, blockSet) > 0, { clearM: r2(bodyClear(b.sim, blockSet)), y: r2(b.sim.state.y) });
}

// ---- a structure that is switched off is not there (no invisible barrier), and switched on is
{
  const set = setOf([{ src: [box(-3, -16, 20, 3, -10, 20.5)], group: 3 }], flat(-16));
  set.setGroup(3, false);
  const b = rig({ depth: 16, set, assist: 'expert', at: [0, -13, 8] });
  b.run(4, () => ({ swim: 1 }));
  ok('a wall whose category is switched off: swum straight through where it was', b.sim.state.z > 25 && b.sim.deep!.touches === 0, { z: r2(b.sim.state.z) });
  set.setGroup(3, true);
  const c = rig({ depth: 16, set, assist: 'expert', at: [0, -13, 8] });
  c.run(4, () => ({ swim: 1 }));
  ok('…and switched on again it stops the dolphin', c.sim.state.z < 20);
}

// ================================================================ off is off, and what it costs
{
  const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: () => 20, containmentBand: 12, terrainHeight: () => -20 };
  const run = (toggle: boolean): string => {
    const sim = new SwimSim(sampler as never);
    sim.setVerb(true);
    if (toggle) { sim.setDeep({ groundAt: () => -20, solid: () => 1e6 }); sim.setDeep(null); }
    for (let k = 0; k < 2400; k++) sim.step({ ...NEUTRAL_INTENT, swim: 1, pitch: k < 600 ? 1 : k < 900 ? 0 : -1, roll: k % 700 < 200 ? 0.6 : 0 });
    const s = sim.state;
    return [s.x, s.y, s.z, s.yaw, s.pitch, s.speed, s.breachCount].join(',');
  };
  ok('setDeep(null) after setDeep(world) is the simulation exactly as it was', run(false) === run(true));

  const b = rig({ depth: 16, set: wall, assist: 'expert', at: [0, -13, 8] });
  b.run(3, () => ({ swim: 1 })); // against the wall: the worst case (every sphere asked, the body moved)
  const a0 = wall.stats.asked, t0 = Date.now(), N = 120000;
  for (let k = 0; k < N; k++) b.sim.step({ ...NEUTRAL_INTENT, swim: 1 });
  const us = ((Date.now() - t0) * 1000) / N, asks = (wall.stats.asked - a0) / N;
  const p = rig({ depth: 16, deep: false, assist: 'expert', at: [0, -13, 8] });
  const t1 = Date.now();
  for (let k = 0; k < N; k++) p.sim.step({ ...NEUTRAL_INTENT, swim: 1 });
  const usParent = ((Date.now() - t1) * 1000) / N;
  ok('a step pressed against stone costs a few microseconds (the page takes two a frame)', us < 25, { usEach: r2(us), parentUsEach: r2(usParent), solidQuestionsEach: r2(asks) });
}
done();
