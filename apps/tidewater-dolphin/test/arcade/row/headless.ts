// Rowing by body, without a page (03 Oars' area): the synthetic performer's landmarks go through
// the real continuity filter and the real body-input core (with the rowing profile), the signal
// goes to the real craft (src/arcade/craft/row/RowingBoat.js: its readIntent, the follow rower, the
// physics, the run, the oars' pivots), and the real event cards read the craft. What is NOT here:
// the renderer, the fleet's boarding and camera, the interface, the float's colliders. So this
// shows that a body of a given kind can row, steer, stop, build run, take a power ten and finish
// each event through the real input chain; it shows nothing about how any of it looks.
//
// Written on 2026-12-08, when the Mac's disk was under the harness's floor and no game could be
// run: it is the nearest thing to the row-* policies that needs no browser, and it stays as a
// regression test (about ten simulated minutes; it takes a few seconds).
//   npx tsx test/arcade/row/headless.ts
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, done } from '../_t';
import { createBodyInputCore, type BodySignal } from '@bodyarcade/body-input';
import { PoseContinuity } from '../../../../../packages/pose-runtime/src/continuity';
// @ts-expect-error plain JS shared with the harness
import { createPerformer } from '../../../../../tools/playtest/lib/performer.mjs';
// @ts-expect-error plain JS (the craft is written against Tidewater's engine)
import { RowingCraft } from '../../../src/arcade/craft/row/RowingBoat.js';
// @ts-expect-error plain JS
import { Group, Vector3, setPose } from '../../../src/arcade/world/kit.js';
// @ts-expect-error plain JS (Tidewater's own terrain generator)
import { TerrainData } from '../../../vendor/tidewater/src/world/TerrainData.js';
import { Bus } from '../../../src/arcade/kernel/bus';
import { Flags } from '../../../src/arcade/kernel/flags';
import rowFlags from '../../../src/arcade/craft/row/row.flags';
import { BOATS, bladeAt, gripAt } from '../../../src/arcade/craft/row/boats';
import { Crossing, PowerTenEvent, Regatta, type RowEnv } from '../../../src/arcade/events/row/events';
import { REGATTA } from '../../../src/arcade/events/row/course';
import type { Marker } from '../../../src/arcade/kernel/markers';

const APP = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const T = new TerrainData();
if (T.generate) T.generate();
const terrain = (x: number, z: number): number => T.heightAt(x, z);
const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
const r2 = (x: number): number => Math.round(x * 100) / 100;
const mean = (a: number[]): number => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : 0);
type Boat = 'scull' | 'rowboat';
type Persona = 'regular' | 'whole' | 'lazy' | 'seated';

/** the boat's node tree from her GLB, without meshes: the craft turns these pivots and reads the grips and blades from them */
function modelOf(id: Boat): { root: unknown; nodes: Record<string, unknown>; node(n: string): unknown; maskGeometry: null } {
  const b = readFileSync(join(APP, 'public/models/arcade/row', `${id}.glb`));
  const doc = JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as { nodes: { name?: string; children?: number[]; translation?: number[]; rotation?: number[]; scale?: number[] }[]; scenes: { nodes: number[] }[] };
  const nodes: Record<string, unknown> = {};
  const build = (i: number): unknown => {
    const n = doc.nodes[i], g = new Group();
    g.name = n.name ?? '';
    if (n.translation) g.position.set(n.translation[0], n.translation[1], n.translation[2]);
    if (n.rotation) g.quaternion.set(n.rotation[0], n.rotation[1], n.rotation[2], n.rotation[3]);
    if (n.scale) g.scale.set(n.scale[0], n.scale[1], n.scale[2]);
    if (n.name) nodes[n.name] = g;
    for (const c of n.children ?? []) g.add(build(c));
    return g;
  };
  const root = new Group();
  for (const r of doc.scenes[0].nodes) root.add(build(r));
  return { root, nodes, node: (n: string) => nodes[n] ?? null, maskGeometry: null };
}

interface Rig {
  craft: InstanceType<typeof RowingCraft>;
  bus: Bus;
  heard: { type: string; t: number; data: Record<string, unknown> }[];
  /** what the craft hands the host each frame (the host puts `catch` on the bus as `row:catch`) */
  hosted: { type: string; t: number }[];
  splashes: number;
  /** row for `seconds` with what `drive` asks of the body each step; returns false from drive to stop */
  run(seconds: number, drive: (t: number) => Record<string, unknown> | null): void;
  signal(): BodySignal | null;
  t: number;
  /** the wind over the water, m/s (world x, z): calm unless a check sets it */
  wind: { x: number; z: number };
  /** the sea amidships as the fleet gives it: flat unless a check sets it */
  sea: { h: number; nx: number; ny: number; nz: number };
  /** the sea where the camera is, as the fleet gives it (ctx.waterH) */
  camSea: number;
}

/** a player aboard a boat: performer → continuity → body-input (rowing profile, upright taken as the standing start does) → craft */
function aboard(id: Boat, persona: Persona, qs = '', at?: { x: number; z: number; psi: number }, app: Record<string, unknown> = {}): Rig {
  const time = { t: 0 };
  const bus = new Bus({ t: () => time.t, ms: () => time.t * 1000 });
  const heard: Rig['heard'] = [];
  bus.onAny((e) => heard.push({ type: e.type, t: e.t, data: e.data as Record<string, unknown> }));
  const hosted: Rig['hosted'] = [];
  const world = {
    app, scene: { add() {} }, mats: { wood: {}, hard: {} }, baseUrl: '',
    berths: { scull: { x: 27, z: -3.77, psi: -Math.PI / 2 }, rowboat: { x: 41.5, z: -3.77, psi: -Math.PI / 2 } },
    kernel: { flags: new Flags(new URLSearchParams(qs), rowFlags) },
  };
  const craft = new RowingCraft(id, world, modelOf(id));
  const core = createBodyInputCore();
  const cont = new PoseContinuity();
  cont.enabled = true;
  const perf = createPerformer(persona === 'seated' ? { framing: 'upper' } : {});
  let sig: BodySignal | null = null;
  const push = (cmd: Record<string, unknown>): void => {
    const { frame } = perf.step(1 / 30, cmd);
    const c = cont.apply(frame.world, frame.norm, frame.tsMs);
    sig = core.push({ tsMs: frame.tsMs, world: c ? c.world : null, norm: c ? c.norm : null });
  };
  // the standing start: stand tall, upright is taken, and only then the rowing profile (as on boarding)
  for (let i = 0; i < 60; i++) push({});
  core.recenter();
  core.setConfig({ events: { recenter: { armsOutMin: 2 } } });
  core.setConfig(craft.bodyConfig());
  const wind = { x: 0, z: 0 }, seaMid = { h: 0, nx: 0, ny: 1, nz: 0 };
  const rig: Rig = { craft, bus, heard, hosted, splashes: 0, t: 0, signal: () => sig, run: () => {}, wind, sea: seaMid, camSea: 0 };
  const ctx = {
    keys: { down: () => false, hit: () => false }, signal: null as BodySignal | null, frame: null, now: 0, source: 'body', keyboardUntil: 0,
    events: [] as Record<string, unknown>[], bus, terrain, colliders: { resolveCapsule() {} },
    spray: { emit() { rig.splashes++; } }, wind, get waterH() { return rig.camSea; }, water: () => seaMid,
  };
  craft.moor();
  craft.enter(ctx);
  craft.pushOff = 0;
  if (at) { craft.s.x = at.x; craft.s.z = at.z; craft.s.psi = at.psi; }
  let frameNo = 0;
  rig.run = (seconds, drive) => {
    const end = rig.t + seconds;
    while (rig.t < end) {
      if (frameNo % 2 === 0) { const cmd = drive(rig.t); if (cmd === null) return; push(cmd); }
      frameNo++;
      ctx.signal = sig;
      ctx.now = rig.t;
      craft.update(1 / 60, ctx, true);
      for (const e of ctx.events.splice(0)) hosted.push({ type: String(e.type), t: rig.t });
      rig.t += 1 / 60;
      time.t = rig.t;
    }
  };
  return rig;
}

