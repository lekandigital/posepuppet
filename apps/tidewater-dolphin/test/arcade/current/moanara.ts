// The director's bay in the Moanara Isles: the two-island world built on branch
// bodyarcade-tidewater-archipelago (2026-12-09), which becomes the default world when that branch is
// merged. Its home cove lies on the original bay. These checks lay the same anchors, lines and
// routes over that world's depths (fixtures/bay-depth-moanara-8m.json, made from the branch's own
// terrain by fixtures/_make-moanara-fixture.mjs) before the merge, so that nothing has to be found
// out afterwards. Not a substitute for swimming it: see docs/arcade/02-current.md.
//   npx tsx test/arcade/current/moanara.ts
import { ok, done } from '../_t';
import { ANCHORS, MOANARA_ANCHORS, Bay, anchorsFor, dist, finishesFor, layRoute, lineLength, pointAlong, worldOf, type Pt } from '../../../src/arcade/director/bay';
import { compose, type Length } from '../../../src/arcade/director/compose';
import { mulberry32 } from '../../../src/arcade/kernel/clock';
import { DOLPHIN_EVENTS, LIGHTHOUSE, bayWater, datesOf, moanaraNote, moanaraWater, needsOf, standOffLegs } from './fixtures/_h';

const old = bayWater(), sea = moanaraWater();
const LIGHT: Pt = { x: 378, z: 30 }; // where the lighthouse stands in the Moanara Isles (DECISIONS.md, 2026-12-09)
const SPAWN: Pt = { x: 0, z: 66 };

// ------------------------------------------------------------------ the fixture, and which world is which
{
  const n = moanaraNote();
  ok('the way the Moanara depths were reckoned reproduces the recorded original bay in at least 99.5 % of cells, with depths within a few centimetres on average', n.agreement.percent >= 99.5 && n.agreement.meanDepthDifferenceM < 0.1 && n.agreement.waterOnlyInGame === 0, n.agreement);
  ok('the world is told by the size of its terrain: 2048 m is the original island, 8192 m the Moanara Isles, and nothing known is the original', worldOf(2048) === 'original' && worldOf(8192) === 'moanara' && worldOf(undefined) === 'original' && worldOf(null) === 'original');
  ok('each world has its anchors; the Moanara set is the original twenty with only the point moved', anchorsFor('original') === ANCHORS && anchorsFor('moanara') === MOANARA_ANCHORS && MOANARA_ANCHORS.length === ANCHORS.length && ANCHORS.every((a) => { const m = MOANARA_ANCHORS.find((b) => b.id === a.id); return !!m && (a.id === 'point' ? m.x !== a.x : m.x === a.x && m.z === a.z); }));
}

// ------------------------------------------------------------------ the original twenty, in the new water
{
  const rows = ANCHORS.map((a) => ({ id: a.id, was: old.depthAt(a.x, a.z), is: sea.depthAt(a.x, a.z), wet: sea.inWater(a.x, a.z) }));
  ok('all twenty original anchors are swimmable water in the Moanara Isles too (a build that mistook its world would still lay a current)', rows.every((r) => r.wet && r.is >= 2.6), rows.filter((r) => !r.wet || r.is < 2.6));
  const inner = rows.filter((r) => ['home', 'beach', 'shallows', 'pier', 'mid', 'westshelf', 'basin', 'wall', 'eastshelf'].includes(r.id));
  ok('the inner nine are within 2 m of the depth they had; none of the twenty is shallower by more than a metre and a half', inner.every((r) => Math.abs(r.is - r.was) <= 2) && rows.every((r) => r.is > r.was - 1.5), rows.map((r) => `${r.id} ${r.was}>${r.is}`));
  const legacyBay = new Bay(old), sameAnchors = new Bay(sea);
  const lost: string[] = [], gained: string[] = [];
  for (const a of ANCHORS) for (const b of ANCHORS) {
    if (a.id >= b.id) continue;
    const was = legacyBay.neighbours(a.id).some((n) => n.id === b.id), is = sameAnchors.neighbours(a.id).some((n) => n.id === b.id);
    if (was && !is) lost.push(`${a.id}-${b.id}`); else if (!was && is) gained.push(`${a.id}-${b.id}`);
  }
  ok('every clear line between original anchors is still clear water there', lost.length === 0, { lost, gained });
}

