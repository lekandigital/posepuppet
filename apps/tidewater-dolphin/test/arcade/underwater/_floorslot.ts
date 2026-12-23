// Scratch, and used by hook.ts: a dead-end slot over a STONE FLOOR. The body swims in level, a tenth of a metre over
// the floor all the way, and is left by a turn held. Along the whole way back the floor is within 0.15 m of it, so a
// back-off that waits for 0.15 m of water on EVERY side never ends by that: it runs the whole of the remembered path
// and on, straight back, for as long as the turn is held. The body is out of the pinch as soon as it is out of the
// slot, and its turn fits there (a turn of the heading, banked or not, brings its belly no nearer a floor).
// Tidewater 19, 2026-12-23.
//   npx tsx test/arcade/underwater/_floorslot.ts [assist,…]
import { box, setOf, rig } from './_shapes';
import { SIM, DEEP_SIM, type AssistMode } from '../../../src/dolphin/sim';
const flat = (y: number) => () => y;
const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
export function floorSlot(assist: AssistMode, hand: number, w = 1.0, depth = 3.5, over = 0.10) {
  const end = 10 + depth, y0 = -15;
  // the lowest part of the level body (its nose and chest: they are on its axis, so a bank does not lift them)
  const low = y0 + Math.min(...DEEP_SIM.BODY.map((b) => b[1] - b[2]));
  const set = setOf([
    { src: [box(-8, low - over, 10, -w / 2, -10, end + 0.3)] }, { src: [box(w / 2, low - over, 10, 8, -10, end + 0.3)] }, { src: [box(-w / 2, low - over, end, w / 2, -10, end + 0.3)] },
    { src: [box(-8, low - over - 1, -8, 8, low - over, end + 0.3)] }, // the floor, under the slot and under eighteen metres of the way to it
  ], flat(-20));
  const R = rig({ set, at: [0, y0, 1], yaw: 0, speed: 3, assist });
  const s = R.sim.state, d = R.sim.deep!;
  d.on = true; d.relax = 1;
  let minStone = Infinity, jump = 0, firstBackZ = NaN, lastBackZ = NaN, b0 = 0, mostOnTheWayBack = 0, yMin = y0, yMax = y0;
  const drive = (seconds: number, intent: { swim?: number; roll?: number; pitch?: number }): void => {
    for (let k = 0; k < Math.round(seconds / SIM.DT); k++) {
      const x = s.x, y = s.y, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz));
      R.sim.step({ pitch: 0, roll: 0, kicks: 0, kickAmp: 0, kickRate: 0, burst: false, brake: false, swim: 0, depthTrim: 0, autopilot: false, ...intent });
      minStone = Math.min(minStone, d.solidClearM); jump = Math.max(jump, Math.hypot(s.x - x, s.y - y, s.z - z) - Math.max(v, s.speed) * SIM.DT);
      yMin = Math.min(yMin, s.y); yMax = Math.max(yMax, s.y);
      if (d.backOffs > b0) { if (firstBackZ !== firstBackZ) firstBackZ = z; lastBackZ = s.z; b0 = d.backOffs; mostOnTheWayBack = Math.max(mostOnTheWayBack, d.solidClearM); }
    }
  };
  drive(7, { swim: 1 });
  const inZ = s.z, roofAtTheEnd = d.solidClearM;
  let a = -1;
  for (let t = 0; t < 30 && a < 0; t += 0.25) { drive(0.25, { swim: 1, roll: hand }); if (s.z < 8 && Math.hypot(s.x, s.z - 10) > 3) a = t + 0.25; }
  return { assist, hand, w, inZ: r2(inZ), waterToStoneAtTheEndM: r2(roofAtTheEnd), awayS: a, held: d.holds, backOffSteps: d.backOffs, began: d.wedgeBacks, freed: (d as unknown as { freedBacks?: number }).freedBacks ?? 0, backedFromZ: r2(firstBackZ), backedToZ: r2(lastBackZ), mostWaterToStoneOnTheWayBackM: r2(mostOnTheWayBack), least: r2(minStone), jump: r2(jump), rose: r2(yMax - y0), sank: r2(y0 - yMin) };
}
if (process.argv[1] && process.argv[1].endsWith('_floorslot.ts')) {
  for (const assist of (process.argv[2] || 'full,standard,expert').split(',') as AssistMode[]) for (const w of [1.0, 1.5]) for (const hand of [1, -1]) {
    const r = floorSlot(assist, hand, w);
    console.log(`${assist.padEnd(8)} slot ${w} m, hand ${hand > 0 ? '+' : '-'}: in to z ${r.inZ}; away ${r.awayS < 0 ? 'NEVER (30 s)' : r.awayS + ' s'}; steps not made ${r.held} (backing off ${r.backOffSteps}), began ${r.began}×, let go where the turn fitted ${r.freed}×; backed from z ${r.backedFromZ} to z ${r.backedToZ} (the mouth is z 10), stone never further than ${r.mostWaterToStoneOnTheWayBackM} m on the way; least water ${r.least} m, jump ${r.jump} m; rose ${r.rose} sank ${r.sank}`);
  }
}
