// Scratch (not collected): how fast the fast routes really are at first contact, by frame rate.
//   npx tsx test/arcade/underwater/_fastin.ts [fps list] [routes: glance,wall]
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const fpsList = (process.argv[2] || '60,45,30,25').split(',').map(Number), routes = (process.argv[3] || 'glance,wall').split(','), more = JSON.parse(process.argv[4] || '{}');
console.log(`# ${st.w.name} ${JSON.stringify(more)}`);
for (const route of routes) for (const assist of ['full', 'standard', 'expert']) for (const fps of fpsList) {
  const goal = route === 'glance' ? { route: 'glance', seconds: 4, pace: 'fast', ...more } : { route: 'wall', seconds: 6, fast: true, ...more };
  const r = playOffline({ name: `deep-${route}-fast`, seconds: 150, flags: `assist=${assist}`, performer: BODIES.keys.performer, policy: diverFor('keys', goal) } as never, { world: st.world({}), fps });
  const m = r.mem as { g?: { met?: { speedIn: number; speedAt: number; speed: number; incidence: number; face: string } }; touch1?: { speedIn: number; speed: number; pathSpeed: number; leg: string } };
  const met = m.g?.met;
  console.log(`${route} ${assist} ${fps} fps: ${met ? `first contact ${met.speedIn} m/s (at the look ${met.speedAt}, most before ${met.speed}), ${met.incidence}°, ${met.face}` : m.touch1 ? `first contact ${m.touch1.speedIn} m/s (most ${m.touch1.speed}, path ${m.touch1.pathSpeed}) on "${m.touch1.leg}"` : 'no touch'} → ${String(verdict(m, route, 'keys')).slice(0, 60)}`);
}
