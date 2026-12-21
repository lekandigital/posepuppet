// Scratch (not collected): the standing body in the inside corner of the ruined wall (the 'glance' route on leg B):
// what the dolphin's heading, bank and speed did, second by second, while the diver leaned to get away.
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const body = process.argv[2] ?? 'lean', assist = process.argv[3] ?? 'full';
const world = st.world({});
const r = playOffline({ name: 'deep-glance', seconds: 110, flags: `assist=${assist}`, performer: BODIES[body].performer, policy: diverFor(body, { route: 'glance', seconds: 4, from: [-6.4, -12.4], aim: [5.02, -1.2] }) } as never, { world });
console.log(verdict(r.mem, 'glance', body));
const ru = (st.ruins as { ruin: { x: number; z: number; yaw: number } }).ruin, c = Math.cos(ru.yaw), sn = Math.sin(ru.yaw);
const g = (r.mem as { g: { met: { t: number } | null } }).g;
const t0 = g && g.met ? g.met.t : 0;
let last = -9;
for (const q of r.samples) {
  const t = q.t / 1000; if (t < t0 - 1 || t - last < 1) continue; last = t;
  const s = q.s as unknown as { x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; arcade: { deep: { touching: boolean; stone: number; bed: number; on: boolean } } };
  const d = s.arcade.deep;
  console.log(`t ${t.toFixed(0).padStart(3)} wall frame (${((s.x - ru.x) * c - (s.z - ru.z) * sn).toFixed(2)}, ${((s.x - ru.x) * sn + (s.z - ru.z) * c).toFixed(2)}) ${d.bed.toFixed(1)} m over the bed, heading ${((((s.yaw - ru.yaw) * 180) / Math.PI) % 360).toFixed(0)}° pitch ${((s.pitch * 180) / Math.PI).toFixed(0)}° bank ${((s.roll * 180) / Math.PI).toFixed(0)}° speed ${s.speed.toFixed(1)} ${d.touching ? 'touching' : ''} stone ${Number(d.stone).toFixed(2)}`);
  if (t > t0 + 22) break;
}
