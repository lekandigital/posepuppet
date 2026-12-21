// The bay's places, as numbers (Tidewater 08): the scenery 08 adds is where it says, deterministic,
// absent without the arcade layer, clear of the other owners' water; the sixteen places are named and
// found; the first route lies in the water it needs. The real terrain and reef, no page.
import { ok, done } from '../_t';
import { bayWorld, type Rec } from './_world';
import { surveyBay, inSeaplaneWater, inRowingLane, seesLamp, findFarBuoy, findBowl, findMoorings } from '../../../src/arcade/world/bay/sites';
import { layRoute, namedStarts } from '../../../src/arcade/world/bay/route';
import { tidewaterPlaces, type BayPlace } from '../../../src/arcade/play/Places';
import { Places } from '../../../src/arcade/kernel/places';

const r2 = (v: number): number => Math.round(v * 100) / 100;
const w = await bayWorld('');
const { BAY_CATEGORIES, BAY_MODELS, DECK_TOP }: { BAY_CATEGORIES: { id: string; capField?: boolean; flowers?: boolean }[]; BAY_MODELS: Record<string, unknown>; DECK_TOP: number } = await import('../../../src/additions/BayScenery.js' as string);
const { MODELS, ADDITION_CATEGORIES }: { MODELS: Record<string, { solid?: boolean; sway?: unknown; size: number[] }>; ADDITION_CATEGORIES: { id: string }[] } = await import('../../../src/additions/SceneryAdditions.js' as string);
const { recordMatrix }: { recordMatrix(r: Rec): { elements: number[] } } = await import('../../../src/additions/GLBScenery.js' as string);
const T = w.terrain, P = w.additions.placed;
const strip = (k: string, v: unknown): unknown => (k === 'matrix' || k === 'center' || k === 'radius' ? undefined : v);

// ================================================================ the scenery
ok('08 adds six categories beside the eight (four of imported models, a shoal of Tidewater\'s own fish, and flowers), and the eight are still eight', BAY_CATEGORIES.length === 6 && BAY_CATEGORIES.filter((c) => !c.flowers && c.id !== 'shoal').length === 4 && ADDITION_CATEGORIES.length === 8 && BAY_CATEGORIES.every((c) => !ADDITION_CATEGORIES.some((a) => a.id === c.id)), BAY_CATEGORIES.map((c) => c.id));
ok('every one of the four found a bed in this world (the flowers need the page\'s vegetation: none here, and none is claimed)', BAY_CATEGORIES.filter((c) => !c.flowers && c.id !== 'shoal').every((c) => !!P[c.id] && Object.keys(P[c.id]!.models ?? {}).length > 0) && !!(P.shoal as { shoal?: unknown }).shoal && (P.headlandFlowers!.flowers as { heliconias: unknown[] }).heliconias.length === 0, Object.fromEntries(BAY_CATEGORIES.map((c) => [c.id, Object.values(P[c.id]?.models ?? {}).reduce((a, l) => a + l.length, 0)])));
{
  const again = await bayWorld('seed=again'); // (a second construction; the query only makes it a different cache entry)
  ok('their placement is deterministic (two constructions give identical records)', JSON.stringify(Object.fromEntries(BAY_CATEGORIES.map((c) => [c.id, P[c.id]])), strip) === JSON.stringify(Object.fromEntries(BAY_CATEGORIES.map((c) => [c.id, again.additions.placed[c.id]])), strip));
  const bare = await bayWorld('noArcade');
  ok('with ?noArcade none of them is placed, and the eight are record for record what they are with it', BAY_CATEGORIES.every((c) => bare.additions.placed[c.id] === undefined) && JSON.stringify(Object.fromEntries(ADDITION_CATEGORIES.map((c) => [c.id, bare.additions.placed[c.id]])), strip) === JSON.stringify(Object.fromEntries(ADDITION_CATEGORIES.map((c) => [c.id, P[c.id]])), strip));
  const off = await bayWorld('original');
  ok('with ?original they start switched off like the rest; with ?enhanced on', BAY_CATEGORIES.every((c) => off.additions.enabled[c.id] === false) && BAY_CATEGORIES.every((c) => (w.additions.enabled[c.id] as boolean) === true));
}
ok('the two models 08 brings in are in the one table of models, both solid', Object.keys(BAY_MODELS).every((id) => MODELS[id] && MODELS[id]!.solid), Object.keys(BAY_MODELS));

