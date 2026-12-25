// FlyingAnimal — what every flying body the player becomes has in common: it is a craft
// (kernel/craft.ts) the fleet boards and releases; it reads the player's intent by body or by
// keyboard; it flies on the shared core in the shared air; it draws a rigged model; it has a
// chase camera of its own; it publishes what happens to it. A species adds its definition and the
// little that is truly its own: how it leaves the ground and comes back to it, and how it rests.
//
// Things other owners found, kept here on purpose (COORDINATION/DECISIONS.md, 2026-12-09):
//   - no wakeScale(): a body in the air must not drag Tidewater's boat wake across the sea (04);
//   - while the free camera (F) is out the fleet calls update(…, false) on the craft in hand:
//     that is not "nobody aboard" (03). The animal hangs where it is until the camera comes back;
//   - a craft is built before the renderer and the water query exist: nothing here asks for either.

import { CHOOSE_REACH_M } from './choose';
import type { Craft, CraftCamera, CraftContext, CraftHelp, CraftPose, CraftSample, Vec3Like } from '../../../kernel/craft';
import type { ArcadeEvents } from '../../../kernel/events';
import { Air, type AirWorld, type Thermal } from '../core/air';
/** how long the reason it cannot be left in the air is said after the player asks, s */
export const LEAVE_SAID_S = 3.5;
import { aimOfHeading, moveAim, newAim, seedAim, steerToAim, AIM_RAD_PER_COUNT, type Aim } from '../core/aim';
import { IntentReader, armTilt } from '../core/intent';
import { polarOf, type Polar } from '../core/polar';
import { newFlight, noIntent, seeded, stillAir, wrapPi, type AirSample, type Flight, type Intent, type Species } from '../core/types';
import { ChaseCam, type CamSpec, type CamView, type EngineCamera } from './camera';
import { BoundKeys, defaultSettings, type BirdSettings } from './settings';
import type { RestState, Surface } from './events';
import { courseOver, flyCourse, mayBegin, newCourse, takenBack, type Course, type CourseEnd, type CourseKind, type CourseLaw } from './course';
import { AnimalModel } from './AnimalModel.js';
import { MODES, SOURCES, type Trace } from './trace';

/** the model, as far as the craft uses it (shared/AnimalModel.js) */
export interface Model {
  root: unknown;
  scale: number;
  hook: ((local: { t: Float32Array; r: Float32Array; s: Float32Array }[], m: Model) => boolean | void) | null;
  has(name: string): boolean;
  layer(name: string): { time: number; weight: number; speed: number; loop: boolean; auto: boolean; ended: boolean; clip: { duration: number } };
  blend(want: Record<string, number>, dt: number, tau?: number): void;
  restart(name: string, o?: { loop?: boolean; speed?: number }): { time: number; weight: number; speed: number; loop: boolean; auto: boolean; ended: boolean; clip: { duration: number } };
  tick(dt: number): void;
  place(x: number, y: number, z: number, psi: number, theta?: number, bank?: number): void;
  node(name: string): number;
  nodeLocal(index: number): number[];
  anchor: number;
  nodeWorld(index: number, out: Vec3Like): Vec3Like | null;
  bounds(step?: number): { min: number[]; max: number[] };
  clipDuration(name: string): number;
}

/** the host app, as far as a flying animal reads it */
export interface AnimalHost {
  terrainData: { heightAt(x: number, z: number): number; size?: number };
  atmosphere?: { sunDir: { value: { x: number; y: number; z: number } } };
  vegetation?: { records: Record<string, { x: number; y: number; z: number; s: number; yaw: number }[]>; site?: { cover(x: number, z: number, out: Record<string, number>): unknown } };
  camera: EngineCamera;
  cameraWaterHeight?: number;
  qs: URLSearchParams;
  /** the scenery additions (the lighthouse is one of them): read, never changed */
  additions?: { enabled?: Record<string, boolean>; manifest(): { records?: unknown[] } | unknown[]; /** 08's flowering plants that are in the page and switched on now (absent in a build without them) */ flowers?(): { heliconias: unknown[]; strelitzias: unknown[] } };
}

export interface Home { x: number; y: number; z: number; psi: number; on: Surface; plant?: string }

export { defaultSettings, type BirdSettings } from './settings';

