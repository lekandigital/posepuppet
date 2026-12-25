// What the places' lines say, against the world in play (Tidewater 08, 2026-12-25; D20). The lines
// are read by a player on the arrival card, in the field guide and in 02's log, in whichever world
// is loaded: a depth, a bearing or a thing in sight that is true on the original island and false in
// the Moanara Isles is a false line in the default game. In a tree that holds 19's offline world
// this runs in the world the tree offers (TW_WORLD=legacy for the original island); on game/08-bay
// alone it runs on the original island.
//   npx tsx test/arcade/bay/words.ts
import { ok, done } from '../_t';
import { bayStage } from './_stage';
import { bayWorld } from './_world';
import { surveyBay } from '../../../src/arcade/world/bay/sites';
import { tidewaterPlaces, metresInWords, type BayPlace, type BaySites } from '../../../src/arcade/play/Places';

/* eslint-disable @typescript-eslint/no-explicit-any */
type Any = any;
const r1 = (v: number): number => Math.round(v * 10) / 10;
let places: BayPlace[], sites: BaySites, depthAt: (x: number, z: number) => number, worldName: string, lamp: { x: number; y: number; z: number } | null;
const { WORLD }: Any = await import('../../../vendor/tidewater/src/world/WorldLayout.js' as string);
const st = await bayStage();
if (st) {
  places = st.places; sites = st.sites; lamp = st.lamp; worldName = st.worldName;
  depthAt = (x, z) => -st.w.terrain.heightAt(x, z);
} else {
  const w = await bayWorld('');
  // (as test/arcade/bay/places.ts: in the page the manifest lists every placed record of a loaded category; here the
  // categories are given as loaded)
  const A = w.additions as Any;
  A.loaded = () => true;
  for (const id of Object.keys(A.placed)) if (!A.categories.has(id)) A.categories.set(id, { def: { id, rationale: '' }, models: [], swimmers: [], fish: [], scan: null, field: null, instances: [], group: { visible: true } });
  const s = surveyBay({ additions: w.additions as Any, terrain: w.terrain, pier: WORLD.pier, dock: WORLD.boatDock.position });
  sites = s.sites; lamp = s.lamp; worldName = 'legacy (game/08-bay alone)';
  places = tidewaterPlaces({ additions: w.additions as Any, whale: null, world: { boatDock: WORLD.boatDock.position, pier: WORLD.pier, start: WORLD.start.position }, sites });
  depthAt = (x, z) => -w.terrain.heightAt(x, z);
}
console.log(`# world: ${worldName}; ${places.length} places`);
const P = Object.fromEntries(places.map((p) => [p.id, p])) as Record<string, BayPlace>;
const S = sites as Any;
const pier = WORLD.pier as { x: number; zStart: number; zEnd: number }, dock = WORLD.boatDock.position as { x: number; z: number };

// ---- every depth a line names, read back as a number
const WORDS = new Map<string, number>();
for (let n = 0; n <= 30; n++) WORDS.set(metresInWords(n), n);
const named = (line: string | undefined): number[] => [...(line ?? '').matchAll(/([a-z]+(?:-[a-z]+)?) metres/g)].map((m) => WORDS.get(m[1]!)).filter((n): n is number => n !== undefined);
const lines = (p: BayPlace): string[] => [p.text, p.silhouette ?? '', p.reason ?? '', p.finish ? p.finish.line : ''];
ok('whole metres are said in words up to thirty, and a depth is said as a depth (the sign does not matter)', metresInWords(-12.4) === 'twelve' && metresInWords(13.6) === 'fourteen' && metresInWords(-23.9) === 'twenty-four' && metresInWords(31.2) === '31');