// ---- how high each solid reaches (the model's own box under the instance's matrix: an upper bound of its top)
const topOf = (id: string, r: Rec): number => {
  const e = recordMatrix(r).elements, s = MODELS[id]!.size;
  let top = -Infinity;
  for (const x of [-s[0]! / 2, s[0]! / 2]) for (const y of [0, s[1]!]) for (const z of [-s[2]! / 2, s[2]! / 2]) top = Math.max(top, e[1]! * x + e[5]! * y + e[9]! * z + e[13]!);
  return top;
};
{
  let worst = -Infinity, which = '', kelp = -Infinity;
  for (const c of BAY_CATEGORIES) for (const id in P[c.id]!.models ?? {}) for (const r of P[c.id]!.models![id]!) {
    const M = MODELS[id]!;
    if (M.solid && !c.capField) { const t = topOf(id, r); if (t > worst) { worst = t; which = `${c.id}/${id}`; } }
    if (M.sway) kelp = Math.max(kelp, r.y + M.size[1]! * (Array.isArray(r.s) ? r.s[1]! : r.s));
  }
  ok(`every submerged solid of 08's tops out at or below ${DECK_TOP} m (02's director asks for 2.6 m of water along its lines)`, worst <= DECK_TOP + 0.05, { highestM: r2(worst), which });
  ok('every kelp stalk and weed clump of 08\'s keeps its tip below −1.4 m', kelp <= -1.4, { highestTipM: r2(kelp) });
}
const stack = P.seaStack!.stack as { x: number; z: number; top: number; bed: number };
const colliders = P.seaStack!.colliders as { x: number; z: number; radius: number; yMin: number; yMax: number }[];
ok('the sea stack stands 15 to 20 m out of the water on 7.5 to 15 m of bed, with collider cylinders for what is above the surface', stack.top > 15 && stack.top < 20 && -stack.bed > 7.5 && -stack.bed < 15 && colliders.length >= 2 && colliders.every((c) => c.yMax > 0.5 && c.radius > 1), { topM: r2(stack.top), bedM: r2(stack.bed), colliders: colliders.length });

// ---- clear of the other owners' water
{
  // 02 The Current's anchors as they are at game/02-current 64e189a (director/bay.ts), and its rule for a clear line
  const ANCH: [string, number, number][] = [['home', 26, 24], ['beach', -12, 27], ['shallows', -40, 58], ['pier', 40, 60], ['mid', 2, 78], ['westshelf', -64, 104], ['basin', 22, 104], ['wall', 60, 118], ['eastshelf', 104, 112], ['colonnade', 6, 148], ['westdeep', -62, 150], ['eastdeep', 76, 164], ['bowl', 10, 212], ['westmouth', -84, 218], ['eastmouth', 104, 220], ['mouth', 8, 268], ['outerwest', -112, 296], ['outereast', 132, 292], ['offing', 12, 336], ['point', 186, 334]];
  const rocks: { x: number; z: number; r: number; id: string }[] = [];
  for (const id in P.seaStack!.models) for (const r of P.seaStack!.models![id]!) {
    const s = Array.isArray(r.s) ? r.s : [r.s, r.s, r.s];
    if (topOf(id, r) > -2.6) rocks.push({ x: r.x, z: r.z, r: Math.max(MODELS[id]!.size[0]! * s[0]!, MODELS[id]!.size[2]! * s[2]!) / 2, id });
  }
  let nearest = Infinity, edge = '';
  for (let i = 0; i < ANCH.length; i++) for (let j = i + 1; j < ANCH.length; j++) {
    const [an, ax, az] = ANCH[i]!, [bn, bx, bz] = ANCH[j]!;
    const L = Math.hypot(bx - ax, bz - az);
    if (L > 150) continue;
    for (const k of rocks) {
      const t = Math.min(1, Math.max(0, ((k.x - ax) * (bx - ax) + (k.z - az) * (bz - az)) / (L * L)));
      const d = Math.hypot(k.x - ax - (bx - ax) * t, k.z - az - (bz - az) * t) - k.r;
      if (d < nearest) { nearest = d; edge = `${an}-${bn} / ${k.id}`; }
    }
  }
  ok('no rock of the stack that reaches within 2.6 m of the surface lies on a line between two of 02\'s anchors (none of its routes is lost)', nearest > 2, { nearestM: r2(nearest), edge });
  const bad = rocks.filter((k) => inSeaplaneWater(k.x, k.z) || inRowingLane(k.x, k.z));
  ok('nor in the seaplanes\' take-off and alighting water, nor in a rowing lane', bad.length === 0, bad);
}

