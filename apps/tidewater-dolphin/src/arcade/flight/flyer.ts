// Flyer (18 Flight): who flies a seaplane this step, and with which model. Pure numbers (no engine,
// no DOM); it is the one thing 04's Sortie calls of this layer, and whole flights are flown through
// it under Node in test/arcade/flight/.
//
//   by body, classic        04's own two lines, exactly: assist() then flightStep(). Nothing here changes it.
//   by body, rigid          04's flying aid (assist) still decides what is asked: a bank and an angle of attack.
//                           In the air the rigid body is flown to them (followAid), so a body flies the same
//                           aircraft, in the same preset, with the same damage as a mouse does. On the water
//                           it is 04's flightStep, as always.
//   by mouse, keys, pad     on the water: 04's flightStep still (its water branch is the water model,
//                           untouched); only what is ASKED of it comes from here.
//                           in the air: the rigid body of model6.ts, flown by the Instructor or by the
//                           player's own stick.
// 04's FlightState is kept in step with the rigid body every step, so everything that reads the
// aircraft (cues, the course, telemetry, sound, the wake) reads what it always read.
//
// The hand-overs are 04's rules, not new ones:
//   unstick      04's water branch decides she has left the water; the rigid body starts from that state
//   the surface  when the rigid body is about to meet the sea or the ground, one step of 04's own
//                airborne model is run from where she is: its judgement (a touchdown, a hard one, a
//                crash, the speed she keeps on the water) is the judgement, unchanged
//
// Nothing here knows about keys or the mouse: controls.ts fills `cmd` once a frame.

import { assist, flightStep, engineStep, swingRate, rudderAuthority, aero, type Airframe, type AssistLevel, type FlightControls, type FlightEnv, type FlightState, type PilotStick } from '../craft/seaplane/FlightPhysics';
import { airState, airStep, airFromPath, HANDLING, type AirState, type Handling, type Surfaces, type Tune } from './model6';
import { instructorAir, instructorWater, guardDirect, followAid, instructorState, PUSH_UNDER_WIDE, type InstructorState, type InstructorRules, type Manual } from './instructor';
/** the multiple of her stalling speed kept in hand in a climb she cannot sustain [E] */
export const KEEP_SPEED = 1.2;
import { PRESETS, type Preset } from './modes';
import { STRUCTURE, DAMAGE_RULES, damageState, damageAir, damageHardArrival, capability, mend, revInAir, type Capability, type DamageEvent, type DamageState, type Structure } from './damage';
import { type V3, v3, clamp, sstep } from './vec';

/** what the player is asking for this frame (controls.ts writes it; a test can write it directly) */
export interface FlightCommand {
  /** 'body': the body flies (04's controls). The others are this layer's */
  source: 'body' | 'mouseAim' | 'direct' | 'mouseJoystick';
  /** Mouse Aim: the direction asked for, a unit vector in the world. It stays where it was put */
  aim: V3;
  /** Mouse Aim: channels the player is holding by key or axis (null = the Instructor's) */
  manual: Manual;
  /** direct controls and the mouse joystick: the stick, each -1..1 (roll right +, pitch nose up +, yaw nose right +) */
  stick: { roll: number; pitch: number; yaw: number };
  /** direct controls: the Instructor still keeps her from the stall and a spin (War Thunder's "Simplified") */
  guard: boolean;
  /** the throttle lever, 0..1 */
  throttle: number;
  /** Mouse Aim: seconds since the hand last moved the aim (a test that sets the aim itself says so by zeroing this) */
  aimIdle: number;
}

export function flightCommand(): FlightCommand {
  return { source: 'body', aim: v3(0, 0, 1), manual: { roll: null, pitch: null, yaw: null }, stick: { roll: 0, pitch: 0, yaw: 0 }, guard: true, throttle: 0, aimIdle: 9 };
}

