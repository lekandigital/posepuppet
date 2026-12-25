// 08 The Bay's five ending views in the director's bay, and the stone 08 stood in it
// (src/arcade/director/bay.ts): the five are finishing-only places, chosen only at their hours,
// reached, and arrived at FACING their view; the way keeps clear of the sea stack; nothing else of
// an outing's route is changed by their being there.
//   npx tsx test/arcade/current/finishes.ts
//
// What this is evidence of: the rules, against the original bay's recorded depths, with the five at
// the places 08's record gives for the original island (docs/arcade/08-bay.md on game/08-bay). The
// recorded depths stop at z = 520; the far buoy lies at z = 530 in the open sea, so the sea beyond
// the record is taken as open water HERE ONLY (a stand-in, said so). Where 08 really puts each place
// in each world, and what the camera shows there, is for the page (the merged game).
import { ok, done } from '../_t';
import { ANCHORS, APPROACH_M, Bay, MOANARA_ANCHORS, STACK_KEEP_M, dist, facingTheLighthouse, finishesFor, heading, layRoute, lineLength, pointAlong, segDist, stoneKeepOuts, type AnchorDef, type Pt, type Water } from '../../../src/arcade/director/bay';
import { compose, type Length } from '../../../src/arcade/director/compose';
import { mulberry32 } from '../../../src/arcade/kernel/clock';
import { DOLPHIN_EVENTS, bayWater, moanaraWater, datesOf, needsOf } from './fixtures/_h';

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const recorded = bayWater();
/** the recorded bay, with the open sea beyond the record's seaward edge (the original island only) */
const water: Water = { inWater: (x, z) => (z > 512 && z < 700 && x > -200 && x < 300 ? true : recorded.inWater(x, z)), depthAt: (x, z) => (z > 512 && z < 700 && x > -200 && x < 300 ? 30 : recorded.depthAt(x, z)) };

// 08's five, as its record gives them for the original island (play/Places.ts on game/08-bay: finish { hours, face, line })
const STACK = { x: 122, z: 214 };
const FIVE: AnchorDef[] = [
  { id: 'place:meadow', name: 'the manatee meadow', x: 47, z: 76, leaf: true, finish: { hours: [[8, 16.5]], face: Math.PI, line: 'Over the seagrass, with the manatees grazing.' } },
  { id: 'place:moorings', name: 'the mooring field', x: 97, z: 46, leaf: true, finish: { hours: [[17, 24], [0, 6]], face: Math.PI, line: 'Among the moorings, with the harbour lit.' } },
  { id: 'place:buoy', name: 'the far buoy', x: 142, z: 530, leaf: true, finish: { hours: [[17, 24]], face: Math.PI, line: 'At the far buoy, looking home at the light.' } },
  { id: 'place:stack', name: 'the sea stack', x: STACK.x - 15, z: STACK.z + 6, leaf: true, finish: { hours: [[6, 10.5], [16.4, 20]], face: Math.PI / 2, line: 'Under the sea stack, in the low light.' } },
  { id: 'place:bowl', name: 'the deep bowl', x: -26, z: 220, leaf: true, finish: { hours: [[10.5, 15.3]], face: 0, line: 'Over the deep bowl, with the light going down into it.' } },
];
const keepOut = stoneKeepOuts({ stack: STACK });
const plain = new Bay(recorded);
const bay = new Bay(water, FIVE, ANCHORS, { keepOut });

