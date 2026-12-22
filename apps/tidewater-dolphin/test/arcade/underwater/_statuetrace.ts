// Scratch: one approach to the carved head, traced: when steps are not made and why
import { makeStage } from './_play';
import { SwimSim, SIM, DEEP_SIM, NEUTRAL_INTENT, type AssistMode } from '../../../src/dolphin/sim';
const st = await makeStage();
const [assist = 'full', dzS = '1.6', hS = '1.8', leanS = '0.5'] = process.argv.slice(2);
const dz = Number(dzS), h = Number(hS), lean = Number(leanS);
const rec = st.w.additions.placed.drownedTemple!.models!.statue_head![0]!;
const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const sim = new SwimSim(sampler as never); sim.assist = assist as AssistMode; sim.setVerb(true); sim.verb!.float = assist !== 'expert'; sim.setDeep(st.deep);
const s = sim.state, d = sim.deep!;
s.x = rec.x - 5.5; s.z = rec.z + dz; s.y = Math.max(rec.y + h, st.w.bareGround(s.x, s.z) + 0.6); s.yaw = Math.PI / 2; s.pitch = 0; s.roll = 0; s.speed = 3; s.wvx = 3; s.wvz = 0; s.wvy = 0; d.on = true; d.relax = 1;
const gx = rec.x + 12, gz = rec.z + 2;
let probeT = 0, px = s.x, pz = s.z, awayUntil = 0, awaySide = -1, awayYaw = 0;
let lastHolds = 0, lastBacks = 0, sec = -1; const perSec: string[] = [];
let h0 = 0, b0 = 0, e0 = 0;
for (let t = 0; t < 30; t += SIM.DT) {
  const e = wrap(Math.atan2(gx - s.x, gz - s.z) - s.yaw);
  let roll = Math.max(-1, Math.min(1, 4 * e)) * lean;
  if (t - probeT >= 1) { if (Math.hypot(s.x - px, s.z - pz) < 0.25 && !(awayUntil > t)) { awayUntil = t + 4.5; awaySide = -awaySide; awayYaw = s.yaw; } probeT = t; px = s.x; pz = s.z; }
  if (awayUntil > t) { if (Math.abs(wrap(s.yaw - awayYaw)) > 1.75) awayUntil = 0; else roll = awaySide * lean; }
  sim.step({ ...NEUTRAL_INTENT, swim: 1, roll });
  if (Math.floor(t) !== sec) {
    if (sec >= 0) perSec.push(`t ${sec}: holds ${d.holds - h0} backOff steps ${d.backOffs - b0} episodes ${d.wedgeBacks - e0} · at (${(s.x - rec.x).toFixed(2)}, ${(s.y - rec.y).toFixed(2)}, ${(s.z - rec.z).toFixed(2)}) rel head · over bed ${(s.y - st.w.bareGround(s.x, s.z)).toFixed(2)} · speed ${s.speed.toFixed(1)} · stone ${d.solidClearM.toFixed(2)} bed ${d.groundClearM.toFixed(2)} · pitch ${(s.pitch * 57.3).toFixed(0)}° ${awayUntil > t ? 'AWAY' : ''}`);
    sec = Math.floor(t); h0 = d.holds; b0 = d.backOffs; e0 = d.wedgeBacks;
  }
}
console.log(st.w.name, assist, dz, h, lean); console.log(perSec.join('\n'));