/** what the flyer needs of a sortie (04's Sortie fits it; so does a test's stand-in) */
export interface FlyerHost {
  readonly a: Airframe;
  s: FlightState;
  readonly ctl: FlightControls;
  readonly env: FlightEnv;
  readonly pilot: PilotStick;
  assist: AssistLevel;
  /** the sea or the ground under her, whichever is higher */
  surface: number;
}

const NEUTRAL: FlightControls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, turnG: 1.6 };
/** rough air: each gust component's spread as a share of the wind's speed, and its memory, seconds [E] */
export const GUST = { share: 0.1, memory: 1.2 };

export class Flyer {
  readonly cmd: FlightCommand = flightCommand();
  readonly air: AirState = airState();
  readonly inst: InstructorState = instructorState();
  readonly surfaces: Surfaces = { aileron: 0, elevator: 0, rudder: 0 };
  readonly H: Handling;
  readonly S: Structure;
  readonly damage: DamageState = damageState();
  /** what damage leaves of her (1 = all of it) */
  readonly cap: Capability = { power: 1, control: 1, drag: 1, gLimit: 6 };
  /** what happened to her structure and engine since the last drain (module.ts puts these on the bus) */
  readonly events: DamageEvent[] = [];
  preset: Preset = PRESETS.arcade;
  /** the rigid body has her (in the air) */
  rigid = false;
  /** a body flies the rigid body too (true), or 04's point mass exactly as before (false) */
  bodyRigid = false;
  /** player options (the Instructor's two switches), applied over the preset's rules */
  groundAssist = true;
  spinGuard = true;
  /** the follow-up of 2026-12-20 (the page can leave either out: ?flyWithout=push,turn): an ordinary dive is pushed
   *  into, not rolled over into; a turn is cut down to what her wing can give while holding her up */
  pushWide = true;
  holdUp = true;
  /** ...and (?flyWithout=climb) a climb she cannot sustain is flown at the best she can, with flying speed in hand */
  keepSpeed = true;
  /** her propeller's speed as a share of its full speed, with the air's effect on a fixed-pitch propeller */
  rev = 0;
  /** fixed steps taken since this was last set to zero (the page counts them a frame at a time: trace.ts) */
  steps = 0;
  private readonly rules: InstructorRules = { ...PRESETS.arcade.rules };
  private readonly tune: Tune = { ...PRESETS.arcade.tune };
  private readonly surf = { height: 0, span: 0 };
  /** rough air: gusts, m/s (x, z along the sea, y up). A wind is never steady: each component wanders about zero
   *  with a spread of a tenth of the wind's speed and a memory of a second or so [E]. No wind, no gusts. The
   *  numbers come from a generator of this flyer's own, so a flight is the same every time it is flown the same */
  readonly gust = { x: 0, y: 0, z: 0 };
  private seed = 1;
  private readonly airEnv = { wind: { x: 0, z: 0 }, up: 0 };

  constructor(readonly id: string) {
    this.H = HANDLING[id] ?? HANDLING.s6b;
    this.S = STRUCTURE[id] ?? STRUCTURE.s6b;
    this.reseed();
  }