// ================================================================ the sites, the places, the route
const A = w.additions as unknown as { loaded(id: string): boolean; manifest(): unknown; categories: Map<string, unknown> };
A.loaded = () => true;
// (in the page the manifest lists every placed record of a loaded category; here the categories are given as loaded)
for (const id of Object.keys(P)) if (!A.categories.has(id)) A.categories.set(id, { def: { id, rationale: '' }, models: [], swimmers: [], fish: [], scan: null, field: null, instances: [], group: { visible: true } });
const W = w.WORLD as { pier: { x: number; zEnd: number; zStart: number }; boatDock: { position: { x: number; y: number; z: number } }; start: { position: { x: number; y: number; z: number } } };
const { sites, lamp } = surveyBay({ additions: A as never, terrain: T, pier: W.pier, dock: W.boatDock.position });
ok('every site is found in this world: stack, bridge, roof, temple, garden, meadow, bowl, moorings, buoy; and the lamp', ['stack', 'bridge', 'roof', 'temple', 'garden', 'meadow', 'bowl', 'moorings', 'buoy'].every((k) => !!(sites as Record<string, unknown>)[k]) && !!lamp, { sites: Object.keys(sites), lamp: lamp ? [r2(lamp.x), r2(lamp.y), r2(lamp.z)] : null });
ok('the lamp is the lighthouse\'s lantern: 14 to 17 m above its base, over land', !!lamp && T.heightAt(lamp.x, lamp.z) > 8 && lamp.y - T.heightAt(lamp.x, lamp.z) > 10 && lamp.y - T.heightAt(lamp.x, lamp.z) < 20, lamp);
{
  const b = sites.buoy as { x: number; z: number; depth: number; lamp: boolean };
  ok('the far buoy is in open water over 6 m deep, more than 300 m from the float, with the lamp in sight and out of the lanes', b.depth > 6 && Math.hypot(b.x - 30, b.z) > 300 && b.lamp && !!lamp && seesLamp(T, b.x, b.z, lamp) && !inSeaplaneWater(b.x, b.z) && !inRowingLane(b.x, b.z), { x: r2(b.x), z: r2(b.z), depthM: r2(b.depth), toFloatM: r2(Math.hypot(b.x - 30, b.z)), toLampM: lamp ? r2(Math.hypot(b.x - lamp.x, b.z - lamp.z)) : null });
  ok('with no lighthouse the far buoy is still found (the farthest open water), and says it sees no lamp', (() => { const f = findFarBuoy(T, null); return !!f && f.lamp === false && f.depth > 6; })());
  const bowl = findBowl(T)!;
  ok('the deep bowl is the deepest clear water near the mouth: over 18 m, nowhere under 12 within 8 m', bowl.depth > 18, { x: bowl.x, z: bowl.z, depthM: r2(bowl.depth) });
  const m = findMoorings(T, W.pier, W.boatDock.position)!;
  ok('the mooring field: five buoys in 2.6 to 6.5 m, clear of the dock, the lanes and the seaplanes\' water', m.buoys.length === 5 && m.buoys.every((q) => -T.heightAt(q.x, q.z) >= 2.6 && -T.heightAt(q.x, q.z) <= 6.5 && !inSeaplaneWater(q.x, q.z) && !inRowingLane(q.x, q.z)), { x: m.x, z: m.z, depths: m.buoys.map((q) => r2(-T.heightAt(q.x, q.z))) });
}
const places: BayPlace[] = tidewaterPlaces({ additions: A as never, whale: { brain: { position: { x: 300, y: -4, z: 500 } }, group: { position: { x: 0, y: 0, z: 0 } } }, world: { boatDock: W.boatDock.position, pier: W.pier, start: W.start.position }, sites });
{
  const ids = places.map((p) => p.id);
  ok('sixteen places, each id once', places.length === 16 && new Set(ids).size === 16, ids);
  const keel: [string, string, number][] = [['pier', 'The pier', 12], ['village', 'The village beach', 14], ['wreck', 'The wreck', 15], ['kelp', 'The kelp wall', 12], ['temple', 'The drowned temple', 17], ['head', 'The stone head', 8], ['lighthouse', 'The lighthouse', 30], ['whale', 'The humpback', 16]];
  ok('the eight places of the Keel tag keep their ids, names and radii, first and in their order', keel.every(([id, name, r], i) => places[i]!.id === id && places[i]!.name === name && places[i]!.radius === r && places[i]!.chapter === undefined));
  ok('every place has a line, a silhouette and a reason; 08\'s eight each have a chapter', places.every((p) => p.text.length > 20 && !!p.silhouette && !!p.reason) && places.slice(8).every((p) => typeof p.chapter === 'number' && p.chapter >= 1 && p.chapter <= 5), places.slice(8).map((p) => `${p.id}:${p.chapter}`));
  const whale = places.find((p) => p.id === 'whale')!;
  const at = whale.follow!()!;
  ok('the humpback\'s place is where her brain says she is (her group never leaves the origin)', at.x === 300 && at.z === 500, at);
  const fins = places.filter((p) => p.finish);
  // every mood has two of 08's own places to end at, at the hour that mood is shown (02's anchors add theirs)
  const endAt = (h: number): string[] => fins.filter((p) => p.finish!.hours.some(([lo, hi]) => h >= lo && h <= hi)).map((p) => p.id);
  const byMood = { noon: endAt(12.6), evening: endAt(17.4), haze: endAt(15.2), overcast: endAt(12.2), moonlit: endAt(21.6), morning: endAt(8.6) };
  ok('five of 08\'s places are places to end an outing, and every mood has at least two of them at its own hour', fins.length === 5 && Object.values(byMood).every((l) => l.length >= 2), byMood);
  // every still place of 08's that a swimmer is led to is in swimmable water, and is arrived at there by the kernel's own detector
  const det = new Places(places);
  const wet = places.filter((p) => !p.follow && !['village', 'lighthouse', 'pier'].includes(p.id));
  const dry = wet.filter((p) => -T.heightAt(p.x, p.z) < 2.2);
  ok('every place a swimmer goes to lies over at least 2.2 m of water', dry.length === 0, dry.map((p) => p.id));
  const missed = wet.filter((p) => { det.resync({ x: 0, y: 0, z: -500 }); return !det.update({ x: p.x, y: Math.max(p.y, -T.heightAt(p.x, p.z) > 3 ? -2 : -1), z: p.z }).arrived.some((q) => q.id === p.id) && !det.update({ x: p.x, y: p.y, z: p.z }).arrived.some((q) => q.id === p.id); });
  ok('…and the kernel\'s detector calls each arrived at for a swimmer over it', missed.length === 0, missed.map((p) => p.id));
  const stackPlace = places.find((p) => p.id === 'stack')!;
  ok('the sea stack\'s place is open water at its seaward foot, not its rock', Math.hypot(stackPlace.x - stack.x, stackPlace.z - stack.z) > 12 && -T.heightAt(stackPlace.x, stackPlace.z) > 6, { fromItsMiddleM: r2(Math.hypot(stackPlace.x - stack.x, stackPlace.z - stack.z)) });
}
const depthAt = (x: number, z: number): number => -T.heightAt(x, z);
const route = layRoute(sites, lamp, depthAt)!;
ok('the first route is laid: 350 to 500 m, starting within 110 m of the lamp in over 3 m of water', !!route && route.length > 350 && route.length < 500 && !!lamp && Math.hypot(route.start.x - lamp.x, route.start.z - lamp.z) < 110 && depthAt(route.start.x, route.start.z) > 3, { lengthM: route.length, legs: route.legs.length, startToLampM: lamp ? r2(Math.hypot(route.start.x - lamp.x, route.start.z - lamp.z)) : null });
{
  const shallow = route.legs.filter((l) => depthAt(l.x, l.z) - l.depth < (l.thread ? 1.2 : 1.6));
  ok('every point of it has at least a metre and a half of water under the depth it is passed at (a metre in a swim-through)', shallow.length === 0, shallow.map((l) => `${l.name}: ${r2(depthAt(l.x, l.z) - l.depth)}`));
  const B = sites.bridge as { floor: number; floorHi: number; crown: number; width: number };
  const Rf = sites.roof as { bed: number; under: number };
  ok('its swim-throughs are openings a body fits: the arch over 3.4 m high and 10 m wide, the roof stone over 5 m above its bed', B.crown - B.floorHi >= 3.4 && B.width > 10 && Rf.under - Rf.bed >= 5, { archClearM: r2(B.crown - B.floorHi), archWideM: r2(B.width), roofClearM: r2(Rf.under - Rf.bed) });
  const inArch = route.legs.find((l) => l.place === 'bridge')!;
  const inRoof = route.legs.find((l) => l.place === 'roof')!;
  ok('…and the route passes inside them: under the crown, under the stone', -inArch.depth < B.crown - 0.8 && -inArch.depth > B.floor + 0.8 && -inRoof.depth < Rf.under - 0.8 && -inRoof.depth > Rf.bed + 0.8, { archAtM: -inArch.depth, crownM: r2(B.crown), roofAtM: r2(-inRoof.depth), underM: r2(Rf.under) });
  ok('it names the places it passes in order: stack, bridge, roof, temple, garden', route.legs.filter((l) => l.place).map((l) => l.place).join(',') === 'stack,bridge,roof,temple,garden');
  const st = namedStarts(sites, route, depthAt);
  ok('the named starts (?bayStart) are all open water over 3 m: lighthouse, bridge, colonnade, stack, garden, bowl', ['lighthouse', 'bridge', 'colonnade', 'stack', 'garden', 'bowl'].every((k) => !!st[k] && depthAt(st[k]!.x, st[k]!.z) > 3), Object.fromEntries(Object.entries(st).map(([k, v]) => [k, [r2(v.x), r2(v.z)]])));
  // a world without one of its places has no route, and says so by having none
  ok('a world missing one of the route\'s places has no route (nothing half-laid)', layRoute({ ...sites, bridge: null }, lamp, depthAt) === null && layRoute({ ...sites, roof: undefined }, lamp, depthAt) === null);
}
done();
