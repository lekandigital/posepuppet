// The bay's routes, swum (Tidewater 08): real keys and a real synthetic body through the game's own
// controls, swim simulation and camera rig, in the real bay, against the real stone, with a clock
// that is a counter. Needs 19 Underwater's layer and offline player, so it plays only in a tree that
// holds both (a trial merge); on game/08-bay alone it says so and checks nothing.
//   npx tsx test/arcade/bay/swim.ts [route …]
import { ok, done } from '../_t';
import { bayStage } from './_stage';
// @ts-expect-error plain JS shared with the playtest harness
import { swimmerFor, summary, verdict, BODIES, STARTS } from '../../../../../tools/playtest/policies/bay-personas.mjs';

const st = await bayStage();
if (!st) {
  ok('SKIPPED: this tree has no underwater layer (game/19-underwater): the routes are swum against stone in a trial merge, not here', true);
  done();
}
const S = st!;
const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);
const only = process.argv.slice(2);
const want = (name: string): boolean => !only.length || only.includes(name);
console.log(`# world: ${S.worldName}; route ${S.route ? S.route.length + ' m, ' + S.route.legs.length + ' legs' : 'NONE'}; places ${S.places.map((p) => p.id).join(', ')}`);
ok('this world has the first route (every one of its places found a bed)', !!S.route, { sites: Object.keys(S.sites) });
if (!S.route) done();

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
function play(body: string, route: string, o: { deep?: boolean; assist?: string; fast?: boolean; seconds?: number; start?: Any } = {}): { r: Any; cam: Any; v: string; sum: Record<string, unknown> } {
  const world = S.world({ deep: o.deep, start: o.start ?? (STARTS as Record<string, string>)[route] });
  const r = S.playOffline({ name: `bay-${route}-${body}`, seconds: o.seconds ?? 300, flags: `assist=${o.assist ?? 'full'}`, performer: BODIES[body].performer, policy: S.withArrivals(swimmerFor(body, { route, seconds: 6, fast: !!o.fast })) }, { world });
  return { r, cam: world.cam, v: verdict(r.mem, route, body) as string, sum: summary(r.mem) as Record<string, unknown> };
}
const show = (name: string, p: ReturnType<typeof play>): void => { console.log(`# ${name}: ${p.v}`); console.log(`#   ${String(p.sum.legs)}`); };

// ================================================================ the route, every way it is asked for
const runs: Record<string, ReturnType<typeof play>> = {};
for (const [body, route, assist] of [['keys', 'route', 'full'], ['keys', 'reverse', 'full'], ['keys', 'bottom', 'full'], ['keys', 'fast', 'full'], ['keys', 'route', 'standard'], ['keys', 'route', 'expert'], ['lean', 'route', 'full'], ['lean', 'reverse', 'full']] as const) {
  const key = `${body}/${route}/${assist}`;
  if (!want(route) && !want(key)) continue;
  const p = play(body, route, { assist });
  runs[key] = p;
  show(`${route} by ${body}, ${assist} assist`, p);
  const m = p.r.mem as Any;
  const who = body === 'keys' ? 'KEYBOARD' : 'STANDING BODY';
  ok(`${who}, ${route}, ${assist} assist: every leg reached, the arch, the roof stone and the temple swum through`, p.v.startsWith('PASS') && m.blocked.length === 0 && !!m.threads.bridge && !!m.threads.roof && !!m.threads.temple, { seconds: r2(m.legs.reduce((a: number, l: Any) => a + l.s, 0)), legs: m.legs.length, threads: m.threads, verdict: p.v.slice(0, 160) });
  ok('…the places on it said they were arrived at (the kernel\'s own detector): stack, bridge, roof, temple, garden', ['stack', 'bridge', 'roof', 'temple', 'garden'].every((id) => m.arrived.includes(id)), { arrived: m.arrived });
  ok('…no part of the body ever in stone or in the sand (every step)', m.minStone > 0.03 && m.minBodyBed > 0.08, { leastToStoneM: r2(m.minStone), leastToBedM: r2(m.minBodyBed), touches: m.touches, corrections: m.pushes });
  ok('…the camera\'s eye never in stone and never in the sand (every frame, measured against the stone and the bed themselves)', p.cam.eyeInStone === 0 && p.cam.minEyeStone > 0.3 && p.cam.minEyeBed > 0.6, { leastEyeToStoneM: r2(p.cam.minEyeStone), leastEyeToBedM: r2(p.cam.minEyeBed), shortestBoom: r2(p.cam.minBoom), frames: p.cam.frames });
  ok(`…no leap that was not asked for${route === 'fast' ? ' (at the burst\'s pace a climb to the surface may end in one: counted, not judged)' : body === 'keys' ? '' : ' (a body\'s sea trial has one in it)'}, never stuck`, (route === 'fast' || (m.leapt ?? 0) <= (body === 'keys' ? 0 : 2)) && m.stuckS < 3, { leaps: m.leapt ?? 0, stuckS: r2(m.stuckS), turnedAway: m.turnedAway ?? 0 });
}
if (runs['keys/route/full'] && want('route')) {
  const again = play('keys', 'route');
  ok('the keyboard route replays byte for byte', again.r.digest === runs['keys/route/full']!.r.digest);
}

