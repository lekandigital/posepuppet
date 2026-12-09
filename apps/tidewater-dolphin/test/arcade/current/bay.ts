// The bay as the director sees it (src/arcade/director/bay.ts), against the real bay's depths as
// recorded on an 8 m grid (fixtures/bay-depth-8m.json): anchors, the lines between them, wanders,
// courses, and whole routes laid for composed outings.
//   npx tsx test/arcade/current/bay.ts
import { ok, done } from '../_t';
import { ANCHORS, Bay, PACE, STAND_OFF_MOST, dist, finishesFor, heading, layRoute, lineLength, pointAlong, project, sliceLine, trimLine, type Anchor, type Pt } from '../../../src/arcade/director/bay';
import { compose, type Length } from '../../../src/arcade/director/compose';
import { mulberry32 } from '../../../src/arcade/kernel/clock';
import { DOLPHIN_EVENTS, LIGHTHOUSE, ROWBOAT_BERTH, bayWater, datesOf, needsOf, standOffLegs } from './fixtures/_h';

const water = bayWater();
const bay = new Bay(water);
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const clearLine = (pts: Pt[], minDepth?: number): boolean => { for (let i = 1; i < pts.length; i++) if (!bay.clear(pts[i - 1], pts[i], minDepth)) return false; return true; };
const stats = (xs: number[]): { min: number; median: number; max: number } => { const s = [...xs].sort((a, b) => a - b); return { min: Math.round(s[0]), median: Math.round(s[Math.floor(s.length / 2)]), max: Math.round(s[s.length - 1]) }; };
const maxTurn = (pts: Pt[]): number => { let m = 0; for (let i = 2; i < pts.length; i++) { if (dist(pts[i - 2], pts[i - 1]) < 0.01 || dist(pts[i - 1], pts[i]) < 0.01) continue; m = Math.max(m, Math.abs(wrap(heading(pts[i - 1], pts[i]) - heading(pts[i - 2], pts[i - 1])))); } return m; };

// ------------------------------------------------------------------ the anchors and the lines between them
{
  ok('all twenty anchors lie in swimmable water in the real bay', bay.anchors.length === ANCHORS.length && ANCHORS.length === 20, { kept: bay.anchors.length, dropped: ANCHORS.filter((a) => !bay.byId(a.id)).map((a) => a.id) });
  ok('every anchor has at least 2.6 m of water, and its depth is the bay\'s', bay.anchors.every((a) => a.depth >= 2.6 && a.depth === water.depthAt(a.x, a.z)), bay.anchors.map((a) => `${a.id}:${a.depth}`));
  let edges = 0, blocked = 0, lonely: string[] = [], long = 0;
  for (const a of bay.anchors) {
    const ns = bay.neighbours(a.id);
    if (!ns.length) lonely.push(a.id);
    for (const n of ns) { edges++; if (!bay.clear(a, n)) blocked++; if (dist(a, n) > 150) long++; if (!bay.neighbours(n.id).some((x) => x.id === a.id)) blocked++; }
  }
  ok('every line between neighbouring anchors is clear water, both ways, and no longer than 150 m', blocked === 0 && long === 0 && lonely.length === 0, { edges: edges / 2, blocked, long, lonely });
  let asym = 0, tri = 0, unreachable = 0;
  const A = bay.anchors;
  for (const a of A) for (const b of A) {
    const d = bay.graphDist(a.id, b.id);
    if (!Number.isFinite(d)) unreachable++;
    if (Math.abs(d - bay.graphDist(b.id, a.id)) > 1e-6) asym++;
    if (d < dist(a, b) - 1e-6) tri++;
    for (const c of A) if (bay.graphDist(a.id, c.id) > d + bay.graphDist(b.id, c.id) + 1e-6) tri++;
  }
  ok('every anchor can be reached from every other; distances are the same both ways, never shorter than the crow flies, and obey the triangle', unreachable === 0 && asym === 0 && tri === 0, { unreachable, asym, tri });
  let badPath = 0;
  for (const a of A) for (const b of A) {
    const p = bay.path(a.id, b.id);
    if (!p.length || p[0].id !== a.id || p[p.length - 1].id !== b.id) { badPath++; continue; }
    let len = 0;
    for (let i = 1; i < p.length; i++) { if (!bay.neighbours(p[i - 1].id).some((n) => n.id === p[i].id)) badPath++; len += dist(p[i - 1], p[i]); }
    if (Math.abs(len - bay.graphDist(a.id, b.id)) > 1e-6) badPath++;
  }
  ok('the shortest way between two anchors starts and ends at them, goes neighbour to neighbour, and is as long as the distance says', badPath === 0, badPath);
  ok('a way to an anchor that is not there is no way', bay.path('home', 'nowhere').length === 0 && bay.graphDist('home', 'nowhere') === Infinity && bay.byId('nowhere') === undefined);
  ok('the nearest anchor to an anchor is itself; to the spawn it is the middle of the bay', A.every((a) => bay.nearest(a).id === a.id) && bay.nearest({ x: 0, z: 66 }).id === 'mid', bay.nearest({ x: 0, z: 66 }).id);
  ok('the nearest anchor can be reached in a straight line', [[0, 66], [30, 40], [-50, 120], [90, 200], [10, 300]].every(([x, z]) => bay.clear({ x, z }, bay.nearest({ x, z }))));
  ok('land is not clear, and neither is water too shallow to swim', !bay.clear({ x: 0, z: 66 }, { x: 226, z: 136 }) && !bay.clear({ x: 0, z: 66 }, { x: 0, z: -60 }) && !bay.clear(A[0], A[1], 99));
  const land = new Bay(water, [{ id: 'on-land', name: 'the lighthouse', x: 226, z: 136 }, { id: 'home', name: 'again', x: 0, z: 0 }]);
  ok('an anchor that turns out to be on land is dropped, and one given twice is kept once', land.anchors.length === 20 && !land.byId('on-land'));
}

