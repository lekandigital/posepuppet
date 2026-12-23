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

// ---- the browser's pointer routes (deep-tour-keys-look, deep-head-keys-look): the diver drags the view through the
// page's own mouse handlers and reads the page's camera. A pointer result must be one in which the view was in fact
// turned. Here the page is stood in for: a canvas that takes the mouse events as swimControls.ts does (0.0022 rad a
// pixel, a move counted only with a button held after a press on the canvas), and a camera that stands round the
// dolphin where the look so far puts it (or, for the check that a swallowed drag is not passed, does not move).
{
  const G = globalThis as Record<string, unknown>;
  const stand = (turnsTheView: boolean) => {
    const page = { acc: 0, pitchAcc: 0, total: 0, dragging: false, events: 0, cam: { position: { x: 0, y: 0, z: 0 } } };
    const canvas = { tagName: 'CANVAS', getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
      dispatchEvent: (e: { type: string; buttons: number; movementX: number; movementY: number }) => {
        page.events++;
        if (e.type === 'mousedown') page.dragging = true;
        else if (e.type === 'mouseup') { if ((e.buttons & 3) === 0) page.dragging = false; }
        else if (e.type === 'mousemove' && (e.buttons & 3) !== 0 && page.dragging && turnsTheView) { page.acc -= e.movementX * 0.0022; page.pitchAcc -= e.movementY * 0.0022; }
        return true;
      } };
    G.document = { querySelector: (q: string) => (q === 'canvas' ? canvas : null) };
    G.window = { __app: { camera: page.cam } };
    G.MouseEvent = class { type: string; buttons = 0; movementX = 0; movementY = 0; constructor(type: string, o: Record<string, number>) { this.type = type; Object.assign(this, o); } };
    return page;
  };
  const unstand = () => { delete G.document; delete G.window; delete G.MouseEvent; };
  const play = (turnsTheView: boolean | null) => {
    const page = turnsTheView === null ? null : stand(turnsTheView);
    const inner = diverFor('keys', { route: 'tour', seconds: 6, drag: true }) as (s: { x: number; z: number; yaw: number }, t: number, mem: unknown) => unknown;
    const world = st.world({});
    const r = playOffline({ name: 'deep-tour-keys-look', seconds: 170, flags: 'assist=full', performer: BODIES.keys.performer,
      policy: (s: { x: number; z: number; yaw: number }, t: number, mem: unknown) => {
        if (page) { const b = s.yaw + Math.PI + page.total; page.cam.position.x = s.x + Math.sin(b) * 5; page.cam.position.z = s.z + Math.cos(b) * 5; } // the eye, round the dolphin by the look so far
        return inner(s, t, mem);
      } } as never, { world, look: () => { if (!page) return null; const l: [number, number] = [page.acc, page.pitchAcc]; page.total += page.acc; page.acc = 0; page.pitchAcc = 0; return l; } });
    unstand();
    return { r, world, page, v: verdict(r.mem, 'tour', 'keys') as string };
  };
  const plain = playOffline({ name: 'deep-tour', seconds: 170, flags: 'assist=full', performer: BODIES.keys.performer, policy: diverFor('keys', { route: 'tour', seconds: 6 }) } as never, { world: st.world({}) });
  const turned = play(true), swallowed = play(false), noPage = play(null);
  const turns = Math.abs(turned.page!.total) / (2 * Math.PI);
  console.log(`# the pointer route, the view turning: ${turned.v.slice(-190)}`);
  console.log(`# the pointer route, the drag swallowed: ${swallowed.v.slice(0, 190)}`);
  console.log(`# the pointer route, no page: ${noPage.v.slice(0, 150)}`);
  ok('the pointer route with a page whose view turns under the drag: the mouse events reach the canvas, the view goes round the dolphin (ten times and more in the tour), the diver reads the same turns from the camera, and the result is a pass that says so',
    turned.page!.events > 300 && turns > 10 && /^PASS/.test(turned.v) && /the pointer dragged the view round the dolphin/.test(turned.v) && Math.abs(Math.abs((turned.r.mem as { drag: { swept: number } }).drag.swept) / (2 * Math.PI) - turns) < 0.6,
    { mouseEvents: turned.page!.events, turnsOfTheView: r2(turns), turnsTheDiverRead: r2(Math.abs((turned.r.mem as { drag: { swept: number } }).drag.swept) / (2 * Math.PI)), verdict: turned.v.slice(0, 4) });
  ok('…with that drag the camera\'s eye is never in stone or in the sand, and the swim is the same run byte for byte as without a pointer', turned.world.cam.eyeInStone === 0 && turned.world.cam.minEyeStone > 0.25 && turned.world.cam.minEyeBed > 0.5 && turned.r.digest === plain.digest,
    { framesWithTheEyeInStone: turned.world.cam.eyeInStone, leastWaterRoundTheEyeM: r2(turned.world.cam.minEyeStone), same: turned.r.digest === plain.digest });
  ok('a drag the page swallows (the view does not turn) is NOT passed as a pointer result: the verdict says the pointer did not turn the view', /^SKIP: \d+ drags were sent and the view turned/.test(swallowed.v) && swallowed.r.digest === plain.digest, { verdict: swallowed.v.slice(0, 90) });
  ok('with no page to drag in (an offline play) it is not a pointer result either: SKIP, never PASS', /^SKIP: the view was not dragged/.test(noPage.v), { verdict: noPage.v.slice(0, 60) });
  // ---- (2026-12-23) a pointer result is judged on the camera's EYE ITSELF (the page's camera, every frame) and on the
  // lens's near plane, not on the point the boom was cut at (the layer's own "eye" figure). On 12-22 two plays in the
  // page were failed on that figure (0.16 m and 0.24 m) while the eye itself had kept the rig's 0.45 m. Held here on a
  // real play's record with the page's measurements put in as the page gave them on 2026-12-23 (L-head-keys-look-b).
  {
    const base = turned.r.mem as Record<string, unknown>;
    const withEye = (e: Record<string, unknown>, cutM: number) => verdict({ ...base, cum: { ...(base.cum as object), eye: cutM, boom: 0.05 }, minEye: cutM, eyeProbe: { frames: 4084, eye: 0.449, near: 0.301, cut: cutM, framesEyeUnder45: 0, framesEyeUnder25: 0, framesNearUnder5cm: 0, framesNearInStone: 0, framesCutUnder25: 16, framesBoomUnderAFifth: 238, closest: 0.279, ...e } }, 'tour', 'keys') as string;
    const asThePageWas = withEye({}, 0.15), eyeNear = withEye({ eye: 0.2, framesEyeUnder45: 9, framesEyeUnder25: 4 }, 0.15), lensIn = withEye({ near: -0.02, framesNearInStone: 3 }, 0.4);
    ok('a pointer play in which the boom was cut 0.15 m from stone and the eye itself kept 0.449 m (the page, 2026-12-23) is a PASS that says both figures: the cut is not where the eye is', /^PASS/.test(asThePageWas) && /eye itself never nearer stone than 0\.449 m/.test(asThePageWas) && /cut at came within 0\.15 m/.test(asThePageWas), { verdict: asThePageWas.slice(-260) });
    ok('…the eye itself within 0.25 m of stone is a FAIL', /^FAIL: .*eye ITSELF came within 0\.2 m/.test(eyeNear), { verdict: eyeNear.slice(0, 120) });
    ok('…the lens\'s near plane in stone is a FAIL, whatever the cut figure says', /^FAIL: .*near plane was in stone/.test(lensIn), { verdict: lensIn.slice(0, 120) });
  }
}
done();