/** the mouse for one frame, as the module gathered it (it is asked for once a frame by the animal in hand) */
export interface Pointer {
  /** the pointer is locked to the picture (or a test is standing in for that) */
  locked: boolean;
  /** movement since last asked, counts (right and DOWN positive) */
  dx: number; dy: number;
  /** buttons held, and pressed since last asked (left, middle, right) */
  down: boolean[]; hit: boolean[];
}
const NO_POINTER: Pointer = { locked: false, dx: 0, dy: 0, down: [false, false, false], hit: [false, false, false] };
const NO_BUTTONS = [false, false, false];

/** what the module hands every animal once the arcade exists */
export interface AnimalLinks {
  settings: BirdSettings;
  /** count a wingbeat made by the body toward the session's honest counters */
  work(): void;
  emit<K extends keyof ArcadeEvents>(type: K, data: ArcadeEvents[K]): void;
  /** this frame's mouse (taken: asking again in the same frame gives nothing) */
  pointer?(): Pointer;
  /** a setting was changed from the keys (the view): keep it */
  saved?(): void;
  /** a card that holds the bay is open (the kernel's `hud.card.pauses`): the animal in hand hangs where it is, takes
   *  no key, mouse or body, and flies on with the speed it had when the card closes */
  held?(): boolean;
}

const wind0 = { x: 0, z: 0 };
/** how much of the aim's slope the view takes on (all of it would put a climbing animal at the bottom of the picture) */
const AIM_VIEW_PITCH = 0.85;

export abstract class FlyingAnimal implements Craft {
  readonly kind = 'bird';
  boardRadius = CHOOSE_REACH_M;
  boardSpan = 0;
  homeRadius = 14;
  boardText = '';
  leaveText = '';
  fov = 60;
  speed = 0;

  readonly s: Flight;
  readonly reader = new IntentReader();
  intent: Intent = noIntent();
  /** what it is doing: each species names its own (always one of: at rest names, 'air', its transitions) */
  mode = 'home';
  aboard = false;
  /** what it stands on or last stood on */
  on: Surface = 'ground';
  plant: string | undefined;
  readonly air: Air;
  readonly airNow: AirSample = stillAir();
  readonly polar: Polar;
  thermals: Thermal[] = [];
  readonly cam = new ChaseCam();
  /** the keys as bound (shared/settings.ts): what the intent reader is given */
  readonly keys = new BoundKeys();
  /** Mouse Aim (core/aim.ts): where the player points; the view looks along it and the animal steers to it */
  readonly aim: Aim = newAim();
  /** free look (held C): the view turned away from where it would look, by this much; it comes back when let go */
  readonly freeLook = { yaw: 0, pitch: 0, held: false };
  private readonly camView: CamView = { yaw: null, pitch: 0, lookYaw: 0, lookPitch: 0 };
  links: AnimalLinks | null = null;
  settings: BirdSettings = defaultSettings();
  /** seconds on its own clock; seconds since it was boarded */
  t = 0;
  aboardT = 0;
  protected readonly rand: () => number;
  protected wind = wind0;
  protected seaH = 0;
  /** where the model is drawn (the flight state in the air; the surface it stands on otherwise) */
  protected draw = { x: 0, y: 0, z: 0, psi: 0, theta: 0, bank: 0 };
  // ---- for what it publishes
  private airKind: 'thermal' | 'slope' | 'none' = 'none';
  private airT = 0;
  private gustT = 0;
  private inGust = false;
  private wasStalled = false;
  private glideT = 0;
  private glideSaid = false;
  private lastBodyBeat = -10;
  private restSaid = '';
  private beatsSeen = 0;
  /** the fleet's berth for it (where "home" is for stepping off): kept in step with where it lives */
  berth: { x: number; z: number; psi: number } | null = null;
  /** the flight written down frame by frame, when a test asks (shared/trace.ts) */
  trace: Trace | null = null;
  /** development (staged stills and turnarounds): hold the model in these clips at these times, here; null = live */
  stage: { clips: Record<string, number>; time?: Record<string, number>; x: number; y: number; z: number; psi: number; theta?: number; bank?: number; run?: boolean } | null = null;

  constructor(
    readonly id: string,
    readonly name: string,
    readonly species: Species,
    readonly model: Model,
    readonly host: AnimalHost,
    public home: Home,
    seed: number,
  ) {
    this.s = newFlight(home.x, home.y, home.z, home.psi);
    this.rand = seeded(seed);
    this.polar = polarOf(species);
    const world: AirWorld = {
      ground: (x, z) => host.terrainData.heightAt(x, z),
      wind: () => this.wind,
      sun: () => this.sunNow(),
      thermals: this.thermals,
      shelter: (x, y, z, wx, wz) => this.shelterAt(x, y, z, wx, wz),
      shade: (x, y, z) => this.shadeAt(x, y, z),
    };
    this.air = new Air(world, { gustScaleM: species.gustScaleM, slopeScaleM: species.slopeScaleM, seed });
    this.on = home.on; this.plant = home.plant;
    this.toHome();
  }

