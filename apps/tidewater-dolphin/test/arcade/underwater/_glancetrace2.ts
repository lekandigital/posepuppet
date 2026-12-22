// Scratch (not collected): the oblique route's run-in, traced a tenth of a second at a time.
//   npx tsx test/arcade/underwater/_glancetrace2.ts [fps] [assist] [goal json]
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const fps = Number(process.argv[2] || 60), assist = process.argv[3] || 'full', more = JSON.parse(process.argv[4] || '{}');
const inner = diverFor('keys', { route: 'glance', seconds: 4, ...more });
let lastLog = -1;
const policy = (s: any, t: number, mem: any) => {
  const out = inner(s, t, mem);
  const leg = mem.route && mem.route[mem.i];
  if (leg && mem.g && mem.g.met && !mem.g.done && t - lastLog >= (Number(process.argv[5]) || 0.2)) { lastLog = t; const w = mem.wall, dx = s.x - w.W[0], dz = s.z - w.W[1]; console.log(`   t ${t.toFixed(1)} ${leg.tag.slice(0, 14).padEnd(14)} wallFrame (${(dx * w.W[2] - dz * w.W[3]).toFixed(2)}, ${(dx * w.W[3] + dz * w.W[2]).toFixed(2)}) y ${s.y.toFixed(2)} overBase ${(s.y - w.base).toFixed(2)} bed ${(s.arcade.deep.bed ?? 0).toFixed(2)} v ${s.speed.toFixed(2)} runIn ${JSON.stringify(mem.runIn || null)} stone ${Number(s.arcade.deep.stone).toFixed(2)} touching ${s.arcade.deep.touching} yaw ${s.yaw.toFixed(2)} pinch ${JSON.stringify(s.arcade.deep.pinch)} keys ${(out.keys || []).join('+')}${mem.g.pressEnd ? ' AFTER' : ' PRESS'}${mem.awayUntil && t < mem.awayUntil ? ' turning-away' : ''}`); }
  return out;
};
const r = playOffline({ name: 'deep-glance', seconds: 150, flags: `assist=${assist}`, performer: BODIES.keys.performer, policy } as never, { world: st.world({}), fps });
const m = r.mem as any;
console.log(`# ${st.w.name} ${fps} fps ${assist}; wall ${JSON.stringify(m.wall)}`);
console.log('route', m.route.map((q: any) => `${q.tag} (${q.x?.toFixed(1)}, ${q.z?.toFixed(1)})`).join(' → '));
console.log('met', JSON.stringify(m.g?.met)); console.log('pressEnd', JSON.stringify(m.g?.pressEnd), 'away', JSON.stringify(m.g?.away), 'pinch', JSON.stringify(m.pinch), 'legs', JSON.stringify(m.legs.slice(-4)));
console.log(verdict(m, 'glance', 'keys'));
