import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS
import { diverFor, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const body = process.argv[2] || 'lean', assist = process.argv[3] || 'standard';
const world = st.world();
const r = playOffline({ name: 'x', seconds: Number(process.argv[4] || 120), flags: `assist=${assist}`, performer: BODIES[body].performer, policy: diverFor(body, { route: 'tour' }) } as never, { world });
const m = r.mem as { trail: { t: number; x: number; y: number; z: number; bed: number; leg: number }[]; legs: unknown[]; blocked: unknown[] };
console.log(JSON.stringify(m.legs)); console.log(JSON.stringify(m.blocked));
let last = '';
for (const s of r.samples) {
  const d = (s.s as unknown as { arcade: { deep: { stone: number; touching: boolean; pushes: number; bodyBed: number } } }).arcade.deep;
  if (d.stone < 0.02 || process.env.ALL) { const line = `t ${(s.t / 1000).toFixed(1)} (${s.s.x.toFixed(2)}, ${s.s.y.toFixed(2)}, ${s.s.z.toFixed(2)}) yaw ${s.s.yaw.toFixed(2)} pitch ${s.s.pitch.toFixed(2)} roll ${s.s.roll.toFixed(2)} v ${s.s.speed.toFixed(1)} stone ${d.stone.toFixed(3)} bodyBed ${d.bodyBed.toFixed(2)} pushes ${d.pushes}`; if (line.slice(0, 9) !== last) { console.log(line); last = line.slice(0, 9); } }
}
const sim = (r as unknown as { sim?: unknown }).sim; void sim;