// ------------------------------------------------------------------ the Moanara bay
const bay = new Bay(sea, [], anchorsFor('moanara'));
const clearLine = (pts: Pt[], minDepth?: number): boolean => { for (let i = 1; i < pts.length; i++) if (!bay.clear(pts[i - 1], pts[i], minDepth)) return false; return true; };
{
  ok('all twenty anchors of the Moanara set are kept: in water, at least 2.6 m deep', bay.anchors.length === 20, MOANARA_ANCHORS.filter((a) => !bay.byId(a.id)).map((a) => a.id));
  let unreachable = 0, lonely: string[] = [];
  for (const a of bay.anchors) { if (bay.neighbours(a.id).length < 2) lonely.push(a.id); for (const b of bay.anchors) if (!Number.isFinite(bay.graphDist(a.id, b.id))) unreachable++; }
  ok('every one can be reached from every other, and none hangs by a single line', unreachable === 0 && lonely.length === 0, { unreachable, lonely });
  const p = bay.byId('point')!, was = ANCHORS.find((a) => a.id === 'point')!;
  ok('the lighthouse point is nearer the light again: ten metres of water or more, about 270 m from the lighthouse, where the old place is 360 m from it', p.depth >= 10 && dist(p, LIGHT) < 280 && dist(was, LIGHT) > 350, { depth: p.depth, toLight: Math.round(dist(p, LIGHT)), oldPlace: Math.round(dist(was, LIGHT)) });
  ok('it is joined to the bay by clear lines to the east head and to the water under the old point', bay.neighbours('point').some((n) => n.id === 'eastmouth') && bay.neighbours('point').some((n) => n.id === 'outereast'), bay.neighbours('point').map((n) => n.id));
  ok('it is still a finishing place for the early and the late hours, with its line', !!p.finish && finishesFor(bay, 9).some((a) => a.id === 'point') && finishesFor(bay, 20).some((a) => a.id === 'point') && /lighthouse/.test(p.finish.line));
  // the monthly run: the same list of places, a longer way
  const course = needsOf('lighthouse-run', 120).via!.map((id) => bay.byId(id)!);
  const pts = course.map((a) => ({ x: a.x, z: a.z }));
  ok('the lighthouse run\'s course (pier head, basin, east deep, east head, point) is clear water at three metres all the way, and as long as it was (331 m) to within ten metres', course.every(Boolean) && clearLine(pts, 3) && Math.abs(lineLength(pts) - 331) < 10, Math.round(lineLength(pts)));
}