// what is true of each place that names a depth: the least and the most a player could call "down" there
const truth: Record<string, { lo: number; hi: number; what: string }> = {};
if (P.wreck) truth.wreck = { lo: -P.wreck.y - 1, hi: depthAt(P.wreck.x, P.wreck.z) + 0.6, what: 'between her deck and the bed she lies on' };
if (P.temple && S.temple) truth.temple = { lo: -S.temple.floor - 4.5, hi: -S.temple.floor + 0.6, what: 'between its roof and its floor' };
if (P.roof && S.roof) truth.roof = { lo: -S.roof.under, hi: -S.roof.bed, what: 'between the stone\'s underside and the sand under it' };
if (P.garden && S.garden) truth.garden = { lo: depthAt(S.garden.x, S.garden.z) - 1.6, hi: depthAt(S.garden.x, S.garden.z) + 0.6, what: 'between the figure\'s chest and the bed' };
// (the drowned bridge's deck: the top its own placement record gives; in the page it is the category's field top)
const bridgePlaced: Any = st ? (st as Any).w.additions.placed.drownedBridge : (await bayWorld('')).additions.placed.drownedBridge;
const deckTop: number = bridgePlaced && bridgePlaced.bridge ? bridgePlaced.bridge.top : NaN;
if (P.bridge && Number.isFinite(deckTop)) truth.bridge = { lo: -deckTop - 0.4, hi: -deckTop + 0.4, what: 'the water over its deck' };
if (P.meadow) truth.meadow = { lo: depthAt(P.meadow.x, P.meadow.z) - 0.7, hi: depthAt(P.meadow.x, P.meadow.z) + 0.7, what: 'the water over the seagrass' };
let checked = 0;
for (const p of places) {
  const ns = lines(p).flatMap(named);
  if (!ns.length) continue;
  const t = truth[p.id];
  checked++;
  ok(`${p.id}: the depth its lines name is this world's (${t ? t.what : 'NO MEASURE FOR IT: a depth is named that no check reads'})`, !!t && ns.every((n) => n >= Math.floor(t.lo) && n <= Math.ceil(t.hi)), { named: ns, trueFromM: t ? r1(t.lo) : null, trueToM: t ? r1(t.hi) : null, lines: lines(p).filter((l) => / metres/.test(l)) });
}
ok('the wreck, the temple, the fallen roof, the wreck garden, the drowned bridge and the manatee meadow each name a depth, and nothing else does', checked === Object.keys(truth).length && checked >= 5, { checked, measured: Object.keys(truth) });
ok('no line names a depth in figures (a figure would not have gone through the world\'s own number)', places.every((p) => lines(p).every((l) => !/\d+(\.\d+)?\s*(m\b|metres)/.test(l))));

// ---- bearings and what is beside what
if (P.meadow) {
  const d = Math.hypot(P.meadow.x - pier.x, P.meadow.z - pier.zEnd);
  ok('the manatee meadow is "off the end of the pier": to seaward of the pier head and within sixty metres of it', /off the end of the pier/.test(P.meadow.text) && P.meadow.z > pier.zEnd && d < 60, { fromThePierEndM: r1(d), seawardM: r1(P.meadow.z - pier.zEnd) });
}
if (P.moorings) ok('the mooring field is "east of the pier" and in its shelter: 20 to 70 m east of it, level with the pier head', /east of the pier/.test(P.moorings.silhouette ?? '') && P.moorings.x - pier.x > 20 && P.moorings.x - pier.x < 70 && Math.abs(P.moorings.z - pier.zEnd) < 25, { eastM: r1(P.moorings.x - pier.x) });
// (the wreck garden's soldier is drawn in the stone head's weathered stone with weed on it, three times life, on his back:
// pale, the colour of the sand, never white in a picture: bay08b-A19b-views-extra-01, both worlds and by moonlight)
if (P.garden) ok('the wreck garden\'s figure is called what he looks like (pale stone, on his back in the seagrass), not white', /pale stone figure on his back in the seagrass/.test(P.garden.silhouette ?? '') && !/white/i.test(lines(P.garden).join(' ')), { silhouette: P.garden.silhouette });
if (P.head && S.roof) ok('the stone head is "west of the colonnade"', /west of the colonnade/.test(P.head.silhouette ?? '') && P.head.x < S.roof.x - 5, { westM: r1(S.roof.x - P.head.x) });
if (P.buoy) {
  const bx = P.buoy.x - dock.x, bz = P.buoy.z - dock.z;
  const eastOfSouthDeg = Math.atan2(bx, bz) * 180 / Math.PI;
  ok('the far buoy is "far out to seaward, a little east of the bay": 400 m or more from the pier, 0 to 25 degrees east of south', /far out to seaward, a little east of the bay/.test(P.buoy.silhouette ?? '') && Math.hypot(bx, bz) > 400 && eastOfSouthDeg > 0 && eastOfSouthDeg < 25, { fromThePierM: r1(Math.hypot(bx, bz)), eastOfSouthDeg: r1(eastOfSouthDeg) });
  // (the lighthouse is promised in sight from it wherever a lighthouse is in the build: the offline world of the Moanara
  // Isles places none, the page does, and the page's own map says `buoy.lamp`)
  if (lamp) ok('…and the lighthouse is in sight from it, as its lines say', S.buoy && S.buoy.lamp === true, { lamp: S.buoy ? S.buoy.lamp : null });
}
if (P.stack && S.stack) {
  ok('the sea stack\'s place is the water at its foot on the bay\'s side, and the line that ends an outing there faces the rock', Math.hypot(P.stack.x - S.stack.x, P.stack.z - S.stack.z) > 10 && Math.hypot(P.stack.x - S.stack.x, P.stack.z - S.stack.z) < 22 && Math.abs(Math.atan2(S.stack.x - P.stack.x, S.stack.z - P.stack.z) - P.stack.finish!.face) < 0.6, { offM: r1(Math.hypot(P.stack.x - S.stack.x, P.stack.z - S.stack.z)), faceRad: r1(P.stack.finish!.face), toTheRockRad: r1(Math.atan2(S.stack.x - P.stack.x, S.stack.z - P.stack.z)) });
}

