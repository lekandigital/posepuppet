// Scratch (not collected): one case of the oblique sweep, traced. In the wall's own frame (mx, mz) and model height.
//   npx tsx test/arcade/underwater/_glancetrace.ts A-south 1 30 slow hold full [every s]
import { makeStage } from './_play';
import { runCase, row, wallOf, type Face } from './_glance';
import { SwimSim, DEEP_SIM } from '../../../src/dolphin/sim';
const st = await makeStage();
const [face, dir, angle, speed, hand, assist, every] = process.argv.slice(2);
const r = runCase(st, { face: face as Face, dir: Number(dir) as 1 | -1, angle: Number(angle), speed: speed as 'slow', hand: hand as 'hold', assist: (assist ?? 'full') as 'full' });
const wl = wallOf(st);
console.log(row(r));
console.log(`met at ${JSON.stringify(r.metAt)} t ${r.metAtS.toFixed(2)}; approach ${r.approachM.toFixed(1)} m`);
console.log(`nearest the bed: ${r.minBedM.toFixed(3)} m, ${JSON.stringify(r.bedAt)}`);
const ev = Number(every ?? 0.3);
let last = -9;
for (const p of r.path) {
  if (p.t - last < ev - 1e-9) continue; last = p.t;
  const [mx, mz] = wl.M(p.x, p.z);
  console.log(`t ${p.t.toFixed(1).padStart(5)} ${p.phase.padEnd(5)} model (${mx.toFixed(2).padStart(6)}, ${mz.toFixed(2).padStart(6)}) h ${(p.y - wl.y).toFixed(2)}  heading in model ${(((p.yaw - wl.yaw) * 180 / Math.PI) % 360).toFixed(0).padStart(5)}° pitch ${(p.pitch * 180 / Math.PI).toFixed(0).padStart(4)}° speed ${p.speed.toFixed(2)} stone ${p.stone.toFixed(2)}`);
}

// the pose it ended in: each part of the body, its water to stone and the way out of it (in the wall's frame)
if (r.end) {
  const sim = new SwimSim({ inWater: () => true, shoreDistance: () => 500, depthAt: () => 20, containmentBand: 12, terrainHeight: () => -20 } as never);
  Object.assign(sim.state, r.end);
  const n = { x: 0, y: 0, z: 0 }, c = Math.cos(wl.yaw), sn = Math.sin(wl.yaw), names = ['nose', 'chest', 'back', 'dorsal', 'flukes'];
  console.log(`ended at model (${wl.M(r.end.x, r.end.z).map((v) => v.toFixed(3)).join(', ')}) heading in model ${(((r.end.yaw - wl.yaw) * 180) / Math.PI).toFixed(1)}°:`);
  sim.bodySpheres().forEach((b, i) => {
    const d = st.set.sample(b.x, b.y, b.z, n); const [m1, m2] = wl.M(b.x, b.z);
    console.log(`  ${names[i]!.padEnd(6)} model (${m1.toFixed(2)}, ${m2.toFixed(2)}) h ${(b.y - wl.y).toFixed(2)} r ${b.r}: water to stone ${(d - b.r).toFixed(3)}${d - b.r < DEEP_SIM.SKIN + DEEP_SIM.TOUCH ? ' TOUCHING' : ''}; way out in model (${(n.x * c - n.z * sn).toFixed(2)}, ${n.y.toFixed(2)}, ${(n.x * sn + n.z * c).toFixed(2)})`);
  });
}