// ------------------------------------------------------------------ lines: along, across, trimmed
{
  const L: Pt[] = [{ x: 0, z: 0 }, { x: 0, z: 100 }, { x: 60, z: 100 }, { x: 60, z: 20 }];
  ok('the length of a line is the sum of its parts', lineLength(L) === 240 && lineLength([L[0]]) === 0 && lineLength([]) === 0);
  let worst = 0;
  for (let s = 0; s <= 240; s += 3.7) { const p = pointAlong(L, s); worst = Math.max(worst, Math.abs(project(L, p).s - s), project(L, p).off); }
  ok('a point s metres along a line projects back to s, on the line', worst < 1e-6, worst);
  ok('past either end it is the end', pointAlong(L, -5).z === 0 && pointAlong(L, 999).x === 60 && pointAlong(L, 999).z === 20);
  ok('the heading along it is the heading of the part it is on', Math.abs(pointAlong(L, 50).psi) < 1e-9 && Math.abs(pointAlong(L, 130).psi - Math.PI / 2) < 1e-9 && Math.abs(Math.abs(pointAlong(L, 200).psi) - Math.PI) < 1e-9);
  const off = project(L, { x: -7, z: 40 });
  ok('a point to the side says how far along and how far off', Math.abs(off.s - 40) < 1e-9 && Math.abs(off.off - 7) < 1e-9);
  const t = trimLine(L, 130);
  ok('the first 130 m of it is 130 m long and ends where 130 m is', Math.abs(lineLength(t) - 130) < 1e-9 && Math.abs(t[t.length - 1].x - 30) < 1e-9 && t[t.length - 1].z === 100 && lineLength(trimLine(L, 999)) === 240);
  ok('heading is 0 toward +z and a quarter turn toward +x', heading({ x: 0, z: 0 }, { x: 0, z: 5 }) === 0 && Math.abs(heading({ x: 0, z: 0 }, { x: 5, z: 0 }) - Math.PI / 2) < 1e-12);
}