// ------------------------------------------------------------------ the five are in the bay, validated
{
  ok('stoneKeepOuts: the stack\'s circle from where 08 put it; nothing without a stack', keepOut.length === 1 && keepOut[0].r === STACK_KEEP_M && stoneKeepOuts(null).length === 0 && stoneKeepOuts({}).length === 0 && stoneKeepOuts({ stack: null }).length === 0);
  ok('all five of 08\'s finishing places are taken (in water, deep enough, a clear way to each)', FIVE.every((f) => !!bay.byId(f.id)) && bay.rejected.length === 0, { rejected: bay.rejected, kept: FIVE.filter((f) => bay.byId(f.id)).map((f) => f.id) });
  ok('and the bay\'s own twenty are all still there', ANCHORS.every((a) => !!bay.byId(a.id)) && bay.anchors.length === 25, bay.anchors.length);
  const reach = FIVE.map((f) => [f.id, Math.round(bay.graphDist('home', f.id))] as const);
  ok('each can be reached from the float through clear water', reach.every(([, d]) => Number.isFinite(d) && d > 0), reach);
  ok('the far buoy, which stands alone beyond the offing, is joined by a line of its own', bay.path('home', 'place:buoy').length >= 3 && bay.path('home', 'place:buoy').slice(-1)[0].id === 'place:buoy', bay.path('home', 'place:buoy').map((a) => a.id));
  // nothing goes by way of a finishing-only place
  let through = 0;
  for (const a of bay.anchors) for (const b of bay.anchors) { const p = bay.path(a.id, b.id); if (p.slice(1, -1).some((x) => x.leaf)) through++; }
  ok('no way from anywhere to anywhere goes through one of them', through === 0, { through });
  ok('none is a neighbour to go on by, and none is the nearest anchor to anything', bay.anchors.every((a) => bay.neighbours(a.id).every((n) => !n.leaf)) && FIVE.every((f) => !bay.nearest(f).leaf));
  // the bay's own graph is as it was, away from the stack
  let changed = 0, compared = 0;
  for (const a of ANCHORS) for (const b of ANCHORS) { if (a.id === 'eastmouth' || b.id === 'eastmouth') continue; compared++; const d0 = plain.graphDist(a.id, b.id), d1 = bay.graphDist(a.id, b.id); if (Math.abs(d0 - d1) > 30) changed++; }
  ok('ways between the bay\'s own anchors are as they were (within 30 m), but for those by the stack', changed <= compared * 0.06, { changed, compared });
}

// ------------------------------------------------------------------ a place that cannot be an ending says why
{
  const bad: AnchorDef[] = [
    { id: 'place:ashore', name: 'the village green', x: 0, z: -60, leaf: true, finish: { hours: [[0, 24]], face: 0, line: '' } },
    { id: 'place:rock', name: 'the stack itself', x: STACK.x, z: STACK.z, leaf: true, finish: { hours: [[0, 24]], face: 0, line: '' } },
    { id: 'place:nowhere', name: 'far away', x: -180, z: 690, leaf: true, finish: { hours: [[0, 24]], face: 0, line: '' } },
  ];
  const b = new Bay(water, bad, ANCHORS, { keepOut });
  ok('one on land is not taken, and the bay says so', !b.byId('place:ashore') && b.rejected.some((r) => r.id === 'place:ashore' && /water/.test(r.why)), b.rejected);
  ok('one in the middle of the stack is moved clear of it, to the side given', !!b.byId('place:rock') && dist(b.byId('place:rock')!, STACK) >= STACK_KEEP_M && b.moved.some((m) => m.id === 'place:rock'), b.moved);
  ok('one with no clear way to it is not taken, and the bay says so', !b.byId('place:nowhere') && b.rejected.some((r) => r.id === 'place:nowhere' && /way/.test(r.why)), b.rejected);
  ok('the bay\'s own anchors are never reported as rejected', b.rejected.every((r) => r.id.startsWith('place:')));
  // the Moanara Isles: whatever 08 finds there is put to the same tests (its places are found per world; here only that the rule holds)
  const m = new Bay(moanaraWater(), FIVE, ANCHORS, { keepOut });
  ok('in the Moanara Isles\' depths each of the five is taken or refused with a reason, never half', FIVE.every((f) => !!m.byId(f.id) !== m.rejected.some((r) => r.id === f.id)), { kept: FIVE.filter((f) => m.byId(f.id)).map((f) => f.id), rejected: m.rejected });
}

// ------------------------------------------------------------------ the stone
{
  const e0 = plain.byId('eastmouth')!, e1 = bay.byId('eastmouth')!;
  ok('the east head\'s anchor stood within the stack\'s reach (19 m from its middle) and is moved clear, to the same side', dist(e0, STACK) < STACK_KEEP_M && dist(e1, STACK) >= STACK_KEEP_M + 2.9 && e1.x < e0.x && bay.moved.some((m) => m.id === 'eastmouth'), { was: [e0.x, e0.z, Math.round(dist(e0, STACK))], is: [e1.x, e1.z, Math.round(dist(e1, STACK))] });
  ok('08\'s place under the stack is moved clear of the rock too, and is still inside the place\'s own circle (17 m)', dist(bay.byId('place:stack')!, STACK) >= STACK_KEEP_M && dist(bay.byId('place:stack')!, FIVE[3]) < 17, { at: bay.byId('place:stack'), from08: Math.round(dist(bay.byId('place:stack')!, FIVE[3]) * 10) / 10 });
  ok('it still has its neighbours', bay.neighbours('eastmouth').length >= 3, bay.neighbours('eastmouth').map((a) => a.id));
  ok('no line of the bay comes within the stack\'s reach', bay.anchors.every((a) => bay.neighbours(a.id).every((n) => segDist(STACK, a, n) >= STACK_KEEP_M)));
  ok('a line through the stack is not clear; one round it is', !bay.clear({ x: 90, z: 214 }, { x: 150, z: 214 }) && bay.clear({ x: 90, z: 250 }, { x: 150, z: 250 }));
}

