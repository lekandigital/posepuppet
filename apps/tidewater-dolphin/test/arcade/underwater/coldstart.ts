// Cold start (Tidewater 19, 2026-12-22): the ruins' solid volumes are built a little a frame after the page starts.
// Until a structure's volume is there, its category's max-height field answers for it as ground: solid, never passed
// through, but a block (a doorway shut, nothing to swim under). What matters at a cold start is that a structure is
// whole before the dolphin is at it.
//   - the hand-over: each structure's volume takes over the moment it is built; the field goes on answering only
//     where a structure that is not built yet stands. At every stage of building: no stone unmet, no block left
//     where the stone is whole;
//   - the order: the structure nearest the swimmer first;
//   - the pace: a share of the frame's own time, more before the player has the dolphin, more while unbuilt stone is near.
// The clock here is the work itself: slices of building (400 triangles each) at a fixed cost apiece, so every figure
// is repeatable. Two costs: 1.74 ms a slice (measured in node on the Mac, 877 ms for this bay's 504 slices) and
// 7.45 ms (the slowest page measured: 3,753 ms on the box under load, 2026-12-21, thirty frames a second).
import { ok, done } from '../_t';
import { buildWorld } from './_world';
import { SolidBuilder, buildBudgetMs, BUILD, type AdditionsLike } from '../../../src/arcade/underwater/build';

const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 999);
const w = await buildWorld();
console.log(`# world: ${w.name}`);
const isSolid = (id: string): boolean => w.solidIds.has(id);
/** a builder whose clock is its own work: `msPerSlice` a slice */
const mk = (msPerSlice = 1): SolidBuilder => { let b: SolidBuilder | null = null; b = new SolidBuilder(w.additions as unknown as AdditionsLike, w.terrain, w.reef, isSolid, undefined, () => (b ? b.slices : 0) * msPerSlice); return b; };
const P = w.additions.placed;
const temple = P.drownedTemple!.temple!, hull = P.wreck!.hull!;
const col = P.drownedTemple!.columns![0]! as number[];
const n = { x: 0, y: 0, z: 0 };

const full = mk(); full.step(Infinity); full.syncEnabled();
console.log(`# ${full.total} structures, ${full.slices} slices of building`);

