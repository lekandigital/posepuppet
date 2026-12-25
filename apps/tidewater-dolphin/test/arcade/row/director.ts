// The rowing cards as 02's director runs them (03 Oars, 2026-12-25): the time it gives a race, the
// line a race is rowed down inside an outing, the sea a card suits. The director ends an event when
// its time is up, gives one up when the boat is 75 m from the course it laid, and offers a card that
// asks for calm only on a calm day: a regatta that ignores any of the three cannot be finished or
// is offered in the wrong water (found by reading 02's code, then played: docs/arcade/03-oars.md,
// "Stage B").
//
// The first part needs nothing but rowing's own files. The second part is run only in a tree that
// holds 02's director (the First Light candidates and their trials): it puts the real cards to the
// real composer and to the director's own rule for the sea. The third runs the director's line over
// the Moanara world's terrain where the tree has that world.
//   npx tsx test/arcade/row/director.ts
import { existsSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, done } from '../_t';
import { DIRECTOR_LINE, DIRECTOR_LINE_PTS, PAR, REGATTA, along, laneAlong, pointOn, type Lane, type P2 } from '../../../src/arcade/events/row/course';
import { DIRECTOR_RACE_M, Regatta, makeRowEvents, type RowBoat, type RowEnv } from '../../../src/arcade/events/row/events';
import { Run } from '../../../src/arcade/craft/row/run';
import type { Marker } from '../../../src/arcade/kernel/markers';
// @ts-expect-error plain JS (Tidewater's own terrain generator: pure CPU, about three seconds)
import { TerrainData } from '../../../vendor/tidewater/src/world/TerrainData.js';
// @ts-expect-error plain JS
import { RowWater } from '../../../src/arcade/craft/row/water.js';

(globalThis as unknown as { GPUBufferUsage: unknown }).GPUBufferUsage ??= { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, VERTEX: 8, INDEX: 16, INDIRECT: 32, UNIFORM: 64 };
const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '..', '..', '..');
const T = new TerrainData();
if (T.generate) T.generate();
const legacy = (x: number, z: number): number => T.heightAt(x, z);
const r2 = (x: number): number => Math.round(x * 100) / 100;

interface Sim { boat: RowBoat; env: RowEnv; markers: Map<string, Marker>; out: { type: string; data: Record<string, unknown> }[]; best: Record<string, number> }
function sim(id: 'scull' | 'rowboat', x: number, z: number, psi = 0, terrain = legacy): Sim {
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
/** row her down her lane at `v` m/s as the director would: update the card each frame until it is done or `seconds` are up (then the director ends it) */
function race(s: Sim, e: Regatta, v: number, seconds: number): { t: number; cut: boolean; offMost: number; fromLine: number } {
  let t = 0, offMost = 0, fromLine = 0;
  const dt = 1 / 30;
  while (t < seconds && !e.done()) {
    const to = e.target();
    if (to) s.boat.psi = Math.atan2(to.x - s.boat.x, to.z - s.boat.z);
    s.boat.speed = v; s.boat.x += Math.sin(s.boat.psi) * v * dt; s.boat.z += Math.cos(s.boat.psi) * v * dt;
    e.update(dt); t += dt;
    offMost = Math.max(offMost, Math.abs(along(e.lane, s.boat).off));
    fromLine = Math.max(fromLine, distToLine(DIRECTOR_LINE_PTS, s.boat));
  }
  const cut = !e.done();
  if (cut) e.end(); // the director: the time it gave is up
  return { t, cut, offMost, fromLine };
}
/** metres from a point to a line of points */
function distToLine(pts: readonly P2[], p: P2): number {
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const a = pts[i], b = pts[i + 1], dx = b.x - a.x, dz = b.z - a.z, L2 = dx * dx + dz * dz;
    const u = Math.min(1, Math.max(0, ((p.x - a.x) * dx + (p.z - a.z) * dz) / L2));
    best = Math.min(best, Math.hypot(p.x - a.x - dx * u, p.z - a.z - dz * u));
  }
  return best;
}
/** the least water across four lanes of a course, its run-in and its run-out */
function leastWater(terrain: (x: number, z: number) => number, c: Lane): number {
  let least = 99;
  for (let d = -30; d <= c.lengthM + 40; d += 5) for (const off of [-35, -21, -7, 7, 21, 35]) { const p = pointOn(c, d, off); least = Math.min(least, -terrain(p.x, p.z)); }
  return least;
}
const gate = { x: DIRECTOR_LINE_PTS[0].x, z: DIRECTOR_LINE_PTS[0].z, psi: Math.atan2(DIRECTOR_LINE_PTS[1].x - DIRECTOR_LINE_PTS[0].x, DIRECTOR_LINE_PTS[1].z - DIRECTOR_LINE_PTS[0].z) };
const ctx = (): never => ({ seconds: 110, site: { ...gate }, course: DIRECTOR_LINE_PTS.map((p) => ({ ...p })) } as never);