/** what a body of each kind does to row at `spm`, leaning `lean` degrees (the row-outing policy's own stroke) */
const wholePhase = { ph: 0, t: 0 };
function stroke(persona: Persona, t: number, spm: number, lean = 0, easy = false): Record<string, unknown> {
  if (persona === 'whole' && !easy) {
    // (the phase is carried, so that a change of rate does not jump the body)
    const dt = t - wholePhase.t;
    wholePhase.ph = dt > 0 && dt < 0.2 ? (wholePhase.ph + (dt * spm) / 60) % 1 : 0.4;
    wholePhase.t = t;
    const ph = wholePhase.ph;
    return { pose: ph < 0.36 ? { leanX: lean, handsFwd: 0, crouch: 0, leanY: -4 } : { leanX: lean, handsFwd: 1, crouch: 0.5, leanY: 10 } };
  }
  return { pose: { leanX: lean }, row: { spm, amp: persona === 'lazy' ? 0.5 : easy ? 0.6 : 1 } };
}
const steer = (c: { s: { x: number; z: number; psi: number } }, x: number, z: number): { e: number; lean: number } => {
  let e = Math.atan2(x - c.s.x, z - c.s.z) - c.s.psi;
  e = Math.atan2(Math.sin(e), Math.cos(e));
  return { e, lean: clamp(-e * 22, -12, 12) };
};

// ------------------------------------------------------------------ straight rowing, by kind of rower
const steady: Record<string, { speed: number; tier: number; made: number; counted: number; quality: number; length: number; hinge: number; armed: boolean; mps: number }> = {};
for (const [id, persona, spm] of [['scull', 'regular', 26], ['scull', 'whole', 24], ['scull', 'lazy', 26], ['scull', 'seated', 24], ['rowboat', 'regular', 26], ['rowboat', 'whole', 24]] as [Boat, Persona, number][]) {
  const r = aboard(id, persona, '', { x: 5, z: 60, psi: 0 });
  const q: number[] = [], len: number[] = [], hin: number[] = [];
  r.bus.on('stroke', (d) => { q.push(d.quality ?? 0); len.push(d.length ?? 0); });
  let topTier = 0, armed = false, speedSum = 0, n = 0;
  r.run(75, (t) => { topTier = Math.max(topTier, r.craft.run.tier); armed = armed || r.craft.run.armed; if (t > 45) { speedSum += r.craft.speed; n++; } hin.push(r.craft.last.hinge); return stroke(persona, t, spm); });
  const made = (75 * spm) / 60;
  steady[`${id}:${persona}`] = { speed: speedSum / n, tier: topTier, made, counted: r.craft.strokes, quality: mean(q.slice(4)), length: mean(len.slice(4)), hinge: mean(hin.slice(-600)), armed, mps: r.craft.s.distance / Math.max(r.craft.strokes, 1) };
}
const S = (k: string) => steady[k];
const line = (k: string): Record<string, number | boolean> => ({ speed: r2(S(k).speed), tier: S(k).tier, counted: S(k).counted, made: Math.round(S(k).made), quality: r2(S(k).quality), length: r2(S(k).length), mPerStroke: r2(S(k).mps), armed: S(k).armed });

ok('every stroke a body makes is counted by the boat, once (all six rowers, within two in 75 s)', Object.values(steady).every((s) => Math.abs(s.counted - s.made) <= 2.5), Object.fromEntries(Object.entries(steady).map(([k, s]) => [k, `${s.counted}/${Math.round(s.made)}`])));
ok('regular rower in the scull (arms and trunk, legs in view): full length, no hinge, the second tier and not the third, 3 to 4 m/s', S('scull:regular').length > 0.9 && S('scull:regular').tier === 2 && !S('scull:regular').armed && S('scull:regular').speed > 3 && S('scull:regular').speed < 4, line('scull:regular'));
ok('whole-stroke rower (hips and knees bending): the hinge is seen, the top tier is reached and a power ten is offered; faster than the regular', S('scull:whole').tier === 3 && S('scull:whole').armed && S('scull:whole').quality > 0.85 && S('scull:whole').speed > S('scull:regular').speed - 0.05, line('scull:whole'));
ok('lazy rower (half-length strokes): never past the first tier, under 2.4 m/s, under 5 m to the stroke', S('scull:lazy').tier <= 1 && S('scull:lazy').speed < 2.4 && S('scull:lazy').mps < 5 && !S('scull:lazy').armed, line('scull:lazy'));
ok('seated rower (framed from the waist up): the top tier and a power ten are within reach with the arms alone', S('scull:seated').tier === 3 && S('scull:seated').armed && S('scull:seated').quality > 0.85, line('scull:seated'));
ok('the rowboat: a regular rower holds her between 1.7 and 2.5 m/s, in the second tier; a whole-stroke rower reaches the top', S('rowboat:regular').speed > 1.7 && S('rowboat:regular').speed < 2.5 && S('rowboat:regular').tier === 2 && S('rowboat:whole').tier === 3, { regular: line('rowboat:regular'), whole: line('rowboat:whole') });

// ------------------------------------------------------------------ an outing leg: steer, land, stop (the run tw-row failed on 6 December)
for (const id of ['scull', 'rowboat'] as Boat[]) {
  const mark = id === 'scull' ? { x: -12, z: 46 } : { x: 12, z: 34 };
  const r = aboard(id, 'regular');
  const b = r.craft.berth;
  let phase = 'clear', tMark = -1, tHome = -1, top = 0, heldFrom = 0;
  r.run(240, (t) => {
    const c = r.craft;
    top = Math.max(top, c.speed);
    if (phase === 'clear' || phase === 'out') {
      const clear = c.s.x < 9 || c.s.z > 4;
      if (clear) phase = 'out';
      const tg = clear ? mark : { x: 4, z: b.z - 3 };
      if (Math.hypot(mark.x - c.s.x, mark.z - c.s.z) < 9) { phase = 'back'; tMark = t; }
      return stroke('regular', t, 26, steer(c, tg.x, tg.z).lean);
    }
    if (phase === 'back') {
      const home = { x: b.x - 9, z: b.z + 9.5 };
      const st = steer(c, home.x, home.z), dh = Math.hypot(home.x - c.s.x, home.z - c.s.z);
      if (dh < 9) { phase = 'stop'; tHome = t; heldFrom = c.speed; return { pose: { crouch: 0.7 } }; }
      if (dh < 30) return Math.abs(st.e) > 0.5 && c.speed > 0.8 ? { pose: { leanX: st.lean > 0 ? 12 : -12 } } : stroke('regular', t, 18, st.lean, true);
      return stroke('regular', t, 26, st.lean);
    }
    // home: hold water (sit down low) until she has all but stopped
    if (c.speed < 0.4 || t > tHome + 12) return null;
    return { pose: { crouch: 0.7 } };
  });
  const out = { toMark: r2(tMark), home: r2(tHome - tMark), top: r2(top), heldFrom: r2(heldFrom), stopped: r2(r.t - tHome), speed: r2(r.craft.speed), strokes: r.craft.strokes };
  ok(`${id}: steered by leaning round a mark ${id === 'scull' ? 70 : 45} m off within a minute and a half (the tag's cycle took 31 s in the scull)`, tMark > 0 && tMark < 90, out);
  ok(`${id}: rowed home, swung round on a trailed blade and easy strokes, and holding water stopped her within eight seconds`, tHome > 0 && r.craft.speed < 0.6 && r.t - tHome < 8.5 && r.craft.canLeave().ok, out);
}

