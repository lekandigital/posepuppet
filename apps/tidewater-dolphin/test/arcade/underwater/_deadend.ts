// Scratch (not collected): dead-end passages of several widths and depths, swum to the end and left by a turn held
// (a dolphin has no reverse: steering in a pinch backs it off). How long to be out and away, how many steps were not
// made, how often it began to back off. Tidewater 19, 2026-12-23.
//   npx tsx test/arcade/underwater/_deadend.ts [assist,…] [width,…] [depth,…]
import { box, setOf, rig } from './_shapes';
import { SIM, type AssistMode } from '../../../src/dolphin/sim';
const assists = (process.argv[2] || 'full,expert').split(',') as AssistMode[];
const widths = (process.argv[3] || '1,1.25,1.5,2,2.5,3,3.5').split(',').map(Number);
const depths = (process.argv[4] || '3.5,6').split(',').map(Number);
const flat = (y: number) => () => y;
const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
export function deadEnd(assist: AssistMode, w: number, depth: number, hand: number, pitch = 0) {
  const end = 10 + depth;
  const set = setOf([{ src: [box(-8, -20, 10, -w / 2, -10, end + 0.3)] }, { src: [box(w / 2, -20, 10, 8, -10, end + 0.3)] }, { src: [box(-w / 2, -20, end, w / 2, -10, end + 0.3)] }], flat(-20));
  const R = rig({ set, at: [0, -15, 4], yaw: 0, speed: 3, assist });
  const s = R.sim.state, d = R.sim.deep!;
  let minStone = Infinity, jump = 0, still = 0, stillMax = 0;
  const drive = (seconds: number, intent: { swim?: number; roll?: number; pitch?: number }): void => {
    for (let k = 0; k < Math.round(seconds / SIM.DT); k++) {
      const x = s.x, y = s.y, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz));
      R.sim.step({ pitch: 0, roll: 0, kicks: 0, kickAmp: 0, kickRate: 0, burst: false, brake: false, swim: 0, depthTrim: 0, autopilot: false, ...intent });
      const step = Math.hypot(s.x - x, s.y - y, s.z - z);
      minStone = Math.min(minStone, d.solidClearM); jump = Math.max(jump, step - Math.max(v, s.speed) * SIM.DT);
      still = step < 0.0005 ? still + SIM.DT : 0; stillMax = Math.max(stillMax, still);
    }
  };
  drive(Math.max(6, depth * 1.2 + 3), { swim: 1 });
  const inZ = s.z;
  let a = -1;
  for (let t = 0; t < 30 && a < 0; t += 0.25) { drive(0.25, { swim: 1, roll: hand, pitch }); if (!d.touching && s.z < 8 && Math.hypot(s.x, s.z - 10) > 3) a = t + 0.25; }
  return { assist, w, depth, hand, inZ: r2(inZ), awayS: a, held: d.holds, backOffSteps: d.backOffs, began: d.wedgeBacks, setBack: d.backOuts, least: r2(minStone), stillS: r2(stillMax), jump: r2(jump), endZ: r2(s.z) };
}
if (process.argv[1] && process.argv[1].endsWith('_deadend.ts')) {
  const X = (globalThis as unknown as { __backX?: unknown }).__backX;
  console.log(`# dead-end passages (walls to z ${'10 + depth'}, the mouth at z 10); rule ${JSON.stringify(X ?? 'as built')}`);
  const brief = process.argv[5] === 'brief';
  for (const assist of assists) for (const depth of depths) {
    const cells: string[] = [];
    for (const w of widths) for (const hand of [1, -1]) {
      const r = deadEnd(assist, w, depth, hand);
      if (brief) { if (hand > 0) cells.push(`${w}: ${r.awayS < 0 ? 'NEVER' : r.awayS + ' s'}/${r.held}/${r.began}×${r.least < 0.02 || r.jump > 0.05 ? ' BAD least ' + r.least + ' jump ' + r.jump : ''}`); }
      else console.log(`${assist.padEnd(8)} ${w.toFixed(2)} m wide, ${depth} m deep, hand ${hand > 0 ? '+' : '-'}: in to z ${r.inZ}; away ${r.awayS < 0 ? 'NEVER (30 s)' : r.awayS + ' s'}; steps not made ${r.held}, backing off ${r.backOffSteps}, began ${r.began}×, set back ${r.setBack}; least water ${r.least} m; longest still ${r.stillS} s; jump ${r.jump} m; ended z ${r.endZ}`);
    }
    if (brief) console.log(`${assist} ${depth} m deep (width: away / steps not made / began): ${cells.join(' · ')}`);
  }
}