  static async loadModel(url: string, scale: number): Promise<Model> {
    return (await AnimalModel.load(url, { scale })) as Model;
  }

  // ------------------------------------------------------------------ the world, as an animal reads it

  /** 0..1: the sun's strength now (its height in the sky) */
  sunNow(): number {
    const d = this.host.atmosphere?.sunDir.value;
    return d ? Math.min(1, Math.max(0, d.y * 1.3)) : 0.8;
  }

  ground(x: number, z: number): number { return this.host.terrainData.heightAt(x, z); }

  /** the surface under a point: the ground, or the sea where the ground is under it */
  surface(x: number, z: number): { h: number; water: boolean } {
    const g = this.ground(x, z);
    return g > this.seaH ? { h: g, water: false } : { h: this.seaH, water: true };
  }

  /** what the plants upwind keep off (a species with plants in its world overrides these) */
  protected shelterAt(_x: number, _y: number, _z: number, _wx: number, _wz: number): number { return 0; }
  protected shadeAt(_x: number, _y: number, _z: number): number { return 0; }

  // ------------------------------------------------------------------ the craft

  update(dt: number, ctx: CraftContext, active: boolean): void {
    this.t += dt;
    if (this.stage) {
      const g = this.stage, m = this.model;
      for (const name in g.clips) { const l = m.layer(name); l.auto = !!g.run; if (g.time && name in g.time) l.time = g.time[name]; }
      m.blend(g.clips, 1, 0);
      m.tick(g.run ? dt : 0);
      m.place(g.x, g.y, g.z, g.psi, g.theta ?? 0, g.bank ?? 0);
      return;
    }
    this.wind = ctx.wind;
    this.air.realism = this.settings.realism ? 1 : 0.45;
    // the sea under it (the fleet's one water point for this craft, a frame late)
    const w = ctx.water(this);
    if (Number.isFinite(w.h)) this.seaH = w.h;
    // A card that holds the bay (a menu, Today, the results): the animal in hand is held as it is while the free
    // camera is out. Until 2026-12-25 it flew on behind the card with nobody's hand on it (07's request of 2026-12-20;
    // Lekan's rule for the dolphin of 2026-12-25: under a menu the player's simulation is not stepped). Whatever was
    // being held for the player is let go, and what the mouse did meanwhile is not kept.
    const held = this.aboard && active && !!this.links?.held?.();
    if (held) { if (this.course) this.release('paused'); if (this.links?.pointer) this.links.pointer(); }
    if (this.aboard && active && !held) {
      this.aboardT += dt;
      // (asked to leave it in the air: for the next few seconds the fleet's line says why it cannot be: see canLeave)
      if (this.leaveAsked > 0) this.leaveAsked -= dt;
      if (!this.grounded() && (ctx.keys.hit('Enter') || ctx.keys.hit('NumpadEnter'))) this.leaveAsked = LEAVE_SAID_S;
      // the keys as the player has bound them, and this frame's mouse (its buttons count only while it is locked)
      const K = this.keys, P = this.links?.pointer ? this.links.pointer() : NO_POINTER;
      K.raw = ctx.keys; K.bindings = this.settings.bindings;
      K.mouseDown = P.locked ? P.down : NO_BUTTONS; K.mouseHit = P.locked ? P.hit : NO_BUTTONS;
      const it = this.reader.read(K, ctx.signal, ctx.now, dt, {
        grounded: this.grounded(),
        armTilt: this.settings.armSteer ? armTilt(ctx.frame?.norm as never) : null,
        wingsStayOpen: !this.settings.realism,
        keyBeatHz: this.keyBeatHz(),
        ...this.keyRamp(),
      });
      this.intent = it;
      ctx.source = it.source;
      ctx.keyboardUntil = Math.max(ctx.keyboardUntil ?? 0, this.reader.keyboardUntil);
      // V: the next view (it was C until 2026-12-20). C, held: free look
      if (K.action('view', true)) { this.settings.view = (this.settings.view + 1) % 2; this.links?.saved?.(); }
      if (K.action('home', true)) { this.toHome(); this.cam.reset(); }
      this.pointing(dt, it, P);
      this.holdCourse(dt, it, P);
      this.air.sample(this.s.x, this.s.y, this.s.z, this.t, this.airNow);
      this.shapeAir(dt);
      this.step(dt, ctx, it);
      this.tell(dt, it);
    } else if (!this.aboard) this.idle(dt);
    // (aboard and not active: the free camera is out, or a card holds the bay; it hangs where it is)
    const frozen = this.aboard && (!active || held);
    this.heldNow = held;
    this.animate(frozen ? 0 : dt);
    // (posed first: the model is held by a body joint, and where that joint is depends on the pose)
    const d = this.draw;
    this.model.tick(frozen ? 0 : dt);
    this.model.place(d.x, d.y, d.z, d.psi, d.theta, d.bank);
    this.speed = this.mode === 'air' ? Math.hypot(this.s.vx, this.s.vy, this.s.vz) : this.groundSpeed();
  }

