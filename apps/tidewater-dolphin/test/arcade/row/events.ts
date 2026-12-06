// The rowing events (src/arcade/events/row/) — 03 Oars' area: the courses against Tidewater's own
// terrain, the ghost crews, and each event run from begin to end with a boat that is moved by hand.
//   npx tsx test/arcade/row/events.ts
import { ok, done } from '../_t';
import { REGATTA, DAY_GATE, PAR, along, pointOn, clearWater, farMark, ghostCrews, ghostAt, placeOf, markFor, markForPlace } from '../../../src/arcade/events/row/course';
import { Crossing, PowerTenEvent, Regatta, makeRowEvents, type RowBoat, type RowEnv } from '../../../src/arcade/events/row/events';
import { Run } from '../../../src/arcade/craft/row/run';
import type { Marker } from '../../../src/arcade/kernel/markers';
import { poolDemand, MARKER_POOL } from '../../../src/arcade/kernel/markers';
// @ts-expect-error plain JS (Tidewater's own terrain generator: pure CPU, about three seconds)
import { TerrainData } from '../../../vendor/tidewater/src/world/TerrainData.js';

const T = new TerrainData();
if (T.generate) T.generate();
const terrain = (x: number, z: number): number => T.heightAt(x, z);
const r2 = (x: number): number => Math.round(x * 100) / 100;

// ------------------------------------------------------------------ the courses, in real water
for (const id of ['rowboat', 'scull'] as const) {
  const c = REGATTA[id];
  let least = 99;
  for (let d = -30; d <= c.lengthM + 60; d += 5) for (const off of [-35, -21, -7, 7, 21, 35]) { const p = pointOn(c, d, off); least = Math.min(least, -terrain(p.x, p.z)); }
  ok(`the ${id}'s regatta course (${Math.round(c.lengthM)} m) has over 2.5 m of water across four lanes, the run-in and the run-out`, least > 2.5, r2(least));
}
ok('the rowboat races 250 m and the scull 500 m, from the same start line', Math.abs(REGATTA.rowboat.lengthM - 250) < 1e-6 && Math.abs(REGATTA.scull.lengthM - 500) < 1e-6 && REGATTA.scull.start.x === REGATTA.rowboat.start.x && REGATTA.scull.start.z === REGATTA.rowboat.start.z);
ok('the start line is 50 to 90 m from the west end of the float, clear of the seaplanes\' moorings', (() => { const d = Math.hypot(REGATTA.scull.start.x - 14, REGATTA.scull.start.z + 1.6); return d > 50 && d < 90; })());
ok('the day gate stands in open water between the float and the start line, on the way to it', -terrain(DAY_GATE.x, DAY_GATE.z) > 2 && along(REGATTA.scull, DAY_GATE).d < -15 && Math.abs(along(REGATTA.scull, DAY_GATE).off) < 2, r2(-terrain(DAY_GATE.x, DAY_GATE.z)));
ok('a boat can be rowed from the berths round the west end of the float to the gate', clearWater(terrain, { x: 27, z: -5 }, { x: 4, z: -6 }, 1) && clearWater(terrain, { x: 4, z: -6 }, { x: 4, z: 12 }, 1.2, 2) && clearWater(terrain, { x: 4, z: 12 }, DAY_GATE, 1.5, 3));
{
  const a = along(REGATTA.scull, pointOn(REGATTA.scull, 123, -9));
  ok('a point is found again from its distance along the course and its offset', Math.abs(a.d - 123) < 1e-6 && Math.abs(a.off + 9) < 1e-6, a);
}

// ------------------------------------------------------------------ the far mark of a crossing
{
  const sea = farMark(terrain, { x: 5, z: 40 }, 0, { near: 220, far: 340 });
  ok('from off the float, pointing out to sea, the far mark is 220 to 340 m ahead in open water', !!sea && sea.distance >= 220 && sea.distance <= 340 && sea.z > 200 && clearWater(terrain, { x: 5, z: 40 }, sea, 1.4, 5), sea);
  const shore = farMark(terrain, { x: 5, z: 40 }, Math.PI, { near: 220, far: 340 });
  ok('pointing at the beach, a mark is still found (round the compass), and not on the beach', !!shore && -terrain(shore.x, shore.z) > 1.4, shore && { x: Math.round(shore.x), z: Math.round(shore.z) });
  const named = farMark(terrain, { x: 5, z: 40 }, 0, { near: 220, far: 340, places: [{ id: 'bell', name: 'the bell buoy', x: 5, z: 300 }, { id: 'inland', name: 'the village', x: 40, z: -118 }] });
  ok('a named place in reach across open water is preferred, and the boat stops short of it', !!named && named.place === 'bell' && Math.abs(named.z - 286) < 1, named);
  ok('boxed in (in a pond), there is no mark', farMark((x, z) => (Math.hypot(x, z) < 40 ? -3 : 2), { x: 0, z: 0 }, 0) === null);
}