// ------------------------------------------------------------------ the director's line
{
  const a = DIRECTOR_LINE_PTS[0], b = DIRECTOR_LINE_PTS[DIRECTOR_LINE_PTS.length - 1];
  const len = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
  const bend = Math.max(...DIRECTOR_LINE_PTS.map((p) => Math.abs(-(p.x - a.x) * uz + (p.z - a.z) * ux)));
  ok('the director\'s line is five of its anchors by name, 258 m between its ends, no anchor more than 4 m off the straight', DIRECTOR_LINE.length === 5 && DIRECTOR_LINE_PTS.length === 5 && Math.abs(len - 258.2) < 0.5 && bend < 4, { len: r2(len), bend: r2(bend) });
  const l = laneAlong(gate, [...DIRECTOR_LINE_PTS], 500, 14)!;
  ok('lanes laid along it are 250 m (what the line holds, in whole fifties), from the gate, down the line', !!l && l.lengthM === DIRECTOR_RACE_M && l.start.x === gate.x && l.start.z === gate.z && Math.abs(l.psi - Math.atan2(ux, uz)) < 1e-9, l && { lengthM: l.lengthM, psiDeg: r2(l.psi * 57.2958) });
  ok('a rowboat\'s race along it is her own 250 m, never more', laneAlong(gate, [...DIRECTOR_LINE_PTS], REGATTA.rowboat.lengthM, 14)!.lengthM === 250);
  ok('a course that bends is not a regatta course, nor one too short to race', laneAlong(gate, [{ x: 2, z: 78 }, { x: 60, z: 160 }, { x: 12, z: 336 }], 500, 14) === null && laneAlong(gate, [{ x: 2, z: 78 }, { x: 4, z: 190 }], 500, 14) === null);
  ok('the line has over 2.5 m of water across four lanes, its run-in and its run-out (the original island)', leastWater(legacy, l) > 2.5, r2(leastWater(legacy, l)));
}

