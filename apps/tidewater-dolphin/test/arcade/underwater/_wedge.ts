// Scratch (not collected): the wedge in the ruined wall's doorway, driven by each input in turn from the pose
// the oblique sweep leaves a body in. What the simulation's own counters say happened to each step.
import { makeStage } from './_play';
import { runCase, wallOf } from './_glance';
import { SwimSim, SIM, NEUTRAL_INTENT, type AssistMode, type SwimIntent } from '../../../src/dolphin/sim';
const st = await makeStage();
const wl = wallOf(st);
const assist = (process.argv[2] ?? 'standard') as AssistMode;
const r = runCase(st, { face: 'A-south', dir: 1, angle: 45, speed: 'cruise', hand: 'none', assist, pressS: 2 });
const E = r.path.filter((p) => p.phase === 'press').at(-1)!;
console.log(`wedged at model (${wl.M(E.x, E.z).map((v) => v.toFixed(2))}) heading in model ${(((E.yaw - wl.yaw) * 180) / Math.PI).toFixed(0)}°`);
const mk = (): SwimSim => {
  // (the same run again, stopped at the end of the press: the simulation itself, in the wedge)
  const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
  const sim = new SwimSim(sampler as never); sim.assist = assist; sim.setVerb(true); sim.verb!.float = assist !== 'expert'; sim.setDeep(st.deep);
  const p0 = r.path[0]!; const s = sim.state;
  s.x = p0.x; s.y = p0.y; s.z = p0.z; s.yaw = p0.yaw; s.speed = 5; s.wvx = Math.sin(s.yaw) * 5; s.wvz = Math.cos(s.yaw) * 5; sim.deep!.on = true; sim.deep!.relax = 1;
  for (let t = 0; t < 4; t += SIM.DT) sim.step({ ...NEUTRAL_INTENT, swim: 1 });
  return sim;
};
const tries: [string, Partial<SwimIntent>][] = [['turn left, swim held', { swim: 1, roll: -1 }], ['turn right, swim held', { swim: 1, roll: 1 }], ['turn left, no swim', { roll: -1 }], ['turn right, no swim', { roll: 1 }], ['turn left, brake', { roll: -1, brake: true }], ['nothing at all', {}], ['swim only', { swim: 1 }]];
for (const [name, intent] of tries) {
  const sim = mk(), s = sim.state, d = sim.deep!;
  const yaw0 = s.yaw, x0 = s.x, z0 = s.z, c0 = { h: d.holds, tp: d.turnsInPlace, tr: d.turnsRefused, e: d.easedOut, b: d.backOuts };
  let out = -1;
  for (let t = 0; t < 6; t += SIM.DT) { sim.step({ ...NEUTRAL_INTENT, ...intent }); if (out < 0 && Math.hypot(s.x - x0, s.z - z0) > 3) out = t; }
  console.log(`${name.padEnd(22)}: heading ${(((yaw0 - wl.yaw) * 180) / Math.PI).toFixed(0)}° → ${(((s.yaw - wl.yaw) * 180) / Math.PI).toFixed(0)}°, moved ${Math.hypot(s.x - x0, s.z - z0).toFixed(2)} m${out >= 0 ? ` (3 m away after ${out.toFixed(1)} s)` : ''}, speed ${s.speed.toFixed(1)}; steps held ${d.holds - c0.h}, turned in place ${d.turnsInPlace - c0.tp}, turn refused ${d.turnsRefused - c0.tr}, eased ${d.easedOut - c0.e}, backed ${d.backOuts - c0.b}; water to stone ${d.solidClearM.toFixed(3)}`);
}
// the turn the wrong way first (a second, to its limit), then the other way: what a person does
{
  const sim = mk(), s = sim.state, d = sim.deep!;
  const deg = (): string => (((s.yaw - wl.yaw) * 180) / Math.PI).toFixed(1);
  for (let t = 0; t < 1; t += SIM.DT) sim.step({ ...NEUTRAL_INTENT, swim: 1, roll: -1 });
  console.log(`after a second of the shut way: heading ${deg()}°, pitch ${(s.pitch * 180 / Math.PI).toFixed(1)}°, water to stone ${d.solidClearM.toFixed(4)}`);
  const c0 = { h: d.holds, tp: d.turnsInPlace, tr: d.turnsRefused, e: d.easedOut };
  const x0 = s.x, z0 = s.z;
  for (let k = 0; k < 360; k++) {
    sim.step({ ...NEUTRAL_INTENT, swim: 1, roll: 1 });
    if (k < 4 || k % 60 === 59) console.log(`  step ${k + 1}: heading ${deg()}°, pitch ${(s.pitch * 180 / Math.PI).toFixed(2)}°, stone ${d.solidClearM.toFixed(4)}, held ${d.holds - c0.h}, in place ${d.turnsInPlace - c0.tp}, turn refused ${d.turnsRefused - c0.tr}, eased ${d.easedOut - c0.e}, moved ${Math.hypot(s.x - x0, s.z - z0).toFixed(2)} m`);
  }
}
// at the limit of the shut way: what one step of the open way would do to each part of the body, by itself
{
  const sim = mk(), s = sim.state;
  for (let t = 0; t < 1; t += SIM.DT) sim.step({ ...NEUTRAL_INTENT, swim: 1, roll: -1 });
  const n = { x: 0, y: 0, z: 0 }, names = ['nose', 'chest', 'back', 'dorsal', 'flukes'];
  const show = (label: string): void => { console.log(`  ${label}: ` + sim.bodySpheres().map((b, i) => `${names[i]} ${(st.set.sample(b.x, b.y, b.z, n) - b.r).toFixed(4)}`).join('  ') + `  (yaw ${s.yaw.toFixed(4)} pitch ${s.pitch.toFixed(4)} roll ${s.roll.toFixed(4)})`); };
  show('as it stands        ');
  const y0 = s.yaw, p0 = s.pitch, r0 = s.roll, X = s.x, Y = s.y, Z = s.z;
  sim.step({ ...NEUTRAL_INTENT, swim: 1, roll: 1 });
  console.log(`  one step of the open way was answered with: yaw ${s.yaw.toFixed(4)} pitch ${s.pitch.toFixed(4)} roll ${s.roll.toFixed(4)}, moved ${Math.hypot(s.x - X, s.y - Y, s.z - Z).toFixed(4)}`);
  for (const dy of [0.005, 0.0125, 0.02, 0.05, 0.1, 0.2]) { s.x = X; s.y = Y; s.z = Z; s.yaw = y0 + dy; s.pitch = p0; s.roll = r0; show(`heading +${dy} rad in place`); }
  for (const dy of [-0.005, -0.02]) { s.x = X; s.y = Y; s.z = Z; s.yaw = y0 + dy; s.pitch = p0; s.roll = r0; show(`heading ${dy} rad in place`); }
}