  /**
   * The mouse: free look while its key is held, else (Mouse Aim on, the pointer locked, in the air) the aim. With the
   * aim steering, `turn` and `pitch` of the intent are the animal's own answer to it (core/aim.ts), each still −1..1:
   * the flight core has them as it has a key's or a lean's. A turn or nose key that is held takes its channel back
   * for as long as it is held, and the aim is carried along so that letting go changes nothing.
   */
  private pointing(dt: number, it: Intent, P: Pointer): void {
    const K = this.keys, S = this.settings, L = this.freeLook, A = this.aim;
    const flying = this.steerable();
    const aimOn = S.mouseAim && P.locked && flying;
    if (aimOn && !A.on) { seedAim(A, this.s, true); A.yaw = aimOfHeading(this.s, this.drift()); }
    A.on = aimOn;
    L.held = K.action('freeLook');
    if (K.action('lookBack')) {
      // look back (the aircraft's X): round to the front of it, looking the way it came, for as long as it is held
      const k = 1 - Math.exp(-dt / 0.07);
      L.yaw += ((L.yaw < 0 ? -Math.PI : Math.PI) - L.yaw) * k; L.pitch += (0 - L.pitch) * k;
    } else if (L.held) {
      const k = AIM_RAD_PER_COUNT * S.aimSensitivity;
      L.yaw = Math.max(-Math.PI, Math.min(Math.PI, L.yaw - P.dx * k));
      L.pitch = Math.max(-1.2, Math.min(1.2, L.pitch - P.dy * k * (S.aimInvertY ? -1 : 1)));
    } else {
      // let go: the view comes back, quickly and without a jump
      const back = Math.exp(-dt / 0.2);
      L.yaw *= back; L.pitch *= back;
      if (Math.abs(L.yaw) < 1e-4) L.yaw = 0;
      if (Math.abs(L.pitch) < 1e-4) L.pitch = 0;
      if (aimOn) moveAim(A, P.dx, P.dy, S.aimSensitivity, S.aimInvertY);
    }
    if (aimOn) {
      A.idle += dt;
      const st = steerToAim(this.species, this.s, A, dt, this.drift());
      if (K.action('turnLeft') || K.action('turnRight')) A.yaw = aimOfHeading(this.s, this.drift()); else it.turn = st.turn;
      // (the aim asks no more nose-up than the species' own key does: for most, all of it)
      if (K.action('noseUp') || K.action('noseDown')) A.pitch = Math.max(-0.5, Math.min(0.5, A.gamma)); else it.pitch = Math.min(st.pitch, this.keyRamp().keyNoseUp ?? 1);
    }
  }

  // ------------------------------------------------------------------ a course held for the player (shared/course.ts)

  /** what is being held for the player now (Astra's Climb or Skim), and how the last one ended */
  course: Course | null = null;
  courseEnded: { kind: CourseKind; why: CourseEnd; t: number } | null = null;
  /** a card is holding the bay this frame (update) */
  private heldNow = false;

  /** how this species flies a course (its own figures) */
  protected abstract courseLaw(kind: CourseKind): CourseLaw;
  /** the nose that holds its height on working wings just now (null: it cannot hold its height by beating) */
  protected levelNose(): number | null { return null; }

