// Scratch (not collected): the camera's EYE ITSELF and the point its boom was CUT at, frame by frame, offline, with
// the view dragged round and round (the real CameraRig on the real collision; the stone the game uses). The layer
// published the second as "the eye" until 2026-12-23 (now cam.cut, min.cut: DeepCameraCollision.lastCutClearM); a route failed on it in the
// page on 2026-12-22 (0.16 m and 0.24 m at the carved head). Tidewater 19, 2026-12-23.
//   npx tsx test/arcade/underwater/_eyecut.ts [route: head|tour|glance] [fps] [assist]
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';
const st = await makeStage();
const route = process.argv[2] || 'head', fps = Number(process.argv[3] || 60), assist = process.argv[4] || 'full';
const goal = route === 'head' ? { again: 2 } : route === 'glance' ? { from: [-6.4, -12.4], aim: [5.02, -1.2] } : {};
const drag = (t: number): [number, number] => [(2 * Math.PI / 5) / fps, 0.9 * Math.cos((2 * Math.PI * t) / 3) / fps];
for (const dragged of [false, true]) {
  const world = st.world({});
  const n = { x: 0, y: 0, z: 0 };
  const P = { frames: 0, eye: Infinity, eyeAt: '', cut: Infinity, cutAt: '', near: Infinity, eyeUnder45: 0, eyeUnder25: 0, cutUnder45: 0, cutUnder25: 0, boom: 1, shortBoom: 0, closest: Infinity, closestAt: '' };
  const inner = world.onFrame!;
  world.onFrame = (c, s, t) => {
    inner(c, s, t);
    const ex0 = (world.deepExtra as () => { cam?: { cut: number; boom: number } })().cam;
    const ex = ex0 ? { eye: ex0.cut, boom: ex0.boom } : undefined; // (`eye` here is the old name of the cut point: the figure this tool is about)
    if (!ex) return;
    const d = st.set.sample(c.x, c.y, c.z, n), far = Math.hypot(c.x - s.x, c.y - s.y, c.z - s.z);
    const say = () => `t ${t.toFixed(2)} s: the eye ${d.toFixed(3)} m from stone, the boom cut at ${Math.min(9, ex.eye).toFixed(3)} m with ${ex.boom.toFixed(2)} of its length left, the eye ${far.toFixed(2)} m from the dolphin; eye (${c.x.toFixed(2)}, ${c.y.toFixed(2)}, ${c.z.toFixed(2)}), dolphin (${s.x.toFixed(2)}, ${s.y.toFixed(2)}, ${s.z.toFixed(2)})`;
    P.frames++;
    if (d < P.eye) { P.eye = d; P.eyeAt = say(); }
    if (ex.eye < P.cut) { P.cut = ex.eye; P.cutAt = say(); }
    if (far < P.closest) { P.closest = far; P.closestAt = say(); }
    if (d < 0.445) P.eyeUnder45++; if (d < 0.25) P.eyeUnder25++;
    if (ex.eye < 0.445) P.cutUnder45++; if (ex.eye < 0.25) P.cutUnder25++;
    if (ex.boom < P.boom) P.boom = ex.boom; if (ex.boom < 0.2) P.shortBoom++;
  };
  playOffline({ name: `deep-${route}`, seconds: 170, flags: `assist=${assist}`, performer: BODIES.keys.performer, policy: diverFor('keys', { route, seconds: route === 'glance' ? 4 : 6, ...goal }) } as never, { world, fps, ...(dragged ? { look: drag } : {}) });
  console.log(`# ${st.w.name}, deep-${route} by keys, ${fps} frames a second, ${assist}, the view ${dragged ? 'DRAGGED round and round (a turn every five seconds, tipped up and down)' : 'left alone'}: ${P.frames} frames`);
  console.log(`  THE EYE ITSELF: never nearer stone than ${P.eye.toFixed(3)} m (frames under 0.45: ${P.eyeUnder45}; under 0.25: ${P.eyeUnder25})`);
  console.log(`    ${P.eyeAt}`);
  console.log(`  THE POINT THE BOOM WAS CUT AT (what the layer publishes as "the eye"): ${P.cut.toFixed(3)} m at the least (frames under 0.45: ${P.cutUnder45}; under 0.25: ${P.cutUnder25})`);
  console.log(`    ${P.cutAt}`);
  console.log(`  the shortest boom ${P.boom.toFixed(2)} of its length (frames under a fifth: ${P.shortBoom}); the eye nearest the dolphin: ${P.closest.toFixed(2)} m`);
  console.log(`    ${P.closestAt}`);
}