// ---- the order
{
  const first = (x?: number, z?: number): string => { const b = mk(); if (x !== undefined) b.focus(x, z!); while (b.built === 0) b.step(1); return b.set.grids[0]!.id; };
  const atWreck = first(hull.x, hull.z), atTemple = first(temple.x, temple.z), atColumn = first(col[0]!, col[1]!), nobody = first();
  ok('the swimmer at the wreck: the wreck\'s volume is built first; at the temple: the temple\'s; at a column of the colonnade: that column\'s; nobody told: the temple\'s category first (the fixed order)', /^wreck\//.test(atWreck) && /temple#/.test(atTemple) && /column#/.test(atColumn) && /^drownedTemple\//.test(nobody), { atWreck, atTemple, atColumn, nobody });
  const b = mk(); b.focus(col[0]!, col[1]!);
  const before = b.nearestUnbuiltM(col[0]!, col[1]!);
  while (b.built < 3) b.step(1);
  ok('how far the nearest structure with no volume is, is known: 0 at an unbuilt column, metres once it and its neighbours are built, Infinity when all are', before === 0 && b.nearestUnbuiltM(col[0]!, col[1]!) > 1 && full.nearestUnbuiltM(col[0]!, col[1]!) === Infinity, { before, afterThree: r2(b.nearestUnbuiltM(col[0]!, col[1]!)) });
}
// ---- the hand-over, a structure at a time
{
  const b = mk(); b.focus(col[0]!, col[1]!); b.syncEnabled();
  const bare = w.bareGround(col[0]!, col[1]!), tBare = w.bareGround(temple.x, temple.z);
  const top = b.ground(col[0]!, col[1]!);
  const before = { ground: top, stone: b.set.sample(col[0]!, bare + 2.5, col[1]!, n) };
  while (b.built < 1) b.step(1);
  const after = { ground: b.ground(col[0]!, col[1]!), stone: b.set.sample(col[0]!, bare + 2.5, col[1]!, n), templeGround: b.ground(temple.x, temple.z), categoryDone: b.done.has('drownedTemple') };
  ok('at a column before its volume is built: the ground there is its top (the field) and no volume answers; the moment it is built: the ground is the bed and the column is a volume, while the temple (not built yet, same category) is still its field', before.ground > bare + 3 && !(before.stone < 0) && Math.abs(after.ground - bare) < 0.01 && after.stone < 0 && after.templeGround > tBare + 4 && !after.categoryDone, { bedY: r2(bare), groundBeforeY: r2(before.ground), groundAfterY: r2(after.ground), stoneAfterM: r2(after.stone), templeGroundY: r2(after.templeGround), templeBedY: r2(tBare) });
}
// ---- at every stage of building: no stone unmet, and no block left where the stone is whole
{
  // every point of a lattice over the ruins that is inside stone when all is built, and every plan point of it
  const stone: number[] = [], plan: number[] = [];
  let x0 = Infinity, z0 = Infinity, x1 = -Infinity, z1 = -Infinity;
  for (const g of full.set.grids) { x0 = Math.min(x0, g.ox); z0 = Math.min(z0, g.oz); x1 = Math.max(x1, g.ox + (g.nx - 1) * g.cell); z1 = Math.max(z1, g.oz + (g.nz - 1) * g.cell); }
  for (let x = x0; x <= x1; x += 0.4) for (let z = z0; z <= z1; z += 0.4) {
    const bed = w.bareGround(x, z);
    plan.push(x, z);
    for (let y = bed + 0.2; y < bed + 9; y += 0.4) if (full.set.sample(x, y, z, n) < 0) stone.push(x, y, z);
  }
  let unmet = 0, both = 0, blocks = 0, stages = 0, sawPartial = 0, proud = 0, proudM = 0;
  const check = (b: SolidBuilder): void => {
    stages++;
    for (let i = 0; i < stone.length; i += 3) {
      const x = stone[i]!, y = stone[i + 1]!, z = stone[i + 2]!;
      const inVolume = b.set.sample(x, y, z, n) < 0, underGround = y < b.ground(x, z);
      // (a point of stone above its structure's field while that structure is not built: the field is the lower of
      // the two there. That is the stand-in's own fidelity, the same before today, and is counted apart.)
      if (!inVolume && !underGround) { if (b.nearestUnbuiltM(x, z) === 0) { proud++; proudM = Math.max(proudM, y - b.ground(x, z)); } else unmet++; }
    }
    for (let i = 0; i < plan.length; i += 2) {
      const x = plan[i]!, z = plan[i + 1]!;
      const g = b.ground(x, z), bed = w.bareGround(x, z);
      if (g > bed + 1e-6) { if (b.nearestUnbuiltM(x, z) > 0) blocks++; else sawPartial++; }
    }
  };
  for (const at of [[col[0]!, col[1]!], [hull.x, hull.z], [NaN, NaN]] as number[][]) {
    const b = mk(); if (at[0] === at[0]) b.focus(at[0]!, at[1]!); b.syncEnabled();
    check(b);
    let nextAt = 1;
    while (!b.ready) { b.step(1); if (b.built >= nextAt) { check(b); nextAt = b.built + (b.built < 6 ? 1 : 5); } }
    check(b);
    for (let i = 0; i < plan.length; i += 2) if (b.ground(plan[i]!, plan[i + 1]!) !== w.bareGround(plan[i]!, plan[i + 1]!)) both++;
  }
  ok(`at every stage of building (${stages} stages, three orders, ${stone.length / 3} points inside stone): no point of stone is unmet (each is in a built volume, or its structure is not built yet and the field stands in for it)`, unmet === 0 && stone.length > 3000 && stages > 30, { unmet, stonePoints: stone.length / 3, stages });
  // (The stand-in is the category's max-height field. A volume also counts as stone what water cannot reach: a notch
  // narrower than a body between two higher parts is stone in the volume and a dip in the field. On the original
  // island that is 0.15 m at the most; in Moanara the wreck lies so that one such notch is 1.4 m deep. The same before
  // today; it matters only to a body that is AT such a structure in the seconds before its volume is built.)
  ok('…and where a structure\'s volume is not built yet, its stand-in is as high as its stone at all but one check in a thousand (narrow notches the volume fills and the field does not)', proud < (stone.length / 3) * stages * 0.001, { pointsWhereTheFieldIsLower: proud, ofChecks: (stone.length / 3) * stages, byAtMostM: r2(proudM) });
  ok('…and nowhere is the field still a block once every structure that stands there is built; when all are built the ground is the bare bed everywhere', blocks === 0 && both === 0 && sawPartial > 1000, { blocksLeft: blocks, fieldStillGroundAtTheEnd: both, planPointsWhereTheFieldAnsweredOnTheWay: sawPartial });
}
// ---- the pace: a dolphin that has the page's start (0, 65) and leaves at once on the burst (9 m/s), straight for a ruin
{
  const start = { x: 0, z: 65 };
  const head = P.drownedTemple!.statueHead ?? { x: -9, z: 147 }, wall = P.drownedTemple!.ruin ?? { x: 19, z: 150 };
  const targets: Record<string, { x: number; z: number; cat: string }> = { column: { x: col[0]!, z: col[1]!, cat: 'drownedTemple' }, head: { x: (head as { x: number }).x, z: (head as { z: number }).z, cat: 'drownedTemple' }, wall: { x: (wall as { x: number }).x, z: (wall as { z: number }).z, cat: 'drownedTemple' }, temple: { x: temple.x, z: temple.z, cat: 'drownedTemple' }, wreck: { x: hull.x, z: hull.z, cat: 'wreck' } };
  const race = (to: { x: number; z: number; cat: string }, fps: number, msPerSlice: number, rule: 'new' | 'old'): { wholeS: number; arriveS: number; nearestM: number; worstFrameMs: number; allS: number } => {
    const b = mk(msPerSlice);
    const dist = Math.hypot(to.x - start.x, to.z - start.z), frame = 1 / fps;
    // the old rule: fixed order, 3 ms a frame, a structure in use only when its whole category is built
    let t = 0, wholeS = -1, nearest = Infinity, worst = 0;
    for (let i = 0; i < 60 * 300 && (!b.ready || t < dist / 9 + 1); i++) {
      const gone = Math.min(dist, 9 * t), x = start.x + ((to.x - start.x) * gone) / dist, z = start.z + ((to.z - start.z) * gone) / dist;
      const s0 = b.slices;
      if (!b.ready) { if (rule === 'new') { b.focus(x, z); b.step(buildBudgetMs({ frameMs: frame * 1000, controlled: true, nearM: b.nearestUnbuiltM(x, z) })); } else b.step(3); }
      worst = Math.max(worst, (b.slices - s0) * msPerSlice);
      t += frame;
      const whole = rule === 'new' ? b.nearestUnbuiltM(to.x, to.z) > 0 : b.done.has(to.cat);
      if (wholeS < 0 && whole) wholeS = t;
      // how near the dolphin came to stone that was still a block
      if (rule === 'new') nearest = Math.min(nearest, b.nearestUnbuiltM(x, z));
      else if (!whole) nearest = Math.min(nearest, Math.max(0, dist - gone - 3));
    }
    return { wholeS: r2(wholeS), arriveS: r2(dist / 9), nearestM: r2(nearest), worstFrameMs: r2(worst), allS: r2(t) };
  };
  const rows: Record<string, unknown> = {};
  let newOk = true, oldLate = 0, worstNew = 0, leastNew = Infinity;
  for (const [name, to] of Object.entries(targets)) for (const fps of [60, 30]) for (const ms of [1.74, 7.45]) {
    const a = race(to, fps, ms, 'new'), o = race(to, fps, ms, 'old');
    rows[`${name} ${fps}fps ${ms}ms`] = { newWholeS: a.wholeS, oldWholeS: o.wholeS, arriveS: a.arriveS, newNearestBlockM: a.nearestM, oldNearestBlockM: o.nearestM };
    if (!(a.wholeS >= 0 && a.wholeS < a.arriveS) || a.nearestM < BUILD.URGENT_M * 0.5) newOk = false;
    if (o.wholeS > o.arriveS) oldLate++;
    worstNew = Math.max(worstNew, a.worstFrameMs); leastNew = Math.min(leastNew, a.nearestM);
    console.log(`# to the ${name} at ${fps} fps, ${ms} ms a slice: arrives ${a.arriveS} s; whole after ${a.wholeS} s (the 12-21 rule ${o.wholeS} s); nearest it came to stone still a block ${a.nearestM} m (12-21 rule ${o.nearestM} m)`);
  }
  ok('a dolphin that leaves the start at once on the burst, straight for a column, the stone head, the wall, the temple or the wreck: each is whole before it is there, at sixty and thirty frames a second, at the Mac\'s cost and the loaded box\'s, and it never comes within 15 m of stone that is still a block', newOk, { nearestToABlockM: r2(leastNew) });
  ok('…by the rule of 2026-12-21 (a category at a time in a fixed order, 3 ms a frame) some of those were not whole on arrival at the loaded box\'s cost', oldLate >= 2, { notWholeOnArrival: oldLate, of: Object.keys(rows).length });
  ok(`…and no frame gives building more than the urgent ${BUILD.URGENT_MS} ms and one slice`, worstNew <= BUILD.URGENT_MS + 7.45 + 1e-6, { worstFrameMs: r2(worstNew) });
  ok('the pace: before the player has the dolphin 8 ms a frame; with unbuilt stone within 30 m 12 ms; else a fifth of the frame (3.3 ms at sixty, 6.7 at thirty)', buildBudgetMs({ frameMs: 16.7, controlled: false, nearM: 999 }) === 8 && buildBudgetMs({ frameMs: 16.7, controlled: true, nearM: 10 }) === 12 && Math.abs(buildBudgetMs({ frameMs: 16.667, controlled: true, nearM: 999 }) - 3.33) < 0.01 && Math.abs(buildBudgetMs({ frameMs: 33.333, controlled: true, nearM: 999 }) - 6.67) < 0.01);
}
done();
