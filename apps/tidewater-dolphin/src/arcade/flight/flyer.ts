// Flyer (18 Flight): who flies a seaplane this step, and with which model. Pure numbers (no engine,
// no DOM); it is the one thing 04's Sortie calls of this layer, and whole flights are flown through
// it under Node in test/arcade/flight/.
//
//   by body                 04's own two lines, exactly: assist() then flightStep(). Nothing here changes it.
//   by mouse, keys, pad     on the water: 04's flightStep still (its water branch is the water model,
//                           untouched); only what is ASKED of it comes from here.
//                           in the air: the rigid body of model6.ts, flown by the Instructor or by the
//                           player's own stick. 04's FlightState is kept in step with it every step, so
//                           everything that reads the aircraft (cues, the course, telemetry, sound,
//                           the camera of other views, the wake) reads what it always read.
//
// The hand-overs are 04's rules, not new ones:
//   unstick    04's water branch decides she has left the water; the rigid body starts from that state
//   the surface  when the rigid body is about to meet the sea or the ground, one step of 04's own
//              airborne model is run from where she is: its judgement (a touchdown, a hard one, a
//              crash, the speed she keeps on the water) is the judgement, unchanged
//
// Nothing here knows about keys or the mouse: controls.ts fills `cmd` once a frame.

import { assist, flightStep, engineStep, type Airframe, type AssistLevel, type FlightControls, type FlightEnv, type FlightState, type PilotStick } from '../craft/seaplane/FlightPhysics';
import { airState, airStep, airFromPath, HANDLING, type AirState, type Handling, type Surfaces } from './model6';
import { instructorAir, instructorWater, guardDirect, instructorState, type InstructorState, type Manual } from './instructor';
import { PRESETS, type Preset } from './modes';
import { type V3, v3, clamp } from './vec';

/** what the player is asking for this frame (controls.ts writes it; a test can write it directly) */
export interface FlightCommand {
  /** 'body': 04's path, untouched. The others are this layer's */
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
}

export function flightCommand(): FlightCommand {
  return { source: 'body', aim: v3(0, 0, 1), manual: { roll: null, pitch: null, yaw: null }, stick: { roll: 0, pitch: 0, yaw: 0 }, guard: true, throttle: 0 };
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

export class Flyer {
  readonly cmd: FlightCommand = flightCommand();
  readonly air: AirState = airState();
  readonly inst: InstructorState = instructorState();
  readonly surfaces: Surfaces = { aileron: 0, elevator: 0, rudder: 0 };
  readonly H: Handling;
  preset: Preset = PRESETS.arcade;
  /** the rigid body has her (in the air, under conventional controls) */
  rigid = false;
  /** player options (the Instructor's two switches), applied over the preset's rules */
  groundAssist = true;
  spinGuard = true;
  private readonly rules = { ...PRESETS.arcade.rules };
  private readonly surf = { height: 0, span: 0 };

  constructor(readonly id: string) {
    this.H = HANDLING[id] ?? HANDLING.s6b;
  }

  /** one fixed step of the `free` phase (04's Sortie calls this in place of its own two lines when a flyer is set) */
  substep(host: FlyerHost, h: number): void {
    const a = host.a, s = host.s, env = host.env, cmd = this.cmd;
    if (cmd.source === 'body') {
      // exactly 04's
      this.rigid = false;
      assist(a, s, host.pilot, s.y - host.surface, host.ctl, host.assist);
      flightStep(a, s, host.ctl, env, h);
      return;
    }
    if (s.mode === 'water') {
      // 04's water model; only the asking is ours
      this.rigid = false;
      const c = host.ctl;
      if (cmd.source === 'mouseAim') instructorWater(a, s, cmd.aim, cmd.manual, cmd.throttle, c);
      else {
        // direct: the stick is the stick; the rudder pedals steer, and so does the stick sideways when they are left alone
        c.pitch = clamp(cmd.stick.pitch, -1, 1); c.roll = clamp(cmd.stick.roll, -1, 1);
        c.yaw = clamp(Math.abs(cmd.stick.yaw) > 0.02 ? cmd.stick.yaw : cmd.stick.roll, -1, 1);
        c.throttle = clamp(cmd.throttle, 0, 1); c.turnG = 1.6;
      }
      flightStep(a, s, c, env, h);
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
      NEUTRAL.throttle = clamp(cmd.throttle, 0, 1);
      flightStep(a, s, NEUTRAL, env, h);
      if ((s.mode as string) === 'water' || s.events.some((e) => e.startsWith('crash'))) { this.rigid = false; return; }
      // (04's step did not find the surface after all: carry on from where it put her)
      air.p.x = s.x; air.p.y = s.y; air.p.z = s.z;
      return;
    }
    const P = this.preset, R = this.rules;
    Object.assign(R, P.rules);
    R.groundAssist = P.rules.groundAssist && this.groundAssist;
    R.spinGuard = P.rules.spinGuard && this.spinGuard;
    this.surf.height = air.p.y - host.surface; this.surf.span = a.span;
    if (cmd.source === 'mouseAim') instructorAir(a, this.H, P.tune, R, this.inst, air, cmd.aim, cmd.manual, this.surf, s.power, h, this.surfaces);
    else guardDirect(a, this.H, R, this.inst, air, cmd.stick, cmd.guard, this.surfaces);
    engineStep(s, cmd.throttle, h);
    airStep(a, this.H, P.tune, air, this.surfaces, s.power, env, h);
    this.toPath(s, env, h);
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

  /** she was put somewhere by something else (moored, towed, reset): forget the flight */
  reset(): void {
    this.rigid = false;
    this.inst.pushing = false; this.inst.recovering = false; this.inst.mRoll = this.inst.mPitch = this.inst.mYaw = 0;
    this.surfaces.aileron = this.surfaces.elevator = this.surfaces.rudder = 0;
  }
}