// ------------------------------------------------------------------ ghost crews
{
  const crews = ghostCrews(150, false);
  ok('three crews: one a little slower, one on the base time, one a little quicker', crews.length === 3 && crews[0].time > 150 && crews[1].time === 150 && crews[2].time < 150, crews.map((g) => g.time));
  ok('each covers the whole course in its own time, and none goes backwards', crews.every((g) => Math.abs(ghostAt(g, 500, g.time) - 500) < 1e-6 && ghostAt(g, 500, 0) === 0 && [...Array(50)].every((_, i) => ghostAt(g, 500, (i + 1) * 3) >= ghostAt(g, 500, i * 3))));
  ok('the one that goes out hard leads at 30 s and is last home; the one that comes through late is the other way about', ghostAt(crews[0], 500, 30) > ghostAt(crews[1], 500, 30) && ghostAt(crews[2], 500, 30) < ghostAt(crews[1], 500, 30) && crews[2].time < crews[0].time, crews.map((g) => r2(ghostAt(g, 500, 30))));
  ok('places: quicker than all three is first, slower than all three fourth', placeOf(140, crews) === 1 && placeOf(146, crews) === 2 && placeOf(155, crews) === 3 && placeOf(170, crews) === 4);
  ok('with a best on record the middle crew is that row, by name', ghostCrews(141, true)[1].name === 'Your best' && ghostCrews(141, true)[1].time === 141);
  ok('marks: three for first, none for fourth; and by thresholds for the others', markForPlace(1) === 3 && markForPlace(4) === 0 && markFor(8.5, PAR.scull.crossing) === 3 && markFor(6, PAR.scull.crossing) === 1 && markFor(2, PAR.scull.crossing) === 0);
}

// ------------------------------------------------------------------ the events, begin to end
interface Sim { boat: RowBoat; env: RowEnv; markers: Map<string, Marker>; out: { type: string; data: Record<string, unknown> }[]; best: Record<string, number> }
function sim(id: 'scull' | 'rowboat', x = 5, z = 40, psi = 0): Sim {
  const markers = new Map<string, Marker>(); const out: Sim['out'] = []; const best: Record<string, number> = {};
  const boat: RowBoat = { id, x, z, psi, speed: 0, strokes: 0, length: 1, quality: 1, rate: 0.4, distance: 0, run: new Run() };
  const env: RowEnv = {
    boat: () => boat, terrain, places: () => [], best: (k) => (k in best ? best[k] : null),
    saveBest: (k, v, lower) => { const better = !(k in best) || (lower ? v < best[k] : v > best[k]); if (better) best[k] = v; return better; },
    emit: (type, data) => out.push({ type, data }), setMarker: (m) => markers.set(m.id, m),
    clearMarkers: (p) => { for (const k of [...markers.keys()]) if (k.startsWith(p)) markers.delete(k); },
  };
  return { boat, env, markers, out, best };
}
/** row the boat toward a point at `speed`, a stroke every `period` s, for `seconds` or until `stop` */
function rowTo(s: Sim, e: { update(dt: number): void; finished: boolean }, to: () => { x: number; z: number } | null, v: number | ((t: number) => number), period: number, seconds: number, quality = 1): number {
  let t = 0, acc = 0;
  while (t < seconds && !e.finished) {
    const p = to();
    if (p) s.boat.psi = Math.atan2(p.x - s.boat.x, p.z - s.boat.z);
    const speed = typeof v === 'number' ? v : v(t);
    s.boat.speed = speed;
    s.boat.x += Math.sin(s.boat.psi) * speed / 30; s.boat.z += Math.cos(s.boat.psi) * speed / 30; s.boat.distance += speed / 30;
    acc += 1 / 30;
    if (acc >= period) { acc -= period; s.boat.strokes++; s.boat.run.stroke({ quality, length: quality >= 0.85 ? 1 : quality, rate: 1 / period, speed }); }
    s.boat.run.update(1 / 30, true);
    e.update(1 / 30);
    t += 1 / 30;
  }
  return t;
}

