// Scratch (not collected): a pose, looked at: each body sphere's water to stone and the way out of it, in the wall's frame.
//   npx tsx test/arcade/underwater/_pinch.ts <mx> <mz> <model height> <heading in model, deg> <pitch deg>
import { makeStage } from './_play';
import { wallOf } from './_glance';
import { SwimSim, DEEP_SIM } from '../../../src/dolphin/sim';
const st = await makeStage();
const wl = wallOf(st);
const [mx, mz, h, head, pitch] = process.argv.slice(2).map(Number) as [number, number, number, number, number];
const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
const sim = new SwimSim(sampler as never); sim.setVerb(true); sim.setDeep(st.deep);
const s = sim.state; [s.x, s.z] = wl.W(mx, mz); s.y = wl.y + h; s.yaw = wl.yaw + head * Math.PI / 180; s.pitch = (pitch ?? 0) * Math.PI / 180; s.roll = 0;
const n = { x: 0, y: 0, z: 0 };
const names = ['nose', 'chest', 'back', 'dorsal', 'flukes'];
sim.bodySpheres().forEach((b, i) => {
  const d = st.set.sample(b.x, b.y, b.z, n); const [m1, m2] = wl.M(b.x, b.z); const [n1, n2] = wl.V(n.x, n.z);
  const [vx, vz] = [n.x, n.z]; void vx; void vz;
  // (a direction: world → model is the inverse rotation)
  const c = Math.cos(wl.yaw), sn = Math.sin(wl.yaw); const nmx = n.x * c - n.z * sn, nmz = n.x * sn + n.z * c; void n1; void n2;
  console.log(`${names[i]!.padEnd(6)} model (${m1.toFixed(2)}, ${m2.toFixed(2)}) h ${(b.y - wl.y).toFixed(2)} r ${b.r}: water to stone ${(d - b.r).toFixed(3)} (touching under ${(DEEP_SIM.SKIN + DEEP_SIM.TOUCH).toFixed(2)}); way out in model (${nmx.toFixed(2)}, ${n.y.toFixed(2)}, ${nmz.toFixed(2)}); bed under ${(b.y - st.w.bareGround(b.x, b.z) - b.r).toFixed(2)}`);
});
