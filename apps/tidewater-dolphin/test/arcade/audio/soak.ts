// Thirty minutes of everything, on the counting stand-in: the dolphin's verb, an outing, each of
// the three aircraft through a whole sortie with ghosts on the course, both boats, both animals,
// the listener above and below. The graph must be the same size at the end of every lap as at the
// end of the first: no node is left behind, no voice is left running, no memory is kept for an
// aircraft that was left. (What it sounds like for thirty minutes is the offline render's job.)
import { ok, done } from '../_t';
import { flyTelemetry, makeRig, type Rig } from './_rig';

const rig = await makeRig({ pteranodonVoice: true, voiceOn: true });
const tick = async (): Promise<void> => { await new Promise((r) => setTimeout(r, 0)); };
const S = (o: unknown): Record<string, unknown> => o as Record<string, unknown>;
let events = 0;
const emit = (type: string, data: Record<string, unknown> = {}): void => { events++; rig.emit(type, data); };

async function dolphin(r: Rig, seconds: number): Promise<void> {
  let next = 0, n = 0;
  for (let t = 0; t < seconds; t += 0.5) {
    r.listener = { ...r.listener, y: t % 40 > 25 ? -6 : 1.5, underwater: t % 40 > 25, depth: t % 40 > 25 ? 6 : 0 };
    if (t >= next) { emit('kick', { rate: 1.1, quality: 0.5 + 0.4 * Math.sin(n) }); next += 0.9; n++; }
    const k = Math.round(t * 2) % 80;
    if (k === 10) emit('surge:tier', { tier: 1, direction: 'up' });
    if (k === 24) emit('surge:tier', { tier: 2, direction: 'up' });
    if (k === 30) emit('dive:start', { depth: 1 });
    if (k === 33) emit('coil:full', { depth: 3, coil: 1 });
    if (k === 36) { emit('dive:end', { burst: true, coil: 1 }); emit('burst', { power: 0.9, tier: 2, coil: 1, reach: 0 }); }
    if (k === 38) emit('air:start', { tier: 2, vy: 7, hop: false });
    if (k === 39) emit('air:apex', { metres: 3, spins: 0 });
    if (k === 41) emit('entry', { kind: n % 3 ? 'clean' : 'flat', chain: 1 });
    if (k === 50) emit('porpoise', { count: 1, speed: 7 });
    if (k === 60) emit('surge:tier', { tier: 0, direction: 'down' });
    r.step(0.5);
  }
}

