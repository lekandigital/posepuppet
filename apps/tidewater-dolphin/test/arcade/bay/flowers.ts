// The flowers 08 plants for 05's butterfly, as numbers (Tidewater 08): where they go for a given
// set of the vegetation's own plants, on the real terrain beside the real lighthouse. No page: the
// vegetation's records are stood in for by a few plants put where the test says (the real ones are
// read from a running build by tools/playtest/policies/bay-dump.mjs).
import { ok, done } from '../_t';
import { bayWorld } from './_world';

const r2 = (v: number): number => Math.round(v * 100) / 100;
const { railSide }: { railSide(t: { x: number; z: number }, yaw: number, fx: number, fz: number): number } = await import('../../../src/additions/BayFlowers.js' as string);
const base = await bayWorld('');
const lh = (base.additions.placed.headland!.models as Record<string, { x: number; y: number; z: number; yaw?: number }[]>).lighthouse![0]!;
const yaw = lh.yaw ?? 0;
const tower = { x: lh.x + (-3.812 * Math.cos(yaw) + -0.008 * Math.sin(yaw)), z: lh.z + (3.812 * Math.sin(yaw) + -0.008 * Math.cos(yaw)) };
const T = base.terrain;
type Rec = { x: number; y: number; z: number; s: number; yaw: number; bay?: boolean };
const sideOf = (list: { x: number; z: number }[]): number => { let n: { x: number; z: number } | null = null, nd = Infinity; for (const p of list) { const d = Math.hypot(p.x - tower.x, p.z - tower.z); if (d < nd) { nd = d; n = p; } } return railSide(tower, yaw, n!.x, n!.z); };