// ------------------------------------------------------------------ a wander to somewhere that will do
{
  const spawn: Pt = { x: 0, z: 66 };
  const report: Record<string, unknown> = {};
  let unclear = 0, notOk = 0, point = 0, beyond = 0, none = 0, outOfRange = 0, n = 0;
  const share: number[] = [];
  for (const want of [150, 300, 600]) {
    const lens: number[] = [];
    let ahead = 0;
    for (let seed = 1; seed <= 200; seed++) {
      n++;
      const ok2 = (a: Anchor): boolean => a.depth >= 3;
      const t = bay.tour(spawn, want, { heading: Math.PI, maxZ: 300, ok: ok2, rnd: mulberry32(seed * 7919 + want) });
      if (!t) { none++; continue; }
      if (!clearLine(t.pts)) unclear++;
      if (!ok2(t.to) || dist(t.pts[t.pts.length - 1], t.to) > 0.01) notOk++;
      if (t.pts.some((p) => dist(p, bay.byId('point')!) < 0.01)) point++;
      if (t.pts.slice(1).some((p) => p.z > 300)) beyond++;
      const len = lineLength(t.pts);
      lens.push(len);
      if (len < want * 0.6 || len > want * 1.6) outOfRange++;
      if (Math.abs(wrap(heading(t.pts[0], t.pts[1]) - Math.PI)) <= Math.PI / 2) ahead++;
    }
    share.push(ahead / 200);
    report[`want ${want}`] = { ...stats(lens), firstHopAhead: `${Math.round((ahead / 200) * 100)} %` };
  }
  ok('a wander from the spawn always finds a way (600 tries: three lengths, 200 seeds)', none === 0, none);
  ok('every stretch of it is clear water', unclear === 0, unclear);
  ok('it ends at an anchor that will do', notOk === 0, notOk);
  ok('it never goes out to the lighthouse point, and keeps inside its reach', point === 0 && beyond === 0, { point, beyond });
  ok('it is between 0.6 and 1.6 times as long as was asked', outOfRange === 0, { outOfRange, of: n, ...report });
  ok('it sets off the way the player is facing at least four times in five', share.every((x) => x >= 0.8), report);
  // an ok() nothing nearby satisfies: on to the nearest place that does
  const far = bay.tour(spawn, 150, { heading: Math.PI, maxZ: 400, ok: (a) => a.id === 'offing', rnd: mulberry32(5) });
  ok('when nowhere near will do it goes on to the nearest place that does', !!far && far.to.id === 'offing' && clearLine(far.pts), far ? { to: far.to.id, length: Math.round(lineLength(far.pts)) } : null);
  ok('when nowhere at all will do there is no wander', bay.tour(spawn, 150, { ok: () => false, rnd: mulberry32(5) }) === null);
  const a = bay.tour(spawn, 300, { heading: Math.PI, maxZ: 300, ok: () => true, rnd: mulberry32(42) }), b = bay.tour(spawn, 300, { heading: Math.PI, maxZ: 300, ok: () => true, rnd: mulberry32(42) });
  ok('the same seed gives the same wander', JSON.stringify(a) === JSON.stringify(b));
}

