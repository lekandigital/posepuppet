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
import { Group } from '../../../src/arcade/world/kit.js';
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
  heard: { type: string; data: Record<string, unknown> }[];
  splashes: number;
  /** row for `seconds` with what `drive` asks of the body each step; returns false from drive to stop */
  run(seconds: number, drive: (t: number) => Record<string, unknown> | null): void;
  signal(): BodySignal | null;
  t: number;
}

/** a player aboard a boat: performer → continuity → body-input (rowing profile, upright taken as the standing start does) → craft */
function aboard(id: Boat, persona: Persona, qs = '', at?: { x: number; z: number; psi: number }): Rig {
  const time = { t: 0 };
  const bus = new Bus({ t: () => time.t, ms: () => time.t * 1000 });
  const heard: Rig['heard'] = [];
  bus.onAny((e) => heard.push({ type: e.type, data: e.data as Record<string, unknown> }));
  const world = {
    app: {}, scene: { add() {} }, mats: { wood: {}, hard: {} }, baseUrl: '',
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
  const rig: Rig = { craft, bus, heard, splashes: 0, t: 0, signal: () => sig, run: () => {} };
  const ctx = {
    keys: { down: () => false, hit: () => false }, signal: null as BodySignal | null, frame: null, now: 0, source: 'body', keyboardUntil: 0,
    events: [] as Record<string, unknown>[], bus, terrain, colliders: { resolveCapsule() {} },
    spray: { emit() { rig.splashes++; } }, wind: { x: 0, z: 0 }, waterH: 0, water: () => ({ h: 0, nx: 0, ny: 1, nz: 0 }),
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

console.log('\nby kind of rower (75 s of straight rowing; speed over the last 30 s):');
for (const k of Object.keys(steady)) console.log(`  ${k.padEnd(18)} ${JSON.stringify(line(k))}`);
console.log('events:');
for (const [k, v] of Object.entries(events)) console.log(`  ${k.padEnd(26)} ${JSON.stringify(v)}`);
done();
