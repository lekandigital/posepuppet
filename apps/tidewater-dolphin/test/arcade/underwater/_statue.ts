// The carved stone head (not collected by test/arcade.ts; glance.ts asserts on what this exports). On 2026-12-21 in
// the page a standing body on the tour came against the head's west side at (-9.7, -15.3, 148.0) heading east, in a
// hollow of its surface, and stayed for two minutes: wedged, sent 0.9 m back along its path facing the way it had come
// in, swimming in again, sixty times. Here that meeting is made again offline: a body swum east into the same place,
// by a hand that wants to go on east (through the stone) and, held up, turns away as the diver does (one way until it
// has come round a hundred degrees, the other way the next time). From several heights and offsets.
import { makeStage, type Stage } from './_play';
import { SwimSim, SIM, NEUTRAL_INTENT, type AssistMode } from '../../../src/dolphin/sim';

export interface HeadTry { assist: string; dz: number; h: number; lean: number; met: boolean; outS: number; backs: number; holds: number; least: number; bed: number; jump: number; bedLift: number; stillS: number; end: string }
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export function headTries(st: Stage, assists: AssistMode[] = ['full', 'standard', 'expert']): HeadTry[] {
  const rec = st.w.additions.placed.drownedTemple!.models!.statue_head![0]!;
  const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
  const out: HeadTry[] = [];
  // the place in the page, relative to the head's own placement: 0.7 m west and 1.0 m south of its middle, 2.6 m over its base
  for (const assist of assists) for (const dz of [0.4, 1.0, 1.6]) for (const h of [1.8, 2.6, 3.2]) for (const lean of [1, 0.5]) {
    const sim = new SwimSim(sampler as never); sim.assist = assist; sim.setVerb(true); sim.verb!.float = assist !== 'expert'; sim.setDeep(st.deep);
    const s = sim.state, d = sim.deep!;
    s.x = rec.x - 5.5; s.z = rec.z + dz;
    // (no lower than a body's own room over the bed there: until 2026-12-22 the 1.8 m starts were IN the sand, 0.24 to
    // 0.49 m over a bed the body needs 0.52 m over, and the first step lifted them out: the "0.48 m step" this file reported)
    s.y = Math.max(rec.y + h, st.w.bareGround(s.x, s.z) + 0.6); s.yaw = Math.PI / 2; s.pitch = 0; s.roll = 0; s.speed = 3; s.wvx = 3; s.wvz = 0; s.wvy = 0; d.on = true; d.relax = 1;
    const gx = rec.x + 12, gz = rec.z + 2; // (the goal: on the far side of the head, as the temple was)
    let least = Infinity, bed = Infinity, jump = 0, bedLift = 0, still = 0, stillMax = 0, met = false, outS = -1, metT = -1;
    let probeT = 0, px = s.x, pz = s.z, awayUntil = 0, awaySide = -1, awayYaw = 0;
    for (let t = 0; t < 30; t += SIM.DT) {
      const e = wrap(Math.atan2(gx - s.x, gz - s.z) - s.yaw);
      let roll = Math.max(-1, Math.min(1, 4 * e)) * lean;
      if (t - probeT >= 1) { if (Math.hypot(s.x - px, s.z - pz) < 0.25 && !(awayUntil > t)) { awayUntil = t + 4.5; awaySide = -awaySide; awayYaw = s.yaw; } probeT = t; px = s.x; pz = s.z; }
      if (awayUntil > t) { if (Math.abs(wrap(s.yaw - awayYaw)) > 1.75) awayUntil = 0; else roll = awaySide * lean; }
      const x = s.x, y = s.y, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz));
      sim.step({ ...NEUTRAL_INTENT, swim: 1, roll });
      const step = Math.hypot(s.x - x, s.y - y, s.z - z);
      still = step < 0.0005 ? still + SIM.DT : 0; stillMax = Math.max(stillMax, still);
      least = Math.min(least, d.solidClearM); bed = Math.min(bed, d.groundClearM); if (t >= 0.1) { const over = step - Math.max(v, s.speed) * SIM.DT; if (d.touching || d.solidClearM < 0.2) jump = Math.max(jump, over); else bedLift = Math.max(bedLift, over); } // (not the first steps: a body put down over a sloping bed is settled onto its skin there, which is the harness's doing)
      if (!met && d.touching) { met = true; metT = t; }
      // out: past the head on the way to the goal, or three metres from it and touching nothing
      if (met && outS < 0 && !d.touching && Math.hypot(s.x - rec.x, s.z - rec.z) > 3.2) outS = t - metT;
    }
    out.push({ assist, dz, h, lean, met, outS: +outS.toFixed(1), backs: d.wedgeBacks ?? 0, holds: d.holds, least: +Math.min(9, least).toFixed(3), bed: +Math.min(9, bed).toFixed(3), jump: +jump.toFixed(3), bedLift: +bedLift.toFixed(3), stillS: +stillMax.toFixed(2), end: `(${(s.x - rec.x).toFixed(1)}, ${(s.z - rec.z).toFixed(1)})` });
  }
  return out;
}
if (process.argv[1] && process.argv[1].endsWith('_statue.ts')) {
  const st = await makeStage();
  const rs = headTries(st), met = rs.filter((r) => r.met);
  console.log(`# ${st.w.name}: ${rs.length} approaches to the carved head from the west; ${met.length} met it; NEVER OUT in 30 s: ${met.filter((r) => r.outS < 0).length}; slowest out ${Math.max(...met.map((r) => r.outS))} s; times backed out along the path ${rs.reduce((n, r) => n + r.backs, 0)}; steps held ${rs.reduce((n, r) => n + r.holds, 0)}`);
  console.log(`# least water to stone ${Math.min(...rs.map((r) => r.least))} m, to the bed ${Math.min(...rs.map((r) => r.bed))} m; largest step beyond speed with stone touching ${Math.max(...rs.map((r) => r.jump))} m (lifted by the bed alone, away from stone: ${Math.max(...rs.map((r) => r.bedLift))} m); longest still ${Math.max(...rs.map((r) => r.stillS))} s`);
  for (const r of met.filter((r) => r.outS < 0 || r.outS > 8).slice(0, 8)) console.log(JSON.stringify(r));
}