  /**
   * Ask it to climb or to come down for the player (the interface's Climb and Skim). True if it took it; false with
   * a line that can be shown when it cannot (nobody aboard, a card holding the bay, at rest and asked down, too tired
   * to climb). Asking again replaces what was held. It ends by itself (course.ts) or with release().
   */
  ask(kind: CourseKind, o: { seconds?: number } = {}): { ok: boolean; why?: string } {
    if (kind !== 'climb' && kind !== 'descend') return { ok: false, why: 'No such course' };
    if (!this.aboard) return { ok: false, why: 'Nobody is flying it' };
    if (this.heldNow || this.links?.held?.()) return { ok: false, why: 'The bay is held' };
    const law = this.courseLaw(kind), may = mayBegin(kind, law, this.grounded(), this.s.reserve);
    if (!may.ok) return may;
    if (this.course) this.release('released');
    this.course = newCourse(kind, law, o.seconds);
    this.emit('bird:course', { species: this.species.id, craft: this.id, kind, on: true });
    return { ok: true };
  }

  /** let go of what is held for the player (nothing is held: nothing happens) */
  release(why: CourseEnd = 'released'): void {
    const c = this.course;
    if (!c) return;
    this.course = null;
    this.courseEnded = { kind: c.kind, why, t: Math.round(c.t * 100) / 100 };
    // (the aim is laid on the path it has, as when a nose key is let go: letting go moves nothing)
    if (this.aim.on) this.aim.pitch = Math.max(-0.5, Math.min(0.5, this.aim.gamma));
    this.emit('bird:course', { species: this.species.id, craft: this.id, kind: c.kind, on: false, why });
  }

  /** one frame of it: taken back by the player, over by the animal's own state, or flown */
  private holdCourse(dt: number, it: Intent, P: Pointer): void {
    const c = this.course;
    if (!c) return;
    const K = this.keys;
    if (takenBack(c, it, { nose: K.action('noseUp') || K.action('noseDown'), tuck: K.action('tuck'), flare: K.action('flare'), beatHit: K.action('beat', true), aimOn: this.aim.on, aimDy: this.aim.on && !this.freeLook.held ? P.dy : 0 })) { this.release('player'); return; }
    const rest = this.grounded(), mode = rest ? 'rest' : this.mode === 'landing' ? 'landing' : 'air';
    const over = courseOver(c, dt, mode, this.agl(), this.s.reserve);
    if (over) { this.release(over); return; }
    flyCourse(c, it, this.t, this.keyBeatHz(), rest);
    if (c.arrived) { const n = this.levelNose(); if (n !== null) it.pitch = n; }
    // (under Mouse Aim the nose is the course's while it lasts, as it is a held key's: the aim is carried along)
    if (this.aim.on && c.law.nose !== null) this.aim.pitch = Math.max(-0.5, Math.min(0.5, this.aim.gamma));
  }

  /** may the aim steer it now? (in the air; a species may add its own launch) */
  protected steerable(): boolean { return this.mode === 'air'; }
  /** how its turn and nose keys come on (nothing: at once, all or nothing) */
  protected keyRamp(): { keyRampOn?: number; keyRampOff?: number; keyNoseUp?: number } { return {}; }
  /** the sample of the shared air just taken (`airNow`), made what this animal meets (nothing: as the shared air has it) */
  protected shapeAir(_dt: number): void { /* the shared air as it is */ }
  /** the air's movement over the ground that this animal holds its track against under Mouse Aim (none: it holds its heading) */
  protected drift(): { x: number; z: number } | null { return null; }

  /** the species' own state machine for one frame aboard */
  protected abstract step(dt: number, ctx: CraftContext, it: Intent): void;
  /** at home with nobody aboard */
  protected abstract idle(dt: number): void;
  /** set the model's clip weights and clocks, and `this.draw` */
  protected abstract animate(dt: number): void;
  /** standing or sitting on something (a beat or a squat means "push off") */
  abstract grounded(): boolean;
  /** the view for the moment */
  abstract camSpec(): CamSpec;
  protected abstract keyBeatHz(): number;
  protected groundSpeed(): number { return 0; }
  /** what it is doing at rest, for `bird:rest` (null in the air) */
  protected abstract restState(): RestState | null;

  pose(): CraftPose {
    const d = this.mode === 'air' ? this.s : this.draw;
    return { x: d.x, y: d.y, z: d.z, psi: d.psi };
  }

  velocity(out: Vec3Like): Vec3Like {
    return this.mode === 'air' ? out.set(this.s.vx, this.s.vy, this.s.vz) : out.set(0, 0, 0);
  }

