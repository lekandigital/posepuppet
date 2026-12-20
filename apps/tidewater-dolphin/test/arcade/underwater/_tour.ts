// Scratch (not collected): the tour by keyboard, offline, printed.
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, summary, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';

const st = await makeStage();
console.log('ruins', JSON.stringify(st.ruins));
const body = process.argv[2] || 'keys', route = process.argv[3] || 'tour', deep = process.argv[4] !== 'off';
const world = st.world({ deep });
const t0 = Date.now();
const r = playOffline({ name: `deep-${route}-${body}`, seconds: 260, flags: `assist=${process.argv[5] || 'full'}`, performer: BODIES[body].performer, policy: diverFor(body, { route, seconds: 6 }) } as never, { world });
console.log(`played ${r.seconds.toFixed(0)} game seconds in ${Date.now() - t0} ms of real time`);
const sum = summary(r.mem);
for (const k in sum) console.log(`  ${k}: ${typeof sum[k] === 'object' ? JSON.stringify(sum[k]) : sum[k]}`);
console.log('  camera (measured on the real stone and bed): least eye-to-stone', world.cam.minEyeStone.toFixed(2), 'eye-to-bed', world.cam.minEyeBed.toFixed(2), 'shortest boom', world.cam.minBoom.toFixed(2), 'frames with the eye in stone', world.cam.eyeInStone, 'of', world.cam.frames);
if (process.env.TRAIL) for (const p of (r.mem.trail as { t: number; x: number; y: number; z: number; bed: number; leg: number }[])) console.log(`    t ${p.t} leg ${p.leg} (${p.x}, ${p.y}, ${p.z}) bed ${typeof p.bed === 'number' ? p.bed.toFixed(2) : p.bed}`);