// ------------------------------------------------------------------ rounding the corners
{
  const sharp: Pt[] = ['mid', 'colonnade', 'basin', 'westdeep'].map((id) => { const a = bay.byId(id)!; return { x: a.x, z: a.z }; });
  const s = bay.smooth(sharp);
  ok('rounding keeps both ends', dist(s[0], sharp[0]) < 1e-9 && dist(s[s.length - 1], sharp[sharp.length - 1]) < 1e-9);
  ok('every stretch of the rounded line is clear water', clearLine(s));
  ok('it is never longer than the line it rounds', lineLength(s) <= lineLength(sharp) + 1e-9, { before: Math.round(lineLength(sharp)), after: Math.round(lineLength(s)) });
  ok('and its sharpest turn is gentler', s.length > sharp.length && maxTurn(s) < maxTurn(sharp), { before: +maxTurn(sharp).toFixed(2), after: +maxTurn(s).toFixed(2), points: s.length });
  ok('a straight line and a single stretch are left as they are', bay.smooth(sharp.slice(0, 2)).length === 2 && JSON.stringify(bay.smooth(sharp.slice(0, 2))) === JSON.stringify(sharp.slice(0, 2)));
  // a rounding that would cut across land is not made
  const round: Pt[] = [{ x: -84, z: 218 }, { x: -62, z: 150 }, { x: -64, z: 104 }];
  ok('a rounding is kept only if it lies in clear water', clearLine(bay.smooth(round)) && clearLine(bay.smooth(round, 9), 9) === clearLine(round, 9));
  let worse = 0, tried = 0;
  for (let seed = 1; seed <= 100; seed++) {
    const t = bay.tour({ x: 0, z: 66 }, 400, { heading: Math.PI, maxZ: 300, ok: () => true, rnd: mulberry32(seed) });
    if (!t) continue;
    tried++;
    const sm = bay.smooth(t.pts);
    if (!clearLine(sm) || lineLength(sm) > lineLength(t.pts) + 1e-6 || dist(sm[sm.length - 1], t.to) > 1e-6) worse++;
  }
  ok('a hundred wanders, rounded: all clear, none longer, all still ending where they did', worse === 0 && tried === 100, { worse, tried });
}

// ------------------------------------------------------------------ an event's course
{
  let wrongLen = 0, shallow = 0, n = 0, sameBack = 0, unclearEdge = 0;
  const none: string[] = [];
  for (const a of bay.anchors) for (const [len, minDepth] of [[110, 3], [176, 3], [280, 3], [120, 8]] as [number, number][]) {
    if (a.depth < minDepth) continue;
    for (let seed = 1; seed <= 6; seed++) {
      n++;
      const c = bay.course(a.id, len, minDepth, mulberry32(seed * 31 + len));
      if (!c) { if (seed === 1) none.push(`${a.id} at ${minDepth} m`); continue; }
      if (Math.abs(lineLength(c.pts) - len) > 1) wrongLen++;
      // (a line between two anchors is judged every four metres, so a patch narrower than that may be a
      // little shallower than was asked: seen, 2.8 m on a course asking 3. Never by half a metre.)
      for (let s = 0; s <= len; s += 2) { const p = pointAlong(c.pts, s); if (!water.inWater(p.x, p.z) || water.depthAt(p.x, p.z) < minDepth - 0.5) { shallow++; break; } }
      for (let i = 1; i < c.pts.length - 1; i++) if (!bay.clear(c.pts[i - 1], c.pts[i], minDepth)) { unclearEdge++; break; }
      for (let i = 2; i < c.pts.length; i++) if (dist(c.pts[i], c.pts[i - 2]) < 0.01) sameBack++;
    }
  }
  ok('a course is as long as was asked (to the metre)', wrongLen === 0, { wrongLen, of: n });
  ok('every whole stretch of it between anchors is clear at the depth asked, and it is nowhere half a metre shallower', shallow === 0 && unclearEdge === 0, { shallow, unclearEdge });
  ok('it never doubles straight back on itself', sameBack === 0, sameBack);
  // (the lighthouse point is the one exception: its only way on is under eight metres. It is never an event's site.)
  ok('every anchor deep enough can start one (but for the lighthouse point at eight metres)', none.length === 1 && none[0] === 'point at 8 m', none);
  ok('where the water is nowhere deep enough there is no course', bay.course('home', 100, 99, mulberry32(1)) === null && bay.course('nowhere', 100, 3, mulberry32(1)) === null);
  const fwd = bay.course('mid', 60, 3, mulberry32(3), [], { heading: 0 }), back = bay.course('mid', 60, 3, mulberry32(3), [], { heading: Math.PI });
  ok('it carries on the way the player arrives when it can', !!fwd && !!back && Math.abs(wrap(heading(fwd.pts[0], fwd.pts[1]))) < Math.PI / 2 && Math.abs(wrap(heading(back.pts[0], back.pts[1]) - Math.PI)) < Math.PI / 2, { fwd: fwd?.to.id, back: back?.to.id });
  ok('it keeps inside the reach it is given', [1, 2, 3, 4, 5].every((seed) => { const c = bay.course('bowl', 200, 3, mulberry32(seed), [], { maxZ: 240 }); return !c || bay.byId(c.to.id)!.z <= 240; }));
}