  /** (the fleet's own chase camera, used for a frame before this craft's takes over) */
  camera(): CraftCamera {
    const c = this.camSpec();
    return { dist: c.dist, height: c.height, lookAhead: c.lookAhead, lookUp: c.lookUp, stiff: 1 / Math.max(c.yawLag, 0.05), follow: 1 / Math.max(c.posLag, 0.02) };
  }

  /** place the engine's camera (called by the module's system after the fleet has placed its own) */
  view(dt: number): void {
    const spec = this.camSpec();
    // (carried along at the animal's own speed from the moment it leaves its perch: until 2026-12-22 a butterfly's
    // third of a second of take-off was given as standing still, and a breeze that took it off the rail at seven
    // metres a second had it out of the side of its own picture before the camera knew it was moving)
    const p = this.pose(), air = this.mode === 'air' || this.mode === 'takeoff', s = this.s;
    const V = this.camView;
    V.yaw = this.aim.on ? this.aim.yaw : null; V.pitch = this.aim.on ? this.aim.pitch * AIM_VIEW_PITCH : 0;
    V.lookYaw = this.freeLook.yaw; V.lookPitch = this.freeLook.pitch;
    // (held behind a card: the animal hangs, and so does its picture)
    if (!this.heldNow) this.cam.update(dt, { ...p, vx: air ? s.vx : 0, vy: air ? s.vy : 0, vz: air ? s.vz : 0, beating: air && s.beatsLeft > 0 }, spec, (x, z) => this.ground(x, z), this.seaH, V);
    this.clearCamera();
    this.cam.apply(this.host.camera, spec);
    if (this.trace && this.trace.on) this.trace.push(this.traceRow(dt, spec));
  }

  /** keep the camera out of something only this animal knows about (the butterfly: the lighthouse's walls) */
  protected clearCamera(): void { /* nothing, for most */ }

  private traceRow(dt: number, spec: CamSpec): number[] {
    const s = this.s, d = this.draw, it = this.intent, a = this.airNow, c = this.cam, air = this.mode === 'air';
    const q = (v: number) => Math.round(v * 1e5) / 1e5, look = c.target(spec);
    return [
      q(this.t), q(dt), Math.max(0, MODES.indexOf(this.mode)),
      q(air ? s.x : d.x), q(air ? s.y : d.y), q(air ? s.z : d.z), q(s.psi), q(s.theta), q(s.bank), q(s.vx), q(s.vy), q(s.vz), q(s.airspeed), s.beatsLeft > 0 ? 1 : 0, q(s.phase % 1), q(s.open),
      q(d.y), q(d.theta),
      q(it.turn), q(it.pitch), it.beats, q(it.hold), it.fold ? 1 : 0, q(it.flare), this.aim.on ? SOURCES.indexOf('mouse') : Math.max(0, SOURCES.indexOf(it.source)),
      q(a.x), q(a.y), q(a.z), q(a.gust),
      q(c.x), q(c.y), q(c.z), q(c.oy), q(look.x), q(look.y), q(look.z), q(c.fx), q(c.fy), q(c.fz),
      this.aim.on ? 1 : 0, q(this.aim.yaw), q(this.aim.pitch), q(this.freeLook.yaw), q(this.freeLook.pitch),
    ];
  }

  sample(): CraftSample {
    const p = this.pose();
    return { kind: 'bird', x: p.x, y: p.y, z: p.z, speed: this.speed, working: this.t - this.lastBodyBeat < 1.5 };
  }

  moor(): void { this.toHome(); }

  enter(_ctx: CraftContext): void {
    this.aboard = true; this.aboardT = 0;
    this.reader.reset();
    this.cam.reset();
    this.aim.on = false; this.freeLook.yaw = 0; this.freeLook.pitch = 0; this.freeLook.held = false;
    this.restSaid = '';
    this.course = null; this.courseEnded = null;
  }

  leave(_ctx: CraftContext): void {
    this.release('left');
    this.aboard = false; this.leaveAsked = 0;
    this.intent = noIntent();
    this.aim.on = false; this.freeLook.yaw = 0; this.freeLook.pitch = 0; this.freeLook.held = false;
  }

  /**
   * May the player step out of it here? At rest, yes. In the air, no, and WHY is said only when the player has just
   * asked (Enter in the air), for a few seconds. Until 2026-12-22 the reason was given whenever it was in the air near
   * where it lives, so the fleet's line read "Come down and settle first…" from the instant a monarch lifted off its
   * rail, and again whenever it came home: an instruction nobody had asked for, over a flight that asks nothing.
   */
  canLeave(): { ok: boolean; why?: string } {
    if (this.grounded()) return { ok: true };
    return this.leaveAsked > 0 ? { ok: false, why: 'Come down and settle first (or Backspace to leave from the air)' } : { ok: false };
  }
  private leaveAsked = 0;
  /** the player has just asked to leave it in the air: the fleet's line is saying why not, and nothing else should be said over it */
  protected get leaving(): boolean { return this.leaveAsked > 0; }

