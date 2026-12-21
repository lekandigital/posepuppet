// Where a route went wrong (Tidewater 08, trial trees only): play one route and print the samples round its worst moment.
//   npx tsx test/arcade/bay/_probe.ts <route> [keys|lean] [fast]
import { bayStage } from './_stage';
// @ts-expect-error plain JS
import { swimmerFor, verdict, BODIES } from '../../../../../tools/playtest/policies/bay-personas.mjs';
const [route = 'capstone', body = 'keys', fast = ''] = process.argv.slice(2);
const S = (await bayStage())!;
const world = S.world({});
const r = S.playOffline({ name: 'probe', seconds: 200, flags: 'assist=full', performer: BODIES[body].performer, policy: S.withArrivals(swimmerFor(body, { route, seconds: 6, fast: !!fast })) }, { world });
console.log(verdict(r.mem, route, body));
let worst = 0, wv = 99;
r.samples.forEach((q: any, i: number) => { const d = q.s.arcade.deep; if (d && d.bodyBed < wv) { wv = d.bodyBed; worst = i; } });
const f = (v: number): string => v.toFixed(2);
for (let i = Math.max(0, worst - 40); i < Math.min(r.samples.length, worst + 12); i += 4) {
  const q = r.samples[i], s = q.s, d = s.arcade.deep;
  console.log(`t ${f(q.t)} at (${f(s.x)}, ${f(s.y)}, ${f(s.z)}) yaw ${f(s.yaw)} pitch ${f(s.pitch)} v ${f(s.speed)} | bed ${f(d.bed)} bodyBed ${f(d.bodyBed)} stone ${f(d.stone)} touching ${d.touching} | ground ${f(S.w.bareGround(s.x, s.z))} terrain ${f(S.w.terrain.heightAt(s.x, s.z))} field ${f(Math.max(-99, S.w.additions.structureAt(s.x, s.z)))}`);
}
console.log('trail', JSON.stringify((r.mem.trail as any[]).filter((_: any, i: number) => i % 4 === 0).map((p: any) => [p.x, p.y, p.z, p.leg])));