// ------------------------------------------------------------------ the oars are where the physics says they are
for (const id of ['scull', 'rowboat'] as Boat[]) {
  const r = aboard(id, 'regular', '', { x: 5, z: 60, psi: 0 });
  const Sp = BOATS[id];
  let worst = 0, buriedY = 9, clearY = -9, sternward = 0, bowward = 0, prevZ: number | null = null;
  r.run(30, (t) => {
    const c = r.craft;
    if (t > 8 && c.shipped === 0) {
      const o = c.rower.oars[0], dip = c.dipOf(o);
      // the drawn grip against the same grip worked out from the rig (model frame)
      const g = c.handle(0), want = gripAt(Sp, 1, o.angle, dip);
      worst = Math.max(worst, Math.hypot(g[0] - want[0], g[1] - want[1], g[2] - want[2]));
      const bl = bladeAt(Sp, 1, o.angle, dip);
      if (o.depth > 0.95) { buriedY = Math.min(buriedY, bl[1] - Sp.draft); if (prevZ !== null) sternward += Math.max(0, prevZ - bl[2]); }
      if (o.depth < 0.02 && c.rower.rowing) { clearY = Math.max(clearY, -(bl[1] - Sp.draft)); if (prevZ !== null) bowward += Math.max(0, bl[2] - prevZ); }
      prevZ = bl[2];
    }
    return stroke('regular', t, 24);
  });
  ok(`${id}: the handle the craft draws is the handle the rig predicts, all through the stroke (within 3 cm)`, worst < 0.03, r2(worst));
  ok(`${id}: on the pull the blade is under the water and travels toward the stern; on the way back it is clear of the water and travels toward the bow`, buriedY < -0.03 && clearY < -0.05 && sternward > 5 && bowward > 5, { underWater: r2(-buriedY), leastClearance: r2(-clearY), sternward: r2(sternward), bowward: r2(bowward) });
  const grips = r.craft.grips();
  ok(`${id}: both grips and the seat are published in world metres, a hand each side of the boat`, grips.port.length === 3 && grips.starboard.length === 3 && grips.seat.every(Number.isFinite) && Math.abs(Math.hypot(grips.port[0] - grips.starboard[0], grips.port[2] - grips.starboard[2])) < 1.2);
  ok(`${id}: a catch and a release splash on every stroke`, r.splashes > 20, r.splashes);
}

// ------------------------------------------------------------------ the power ten, taken by lifting the rate
{
  const r = aboard('scull', 'whole', '', { x: 5, z: 60, psi: 0 });
  let began = -1, armedAt = -1;
  r.bus.on('row:powerten', (d) => { if (d.stroke === 1) began = r.t; });
  r.run(120, (t) => {
    if (r.craft.run.armed && armedAt < 0) armedAt = t;
    if (r.craft.run.lastTen) return null;
    // steady at 22; once the boat says a ten is there, lift the rate
    return stroke('whole', t, armedAt >= 0 && t > armedAt + 4 ? 27 : 22);
  });
  const ten = r.craft.run.lastTen;
  const tens = r.heard.filter((e) => e.type === 'row:powerten').map((e) => e.data.stroke);
  const tiers = r.heard.filter((e) => e.type === 'row:run').map((e) => e.data.tier);
  ok('a whole-stroke rower builds full run inside 45 s, and the boat says a ten is there', armedAt > 0 && armedAt < 45, r2(armedAt));
  ok('rowing on at the same rate for four seconds does not begin it; lifting the rate does, within three strokes', began > armedAt + 4 && began < armedAt + 4 + 7, { armedAt: r2(armedAt), began: r2(began) });
  ok('the ten is published stroke by stroke, 1 to 10, and ends with her speed at the tenth', tens.join(',') === '1,2,3,4,5,6,7,8,9,10' && !!ten && ten.speed > 3.6 && ten.full >= 8, ten && { speed: r2(ten.speed), full: ten.full, strokes: tens.length });
  ok('the tiers were published as they were reached, in order, and the run is spent after the ten', tiers.slice(0, 3).join(',') === '1,2,3' && r.craft.run.tier <= 1, tiers);
  const st = r.heard.filter((e) => e.type === 'stroke');
  ok('every counted stroke is on the bus with its quality, length, rate and tier', st.length === r.craft.strokes && st.every((e) => typeof e.data.quality === 'number' && typeof e.data.length === 'number' && typeof e.data.tier === 'number' && e.data.craft === 'scull'), st.length);
}

// ------------------------------------------------------------------ the three moments of a stroke, for sound (06)
{
  const r = aboard('scull', 'regular', '', { x: 5, z: 60, psi: 0 });
  const wet: { t: number; wet: boolean; u: unknown }[] = [];
  r.run(45, (t) => { const tm = r.craft.telemetry(); wet.push({ t, wet: tm.wet, u: tm.u }); return stroke('regular', t, 24); });
  const from = 12; // after the first strokes, when the tracker has her reach
  const catches = r.hosted.filter((e) => e.type === 'catch' && e.t > from).map((e) => e.t);
  const releases = r.heard.filter((e) => e.type === 'row:release' && e.t > from);
  const counted = r.heard.filter((e) => e.type === 'stroke' && e.t > from).map((e) => e.t);
  // each release belongs to the catch before it: the drive is the time between
  const drives = releases.map((e) => { const c = catches.filter((x) => x < e.t).pop(); return c === undefined ? NaN : e.t - c; });
  const lateBy = counted.map((t) => { const rel = releases.filter((e) => e.t <= t + 1e-6).pop(); return rel ? t - rel.t : NaN; });
  const wetShare = wet.filter((w) => w.t > from && w.wet).length / Math.max(wet.filter((w) => w.t > from).length, 1);
  ok('one catch and one release for every stroke by body, in that order, the drive between them 0.3 to 1.3 s long', Math.abs(catches.length - releases.length) <= 1 && Math.abs(releases.length - counted.length) <= 1 && releases.length >= 11 && drives.every((d) => d > 0.3 && d < 1.3), { catches: catches.length, releases: releases.length, counted: counted.length, drives: [r2(Math.min(...drives)), r2(Math.max(...drives))] });
  ok('the release carries the hull\'s speed, and comes before the stroke is counted (the tracker waits to be sure of the finish): by under 0.7 s', releases.every((e) => e.data.craft === 'scull' && typeof e.data.speed === 'number' && (e.data.speed as number) > 1) && lateBy.every((d) => d >= 0 && d < 0.7), { lateBy: [r2(Math.min(...lateBy)), r2(Math.max(...lateBy))], speed: releases[releases.length - 1].data.speed });
  ok('the telemetry says every frame how fast the hull runs and whether a blade is in the water (in for a quarter to two thirds of the time at 24 a minute)', wet.every((w) => typeof w.u === 'number' && typeof w.wet === 'boolean') && wetShare > 0.25 && wetShare < 0.67, { wetShare: r2(wetShare) });
}