// ------------------------------------------------------------------ routes: the hours, the ends, the facing, the stone
{
  const HOURS = [8.6, 10.8, 12.2, 13.0, 15.2, 16.4, 17.4, 21.6];
  const dates = datesOf(2027, [0, 3, 6, 9]);
  const chosen = new Map<string, Set<number>>();
  const bad = { hour: [] as string[], end: [] as string[], site: [] as string[], stone: [] as string[], face: [] as string[], reach: [] as string[], unclear: [] as string[] };
  let routes = 0, faced = 0, unfaced = 0, worstFace = 0, leastStone = Infinity, notes = 0;
  const straight: number[] = [];
  const said: string[] = [];
  const recent: string[] = [];
  for (const [di, date] of dates.entries()) for (const length of ['dip', 'swim', 'voyage'] as Length[]) {
    if ((di + (length === 'dip' ? 0 : length === 'swim' ? 1 : 2)) % 3 !== 0) continue;   // a third of them: every date once, lengths in turn
    const hour = HOURS[(di * 7 + length.length) % HOURS.length];
    const plan = compose({ date, length, mood: 'steady', events: DOLPHIN_EVENTS });
    const r = layRoute(bay, { plan, start: { x: 30, z: 26 }, hour, rnd: mulberry32((plan.seed ^ 0x5bd1e995) >>> 0), needs: needsOf, recentFinishes: recent.slice(-2) });
    routes++;
    notes += r.notes.filter((n) => !/no clear approach/.test(n)).length;
    const noApproach = r.notes.some((n) => /no clear approach/.test(n));
    const tag = `${date} ${length} ${hour}`;
    if (noApproach) said.push(`${tag}: ${r.notes.find((n) => /no clear approach/.test(n))}`);
    const fin = r.finish;
    recent.push(fin.id);
    if (!chosen.has(fin.id)) chosen.set(fin.id, new Set());
    chosen.get(fin.id)!.add(hour);
    if (!fin.finish || !fin.finish.hours.some(([lo, hi]) => hour >= lo && hour <= hi)) bad.hour.push(`${tag}: ${fin.id}`);
    const last = r.legs[r.legs.length - 1];
    const end = last.pts[last.pts.length - 1];
    if (dist(end, fin) > 1 || last.to !== fin.id) bad.end.push(`${tag}: ends ${dist(end, fin).toFixed(1)} m from ${fin.id}`);
    if (fin.id === 'place:buoy' && length !== 'voyage') bad.reach.push(`${tag}: the far buoy`);
    r.legs.forEach((leg, i) => {
      // nothing but the last stretch goes to a finishing-only place, and no gate stands at one
      const isLast = plan.segments[i].kind === 'glide' || (i >= r.legs.length - 1);
      if (!isLast && bay.byId(leg.to)?.leaf) bad.site.push(`${tag} leg ${i} (${plan.segments[i].kind}) goes to ${leg.to}`);
      // (the east head's own anchor now lies a metre and a half from 08's place under the stack: a gate there is the east head's)
      if (leg.gate && FIVE.some((f) => dist(bay.byId(f.id) ?? f, leg.gate!) < 0.5)) bad.site.push(`${tag} leg ${i}: a gate at a finishing-only place`);
      for (let q = 1; q < leg.pts.length; q++) {
        const d = segDist(STACK, leg.pts[q - 1], leg.pts[q]);
        if (d < leastStone) leastStone = d;
        if (d < STACK_KEEP_M - 0.01) bad.stone.push(`${tag} leg ${i}: ${d.toFixed(1)} m from the stack's middle`);
        if (leg.length > 0.01 && !bay.clear(leg.pts[q - 1], leg.pts[q])) bad.unclear.push(`${tag} leg ${i}`);
      }
    });
    // arriving: the heading over the last metres against the view's
    const L = last.length;
    if (L > 12 && !noApproach) {
      const a = pointAlong(last.pts, L - 7), b = pointAlong(last.pts, L - 0.5);
      const err = Math.abs(wrap(heading(a, b) - fin.finish!.face));
      if (err < 0.06) { faced++; worstFace = Math.max(worstFace, err);
        // how long the way has been straight on that heading at the end
        let s = 0; for (let q = 1; q < 80; q++) { const c = pointAlong(last.pts, L - q), d2 = pointAlong(last.pts, L - q + 1); if (Math.abs(wrap(heading(c, d2) - fin.finish!.face)) > 0.06) break; s = q; }
        straight.push(s);
      } else { unfaced++; bad.face.push(`${tag}: arrives at ${fin.id} ${(err * 57.3).toFixed(0)} degrees off its view`); }
    }
  }
  const byId = (id: string): number[] => [...(chosen.get(id) ?? [])].sort((a, b) => a - b);
  ok(`every outing ends at a place that suits its hour (${routes} routes over 2027, eight hours of the day)`, bad.hour.length === 0, bad.hour.slice(0, 4));
  ok('and ends ON that place', bad.end.length === 0, bad.end.slice(0, 4));
  ok('each of 08\'s five is chosen', FIVE.every((f) => (chosen.get(f.id)?.size ?? 0) > 0), Object.fromEntries(FIVE.map((f) => [f.id, byId(f.id)])));
  ok('the meadow by day only; the bowl at midday only', byId('place:meadow').every((h) => h >= 8 && h <= 16.5) && byId('place:bowl').every((h) => h >= 10.5 && h <= 15.3), { meadow: byId('place:meadow'), bowl: byId('place:bowl') });
  ok('the stack in low light only; the moorings and the far buoy from dusk only', byId('place:stack').every((h) => (h >= 6 && h <= 10.5) || (h >= 16.4 && h <= 20)) && byId('place:moorings').every((h) => h >= 17 || h <= 6) && byId('place:buoy').every((h) => h >= 17), { stack: byId('place:stack'), moorings: byId('place:moorings'), buoy: byId('place:buoy') });
  ok('the far buoy ends only a voyage (it is beyond a swim\'s reach)', bad.reach.length === 0, bad.reach.slice(0, 3));
  ok('the bay\'s own finishing places are still chosen too', ['home', 'wall', 'colonnade', 'mouth'].filter((id) => (chosen.get(id)?.size ?? 0) > 0).length >= 3, [...chosen.keys()]);
  ok('nothing but the way home goes to one of the five, and no gate stands at one', bad.site.length === 0, bad.site.slice(0, 4));
  ok('every stretch of every route is clear water', bad.unclear.length === 0, { n: bad.unclear.length, first: bad.unclear.slice(0, 3) });
  ok(`no stretch of any route comes within the stack's reach (${STACK_KEEP_M} m of its middle)`, bad.stone.length === 0, { n: bad.stone.length, first: bad.stone.slice(0, 3), least: Math.round(leastStone * 10) / 10 });
  ok('every outing arrives facing its finishing place\'s view (within 3.5 degrees over the last seven metres), or says that no clear approach could be laid', unfaced === 0 && faced + said.length === routes, { faced, unfaced, said: said.length, routes, worstDeg: +(worstFace * 57.3).toFixed(2), first: bad.face.slice(0, 4) });
  ok('fewer than one outing in twenty has no such approach, and each says which place', said.length <= routes * 0.05, said.slice(0, 4));
  straight.sort((a, b) => a - b);
  ok(`and has been on that heading for at least ${Math.floor(APPROACH_M[APPROACH_M.length - 1] * 0.5625)} m when it arrives (the median: ${straight[Math.floor(straight.length / 2)]} m)`, straight.length > 0 && straight[0] >= Math.floor(APPROACH_M[APPROACH_M.length - 1] * 0.5625), { least: straight[0], median: straight[Math.floor(straight.length / 2)] });
  ok('no route had anything else to note', notes === 0, { notes });
}

