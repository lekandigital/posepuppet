// Scratch (not collected): the 'glance' route of deep-personas.mjs played offline by real keys (or a body), with
// the game's own controls, simulation and camera, as the page plays it.
//   npx tsx test/arcade/underwater/_glanceplay.ts [face] [angle] [pace] [hand] [body] [assist] [more: json]
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, summary, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const [face = 'B-west', angle = '30', pace = 'cruise', hand = 'hold', body = 'keys', assist = 'full', more = '{}'] = process.argv.slice(2);
const world = st.world({});
const goal = { route: 'glance', face, angle: Number(angle), pace, hand, seconds: 4, ...JSON.parse(more) };
const r = playOffline({ name: `deep-glance`, seconds: 170, flags: `assist=${assist}`, performer: BODIES[body].performer, policy: diverFor(body, goal) } as never, { world });
const m = r.mem as Record<string, unknown>;
console.log(`# ${st.w.name} · ${face} ${angle}° ${pace} ${hand} · ${body}, ${assist} assist`);
console.log(verdict(m, 'glance', body));
const sum = summary(m) as Record<string, unknown>;
for (const k of Object.keys(sum)) if (!/^(deepest|least water under|seconds in|the layer|under the temple|height over|leaps|bursts)/.test(k)) console.log(`  ${k}: ${typeof sum[k] === 'object' ? JSON.stringify(sum[k]) : sum[k]}`);
console.log(`  camera, measured against the stone itself every frame: least water round the eye ${world.cam.minEyeStone.toFixed(2)} m, frames with the eye in stone ${world.cam.eyeInStone} of ${world.cam.frames}, least over the bed ${world.cam.minEyeBed.toFixed(2)} m`);
if (process.env.TRAIL) {
  // the path, a point a second, in the wall's own frame
  const ru = (st.ruins as { ruin: { x: number; z: number; yaw: number } }).ruin, c = Math.cos(ru.yaw), sn = Math.sin(ru.yaw);
  const legs = (m.route as { tag: string }[]);
  for (const p of m.trail as { t: number; x: number; y: number; z: number; bed: number; leg: number }[]) if (p.leg >= 3) console.log(`  t ${String(p.t).padStart(5)} wall frame (${((p.x - ru.x) * c - (p.z - ru.z) * sn).toFixed(1).padStart(6)}, ${((p.x - ru.x) * sn + (p.z - ru.z) * c).toFixed(1).padStart(6)}) ${Number(p.bed).toFixed(1)} m over the bed · ${legs[p.leg]?.tag ?? 'done'}`);
}