  abstract help(): CraftHelp;
  abstract status(): string;

  /** the body-input configuration while it is the player: the wing-beat detector on, with the player's own
   *  span, raise and rhythm where they have been measured (01's calibration object keeps them under extra.bird) */
  bodyConfig(): Record<string, unknown> {
    return { flap: { on: true, ...(this.wingCal ?? {}) } };
  }
  /** the player's calibrated wings for the framing in use (set by the module when the calibration is known) */
  wingCal: { span?: number; raise?: number; beat?: number } | null = null;

  /** back where it lives, at rest */
  toHome(): void {
    this.release('home');
    const h = this.home, s = this.s;
    Object.assign(s, newFlight(h.x, h.y, h.z, h.psi));
    this.on = h.on; this.plant = h.plant;
    this.draw.x = h.x; this.draw.y = h.y; this.draw.z = h.z; this.draw.psi = h.psi; this.draw.theta = 0; this.draw.bank = 0;
    if (this.berth) { this.berth.x = h.x; this.berth.z = h.z; this.berth.psi = h.psi; }
    this.mode = 'home';
    this.airKind = 'none'; this.glideT = 0; this.glideSaid = false; this.wasStalled = false;
    this.atHome();
  }

  /** the species' own part of going home (its rest mode, its clips) */
  protected abstract atHome(): void;

  // ------------------------------------------------------------------ what it publishes

  protected emit<K extends keyof ArcadeEvents>(type: K, data: ArcadeEvents[K]): void {
    if (this.links) this.links.emit(type, data);
  }

  /** a wingbeat (or burst) the player made: counted when by body, published either way */
  protected beatMade(it: Intent, beats: number): void {
    const sp = this.species;
    this.beatsSeen += beats;
    // (a beat given for the player by a course is not the player's work: it is not counted)
    if (it.source === 'body' && !it.asked) {
      this.lastBodyBeat = this.t;
      if (this.links) this.links.work();
      // the kernel's own event, with the species (keyboard beats are simply allowed: they are not counted)
      this.emit('flap', { quality: it.strength, rate: sp.beat.hz, height: this.agl(), species: sp.id } as never);
    }
    this.emit('bird:beat', { species: sp.id, craft: this.id, strength: it.strength, rate: sp.beat.hz, beats: sp.beat.perGesture, by: it.source, ...(Number.isFinite(sp.beat.reserveS) ? { reserve: Math.round(this.s.reserve * 100) / 100 } : {}) });
  }

  /** height above whatever is under it, and above the sea */
  agl(): number { return this.s.y - this.surface(this.s.x, this.s.z).h; }
  asl(): number { return this.s.y - this.seaH; }