// ------------------------------------------------------------------ the same day's hour gives the same ending; another hour may give another
{
  const plan = compose({ date: '2027-03-14', length: 'swim', mood: 'steady', events: DOLPHIN_EVENTS });
  const lay = (hour: number): string => layRoute(bay, { plan, start: { x: 30, z: 26 }, hour, rnd: mulberry32((plan.seed ^ 0x5bd1e995) >>> 0), needs: needsOf }).finish.id;
  ok('the same outing at the same hour ends at the same place', lay(13.0) === lay(13.0) && lay(17.4) === lay(17.4));
  ok('finishesFor: at one o\'clock the meadow and the bowl are among them and the moorings are not; at 17.4 the other way about', (() => { const d = finishesFor(bay, 13).map((a) => a.id), e = finishesFor(bay, 17.4).map((a) => a.id); return d.includes('place:meadow') && d.includes('place:bowl') && !d.includes('place:moorings') && e.includes('place:moorings') && e.includes('place:buoy') && e.includes('place:stack') && !e.includes('place:meadow'); })(), { one: finishesFor(bay, 13).map((a) => a.id), dusk: finishesFor(bay, 17.4).map((a) => a.id) });
  // without 08 the bay is as it was
  ok('with no extra places and no stone the bay is exactly the bay of before', new Bay(recorded).anchors.length === 20 && new Bay(recorded).moved.length === 0 && new Bay(recorded).rejected.length === 0);
  void lineLength;
}

