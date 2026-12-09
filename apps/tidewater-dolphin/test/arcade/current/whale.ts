// Where the humpback is (src/arcade/director/whale.ts) — 02 The Current's area.
//   npx tsx test/arcade/current/whale.ts
//
// The escort was played to "high water" a dozen times with the humpback read at the world's origin:
// Tidewater poses her meshes itself and never moves her group. These checks hold the helper to her
// brain's place, and hold the vendored source to the two facts the helper rests on, so that a new
// vendored engine that moves her some other way is noticed here and not in a player's outing.
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { ok, done } from '../_t';
import { whaleAheadOf, whalePose, type WhaleLike } from '../../../src/arcade/director/whale';

const vendored = (name: string): string => readFileSync(fileURLToPath(new URL(`../../../vendor/tidewater/src/world/marine/${name}`, import.meta.url)), 'utf8');

{
  // Tidewater's shape: a group that stays at the origin, a brain that knows where she is
  const w: WhaleLike = { group: { position: { x: 0, y: 0, z: 0 } }, brain: { position: { x: 120, y: -9.5, z: 310 }, yaw: 1.2, speed: 1.5, u: 400 } };
  const p = whalePose(w);
  ok('her place is her brain\'s, not her group\'s (which Tidewater leaves at the origin)', !!p && p.x === 120 && p.y === -9.5 && p.z === 310 && p.yaw === 1.2 && p.speed === 1.5, p);
  ok('no whale, no brain, or a brain without a place: she is not about', whalePose(null) === null && whalePose(undefined) === null && whalePose({ group: { position: { x: 5, y: 0, z: 5 } } }) === null
    && whalePose({ brain: null }) === null && whalePose({ brain: { yaw: 0, speed: 1, u: 0 } }) === null);
  ok('a brain never yet updated (the zero vector it was made with) is not a place', whalePose({ brain: { position: { x: 0, y: 0, z: 0 }, yaw: 0, speed: 1.5, u: 0 } }) === null);
  ok('nor is a place that is not a number', whalePose({ brain: { position: { x: NaN, y: -9, z: 3 }, yaw: 0, speed: 1.5, u: 0 } }) === null);
  ok('a group somewhere else changes nothing', (() => { const q = whalePose({ ...w, group: { position: { x: 999, y: 9, z: 999 } } }); return !!q && q.x === 120 && q.z === 310; })());
}
{
  // where she will be: along her own route, at her speed or her cruise, whichever is more
  const asked: number[] = [];
  const route = (u: number, out: { set(x: number, y: number, z: number): unknown }): unknown => { asked.push(u); return out.set(u, -9, 2 * u); };
  const w: WhaleLike = { brain: { position: { x: 400, y: -9, z: 800 }, yaw: 0, speed: 2, u: 400, routeAt: route } };
  const a = whaleAheadOf(w, 45);
  ok('in 45 s she is 90 m further along her route at 2 m/s', !!a && a.x === 490 && a.z === 980 && asked[0] === 490, a);
  const slow = whaleAheadOf({ brain: { ...w.brain!, speed: 0.4 } }, 10);
  ok('and never reckoned slower than her cruise (1.5 m/s)', !!slow && slow.x === 415, slow);
  ok('without a route it is where she is now; with no whale, nowhere', JSON.stringify(whaleAheadOf({ brain: { position: { x: 7, y: -9, z: 8 }, yaw: 0, speed: 1.5, u: NaN } }, 30)) === JSON.stringify({ x: 7, z: 8 }) && whaleAheadOf(null, 30) === null);
}
{
  // the two facts about the vendored engine that this rests on (read, never edited)
  const brain = vendored('WhaleBrain.js'), whale = vendored('Whale.js');
  ok('Tidewater\'s WhaleBrain keeps her place in `position` and sets it from her route each frame', /this\.position\s*=\s*new THREE\.Vector3\(\)/.test(brain) && /this\.position\.set\(\s*p\.x,\s*this\.y,\s*p\.z\s*\)/.test(brain));
  ok('and Tidewater\'s Whale never moves her group', !/this\.group\.position/.test(whale) && /this\.brain\s*=\s*new WhaleBrain/.test(whale));
  ok('her brain has the route the director asks ahead along', /routeAt\(\s*u,\s*out\s*\)/.test(brain) && /this\.u\s*=/.test(brain) && /this\.speed\s*=/.test(brain) && /this\.yaw\s*=/.test(brain));
}

done();
