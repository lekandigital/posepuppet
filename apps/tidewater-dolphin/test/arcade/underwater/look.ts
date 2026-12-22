// The pointer (Tidewater 19, 2026-12-22). The dolphin is steered by keys or by a body; a pointer only LOOKS: a drag
// on the view turns the camera round the dolphin and tips it (swimControls.ts "mouse look", cameraRig.addLook).
// So the pointer's path through the ruins is the camera's: swung all the way round and up and down while the
// dolphin swims between the columns, under the temple's roof, down to the basin floor and past the carved head,
// the eye must stay out of the stone and out of the sand, and the swim must be what it is without the pointer.
import { ok, done } from '../_t';
import { makeStage } from './_play';
import { playOffline } from '../verb/_loop';
// @ts-expect-error plain JS shared with the playtest harness
import { diverFor, verdict, BODIES } from '../../../../../tools/playtest/policies/deep-personas.mjs';

const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const st = await makeStage();
console.log(`# world: ${st.w.name}`);
// a drag that never stops: round the dolphin once every five seconds, tipping up and down every three
const drag = (t: number): [number, number] => [(2 * Math.PI / 5) / 60, 0.9 * Math.cos((2 * Math.PI * t) / 3) / 60];
for (const [name, route, goal] of [['the tour', 'tour', {}], ['the carved head, three times', 'head', { again: 2 }], ['the ruined wall met at an angle', 'glance', {}]] as [string, string, Record<string, unknown>][]) {
  const plain = st.world({}), dragged = st.world({});
  const a = playOffline({ name: `deep-${route}`, seconds: 170, flags: 'assist=full', performer: BODIES.keys.performer, policy: diverFor('keys', { route, seconds: route === 'glance' ? 4 : 6, ...goal }) } as never, { world: plain });
  const b = playOffline({ name: `deep-${route}`, seconds: 170, flags: 'assist=full', performer: BODIES.keys.performer, policy: diverFor('keys', { route, seconds: route === 'glance' ? 4 : 6, ...goal }) } as never, { world: dragged, look: drag });
  const va = verdict(a.mem, route, 'keys') as string, vb = verdict(b.mem, route, 'keys') as string;
  console.log(`# ${name}, the view dragged round all the way: ${vb.slice(0, 150)}`);
  ok(`${name} by keys with the pointer dragging the view round and round (a turn every five seconds, tipped up and down): the camera's eye is never in stone and never in the sand`, dragged.cam.eyeInStone === 0 && dragged.cam.minEyeStone > 0.25 && dragged.cam.minEyeBed > 0.5, { framesWithTheEyeInStone: dragged.cam.eyeInStone, leastWaterRoundTheEyeM: r2(dragged.cam.minEyeStone), leastOverTheBedM: r2(dragged.cam.minEyeBed), shortestBoom: r2(dragged.cam.minBoom), frames: dragged.cam.frames, withoutThePointer: { leastWaterRoundTheEyeM: r2(plain.cam.minEyeStone), shortestBoom: r2(plain.cam.minBoom) } });
  ok('…and the pointer steers nothing: the swim is the same run, byte for byte, with it and without', a.digest === b.digest && va === vb, { same: a.digest === b.digest, verdict: vb.slice(0, 4) });
}
done();