  private reseed(): void { let h = 2166136261; for (let i = 0; i < this.id.length; i++) h = Math.imul(h ^ this.id.charCodeAt(i), 16777619); this.seed = h >>> 0 || 1; this.gust.x = this.gust.y = this.gust.z = 0; }
  /** a number about zero with unit spread (three uniforms summed: near enough to a bell) */
  private bell(): number {
    let n = 0;
    for (let i = 0; i < 3; i++) { this.seed = (this.seed + 0x6d2b79f5) >>> 0; let t = this.seed; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); n += ((t ^ (t >>> 14)) >>> 0) / 4294967296; }
    return (n - 1.5) * 2;
  }
  private roughAir(env: FlightEnv, h: number): void {
    const w = Math.hypot(env.wind.x, env.wind.z), sd = GUST.share * w * this.preset.rough, g = this.gust;
    if (sd < 1e-4) { g.x = g.y = g.z = 0; }
    else {
      const k = h / GUST.memory, kick = sd * Math.sqrt(2 * k);
      g.x += -g.x * k + kick * this.bell(); g.z += -g.z * k + kick * this.bell(); g.y += -g.y * k + 0.6 * kick * this.bell();
    }
    this.airEnv.wind.x = env.wind.x + g.x; this.airEnv.wind.z = env.wind.z + g.z; this.airEnv.up = g.y;
  }

  /** one fixed step of the `free` phase (04's Sortie calls this in place of its own two lines when a flyer is set) */
  substep(host: FlyerHost, h: number): void {
    const a = host.a, s = host.s, env = host.env, cmd = this.cmd;
    this.steps++;
    const body = cmd.source === 'body';
    if (body && !this.bodyRigid) {
      // exactly 04's
      this.rigid = false;
      assist(a, s, host.pilot, s.y - host.surface, host.ctl, host.assist);
      flightStep(a, s, host.ctl, env, h);
      this.arrivals(s);
      return;
    }
    const cap = capability(this.damage, this.S, this.cap);
    const c = host.ctl;
    // what is asked on the water, and (for a body) in the air: 04's aid, or this layer's
    if (body) assist(a, s, host.pilot, s.y - host.surface, c, host.assist);
    if (s.mode === 'water') {
      // 04's water model; only the asking is ours
      this.rigid = false;
      if (!body) {
        if (cmd.source === 'mouseAim') instructorWater(a, s, cmd.aim, cmd.manual, cmd.throttle, c);
        else {
          // direct: the stick is the stick; the rudder pedals steer, and so does the stick sideways when they are left alone.
          // With the guard on (War Thunder's "Simplified") the swing of the take-off run is met for her, as it is under
          // Mouse Aim: the S.6B cannot be got off the water without it by anyone who does not know to hold full rudder
          const meet = cmd.guard ? swingRate(a, s.power, s.airspeed) / Math.max(rudderAuthority(s.v, s.airspeed), 0.05) : 0;
          c.pitch = clamp(cmd.stick.pitch, -1, 1); c.roll = clamp(cmd.stick.roll, -1, 1);
          c.yaw = clamp((Math.abs(cmd.stick.yaw) > 0.02 ? cmd.stick.yaw : cmd.stick.roll) + meet, -1, 1);
          c.throttle = clamp(cmd.throttle, 0, 1); c.turnG = 1.6;
        }
      }
      // a hurt engine gives less: on the water that is a lever that does less
      c.throttle *= cap.power;
      flightStep(a, s, c, env, h);
      this.rev = revInAir(a, s.power, 0);
      return;
    }
    // ---- in the air
    const air = this.air;
    if (!this.rigid) { airFromPath(air, s, env.wind); this.rigid = true; this.inst.pushing = false; this.inst.recovering = false; }
    // the surface: 04's rule decides. If this step would take her into the sea or onto the ground, it is 04's step
    const yNext = air.p.y + air.v.y * h;
    const onGround = env.groundH > env.waterH - 0.3 && yNext <= env.groundH + env.floatDrop + 0.2;
    const onWater = yNext <= env.waterH && air.v.y <= 0;
    if (onGround || onWater) {
      this.toPath(s, env, 0);
      NEUTRAL.throttle = clamp(body ? c.throttle : cmd.throttle, 0, 1) * cap.power;
      flightStep(a, s, NEUTRAL, env, h);
      this.arrivals(s);
      if ((s.mode as string) === 'water' || s.events.some((e) => e.startsWith('crash'))) { this.rigid = false; return; }
      // (04's step did not find the surface after all: carry on from where it put her)
      air.p.x = s.x; air.p.y = s.y; air.p.z = s.z;
      return;
    }
    // the preset, less what damage has taken
    const P = this.preset, R = this.rules, T = this.tune, D = DAMAGE_RULES[P.id];
    Object.assign(R, P.rules); Object.assign(T, P.tune);
    R.groundAssist = P.rules.groundAssist && this.groundAssist;
    R.spinGuard = P.rules.spinGuard && this.spinGuard;
    R.pushUnder = this.pushWide ? PUSH_UNDER_WIDE : undefined; R.holdUp = this.holdUp; R.keepSpeed = this.keepSpeed ? KEEP_SPEED : undefined;
    R.gMax = cap.gLimit * P.gShare; R.gMin = this.S.gNeg * P.gShare;
    // Arcade's help with the engine: more when she is slow than at her top speed, and brought in over her first
    // three seconds off the water (on the water she is 04's and unhelped: it must not arrive as a kick at lift-off)
    const B = P.boost ? P.boost[this.id] : undefined;
    if (B) T.thrust *= 1 + (B.slow + (B.fast - B.slow) * sstep(1.5 * aero(a).stall, a.record.topKmh / 3.6, air.V) - 1) * sstep(0, 3, air.t);
    T.control *= cap.control; T.drag *= cap.drag; T.thrust *= cap.power; T.lift = 1; T.asym = 0;
    // a structure that has failed does not glide home: most of her lift is gone, unevenly, her engine with it, and
    // nothing answers. She falls, and what ends the flight is 04's own rule for meeting the sea
    if (this.damage.failed) { T.control = 0; T.thrust = 0; T.lift = 0.25; T.asym = 0.06; T.drag *= 2; }
    this.surf.height = air.p.y - host.surface; this.surf.span = a.span;
    const throttle = body ? c.throttle : cmd.throttle;
    if (body) followAid(a, this.H, P.tune, this.inst, air, c, this.surfaces);
    else if (cmd.source === 'mouseAim') instructorAir(a, this.H, P.tune, R, this.inst, air, cmd.aim, cmd.manual, this.surf, s.power, h, this.surfaces, cmd.aimIdle);
    else guardDirect(a, this.H, R, this.inst, air, cmd.stick, cmd.guard, this.surfaces);
    engineStep(s, throttle, h);
    this.roughAir(env, h);
    airStep(a, this.H, T, air, this.surfaces, s.power, this.airEnv, h, this.surf.height);
    this.rev = revInAir(a, s.power, air.V);
    damageAir(a, this.S, D, this.damage, air.n, air.V, this.rev, h, this.events);
    this.toPath(s, env, h);
  }

  /** a firm arrival costs her something (04 judged it: this only keeps the account) */
  private arrivals(s: FlightState): void {
    if (s.events.includes('touchdown-hard')) damageHardArrival(DAMAGE_RULES[this.preset.id], this.damage, this.events);
  }

  /** keep 04's state in step with the rigid body (everything else in the game reads the aircraft from it) */
  private toPath(s: FlightState, env: FlightEnv, h: number): void {
    const air = this.air;
    const ax = air.v.x - env.wind.x, ay = air.v.y, az = air.v.z - env.wind.z;
    const V = Math.hypot(ax, ay, az), hor = Math.hypot(ax, az);
    s.x = air.p.x; s.y = air.p.y; s.z = air.p.z;
    s.v = V;
    s.gamma = Math.asin(clamp(ay / Math.max(V, 1e-3), -1, 1));
    s.chi = hor > 2 ? Math.atan2(ax, az) : air.psi;
    s.phi = air.phi; s.alpha = air.alpha; s.p = air.pRate;
    s.lift = air.lift; s.drag = air.drag; s.thr = air.thr; s.loadFactor = air.n; s.stalled = air.stalled;
    s.airspeed = V; s.groundSpeed = Math.hypot(air.v.x, air.v.z); s.vs = air.v.y;
    s.pitchAttitude = air.theta;
    s.waterLoad = 0; s.waterDrag = 0;
    s.distance += s.groundSpeed * h; s.airTime += h;
  }

  /** she was put somewhere by something else (moored, towed, reset): forget the flight, and she is mended */
  reset(): void {
    this.rigid = false;
    this.inst.pushing = false; this.inst.recovering = false; this.inst.mRoll = this.inst.mPitch = this.inst.mYaw = 0;
    this.surfaces.aileron = this.surfaces.elevator = this.surfaces.rudder = 0;
    mend(this.damage);
    this.events.length = 0;
    this.reseed();
  }
}