// ================================================================ the same route with no underwater layer: what this branch alone offers
if (want('parent')) {
  const p = play('keys', 'route', { deep: false });
  show('NO LAYER (game/08-bay alone), route by keys', p);
  const m = p.r.mem as Any;
  ok('WITHOUT 19\'s layer the openings are blocks: the arch, the roof stone and the temple are not all swum through (this is why the route is 19\'s to open)', !(m.threads.bridge && m.threads.roof && m.threads.temple), { threads: m.threads, givenUp: m.blocked.map((b: Any) => b.leg), topInArch: r2(m.top_bridge ?? 99) });
  ok('WITHOUT 19\'s layer nothing is broken either: the swimmer is never held for good and comes home', m.stuckS < 12, { stuckS: r2(m.stuckS), legs: m.legs.length });
}

// ================================================================ the negatives: stone holds
for (const [route, fast, what] of [['pier', false, 'a pier of the drowned bridge'], ['pier', true, 'a pier of the drowned bridge, at the burst\'s pace'], ['post', false, 'a column of the roof, on the slant'], ['post', true, 'a column of the roof, on the slant, at the burst\'s pace'], ['stack', false, 'the sea stack, at the surface'], ['stack', true, 'the sea stack, at the surface, at the burst\'s pace']] as const) {
  if (!want(route) && !want('negatives')) continue;
  const p = play('keys', route, { fast, seconds: 160 });
  show(`held against ${what}`, p);
  const m = p.r.mem as Any;
  ok(`KEYBOARD held at ${what} for six seconds: it is met, and no part of the body is ever inside it`, p.v.startsWith('PASS') && m.touches >= 1 && m.minStone > 0.03, { leastToStoneM: r2(m.minStone), touches: m.touches, corrections: m.pushes, deepestOverlapM: r2(m.worstPen), verdict: p.v.slice(0, 140) });
  ok('…and the camera\'s eye stays out of the stone', p.cam.eyeInStone === 0, { leastEyeToStoneM: r2(p.cam.minEyeStone), shortestBoom: r2(p.cam.minBoom) });
}
for (const [route, what, site] of [['crown', 'the drowned bridge\'s middle arch', 'bridge'], ['capstone', 'the roof stone', 'roof']] as const) {
  if (!want(route) && !want('negatives')) continue;
  const p = play('keys', route, { seconds: 160 });
  show(`the climb held under ${what}`, p);
  const m = p.r.mem as Any;
  const Sx = S.sites as Any;
  const under = site === 'bridge' ? Sx.bridge.crown - Sx.bridge.floor : Sx.roof.under - Sx.roof.bed;
  const top = site === 'bridge' ? m.top_bridge : m.top_roof;
  ok(`KEYBOARD, the climb (S) held under ${what}: inside its plan the dolphin never rises past the underside`, p.v.startsWith('PASS') && top < under + 0.05 && m.minStone > 0.03, { highestOverFloorInsideM: r2(top), undersideM: r2(under), leastToStoneM: r2(m.minStone), verdict: p.v.slice(0, 140) });
}

// ================================================================ a category switched off leaves nothing behind
if (want('switch')) {
  const A = S.w.additions;
  const n = { x: 0, y: 0, z: 0 };
  // a point in the water a hand's breadth from each category's own stone, found by walking toward it
  const probes: [string, number, number, number][] = [];
  const Sx = S.sites as Any;
  const find = (cat: string, x: number, y: number, z: number, dx: number, dy: number, dz: number): void => {
    for (let k = 0; k < 400; k++) { const px = x + dx * k * 0.05, py = y + dy * k * 0.05, pz = z + dz * k * 0.05; if (S.set.sample(px, py, pz, n) < 0.12) { probes.push([cat, px, py, pz]); return; } }
  };
  if (Sx.bridge) find('drownedBridge', Sx.bridge.x, (Sx.bridge.floor + Sx.bridge.crown) / 2, Sx.bridge.z, 0, 1, 0);
  if (Sx.roof) find('fallenRoof', Sx.roof.x, (Sx.roof.bed + Sx.roof.under) / 2, Sx.roof.z, 0, 1, 0);
  if (Sx.stack) find('seaStack', Sx.stack.x - 14, -1, Sx.stack.z, 1, 0, 0);
  const groups: string[] = S.w.categoryIds;
  for (const [cat, x, y, z] of probes) {
    const gi = groups.indexOf(cat);
    const before = S.set.sample(x, y, z, n);
    A.enabled[cat] = false; S.set.setGroup(gi, false);
    const off = S.set.sample(x, y, z, n), field = A.structureAt(x, z);
    A.enabled[cat] = true; S.set.setGroup(gi, true);
    const after = S.set.sample(x, y, z, n);
    ok(`${cat} switched off: a point that was against its stone is open water, and its height field no longer answers; on again, the stone is back`, before < 0.13 && off > 0.5 && after < 0.13 && (field === -Infinity || field < y - 1), { toStoneBeforeM: r2(before), offM: r2(Math.min(off, 99)), fieldWhileOff: field === -Infinity ? 'none' : r2(field), toStoneAfterM: r2(after) });
  }
}
done();