  /** the moments nobody else can know, from the flight itself */
  private tell(dt: number, it: Intent): void {
    const sp = this.species, a = this.airNow, flying = this.mode === 'air';
    if (flying && it.beats > 0) this.beatMade(it, it.beats);
    // rising air: said on the way in and on the way out, with a little patience so that an edge is not a stutter
    const rise = a.ridge + a.thermal;
    const kind: 'thermal' | 'slope' | 'none' = !flying ? 'none' : a.thermal > 0.4 && a.thermal >= a.ridge ? 'thermal' : a.ridge > 0.4 ? 'slope' : 'none';
    if (kind !== this.airKind) {
      this.airT += dt;
      if (this.airT > 0.6 || !flying) { this.airKind = kind; this.airT = 0; this.emit('bird:air', { species: sp.id, craft: this.id, kind, rising: Math.round(rise * 10) / 10 }); }
    } else this.airT = 0;
    // a gust that is a real share of its own speed
    this.gustT -= dt;
    // (told as it arrives, not for as long as it lasts: in a steady breeze the butterfly's first body flight published one
    // every two and a half seconds for three minutes)
    const gusty = Math.max(0.22 * this.polar.minSinkV, 0.35);
    if (a.gust < 0.5 * gusty) this.inGust = false;
    if (flying && !this.inGust && this.gustT <= 0 && a.gust > gusty) { this.inGust = true; this.gustT = 4; this.emit('bird:gust', { species: sp.id, craft: this.id, strength: Math.round(a.gust * 10) / 10 }); }
    // (a stall is news for a wing that soars. An insect's wing at a steep angle is how it flies slowly: the butterfly's
    // first body flight published 58 of these in three minutes, and none of them was an event)
    if (flying && sp.control.turn === 'bank' && this.s.stalled !== this.wasStalled) { this.wasStalled = this.s.stalled; this.emit('bird:stall', { species: sp.id, craft: this.id, stalled: this.s.stalled }); }
    // a glide: wings held, not beating, for a second and a half
    if (flying && this.s.beatsLeft <= 0 && this.s.open > 0.6) {
      this.glideT += dt;
      if (this.glideT > 1.5 && !this.glideSaid) { this.glideSaid = true; this.emit('glide', { height: Math.round(this.agl() * 10) / 10, species: sp.id } as never); }
    } else { this.glideT = 0; this.glideSaid = false; }
    // what it is doing at rest, each time that changes
    const r = this.restState();
    const key = r ? `${r}|${this.on}|${this.plant ?? ''}` : '';
    if (key !== this.restSaid) {
      this.restSaid = key;
      if (r) this.emit('bird:rest', { species: sp.id, craft: this.id, state: r, on: this.on, ...(this.plant ? { plant: this.plant } : {}) });
    }
  }

  /** every frame's numbers, for sound (06), the interface (07) and the harness: the `bird` state block */
  state(): Record<string, unknown> {
    const s = this.s, r = (x: number, n = 2) => Math.round(x * 10 ** n) / 10 ** n, flying = this.mode === 'air';
    return {
      species: this.species.id, craft: this.id, mode: this.mode, on: this.on, plant: this.plant ?? null,
      x: r(this.pose().x), y: r(this.pose().y), z: r(this.pose().z), psi: r(this.pose().psi),
      vx: flying ? r(s.vx) : 0, vy: flying ? r(s.vy) : 0, vz: flying ? r(s.vz) : 0,
      airspeed: flying ? r(s.airspeed) : 0, groundspeed: r(this.speed),
      agl: r(this.agl()), asl: r(this.asl()), climb: flying ? r(s.climb) : 0, sink: flying ? r(s.sink) : 0,
      beatHz: flying && s.beatsLeft > 0 ? this.species.beat.hz : 0, beatPhase: r(s.phase), beating: flying && s.beatsLeft > 0,
      gliding: flying && s.beatsLeft <= 0 && s.open > 0.6, open: r(s.open), camber: r(s.camber),
      bank: r(s.bank), pitch: r(s.theta), load: r(s.load), stalled: s.stalled,
      rising: r(this.airNow.ridge + this.airNow.thermal), air: this.airKind, thermal: r(this.airNow.core), gust: r(this.airNow.gust),
      shelter: r(this.airNow.shelter), sun: r(this.airNow.sun),
      wind: r(Math.hypot(this.airNow.x, this.airNow.z)),
      underwater: false,
      reserve: r(s.reserve), vigor: r(s.vigor),
      beats: this.beatsSeen, wingbeats: s.beatCount,
      source: this.aim.on ? 'mouse' : this.intent.source, realism: this.settings.realism,
      // Mouse Aim: is it steering, where it points (a heading and a slope), and how far the free look is turned
      aim: this.aim.on ? { yaw: r(this.aim.yaw, 3), pitch: r(this.aim.pitch, 3) } : null,
      look: this.freeLook.held || this.freeLook.yaw !== 0 || this.freeLook.pitch !== 0 ? { yaw: r(this.freeLook.yaw, 3), pitch: r(this.freeLook.pitch, 3), held: this.freeLook.held } : null,
      view: this.settings.view,
      // a climb or a descent being held for the player (shared/course.ts), how the last one ended, and whether a card holds the bay
      course: this.course ? { kind: this.course.kind, t: r(this.course.t), left: r(Math.max(0, this.course.of - this.course.t)), arrived: this.course.arrived } : null,
      courseEnded: this.courseEnded,
      held: this.heldNow,
    };
  }

  telemetry(): Record<string, unknown> { return this.state(); }

  /** heading from a to b, kept continuous */
  protected static turnToward(psi: number, want: number, rate: number, dt: number): number {
    const d = wrapPi(want - psi), m = rate * dt;
    return wrapPi(psi + Math.max(-m, Math.min(m, d)));
  }
}
