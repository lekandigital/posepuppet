// Scratch (not collected): the fast wall route, traced: where the first touch was and how the run-in went.
//   npx tsx test/arcade/underwater/_walltrace.ts [fps] [assist] [goal json] [fine: 1]
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const fps = Number(process.argv[2] || 60), assist = process.argv[3] || 'full', more = JSON.parse(process.argv[4] || '{}'), fine = process.argv[5] === '1';
const inner = diverFor('keys', { route: 'wall', seconds: 6, fast: true, ...more });
let lastLog = -1;
const policy = (s: any, t: number, mem: any) => {
  const out = inner(s, t, mem);
  if (fine && mem.g && !mem.g.pressEnd && mem.runIn && t - lastLog >= 0.1) { lastLog = t; console.log(`   t ${t.toFixed(2)} toGo ${mem.runIn.toGo} off ${mem.runIn.off} v ${s.speed.toFixed(2)} y ${s.y.toFixed(2)} pitch ${s.pitch.toFixed(2)} bed ${(s.arcade.deep.bed ?? 0).toFixed(2)} stone ${s.arcade.deep.stone} bodyBed ${s.arcade.deep.bodyBed} pace ${mem.pace} keys ${(out.keys || []).join('+')}${mem.g.met ? ' MET' : ''}`); }
  return out;
};
const r = playOffline({ name: 'deep-block-wall-fast', seconds: 150, flags: `assist=${assist}`, performer: BODIES.keys.performer, policy } as never, { world: st.world({}), fps });
const m = r.mem as any;
console.log(`# ${st.w.name} ${fps} fps ${assist}`);
console.log('legs', JSON.stringify(m.legs.map((l: any) => `${l.tag} ${l.s} ${l.why}`)));
console.log('touch1', JSON.stringify(m.touch1));
console.log('met', JSON.stringify(m.g?.met), 'runIn', JSON.stringify(m.g?.runIn));
if (!fine) for (const q of m.trail) if (q.leg >= 2) console.log(`  t ${q.t} (${q.x}, ${q.y}, ${q.z}) bed ${Number(q.bed).toFixed(2)} leg ${q.leg}`);
console.log(verdict(m, 'wall', 'keys'));