// ------------------------------------------------------------------ the blades meet the water where the water is
// The first stills of the scull under way showed one blade rowing the air and the other dug deep:
// the dip angles were right only for a boat lying level at her design draft.
for (const id of ['scull', 'rowboat'] as Boat[]) {
  const r = aboard(id, 'regular', '', { x: 5, z: 60, psi: 0 });
  r.run(1.5, () => ({}));
  const c = r.craft, v = new Vector3();
  const blades = (depth: number, live: boolean): number[] => {
    for (const o of c.rower.oars) { o.depth = depth; o.angle = 0; }
    for (let i = 0; i < (live ? 8 : 1); i++) {
      c.root.updateMatrixWorld(true);
      if (live) c.poseOars(); else for (let k = 0; k < 2; k++) c.oars[k].lift.rotation.set(0, 0, -c.oars[k].sgn * c.dipOf(c.rower.oars[k]));
    }
    c.root.updateMatrixWorld(true);
    return [0, 1].map((i) => r2(c.bladeWorld(i, v).y - c.sea.h));
  };
  // heeled 6 degrees and riding 10 cm high over a trough, the sea amidships 0.3 m up a swell
  c.sea.h = 0.3; c.float.y = 0.3 - c.spec.draft + 0.1; c.float.roll = 0.105; c.float.pitch = 0.03;
  setPose(c.root, c.s.x, c.float.y, c.s.z, c.s.psi, c.float.pitch, c.float.roll);
  c.restOn = 0;
  const design = blades(1, false), buried = blades(1, true), clear = blades(0, true);
  c.restOn = 1;
  const resting = blades(0, true);
  c.restOn = 0;
  const B = c.spec.blade;
  ok(`${id}, heeled and riding high in a sea: both blade tips are put ${Math.round(B.buried * 100)} cm under the water for the pull (a squared blade covered) and ${Math.round(B.clear * 100)} cm clear of it for the recovery (by the design angles one tip is a quarter of a metre and more too high: most of that blade in the air); at rest they lie on the water`, buried.every((y) => Math.abs(y + B.buried) < 0.03) && clear.every((y) => Math.abs(y - B.clear) < 0.03) && resting.every((y) => Math.abs(y) < 0.03) && Math.max(...design) > -B.buried + 0.25, { 'by the design angles': design, buried, clear, resting });
}

// ------------------------------------------------------------------ the two points take turns: her ends, and the blades in hand
// The sea at a blade 2.7 m out is not the sea amidships (measured in the page: with the blades set
// by the sea amidships some of a squared blade showed in 21 to 44 % of the pull). The shell's two
// water-query points are shared in time with the blades of whichever boat is being rowed.
for (const id of ['scull', 'rowboat'] as Boat[]) {
  // a sea that slopes across her: 20 cm up at her port blade, 20 cm down at her starboard one
  const tilt = 0.07, seaAt = (x: number): number => tilt * (x - 5);
  const q = { cpu: new Float32Array(64 * 4), resultInputs: new Float32Array(64 * 4), cpuValid: true, version: 0, latency: 0.05, count: 9, names: [] as string[], asked: [] as number[],
    allocate(name: string, n: number) { this.names.push(name); const at = this.count; this.count += n; return at; },
    setPoint(i: number, x: number, z: number) { this.resultInputs[i * 4] = x; this.resultInputs[i * 4 + 1] = z; this.cpu[i * 4] = seaAt(x); this.cpu[i * 4 + 1] = -tilt / Math.hypot(1, tilt); this.cpu[i * 4 + 2] = 0; this.asked.push(Math.round(Math.hypot(x - 5, z - 60) * 10) / 10); } };
  const r = aboard(id, 'regular', '', { x: 5, z: 60, psi: 0 }, { query: q });
  r.sea.nx = -tilt / Math.hypot(1, tilt); r.sea.ny = 1 / Math.hypot(1, tilt);
  r.run(1.5, () => ({}));
  const c = r.craft, v = new Vector3();
  c.restOn = 0;
  const settle = (depth: number): number[] => {
    for (const o of c.rower.oars) { o.depth = depth; o.angle = 0; }
    for (let i = 0; i < 16; i++) { q.version++; c.root.updateMatrixWorld(true); if (c.endsJob) c.waterAtEnds(); c.askBlades(true); c.poseOars(); }
    c.root.updateMatrixWorld(true);
    return [0, 1].map((i) => { c.bladeWorld(i, v); return r2(v.y - seaAt(v.x)); });
  };
  const pull = settle(1), back = settle(0);
  const B = c.spec.blade, far = [...new Set(q.asked)].filter((d) => d > 1).sort((a, b) => a - b);
  ok(`${id}: rowing takes one pair of points ("arcade:row") and asks them of the sea at her two blades${id === 'scull' ? ' and toward her two ends, turn about' : ''}; each blade is then put ${Math.round(B.buried * 100)} cm under ITS OWN sea for the pull and ${Math.round(B.clear * 100)} clear of it for the recovery, with the sea 20 cm up on one side of her and 20 down on the other`, q.names.join() === 'arcade:row' && c.bladesKnown() === true && pull.every((y) => Math.abs(y + B.buried) < 0.04) && back.every((y) => Math.abs(y - B.clear) < 0.04) && (id === 'scull' ? far.length >= 2 : far.length >= 1), { names: q.names, pull, back, 'points asked, m from amidships': far });
}

// ------------------------------------------------------------------ the camera keeps her in sight over the sea
// The first recording of the regatta showed a frame of open sea with a number on it: from a trough,
// a wave nearer the camera than the shell hid her.
{
  const q = { cpu: new Float32Array(64 * 4), resultInputs: new Float32Array(64 * 4), cpuValid: true, version: 0, latency: 0.05, count: 9,
    allocate(_n: string, n: number) { const at = this.count; this.count += n; return at; },
    setPoint(i: number, x: number, z: number) { this.resultInputs[i * 4] = x; this.resultInputs[i * 4 + 1] = z; } };
  const r = aboard('scull', 'regular', '', { x: 5, z: 300, psi: 0 }, { query: q });
  const frames = (ends: number, n = 240): void => { for (let i = 0; i < n; i++) { q.version++; q.cpu[9 * 4] = ends; q.cpu[10 * 4] = ends; r.run(1 / 60, () => ({})); r.craft.camera(); } };
  const eye = (): number => { const k = r.craft.camera(); return r.craft.float.y + k.height + k.rise; };
  frames(0);
  const flat = r.craft.camera().rise;
  // she lies in a trough, 40 cm down; where the camera is, the sea stands 60 cm up
  r.sea.h = -0.4; r.camSea = 0.6;
  frames(-0.4);
  const rise = r.craft.camera().rise, over = eye() - 0.6;
  r.sea.h = 0; r.camSea = 0;
  frames(0, 60);
  const held = r.craft.camera().rise;
  frames(0, 1200);
  ok('the chase camera is kept well above the highest sea round her: with her in a trough and the sea 60 cm up where the camera is, it lifts by about half a metre and looks down at her from 60 cm above that sea; it stays up for the next crest (most of the lift still there a second later) and is back down in twenty seconds of flat water', flat < 0.05 && rise > 0.4 && rise < 2.5 && over > 0.58 && held > 0.6 * rise && r.craft.camera().rise < 0.1, { 'on flat water': r2(flat), 'in the trough': r2(rise), 'the camera above the sea where it is, m': r2(over), 'a second after the sea goes flat': r2(held), 'twenty seconds after': r2(r.craft.camera().rise) });
  // a crest at her stern point, between the camera and her: the camera's line to her deck must clear it
  r.sea.h = -0.6; r.camSea = -0.5;
  for (let i = 0; i < 240; i++) { q.version++; q.cpu[9 * 4] = -0.6; q.cpu[10 * 4] = 0.5; r.run(1 / 60, () => ({})); r.craft.camera(); }
  const k = r.craft.camera(), yb = r.craft.float.y, f = r.craft.ends.arm / k.dist;
  const line = (yb + 0.3) + ((yb + k.height + k.rise) - (yb + 0.3)) * f; // the height of the line from her deck to the camera where it passes over her stern point
  ok('with a crest half a metre up at her stern point and the camera in the trough behind it, the camera is lifted until its line to her deck passes over the crest', line > 0.5 + 0.2 && k.rise > 0.1, { 'the line over her stern point, m': r2(line), 'the sea there': 0.5, rise: r2(k.rise) });
  r.sea.h = 0; r.camSea = 0;
}