// ------------------------------------------------------------------ the point's view is the lighthouse, wherever this world has it
{
  // (where the lighthouse stands: on the original island at (226, 136), 08's table of places; in the Moanara Isles on the head at (378, 30))
  const LH = { original: { x: 226, z: 136 }, moanara: { x: 378, z: 30 } };
  const was = ANCHORS.find((a) => a.id === 'point')!.finish!.face;
  const orig = facingTheLighthouse(ANCHORS, LH.original).find((a) => a.id === 'point')!, moa = facingTheLighthouse(MOANARA_ANCHORS, LH.moanara).find((a) => a.id === 'point')!;
  const toward = (a: { x: number; z: number; finish?: { face: number } }, l: Pt): number => Math.abs(wrap(a.finish!.face - heading(a, l))) * 57.3;
  ok('as written the point faced out to sea, more than a quarter turn from the lighthouse it is "under", in both worlds', toward(ANCHORS.find((a) => a.id === 'point')!, LH.original) > 90 && toward(MOANARA_ANCHORS.find((a) => a.id === 'point')!, LH.moanara) > 90 && was === -0.5, { original: Math.round(toward(ANCHORS.find((a) => a.id === 'point')!, LH.original)), moanara: Math.round(toward(MOANARA_ANCHORS.find((a) => a.id === 'point')!, LH.moanara)) });
  ok('told where the lighthouse stands, the point faces it, in each world; nothing else of any anchor is changed', toward(orig, LH.original) < 0.01 && toward(moa, LH.moanara) < 0.01 && facingTheLighthouse(ANCHORS, LH.original).every((a, i) => a.id === 'point' || a === ANCHORS[i]) && orig.x === 186 && moa.x === 240 && JSON.stringify(orig.finish!.hours) === JSON.stringify(ANCHORS.find((a) => a.id === 'point')!.finish!.hours), { original: +orig.finish!.face.toFixed(2), moanara: +moa.finish!.face.toFixed(2) });
  ok('with no lighthouse in the build the anchors are as written', facingTheLighthouse(ANCHORS, null) === ANCHORS && facingTheLighthouse(ANCHORS, { x: Number.NaN, z: 0 }) === ANCHORS);
  // and a way home to it arrives facing the light, in clear water, in both worlds' depths
  for (const [name, w, defs, lh] of [['the original island', recorded, ANCHORS, LH.original], ['the Moanara Isles', moanaraWater(), MOANARA_ANCHORS, LH.moanara]] as [string, Water, AnchorDef[], Pt][]) {
    const b = new Bay(w, [], facingTheLighthouse(defs, lh));
    const plan = compose({ date: '2027-03-14', length: 'voyage', mood: 'steady', events: DOLPHIN_EVENTS });
    const r = layRoute(b, { plan, start: { x: 30, z: 26 }, hour: 21.6, rnd: mulberry32((plan.seed ^ 0x5bd1e995) >>> 0), needs: needsOf, finishAt: 'point' });
    const last = r.legs[r.legs.length - 1], L = last.length, pt = b.byId('point')!;
    const a = pointAlong(last.pts, L - 7), e = pointAlong(last.pts, L - 0.5);
    const off = Math.abs(wrap(heading(a, e) - heading(pt, lh))) * 57.3;
    ok(`${name}: a way home to the point (asked for by name) arrives looking at the lighthouse, to within four degrees, with nothing to note`, r.finish.id === 'point' && off < 4 && r.notes.length === 0, { finish: r.finish.id, offDeg: +off.toFixed(1), notes: r.notes });
  }
  ok('?finish= with a place that is not a finishing place here is ignored, and says so', (() => { const plan = compose({ date: '2027-03-14', length: 'dip', mood: 'steady', events: DOLPHIN_EVENTS }); const r = layRoute(bay, { plan, start: { x: 30, z: 26 }, hour: 13, rnd: mulberry32(7), needs: needsOf, finishAt: 'nowhere' }); return !!r.finish.finish && r.notes.some((n) => /not a finishing place/.test(n)); })());
  ok('?finish=place:meadow ends there whatever the hour (for looking)', (() => { const plan = compose({ date: '2027-03-14', length: 'dip', mood: 'steady', events: DOLPHIN_EVENTS }); return layRoute(bay, { plan, start: { x: 30, z: 26 }, hour: 21.6, rnd: mulberry32(7), needs: needsOf, finishAt: 'place:meadow' }).finish.id === 'place:meadow'; })());
}
done();