// ------------------------------------------------------------------ a craft's gate stands off from her berth
{
  const line: Pt[] = [{ x: 0, z: 0 }, { x: 0, z: 10 }, { x: 10, z: 10 }, { x: 10, z: 30 }];
  const mid = sliceLine(line, 4, 26);
  ok('a slice of a line starts and ends where asked and keeps the corners between', Math.abs(lineLength(mid) - 22) < 1e-6 && mid.length === 4 && mid[0].z === 4 && mid[1].z === 10 && mid[2].x === 10 && mid[3].z === 16, mid);
  ok('a slice past the end stops at the end; an empty one is still a line of two points', Math.abs(lineLength(sliceLine(line, 30, 99)) - 10) < 1e-6 && sliceLine(line, 12, 12).length === 2);
  const r = standOffLegs(bay, water, 70);
  ok('laid plainly, a craft\'s event from the float has its gate at the float\'s own anchor, some thirty metres from the rowboat\'s berth', r.n === 12 && r.plain.every((l) => dist(l.gate!, bay.byId('home')!) < 0.5) && Math.round(dist(bay.byId('home')!, ROWBOAT_BERTH)) === 32, { n: r.n });
  ok('asked to stand off, the gate is seventy metres from where she lies, and never more than sixty along its course', r.bad.near === 0 && r.bad.far === 0 && r.least.fromBerth >= 68 && STAND_OFF_MOST === 60, { ...r.bad, ...r.least });
  ok('it is the start of the course, faces down it, and the course is still the 170 m the event asked, in water all the way', r.bad.gateNotAtStart === 0 && r.bad.notDownCourse === 0 && r.bad.short === 0 && r.bad.long === 0 && r.bad.dry === 0 && r.notes.length === 0, { ...r.bad, notes: r.notes });
  ok('from her berth, and from the float\'s end as she rounds it, the gate is ahead of her: its line is at least forty and twenty metres on', r.bad.berthAhead === 0 && r.bad.floatEndAhead === 0, r.least);
  const short = standOffLegs(bay, water, 70, 420);
  ok('a long course (420 m) is still found whole from a gate that stands off, or the layer says what it could give', short.n === 12 && short.off.every((l) => lineLength(l.pts) <= 420.5) && (short.bad.short === 0 ? short.off.every((l) => Math.abs(lineLength(l.pts) - 420) < 1) : short.notes.length > 0), { short: short.bad.short, notes: short.notes.slice(0, 2) });
}