// ------------------------------------------------------------------ a breeze: she is not sailed away, and her run is her own
// In the page a rower paddling gently in to the float was blown away from it (row-outing-whole,
// 2026-12-09): Tidewater's default breeze is 7 m/s, and the whole of it on a shell that slips
// through the water as she does sailed her off at over a metre a second.
{
  const r = aboard('scull', 'regular', '', { x: 5, z: 60, psi: 0 });
  r.wind.z = 7; // on her stern: she heads +z, and a shell runs before the wind as before nothing else
  r.run(40, () => ({}));
  const drift = r.craft.s.u, lying = r.craft.restOn;
  r.wind.z = 0;
  r.run(25, (t) => stroke('regular', t, 24));
  const u0 = r.craft.speed;
  r.run(1.5, () => ({}));
  const u1 = r.craft.speed;
  ok('at rest in a 7 m/s breeze dead astern she lies on her blades and is carried at under a quarter of a metre a second; after her last stroke she runs on as before (the blades are laid on the water only when she has run down)', drift > 0 && drift < 0.25 && lying > 0.95 && u0 > 3 && u1 > 0.78 * u0, { 'drift, m/s': r2(drift), 'on her blades': r2(lying), 'at the last stroke': r2(u0), '1.5 s later': r2(u1) });
}

// ------------------------------------------------------------------ the free camera: a boat in hand is not sent home
{
  const r = aboard('scull', 'regular', '', { x: 5, z: 60, psi: 0 });
  r.run(20, (t) => stroke('regular', t, 24));
  const at = { x: r.craft.s.x, z: r.craft.s.z, u: r.craft.s.u, shipped: r.craft.shipped };
  // what the fleet does while the free camera is out: the craft in hand is updated as "not active"
  const still = { keys: { down: () => false, hit: () => false }, signal: null, frame: null, now: 0, source: 'body', keyboardUntil: 0, events: [], bus: r.bus, terrain, colliders: { resolveCapsule() {} }, spray: { emit() {} }, wind: { x: 0, z: 0 }, waterH: 0, water: () => ({ h: 0, nx: 0, ny: 1, nz: 0 }) };
  for (let i = 0; i < 180; i++) r.craft.update(1 / 60, still, false);
  const moved = Math.hypot(r.craft.s.x - at.x, r.craft.s.z - at.z);
  ok('with the free camera out (F) a boat with her rower aboard stays where she is, oars in the oarlocks, her way kept (she was hauled back to her berth and her oars shipped)', moved < 0.01 && r.craft.shipped < 0.01 && Math.abs(r.craft.s.u - at.u) < 0.01 && at.u > 2 && Math.hypot(at.x - 27, at.z + 3.77) > 40, { moved: r2(moved), shipped: r.craft.shipped, u: r2(r.craft.s.u), fromBerth: r2(Math.hypot(at.x - 27, at.z + 3.77)) });
  r.craft.moor();
  for (let i = 0; i < 120; i++) r.craft.update(1 / 60, still, false);
  ok('moored again (the player has left) she lies at her berth with her oars shipped', Math.hypot(r.craft.s.x - 27, r.craft.s.z + 3.77) < 0.05 && r.craft.shipped > 0.99, { x: r2(r.craft.s.x), z: r2(r.craft.s.z), shipped: r2(r.craft.shipped) });
}

// ------------------------------------------------------------------ hold water, seated: arms out wide
{
  const r = aboard('scull', 'seated', '', { x: 5, z: 60, psi: 0 });
  r.run(40, (t) => stroke('seated', t, 26));
  const u0 = r.craft.speed;
  r.run(5, () => ({ pose: { armsOut: 1 } }));
  ok('seated, both arms out wide holds water: from over 3 m/s to under 1 in five seconds', u0 > 3 && r.craft.speed < 1, [r2(u0), r2(r.craft.speed)]);
  const g = aboard('scull', 'seated', '', { x: 5, z: 60, psi: 0 });
  g.run(40, (t) => stroke('seated', t, 26));
  const v0 = g.craft.speed;
  g.run(5, () => ({}));
  ok('and sitting still she runs on (over half her speed after five seconds)', g.craft.speed > 0.5 * v0, [r2(v0), r2(g.craft.speed)]);
  const up = aboard('scull', 'regular', '', { x: 5, z: 60, psi: 0 });
  up.run(6, () => ({ pose: { armsOut: 1, armsUp: 1 } }));
  up.run(4, () => ({}));
  ok('raising both arms and lowering them (boarding, stepping off) takes no stroke and moves her nowhere (under 10 cm in ten seconds)', up.craft.strokes === 0 && up.craft.s.distance < 0.1, { strokes: up.craft.strokes, moved: r2(up.craft.s.distance) });
}

// ------------------------------------------------------------------ the three events, rowed by body
function envFor(r: Rig): { env: RowEnv; markers: Map<string, Marker>; out: { type: string; data: Record<string, unknown> }[] } {
  const markers = new Map<string, Marker>(); const out: { type: string; data: Record<string, unknown> }[] = []; const best: Record<string, number> = {};
  return { markers, out, env: {
    boat: () => r.craft.facts(), terrain, places: () => [], best: (k) => (k in best ? best[k] : null),
    saveBest: (k, v, lower) => { const better = !(k in best) || (lower ? v < best[k] : v > best[k]); if (better) best[k] = v; return better; },
    emit: (type, data) => out.push({ type, data }), setMarker: (m) => markers.set(m.id, m), clearMarkers: (p) => { for (const k of [...markers.keys()]) if (k.startsWith(p)) markers.delete(k); },
  } };
}
const events: Record<string, Record<string, unknown>> = {};
for (const [id, persona, spm] of [['scull', 'regular', 22], ['scull', 'lazy', 26], ['rowboat', 'regular', 22]] as [Boat, Persona, number][]) {
  const r = aboard(id, persona, '', { x: 5, z: 40, psi: 0 });
  const { env } = envFor(r);
  const e = new Crossing(id, env);
  r.run(6, (t) => stroke(persona, t, spm)); // under way first
  e.begin();
  r.run(260, (t) => { e.update(1 / 30); if (e.finished) return null; const tg = e.target(); return stroke(persona, t, spm, tg ? steer(r.craft, tg.x, tg.z).lean : 0); });
  events[`crossing:${id}:${persona}`] = { finished: e.finished, number: r2(e.number()), mark: e.mark, seconds: r2(e.t), cue: e.cue() };
}
ok('the crossing, regular rower in the scull at 22 a minute: reaches the far mark, 7 to 10 m made good for every stroke, two marks or three', (() => { const x = events['crossing:scull:regular']; return x.finished === true && (x.number as number) > 7 && (x.number as number) < 10 && (x.mark as number) >= 2 && String(x.cue).startsWith('There in'); })(), events['crossing:scull:regular']);
ok('the crossing, lazy rower: fewer metres for every stroke, no mark', (() => { const x = events['crossing:scull:lazy'], reg = events['crossing:scull:regular']; return (x.number as number) < (reg.number as number) - 2 && x.mark === 0; })(), events['crossing:scull:lazy']);
ok('the crossing in the rowboat: reached, with her own marks (a regular rower: two)', (() => { const x = events['crossing:rowboat:regular']; return x.finished === true && String(x.cue).startsWith('There in') && x.mark === 2; })(), events['crossing:rowboat:regular']);

