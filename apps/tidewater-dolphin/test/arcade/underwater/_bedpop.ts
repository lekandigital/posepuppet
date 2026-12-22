// Scratch: the largest one-step lift in an approach to the carved head, and the bed under the body there
import { makeStage } from './_play';
import { SwimSim, SIM, DEEP_SIM, NEUTRAL_INTENT, type AssistMode } from '../../../src/dolphin/sim';
const st = await makeStage();
const [assist = 'full', dzS = '1', hS = '1.8', leanS = '1'] = process.argv.slice(2);
const dz = Number(dzS), h = Number(hS), lean = Number(leanS);
const rec = st.w.additions.placed.drownedTemple!.models!.statue_head![0]!;
const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const sim = new SwimSim(sampler as never); sim.assist = assist as AssistMode; sim.setVerb(true); sim.verb!.float = assist !== 'expert'; sim.setDeep(st.deep);
const s = sim.state, d = sim.deep!;
s.x = rec.x - 5.5; s.z = rec.z + dz; s.y = Math.max(rec.y + h, st.w.bareGround(s.x, s.z) + 0.6); s.yaw = Math.PI / 2; s.pitch = 0; s.roll = 0; s.speed = 3; s.wvx = 3; s.wvz = 0; s.wvy = 0; d.on = true; d.relax = 1;
const gx = rec.x + 12, gz = rec.z + 2;
let probeT = 0, px = s.x, pz = s.z, awayUntil = 0, awaySide = -1, awayYaw = 0;
const big: string[] = [];
for (let t = 0; t < 30; t += SIM.DT) {
  const e = wrap(Math.atan2(gx - s.x, gz - s.z) - s.yaw);
  let roll = Math.max(-1, Math.min(1, 4 * e)) * lean;
  if (t - probeT >= 1) { if (Math.hypot(s.x - px, s.z - pz) < 0.25 && !(awayUntil > t)) { awayUntil = t + 4.5; awaySide = -awaySide; awayYaw = s.yaw; } probeT = t; px = s.x; pz = s.z; }
  if (awayUntil > t) { if (Math.abs(wrap(s.yaw - awayYaw)) > 1.75) awayUntil = 0; else roll = awaySide * lean; }
  const x = s.x, y = s.y, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz));
  const g0 = st.deep.groundAt(x, z);
  sim.step({ ...NEUTRAL_INTENT, swim: 1, roll });
  const step = Math.hypot(s.x - x, s.y - y, s.z - z), over = step - Math.max(v, s.speed) * SIM.DT;
  if (t >= 0.1 && over > 0.05) {
    // the bed along the body's line, a point every 0.25 m, a metre either side of the nose
    const fx = Math.sin(s.yaw), fz = Math.cos(s.yaw); const prof: string[] = [];
    for (let a = -1.5; a <= 1.75; a += 0.25) prof.push(st.deep.groundAt(s.x + fx * a, s.z + fz * a).toFixed(2));
    big.push(`t ${t.toFixed(2)} lifted ${(s.y - y).toFixed(3)} (moved ${step.toFixed(3)}, ${over.toFixed(3)} beyond its speed ${v.toFixed(1)}) at (${(s.x - rec.x).toFixed(2)}, ${(s.z - rec.z).toFixed(2)}) rel head · stone ${d.solidClearM > 99 ? 'none near' : d.solidClearM.toFixed(2)} · touching ${d.touching} · bed under ref ${g0.toFixed(2)}→${st.deep.groundAt(s.x, s.z).toFixed(2)} bare ${st.w.bareGround(s.x, s.z).toFixed(2)} · pitch ${(s.pitch * 57.3).toFixed(0)}° · bed along the body (tail→nose, 0.25 m apart): ${prof.join(' ')}`);
  }
}
console.log(st.w.name, assist, dz, h, lean, 'steps over 0.05 beyond speed:', big.length); console.log(big.slice(0, 6).join('\n'));