// ------------------------------------------------------------------ whole routes, for a month of winter and a month of summer
{
  const bad: Record<string, string[]> = { legs: [], unclear: [], join: [], gate: [], depth: [], course: [], finish: [], sites: [], notes: [] };
  const lens: Record<Length, number[]> = { dip: [], swim: [], voyage: [] };
  const shortBy: number[] = [];
  const turns: number[] = [];
  const finishes = new Set<string>();
  const asked: { easy: number[]; glide: number[] } = { easy: [], glide: [] };
  let routes = 0;
  const HOUR = 16.4;
  for (const date of datesOf(2027, [0, 6])) for (const length of ['dip', 'swim', 'voyage'] as Length[]) {
    const plan = compose({ date, length, mood: 'steady', events: DOLPHIN_EVENTS, allOut: true });
    const r = layRoute(bay, { plan, start: { x: 0, z: 66 }, hour: HOUR, rnd: mulberry32((plan.seed ^ 0x5bd1e995) >>> 0), needs: needsOf });
    routes++;
    const tag = `${date} ${length}`;
    if (r.legs.length !== plan.segments.length) { bad.legs.push(`${tag}: ${r.legs.length} legs for ${plan.segments.length} segments`); continue; }
    let lastGate: Pt | null = null;
    r.legs.forEach((leg, i) => {
      const seg = plan.segments[i];
      if (leg.pts.length < 2 || Math.abs(lineLength(leg.pts) - leg.length) > 1e-6) bad.legs.push(`${tag} leg ${i}: ${leg.pts.length} points, length ${leg.length}`);
      // (how long each easy stretch is against the time it was given, at the pace the route is written for)
      if (seg.kind !== 'event') (seg.kind === 'glide' ? asked.glide : asked.easy).push(leg.length / (seg.seconds * PACE[seg.effort === 'steady' ? 'steady' : 'easy']));
      const need = seg.kind === 'event' ? needsOf(seg.event!.id, seg.seconds) : {};
      // (a leg that only joins the end of the easy way to the gate may be a point: both ends at the site)
      if (leg.length > 0.01 && !clearLine(leg.pts)) bad.unclear.push(`${tag} leg ${i} (${seg.kind}${seg.event ? ' ' + seg.event.id : ''})`);
      if (i > 0) { const prev = r.legs[i - 1]; const d = dist(prev.pts[prev.pts.length - 1], leg.pts[0]); if (d > 1) bad.join.push(`${tag} leg ${i} starts ${d.toFixed(1)} m from the end of leg ${i - 1}`); }
      if (seg.kind === 'event') {
        if (!leg.gate) { bad.gate.push(`${tag} leg ${i}: ${seg.event!.id} has no gate`); return; }
        if (dist(leg.gate, leg.pts[0]) > 1 && !leg.course && dist(leg.gate, leg.pts[leg.pts.length - 1]) > 1) bad.gate.push(`${tag} leg ${i}: the gate is not on its leg`);
        if (need.depth !== undefined && water.depthAt(leg.gate.x, leg.gate.z) < need.depth) bad.depth.push(`${tag} ${seg.event!.id}: ${water.depthAt(leg.gate.x, leg.gate.z)} m at the gate, needs ${need.depth}`);
        if ((need.room ?? 0) > 0) {
          if (!leg.course) bad.course.push(`${tag} ${seg.event!.id}: no course`);
          else {
            shortBy.push(leg.length / need.room!);
            if (Math.abs(leg.length - need.room!) > 1) bad.course.push(`${tag} ${seg.event!.id}: course ${Math.round(leg.length)} m, asked ${Math.round(need.room!)}`);
            for (let q = 0; q <= leg.length; q += 2) { const at = pointAlong(leg.pts, q); if (!water.inWater(at.x, at.z) || water.depthAt(at.x, at.z) < (need.depth ?? 2.6) - 0.5) { bad.depth.push(`${tag} ${seg.event!.id}: ${water.depthAt(at.x, at.z)} m of water on a course that asks ${need.depth}`); break; } }
            turns.push(maxTurn(leg.pts));
          }
        }
        if (lastGate && dist(lastGate, leg.gate) < 5) bad.sites.push(`${tag}: ${seg.event!.id} starts where the event before it did`);
        lastGate = leg.gate;
      } else if (leg.gate || leg.course) bad.gate.push(`${tag} leg ${i}: an easy leg with a gate`);
    });
    const last = r.legs[r.legs.length - 1];
    const fin = r.finish;
    finishes.add(fin.id);
    if (!fin.finish || !fin.finish.hours.some(([lo, hi]) => HOUR >= lo && HOUR <= hi) || dist(last.pts[last.pts.length - 1], fin) > 1 || last.to !== fin.id) bad.finish.push(`${tag}: ends at ${fin.id} (${last.to})`);
    if (Math.abs(r.length - r.legs.reduce((s, l) => s + l.length, 0)) > 1e-6) bad.legs.push(`${tag}: length is not the sum of its legs`);
    for (const n of r.notes) bad.notes.push(`${tag}: ${n}`);
    lens[length].push(r.length);
  }
  ok(`a route has one leg for every segment of its outing (${routes} routes: January and July 2027, three lengths)`, bad.legs.length === 0, bad.legs.slice(0, 4));
  ok('every stretch of every leg is clear water', bad.unclear.length === 0, { n: bad.unclear.length, first: bad.unclear.slice(0, 4) });
  ok('each leg starts where the one before it ended', bad.join.length === 0, { n: bad.join.length, first: bad.join.slice(0, 4) });
  ok('every event has a gate, and no easy stretch has one', bad.gate.length === 0, bad.gate.slice(0, 4));
  ok('every gate stands in water as deep as its event asks, and its course is nowhere half a metre shallower', bad.depth.length === 0, { n: bad.depth.length, first: bad.depth.slice(0, 4) });
  const sb = [...shortBy].sort((a, b) => a - b);
  ok('an event that travels has a course of the length it asked for (to the metre), corners rounded', bad.course.length === 0, { n: bad.course.length, first: bad.course.slice(0, 3), courses: sb.length, shortest: sb.length ? +sb[0].toFixed(3) : null, median: sb.length ? +sb[Math.floor(sb.length / 2)].toFixed(3) : null });
  // (how sharply a course turns is not a rule; the numbers are here to be read)
  const tsort = [...turns].sort((a, b) => a - b);
  ok('most courses turn gently: four in five have no turn sharper than 1.2 rad, and fewer than one in six a turn over 2 rad', tsort.filter((x) => x <= 1.2).length >= tsort.length * 0.8 && tsort.filter((x) => x > 2).length < tsort.length / 6, { sharpestRad: +tsort[tsort.length - 1].toFixed(2), medianRad: +tsort[Math.floor(tsort.length / 2)].toFixed(2), under1_2rad: tsort.filter((x) => x <= 1.2).length, over2rad: tsort.filter((x) => x > 2).length, of: tsort.length });
  ok('the route ends at a finishing place that suits the hour', bad.finish.length === 0, { n: bad.finish.length, first: bad.finish.slice(0, 4), used: [...finishes] });
  ok('two events in a row never start at the same place', bad.sites.length === 0, bad.sites.slice(0, 4));
  ok('the bay gave every event what it asked: nothing to note', bad.notes.length === 0, { n: bad.notes.length, first: bad.notes.slice(0, 5) });
  const st = { dip: stats(lens.dip), swim: stats(lens.swim), voyage: stats(lens.voyage) };
  // a route's length is about its time at the pace it is laid for (easy stretches at 3.3 m/s, events at their own)
  ok('a route is of a length that its outing can cover: dip 0.4 to 1.2 km, swim 1 to 2.6 km, voyage 1.8 to 4.6 km', st.dip.min > 400 && st.dip.max < 1200 && st.swim.min > 1000 && st.swim.max < 2600 && st.voyage.min > 1800 && st.voyage.max < 4600, st);
  // (the first voyage played by body, 2026-12-09, ran 13:12 of a planned 17:25: wanders ended at four-fifths of what was asked, and rounding took a tenth more)
  const med = (xs: number[]): number => [...xs].sort((a, b) => a - b)[Math.floor(xs.length / 2)];
  const share = (xs: number[], lo: number): number => xs.filter((x) => x >= lo).length / xs.length;
  ok('an easy stretch is as long as the time it was given: nine in ten at least nine-tenths of it, and the middle one no more than a quarter over', med(asked.easy) >= 1 && med(asked.easy) <= 1.25 && share(asked.easy, 0.9) >= 0.9, { stretches: asked.easy.length, median: +med(asked.easy).toFixed(2), atLeastNineTenths: Math.round(100 * share(asked.easy, 0.9)), shortest: +Math.min(...asked.easy).toFixed(2), longest: +Math.max(...asked.easy).toFixed(2) });
  ok('the glide home goes where the hour says, so it is the one stretch that may be short: at least half its time on most days', med(asked.glide) >= 0.7 && share(asked.glide, 0.5) >= 0.9, { median: +med(asked.glide).toFixed(2), atLeastHalf: Math.round(100 * share(asked.glide, 0.5)), shortest: +Math.min(...asked.glide).toFixed(2) });
  // the easy legs: the pace they imply
  const p = compose({ date: '2027-01-09', length: 'swim', mood: 'steady', events: DOLPHIN_EVENTS });
  const a = layRoute(bay, { plan: p, start: { x: 0, z: 66 }, hour: HOUR, rnd: mulberry32(9), needs: needsOf }), b = layRoute(bay, { plan: p, start: { x: 0, z: 66 }, hour: HOUR, rnd: mulberry32(9), needs: needsOf });
  ok('the same plan and the same seed lay the same route', JSON.stringify(a) === JSON.stringify(b));
  const slow = layRoute(bay, { plan: p, start: { x: 0, z: 66 }, hour: HOUR, rnd: mulberry32(9), needs: needsOf, pace: 0.7 });
  const easyLen = (r: typeof a): number => r.legs.filter((_, i) => p.segments[i].kind !== 'event').reduce((s, l) => s + l.length, 0);
  ok('a slower swimmer\'s easy stretches are shorter', easyLen(slow) < easyLen(a), { nominal: Math.round(easyLen(a)), slow: Math.round(easyLen(slow)) });
  ok('the pace the route is written for is an easy one', PACE.easy < PACE.steady && PACE.steady < PACE.hard && PACE.easy > 2.5 && PACE.easy < 4);
  // the monthly run: the same course every time
  const withRun = [...DOLPHIN_EVENTS, LIGHTHOUSE];
  const courses = ['2027-01-03', '2027-02-11', '2027-07-20'].map((date) => {
    const plan = compose({ date, length: 'swim', mood: 'steady', events: withRun, monthly: 'lighthouse-run' });
    const r = layRoute(bay, { plan, start: { x: 0, z: 66 }, hour: HOUR, rnd: mulberry32(plan.seed), needs: needsOf });
    return { leg: r.legs[plan.peakIndex], notes: r.notes };
  });
  ok('the lighthouse run is the same course whatever the day: from the pier head out to the point', courses.every((c) => c.leg.course && JSON.stringify(c.leg.pts) === JSON.stringify(courses[0].leg.pts) && dist(c.leg.pts[0], bay.byId('pier')!) < 0.01 && c.leg.to === 'point' && c.notes.length === 0), { length: Math.round(courses[0].leg.length), notes: courses.map((c) => c.notes) });
  ok('and all of it is clear water', clearLine(courses[0].leg.pts));
}

