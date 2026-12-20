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
    for (const p of planes) { const f = new Flyer(p.id); f.pushWide = polish('push'); f.holdUp = polish('turn'); f.keepSpeed = polish('climb'); flyers.set(p, f); p.core.flyer = f; }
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
        // the sheet opens whoever is flying and whichever keys are chosen (or "use the old keys" could not be undone)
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
        if (!conv) { update(dt, ctx, true); poses.get(p)!.reset(); if (f.rigid && core.wreck <= 0) { surfacesOf(p, f); p.root.updateMatrixWorld(true); } airRev(p, f, dt); report(p, f); return; }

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
        // held off the water by the ground assistance because she is too fast to alight: say what lets her down
        if (settings.profile === 'mouseAim' && settings.groundAssist && f.rigid && core.height < 8 && f.inst.ground > 0.5 && f.cmd.aim.y < 0 && f.cmd.throttle > 0.05 && f.air.V > ALIGHT_MAX * aero(core.a).stall)
          return { key: key('throttleDown'), text: `Too fast to alight: she is held off the water. Close the throttle (hold ${key('throttleDown')}) and she is let down` };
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
    k.registry.systems.add({
      id: 'flight', order: 37,
      drive(dt, paused) {
        const p = arcade.fleet.active as unknown as Plane | null;
        const f = p ? flyers.get(p) : undefined;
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
        // to keep the picture's very edge (and not at all while a change of view is carrying the camera past her)
        if (ci.view !== 'cockpit' && !cam.changing && polish('frame')) keepInFrame(o, canvasAspect(), ci.pos, ci.q, core.a.span, sstep(0.05, 0.6, cam.lifted + pushed));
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
      sheet: () => openSheet(),
    };
  },
});