// ------------------------------------------------------------------ whole routes over the new water: a month of winter, a month of summer
{
  const bad: Record<string, string[]> = { legs: [], unclear: [], join: [], gate: [], depth: [], course: [], notes: [] };
  const lens: Record<Length, number[]> = { dip: [], swim: [], voyage: [] };
  const finishes = new Set<string>();
  let routes = 0, courses = 0;
  for (const date of datesOf(2027, [0, 6])) for (const length of ['dip', 'swim', 'voyage'] as Length[]) {
    const plan = compose({ date, length, mood: 'steady', events: DOLPHIN_EVENTS, allOut: true });
    const r = layRoute(bay, { plan, start: SPAWN, hour: 16.4, rnd: mulberry32((plan.seed ^ 0x5bd1e995) >>> 0), needs: needsOf });
    routes++;
    const tag = `${date} ${length}`;
    if (r.legs.length !== plan.segments.length) { bad.legs.push(tag); continue; }
    r.legs.forEach((leg, i) => {
      const seg = plan.segments[i];
      const need = seg.kind === 'event' ? needsOf(seg.event!.id, seg.seconds) : {};
      if (leg.length > 0.01 && !clearLine(leg.pts)) bad.unclear.push(`${tag} leg ${i} (${seg.kind})`);
      if (i > 0) { const prev = r.legs[i - 1]; if (dist(prev.pts[prev.pts.length - 1], leg.pts[0]) > 1) bad.join.push(`${tag} leg ${i}`); }
      if (seg.kind !== 'event') return;
      if (!leg.gate) { bad.gate.push(`${tag} ${seg.event!.id}`); return; }
      if (need.depth !== undefined && sea.depthAt(leg.gate.x, leg.gate.z) < need.depth) bad.depth.push(`${tag} ${seg.event!.id}: ${sea.depthAt(leg.gate.x, leg.gate.z)} m at the gate, needs ${need.depth}`);
      if ((need.room ?? 0) > 0) {
        courses++;
        if (!leg.course || Math.abs(leg.length - need.room!) > 1) bad.course.push(`${tag} ${seg.event!.id}: ${Math.round(leg.length)} m for ${Math.round(need.room!)}`);
        else for (let q = 0; q <= leg.length; q += 2) { const at = pointAlong(leg.pts, q); if (!sea.inWater(at.x, at.z) || sea.depthAt(at.x, at.z) < (need.depth ?? 2.6) - 0.5) { bad.depth.push(`${tag} ${seg.event!.id}: ${sea.depthAt(at.x, at.z)} m on its course`); break; } }
      }
    });
    lens[length].push(r.legs.reduce((s, l) => s + l.length, 0));
    finishes.add(r.legs[r.legs.length - 1].to);
    if (r.notes.length) bad.notes.push(`${tag}: ${r.notes.join(' | ')}`);
  }
  const stats = (xs: number[]) => { const s = [...xs].sort((a, b) => a - b); return { min: Math.round(s[0]), median: Math.round(s[Math.floor(s.length / 2)]), max: Math.round(s[s.length - 1]) }; };
  ok(`a route is laid for every outing over the Moanara water (${routes} routes: January and July 2027, three lengths), a leg for every segment`, routes === 186 && bad.legs.length === 0, bad.legs.slice(0, 3));
  ok('every stretch of every leg is clear water there, and each leg starts where the one before ended', bad.unclear.length === 0 && bad.join.length === 0, { unclear: bad.unclear.slice(0, 3), join: bad.join.slice(0, 3) });
  ok('every event has its gate in water as deep as it asks, and a course of the length it asked for, nowhere half a metre shallower', bad.gate.length === 0 && bad.depth.length === 0 && bad.course.length === 0, { gate: bad.gate.slice(0, 3), depth: bad.depth.slice(0, 3), course: bad.course.slice(0, 3), courses });
  ok('the new water gave every event what it asked: nothing to note', bad.notes.length === 0, bad.notes.slice(0, 3));
  ok('routes are of the lengths an outing can cover: dip 0.4 to 1.2 km, swim 1 to 2.6 km, voyage 1.8 to 4.6 km', Math.min(...lens.dip) > 400 && Math.max(...lens.dip) < 1200 && Math.min(...lens.swim) > 1000 && Math.max(...lens.swim) < 2600 && Math.min(...lens.voyage) > 1800 && Math.max(...lens.voyage) < 4600, { dip: stats(lens.dip), swim: stats(lens.swim), voyage: stats(lens.voyage) });
  ok('and they end in more than one place', finishes.size >= 2, [...finishes]);
  // the monthly run laid as part of an outing
  const plan = compose({ date: '2027-03-06', length: 'swim', mood: 'steady', events: [...DOLPHIN_EVENTS, LIGHTHOUSE], allOut: true, monthly: 'lighthouse-run' });
  const r = layRoute(bay, { plan, start: SPAWN, hour: 10, rnd: mulberry32(plan.seed), needs: needsOf });
  const i = plan.segments.findIndex((s) => s.event && s.event.id === 'lighthouse-run');
  ok('an outing with the monthly lighthouse run in it lays the run out to the new point, with nothing to note', i > 0 && !!r.legs[i] && r.legs[i].to === 'point' && clearLine(r.legs[i].pts, 3) && r.notes.length === 0, { to: r.legs[i]?.to, length: Math.round(r.legs[i]?.length ?? 0), notes: r.notes });
}

// ------------------------------------------------------------------ a craft's gate, standing off from her berth (the float is where it was)
{
  const r = standOffLegs(bay, sea, 70);
  ok('in the Moanara Isles too a craft\'s gate stands seventy metres from her berth, at the start of a 170 m course in water, facing down it', r.n === 12 && Object.values(r.bad).every((v) => v === 0) && r.notes.length === 0 && r.least.fromBerth >= 68, { ...r.bad, ...r.least, notes: r.notes });
  ok('and is ahead of a boat at her berth and of one rounding the float\'s end', r.least.berthBehind >= 40 && r.least.endBehind >= 20, r.least);
}

done();