// ------------------------------------------------------------------ finishing places
{
  ok('there is a finishing place for every hour the world can show', [8.6, 9, 10.8, 13, 15.2, 16.4, 17.4].every((h) => finishesFor(bay, h).length > 0), [9, 13, 17.4].map((h) => finishesFor(bay, h).map((a) => a.id)));
  ok('home water suits any hour, and a place that suits the hour comes before it', finishesFor(bay, 3).map((a) => a.id).join() === 'home' && finishesFor(bay, 17.4)[0].id !== 'home' && finishesFor(bay, 17.4).some((a) => a.id === 'home'));
  ok('every finishing place says which way to face and has a line to say', bay.anchors.filter((a) => a.finish).every((a) => Number.isFinite(a.finish!.face) && a.finish!.line.length > 8 && a.finish!.hours.every(([lo, hi]) => lo < hi)));
  const recent: string[] = [];
  const used: string[] = [];
  for (const date of datesOf(2027, [2]).slice(0, 14)) {
    const plan = compose({ date, length: 'swim', mood: 'steady', events: DOLPHIN_EVENTS });
    const r = layRoute(bay, { plan, start: { x: 0, z: 66 }, hour: 16.4, rnd: mulberry32(plan.seed), needs: needsOf, recentFinishes: recent });
    used.push(r.finish.id);
    recent.push(r.finish.id);
  }
  let repeats = 0;
  for (let i = 1; i < used.length; i++) if (used[i] === used[i - 1]) repeats++;
  ok('over a fortnight of evenings the outing ends in more than one place, and not in the same one twice running', new Set(used).size >= 2 && repeats === 0, { used, repeats });
}

done();
