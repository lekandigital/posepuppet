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

import type { Craft, CraftCamera, CraftContext, CraftHelp, CraftPose, CraftSample, Vec3Like } from '../../../kernel/craft';
import type { ArcadeEvents } from '../../../kernel/events';
import { Air, type AirWorld, type Thermal } from '../core/air';
import { IntentReader, armTilt } from '../core/intent';
import { polarOf, type Polar } from '../core/polar';
import { newFlight, noIntent, seeded, stillAir, wrapPi, type AirSample, type Flight, type Intent, type Species } from '../core/types';
import { ChaseCam, type CamSpec, type EngineCamera } from './camera';
import type { RestState, Surface } from './events';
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
  additions?: { enabled?: Record<string, boolean>; manifest(): { records?: unknown[] } | unknown[] };
}

export interface Home { x: number; y: number; z: number; psi: number; on: Surface; plant?: string }

/** what the player may set (the gear sheet is 07's; these are the data it will bind) */
export interface BirdSettings {
  /** realism: true = the wings do what the arms do and the air is the game's; false = generous
   *  (wings stay spread when the arms rest; the wind and its lumps are gentled) */
  realism: boolean;
  /** steer with a tilt of the arms as well as with the shoulders */
  armSteer: boolean;
  /** 0 = close, 1 = far */
  view: number;
}
export const defaultSettings = (): BirdSettings => ({ realism: true, armSteer: true, view: 0 });

/** what the module hands every animal once the arcade exists */
export interface AnimalLinks {
  settings: BirdSettings;
  /** count a wingbeat made by the body toward the session's honest counters */
  work(): void;
  emit<K extends keyof ArcadeEvents>(type: K, data: ArcadeEvents[K]): void;
}

const wind0 = { x: 0, z: 0 };

export abstract class FlyingAnimal implements Craft {
  readonly kind = 'bird';
  boardRadius = 3.5;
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
    if (this.aboard && active) {
      this.aboardT += dt;
      const it = this.reader.read(ctx.keys, ctx.signal, ctx.now, dt, {
        grounded: this.grounded(),
        armTilt: this.settings.armSteer ? armTilt(ctx.frame?.norm as never) : null,
        wingsStayOpen: !this.settings.realism,
        keyBeatHz: this.keyBeatHz(),
      });
      this.intent = it;
      ctx.source = it.source;
      ctx.keyboardUntil = Math.max(ctx.keyboardUntil ?? 0, this.reader.keyboardUntil);
      if (ctx.keys.hit('KeyC')) this.settings.view = (this.settings.view + 1) % 2;
      if (ctx.keys.hit('KeyR')) { this.toHome(); this.cam.reset(); }
      this.air.sample(this.s.x, this.s.y, this.s.z, this.t, this.airNow);
      this.step(dt, ctx, it);
      this.tell(dt, it);
    } else if (!this.aboard) this.idle(dt);
    // (aboard and not active: the free camera is out; it hangs where it is)
    const frozen = this.aboard && !active;
    this.animate(frozen ? 0 : dt);
    // (posed first: the model is held by a body joint, and where that joint is depends on the pose)
    const d = this.draw;
    this.model.tick(frozen ? 0 : dt);
    this.model.place(d.x, d.y, d.z, d.psi, d.theta, d.bank);
    this.speed = this.mode === 'air' ? Math.hypot(this.s.vx, this.s.vy, this.s.vz) : this.groundSpeed();
  }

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
    const p = this.pose(), air = this.mode === 'air', s = this.s;
    this.cam.update(dt, { ...p, vx: air ? s.vx : 0, vy: air ? s.vy : 0, vz: air ? s.vz : 0 }, spec, (x, z) => this.ground(x, z), this.seaH);
    this.clearCamera();
    this.cam.apply(this.host.camera, spec);
    if (this.trace && this.trace.on) this.trace.push(this.traceRow(dt, spec));
  }

  /** keep the camera out of something only this animal knows about (the butterfly: the lighthouse's walls) */
  protected clearCamera(): void { /* nothing, for most */ }

  private traceRow(dt: number, spec: CamSpec): number[] {
    const s = this.s, d = this.draw, it = this.intent, a = this.airNow, c = this.cam, air = this.mode === 'air';
    const q = (v: number) => Math.round(v * 1e5) / 1e5;
    return [
      q(this.t), q(dt), Math.max(0, MODES.indexOf(this.mode)),
      q(air ? s.x : d.x), q(air ? s.y : d.y), q(air ? s.z : d.z), q(s.psi), q(s.theta), q(s.bank), q(s.vx), q(s.vy), q(s.vz), q(s.airspeed), s.beatsLeft > 0 ? 1 : 0, q(s.phase % 1), q(s.open),
      q(d.y), q(d.theta),
      q(it.turn), q(it.pitch), it.beats, q(it.hold), it.fold ? 1 : 0, q(it.flare), Math.max(0, SOURCES.indexOf(it.source)),
      q(a.x), q(a.y), q(a.z), q(a.gust),
      q(c.x), q(c.y), q(c.z), q(c.yaw), q(c.fx + Math.sin(c.yaw) * spec.lookAhead), q(c.fy + spec.lookUp), q(c.fz + Math.cos(c.yaw) * spec.lookAhead), q(c.fx), q(c.fy), q(c.fz),
      0, 0, 0, 0, 0,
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
    this.restSaid = '';
  }

  leave(_ctx: CraftContext): void {
    this.aboard = false;
    this.intent = noIntent();
  }

  canLeave(): { ok: boolean; why?: string } {
    return this.grounded() ? { ok: true } : { ok: false, why: 'Come down and settle first (or Backspace to leave from the air)' };
  }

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
    if (it.source === 'body') {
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
      source: this.intent.source, realism: this.settings.realism,
    };
  }

  telemetry(): Record<string, unknown> { return this.state(); }

  /** heading from a to b, kept continuous */
  protected static turnToward(psi: number, want: number, rate: number, dt: number): number {
    const d = wrapPi(want - psi), m = rate * dt;
    return wrapPi(psi + Math.max(-m, Math.min(m, d)));
  }
}
