// Scratch (not collected): a step in the bed (a kerb: Tidewater's own reef has them, 0.3 to 0.5 m, upright), and no stone.
// A body swum level and low straight over it: how far it is lifted in one step. The same on any build of the simulation.
import { rig } from './_shapes';
import { SIM } from '../../../src/dolphin/sim';
for (const kerb of [0.2, 0.4, 0.6]) for (const speed of [3, 5, 9]) for (const assist of ['full', 'expert'] as const) {
  const bed = (_x: number, z: number): number => (z < 10 ? -20 : -20 + kerb);
  const R = rig({ bed, set: null, deep: true, assist, at: [0, -20 + 0.56, 2], yaw: 0, speed });
  const s = R.sim.state, d = R.sim.deep!;
  let most = 0, lift = 0, minBed = 9, holds0 = d.holds, t = 0, at = 0;
  for (; t < 4 && s.z < 16; t += SIM.DT) {
    const y = s.y, x = s.x, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz));
    R.sim.step({ pitch: 0, roll: 0, kicks: 0, kickAmp: 0, kickRate: 0, burst: speed > 6, brake: false, swim: 1, depthTrim: 0, autopilot: false });
    const over = Math.hypot(s.x - x, s.y - y, s.z - z) - Math.max(v, s.speed) * SIM.DT;
    if (t > 0.1 && over > most) { most = over; lift = s.y - y; at = z; }
    minBed = Math.min(minBed, d.groundClearM);
  }
  console.log(`kerb ${kerb} m, ${speed} m/s, ${assist}: largest step beyond speed ${most.toFixed(3)} m (lifted ${lift.toFixed(3)} at z ${at.toFixed(2)}); over it by z 16: ${s.z >= 16 ? 'yes, ' + t.toFixed(1) + ' s' : 'NO (z ' + s.z.toFixed(2) + ')'}; least water to the bed ${minBed.toFixed(3)}; steps not made ${d.holds - holds0}`);
}
