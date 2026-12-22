// Scratch (not collected): the hold at the carved head, looked at: each part of the body at the step it is first held,
// and the stone round the nose (plan and elevation slices of the same volumes the body is tested against).
import { makeStage } from './_play';
import { PAGE_FRAMES } from './_headhook';
import { SwimSim, SIM, DEEP_SIM, NEUTRAL_INTENT } from '../../../src/dolphin/sim';
const st = await makeStage();
const f = PAGE_FRAMES['L-tour-lean-c-191309 @59.43'];
const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
const sim = new SwimSim(sampler as never); sim.assist = 'full'; sim.setVerb(true); sim.setDeep(st.deep);
const s = sim.state, d = sim.deep!;
s.x = f.x; s.y = f.y; s.z = f.z; s.yaw = f.yaw; s.pitch = f.pitch; s.roll = f.roll; s.speed = f.speed;
s.wvx = Math.sin(f.yaw) * Math.cos(f.pitch) * f.speed; s.wvy = -Math.sin(f.pitch) * f.speed; s.wvz = Math.cos(f.yaw) * Math.cos(f.pitch) * f.speed; d.on = true; d.relax = 1;
const temple = (st.ruins as { temple: { in: { x: number; z: number } } }).temple.in;
const n = { x: 0, y: 0, z: 0 }, names = ['nose', 'chest', 'back', 'dorsal', 'flukes'];
const show = (label: string): void => {
  console.log(`${label}: at (${s.x.toFixed(3)}, ${s.y.toFixed(3)}, ${s.z.toFixed(3)}) yaw ${s.yaw.toFixed(3)} pitch ${s.pitch.toFixed(3)} roll ${s.roll.toFixed(3)}`);
  sim.bodySpheres().forEach((b, i) => { const dd = st.set.sample(b.x, b.y, b.z, n); console.log(`   ${names[i]!.padEnd(6)} (${b.x.toFixed(2)}, ${b.y.toFixed(2)}, ${b.z.toFixed(2)}) r ${b.r}: water ${(dd - b.r).toFixed(3)}${dd - b.r < DEEP_SIM.SKIN + DEEP_SIM.TOUCH ? ' TOUCHING' : ''}; way out (${n.x.toFixed(2)}, ${n.y.toFixed(2)}, ${n.z.toFixed(2)})`); });
};
let t = 0, shown = 0;
for (; t < 3; t += SIM.DT) {
  const e = Math.atan2(Math.sin(Math.atan2(temple.x - s.x, temple.z - s.z) - s.yaw), Math.cos(Math.atan2(temple.x - s.x, temple.z - s.z) - s.yaw));
  const h0 = d.holds;
  if (Math.abs(t - 1.2) < SIM.DT / 2) show(`t ${t.toFixed(2)} (a fifth of a second before)`);
  sim.step({ ...NEUTRAL_INTENT, swim: 0.7, roll: Math.max(-1, Math.min(1, 4 * e)) });
  if (d.holds > h0 && shown++ === 0) { show(`t ${t.toFixed(2)} FIRST HELD`); break; }
}
const rec = st.w.additions.placed.drownedTemple!.models!.statue_head![0]!;
const nose = sim.bodySpheres()[0]!;
console.log(`# the head: placed at (${rec.x}, ${rec.y.toFixed(2)}, ${rec.z}) yaw ${rec.yaw}, pitch ${rec.pitch}; the nose is at (${nose.x.toFixed(2)}, ${nose.y.toFixed(2)}, ${nose.z.toFixed(2)})`);
console.log('# plan at the nose\'s height, 0.1 m a cell, north up, east right:   # stone within 0.05 m   = within 0.15   + within 0.33 (the nose\'s reach)   . water   N the nose  C the chest');
const chest = sim.bodySpheres()[1]!;
for (let z = nose.z - 1.6; z <= nose.z + 1.6; z += 0.1) { let row = ''; for (let x = nose.x - 2.2; x <= nose.x + 1.8; x += 0.1) { const dd = st.set.sample(x, nose.y, z, n); row += Math.hypot(x - nose.x, z - nose.z) < 0.051 ? 'N' : Math.hypot(x - chest.x, z - chest.z) < 0.051 ? 'C' : dd < 0.05 ? '#' : dd < 0.15 ? '=' : dd < 0.33 ? '+' : '.'; } console.log(`${row}  z ${z.toFixed(1)}`); }
console.log('# elevation through the nose, looking north (x left to right, height up)');
for (let y = nose.y + 1.6; y >= nose.y - 1.6; y -= 0.1) { let row = ''; for (let x = nose.x - 2.2; x <= nose.x + 1.8; x += 0.1) { const dd = st.set.sample(x, y, nose.z, n); row += Math.hypot(x - nose.x, y - nose.y) < 0.051 ? 'N' : dd < 0.05 ? '#' : dd < 0.15 ? '=' : dd < 0.33 ? '+' : y < st.w.bareGround(x, nose.z) ? '~' : '.'; } console.log(`${row}  y ${y.toFixed(1)}`); }