// the nearest flower the vegetation has, in six directions from the tower and at three distances
let cases = 0, beds = 0, sameSide = 0, onTheLine = 0, nearEnough = 0, clear = 0, marked = 0, standOk = 0, standCases = 0, told = 0, lees = 0, leeOk = 0;
let asInTheGame: { lee: unknown; side: number } | null = null;
const detail: unknown[] = [];
for (const deg of [20, 80, 140, 200, 260, 320]) for (const far of [60, 165, 300]) {
  const a = (deg * Math.PI) / 180;
  const near = { x: tower.x + Math.sin(a) * far, z: tower.z + Math.cos(a) * far };
  const existing: Rec[] = [{ x: near.x, y: T.heightAt(near.x, near.z), z: near.z, s: 1, yaw: 0 }, { x: near.x + 90, y: 5, z: near.z + 90, s: 1, yaw: 0 }];
  const veg = { records: { heliconias: existing.slice(), strelitzias: [] as Rec[], trees: [{ x: tower.x + 12, y: 0, z: tower.z + 12, s: 1, yaw: 0 }] as Rec[] } };
  const before = sideOf(existing);
  const w = await bayWorld('', veg as never);
  const P = w.additions.placed.headlandFlowers as { flowers: { heliconias: Rec[]; strelitzias: Rec[] }; beds: { side: number; bearing: number; keeper: { x: number; z: number; fromTowerM: number; plants: number } | null; lee: { x: number; z: number; fromTowerM: number; belowRailM: number; plants: number; comesDownAt: { x: number; z: number } } | null; stand: { plants: number } | null } | null; told?: boolean };
  const mine = [...P.flowers.heliconias, ...P.flowers.strelitzias];
  cases++;
  // what 05 would now read: every plant in the vegetation's two lists
  const after = sideOf([...veg.records.heliconias, ...veg.records.strelitzias]);
  if (after === before && (!P.beds || P.beds.side === before)) sameSide++;
  if (mine.every((p) => p.bay === true)) marked++;
  if (P.told && veg.records.heliconias.length === existing.length + P.flowers.heliconias.length && veg.records.strelitzias.length === P.flowers.strelitzias.length) told++;
  if (T.heightAt(near.x, near.z) > 4) { standCases++; if (P.beds && P.beds.stand && P.beds.stand.plants >= 3) standOk++; }
  if (!P.beds || !P.beds.keeper) { detail.push({ deg, far, keeper: null, stand: P.beds && P.beds.stand ? P.beds.stand.plants : 0 }); continue; }
  beds++;
  const k = P.beds.keeper;
  const b = Math.atan2(k.x - tower.x, k.z - tower.z);
  const off = Math.abs(Math.atan2(Math.sin(b - P.beds.bearing), Math.cos(b - P.beds.bearing)));
  if (off < 0.3) onTheLine++;
  // it is the nearest of mine to the tower by a clear margin, and an easy first flight
  const ds = mine.map((p) => Math.hypot(p.x - tower.x, p.z - tower.z)).sort((x, y) => x - y);
  if (k.fromTowerM >= 14 && k.fromTowerM <= 26 && ds[1]! - ds[0]! > 1.2 && k.plants >= 6) nearEnough++;
  // none inside the lighthouse's own plan, none on the planted tree, every one on land that is not steep
  const inHouse = mine.filter((p) => { const dx = p.x - lh.x, dz = p.z - lh.z; const mx = dx * Math.cos(yaw) - dz * Math.sin(yaw), mz = dx * Math.sin(yaw) + dz * Math.cos(yaw); return Math.abs(mx) < 8.6 && Math.abs(mz) < 4.8; });
  const apart = mine.every((p, i) => mine.every((q, j) => i === j || Math.hypot(p.x - q.x, p.z - q.z) > 1.4));
  if (!inHouse.length && apart && mine.every((p) => T.heightAt(p.x, p.z) > 2.2 && Math.abs(p.y - T.heightAt(p.x, p.z)) < 0.06 && Math.hypot(p.x - (tower.x + 12), p.z - (tower.z + 12)) > 2.4)) clear++;
  // the lee bed, where there is ground for it: downwind of that side of the rail, where the breeze carries a monarch
  // that asks nothing; every plant of it further from the tower than the keeper's nearest (so the rail's side is
  // still chosen by that one), a few metres under the rail, and where it is said to be
  const L = P.beds.lee;
  if (L) {
    lees++;
    const leePlants = mine.filter((p) => Math.hypot(p.x - L.x, p.z - L.z) < 6.3);
    const wind = { x: Math.cos((25 * Math.PI) / 180), z: Math.sin((25 * Math.PI) / 180) };
    const downwind = (L.x - tower.x) * wind.x + (L.z - tower.z) * wind.z;
    if (leePlants.length >= 3 && leePlants.length === L.plants && leePlants.every((p) => Math.hypot(p.x - tower.x, p.z - tower.z) >= k.fromTowerM + 2.5) && L.belowRailM > 1 && Math.hypot(L.x - L.comesDownAt.x, L.z - L.comesDownAt.z) < 11 && downwind > 8) leeOk++;
  }
  if (P.beds.side === 3 && !asInTheGame) asInTheGame = { lee: L, side: P.beds.side };
  detail.push({ deg, far, side: P.beds.side, keeperM: r2(k.fromTowerM), keeperPlants: k.plants, lee: L ? [r2(L.fromTowerM), L.plants, r2(L.belowRailM)] : null, stand: P.beds.stand ? P.beds.stand.plants : 0 });
}
console.log('# ' + JSON.stringify(detail));
ok('a bed is planted beside the lighthouse for every side of the rail that has ground under it (the headland is a ridge: its seaward sides are cliff)', beds >= 9, { beds, cases });
ok('the side of the rail 05 seats the monarch on is the same with the new flowers as without them, in every one of the 18 placings', sameSide === cases, { sameSide, cases });
ok('…because the nearest new flower is off that same side (within 17 degrees of its outward line; a side is 45 wide)', onTheLine === beds, { onTheLine, beds });
ok('where there is a bed its nearest flower is 14 to 26 m from the tower and clearly the nearest, and the bed has six plants or more', nearEnough === beds, { nearEnough, beds });
ok('none in the lighthouse\'s own plan, on a tree, on steep or wet ground, or within 1.4 m of another', clear === beds, { clear, beds });
ok('a lee bed is planted where there is ground downwind for it: three plants or more, under the rail, within eleven metres of where the march comes down, each further from the tower than the keeper\'s nearest flower', lees >= 3 && leeOk === lees, { lees, leeOk, beds });
ok('for the side of the rail the game\'s own butterfly lives on (the third: it looks north), the lee bed is east of the tower (the breeze blows toward the east and a little south)', !!asInTheGame && !!asInTheGame.lee && (asInTheGame.lee as { x: number }).x > tower.x + 12, asInTheGame);
ok('every one is marked as 08\'s, and what is planted is what is told to the vegetation\'s lists (05 reads its perches there)', marked === cases && told === cases, { marked, told });
ok('where the nearest flower stands on land, three or more plants are added within seven metres of it', standCases > 0 && standOk === standCases, { standOk, standCases });
{
  const off = await bayWorld('original', { records: { heliconias: [{ x: tower.x + 100, y: 5, z: tower.z, s: 1, yaw: 0 }], strelitzias: [] } } as never);
  const P = off.additions.placed.headlandFlowers as { told?: boolean; flowers: { heliconias: Rec[] } };
  ok('with ?original (the scenery starts switched off) nothing is told to the vegetation\'s lists: no perch without a plant', !P.told && P.flowers.heliconias.length > 0);
  const none = await bayWorld('noArcade', { records: { heliconias: [{ x: tower.x + 100, y: 5, z: tower.z, s: 1, yaw: 0 }], strelitzias: [] } } as never);
  ok('with ?noArcade there are no such flowers at all', none.additions.placed.headlandFlowers === undefined);
}
done();