for (const [id, persona] of [['scull', 'regular'], ['scull', 'whole'], ['scull', 'seated'], ['rowboat', 'regular']] as [Boat, Persona][]) {
  const r = aboard(id, persona, '', { x: 5, z: 40, psi: 0 });
  const { env, out } = envFor(r);
  const e = new PowerTenEvent(id, env);
  r.run(25, (t) => stroke(persona, t, 24));
  e.begin();
  r.run(90, (t) => { e.update(1 / 30); if (e.finished) return null; return stroke(persona, t, e.phase === 'live' ? 30 : 24); });
  events[`ten:${id}:${persona}`] = { finished: e.finished, number: r2(e.number()), mark: e.mark, ticks: out.filter((o) => o.type === 'event:tick').length, full: r.craft.run.lastTen ? r.craft.run.lastTen.full : 0 };
}
ok('the power ten event, by body: ten strokes are counted and it ends with her speed at the tenth, for a regular, a whole-stroke and a seated rower, and in the rowboat', ['ten:scull:regular', 'ten:scull:whole', 'ten:scull:seated', 'ten:rowboat:regular'].every((k) => events[k].finished === true && events[k].ticks === 10 && (events[k].number as number) > 1.8), Object.fromEntries(Object.entries(events).filter(([k]) => k.startsWith('ten'))));
ok('a whole-stroke rower and a seated one earn more from it than a regular one (speed at the tenth, and the mark)', (events['ten:scull:whole'].number as number) > (events['ten:scull:regular'].number as number) && (events['ten:scull:seated'].number as number) > (events['ten:scull:regular'].number as number) && (events['ten:scull:whole'].mark as number) >= (events['ten:scull:regular'].mark as number), [events['ten:scull:regular'], events['ten:scull:whole'], events['ten:scull:seated']]);

for (const [id, persona, spm] of [['scull', 'regular', 28], ['scull', 'whole', 26], ['scull', 'seated', 28], ['rowboat', 'regular', 28]] as [Boat, Persona, number][]) {
  const r = aboard(id, persona, '', { x: 5, z: 26, psi: 0 });
  const { env, markers } = envFor(r);
  const e = new Regatta(id, env);
  e.begin();
  let offMax = 0, ghosts = 0;
  r.run(420, (t) => {
    e.update(1 / 30);
    if (e.finished) return null;
    if (e.phase === 'live') { const off = Math.abs(r.craft.s.x - REGATTA[id].start.x); offMax = Math.max(offMax, off); ghosts = Math.max(ghosts, [...markers.keys()].filter((k) => k.includes(':ghost:')).length); }
    const tg = e.target();
    return stroke(persona, t, spm, tg ? steer(r.craft, tg.x, tg.z).lean : 0);
  });
  events[`regatta:${id}:${persona}`] = { finished: e.finished, place: e.place, time: r2(e.time), mark: e.mark, offLane: r2(offMax), ghosts, crews: e.crews.map((g) => r2(g.time)) };
}
const reg = (k: string): Record<string, unknown> => events[`regatta:${k}`];
ok('the regatta by body, regular rower in the scull: through the start gate, 500 m down her own lane (never more than half a lane off it) against three crews, a place and a time', reg('scull:regular').finished === true && (reg('scull:regular').place as number) >= 1 && (reg('scull:regular').place as number) <= 4 && (reg('scull:regular').time as number) > 110 && (reg('scull:regular').time as number) < 175 && (reg('scull:regular').offLane as number) < 7 && reg('scull:regular').ghosts === 3, reg('scull:regular'));
ok('a whole-stroke rower is home sooner than a regular one, and places at least as well', (reg('scull:whole').time as number) < (reg('scull:regular').time as number) && (reg('scull:whole').place as number) <= (reg('scull:regular').place as number), [reg('scull:regular'), reg('scull:whole')]);
ok('seated, the regatta is finished with a mark in reach (third or better)', reg('scull:seated').finished === true && (reg('scull:seated').place as number) <= 3 && (reg('scull:seated').mark as number) >= 1, reg('scull:seated'));
ok('the rowboat races her 250 m to a place and a time; a regular rower is in the middle of the fleet, not at the front of it', reg('rowboat:regular').finished === true && (reg('rowboat:regular').place as number) >= 2 && (reg('rowboat:regular').place as number) <= 3 && (reg('rowboat:regular').time as number) > 95 && (reg('rowboat:regular').time as number) < 160, reg('rowboat:regular'));

// ------------------------------------------------------------------ side-on: the cox holds her course
{
  const r = aboard('scull', 'regular', 'rowStance=side', { x: 5, z: 60, psi: 0.6 });
  r.craft.coxTarget = { x: 5, z: 400 };
  r.run(60, (t) => ({ pose: { yaw: 85 }, row: { spm: 24, amp: 1 } }));
  ok('side-on to the camera (?rowStance=side): the stroke is read across the picture and counted, and the boat is brought onto her mark with no lean at all', Math.abs(r.craft.strokes - 24) <= 3 && Math.abs(Math.atan2(5 - r.craft.s.x, 400 - r.craft.s.z) - r.craft.s.psi) < 0.12 && r.craft.speed > 2.5, { strokes: r.craft.strokes, psi: r2(r.craft.s.psi), speed: r2(r.craft.speed), x: r2(r.craft.s.x) });
}

