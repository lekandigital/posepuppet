// Choosing an animal at the float (shared/choose.ts): a swimmer who comes in to an animal's spot is offered THAT animal,
// by the fleet's own rule (kernel/boarding.ts), with every moored craft where it lies. The spots of 2026-12-09 are
// kept here as the case that failed in play: the Pteranodon's was inside the S.6B's reach.
//   npx tsx test/arcade/bird/choose.ts
import { ok, done } from '../_t';
import { chooseCraft, scoreCraft, type BoardCandidate } from '../../../src/arcade/kernel/boarding';
import { chooseSpots, CHOOSE_REACH_M, SWIMMER_REACH_M } from '../../../src/arcade/craft/bird/shared/choose';

// the float and the berths as the running game reports them (state().arcade.berths, 2026-12-09 and 2026-12-20: the
// float's west end at x 14, its centre line at z -1.573; bows west). Reach and hull: Seaplane.js and RowingBoat.js.
const FLOAT = { xWest: 14, z: -1.5734 };
const W = -Math.PI / 2;
const moored = (swim: number): BoardCandidate[] => [
  { id: 's6b', x: 21, y: 0, z: 1.777 - 1.58, psi: W, span: 2.5, radius: 7 + swim },
  { id: 'mc72', x: 32.5, y: 0, z: 1.977 - 1.79, psi: W, span: 2.5, radius: 7 + swim },
  { id: 'm33', x: 44, y: 0, z: 3.377 - 3.17, psi: W, span: 1, radius: 7 + swim },
  { id: 'scull', x: 27, y: 0, z: -3.323, psi: W, span: 3, radius: 10 + swim },
  { id: 'rowboat', x: 41.5, y: 0, z: -3.773, psi: W, span: 1.8, radius: 10 + swim },
];
const animalsAt = (spots: Record<string, { x: number; z: number }>, psi: number): BoardCandidate[] =>
  Object.entries(spots).map(([id, p]) => ({ id, x: p.x, y: 0, z: p.z, psi, span: 0, radius: CHOOSE_REACH_M + SWIMMER_REACH_M }));

/** a swimmer comes straight in to `to` from 40 m off on `bearing`, a quarter of a metre at a step; what is on offer when
 *  they are `within` metres of it, and everything offered on the way */
function swimIn(cands: BoardCandidate[], to: { x: number; z: number }, bearing: number, within: number): { at: string | null; offered: string[] } {
  let prev: string | null = null, at: string | null = null;
  const offered: string[] = [];
  for (let d = 40; d >= 0; d -= 0.25) {
    const x = to.x + Math.sin(bearing) * d, z = to.z + Math.cos(bearing) * d;
    const c = chooseCraft({ x, y: 0, z, heading: bearing + Math.PI }, cands, prev);
    prev = c ? c.id : null;
    if (prev && offered[offered.length - 1] !== prev) offered.push(prev);
    if (d <= within && at === null) at = prev;
  }
  return { at, offered };
}

const spots = chooseSpots(FLOAT);
// from the sea: every bearing in the seaward half (east of north round to west of north; +z is out to sea), and along
// the float from the east; the animal standing any way round where it lives (its heading is what the rule takes for a hull)
const bearings = [-1.4, -1.0, -0.6, -0.2, 0, 0.2, 0.6, 1.0, 1.4];
const headings = [0, 0.8, 1.6, 2.4, 3.2, 4.0, 4.8, 5.6];
for (const id of ['pteranodon', 'butterfly']) {
  const wrong: unknown[] = [];
  let lostAgain = 0;
  for (const b of bearings) for (const h of headings) {
    const r = swimIn([...moored(SWIMMER_REACH_M), ...animalsAt(spots, h)], spots[id], b, 2.5);
    if (r.at !== id) wrong.push({ bearing: b, heading: h, ...r });
    if (r.offered.indexOf(id) !== r.offered.length - 1) lostAgain++;
  }
  ok(`a swimmer coming in to the ${id}'s spot from anywhere to seaward is offered the ${id} by the time they are 2.5 m from it`, wrong.length === 0, wrong.slice(0, 3));
  ok(`  and once it is offered the offer stays with it the rest of the way in (${bearings.length * headings.length} ways in; a craft passed earlier may have been offered first)`, lostAgain === 0, lostAgain);
}
{
  const a = spots.pteranodon, b = spots.butterfly, gap = Math.hypot(a.x - b.x, a.z - b.z);
  ok('the two spots are further apart than their two reaches: where a swimmer is chooses which animal', gap > 2 * (CHOOSE_REACH_M + SWIMMER_REACH_M), gap);
  const s6b = moored(SWIMMER_REACH_M)[0];
  const off = Math.hypot(a.x - (s6b.x - s6b.span), a.z - s6b.z);
  ok('the nearest moored craft (the S.6B, at the float\'s west end) cannot reach a swimmer at the Pteranodon\'s spot', off > s6b.radius + 1.5, { metres: Math.round(off * 10) / 10, itsReach: s6b.radius });
  ok('both are in water the dolphin can swim (seaward of the float, where the 2026-12-09 run sounded two metres and more)', a.z > FLOAT.z + 4 && b.z > a.z && a.x > 2 && a.x < FLOAT.xWest - 6, spots);
}
// ---- the height an animal is boarded at is its SPOT's (the water), not its own: it sits on a sea stack or a lighthouse's rail
{
  const swimmer = { x: spots.butterfly.x + 1, y: -1.2, z: spots.butterfly.z + 1, heading: 0 };
  const atSpot: BoardCandidate = { id: 'butterfly', x: spots.butterfly.x, y: 0, z: spots.butterfly.z, psi: 0, span: 0, radius: CHOOSE_REACH_M + SWIMMER_REACH_M };
  ok('a swimmer a metre and a half from the monarch\'s spot is in reach of it', scoreCraft(swimmer, atSpot).inReach);
  ok('  and would not be if the fleet took the monarch\'s own height, 35 m up on the rail (it did until 2026-12-20: neither animal was ever offered at the float; world/Fleet.js candidate(), kernel(request))', !scoreCraft(swimmer, { ...atSpot, y: 35.0 }).inReach && !scoreCraft(swimmer, { ...atSpot, y: 19.97 }).inReach);
}
// ---- the spots of 2026-12-09, as they failed
{
  const old = { pteranodon: { x: FLOAT.xWest - 2, z: FLOAT.z + 2 }, butterfly: { x: FLOAT.xWest - 7, z: FLOAT.z + 2 } };
  let lost = 0, n = 0;
  for (const b of bearings) for (const h of headings) { n++; const r = swimIn([...moored(SWIMMER_REACH_M), ...animalsAt(old, h)], old.pteranodon, b, 2.5); if (r.at !== 'pteranodon' || r.offered[0] !== 'pteranodon') lost++; }
  ok('the old spot beside the float\'s end: on most ways in a swimmer was offered a moored craft first or instead (why it was moved)', lost > n / 2, { lost, of: n });
}
done();