{
  // the crossing: long strokes
  const s = sim('scull');
  const e = new Crossing('scull', s.env);
  e.begin();
  ok('a crossing begins with a buoy on a far mark, and keeps the run from arming a power ten', e.phase === 'live' && s.markers.has('row:crossing:scull:buoy') && s.boat.run.noTen);
  const t = rowTo(s, e, () => e.target(), 3.2, 2.5, 200);
  ok('rowed at 3.2 m/s and 24 a minute it ends at the mark with eight metres to the stroke, marked by the scull\'s own thresholds', e.finished && Math.abs(e.number() - 8) < 0.4 && e.mark === markFor(8, PAR.scull.crossing) && e.mark >= 1, { t: r2(t), number: r2(e.number()), mark: e.mark });
  ok('it said so on the bus once, tidied its markers, and gave the run back', s.out.filter((o) => o.type === 'event:end').length === 1 && s.out.at(-1)!.data.mark === e.mark && s.markers.size === 0 && !s.boat.run.noTen, s.out.at(-1));
  ok('ticks carried the number on every stroke', s.out.filter((o) => o.type === 'event:tick').length > 20);
  ok('a best is kept, and a second crossing shows it', s.best['crossing:scull'] > 7 && (() => { const e2 = new Crossing('scull', s.env); e2.begin(); return (e2.view()!.footStrong ?? '').startsWith('best'); })());
  // short quick strokes get there too, for less
  const q = sim('scull'); const eq = new Crossing('scull', q.env); eq.begin();
  rowTo(q, eq, () => eq.target(), 3.2, 1.4, 200, 0.5);
  ok('the same crossing in short quick strokes (4.5 m to the stroke) earns less: no mark', eq.finished && eq.number() < 5 && eq.mark === 0 && eq.mark < e.mark, { number: r2(eq.number()), mark: eq.mark });
  // given up half way
  const g = sim('scull'); const eg = new Crossing('scull', g.env); eg.begin(); rowTo(g, eg, () => eg.target(), 3, 2.5, 30);
  ok('ended early it earns nothing and still says so once', eg.end() === 0 && eg.finished && g.out.filter((o) => o.type === 'event:end').length === 1);
  const rb = sim('rowboat'); const er = new Crossing('rowboat', rb.env); er.begin(); rowTo(rb, er, () => er.target(), 2.2, 2.4, 240);
  ok('the rowboat\'s crossing is a shorter one, with her own marks (5.3 m to the stroke)', er.finished && er.mark === markFor(er.number(), PAR.rowboat.crossing) && er.mark >= 2 && er.t < 130, { t: r2(er.t), number: r2(er.number()), mark: er.mark });
  const wrong = new Crossing('rowboat', s.env); wrong.begin();
  ok('a card for the other boat refuses, and says why', wrong.finished && !!wrong.refused && wrong.mark === 0, wrong.refused);
}
{
  // the power ten
  const s = sim('scull'); const e = new PowerTenEvent('scull', s.env);
  e.begin();
  const t = rowTo(s, e, () => null, 3, 2.0, 2.4); // the breath before it
  ok('a power ten gives a breath, then begins on the next stroke', e.phase === 'ready' && t > 2.3 && !s.boat.run.ten);
  rowTo(s, e, () => null, (tt) => Math.min(4.3, 3 + 0.07 * tt), 1.8, 40); // she gathers way through the ten
  ok('ten strokes later it ends with her speed at the tenth as the number', e.finished && e.number() > 3.4 && e.number() <= 4.3 && s.boat.run.lastTen !== null && s.boat.run.lastTen.strokes.length === 10, { number: r2(e.number()), strokes: s.boat.run.lastTen?.strokes.length });
  ok('the mark is from the speed (the scull: 3.5, 4.1, 4.6 m/s)', e.mark === markFor(e.number(), PAR.scull.ten), e.mark);
  ok('the view counted the strokes, then shows the speed', e.view()!.unit === 'm/s at the tenth' && e.view()!.value === e.number().toFixed(1));
  const idle = sim('scull'); const ei = new PowerTenEvent('scull', idle.env); ei.begin();
  for (let i = 0; i < 30 * 12; i++) { idle.boat.run.update(1 / 30, false); ei.update(1 / 30); }
  ok('nobody rowing: it is let go, with no mark', ei.finished && ei.mark === 0 && ei.number() === 0);
}
{
  // the regatta
  const s = sim('scull', 5, 20);
  const e = new Regatta('scull', s.env);
  e.begin();
  ok('a regatta sets its gates and the edges of the player\'s lane, within the marker pool', e.phase === 'approach' && s.markers.has('row:regatta:scull:start') && s.markers.has('row:regatta:scull:finish') && (() => { const d = poolDemand([...s.markers.values()]); return d.pylon <= 8 && d.float <= MARKER_POOL.float && d.float >= 30; })(), poolDemand([...s.markers.values()]));
  ok('with no best on record the crews are set against the boat\'s par', e.crews[1].time === PAR.scull.regatta, e.crews.map((g) => [g.name, g.time]));
  rowTo(s, e, () => e.target(), 3.6, 2.3, 10);
  ok('the clock does not run before the start line', e.phase === 'approach' && e.clock === 0 && along(e.course, s.boat).d < 0, { d: r2(along(e.course, s.boat).d) });
  rowTo(s, e, () => e.target(), 3.6, 2.3, 3);
  ok('it starts as she crosses it', e.phase === 'live' && e.clock > 0 && Math.abs(e.clock - along(e.course, s.boat).d / 3.6) < 0.05, { clock: r2(e.clock), d: r2(along(e.course, s.boat).d) });
  ok('the crews are drawn in their own lanes as she goes', ['Kestrel', 'Heron', 'Tern'].every((n) => s.markers.has(`row:regatta:scull:ghost:${n}`)) && Math.abs(along(e.course, s.markers.get('row:regatta:scull:ghost:Tern')!).off - 28) < 1e-6);
  rowTo(s, e, () => e.target(), 3.6, 2.3, 300);
  ok('500 m at 3.6 m/s takes 139 s: ahead of two crews, behind the quickest (second: two marks)', e.finished && Math.abs(e.time - 500 / 3.6) < 0.6 && e.place === 2 && e.mark === 2, { time: r2(e.time), place: e.place, mark: e.mark });
  ok('the time is kept as her best, and the next regatta races it by name', Math.abs(s.best['regatta:scull'] - e.time) < 0.06 && (() => { const e2 = new Regatta('scull', s.env); e2.begin(); return e2.crews[1].name === 'Your best' && Math.abs(e2.crews[1].time - s.best['regatta:scull']) < 1e-9; })());
  ok('everything it placed is gone', s.markers.size === 0 || [...s.markers.keys()].every((k) => !k.startsWith('row:regatta:scull:ghost')));
  // a slow row
  const w = sim('rowboat', 5, 20); const ew = new Regatta('rowboat', w.env); ew.begin();
  rowTo(w, ew, () => ew.target(), 1.6, 2.4, 400);
  ok('the rowboat\'s 250 m rowed at 1.6 m/s is fourth of four, with a time and no mark', ew.finished && ew.place === 4 && ew.mark === 0 && Math.abs(ew.time - 250 / 1.6) < 0.8, { time: r2(ew.time), place: ew.place });
  // never comes to the line
  const n = sim('scull', 5, 20); const en = new Regatta('scull', n.env); en.begin();
  for (let i = 0; i < 30 * 160; i++) en.update(1 / 30);
  ok('a boat that never comes to the start is let off after two and a half minutes', en.finished && en.mark === 0 && en.place === 0);
  // starting beyond the line: she has to come back behind it
  const b = sim('scull', 5, 90); const eb = new Regatta('scull', b.env); eb.begin();
  ok('begun beyond the start line, the cue sends her back behind it', eb.cue().includes('behind the start line') && along(eb.course, eb.target()!).d < -20);
  rowTo(b, eb, () => eb.target(), 3, 2.3, 60);
  ok('and from there she is sent through the gate: the race starts', eb.phase === 'live' && eb.clock > 0, { phase: eb.phase, d: r2(along(eb.course, b.boat).d) });
}
{
  const s = sim('scull');
  const all = makeRowEvents(s.env);
  ok('six cards: three events for each of the two boats, each with a unit, a length in seconds and an effort', all.length === 6 && new Set(all.map((e) => e.id)).size === 6 && all.every((e) => e.unit && e.seconds[0] > 0 && e.seconds[1] >= e.seconds[0] && ['easy', 'steady', 'hard'].includes(e.effort)), all.map((e) => e.id));
}

done();