// ------------------------------------------------------------------ the host's order, and floating along her length
// The craft are built while the page is loading, before the host has made its scene renderer or its
// water query. The first page run by body showed what that order did: the hull volume was never handed
// over, so the sea was drawn inside the scull's cockpit, and no check had noticed.
{
  const berth = { x: 27, z: -3.77, psi: -Math.PI / 2 };
  const build = (id: Boat, app: Record<string, unknown>): InstanceType<typeof RowingCraft> => {
    const world = { app, scene: { add() {} }, mats: { wood: {}, hard: {} }, baseUrl: '', berths: { scull: berth, rowboat: { ...berth, x: 41.5 } }, kernel: { flags: new Flags(new URLSearchParams(''), rowFlags) } };
    const craft = new RowingCraft(id, world, { ...modelOf(id), maskGeometry: { volume: id } });
    craft.moor();
    return craft;
  };
  const sea = { h: 0, nx: 0, ny: 1, nz: 0 };
  const ctx = { keys: { down: () => false, hit: () => false }, signal: null, frame: null, now: 0, source: 'body', keyboardUntil: 0, events: [], bus: new Bus({ t: () => 0, ms: () => 0 }), terrain, colliders: { resolveCapsule() {} }, spray: { emit() {} }, wind: { x: 0, z: 0 }, waterH: 0, water: () => sea };
  const lie = (c: InstanceType<typeof RowingCraft>, seconds: number, each?: () => void): void => { for (let i = 0; i < seconds * 60; i++) { if (each) each(); c.update(1 / 60, ctx, false); } };

  // -- the hull volume
  const app: Record<string, unknown> = {};
  const c = build('scull', app);
  const dryBefore = c.dry;
  lie(c, 0.1);
  const handed: unknown[][] = [];
  app.sceneRenderer = { addHullMask: (g: unknown, o: unknown) => { handed.push([g, o]); } };
  lie(c, 0.5);
  ok('built before the host has a renderer, the boat hands over her hull volume on the first frame that finds one, once, and only then says she is dry', dryBefore === false && c.dry === true && handed.length === 1 && (handed[0][0] as { volume: string }).volume === 'scull' && handed[0][1] === c.root && c.telemetry().dry === true, { dryBefore, dry: c.dry, handed: handed.length });

  // -- the sea at three places along her
  // (a stand-in for Tidewater's water query: it answers at once, and says which points an answer was for)
  const query = { cpu: new Float32Array(64 * 4), resultInputs: new Float32Array(64 * 4), cpuValid: true, version: 0, latency: 0.05, count: 9, names: [] as string[], points: [] as number[][],
    allocate(name: string, n: number) { this.names.push(name); const at = this.count; this.count += n; return at; },
    setPoint(i: number, x: number, z: number) { this.points[i] = [x, z]; this.resultInputs[i * 4] = x; this.resultInputs[i * 4 + 1] = z; } };
  const tick = (bow: number, stern: number) => (): void => { query.version++; query.cpu[9 * 4] = bow; query.cpu[10 * 4] = stern; };
  const d = build('scull', { query });
  lie(d, 4, tick(0, 0));
  const arm = d.h.lengthM * 0.42;
  const [pb, ps] = [query.points[9], query.points[10]];
  ok('she asks the water query for two points of her own, toward her bow and her stern (0.42 of her length either side of amidships, along her heading)', query.names.join() === 'arcade:row' && !!pb && !!ps && Math.abs(pb[0] - (berth.x - arm)) < 0.01 && Math.abs(ps[0] - (berth.x + arm)) < 0.01 && Math.abs(pb[1] - berth.z) < 0.01, { names: query.names, pb, ps, arm: r2(arm) });
  ok('empty at her berth on flat water the shell rides light (5 cm of keel under, not the 11 she draws with a rower aboard)', Math.abs(d.float.y + 0.05) < 0.005 && Math.abs(d.float.pitch) < 0.002, { y: r2(d.float.y), pitch: d.float.pitch });
  // a short steep chop under her middle, her ends level: one point's slope would trim her 3 degrees
  sea.nx = 0.06; sea.ny = Math.sqrt(1 - 0.06 * 0.06);
  lie(d, 4, tick(0.02, 0.02));
  const chop = d.float.pitch;
  const alone = build('scull', {});
  lie(alone, 4);
  ok('a short chop under her middle does not trim her when her ends are level; without her end points she takes a third of one point\'s slope (taking nine tenths she pitched like a cork and her deck ends went under)', Math.abs(chop) < 0.004 && Math.abs(alone.float.pitch) > 0.012 && Math.abs(alone.float.pitch) < 0.03, { threePoints: chop, onePoint: r2(alone.float.pitch) });
  sea.nx = 0; sea.ny = 1; sea.h = 0.1;
  lie(d, 4, tick(0.2, 0));
  ok('a swell longer than she is does: bow 20 cm above the stern, and she lies along it', Math.abs(d.float.pitch - Math.atan(0.2 / (2 * arm))) < 0.004 && Math.abs(d.float.y - (0.1 - 0.05)) < 0.01, { pitch: d.float.pitch, want: Math.atan(0.2 / (2 * arm)), y: r2(d.float.y) });
  sea.h = 0;
  // a query with no room left: she floats on the fleet's one point, as before
  let refused = 0;
  const full = build('scull', { query: { ...query, allocate() { refused++; throw new Error('WaterQuery: out of slots'); } } });
  lie(full, 3);
  ok('when the water query has no room for her two points she asks once, floats on the one the fleet gives her, and says nothing', refused === 1 && Math.abs(full.float.y + 0.05) < 0.005, { refused, y: r2(full.float.y) });
  // the query has 64 points for the whole game: only the long low shell takes any
  const before = query.names.length;
  const dinghy = build('rowboat', { query });
  lie(dinghy, 3, tick(0, 0));
  ok('the rowboat at her berth asks for none (4 m of hull and 40 cm of freeboard: the one point serves); rowing takes 2 of the 64 in all', query.names.length === before && query.count === 11 && Math.abs(dinghy.float.y + 0.1) < 0.005, { asked: query.names, count: query.count, y: r2(dinghy.float.y) });
  // A long swell. Measured in the page at the float: the sea rises and falls half a metre either
  // way. Damped against a fixed frame she lagged it by up to 20 cm, more than a shell's freeboard.
  {
    const A = 0.5, T = 5;
    const swell = (id: Boat, L: number, along: boolean, laden: boolean): { amidships: number; overDeck: number } => {
      const kx = (2 * Math.PI) / L;
      const q2 = { ...query, cpu: new Float32Array(64 * 4), resultInputs: new Float32Array(64 * 4), names: [] as string[], points: [] as number[][], count: 9, version: 0 };
      const b = build(id, { query: q2 });
      if (laden) b.enter(ctx as never);
      const armB = b.h.lengthM * (b.spec.floatEnds || 0.3), half = b.h.lengthM / 2, deck = id === 'scull' ? 0.287 : 0.52;
      let t = 0, worst = 0, over = -9;
      for (let i = 0; i < 40 * 60; i++) {
        t += 1 / 60;
        const ph = (2 * Math.PI * t) / T, psi = b.s.psi, fx = Math.sin(psi), fz = Math.cos(psi);
        // the sea at a point s metres toward her bow (a wave running along her), or the same all along her (a beam sea)
        const at = (sm: number): number => A * Math.sin(ph - (along ? kx * sm : 0));
        const slope = -A * kx * Math.cos(ph); // the surface's slope in the wave's own direction
        sea.h = at(0);
        // along: the slope is fore and aft; beam: it is athwartships (to starboard)
        sea.nx = along ? -slope * fx : -slope * -fz; sea.nz = along ? -slope * fz : -slope * fx;
        sea.ny = Math.sqrt(Math.max(1 - sea.nx * sea.nx - sea.nz * sea.nz, 0.05));
        q2.version++; q2.cpu[9 * 4] = at(armB); q2.cpu[10 * 4] = at(-armB);
        // the surface's normal toward each end (a beam sea is the same all along her; along her the slope differs with the phase)
        for (const [k, sm] of [[9, armB], [10, -armB]] as const) { const sl = -A * kx * Math.cos(ph - (along ? kx * sm : 0)); q2.cpu[k * 4 + 1] = along ? -sl * fx : -sl * -fz; q2.cpu[k * 4 + 2] = along ? -sl * fz : -sl * fx; }
        b.update(1 / 60, { ...ctx, signal: null } as never, laden);
        if (t < 10) continue;
        const draft = laden ? b.spec.draft : b.spec.draftLight;
        worst = Math.max(worst, Math.abs(sea.h - b.float.y - draft));
        // the sea against her deck at her very ends (above 0: water over the deck)
        for (const sgn of [1, -1]) over = Math.max(over, at(sgn * half) - (b.float.y + sgn * Math.sin(b.float.pitch) * half) - deck);
      }
      sea.h = 0; sea.nx = 0; sea.nz = 0; sea.ny = 1;
      return { amidships: worst, overDeck: over };
    };
    const beamS = swell('scull', 19, false, false), beamR = swell('rowboat', 19, false, false);
    ok('beam-on to a half-metre swell (as she lies at the float) each boat rises and falls with the sea: her waterline moves under 5 cm on the shell\'s side, under 8 on the rowboat\'s, and no water comes over either deck', beamS.amidships < 0.05 && beamR.amidships < 0.08 && beamS.overDeck < -0.15 && beamR.overDeck < -0.3, { scull: [r2(beamS.amidships), r2(beamS.overDeck)], rowboat: [r2(beamR.amidships), r2(beamR.overDeck)] });
    const head30 = swell('scull', 30, true, true), head19 = swell('scull', 19, true, true), headR = swell('rowboat', 19, true, true);
    ok('laden and head-on to a 30 m swell the shell keeps her deck ends out of the water; the rowboat does in a 19 m one', head30.overDeck < 0 && headR.overDeck < -0.1, { 'scull, 30 m': r2(head30.overDeck), 'rowboat, 19 m': r2(headR.overDeck) });
    // not a requirement, a fact worth having on record: an 8 m straight hull cannot lie dry along a
    // wave a metre high and 19 m long; the sea stands this far over her deck ends in each trough
    console.log(`     (laden and head-on to a 19 m swell a metre high the shell takes ${Math.round(head19.overDeck * 100)} cm over her deck ends: the hull is straight and the sea is not)`);
  }
  // with the rower aboard she settles to her laden draft
  d.enter(ctx as never);
  for (let i = 0; i < 240; i++) { tick(0, 0)(); d.update(1 / 60, { ...ctx, signal: null } as never, true); }
  ok('she settles as the rower steps in: 11 cm of keel under with the rower aboard', Math.abs(d.float.y + 0.11) < 0.01, { y: r2(d.float.y) });

  // ---- Tidewater's own sea. The game starts in its "Breezy" weather, which is half a metre either
  // way in the inner bay and a metre either way further out, with a steep chop on it: far more than
  // a rowing shell is built for. Recorded in the page along her length (test/arcade/row/sea/breezy.json),
  // and played back here under the real craft, laden, lying still on each heading.
  {
    const F = JSON.parse(readFileSync(join(APP, 'test/arcade/row/sea/breezy.json'), 'utf8')) as { N: number; half: number; places: Record<string, { at: { x: number; z: number; psi: number }; t: number[]; h: number[][]; n: number[][] }> };
    const lerp = (h: number[], sm: number): number => { const u = ((sm + F.half) / (2 * F.half)) * (F.N - 1), i = Math.max(0, Math.min(F.N - 2, Math.floor(u))), f = u - i; return h[i] * (1 - f) + h[i + 1] * f; };
    const ride = (id: Boat, place: string): { deckShare: number; deckMax: number; keelOut: number; roll: number; pitch: number; spray: number; said: number } => {
      const P = F.places[place];
      const q3 = { ...query, cpu: new Float32Array(64 * 4), resultInputs: new Float32Array(64 * 4), names: [] as string[], points: [] as number[][], count: 9, version: 0 };
      let spray = 0;
      const world = { app: { query: q3 }, scene: { add() {} }, mats: { wood: {}, hard: {} }, baseUrl: '', berths: { scull: P.at, rowboat: P.at }, kernel: { flags: new Flags(new URLSearchParams(''), rowFlags) } };
      const b = new RowingCraft(id, world, { ...modelOf(id), maskGeometry: null });
      b.moor();
      const c2 = { ...ctx, signal: null, spray: { emit() { spray++; } } };
      b.enter(c2 as never);
      b.pushOff = 0; b.s.x = P.at.x; b.s.z = P.at.z; b.s.psi = P.at.psi;
      const half = b.h.lengthM / 2, arm = b.h.lengthM * (b.spec.floatEnds || 0);
      // her sheer above the keel, along her: the shell's deck is flat; the rowboat's rises to her bow (from her hull volume)
      const deckAt = (sm: number): number => (id === 'scull' ? 0.287 : 0.52 + (sm > 0 ? 0.06 : 0.008) * sm * sm);
      let k = 0, n = 0, awash = 0, deckMax = -9, keelOut = -9, roll2 = 0, pitchMax = 0, said = 0;
      const end = P.t[P.t.length - 1];
      for (let t = 0; t < end; t += 1 / 60) {
        while (k < P.t.length - 1 && P.t[k + 1] <= t) k++;
        const h = P.h[k], nn = P.n[k];
        sea.h = lerp(h, 0); sea.nx = nn[2]; sea.nz = nn[3]; sea.ny = Math.sqrt(Math.max(1 - sea.nx * sea.nx - sea.nz * sea.nz, 0.05));
        if (arm) { q3.version++; q3.cpu[9 * 4] = lerp(h, arm); q3.cpu[9 * 4 + 1] = nn[4]; q3.cpu[9 * 4 + 2] = nn[5]; q3.cpu[10 * 4] = lerp(h, -arm); q3.cpu[10 * 4 + 1] = nn[0]; q3.cpu[10 * 4 + 2] = nn[1]; }
        b.s.x = P.at.x; b.s.z = P.at.z; b.s.psi = P.at.psi; b.s.u = 0; b.s.v = 0; b.s.w = 0;
        b.update(1 / 60, c2 as never, true);
        if (t < 3) continue;
        n++;
        let over = -9;
        for (let j = 0; j <= 16; j++) { const sm = -half + (b.h.lengthM * j) / 16; over = Math.max(over, lerp(h, sm) - (b.float.y + Math.sin(b.float.pitch) * sm) - deckAt(sm)); }
        if (over > 0) awash++;
        deckMax = Math.max(deckMax, over);
        keelOut = Math.max(keelOut, b.float.y - sea.h);
        roll2 += b.float.roll * b.float.roll; pitchMax = Math.max(pitchMax, Math.abs(b.float.pitch));
        if ((b.telemetry().deckSea ?? -1) > -0.02) said++;
      }
      sea.h = 0; sea.nx = 0; sea.nz = 0; sea.ny = 1;
      return { deckShare: awash / n, deckMax, keelOut, roll: Math.sqrt(roll2 / n) * 57.3, pitch: pitchMax * 57.3, spray, said: said / n };
    };
    const show = (r: ReturnType<typeof ride>): Record<string, number> => ({ spray: r.spray, 'telemetry says her deck is at the sea, % of the time': Math.round(r.said * 100), 'deck under, % of the time': Math.round(r.deckShare * 100), 'by at most, cm': Math.round(r.deckMax * 100), 'keel clear of the sea amidships by at most, cm': Math.round(r.keelOut * 100), 'roll rms, deg': r2(r.roll), 'pitch max, deg': r2(r.pitch) });
    const sB = ride('scull', 'berth'), sI = ride('scull', 'inner bay head'), sH = ride('scull', 'bay head'), sX = ride('scull', 'bay beam');
    ok('Tidewater\'s own sea, the shell laden: at the float and in the inner bay (where the outing and the start of every event are) no water comes over her deck anywhere along her', sB.deckShare === 0 && sI.deckShare === 0 && sB.keelOut < 0.12 && sI.keelOut < 0.12, { berth: show(sB), 'inner bay': show(sI) });
    ok('further out, in a sea a metre either way, she does ship water over her ends (a straight 8 m hull cannot do otherwise): under a tenth of the time head-on and never by more than 12 cm; where it is more than a lick (beam-on) spray is thrown and her telemetry says so for most of it', sH.deckShare < 0.1 && sH.deckMax < 0.12 && sX.spray > 10 && sX.said > 0.5 * sX.deckShare && sX.said < 1.2 * sX.deckShare, { 'bay, head-on': show(sH), 'bay, beam-on (for the record: the worst she meets)': show(sX) });
    const rB = ride('rowboat', 'berth'), rI = ride('rowboat', 'inner bay head'), rH = ride('rowboat', 'bay head'), rX = ride('rowboat', 'bay beam');
    ok('the rowboat, on the fleet\'s one point, keeps the same sea out at the float and in the inner bay, and all but a twentieth of the time further out', rB.deckShare === 0 && rI.deckShare === 0 && rH.deckShare < 0.05 && rX.deckShare < 0.05, { berth: show(rB), 'inner bay': show(rI), 'bay, head-on': show(rH), 'bay, beam-on': show(rX) });
  }
}

console.log('\nby kind of rower (75 s of straight rowing; speed over the last 30 s):');
for (const k of Object.keys(steady)) console.log(`  ${k.padEnd(18)} ${JSON.stringify(line(k))}`);
console.log('events:');
for (const [k, v] of Object.entries(events)) console.log(`  ${k.padEnd(26)} ${JSON.stringify(v)}`);
done();