async function sortie(r: Rig, craft: string): Promise<void> {
  r.listener = { ...r.listener, x: 0, y: 2, z: 0, underwater: false, depth: 0 };
  r.world.craft = { id: craft, kind: 'fly', t: flyTelemetry({ engine: false, rev: 0 }), pos: { x: 0, y: 0.5, z: -14 }, vel: { x: 0, y: 0, z: 0 } };
  emit('craft:board', { craft, kind: 'fly', name: craft });
  await tick(); r.step(2);
  r.world.craft.t = flyTelemetry({ engine: false, starting: true, rev: 0.11 }); emit('craft:engine', { craft, state: 'starting' }); r.step(2.2);
  r.world.craft.t = flyTelemetry({ engine: true, rev: 0.15 }); emit('craft:engine', { craft, state: 'on' }); r.step(6);
  const t0 = r.ctx.currentTime;
  r.step(14, 1 / 60, (t) => { const k = Math.min(1, (t - t0) / 14); r.world.craft!.t = flyTelemetry({ engine: true, rev: 0.15 + 0.85 * Math.min(1, k * 2), power: Math.min(1, k * 3), load: 1, mode: 'water', kmh: 160 * k, planing: Math.max(0, k * 2 - 0.6), spray: Math.sin(Math.PI * k) }); });
  emit('craft:takeoff', { craft });
  r.world.blocks.flyCourse = { ghosts: [{ label: 'Ama', x: 300, y: 40, z: -200, kmh: 400, yaw: 1 }, { label: 'Bo', x: -500, y: 60, z: 100, kmh: 380, yaw: 2 }] };
  r.world.blocks.flight = { damage: { engine: 0.1 }, buffet: 0.2 };
  for (let i = 0; i < 60; i++) {
    r.world.craft.t = flyTelemetry({ engine: true, rev: 0.8 + 0.25 * Math.sin(i / 5), power: 0.6 + 0.4 * Math.sin(i / 7), load: 0.5, mode: 'air', kmh: 400 + 100 * Math.sin(i / 9), view: i % 20 < 8 ? 'cockpit' : 'chase' });
    r.world.craft.pos = { x: i * 20, y: 80, z: -14 }; r.world.craft.vel = { x: 110, y: 0, z: 0 };
    if (i === 10) emit('flight:strain', { craft, on: true });
    if (i === 14) emit('flight:strain', { craft, on: false });
    if (i === 30) emit('fly:pylon', { craft, course: 'island', pylon: 1, clean: true, seconds: 30 });
    r.step(1);
  }
  r.world.blocks.flyCourse = { ghosts: [] };
  r.world.craft.t = flyTelemetry({ engine: true, rev: 0.3, power: 0, mode: 'air', kmh: 150 }); r.step(5);
  emit('craft:alight', { craft, hard: false, kmh: 120 });
  r.world.craft.t = flyTelemetry({ engine: true, rev: 0.15, power: 0, mode: 'water', kmh: 20 }); r.step(6);
  r.world.craft.t = flyTelemetry({ engine: false, rev: 0, mode: 'water', kmh: 0 }); emit('craft:engine', { craft, state: 'off' }); r.step(4);
  r.world.craft = null; emit('craft:leave', { craft, kind: 'fly', forced: false });
  delete r.world.blocks.flight;
  r.step(3);
}

