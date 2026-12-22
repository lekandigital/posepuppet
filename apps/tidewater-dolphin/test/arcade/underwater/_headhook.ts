// The carved head, from the page's own frames (not collected by test/arcade.ts; hook.ts asserts on what this exports).
// On 2026-12-21 the standing body's tour ended at the head twice in the page (L-tour-lean-175937, L-tour-lean-c-191309).
// The frames of those runs say how: the dolphin comes round the head's south-west flank in a hard turn toward the east,
// its nose goes into an opening of the hollow head that its chest cannot follow through, and there it stays. Here the
// simulation is put where the page's frame had it a second and a half before the first hold (the frame's own position,
// heading, pitch, bank and speed) and swum on as the diver swam it: for the temple's north gate, the turn held.
//   npx tsx test/arcade/underwater/_headhook.ts [assist] [seconds]
import { makeStage, type Stage } from './_play';
import { SwimSim, SIM, NEUTRAL_INTENT, type AssistMode, type SwimIntent } from '../../../src/dolphin/sim';

/** frames of the page, a second and a half before the first step held in a pinch (run, t: x, y, z, yaw, pitch, roll, speed) */
export const PAGE_FRAMES = {
  'L-tour-lean-c-191309 @59.43': { x: -8.43, y: -16.19, z: 149.76, yaw: 3.587, pitch: -0.24, roll: -0.71, speed: 4.7 },
  'L-tour-lean-c-191309 @58.46': { x: -4.46, y: -16.57, z: 150.83, yaw: 4.717, pitch: 0.01, roll: -0.38, speed: 2.8 },
  'L-tour-lean-175937 @88.34': { x: -8.79, y: -15.82, z: 150.35, yaw: 3.532, pitch: -0.34, roll: -0.63, speed: 3.9 },
  'L-tour-lean-175937 @88.01': { x: -8.10, y: -16.51, z: 151.07, yaw: 3.859, pitch: -0.69, roll: -0.48, speed: 4.1 },
} as const;
/** where the page had it held: (-9.68, -15.33, 147.94) heading 1.346, and (-9.69, -15.37, 147.94) heading 1.385 */
export const HELD_AT = { x: -9.685, z: 147.94 };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
export interface HookRun { from: string; assist: string; hand: string; firstHoldS: number; heldAt: string; nearPageM: number; holds: number; backs: number; stillS: number; longestStillS: number; outS: number; least: number; bed: number; jump: number; end: string; trace: string[] }
/** hands, once it is held up: 'on' keeps steering for the goal (through the stone); 'away' turns away as the diver does */
export function hookRun(st: Stage, from: keyof typeof PAGE_FRAMES, assist: AssistMode, hand: 'on' | 'away', seconds = 40, swim = 0.7): HookRun {
  const f = PAGE_FRAMES[from];
  const sampler = { inWater: () => true, shoreDistance: () => 500, depthAt: (x: number, z: number) => Math.max(0, -st.w.bareGround(x, z)), containmentBand: 12, terrainHeight: st.w.bareGround };
  const sim = new SwimSim(sampler as never); sim.assist = assist; sim.setVerb(true); sim.verb!.float = assist !== 'expert'; sim.setDeep(st.deep);
  const s = sim.state, d = sim.deep!;
  s.x = f.x; s.y = f.y; s.z = f.z; s.yaw = f.yaw; s.pitch = f.pitch; s.roll = f.roll; s.speed = f.speed;
  s.wvx = Math.sin(f.yaw) * Math.cos(f.pitch) * f.speed; s.wvy = -Math.sin(f.pitch) * f.speed; s.wvz = Math.cos(f.yaw) * Math.cos(f.pitch) * f.speed; d.on = true; d.relax = 1;
  const temple = (st.ruins as { temple: { in: { x: number; z: number } } }).temple.in; // the tour's next leg: "into the temple"
  let firstHold = -1, heldAt = '', near = 99, least = Infinity, bed = Infinity, jump = 0, still = 0, stillTot = 0, stillMax = 0, outS = -1;
  let probeT = 0, px = s.x, pz = s.z, awayUntil = 0, awaySide = -1, awayYaw = 0;
  const trace: string[] = [];
  for (let t = 0; t < seconds; t += SIM.DT) {
    const e = wrap(Math.atan2(temple.x - s.x, temple.z - s.z) - s.yaw);
    let roll = Math.max(-1, Math.min(1, 4 * e));
    if (hand === 'away') {
      if (t - probeT >= 1) { if (Math.hypot(s.x - px, s.z - pz) < 0.25 && !(awayUntil > t)) { awayUntil = t + 4.5; awaySide = -awaySide; awayYaw = s.yaw; } probeT = t; px = s.x; pz = s.z; }
      if (awayUntil > t) { if (Math.abs(wrap(s.yaw - awayYaw)) > 1.75) awayUntil = 0; else roll = awaySide; }
    }
    const x = s.x, y = s.y, z = s.z, v = Math.max(s.speed, Math.hypot(s.wvx, s.wvy, s.wvz)), h0 = d.holds;
    const intent: SwimIntent = { ...NEUTRAL_INTENT, swim, roll };
    sim.step(intent);
    const step = Math.hypot(s.x - x, s.y - y, s.z - z);
    if (step < 0.0005) { still += SIM.DT; stillTot += SIM.DT; } else still = 0;
    stillMax = Math.max(stillMax, still);
    least = Math.min(least, d.solidClearM); bed = Math.min(bed, d.groundClearM); jump = Math.max(jump, step - Math.max(v, s.speed) * SIM.DT);
    if (d.holds > h0 && firstHold < 0) { firstHold = t; heldAt = `(${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)}) heading ${(((s.yaw % 6.2832) + 6.2832) % 6.2832).toFixed(3)}`; near = Math.hypot(s.x - HELD_AT.x, s.z - HELD_AT.z); }
    // out: eight metres on toward the temple from the head (it has swum past the stone), touching nothing
    if (outS < 0 && !d.touching && s.x > -9.0 + 4.5) outS = t;
    if (trace.length < 60 && Math.abs(t * 4 - Math.round(t * 4)) < SIM.DT / 2 && t < 15) trace.push(`t ${t.toFixed(2)} (${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)}) yaw ${(((s.yaw % 6.2832) + 6.2832) % 6.2832).toFixed(2)} roll ${s.roll.toFixed(2)} v ${s.speed.toFixed(1)} stone ${Math.min(9, d.solidClearM).toFixed(2)} ${d.touching ? 'T' : '-'} holds ${d.holds} backs ${(d as unknown as { wedgeBacks?: number }).wedgeBacks ?? 0}`);
  }
  return { from, assist, hand, firstHoldS: +firstHold.toFixed(2), heldAt, nearPageM: +near.toFixed(2), holds: d.holds, backs: (d as unknown as { wedgeBacks?: number }).wedgeBacks ?? 0, stillS: +stillTot.toFixed(1), longestStillS: +stillMax.toFixed(2), outS: +outS.toFixed(1), least: +Math.min(9, least).toFixed(3), bed: +Math.min(9, bed).toFixed(3), jump: +jump.toFixed(3), end: `(${s.x.toFixed(1)}, ${s.y.toFixed(1)}, ${s.z.toFixed(1)})`, trace };
}
if (process.argv[1] && process.argv[1].endsWith('_headhook.ts')) {
  const st = await makeStage();
  const assist = (process.argv[2] ?? 'full') as AssistMode, seconds = Number(process.argv[3] ?? 40);
  console.log(`# ${st.w.name}; assist ${assist}; ${seconds} s each`);
  for (const from of Object.keys(PAGE_FRAMES) as (keyof typeof PAGE_FRAMES)[]) for (const hand of ['on', 'away'] as const) {
    const r = hookRun(st, from, assist, hand, seconds);
    console.log(`${from.padEnd(30)} ${hand.padEnd(4)}: first held ${r.firstHoldS < 0 ? 'never' : r.firstHoldS + ' s at ' + r.heldAt + ' (' + r.nearPageM + ' m from where the page had it)'}; steps held ${r.holds}, backed out ${r.backs}×; still ${r.stillS} s in all, ${r.longestStillS} s at the longest; ${r.outS < 0 ? 'NEVER PAST THE HEAD' : 'past the head after ' + r.outS + ' s'}; least water ${r.least} / bed ${r.bed}; jump ${r.jump}; ended ${r.end}`);
    if (process.argv[4] === 'trace') for (const l of r.trace) console.log('    ' + l);
  }
}