// ------------------------------------------------------------------ a regatta begun by the director
for (const id of ['scull', 'rowboat'] as const) {
  const s = sim(id, gate.x, gate.z + 0.5, gate.psi);
  const e = new Regatta(id, s.env);
  const asks = e.course();
  ok(`the ${id}'s regatta asks the director for its own line by name, and for the 250 m it holds`, asks.room === 250 && asks.depth >= 2 && asks.via.join() === DIRECTOR_LINE.join(), asks);
  e.begin(ctx());
  ok(`begun at the director's gate with that course, the ${id} races 250 m down it, the clock running at once`, e.phase === 'live' && e.lane.lengthM === 250 && e.lane.start.x === gate.x && e.lane.start.z === gate.z, { phase: e.phase, lengthM: e.lane.lengthM });
  const par = (PAR[id].regatta * 250) / REGATTA[id].lengthM;
  ok(`with no best on record her crews are set against the par for that length (${r2(par)} s)`, Math.abs(e.crews[1].time - par) < 1e-9 && e.crews[0].time > par && e.crews[2].time < par, e.crews.map((g) => r2(g.time)));
  // a rower a quarter slower than par still has to cross the line inside the time the card tells the director to give
  const slow = 250 / (par * 1.25);
  const out = race(s, e, slow, e.seconds[0]);
  ok(`rowed a quarter slower than par (${r2(slow)} m/s) she crosses the line inside the ${e.seconds[0]} s the card tells the director to give`, !out.cut && e.finished && e.time > 0 && e.time <= e.seconds[0] && e.place === 4, { time: r2(e.time), place: e.place, given: e.seconds[0] });
  ok('and she was never more than a few metres from the course the director laid (it gives an event up at 75 m)', out.fromLine < 8 && out.offMost < 1, { fromTheDirectorsLine: r2(out.fromLine), offHerLane: r2(out.offMost) });
  const key = id === 'scull' ? 'regatta@250' : 'regatta:rowboat';
  ok(`her time is kept under "${key}"${id === 'scull' ? ': a 250 m time is never her 500 m best' : ' (250 m is the rowboat\'s own course)'}`, typeof s.best[key] === 'number' && (id !== 'scull' || s.best['regatta'] === undefined), Object.keys(s.best));
  // at a regular rower's pace by body (12-09: 3.45 m/s in the scull, 2.21 in the rowboat) there is time in hand
  const s2 = sim(id, gate.x, gate.z + 0.5, gate.psi), e2 = new Regatta(id, s2.env);
  e2.begin(ctx());
  const reg = race(s2, e2, id === 'scull' ? 3.45 : 2.21, e2.seconds[0]);
  ok(`a regular rower finishes with time in hand and a place among the crews (${r2(e2.time)} s of ${e2.seconds[0]})`, !reg.cut && e2.finished && e2.mark >= 0 && e2.place >= 1 && e2.place <= 4 && e2.time < e2.seconds[0] - 15, { time: r2(e2.time), place: e2.place, mark: e2.mark });
}
{
  // what was wrong, kept as a check: the times the cards carried until 2026-12-25 against the races they named
  const s = sim('scull', 5, 60.5), e = new Regatta('scull', s.env);
  e.begin({ site: { x: 5, z: 60, psi: 0 } } as never);
  const cut = race(s, e, 3.45, 110);
  ok('the scull\'s 500 m (a gate and no course: straight on from it) is NOT rowed in 110 s by a regular rower: the director would end it about 120 m short', e.lane.lengthM === 500 && cut.cut && e.mark === 0 && along(e.lane, s.boat).d < 400, { rowed: Math.round(along(e.lane, s.boat).d) });
  const w = sim('rowboat', gate.x, gate.z + 0.5, gate.psi), ew = new Regatta('rowboat', w.env);
  ew.begin(ctx());
  const cutW = race(w, ew, 2.21, 90);
  ok('the rowboat\'s 250 m is NOT rowed in the 90 s the card carried until today (a regular rower is 50 m short)', cutW.cut && ew.mark === 0 && along(ew.lane, w.boat).d < 205, { rowed: Math.round(along(ew.lane, w.boat).d) });
}

// ------------------------------------------------------------------ the sea each card suits
{
  const cards = makeRowEvents(sim('scull', 5, 40).env);
  const cond = Object.fromEntries(cards.map((c) => [c.id, c.conditions]));
  ok('one card asks for a calm sea: the scull\'s regatta. The scull\'s crossing and power ten, and every card of the rowboat, are offered in any sea', cond['regatta'] === 'calm' && cards.filter((c) => c.id !== 'regatta').every((c) => c.conditions === 'any'), cond);
  ok('both regattas are named without a length (the length is the line they are given)', cards.filter((c) => c.id.startsWith('regatta')).every((c) => c.name === 'The regatta'));
}