async function row(r: Rig, boat: string, seconds: number): Promise<void> {
  r.world.craft = { id: boat, kind: 'row', t: { u: 0, wet: false }, pos: { x: 0, y: 0, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
  emit('craft:board', { craft: boat, kind: 'row', name: boat });
  await tick();
  for (let t = 0; t < seconds; t += 2.4) {
    r.world.craft.t = { u: 3, wet: true }; emit('row:catch', { craft: boat }); r.step(0.6);
    r.world.craft.t = { u: 3.4, wet: false }; emit('row:release', { craft: boat, speed: 3.4 }); r.step(0.4);
    emit('stroke', { craft: boat, force: 350, quality: 0.8, rate: 0.42, tier: 1 }); r.step(1.4);
  }
  r.world.craft = null; emit('craft:leave', { craft: boat, kind: 'row', forced: false });
  r.step(2);
}

async function fly(r: Rig, species: string, seconds: number): Promise<void> {
  r.world.craft = { id: species, kind: 'bird', t: {}, pos: { x: 0, y: 5, z: 0 }, vel: { x: 0, y: 0, z: 0 } };
  r.world.blocks.bird = { species, mode: 'air', x: 0, y: 5, z: 0, airspeed: species === 'butterfly' ? 2 : 13, agl: species === 'butterfly' ? 0.5 : 40, beating: true, shelter: 0.3, wind: 2, gust: 0, sun: 1, camber: 0.2, pitch: 0 };
  r.listener = { ...r.listener, x: 0, y: 5, z: 0.3 };
  emit('craft:board', { craft: species, kind: 'bird', name: species });
  await tick();
  for (let t = 0; t < seconds; t += 1) {
    emit('bird:beat', { species, craft: species, strength: 0.8, rate: 2, beats: 1 });
    if (t % 9 === 4) emit('bird:gust', { species, craft: species, strength: 3 });
    if (t % 14 === 7) { emit('bird:land', { species, craft: species, on: species === 'butterfly' ? 'flower' : 'ground', clean: true, speed: 1 }); emit('bird:rest', { species, craft: species, state: 'standing', on: 'ground' }); }
    if (t % 14 === 10) emit('bird:takeoff', { species, craft: species, from: 'ground' });
    r.step(1);
  }
  r.world.craft = null; delete r.world.blocks.bird;
  emit('craft:leave', { craft: species, kind: 'bird', forced: false });
  r.step(2);
}

rig.step(2);
const laps: { t: number; nodes: number; loops: number; shots: number; sources: number; decodedS: number }[] = [];
const crafts = ['m33', 's6b', 'mc72'];
for (let lap = 0; lap < 5; lap++) {
  emit('outing:start', { length: 'swim', seed: lap, date: '2026-12-20' });
  await dolphin(rig, 80);
  emit('outing:segment', { name: 'event', index: 2 }); emit('event:offer', { event: 'breach-line', body: 'dolphin' }); emit('event:accept', { event: 'breach-line' });
  await dolphin(rig, 40);
  emit('event:end', { event: 'breach-line', number: 7, mark: 2 }); emit('mark:earned', { on: 'breach-line', mark: 2 });
  await sortie(rig, crafts[lap % 3]);
  await row(rig, lap % 2 ? 'rowboat' : 'scull', 40);
  await fly(rig, 'butterfly', 30);
  await fly(rig, 'pteranodon', 30);
  emit('outing:glide', {}); await dolphin(rig, 20);
  emit('outing:end', { activeSec: 200, playSec: 360, length: 'swim' });
  rig.step(30); // the ending rings out, the last tails end
  const c = rig.audio.core.census;
  laps.push({ t: Math.round(rig.ctx.currentTime), nodes: rig.ctx.alive, loops: c.loops, shots: c.shots, sources: rig.ctx.live.size, decodedS: Math.round(rig.audio.bank.decodedSeconds) });
}
const last = laps[laps.length - 1];
ok(`${(last.t / 60).toFixed(1)} minutes played (${events} events, ${rig.ctx.started} sounds started, ${rig.ctx.finished} ended): five laps of dolphin, outing, a sortie in each aircraft, both boats, both animals`, last.t >= 30 * 60 && rig.ctx.started > 2000, laps);
ok('NO NODE GROWTH: the graph is the same size at the end of every lap', laps.every((l) => l.nodes === laps[0].nodes), laps.map((l) => l.nodes));
ok('no voice is left running: at the end of every lap the only sources alive are the loops that belong there (the music bed and its sister, the depth and temple layers)', laps.every((l) => l.shots === 0 && l.sources === l.loops && l.loops === laps[0].loops), laps.map((l) => `${l.shots} shots, ${l.sources} sources, ${l.loops} loops`));
ok(`never more than ${rig.ctx.maxLive} sources at once (the M.C.72 with two ghosts on the course is the most), and every sound that started has ended or is one of those loops`, rig.ctx.maxLive < 190 && rig.ctx.started - rig.ctx.finished === last.sources, { maxLive: rig.ctx.maxLive, started: rig.ctx.started, finished: rig.ctx.finished });
ok('an aircraft that was left does not stay decoded: memory for decoded sound is the same at the end of every lap', laps.every((l) => Math.abs(l.decodedS - laps[0].decodedS) < 300), laps.map((l) => l.decodedS));
const perFrame = rig.ctx.automation / (last.t * 60);
ok(`parameters are only moved when their value moves: ${perFrame.toFixed(1)} automation calls a frame on average over the whole run`, perFrame < 40, { perFrame: +perFrame.toFixed(2) });
ok('the list of what was heard is bounded (it is a ring, not a log)', rig.audio.heard.length <= 400);
ok('nothing arrived that sound had not been told about', rig.audio.unknown.size === 0, [...rig.audio.unknown.keys()]);
const st = S(rig.audio.state());
ok('the state block is small and plain (it is read thirty times a second by a playtest)', JSON.stringify(st).length < 2500, JSON.stringify(st).length);
done();
