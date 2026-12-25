// The flight layer in the page (18 Flight): War Thunder-style flying for the three seaplanes.
// This file is the only part with the browser and the engine in it; everything it joins together
// is pure and tested under Node (model6, instructor, flyer, controls, camera, modes).
//
// How it attaches, without editing what others own:
//   · each craft of kind `fly` is WRAPPED after the fleet has built it: its update() is called
//     through a function here that reads the player's hands first (controls.ts), hides 04's own
//     flight keys from it while this layer has the aircraft, and afterwards draws the aircraft at
//     the rigid body's attitude (04's setPose has no roll past upright or pitch past vertical);
//   · 04's Sortie is given a `flyer` (its one hook, in Sortie.step);
//   · a system that runs after 04's (order 37) places the camera and the two marks.
// A body always flies through 04's own controls (Pilot.ts, assist()). With ?flyControls=classic, or
// "Use the old keys" in the sheet, the keys are 04's again and this layer's controls, camera and
// marks do not act. What those controls fly in the air is a separate choice (?flyBody, or the sheet):
// the rigid aircraft, or 04's point mass. With both set to classic the aircraft are 04's exactly.

import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import type { Sortie } from '../craft/seaplane/Sortie';
import type { Seat } from '../craft/seaplane/seats';
import { aero, ALIGHT_MAX } from '../craft/seaplane/FlightPhysics';
import { Vector3 } from '../world/kit.js';
import { Flyer } from './flyer';
import { Controls, padInput, sanitize, PROFILE_NAMES, type FlightSettings, type RawInput, type Profile } from './controls';
import { FlightCamera, camQuat, project, keepInFrame, CAMERA, type CamInput, type CamView } from './camera';
import { DrawnPose } from './draw';
import { SeaPatch } from './skim';
import { SeaPoints } from './seaPoints';
import { PRESETS } from './modes';
import { NOSE_DATUM } from './instructor';
import { DAMAGE_RULES, damageBump, vne } from './damage';
import { Reticle } from './reticle';
import { buildSheet, keyName, type Sheet } from './sheet';
import { FlightTrace, outlineOnScreen, HELD, LIMITERS, type Outline } from './trace';
import { type Quat, v3, quat, qmul, qaxis, qFromHPB, rot, sstep, clamp, DEG } from './vec';

const VIEWS: CamView[] = ['chase', 'close', 'cockpit'];
const TRAVEL = { aileron: 16, elevator: 12, rudder: 10 }; // 04's control travel, degrees (Seaplane.js)
const AXIS_Z = new Vector3(0, 0, 1), AXIS_Y = new Vector3(0, 1, 0);
const FWD = v3(0, 0, 1);

interface Node3 { quaternion: { setFromAxisAngle(axis: unknown, angle: number): void } }
interface Keys { down(code: string): boolean; hit(code: string): boolean }
interface Ctx { keys: Keys; signal: unknown; now: number; keyboardUntil: number; source: string; bus?: { emit(type: string, data: unknown): void } | null }
/** what this module needs of a seaplane (Seaplane.js is plain JavaScript) */
interface Plane {
  id: string; kind: string; name: string;
  core: Sortie;
  spec: { line?: string };
  root: { position: { x: number; y: number; z: number; set(x: number, y: number, z: number): void }; quaternion: { x: number; y: number; z: number; w: number; set(x: number, y: number, z: number, w: number): void }; updateMatrixWorld(force: boolean): void; localToWorld<T>(v: T): T };
  surfaces: { left: Node3[]; right: Node3[]; elevator: Node3[]; rudder: Node3[] };
  seat: Seat;
  float: { y: number; pitch: number; roll: number };
  update(dt: number, ctx: Ctx, active: boolean): void;
  hint(ctx: Ctx): { key: string; text: string } | null;
  help(): { title: string; lines: { move: string; does: string }[] };
}
interface HostCamera { position: { set(x: number, y: number, z: number): void }; quaternion: { set(x: number, y: number, z: number, w: number): void }; fov: number; aspect: number; updateProjectionMatrix(): void; updateMatrixWorld(force: boolean): void }
interface Host { shadows?: { periods?: number[] }; camera: HostCamera; input: Keys & { dom: HTMLCanvasElement; mouseDown: boolean; rightDown: boolean }; terrainData: { heightAt(x: number, z: number): number }; cameraWaterHeight?: number; freeCam?: boolean; colliders?: { resolveCapsule(p: unknown, radius: number, height: number, step?: number): unknown } }

declare module '../kernel/events' {
  interface ArcadeEvents {
    /** who is flying the aircraft changed: the body (04's controls) or conventional controls, and with which profile and preset */
    'flight:control': { craft: string; by: 'body' | 'conventional'; profile: string; preset: string };
    /** load above what her structure is given for has begun (on) or eased (off): she creaks */
    'flight:strain': { craft: string; on: boolean };
    /** speed above her limit has begun (on) or eased (off): she flutters */
    'flight:flutter': { craft: string; on: boolean };
    /** something of her is hurt and stays hurt until the mooring: level 0..1 */
    'flight:damage': { craft: string; part: 'airframe' | 'engine'; level: number; cause: string };
    /** her structure has failed in the air (she falls; craft:mishap follows when she meets the sea) */
    'flight:failure': { craft: string; cause: string };
    /** her hull or a float has touched the water while she flies on (on), or has been clear of it for a third of a
     *  second (off: with how long it was wet and what the water took from her speed). Never an alighting or a take-off */
    'flight:skim': { craft: string; on: boolean; kmh: number; seconds?: number; lostKmh?: number };
  }
}

