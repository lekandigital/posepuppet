// Scratch (not collected): a dead-end slot at the end of a wall the body has swum along, pressed against it. The way
// back out of the slot runs beside that wall: there is never 0.15 m of water on the wall's side. With a turn held
// AWAY from the wall, how long is the body backed off, and when is it away? Tidewater 19, 2026-12-23.
//   npx tsx test/arcade/underwater/_pocket.ts [assist,…]
import { box, setOf, rig } from './_shapes';
import { SIM, type AssistMode } from '../../../src/dolphin/sim';
const flat = (y: number) => () => y;
const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
/** a wall on the left from z 2 to 13.8 (its face at x -0.5); from z 10 a wall on the right too (its face at x +0.5 + more), shut at z 13.5 */
export function pocket(assist: AssistMode, hand: number, slotW = 1.0, wallFrom = -6) {
  const set = setOf([{ src: [box(-8, -20, wallFrom, -0.5, -10, 13.8)] }, { src: [box(-0.5 + slotW, -20, 10, 8, -10, 13.8)] }, { src: [box(-0.5, -20, 13.5, -0.5 + slotW, -10, 13.8)] }], flat(-20));
  const R = rig({ set, at: [-0.05, -15, 1], yaw: 0, speed: 3, assist });
  const s = R.sim.state, d = R.sim.deep!;
  let minStone = Infinity, jump = 0, firstBackZ = NaN, lastBackZ = NaN, b0 = 0;
  const drive = (seconds: number, intent: { swim?: number; roll?: number }): void => {
    for (let k = 0; k < Math.round(seconds / SIM.DT); k++) {
      const x = s.x, y = s.y, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz));
      R.sim.step({ pitch: 0, roll: 0, kicks: 0, kickAmp: 0, kickRate: 0, burst: false, brake: false, swim: 0, depthTrim: 0, autopilot: false, ...intent });
      minStone = Math.min(minStone, d.solidClearM); jump = Math.max(jump, Math.hypot(s.x - x, s.y - y, s.z - z) - Math.max(v, s.speed) * SIM.DT);
      if (d.backOffs > b0) { if (firstBackZ !== firstBackZ) firstBackZ = z; lastBackZ = s.z; b0 = d.backOffs; }
    }
  };
  drive(7, { swim: 1 });
  const inZ = s.z, inX = s.x;
  let a = -1;
  for (let t = 0; t < 30 && a < 0; t += 0.25) { drive(0.25, { swim: 1, roll: hand }); if (!d.touching && d.solidClearM >= 0.3 && Math.hypot(s.x - inX, s.z - inZ) > 3) a = t + 0.25; }
  return { assist, hand, slotW, inZ: r2(inZ), inX: r2(inX), awayS: a, held: d.holds, backOffSteps: d.backOffs, began: d.wedgeBacks, freed: (d as unknown as { freedBacks?: number }).freedBacks ?? 0, backedFromZ: r2(firstBackZ), backedToZ: r2(lastBackZ), least: r2(minStone), jump: r2(jump), endX: r2(s.x), endZ: r2(s.z) };
}
if (process.argv[1] && process.argv[1].endsWith('_pocket.ts')) {
  for (const assist of (process.argv[2] || 'full,standard,expert').split(',') as AssistMode[]) for (const w of [1.0, 1.25]) {
    const r = pocket(assist, 1, w);
    console.log(`${assist.padEnd(8)} slot ${w} m: in to z ${r.inZ} (x ${r.inX}); turn held away from the wall: away ${r.awayS < 0 ? 'NEVER (30 s)' : r.awayS + ' s'}; steps not made ${r.held} (backing off ${r.backOffSteps}), began ${r.began}×, let go where the turn fitted ${r.freed}×; backed from z ${r.backedFromZ} to z ${r.backedToZ} (the slot's mouth is z 10); least water ${r.least} m, jump ${r.jump} m; ended (${r.endX}, ${r.endZ})`);
  }
}