// ---- the five ending views: what has to be in the picture, and from where (for the camera's rise at an ending)
{
  const fins = places.filter((p) => p.finish);
  ok('each of the five ending views says whether its subject is over the water or under it, how high the eye must be and how far up it must look', fins.length === 5 && fins.every((p) => !!p.finish!.look && (p.finish!.look!.from === 'above' ? p.finish!.look!.eyeM >= 1.5 : p.finish!.look!.eyeM < 0) && p.finish!.look!.why.length > 20), fins.map((p) => [p.id, p.finish!.look ? `${p.finish!.look.from} ${p.finish!.look.eyeM} m, ${p.finish!.look.upDeg} deg` : 'NONE']));
  ok('the two views of things under the water (the seagrass and the manatees; the light going down into the bowl) are looked at from under it', P.meadow?.finish?.look?.from === 'under' && P.bowl?.finish?.look?.from === 'under' && P.stack?.finish?.look?.from === 'above' && P.buoy?.finish?.look?.from === 'above' && P.moorings?.finish?.look?.from === 'above');
  if (P.stack && S.stack) {
    const L = P.stack.finish!.look!, dist = Math.hypot(P.stack.x - S.stack.x, P.stack.z - S.stack.z);
    const topDeg = Math.atan2(S.stack.top - L.eyeM, dist) * 180 / Math.PI;
    // (the game's lens is 55 degrees top to bottom, read in the page 2026-12-25: 27.5 above the way it looks)
    ok('at the sea stack the eye looks up far enough to hold the top of the rock in the game\'s 55-degree lens, and the water at its foot too', topDeg <= L.upDeg + 27.5 && L.upDeg - 27.5 < -3, { topOfTheRockDeg: r1(topDeg), looksUpDeg: L.upDeg, topEdgeOfTheLensDeg: L.upDeg + 27.5 });
  }
  if (P.buoy && lamp) {
    const want = Math.atan2(lamp.x - P.buoy.x, lamp.z - P.buoy.z), off = Math.abs(Math.atan2(Math.sin(P.buoy.finish!.face - want), Math.cos(P.buoy.finish!.face - want))) * 180 / Math.PI;
    ok('"At the far buoy, looking home at the light": the way to face is at the lighthouse\'s lantern', off < 2, { offDeg: r1(off), eastOfNorthDeg: r1(Math.atan2(lamp.x - P.buoy.x, -(lamp.z - P.buoy.z)) * 180 / Math.PI) });
  } else if (P.buoy) ok('with no lighthouse in this world the far buoy\'s view faces up the bay (north), as it did', Math.abs(P.buoy.finish!.face - Math.PI) < 1e-9);
}
done();