export default defineModule({
  id: 'flight',
  order: 45, // after craft/seaplane (40): the craft exist and 04's module has installed
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app as unknown as Host;
    const planes = (arcade.fleet.crafts as unknown as Plane[]).filter((c) => c.kind === 'fly' && c.core && typeof c.core.step === 'function');
    if (!planes.length || typeof document === 'undefined') return;

    // ---- settings: saved with the player's progress; the URL can override three of them for a visit
    const saved = arcade.progress.section<{ settings: Record<string, unknown> }>('flight', { settings: {} });
    const settings: FlightSettings = sanitize(saved.data.settings);
    const save = (): void => { saved.data.settings = settings as unknown as Record<string, unknown>; saved.save(); };
    // (the URL's choices are applied once, at the start of the visit: the sheet can change them afterwards)
    const fControls = k.flags.get('flyControls'), fProfile = k.flags.get('flyProfile'), fMode = k.flags.get('flyMode'), fBody = k.flags.get('flyBody');
    const harness = k.flags.has('flyHarness'), debug = k.flags.has('flyDebug');
    // (the follow-up of 2026-12-20, each part of which can be left out for a flight before and after: ?flyWithout=between,frame …, or all)
    const without = new Set(String(k.flags.get('flyWithout') ?? '').split(',').map((x) => x.trim()).filter(Boolean));
    const polish = (name: string): boolean => !without.has('all') && !without.has(name);
    const effective = (): void => {
      if (fControls === 'classic' || fControls === 'wt') settings.scheme = fControls;
      if (fProfile === 'mouseAim' || fProfile === 'direct' || fProfile === 'mouseJoystick') settings.profile = fProfile as Profile;
      if (fMode === 'arcade' || fMode === 'realistic') settings.preset = fMode;
      if (fBody === 'rigid' || fBody === 'classic') settings.bodyModel = fBody;
    };
    effective();

    const flyers = new Map<Plane, Flyer>();
    for (const p of planes) { const f = new Flyer(p.id); f.pushWide = polish('push'); f.holdUp = polish('turn'); f.keepSpeed = polish('climb'); f.skimOn = polish('skim'); flyers.set(p, f); p.core.flyer = f; }
    const controls = new Controls(flyers.get(planes[0])!.cmd);
    controls.settings = settings;
    controls.cleanHandOver = polish('look');
    const cam = new FlightCamera();
    cam.polish.floor = polish('floor'); cam.polish.look = polish('look');
    const poses = new Map<Plane, DrawnPose>();
    for (const p of planes) { const d = new DrawnPose(); d.polish.between = polish('between'); d.polish.handover = polish('handover'); poses.set(p, d); }
    const reticle = new Reticle();
    // (a row for every drawn frame, behind ?flyTrace or the harness's own start(): trace.ts. It records and changes nothing)
    const trace = new FlightTrace();
    if (k.flags.has('flyTrace')) trace.start();
    const outline: Outline = { x0: 0, x1: 0, y0: 0, y1: 0, outF: 0, outW: 0, outT: 0 };
    const traced = { rigid: false, air: false, view: -1, look: false };
    let sheet: Sheet | null = null;
    const openSheet = (): void => {
      if (!sheet) sheet = buildSheet(settings, () => { save(); }, document);
      sheet.toggle();
      if (sheet.isOpen && document.pointerLockElement) document.exitPointerLock();
    };

    // ---- the mouse: counts while the pointer is locked to the game's canvas (or from the harness)
    const canvas = app.input.dom;
    const mouse = { dx: 0, dy: 0, fakeLock: harness };
    // (the first movement a browser reports after the pointer is taken can be the whole way the pointer travelled to
    // get there: it is not the hand's, and is dropped)
    let fresh = 0;
    document.addEventListener('pointerlockchange', () => { if (document.pointerLockElement === canvas && polish('look')) fresh = 1; });
    window.addEventListener('mousemove', (e) => { if (document.pointerLockElement === canvas) { if (fresh > 0) { fresh--; return; } mouse.dx += e.movementX; mouse.dy += e.movementY; } });
    const wantsMouse = (): boolean => settings.scheme === 'wt' && !harness && !(sheet && sheet.isOpen) && arcade.app.playerMode === 'arcade' && !!arcade.fleet.active && (arcade.fleet.active as unknown as Plane).kind === 'fly';
    canvas.addEventListener('mousedown', (e) => {
      if (e.button !== 0 || document.pointerLockElement === canvas || !wantsMouse()) return;
      // raw counts where the browser gives them (no acceleration from the system); the ordinary lock where it does not
      // (a browser may refuse either way, by throwing or by a promise that rejects: a refusal is not an error)
      const ask = canvas.requestPointerLock as (o?: { unadjustedMovement: boolean }) => Promise<void> | void;
      const quiet = (r: Promise<void> | void, then?: () => void): void => { if (r && typeof (r as Promise<void>).catch === 'function') (r as Promise<void>).catch(() => { then?.(); }); };
      const plain = (): void => { try { quiet(ask.call(canvas)); } catch { /* the browser said no */ } };
      try { quiet(ask.call(canvas, { unadjustedMovement: true }), plain); } catch { plain(); }
    });
    const locked = (): boolean => mouse.fakeLock || document.pointerLockElement === canvas;

    // A card that holds the game (the kernel's `hud.card.pauses`: the ending, and every card of 07's that covers the
    // bay) holds the hand too: while one is open no key, mouse count or pad of the flight's is seen, and nothing the
    // mouse did meanwhile is kept for afterwards. The aim stays where it was and she is flown on to it (07's request of
    // 2026-12-20: nothing of the game done behind an open card). The host's `paused` is the free camera, not a card.
    let cardHolds = false;
    const raw: RawInput = {
      down: (c) => !cardHolds && (c === 'Mouse0' ? app.input.mouseDown : c === 'Mouse2' ? app.input.rightDown : app.input.down(c)),
      hit: (c) => !cardHolds && (c.startsWith('Mouse') ? false : app.input.hit(c)),
      mouseDx: 0, mouseDy: 0, locked: false, pad: null, body: false,
    };
    const readPad = (): void => {
      raw.pad = null;
      if (!settings.gamepad || typeof navigator === 'undefined' || !navigator.getGamepads) return;
      for (const g of navigator.getGamepads()) if (g && g.connected && g.mapping === 'standard') { raw.pad = padInput(g.axes, g.buttons, settings.deadzone, settings.padCurve); return; }
    };

    // ---- scratch
    const nose = v3(), eye = v3(), _e = new Vector3(), qDraw: Quat = quat(), qDatum: Quat = qaxis(quat(), 1, 0, 0, NOSE_DATUM), _q: Quat = quat();
    const noseMark = { x: 0, y: 0, front: true }, aimMark = { x: 0, y: 0, front: true }, _dir = v3(), _pos = v3(), _rq: Quat = quat(), _at = v3(), _vel = v3();
    const state = { conventional: false, mine: false, lastBy: '' as string, jolt: 0, said: false, told: new Set<string>(), bumpAt: -9 };
    /** what happened to her structure and engine, said once and put on the bus (06 hears it there) */
    const report = (p: Plane, f: Flyer): void => {
      for (const e of f.events.splice(0)) {
        if (e.what === 'strain') { k.bus.emit('flight:strain', { craft: p.id, on: e.on }); if (e.on) k.hud.toast.show({ text: 'She is straining: ease the pull', ms: 2400 }); }
        else if (e.what === 'flutter') { k.bus.emit('flight:flutter', { craft: p.id, on: e.on }); if (e.on) k.hud.toast.show({ text: 'Too fast: she is fluttering. Throttle back and ease her out', ms: 3200 }); }
        else if (e.what === 'damage') {
          k.bus.emit('flight:damage', { craft: p.id, part: e.part, level: e.level, cause: e.cause });
          const key = e.part + ':' + (e.level >= 0.6 ? 'bad' : 'some');
          if (!state.told.has(key)) { state.told.add(key); k.hud.toast.show({ text: e.part === 'engine' ? (e.level >= 0.6 ? 'Her engine is badly hurt: little power left' : 'Her engine is hurt: less power') : (e.level >= 0.6 ? 'She is badly strained: her controls are heavy and slow' : 'Her airframe is strained: she answers more slowly'), ms: 3600 }); }
          state.jolt = Math.max(state.jolt, 0.5);
        } else if (e.what === 'failure') { k.bus.emit('flight:failure', { craft: p.id, cause: e.cause }); k.hud.toast.show({ text: e.say, ms: 4000 }); state.jolt = 1; }
      }
    };
    k.bus.on('craft:alight', (d) => { state.jolt = Math.max(state.jolt, d.hard ? 1 : 0.35); });
    k.bus.on('craft:mishap', () => { state.jolt = 1; });
    k.bus.on('craft:leave', () => { if (document.pointerLockElement === canvas) document.exitPointerLock(); if (sheet && sheet.isOpen) sheet.close(); controls.throttle = 0; shadowsFor(0); });

    /** The engine redraws its nearest shadow map every frame, the next every second frame and the far one every fourth
     *  (vendored Shadows.js, `periods`: right for a world that hardly moves). An aircraft moves a metre and more a frame,
     *  and the chase camera has her on the boundary of the first two maps: every other frame she was shaded from a map
     *  drawn with her a frame behind, so her wing's shadow fell on a float in one frame and missed it in the next. Traced
     *  on the Mac, 2026-12-20, eight frames running at 65 m/s: the port float's brightness read 39 56 37 57 40 61 45 64 as
     *  the engine is, and 38 36 37 39 41 43 45 43 with every map redrawn every frame, nothing else changed. So while an
     *  aircraft is the craft in hand and is moving fast, every map is redrawn every frame; slow, moored or left, the
     *  engine's own periods are put back exactly. Nothing of the engine is edited: `periods` is its own public setting. */
    let enginePeriods: number[] | null = null;
    const shadowsFor = (speed: number): void => {
      const sh = app.shadows;
      if (!sh || !Array.isArray(sh.periods)) return;
      if (enginePeriods) { if (speed < 6 || !polish('shadows')) { sh.periods = enginePeriods; enginePeriods = null; } }
      else if (speed > 10 && polish('shadows')) { enginePeriods = sh.periods; sh.periods = sh.periods.map(() => 1); }
    };

    // ---- a skim (skim.ts, 2026-12-20; ?flyWithout=skim leaves all of it out): the sea near her hull, whether the water
    // ahead is clear, and what is drawn of a touch. The flight model does the touching; this is its eyes and its paint.
    interface Query { count: number; latency: number; cpu: Float32Array; cpuValid: boolean; version: number; resultInputs: Float32Array; slots: Map<string, { start: number; n: number }>; allocate(name: string, n: number): number; setPoint(i: number, x: number, z: number): void }
    const query = (app as unknown as { query?: Query }).query ?? null;
    const patch = new SeaPatch(96);
    /** ...and the sea along her way for the next second: readings asked for further ahead, kept until she has passed them */
    // (the engine answers 64 points a frame, for everyone. Until 2026-12-25 up to twelve were TAKEN here when the game
    // loaded, less four left for whoever came later; in a build with every lane that left 02's current none, and the
    // skim's stood idle whenever nobody was flying low. Now nothing is taken at load: while the skim is live it asks
    // through eight of the current's nine and gives them back the frame it is not (seaPoints.ts; the budget in
    // COORDINATION/DECISIONS.md, 2026-12-25). With fewer than three to be had, the one height the fleet keeps under
    // her is the sea)
    const seaPts = new SeaPoints();
    /** the places to ask about this frame (x, z a point), how many, and which answer was last read */
    const ask = new Float32Array(32);
    let qN = 0, qAsk = 0, qSeen = -1, qFlip = 0;
    /** what is drawn of a touch: figures a look at the picture set (the harness can change them for a run) */
    const fx = {
      /** spray: drops for each metre of water she wets at a full touch (a touch is "full" at `full` of her weight on one
       *  trail, or `deep` m under: she can be in the water and rising, with no push on her at all); thrown out and up, m/s; the
       *  share of her own speed it is thrown forward with and its life, s (so that it trails off behind her and is gone
       *  within ten metres, before the chase camera comes to it: left standing where she touched the camera flew through
       *  it, and at half her speed for most of a second it piled up under the camera as a white wedge); a drop's size, m;
       *  the mist that goes with it (a share of the drops, and its size). How MANY was set by looking from the chase camera,
       *  which looks along the whole plume at once (the Mac, 2026-12-21, forced touches at skim height): at sixty a metre
       *  (three and a half times what 04 throws from a float on its take-off run) the plume was one solid white wedge; at
       *  twenty, with the drops' speeds a third as different, two streaked arms with water to be seen between them */
      perMetre: 20, full: 0.12, deep: 0.1, sprayOut: 3.5, sprayUp: 1.6, carry: 0.7, life: 0.4, drop: 0.04, mist: 0.15, mistSize: 0.1,
      /** how far the drops' speeds differ among themselves, m/s (and how much more at a full touch): what fills the V in */
      fan: 0.5, fanMore: 0.5,
      /** (the harness only) a touch that is not there, for looking at what is drawn of one: its push in weights (0: none) */
      force: 0,
      /** a wreck in the sea: the splash of it. Drops for each m/s she had (and no more than `splashMost` in all), how hard they
       *  are thrown up and outward, m/s, how long they live, s, their size, m, and the share of her speed the splash keeps */
      splashPer: 25, splashMost: 2400, splashUp: 9, splashOut: 5, splashLife: 1.5, splashDrop: 0.09, splashCarry: 0.1,
      /** the wake: the speed the ocean's own wake simulation is TOLD (never hers), and its strength, foam, pressure and wash as
       *  shares of the fleet's own; seconds a wake is left on the water. Set by looking (the Mac, 2026-12-21, a forced touch seen
       *  from 22 m up): at a boat's own figures nothing was left on the water at all (she is over each patch of it for an eighth
       *  of a second, a boat for most of one); at six times the foam and thirty metres a second, a solid white stripe three
       *  metres wide; at three and a half times the foam, a thin white streak from above but a solid white patch from the chase
       *  camera two metres over it, and that patch lay under the CAMERA (the simulation lays a boat's churn three to ten
       *  metres behind the point it is given). At these, with the boat put six metres ahead of the touch, the churn is
       *  under her where she touches: aerated water and broken white with the spray's two arms over it, and a streak that
       *  is seen from behind, from the side and looking back for a few seconds after she has gone (looked at with the
       *  wash at 2.5, 1.2 and 0.6 and the foam at 2.2 and 1.2: these lie between the two that looked right) */
      wakeSpeed: 7, wakeAmp: 1.5, wakeFoam: 1.6, wakeSource: 2, wakeWash: 1.2, keepS: 30,
      /** how far ahead of the touch the simulation's boat is put, m (see wakeFor) */
      wakeAhead: 6,
    };
    const skimFx = { owed: [0, 0, 0], turn: 0, alive: 0, x: 0, y: 0, z: 0, source: false, said: false, wake: 0, fx: null as number | null, fz: null as number | null, drops: 0, fed: 0, splashes: 0 };
    /** how much of a touch a trail's last frame was, 0..1: by the water's push, or by how far under she was */
    const touchOf = (t: { on: boolean; load: number; depth: number }): number => (t.on ? Math.sqrt(clamp(Math.max(t.load / fx.full, t.depth / fx.deep), 0, 1)) : 0);
    /** (the harness only) the aircraft in hand feels no wind: a pass flown twice is then the same pass */
    let stillAir = false;
    const _sp = new Vector3(), _sv = new Vector3(), _st = new Vector3();
    const CLEAR_AHEAD = [0, 0.4, 0.8, 1.3, 1.9];
    interface FleetWater { waterAt(c: unknown): { h: number; nx: number; ny: number; nz: number } }
    /** before her flight model steps: the sea's readings that have come back, the points to ask about next, and whether
     *  the water under her and for two seconds ahead is open (over 1.3 m deep, and with nothing solid in it) */
    const seaFor = (p: Plane, f: Flyer, dt: number, now: number): void => {
      const core = p.core, s = core.s, air = f.air;
      if (!f.skimOn || !f.rigid || core.height > 30) { f.sea = null; f.clear = 1; qAsk = 0; seaPts.rest(); if (patch.count) patch.clear(); return; }
      const w = (arcade.fleet as unknown as FleetWater).waterAt(p);
      let clear = 1;
      for (const t of CLEAR_AHEAD) {
        const x = s.x + air.v.x * t, z = s.z + air.v.z * t;
        // (open water is water she can be IN without touching bottom: her keel is half a metre down and she is gone at 0.8.
        // It was a metre to two and a half, which held her off water a boat floats in)
        clear = Math.min(clear, sstep(0.7, 1.3, w.h - app.terrainData.heightAt(x, z)));
        if (clear > 0 && app.colliders) { _e.set(x, w.h + 0.6, z); app.colliders.resolveCapsule(_e, 2.5, 1.2, 0); if (Math.hypot(_e.x - x, _e.z - z) > 0.05) clear = 0; }
      }
      f.clear = clear;
      // (which points she asks through now: her own if she has any, and the current's last eight while she is this low)
      const idx = query && polish('skim') ? seaPts.use(query) : null;
      qN = idx ? idx.length : 0;
      if (!query || !idx || qN < 3) { f.sea = null; qAsk = 0; return; }
      // the engine's answers to what was asked a frame or three ago: a height and a slope at each place. All of them
      // are under her or just ahead of where she is: nothing further along her way is looked at (a wave is met, not avoided)
      const tips = f.skim.hull.trails === 3 && qN >= 8 ? 2 : 0, near = qN - tips;
      if (query.cpuValid && query.version !== qSeen) {
        qSeen = query.version;
        for (let i = 0; i < qN; i++) {
          const j = idx[i] * 4, x = query.resultInputs[j], z = query.resultInputs[j + 1];
          if (Math.hypot(x - s.x, z - s.z) > 220) continue;
          const nx = query.cpu[j + 1], nz = query.cpu[j + 2], ny = Math.sqrt(Math.max(1 - nx * nx - nz * nz, 0.05));
          patch.add(x, z, query.cpu[j], -nx / ny, -nz / ny, now);
        }
      }
      patch.prune(now);
      const b = patch.base, ny = Math.max(w.ny, 0.3);
      b.x = s.x; b.z = s.z; b.h = w.h; b.sx = -w.nx / ny; b.sz = -w.nz / ny;
      f.sea = patch;
      // what to ask now: points along each keel's track, about where she will be when the answer comes
      const vh = Math.hypot(air.v.x, air.v.z), hx = vh > 1 ? air.v.x / vh : Math.sin(air.psi), hz = vh > 1 ? air.v.z / vh : Math.cos(air.psi);
      const lead = clamp(query.latency, 0.01, 0.12) + dt, lines = f.skim.hull.trails === 2 ? 2 : 1, n = Math.floor(near / lines);
      const span = 5.5 + vh * 0.06, step = span / Math.max(n - 1, 1), a0 = -1.5 + (qFlip ^= 1) * 0.5 * step + vh * lead;
      const side = lines === 2 ? Math.abs(f.skim.hull.points[0].x) : 0;
      for (let l = 0; l < lines; l++) for (let j = 0; j < n; j++) {
        const a = a0 + j * step, o = lines === 2 ? (l === 0 ? side : -side) : 0;
        const q2 = (l * n + j) * 2; ask[q2] = s.x + hx * a + hz * o; ask[q2 + 1] = s.z + hz * a - hx * o;
      }
      // (a hull with wing-tip floats: one point under each, so that a float is met by the water that is under it)
      for (let i = 0; i < tips; i++) { const tp = f.skim.hull.points[f.skim.hull.points.length - 2 + i], a = tp.z + vh * lead, q2 = (near + i) * 2; ask[q2] = s.x + hx * a + hz * tp.x; ask[q2 + 1] = s.z + hz * a - hx * tp.x; }
      // (a point no line took, when the lines do not divide evenly: asked about under her, never left where it last was)
      for (let i = lines * n; i < near; i++) { ask[i * 2] = s.x; ask[i * 2 + 1] = s.z; }
      qAsk = qN;
    };
    /** A wreck in the sea, at the frame it happens: the splash of it, where she went in. Until 2026-12-22 nothing was
     *  drawn of a crash: one frame she was flying at 220 km/h, the next she sat still in the water with the words "She
     *  went in" over her, and no water had moved (the graded approaches flown that day, the film of the last one). The
     *  wreck, its seconds, its words and its camera are 04's and are as they were; this is only the water. A crown thrown
     *  up and outward along her length, heavier drops through it, and mist that hangs: more the faster she was */
    const wrecks = new WeakMap<Plane, { was: boolean; v: number; hx: number; hz: number }>();
    const wreckSplash = (p: Plane): void => {
      const core = p.core, s = core.s, W = wrecks.get(p) ?? { was: core.wreck > 0, v: 0, hx: 0, hz: 1 };
      wrecks.set(p, W);
      const now = core.wreck > 0;
      if (now && !W.was && W.v > 8 && core.env.groundH < core.env.waterH - 0.3) {
        const sp = (app as unknown as { spray?: { emit(p: unknown, v: unknown, n: number, size?: number, kind?: number, opts?: Record<string, unknown>): void } }).spray;
        if (sp) {
          const n = Math.min(fx.splashMost, Math.round(fx.splashPer * W.v)), y = (arcade.fleet as unknown as FleetWater).waterAt(p).h + 0.1, fwd = W.v * fx.splashCarry, half = 0.5 * core.a.span * 0.45;
          // along her length, from her tail to a little ahead of her bows
          _sp.set(s.x - W.hx * half, y, s.z - W.hz * half); _st.set(s.x + W.hx * half * 1.4, y, s.z + W.hz * half * 1.4);
          for (const side of [1, -1]) {
            _sv.set(W.hx * fwd + W.hz * side * fx.splashOut, fx.splashUp, W.hz * fwd - W.hx * side * fx.splashOut);
            sp.emit(_sp, _sv, Math.round(n * 0.3), fx.splashDrop, 3 /* SPRAY.SPRAY */, { spread: 3.2, jitter: 0.9, life: fx.splashLife, to: _st, sizeJitter: 0.6 });
          }
          _sv.set(W.hx * fwd, fx.splashUp * 1.25, W.hz * fwd);
          sp.emit(_sp, _sv, Math.round(n * 0.2), fx.splashDrop * 0.8, 0 /* SPRAY.DROPLET */, { spread: 4.5, jitter: 1.2, life: fx.splashLife * 1.2, to: _st, sizeJitter: 0.7 });
          _sv.set(W.hx * fwd * 0.6, fx.splashUp * 0.4, W.hz * fwd * 0.6);
          sp.emit(_sp, _sv, Math.round(n * 0.2), 0.35, 1 /* SPRAY.MIST */, { spread: 2.4, jitter: 1.6, life: fx.splashLife * 1.8, to: _st, sizeJitter: 0.5 });
          skimFx.drops += n; skimFx.splashes++;
        }
      }
      W.was = now;
      // (what she had the frame before: 04 stops her dead at the wreck, so her speed there is the one she came with)
      if (!now) { const vx = Math.sin(s.chi) * s.v, vz = Math.cos(s.chi) * s.v, v = Math.hypot(vx, vz); W.v = s.mode === 'air' ? Math.max(s.v, v) : s.v; if (v > 1) { W.hx = vx / v; W.hz = vz / v; } }
    };
    /** after her flight model has stepped: the spray of whatever touched, thrown out and up from the water where it
     *  touched and left behind her; and the word of it on the bus. One trail for a hull, one for each float */
    const sprayFor = (p: Plane, f: Flyer): void => {
      wreckSplash(p);
      const K = f.skim, air = f.air, vh = Math.hypot(air.v.x, air.v.z);
      if (f.rigid && K.wet && !skimFx.said) { skimFx.said = true; k.bus.emit('flight:skim', { craft: p.id, on: true, kmh: Math.round(air.V * 3.6) }); }
      else if (skimFx.said && (!f.rigid || K.dryT > 0.33)) { skimFx.said = false; k.bus.emit('flight:skim', { craft: p.id, on: false, kmh: Math.round(air.V * 3.6), seconds: Math.round((K.wetT > 0 ? K.wetT : K.lastT) * 100) / 100, lostKmh: Math.round(K.speedLost * 36) / 10 }); }
      const sp = (app as unknown as { spray?: { emit(p: unknown, v: unknown, n: number, size?: number, kind?: number, opts?: Record<string, unknown>): void } }).spray;
      if (!sp || !f.rigid || vh < 5) return;
      const hx = air.v.x / vh, hz = air.v.z / vh;
      // (she is drawn a part of a step ahead of the model, draw.ts: what she throws up is put there too)
      const cx = p.root.position.x - p.core.s.x, cz = p.root.position.z - p.core.s.z;
      // (the harness only: a touch that is not there, to look at what is drawn of one. `force` is its push in weights)
      if (fx.force > 0) { const t = K.trails[0], x = p.core.s.x + hx * 0.6, z = p.core.s.z + hz * 0.6; if (!t.on) { t.on = true; t.x0 = skimFx.fx ?? x; t.z0 = skimFx.fz ?? z; t.x1 = x; t.z1 = z; t.y = (arcade.fleet as unknown as FleetWater).waterAt(p).h; t.load = fx.force; t.depth = 0; t.steps = 2; } skimFx.fx = x; skimFx.fz = z; } else skimFx.fx = skimFx.fz = null;
      for (let i = 0; i < K.trails.length; i++) {
        const t = K.trails[i], kk = touchOf(t);
        if (!t.on || kk < 0.05) { skimFx.owed[i] = 0; continue; }
        // by the METRE of water she wets, not by the second: a tap of a hundredth of a second at 200 km/h is half a metre
        // of water, and is seen. From where she first touched since the last frame to a step's travel past where she last
        // did: no gap at any frame rate
        const x1 = t.x1 + hx * vh / 120, z1 = t.z1 + hz * vh / 120, len = Math.hypot(x1 - t.x0, z1 - t.z0);
        const want = fx.perMetre * kk * len + skimFx.owed[i], n = Math.floor(want); skimFx.owed[i] = want - n;
        if (n <= 0) continue;
        _sp.set(t.x0 + cx, t.y + 0.04, t.z0 + cz); _st.set(x1 + cx, t.y + 0.04, z1 + cz);
        const out = 1.2 + fx.sprayOut * kk, fwd = vh * fx.carry;
        for (const side of [1, -1]) {
          _sv.set(hx * fwd + hz * side * out, 0.6 + fx.sprayUp * kk, hz * fwd - hx * side * out);
          sp.emit(_sp, _sv, Math.max(1, Math.round(n / 2)), fx.drop, 3 /* the engine's SPRAY.SPRAY */, { spread: fx.fan + fx.fanMore * kk, jitter: 0.15, life: fx.life + 0.1 * kk, to: _st, sizeJitter: 0.5 });
          skimFx.drops += Math.max(1, Math.round(n / 2));
        }
        if (fx.mist > 0) { _sv.set(hx * fwd, 0.5 + 0.6 * kk, hz * fwd); sp.emit(_sp, _sv, Math.max(1, Math.round(n * fx.mist)), fx.mistSize, 1 /* SPRAY.MIST */, { spread: 0.8, jitter: 0.3, life: 1.3 * fx.life + 0.1 * kk, to: _st, sizeJitter: 0.4 }); }
      }
    };
    /** The wake of a touch, in the ocean's own wake simulation (vendored, not edited). That simulation follows ONE boat:
     *  the fleet's stand-in for the craft in hand, which 04's module stills while she is in the air so that no foam
     *  follows a flying aircraft. A touch is fed to it as what it is: the stand-in is put AT the contact (each wet trail
     *  in its turn, a frame each), moving the way she goes at a boat's speed (`wakeSpeed`; never hers), with the wash and
     *  the strength scaled by how hard she is touching. Dry again, it is stilled where the last touch was, its pressure
     *  switched off, and the waves already made are left on the water to spread and fade. Afloat, everything is the
     *  fleet's and 04's as before. Called after 04's system (order 35) has stilled the stand-in for this frame. */
    interface WakeBoat { position: { set(x: number, y: number, z: number): void }; velocity: { set(x: number, y: number, z: number): void }; driven: boolean; throttle: number; rpm: number }
    const wakeFor = (p: Plane, f: Flyer, dt: number): void => {
      const wake = (arcade.app as unknown as { wake?: { boat?: unknown; sourceGain: number; amplitude: { value: number }; foamGain: { value: number } } }).wake;
      const fleet = arcade.fleet as unknown as { wakeProxy?: WakeBoat; _wakeHome?: { amplitude: number; sourceGain: number; foamGain: number } | null };
      const proxy = fleet.wakeProxy, home = fleet._wakeHome, K = f.skim, s = p.core.s;
      skimFx.wake = 0;
      if (!wake || !proxy || !home || wake.boat !== proxy) { K.drain(); return; }
      if (s.mode !== 'air' || !f.rigid || !f.skimOn) {
        if (skimFx.source) { wake.sourceGain = home.sourceGain; skimFx.source = false; }
        skimFx.alive = 0; K.drain(); return;
      }
      let pick = -1;
      for (let j = 1; j <= K.trails.length; j++) { const i = (skimFx.turn + j) % K.trails.length; if (touchOf(K.trails[i]) >= 0.05) { pick = i; break; } }
      if (pick >= 0) {
        const t = K.trails[pick], air = f.air, vh = Math.max(Math.hypot(air.v.x, air.v.z), 1), kk = touchOf(t);
        // (the simulation lays a boat's churn from its transom aft, three to ten metres behind the point it is given:
        // the stand-in is put that far AHEAD of the touch, so that what is left on the water is left where she touched)
        skimFx.turn = pick; skimFx.alive = fx.keepS; skimFx.fed++; skimFx.x = t.x1 + (air.v.x / vh) * fx.wakeAhead; skimFx.y = t.y; skimFx.z = t.z1 + (air.v.z / vh) * fx.wakeAhead; skimFx.wake = 1;
        proxy.position.set(skimFx.x, t.y, skimFx.z);
        proxy.velocity.set((air.v.x / vh) * fx.wakeSpeed, 0, (air.v.z / vh) * fx.wakeSpeed);
        proxy.driven = true; proxy.throttle = fx.wakeWash * kk; proxy.rpm = 1;
        wake.sourceGain = home.sourceGain * fx.wakeSource * (0.35 + 0.65 * kk); skimFx.source = true;
      } else if (skimFx.alive > 0) {
        skimFx.alive -= dt;
        proxy.position.set(skimFx.x, skimFx.y, skimFx.z); proxy.velocity.set(0, 0, 0); proxy.driven = false; proxy.throttle = 0; proxy.rpm = 0;
        wake.sourceGain = 0; skimFx.source = true;
      } else if (skimFx.source) { wake.sourceGain = home.sourceGain; skimFx.source = false; }
      if (skimFx.alive > 0) { const out = Math.min(1, skimFx.alive / 4); wake.amplitude.value = home.amplitude * fx.wakeAmp * out; wake.foamGain.value = home.foamGain * fx.wakeFoam * out; }
      K.drain();
    };

    /** In the air a fixed-pitch propeller's speed follows the air as well as the engine: it is held back when she is
     *  slow, driven round in a dive, and windmills with the throttle closed (damage.ts, revInAir). 04's `rev` (the one
     *  number its drawn propeller, its cockpit needles, its telemetry and so the sound all take) follows the engine
     *  alone, so while the rigid body has her that number is brought to the air's as well, with a heavy airscrew's lag.
     *  On the water it is 04's own, untouched. */
    const shownRev = new Map<Plane, number>();
    const airRev = (p: Plane, f: Flyer, dt: number): void => {
      const core = p.core as unknown as { rev?: number };
      if (typeof core.rev !== 'number') return;
      if (!f.rigid) { shownRev.set(p, core.rev); return; }
      const now = shownRev.get(p) ?? core.rev, to = f.rev;
      const next = now + (to - now) * (1 - Math.exp(-dt / (to > now ? 0.5 : 1.2)));
      shownRev.set(p, next); core.rev = next;
    };
    /** her control surfaces where the rigid body's are, on 04's pivots through 04's travel */
    const surfacesOf = (p: Plane, f: Flyer): void => {
      const air = f.air;
      for (const o of p.surfaces.left) o.quaternion.setFromAxisAngle(AXIS_Z, -air.da * TRAVEL.aileron * DEG);
      for (const o of p.surfaces.right) o.quaternion.setFromAxisAngle(AXIS_Z, air.da * TRAVEL.aileron * DEG);
      for (const o of p.surfaces.elevator) o.quaternion.setFromAxisAngle(AXIS_Z, air.de * TRAVEL.elevator * DEG);
      for (const o of p.surfaces.rudder) o.quaternion.setFromAxisAngle(AXIS_Y, air.dr * TRAVEL.rudder * DEG);
    };
    /** her fuselage's attitude as it is drawn: the rigid body's when it has her, else 04's heading, pitch and bank */
    const drawn = (p: Plane, f: Flyer): Quat => {
      if (f.rigid) return qmul(qDraw, f.air.q, qDatum);
      return qFromHPB(qDraw, p.core.s.chi, p.float.pitch, p.float.roll);
    };

    // ---- each seaplane's update, wrapped
    const masked: Keys = { down: () => false, hit: (c) => (c === 'KeyR' || c === 'Enter' || c === 'NumpadEnter') && app.input.hit(c) };
    for (const p of planes) {
      const f = flyers.get(p)!, core = p.core;
      const update = p.update.bind(p), hint = p.hint.bind(p), help = p.help.bind(p);
      // (the word in the strip beside her name. 04's is "alighting" for anything under twelve metres and sinking, which
      // was true of every low flight when she could not be on the water fast. Flown by this layer she can touch it at
      // twice her alighting speed and fly on: that is a skim, and reading "alighting" at 275 km/h was 09's finding of
      // 2026-12-21. Two words are this layer's, only while it flies her in the air: "skimming" while her hull or a float
      // is in the water (and for 0.6 s after: a skim is touch after touch), whichever of 04's words for flying it
      // stands in for; and "low over the water" for 04's "alighting" while she is too fast to alight. All else is 04's)
      const worded = p as unknown as { status(): string }, status = worded.status.bind(p);
      const flyingWords = new Set(['alighting', 'airborne', 'climbing', 'descending']);
      worded.status = () => {
        const word = status();
        if (!state.conventional || !f.rigid || !flyingWords.has(word)) return word;
        if (f.skim.wet || f.skim.dryT < 0.6) return 'skimming';
        return word === 'alighting' && f.air.V > ALIGHT_MAX * aero(core.a).stall ? 'low over the water' : word;
      };
      let wasFree = false;
      p.update = (dt, ctx, active) => {
        if (!active) {
          // (the craft in hand with nobody at her controls: the free camera is on. What the mouse does meanwhile is
          // thrown away, not kept for the first frame afterwards)
          if ((arcade.fleet.active as unknown) === p) mouse.dx = mouse.dy = 0;
          update(dt, ctx, false); f.cmd.source = 'body'; return;
        }
        // (whoever is flying her: a body's flight shows the same shadows)
        shadowsFor(core.wreck > 0 ? 0 : core.speed);
        seaFor(p, f, dt, ctx.now);
        // the sheet opens whoever is flying and whichever keys are chosen (or "use the old keys" could not be undone)
        if (stillAir) { const w = (ctx as unknown as { wind: { x: number; z: number } }).wind; w.x = 0; w.z = 0; }
        cardHolds = k.hud.card.pauses;
        if (!cardHolds && settings.bindings.settings.some((c) => app.input.hit(c))) openSheet();
        // the player's hands (none of them while a card holds the game)
        raw.mouseDx = cardHolds ? 0 : mouse.dx; raw.mouseDy = cardHolds ? 0 : mouse.dy; mouse.dx = mouse.dy = 0;
        if (trace.on) { const T = trace.pending; T.mdx = raw.mouseDx; T.mdy = raw.mouseDy; T.dt = dt; T.steps = 0; T.rem = 0; f.steps = 0; }
        raw.locked = locked() && !(sheet && sheet.isOpen) && !cardHolds;
        // (nor does a body take her behind the card: a lean while reading turns nothing. With "use the old keys" she is
        // 04's entirely, as 04 left her, and that case is 04's)
        raw.body = !!ctx.signal && !cardHolds;
        readPad(); if (cardHolds) raw.pad = null;
        const s = core.s, free = core.phase === 'free' && core.wreck <= 0;
        // (a mishap, a tow home or a warp back to her berth closes the lever, as 04 closes a body's: left open, she started
        // her engine again by herself the moment she was back at her mooring. Seen in the film of the dive that broke her up)
        if (wasFree && !free) controls.throttle = 0;
        if (free !== wasFree || !free) { if (!free) { f.reset(); cam.reset(); state.told.clear(); poses.get(p)!.reset(); } controls.reseed(); wasFree = free; }
        rot(nose, drawn(p, f), FWD);
        controls.cmd = f.cmd;
        const frame = cam.frame();
        controls.update(dt, raw, { right: frame.right, up: frame.up, fovScale: clamp(cam.out.fov / CAMERA.fov, 0.3, 1.2), nose, air: s.mode === 'air', free, lever: core.pilot.lever });
        const conv = controls.conventional;
        state.conventional = conv;
        f.preset = PRESETS[settings.preset]; f.groundAssist = settings.groundAssist; f.spinGuard = settings.spinGuard;
        f.bodyRigid = settings.bodyModel === 'rigid';
        // a bump against something solid on the water (04 stops or slides her): it costs her something, once a moment
        const I = (p as unknown as { input: { collide?: ((x: number, y: number, z: number) => unknown) & { flight?: boolean } } }).input;
        if (I && I.collide && !I.collide.flight) {
          const inner = I.collide;
          const outer = ((x: number, y: number, z: number) => { const hit = inner(x, y, z); if (hit && core.s.mode === 'water' && ctx.now - state.bumpAt > 1.5 && core.s.v > 3) { state.bumpAt = ctx.now; damageBump(DAMAGE_RULES[settings.preset], f.damage, core.s.v, f.events); } return hit; }) as typeof inner;
          outer.flight = true; I.collide = outer;
        }
        cam.T.roll = settings.horizonRoll; cam.T.dist = settings.camDistance;
        const by = conv ? 'conventional' : 'body';
        if (by !== state.lastBy) { state.lastBy = by; k.bus.emit('flight:control', { craft: p.id, by, profile: settings.profile, preset: settings.preset }); }
        // (a body on the rigid aircraft: 04 draws her, at the attitude the rigid body gives it; her surfaces are shown where the rigid body's are)
        if (!conv) { update(dt, ctx, true); sprayFor(p, f); poses.get(p)!.reset(); if (f.rigid && core.wreck <= 0) { surfacesOf(p, f); p.root.updateMatrixWorld(true); } airRev(p, f, dt); report(p, f); return; }

        // this layer has her: the lever is ours, and 04's own flight keys are not seen
        core.pilot.lever = f.cmd.throttle; core.pilot.notch = -1;
        if (controls.engineCut && (s.engine || s.startT > 0)) { s.engine = false; s.startT = 0; }
        if (controls.hitView) { core.view = (core.view + 1) % VIEWS.length; ctx.bus?.emit('fly:view', { craft: p.id, view: VIEWS[core.view] }); }
        const keys = ctx.keys, sig = ctx.signal;
        ctx.keys = masked; ctx.signal = null;
        try { update(dt, ctx, true); } finally { ctx.keys = keys; ctx.signal = sig; }
        ctx.keyboardUntil = ctx.now + 1.5;
        if (trace.on) {
          // (how many fixed steps 04's loop took this frame, and what it left over: read, never written)
          const T = trace.pending, b = settings.bindings, held = (a: keyof typeof b): boolean => b[a].some((c) => raw.down(c));
          T.steps = f.steps; T.rem = (core as unknown as { acc?: number }).acc ?? 0;
          T.held = (controls.freeLook ? HELD.freeLook : 0) | (controls.lookBack ? HELD.lookBack : 0) | (controls.zoom ? HELD.zoom : 0)
            | (held('rollLeft') ? HELD.rollL : 0) | (held('rollRight') ? HELD.rollR : 0) | (held('pitchUp') ? HELD.pitchU : 0) | (held('pitchDown') ? HELD.pitchD : 0)
            | (held('yawLeft') ? HELD.yawL : 0) | (held('yawRight') ? HELD.yawR : 0) | (held('throttleUp') ? HELD.thrU : 0) | (held('throttleDown') ? HELD.thrD : 0);
        }
        airRev(p, f, dt);
        report(p, f);

        // Where she is drawn (draw.ts): the flight model's pose after its last step (the rigid body's in the air, at any
        // attitude; 04's own on the water), carried on for the part of a step its accumulator still holds, with the step
        // of a hand-over between the two models let go smoothly. The model itself is not touched.
        const D = poses.get(p)!;
        if (free && core.wreck <= 0) {
          const air = f.air, q = drawn(p, f);
          if (f.rigid) { _at.x = s.x; _at.y = s.y; _at.z = s.z; _vel.x = air.v.x; _vel.y = air.v.y; _vel.z = air.v.z; }
          else { const v = s.mode === 'air' ? s.groundSpeed : s.v; _at.x = s.x; _at.y = p.float.y; _at.z = s.z; _vel.x = Math.sin(s.chi) * v; _vel.y = s.mode === 'air' ? s.vs : 0; _vel.z = Math.cos(s.chi) * v; }
          D.update(dt, _at, q, _vel, f.rigid ? air.w : null, (core as unknown as { acc?: number }).acc ?? 0, s.mode + (f.rigid ? ':rigid' : ''));
          if (f.rigid || D.polish.between || D.easing) {
            p.root.position.set(D.p.x, D.p.y, D.p.z);
            if (f.rigid || D.easing) p.root.quaternion.set(D.q.x, D.q.y, D.q.z, D.q.w);
            if (f.rigid) surfacesOf(p, f);
            p.root.updateMatrixWorld(true);
          }
        } else D.reset();
        sprayFor(p, f);
      };

      // what the prompt says while this layer has her (04's hints speak of its own keys and of the body)
      p.hint = (ctx) => {
        if (!state.conventional || arcade.fleet.active !== (p as unknown)) return hint(ctx);
        const s = core.s, b = settings.bindings, key = (a: keyof typeof b): string => keyName(b[a][0] ?? '?');
        if (core.wreck > 0) return null;
        const mouseProfile = settings.profile !== 'direct';
        if (s.mode === 'water') {
          if (core.phase === 'aboard' && !s.engine && s.startT <= 0) return { key: key('throttleUp'), text: `Hold ${key('throttleUp')} to open the throttle: the engine starts and the launch casts her off` };
          if (core.phase === 'aboard') return { key: '…', text: 'Starting' };
          if (core.phase === 'casting') return { key: '…', text: 'Casting off: the launch swings her bows out to sea' };
          if (mouseProfile && !locked()) return { key: '◎', text: 'Click the picture to fly by mouse. The ring is where you want to go; the cross is her nose' };
          const lift = Math.round(aero(core.a).stall * 1.1 * 3.6);
          if (s.power > 0.5) return settings.profile === 'mouseAim' ? { key: '◎', text: `Keep the ring down the bay; lift it above the horizon at ${lift} km/h and she flies off` } : { key: key('pitchUp'), text: `Hold her straight; ease the stick back at ${lift} km/h` };
          if (f.cmd.throttle < 0.05 && core.stats.flights === 0) return { key: key('throttleUp'), text: `${key('throttleUp')} opens the throttle, ${key('throttleDown')} closes it · ${key('settings')} for the controls` };
          // back on the water after a flight: what 04's hints say, in this layer's keys
          const home = Math.hypot(s.x - core.berth.x, s.z - core.berth.z);
          if (core.idleFar > 4) return { key: '↵', text: `A long way from the float. Enter for a tow back, or ${key('throttleUp')} to taxi` };
          if (home < 45 && f.cmd.throttle > 0.02 && core.stats.flights > 0) return { key: key('throttleDown'), text: `At the float: close the throttle (hold ${key('throttleDown')})` };
          if (f.cmd.throttle < 0.02 && home > 40 && core.stats.flights > 0) return { key: key('throttleUp'), text: settings.profile === 'mouseAim' ? `A little throttle (${key('throttleUp')}), and put the ring on the float to steer for it` : `A little throttle (${key('throttleUp')}), and steer for the float` };
          return null;
        }
        if (mouseProfile && !locked()) return { key: '◎', text: 'Click the picture to take the mouse again' };
        if (f.inst.limiter === 'spin') return { key: '…', text: 'Spinning: the Instructor is recovering her' };
        // held off by the ground assistance while too fast to alight. Over open water that no longer happens (2026-12-22:
        // she is flown down to it), so this is said only where it still does: over shallows, by a shore, with something
        // solid ahead, or with the open-water rule left out (?flyWithout=skim), and it says which
        if (settings.profile === 'mouseAim' && settings.groundAssist && f.rigid && core.height < 8 && f.inst.ground > 0.5 && f.inst.open < 0.5 && f.cmd.aim.y < 0 && f.air.V > ALIGHT_MAX * aero(core.a).stall)
          return f.skimOn
            ? { key: '…', text: 'Shallows, shore or something solid ahead: she is held off it. Over open water she can be flown down onto the sea' }
            : { key: key('throttleDown'), text: `Too fast to alight: she is held off the water. Close the throttle (hold ${key('throttleDown')}) and she is let down` };
        return null;
      };
      p.help = () => {
        if (settings.scheme !== 'wt') return help();
        const b = settings.bindings, key = (a: keyof typeof b): string => b[a].map(keyName).join(' or ');
        return { title: 'Flying the ' + p.name, lines: [
          { move: 'The mouse', does: 'The ring is where you want to go; she banks, pulls and levels by herself. The cross is her nose. Click the picture to take the mouse; Esc gives it back.' },
          { move: `${key('throttleUp')} / ${key('throttleDown')}`, does: 'Throttle up and down. Opening it starts the engine.' },
          { move: `${key('rollLeft')} · ${key('rollRight')}`, does: 'Roll. Held, your hand is on the ailerons instead of the Instructor\'s.' },
          { move: `${key('yawLeft')} / ${key('yawRight')} · ${key('pitchDown')} / ${key('pitchUp')}`, does: 'Rudder · stick forward and back.' },
          { move: `${key('freeLook')} · ${key('lookBack')} · ${key('zoom')}`, does: 'Look around (held) · look back · zoom.' },
          { move: `${key('view')} · ${key('settings')}`, does: `Chase or cockpit view · the controls, and Arcade or Realistic (now ${PRESETS[settings.preset].name}, ${PROFILE_NAMES[settings.profile]}).` },
          { move: 'Your body', does: 'Flies her as before: lean to bank and climb, arms out for power, dip to ease it.' },
          { move: p.name, does: p.spec.line ?? '' },
        ] };
      };
    }

    // ---- the camera and the two marks: after the fleet's chase and 04's views, before rendering
    const ci: CamInput = {
      dt: 0, view: 'chase', pos: v3(), vel: v3(), q: quat(), bank: 0, span: 9, aim: null, eye, lookUp: 0,
      freeLook: false, lookBack: false, zoom: false, lookDx: 0, lookDy: 0, engine: 0, buffet: 0, jolt: 0, shake: 1, cockpitRoll: 1,
      waterH: 0, ground: (x, z) => app.terrainData.heightAt(x, z),
    };
    // (the picture's shape, as the marks last measured it: one layout read a frame, not two)
    let lastAspect = 16 / 9;
    const canvasAspect = (): number => lastAspect;
    const qcopyTo = (o: Quat, a: Quat): Quat => { o.x = a.x; o.y = a.y; o.z = a.z; o.w = a.w; return o; };
    const release = (): void => {
      if (!state.mine) return;
      state.mine = false;
      const c = arcade.fleet.active as unknown as { fov?: number } | null;
      app.camera.fov = (c && c.fov) || 58; app.camera.updateProjectionMatrix();
      reticle.data.show = false; reticle.draw({ left: 0, top: 0, width: 1, height: 1 });
      cam.reset();
    };
    // (the skim's questions are put to the engine AFTER the director has put the current's (its system is order 60): on a
    // frame she is low the last eight of its nine are hers, and on the next frame she is not they are its own again)
    k.registry.systems.add({
      id: 'flight-sea', order: 70,
      queueQueries() {
        if (!query || qAsk <= 0) return;
        const idx = seaPts.idx, n = Math.min(qAsk, idx.length);
        for (let i = 0; i < n; i++) query.setPoint(idx[i], ask[i * 2], ask[i * 2 + 1]);
        qAsk = 0;
      },
    });
    k.registry.systems.add({
      id: 'flight', order: 37,
      drive(dt, paused) {
        const p = arcade.fleet.active as unknown as Plane | null;
        const f = p ? flyers.get(p) : undefined;
        if (p && f) wakeFor(p, f, dt);
        if (!p || !f || paused || app.freeCam || !state.conventional || p.core.phase !== 'free' || p.core.wreck > 0) { release(); return; }
        const core = p.core, s = core.s, air = f.air, A = aero(core.a);
        ci.dt = dt; ci.view = VIEWS[core.view] ?? 'chase';
        // (the camera rides where she is DRAWN: the same place as the flight model's when nothing is carried on or eased)
        const rp = p.root.position, D = poses.get(p)!;
        ci.pos.x = rp.x; ci.pos.y = rp.y; ci.pos.z = rp.z;
        if (f.rigid) { ci.vel.x = air.v.x; ci.vel.y = air.v.y; ci.vel.z = air.v.z; ci.acc = air.acc; }
        else { ci.vel.x = Math.sin(s.chi) * s.v; ci.vel.y = 0; ci.vel.z = Math.cos(s.chi) * s.v; ci.acc = null; }
        const q = f.rigid || D.easing ? qcopyTo(qDraw, D.q) : drawn(p, f); ci.q.x = q.x; ci.q.y = q.y; ci.q.z = q.z; ci.q.w = q.w;
        ci.bank = f.rigid ? air.phi : p.float.roll; ci.span = core.a.span;
        ci.aim = settings.profile === 'mouseAim' ? f.cmd.aim : null;
        _e.set(p.seat.eye[0], p.seat.eye[1], p.seat.eye[2]); p.root.localToWorld(_e);
        eye.x = _e.x; eye.y = _e.y; eye.z = _e.z; ci.lookUp = p.seat.lookUpDeg * DEG;
        ci.freeLook = controls.freeLook; ci.lookBack = controls.lookBack; ci.zoom = controls.zoom; ci.lookDx = controls.lookDx; ci.lookDy = controls.lookDy;
        ci.aimIdle = controls.aimIdle;
        // shake only from what is happening to her: the engine, buffet as the wing nears its stall, a firm arrival
        ci.engine = s.engine ? clamp(s.power * (0.5 + 0.5 * f.rev), 0, 1) : 0;
        // (buffet as the wing nears its stall, scaled by the air's force on her; flutter and strain shake her too)
        // (and the load itself is felt from seven tenths of what her structure is given for, in either preset)
        ci.buffet = f.rigid ? Math.max(sstep(0.8, 1, Math.abs(air.alpha) / A.alphaStall) * clamp(Math.sqrt(air.qbar / (0.5 * 1.225 * (1.3 * A.stall) ** 2)), 0.4, 1.6), 1.4 * f.damage.flutter, 0.7 * f.damage.stress, 0.3 * sstep(0.7, 1, f.damage.gShare)) : 0;
        ci.rev = f.rigid ? f.rev : (core as unknown as { rev?: number }).rev ?? 1;
        ci.widen = f.rigid ? settings.speedFov * sstep(0.6, 1.05, air.V / (core.a.record.topKmh / 3.6)) : 0;
        ci.jolt = state.jolt; state.jolt = 0;
        ci.shake = settings.shake; ci.cockpitRoll = settings.cockpitRoll ? 1 : 0;
        ci.waterH = app.cameraWaterHeight ?? 0;
        const o = cam.update(ci);
        // solid things near the water (the float, its piles, the pier): the camera is pushed out of them sideways, as a walker is
        let pushed = 0;
        if (app.colliders && core.height < 60 && ci.view !== 'cockpit') { _e.set(o.pos.x, o.pos.y - 0.3, o.pos.z); app.colliders.resolveCapsule(_e, 0.5, 0.6, 0); pushed = Math.hypot(_e.x - o.pos.x, _e.z - o.pos.z); o.pos.x = _e.x; o.pos.z = _e.z; }
        // she stays on the picture: when the sea's floor, the ground or the float has MOVED the camera off its boom, the
        // view is turned after her by just enough (camera.ts, keepInFrame). A camera where its boom put it is turned only
        // to keep the picture's very edge (and through a change of view it goes on being turned: keepInFrame lets go as
        // the lens comes near her)
        if (cam.keeps(ci.view) && polish('frame')) keepInFrame(o, canvasAspect(), ci.pos, ci.q, core.a.span, sstep(0.05, 0.6, cam.lifted + pushed));
        const hc = app.camera;
        hc.position.set(o.pos.x, o.pos.y, o.pos.z);
        camQuat(o, _q); hc.quaternion.set(_q.x, _q.y, _q.z, _q.w);
        if (Math.abs(hc.fov - o.fov) > 0.01) { hc.fov = o.fov; hc.updateProjectionMatrix(); }
        hc.updateMatrixWorld(true);
        state.mine = true;

        // the marks: the aim's ring and her nose's cross, each a direction seen from the camera
        const R = reticle.data, rect = canvas.getBoundingClientRect(), aspect = rect.width / Math.max(rect.height, 1);
        lastAspect = aspect;
        R.show = true; R.live = locked();
        rot(_dir, q, FWD);
        R.nose = project(o, _dir, aspect, noseMark);
        R.aim = settings.profile === 'mouseAim' ? project(o, f.cmd.aim, aspect, aimMark) : null;
        R.debug = debug ? [
          `${PRESETS[settings.preset].name} · ${PROFILE_NAMES[settings.profile]} · ${f.rigid ? 'rigid' : s.mode} · ${ci.view}`,
          `IAS ${(s.airspeed * 3.6).toFixed(0)} km/h  h ${core.height.toFixed(0)} m  vs ${s.vs.toFixed(1)}`,
          `aoa ${(air.alpha / DEG).toFixed(1)}  slip ${(air.beta / DEG).toFixed(1)}  g ${air.n.toFixed(2)}  bank ${(air.phi / DEG).toFixed(0)}`,
          `off aim ${(f.inst.err / DEG).toFixed(1)}  n* ${f.inst.nCmd.toFixed(2)}  ${f.inst.limiter || '-'}${f.inst.pushing ? ' push' : ''}`,
          `ail ${air.da.toFixed(2)} elev ${air.de.toFixed(2)} rud ${air.dr.toFixed(2)}  thr ${(f.cmd.throttle * 100).toFixed(0)}%`,
        ].join('\n') : null;
        reticle.draw(rect);

        if (trace.on) {
          const T = trace.pending, L = cam.lookNow, rq = p.root.quaternion;
          if (f.rigid !== traced.rigid) { traced.rigid = f.rigid; trace.mark(f.rigid ? 'rigid:on' : 'rigid:off'); }
          if ((s.mode === 'air') !== traced.air) { traced.air = s.mode === 'air'; trace.mark(traced.air ? 'air' : 'water'); }
          if (core.view !== traced.view) { traced.view = core.view; trace.mark('view:' + ci.view); }
          if (controls.freeLook !== traced.look) { traced.look = controls.freeLook; trace.mark(traced.look ? 'look:on' : 'look:off'); }
          // (her outline from the camera as it was finally placed: after the sea's floor, the boom and the push out of the float)
          _pos.x = rp.x; _pos.y = rp.y; _pos.z = rp.z; _rq.x = rq.x; _rq.y = rq.y; _rq.z = rq.z; _rq.w = rq.w;
          outlineOnScreen(o, aspect, _pos, _rq, core.a.span, outline);
          trace.push(dt, [
            dt, performance.now(), T.steps, T.rem, s.mode === 'air' ? 1 : 0, f.rigid ? 1 : 0, T.mdx, T.mdy, T.held,
            Math.atan2(f.cmd.aim.x, f.cmd.aim.z), Math.asin(clamp(f.cmd.aim.y, -1, 1)), L.yaw, L.pitch,
            s.x, s.y, s.z,
            f.rigid ? air.psi : s.chi, f.rigid ? air.theta : s.pitchAttitude, f.rigid ? air.phi : s.phi,
            f.rigid ? air.pRate : 0, f.rigid ? air.qRate : 0, f.rigid ? air.rRate : 0,
            f.rigid ? air.V : s.v, f.rigid ? air.alpha : s.alpha, f.rigid ? air.n : 1,
            f.rigid ? air.da : 0, f.rigid ? air.de : 0, f.rigid ? air.dr : 0, f.cmd.throttle,
            Math.max(0, LIMITERS.indexOf(f.inst.limiter as (typeof LIMITERS)[number])), f.inst.pushing ? 1 : 0,
            rp.x, rp.y, rp.z, rq.x, rq.y, rq.z, rq.w,
            o.pos.x, o.pos.y, o.pos.z, o.fwd.x, o.fwd.y, o.fwd.z, o.up.x, o.up.y, o.up.z, o.fov,
            core.view,
            noseMark.x, noseMark.y, R.aim ? aimMark.x : 0, R.aim ? aimMark.y : 0,
            outline.x0, outline.x1, outline.y0, outline.y1, outline.outF, outline.outW, outline.outT,
            ci.waterH, cam.lifted,
            f.rigid ? f.skim.clearance : 99, f.skim.closing, f.skim.load, f.skim.wetT, f.skim.speedLost,
            f.inst.open, f.inst.ground, skimFx.wake, f.damage.airframe, patch.used,
            f.rigid ? f.air.v.y : core.s.vs, f.skim.depth, f.skim.contacts, f.skim.hit, f.skim.face, f.clear,
          ]);
        }
      },
    });

    // ---- for the harness, the sound and anything else that reads the aircraft: one small block of plain numbers
    k.registry.state.add('flight', () => {
      const p = arcade.fleet.active as unknown as Plane | null, f = p ? flyers.get(p) : undefined;
      if (!p || !f) return { on: false, scheme: settings.scheme, profile: settings.profile, preset: settings.preset };
      const air = f.air, i = f.inst, c = f.cmd, r2 = (x: number): number => Math.round(x * 100) / 100;
      return {
        on: state.conventional, scheme: settings.scheme, profile: settings.profile, preset: settings.preset, rigid: f.rigid, locked: locked(), camera: state.mine,
        throttle: r2(c.throttle), aim: { psi: r2(Math.atan2(c.aim.x, c.aim.z)), elev: r2(Math.asin(clamp(c.aim.y, -1, 1))) },
        nose: { psi: r2(air.psi), theta: r2(air.theta), phi: r2(air.phi) }, off: r2(i.err), alpha: r2(air.alpha), beta: r2(air.beta), g: r2(air.n), gamma: r2(air.gamma),
        surfaces: { aileron: r2(air.da), elevator: r2(air.de), rudder: r2(air.dr) }, limiter: i.limiter, pushing: i.pushing, ground: r2(i.ground), stall: r2(air.stall),
        view: VIEWS[p.core.view], fov: r2(cam.out.fov), cam: { x: r2(cam.out.pos.x), y: r2(cam.out.pos.y), z: r2(cam.out.pos.z) },
        // for the sound (06) and the interface (07): numbers only
        body: settings.bodyModel, rates: { roll: r2(air.pRate), pitch: r2(air.qRate), yaw: r2(air.rRate) }, side: r2(air.ny),
        rev: r2(f.rev), buffet: f.rigid ? r2(sstep(0.8, 1, Math.abs(air.alpha) / aero(p.core.a).alphaStall)) : 0,
        speedOverLimit: f.rigid ? r2(air.V / vne(p.core.a, f.S)) : 0, loadOverLimit: r2(f.damage.gShare),
        damage: { airframe: r2(f.damage.airframe), engine: r2(f.damage.engine), stress: r2(f.damage.stress), flutter: r2(f.damage.flutter), failed: f.damage.failed, power: r2(f.cap.power), control: r2(f.cap.control) },
        // a skim (for the sound and the lab): touching now, the water's push in weights, how far under, how long, how many since she last flew dry of the water, and what lets her down to it
        sea: seaPts.state(),
        skim: { on: f.skimOn, touching: f.rigid && f.skim.touching, load: r2(f.skim.load), depth: r2(f.skim.depth), clearance: r2(f.rigid ? f.skim.clearance : 99), seconds: r2(f.skim.wetT), contacts: f.skim.contacts, lostKmh: r2(f.skim.speedLost * 3.6), open: r2(i.open), clear: r2(f.clear), crash: f.skim.crash, closing: r2(f.skim.closing), hit: r2(f.skim.hit), peak: r2(f.skim.peak), worst: r2(f.skim.worst), face: Math.round(f.skim.face * 1000) / 1000, seaPoints: qN, seaReadings: patch.count, wake: skimFx.wake, wakeLeft: r2(skimFx.alive), sprayDrops: skimFx.drops, wakeFed: skimFx.fed, splashes: skimFx.splashes },
      };
    });

    // ---- the harness's hands (a policy runs in the page: it moves the mouse and aims through these)
    (window as unknown as { __FLIGHT: unknown }).__FLIGHT = {
      settings, controls, cam, trace, flyers: () => [...flyers.entries()].map(([p, f]) => ({ id: p.id, flyer: f })),
      mouse(dx: number, dy: number) { mouse.dx += dx; mouse.dy += dy; },
      lock(on: boolean) { mouse.fakeLock = on; },
      /** put the aim on a heading and an elevation (radians) */
      aim(psi: number, elev: number) { const p = arcade.fleet.active as unknown as Plane | null, f = p ? flyers.get(p) : undefined; if (f) { const c = Math.cos(elev); f.cmd.aim.x = Math.sin(psi) * c; f.cmd.aim.y = Math.sin(elev); f.cmd.aim.z = Math.cos(psi) * c; } },
      set(patch: Partial<FlightSettings>) { Object.assign(settings, sanitize({ ...settings, ...patch })); sheet?.refresh(); },
      /** what is drawn of a skim (figures a run may change) */
      skimFx: fx,
      /** (the harness only) put the aircraft in hand in the air: a place, a heading, a height over the sea, a speed, the lever. She is then flown by the hands like any other */
      place(o: { x?: number; z?: number; psi?: number; height?: number; kmh?: number; throttle?: number; stillAir?: boolean }) {
        const p = arcade.fleet.active as unknown as Plane | null, f = p ? flyers.get(p) : undefined;
        if (!harness || !p || !f) return false;
        stillAir = !!o.stillAir;
        const core = p.core, s = core.s, A = aero(core.a), V = (o.kmh ?? 200) / 3.6, thr = o.throttle ?? 0.5;
        core.phase = 'free'; core.wreck = 0;
        s.mode = 'air'; s.x = o.x ?? s.x; s.z = o.z ?? s.z; s.chi = o.psi ?? s.chi; s.gamma = 0; s.phi = 0; s.p = 0;
        s.y = core.env.waterH + (o.height ?? 20); s.v = V; s.airspeed = V; s.vs = 0;
        s.alpha = clamp(A.W / (0.5 * 1.225 * V * V * core.a.wingArea * A.clAlpha), 0.01, 0.9 * A.alphaStall);
        s.engine = true; s.startT = 0; s.power = thr; s.events.length = 0;
        core.pilot.lever = thr; controls.throttle = thr;
        f.reset(); poses.get(p)!.reset(); cam.reset(); controls.reseed();
        const e = s.alpha - NOSE_DATUM, c = Math.cos(e);
        f.cmd.aim.x = Math.sin(s.chi) * c; f.cmd.aim.y = Math.sin(e); f.cmd.aim.z = Math.cos(s.chi) * c;
        return true;
      },
      sheet: () => openSheet(),
    };
  },
});