// ------------------------------------------------------------------ the water query: rowing asks for its two points when it installs
{
  // the engine's query as far as an owner sees it: 64 points, named holders, an error when they run out
  const engine = (count: number): { count: number; version: number; holders: Record<string, number>; allocate(name: string, n: number): number; setPoint(): void; cpuValid: boolean } => ({
    count, version: 7, holders: {}, cpuValid: false, setPoint() { /* not read here */ },
    allocate(name: string, n: number) { if (name in this.holders) return -2; if (this.count + n > 64) throw new Error('WaterQuery: out of slots'); const at = this.count; this.holders[name] = n; this.count += n; return at; },
  });
  // First Light's candidate A, in the order the modules install: the engine's own 44 with the camera, the dolphin 1, the fleet 7
  const skim = (q: ReturnType<typeof engine>): number => { const n = Math.min(12, 64 - q.count - 4); if (n >= 3) q.allocate('flight-skim', n); return n >= 3 ? n : 0; };
  const current = (q: ReturnType<typeof engine>): number => { for (const n of [9, 6, 4, 3, 2, 1]) { try { q.allocate('current', n); return n; } catch { /* fewer */ } } return 0; };
  const late = engine(52), wLate = new RowWater();
  const j = wLate.job(); j.want = true;
  const sk1 = skim(late), cu1 = current(late);
  wLate.step(late);
  ok(`asked for on a boat's first frame (as until today), in a build with 02's director of 2026-12-25 rowing is refused: the skim takes 8, the current the 4 it leaves, and there are none`, sk1 === 8 && cu1 === 4 && wLate.slot === -1 && late.count === 64 && !('arcade:row' in late.holders), { skim: sk1, current: cu1, rowing: wLate.slot });
  const early = engine(52), wEarly = new RowWater();
  const slot = wEarly.reserve(early);
  const sk2 = skim(early), cu2 = current(early);
  const j2 = wEarly.job(); j2.want = true;
  wEarly.step(early); wEarly.reserve(early);
  ok(`asked for when rowing installs (order 30, before the skim at 45 and the director at 80) it has its two, the skim's own rule takes 6 and the current still finds 4: 64 of 64, nobody refused`, slot === 52 && wEarly.slot === 52 && sk2 === 6 && cu2 === 4 && early.count === 64 && early.holders['arcade:row'] === 2, { rowing: slot, skim: sk2, current: cu2, count: early.count });
  const full = engine(64), wFull = new RowWater();
  ok('with no room it is refused once, says so by its slot, and never asks again', wFull.reserve(full) === -1 && wFull.reserve(full) === -1 && !wFull.available());
}

// ------------------------------------------------------------------ with 02's director in the tree: its composer and its rule for the sea
const composeFile = resolve(APP, 'src', 'arcade', 'director', 'compose.ts');
const eventsFile = resolve(APP, 'src', 'arcade', 'director', 'events.ts');
if (existsSync(composeFile) && existsSync(eventsFile)) {
  // (paths in variables: this branch's own type check must not look for files only a merged tree has)
  const C = await import(composeFile) as { compose(inp: Record<string, unknown>): { totalSec: number }; timeline(p: unknown): { event: string | null; seconds: number; peak: boolean }[] };
  const E = await import(eventsFile) as { suitsTheSea(card: { conditions?: 'calm' | 'any' }, swell: number | null): boolean; CALM_SWELL: number };
  const cards = makeRowEvents(sim('scull', 5, 40).env);
  const choice = (c: (typeof cards)[number]): Record<string, unknown> => ({ id: c.id, name: c.name, body: c.body, effort: c.effort, seconds: c.seconds, usesLegs: c.usesLegs, unit: c.unit });
  const easy = { id: 'narrows', name: 'The narrows', body: 'dolphin', effort: 'easy', seconds: [30, 60], usesLegs: false, unit: 'm' };
  for (const id of ['regatta', 'regatta:rowboat']) {
    const card = cards.find((c) => c.id === id)!;
    const boat = card.body as 'scull' | 'rowboat';
    const need = ((PAR[boat].regatta * 250) / REGATTA[boat].lengthM) * 1.25;
    const given: number[] = [];
    for (const length of ['swim', 'voyage']) for (const mood of ['calm', 'steady', 'lively']) for (const date of ['2026-12-19', '2026-12-25', '2027-01-03']) {
      const row = C.timeline(C.compose({ date, length, mood, events: [choice(card), easy] })).find((r) => r.event === id);
      if (row) given.push(row.seconds);
    }
    ok(`02's composer gives the ${id} at least the ${Math.round(need)} s a rower a quarter slower than par needs over 250 m, in every swim and voyage it is in (18 composed)`, given.length === 18 && Math.min(...given) >= need, { least: Math.min(...given), most: Math.max(...given), n: given.length });
  }
  const scull = cards.find((c) => c.id === 'regatta')!, boat = cards.find((c) => c.id === 'regatta:rowboat')!;
  ok('by the director\'s own rule the scull\'s regatta is offered on a calm day (swell 0.23), not on today\'s (0.49) nor in a long swell (0.88); before the world has said anything it is offered', E.suitsTheSea(scull, 0.23) && E.suitsTheSea(scull, E.CALM_SWELL) && !E.suitsTheSea(scull, 0.49) && !E.suitsTheSea(scull, 0.88) && E.suitsTheSea(scull, null));
  ok('and the rowboat\'s regatta, both crossings and both power tens in any of them: rough water is not taken away', [0.23, 0.49, 0.88, null].every((sw) => cards.filter((c) => c.id !== 'regatta').every((c) => E.suitsTheSea(c, sw))) && E.suitsTheSea(boat, 0.88));
} else console.log('note (no director in this tree: its composer and its rule for the sea are checked in a merged tree)');

// ------------------------------------------------------------------ the Moanara world, where the tree has it
const layoutFile = resolve(APP, 'src', 'archipelago', 'layout.js');
if (existsSync(layoutFile)) {
  const lay = await import(layoutFile) as { applyMoanaraLayout(W: unknown, pkg: unknown): void; COAST_URL?: string };
  const terr = await import(resolve(APP, 'src', 'archipelago', 'ArchipelagoTerrainData.js')) as { ArchipelagoTerrainData: new (pkg: unknown) => { heightAt(x: number, z: number): number } };
  const { WORLD } = await import(resolve(APP, 'vendor', 'tidewater', 'src', 'world', 'WorldLayout.js')) as { WORLD: unknown };
  const pkg = JSON.parse(readFileSync(resolve(APP, 'public', lay.COAST_URL ?? 'world/moanara/coast.json'), 'utf8'));
  lay.applyMoanaraLayout(WORLD, pkg);
  const M = new terr.ArchipelagoTerrainData(pkg);
  const moanara = (x: number, z: number): number => M.heightAt(x, z);
  const l = laneAlong(gate, [...DIRECTOR_LINE_PTS], 500, 14)!;
  ok('in the Moanara Isles the director\'s line has over 2.5 m of water across four lanes, its run-in and its run-out', leastWater(moanara, l) > 2.5, r2(leastWater(moanara, l)));
  for (const id of ['rowboat', 'scull'] as const) ok(`and the ${id}'s bay course (${Math.round(REGATTA[id].lengthM)} m) has over 2.5 m there too`, leastWater(moanara, REGATTA[id]) > 2.5, r2(leastWater(moanara, REGATTA[id])));
  const s = sim('scull', gate.x, gate.z + 0.5, gate.psi, moanara), e = new Regatta('scull', s.env);
  e.begin(ctx());
  ok('begun by the director there, the scull races the same 250 m', e.phase === 'live' && e.lane.lengthM === 250);
} else console.log('note (no Moanara world in this tree: the line over its terrain is checked in a merged tree)');

done();
