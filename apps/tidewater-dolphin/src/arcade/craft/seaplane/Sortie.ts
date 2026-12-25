// Sortie — everything a seaplane does that is not drawing: who is flying her and how (Pilot.ts), the
// physics and the flying aid (FlightPhysics.ts), her phases at the float (mooring.ts), the cues she
// gives a pilot, the mishap and the tow. No engine and no DOM, so a whole sortie can be flown
// without a screen: Seaplane.js is this plus a model, spray and a camera, and
// test/arcade/seaplane/sorties.ts flies it through the real tracker chain with the playtest
// policies.
//
// A sortie, as she sees it (`phase`):
//   moored    nobody aboard: she lies at her berth, held by her lines
//   aboard    the player is aboard at the berth, engine stopped
//   casting   the engine has fired: the launch swings her bows out and lets her go 17 m off the
//             float, pointing down the bay. Nothing is asked of the player (a body cannot pivot a
//             ten-metre wing between two moored aircraft, and a real racer was never taxied off a
//             pontoon either: she was handled by a crew)
//   free      hers to taxi, fly and bring back
//   warping   the player has stepped off near the float: she is walked back onto her berth

import { AIRFRAMES, aero, flightState, flightStep, engineStep, assist, predictAlight, thrust, ALIGHT_MAX, ROTATE_AT, type Airframe, type AssistLevel, type FlightControls, type FlightEnv, type FlightState } from './FlightPhysics';
import { pilotState, pilotStep, notchOf, NOTCHES, NOTCH_NAMES, type PilotBody, type PilotKeys, type PilotState } from './Pilot';
import { CAST, WARP, castPose, castAim, castEnd, walkHomeStep, type BerthLike } from './mooring';
import { ENGINES } from './figures';

const clamp = (x: number, a: number, b: number): number => Math.min(Math.max(x, a), b);
const sstep = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
/** the propeller's speed as a share of its full speed: ticking over, and while the starter turns it [E: what the models' own
 *  spin animation was played at from the start; a slow tick-over of about 330 to 400 rev/min] */
export const REV = { idle: 0.15, starter: 0.11, upS: 0.5, downS: 1.6 };
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const DEG = Math.PI / 180;

/** the middle of the bay's mouth (measured on the terrain: deep water between the two arms) */
export const BAY_MOUTH = { x: 20, z: 330 };
/** alighting: where she should come to rest (the bay's mouth, on the line the cast-off points her
 *  down: 250 m of taxi from the float), and the heading she comes in on (north, toward the float) */
export const ALIGHT_AT = { x: 22, z: 250 };
const INBOUND = Math.PI;
/** a tow on request: stopped on the water this far from the berth, both arms up (or Enter) sends the launch */
export const TOW = { beyond: 250, wait: 4, hold: 0.9 };
/** how near the berth counts as home for stepping off (the fleet's rule uses the same number) */
export const HOME_RADIUS = 34;
/** how early the cue to close the throttle comes: the seconds a body takes to read it, dip and stay down.
 *  It was 3 until 2026-12-25. Measured then in whole newcomer sorties (the synthetic body through the tracker chain, the
 *  rigid aircraft, Arcade): the lever is shut 1.9 s after the cue first shows, and with a lead of 3 s she came to rest
 *  250 m (M.33), 354 m (S.6B) and 468 m (M.C.72) short of the mark and taxied 88, 117 and 135 s; a newcomer two seconds
 *  slower still stopped 142 to 269 m short. At 1.5: 169, 205 and 317 m and 72, 84 and 102 s; the slower one 54, 9 and
 *  111 m short; nobody overran (docs/arcade/04-seaplanes.md, "The cue to close the throttle"). What is left for the
 *  racers is the prediction's, not the lead's: the cue asks 04's point mass where she would stop, and the rigid
 *  aircraft a body now flies stops 55 to 250 m shorter */
export const CLOSE_LEAD_S = 1.5;
export const VIEWS = ['chase', 'close', 'cockpit'] as const;

export interface SortieInput {
  /** the tracker's axes, or null when there is no fresh calibrated signal */
  body: PilotBody | null;
  keys: PilotKeys;
  /** keys pressed this frame: C (view), R (back to the mooring), Enter */
  hitView?: boolean;
  hitReset?: boolean;
  hitEnter?: boolean;
  /** wind: the way the air is moving, m/s */
  wind: { x: number; z: number };
  /** the sea's height under her, waves included */
  waterH: number;
  /** the sea floor or the land at a point (negative under water) */
  ground(x: number, z: number): number;
  /** solid things (the float, piles, the pier): push a capsule at this point out of whatever it is in */
  collide?(x: number, y: number, z: number): { dx: number; dz: number } | null;
}

/** what happened, in the craft's own words (the arcade turns these into bus events and toasts) */
export interface FlightEvent { type: 'flight'; what: string; craft: string; say?: string | null; kmh?: number }
export interface BusEvent { type: string; data: Record<string, unknown> }
export interface SortieOut { events: FlightEvent[]; bus: BusEvent[] }

export interface SortieSpec {
  /** how deep her keel or floats sit at rest, and how far she rises on them when planing */
  draft: number;
  ride: number;
  /** one line about her for the help card */
  line?: string;
}

export class Sortie {
  readonly a: Airframe;
  readonly A: ReturnType<typeof aero>;
  readonly notches: readonly number[];
  /** how much the flying aid does (set by the seaplane module) */
  assist: AssistLevel = 'standard';
  s: FlightState = flightState();
  readonly ctl: FlightControls = { pitch: 0, roll: 0, yaw: 0, throttle: 0, turnG: 1.6 };
  readonly pilot: PilotState = pilotState();
  readonly env: FlightEnv;
  phase: 'moored' | 'aboard' | 'casting' | 'free' | 'warping' = 'moored';
  /** seconds left of a mishap (then she is back on her mooring) */
  wreck = 0;
  aground = false;
  /** index into VIEWS */
  view = 0;
  aboardT = 0;
  castT = 0;
  castTo: { x: number; z: number } | null = null;
  warp: { leg: number } | null = null;
  leaving = false;
  armsUp = false;
  speed = 0;
  height = 0;
  /** the sea or the ground under her, whichever is higher: what `height` is measured from */
  surface = 0;
  readonly cue = { t: 0, stopM: 0, touchM: 0, toStop: 0, room: 0, inbound: false, away: false, close: false, over: false, wide: false };
  /** how early the cue to close the throttle comes, s (CLOSE_LEAD_S; a field so that a probe can fly other leads) */
  closeLeadS = CLOSE_LEAD_S;
  /** how fast the propeller is turning, 0..1 of its full speed. ONE number: the drawn propeller, the read-out, telemetry
   *  (and so the sound) all take it, so that what is seen and what is heard cannot disagree. It follows the engine's
   *  power with the lag of a heavy airscrew (quicker to pick up than to run down). */
  rev = 0;
  /** the engine was running or being started at the end of the last frame (for the event when it stops) */
  private live = false;
  /** a lap of the pylon course is being timed (set by the course): full power is wanted, so no advice to ease it */
  racing = false;
  /** the course has a labelled mark of its own up (the next pylon, the touch point): the home mark stands aside, because the default interface draws every mark that is behind the player in one place */
  yieldMark = false;
  /** seconds in the air since the last lift-off, and whether cruise power has been used in the air since boarding */
  airT = 0;
  cruised = false;
  /** seconds stopped a long way out with the throttle closed */
  idleFar = 0;
  towHold = 0;
  readonly stats = { flights: 0, alightings: 0, firm: 0, mishaps: 0, topKmh: 0, topM: 0 };
  private acc = 0;
  private notchSaid = -1;
  private readonly out: SortieOut = { events: [], bus: [] };
  private readonly _p = { x: 0, z: 0, chi: 0 };
  /** 18-flight: set by src/arcade/flight/module.ts (null: everything is 04's own) */
  flyer: { substep(host: Sortie, h: number): void } | null = null;
  /** 18-flight: her hull or a float is in the water while she is still flying (a skim: src/arcade/flight/skim.ts). No
   *  alighting, no take-off and no event goes with it; the pylon course reads it, because a lap whose floats touched
   *  the water is given up. Always false without the flight layer */
  touching = false;

  constructor(readonly id: string, readonly berth: BerthLike, readonly spec: SortieSpec) {
    this.a = AIRFRAMES[id];
    this.A = aero(this.a);
    this.notches = NOTCHES[id];
    this.env = { wind: { x: 0, z: 0 }, waterH: 0, groundH: -50, floatDrop: spec.draft };
    this.moor();
  }

  // Back on her berth, at rest. After a normal stepping-off near the float she is walked back
  // (`warping`) instead of being put back in one frame.
  moor(): void {
    const b = this.berth;
    const walk = this.leaving && this.s.mode === 'water' && this.wreck <= 0 && Math.hypot(this.s.x - b.x, this.s.z - b.z) < WARP.within;
    this.leaving = false;
    if (walk) {
      const s = this.s;
      s.v = 0; s.engine = false; s.power = 0; s.startT = 0; s.gamma = 0; s.phi = 0;
      this.warp = { leg: 0 };
      this.phase = 'warping';
    } else {
      this.s = flightState(b.x, b.z, b.psi, 0);
      this.warp = null;
      this.phase = 'moored';
    }
    const P = this.pilot;
    P.x = P.y = P.lever = 0; P.notch = 0; P.spreadT = P.spreadN = 0; P.dipT = 0; P.dipCounted = P.dipClosed = false;
    this.notchSaid = 0;
    this.acc = 0;
    this.wreck = 0;
    this.castT = 0;
    this.idleFar = 0; this.towHold = 0;
  }

  /** the player has come aboard (the fleet calls moor() first) */
  enter(): void {
    this.aboardT = 0;
    this.phase = 'aboard';
    this.warp = null;
    this.cruised = false;
    this.racing = false;
    this.yieldMark = false;
  }

  /** stepping off (the fleet calls this, then moor()) */
  leave(): void { this.leaving = true; }

  private say(what: string, say: string | null = null, extra: Partial<FlightEvent> = {}): void {
    this.out.events.push({ type: 'flight', what, craft: this.id, say, ...extra });
  }

  // ------------------------------------------------------------------ one frame

  step(dt: number, input: SortieInput, active: boolean): SortieOut {
    const out = this.out;
    out.events.length = 0; out.bus.length = 0;
    const a = this.a, A = this.A, env = this.env;
    let s = this.s;
    const ground = input.ground(s.x, s.z);
    env.wind.x = input.wind.x; env.wind.z = input.wind.z;
    env.waterH = input.waterH + this.spec.ride;
    env.groundH = ground;
    const surface = this.surface = Math.max(env.waterH, ground + this.spec.draft);

    if (active && this.wreck > 0) {
      // a mishap: she lies where she stopped for a moment, then the launch has her back on her mooring
      this.wreck -= dt;
      if (this.wreck <= 0) { this.moor(); this.phase = 'aboard'; s = this.s; this.say('towed', 'Towed back to her mooring'); }
    } else if (active) {
      if (this.phase === 'moored' || this.phase === 'warping') this.enter();
      this.aboardT += dt;
      this.readPilot(dt, input);
      s = this.s;
      const px = s.x, pz = s.z;
      if (this.phase === 'free') {
        this.acc += Math.min(dt, 0.1);
        const h = 1 / 120;
        while (this.acc >= h && this.wreck <= 0) {
          // 18-flight: with a flyer set (src/arcade/flight/), conventional controls fly through it; a body is flown by it with exactly the two calls below
          if (this.flyer) this.flyer.substep(this, h);
          else { assist(a, s, this.pilot, s.y - surface, this.ctl, this.assist); flightStep(a, s, this.ctl, env, h); }
          this.acc -= h;
          if (s.events.length) for (const e of s.events.splice(0)) this.onEvent(e, input);
        }
        if (this.wreck <= 0) this.obstacles(input, px, pz);
        if (this.wreck <= 0) { this.cues(dt, surface); this.tow(dt, input); }
      } else {
        // at the berth, or being cast off: only the engine runs; the launch has her
        engineStep(s, this.pilot.lever, dt);
        if (s.events.length) for (const e of s.events.splice(0)) this.onEvent(e, input);
        if (this.phase === 'casting') {
          this.castT += dt;
          const c = castPose(this.berth, this.castT, this.castTo || BAY_MOUTH, this._p);
          s.v = Math.hypot(c.x - px, c.z - pz) / Math.max(dt, 1e-3);
          s.x = c.x; s.z = c.z; s.chi = c.chi;
          s.waterLoad = A.W;
          if (this.castT >= CAST.seconds) {
            this.phase = 'free'; s.v = 1.2; this.acc = 0;
            this.say('cast-off', 'Cast off. She is yours');
            out.bus.push({ type: 'fly:castoff', data: { craft: this.id } });
          }
        } else s.v = 0;
        s.y = env.waterH; s.gamma = 0; s.phi = 0; s.mode = 'water'; s.airspeed = s.v; s.groundSpeed = s.v; s.vs = 0;
        s.alpha = s.pitchAttitude = 3 * DEG;
      }
      if (s.mode === 'air') {
        this.stats.topKmh = Math.max(this.stats.topKmh, s.airspeed * 3.6);
        this.stats.topM = Math.max(this.stats.topM, s.y - input.waterH);
        this.airT += dt;
        if (this.pilot.notch === 2) this.cruised = true;
      } else this.airT = 0;
    } else if (this.phase === 'warping' && this.warp) this.walkHome(dt);
    else {
      // lying at the mooring: held by her lines, engine stopped
      const b = this.berth;
      this.phase = 'moored';
      s.mode = 'water';
      s.x += (b.x - s.x) * Math.min(1, dt * 2);
      s.z += (b.z - s.z) * Math.min(1, dt * 2);
      s.chi = b.psi; s.v = 0; s.gamma = 0; s.phi = 0; s.engine = false; s.power = 0; s.startT = 0;
      s.alpha = 3 * DEG; s.pitchAttitude = 3 * DEG; s.airspeed = 0; s.lift = 0; s.vs = 0;
      this.pilot.lever = 0;
    }
    s = this.s;
    this.speed = s.mode === 'air' ? s.groundSpeed : s.v;
    this.height = Math.max(0, s.y - surface);
    // ---- the propeller's speed, and the moment the engine stops (she is moored again, towed, wrecked, or a start was abandoned)
    const want = s.engine ? REV.idle + (1 - REV.idle) * clamp(s.power, 0, 1) : s.startT > 0 ? REV.starter : 0;
    this.rev += (want - this.rev) * (1 - Math.exp(-dt / (want > this.rev ? REV.upS : REV.downS)));
    const live = s.engine || s.startT > 0;
    if (this.live && !live) this.say('engine-off');
    this.live = live;
    return out;
  }

  // ------------------------------------------------------------------ what the sound may read (prompt 06): numbers, never a model's node names

  /** how hard the engine is pulling, 0..1: the thrust she is making now over her static thrust at full power. About 1
   *  through the take-off run and a steep climb, a half flat out, a tenth ticking over, 0 gliding or stopped. */
  load(): number {
    const s = this.s;
    return s.engine ? clamp(thrust(this.a, s.mode === 'air' ? s.airspeed : s.v, s.power) / this.a.thrustStatic, 0, 1) : 0;
  }

  /** 0 afloat (and in the air), rising as she climbs over the hump, 1 running on the step */
  planing(): number {
    const s = this.s;
    return s.mode === 'water' && this.wreck <= 0 ? sstep(this.a.humpV, 1.7 * this.a.humpV, s.v) : 0;
  }

  /** how much water the floats are throwing, 0..1: more with speed, less as the wing takes the weight. The drawn spray uses this number. */
  sprayAmount(): number {
    const s = this.s;
    if (s.mode !== 'water' || this.wreck > 0 || (this.phase !== 'free' && this.phase !== 'casting') || s.v < 2.5) return 0;
    return clamp(s.v / 30, 0.1, 1) * clamp(s.waterLoad / this.A.W, 0.08, 1);
  }

  /** the air she feels: its speed over the cockpit, where it comes from relative to her nose (degrees, + = from the right),
   *  and the bay's own wind (speed, and the compass bearing it blows from) */
  air(): { kmh: number; fromDeg: number; windKmh: number; windFromDeg: number } {
    const s = this.s, w = this.env.wind;
    const fx = Math.sin(s.chi), fz = Math.cos(s.chi);
    // her velocity through the air: in the air the model has no sideslip; on the water the wind adds to her own way
    const ux = s.mode === 'air' ? fx * s.airspeed : fx * s.v - w.x, uz = s.mode === 'air' ? fz * s.airspeed : fz * s.v - w.z;
    const u = Math.hypot(ux, uz);
    const from = u > 0.05 ? Math.atan2(ux * -fz + uz * fx, ux * fx + uz * fz) * 180 / Math.PI : 0;   // her right is (-cos chi, sin chi)
    const wk = Math.hypot(w.x, w.z);
    return { kmh: u * 3.6, fromDeg: from, windKmh: wk * 3.6, windFromDeg: wk > 0.05 ? ((Math.atan2(-w.x, w.z) * 180 / Math.PI) + 360) % 360 : 0 };
  }

  // ------------------------------------------------------------------ what the player is asking for

  private readPilot(dt: number, input: SortieInput): void {
    const P = this.pilot, out = this.out;
    // the arms are still coming down from the boarding gesture for the first second aboard; while
    // she is being cast off the lever stays at taxi power
    pilotStep(P, dt, input.body, input.keys, { notches: this.notches, throttle: this.aboardT > 1, maxNotch: this.phase === 'free' ? 3 : 1 });
    if (this.phase !== 'free') P.lever = Math.min(P.lever, this.notches[1]);
    this.armsUp = !!input.body && input.body.armsRaised > 0.7;
    for (const e of P.events.splice(0)) {
      const n = e === 'closed' ? 0 : Number(e.split(':')[1]);
      if (n === this.notchSaid) continue;
      this.notchSaid = n;
      this.say('throttle', n === 0 ? 'Throttle closed' : NOTCH_NAMES[n][0].toUpperCase() + NOTCH_NAMES[n].slice(1) + ' power');
      out.bus.push({ type: 'fly:throttle', data: { craft: this.id, notch: n, name: NOTCH_NAMES[n] } });
    }
    if (input.hitView) { this.view = (this.view + 1) % VIEWS.length; out.bus.push({ type: 'fly:view', data: { craft: this.id, view: VIEWS[this.view] } }); }
    if (input.hitReset) { this.moor(); this.phase = 'aboard'; this.say('reset', 'Back on her mooring'); }
  }

  // Twice a second in the air: ask the aircraft where she would stop if the throttle were closed now
  // (a forward run of the same physics and aid), and compare that with the resting place off the
  // bay's mouth. From it come the three cues a newcomer flies home by: turn back, close the throttle
  // now, and go round.
  private cues(dt: number, surface: number): void {
    const s = this.s, C = this.cue;
    C.t -= dt;
    if (s.mode !== 'air') { C.close = C.over = C.away = C.wide = false; C.inbound = false; C.stopM = C.touchM = 0; return; }
    if (C.t > 0) return;
    C.t = 0.5;
    const p = predictAlight(this.a, s, this.assist, this.env, surface);
    C.stopM = p.stopM; C.touchM = p.touchM;
    const dx = ALIGHT_AT.x - s.x, dz = ALIGHT_AT.z - s.z;
    C.toStop = Math.hypot(dx, dz);
    const bearing = Math.abs(wrap(Math.atan2(dx, dz) - s.chi)); // how far off the nose the resting place is
    C.inbound = bearing < 0.45 && Math.cos(s.chi - INBOUND) > 0.6;
    const b = this.berth, home = Math.hypot(b.x - s.x, b.z - s.z);
    // far enough out to turn round and come in: what she needs to stop from here, the width of her
    // turn at this speed (two radii at 60° of bank), and a kilometre to settle on the line
    const room = p.stopM + (2 * s.v * s.v) / (9.81 * 1.73) + 1000;
    C.room = room;
    C.away = home > Math.max(2500, room) && Math.abs(wrap(Math.atan2(b.x - s.x, b.z - s.z) - s.chi)) > 1.2;
    // The moment to close the throttle. A body takes about three seconds to read a prompt, dip and
    // stay down, and she covers `lead` metres meanwhile, so the cue comes that much early: a pilot
    // who is quick stops a little short (a longer taxi), one who is slow stops by the mark.
    const lead = s.v * this.closeLeadS;
    C.close = C.inbound && p.ok && p.stopM + lead >= C.toStop - 100 && p.stopM <= C.toStop + 120;
    // she would run on past the mark by most of the taxi-in: toward the float and the beach
    C.over = C.inbound && p.stopM > C.toStop + 200;
    // Coming at the mark from the side: headed for it, near enough that the cue to close would be due, and not on the
    // line up the bay. Until 2026-12-25 nothing was said then: a newcomer who steers by the mark alone and arrives from
    // the east or the west (a racer's turn is two or three kilometres wide) was given no cue at all, flew over the mark
    // and on into the island (a whole M.C.72 sortie in Node that day). She is told to go out to sea and come in again
    // (Only while the lever is open. With the throttle shut she is already coming down to alight where she is, and "turn
    // out to sea" is no advice for that: in a page on 2026-12-25 the cue came on for 0.9 s one metre over the water, a
    // newcomer gliding in across the line, nc-T5-m33-moanara-01. The line itself was not shown then; the telemetry was.)
    C.wide = !C.inbound && !this.racing && this.pilot.lever >= 0.02 && bearing < 0.6 && C.toStop > 150 && C.toStop < p.stopM + lead + 500 && Math.cos(s.chi - INBOUND) <= 0.6;
  }

  // A long way from the float, stopped, throttle closed: raising both arms (or Enter) sends the
  // launch, and she is towed back to her mooring. So that a flight which ends far out is never a
  // long, dull taxi, and a lost aircraft is never a stuck one.
  private tow(dt: number, input: SortieInput): void {
    const s = this.s, b = this.berth;
    const far = s.mode === 'water' && s.v < 1.5 && this.pilot.lever < 0.02 && Math.hypot(s.x - b.x, s.z - b.z) > TOW.beyond;
    this.idleFar = far ? this.idleFar + dt : 0;
    const offered = this.idleFar > TOW.wait;
    this.towHold = offered && this.armsUp ? this.towHold + dt : 0;
    if (offered && (input.hitEnter || this.towHold > TOW.hold)) {
      this.moor();
      this.phase = 'aboard';
      this.say('towed', 'Towed back to her mooring');
    }
  }

  // After a stepping-off: she is walked back onto her berth by her lines (./mooring.ts): first to a
  // point straight off the berth while her bows come round, then in sideways, so no wing crosses
  // the float's piles or another aircraft.
  private walkHome(dt: number): void {
    const s = this.s, p = this._p;
    p.x = s.x; p.z = s.z; p.chi = s.chi;
    const r = walkHomeStep(p, this.warp!, this.berth, dt);
    s.x = p.x; s.z = p.z; s.chi = p.chi; s.v = r.v;
    s.mode = 'water'; s.engine = false; s.power = 0; s.startT = 0; s.gamma = 0; s.phi = 0; s.alpha = s.pitchAttitude = 3 * DEG; s.airspeed = 0; s.vs = 0;
    this.pilot.lever = 0;
    if (r.arrived) { this.warp = null; this.phase = 'moored'; }
  }

  private onEvent(e: string, input: SortieInput): void {
    const s = this.s;
    if (e === 'unstick') { this.stats.flights++; this.say('airborne'); }
    else if (e === 'touchdown' || e === 'touchdown-hard') {
      if (e === 'touchdown') this.stats.alightings++; else this.stats.firm++;
      this.say(e === 'touchdown' ? 'alighted' : 'alighted-hard', e === 'touchdown' ? 'Down. A clean alighting' : 'Down, hard', { kmh: Math.round(s.v * 3.6) });
    } else if (e.startsWith('crash')) this.mishap(e === 'crash-water' ? 'She went in' : 'She hit the shore');
    else {
      // cast off: bows to the part of the bay's mouth that gives her run the most wind on the nose
      if (e === 'engine-on' && this.phase === 'aboard') { this.phase = 'casting'; this.castT = 0; this.castTo = castAim(castEnd(this.berth), input.wind); }
      this.say(e, e === 'starter' ? 'Starting' : e === 'engine-on' ? 'Casting off' : null);
    }
  }

  mishap(say: string): void {
    const s = this.s;
    if (this.wreck > 0) return;
    this.stats.mishaps++;
    s.mode = 'water'; s.v = 0; s.gamma = 0; s.p = 0; s.engine = false; s.power = 0; s.startT = 0; s.vs = 0;
    this.pilot.lever = 0; this.pilot.notch = 0;
    this.wreck = 2.6;
    this.say('mishap', say);
  }

  // the shore, the shallows and solid things. On the water at taxi speed she is stopped or slides
  // along; at speed, or in the air, hitting something is a mishap.
  private obstacles(input: SortieInput, px: number, pz: number): void {
    const s = this.s;
    if (s.mode === 'water') {
      const depth = input.waterH - input.ground(s.x, s.z);
      if (depth < this.spec.draft + 0.12) {
        if (s.v > 14) { this.mishap('She ran ashore'); return; }
        s.x = px; s.z = pz; s.v = 0;
        this.aground = true;
        return;
      }
      this.aground = false;
    }
    if (!input.collide) return;
    const fx = Math.sin(s.chi), fz = Math.cos(s.chi);
    const air = s.mode === 'air';
    for (const along of [2.6, -1.4]) {
      const hit = input.collide(s.x + fx * along, air ? s.y - 0.4 : 0.3, s.z + fz * along);
      if (!hit) continue;
      if (air || s.v > 14) { this.mishap('She hit something solid'); return; }
      s.x += hit.dx; s.z += hit.dz;
      if ((hit.dx * fx + hit.dz * fz) * Math.sign(s.v || 1) < 0) s.v *= 0.2;
    }
  }

  // ------------------------------------------------------------------ what she says

  /** the lever, in a word: 'closed', 'taxi', 'cruise', 'full' (or a percentage between notches, by keys) */
  powerWord(): string {
    const P = this.pilot, n = P.notch >= 0 ? P.notch : notchOf(P.lever, this.notches);
    return P.notch >= 0 || Math.abs(P.lever - this.notches[n]) < 0.02 ? NOTCH_NAMES[n] : Math.round(P.lever * 100) + ' %';
  }

  readout(): string[][] {
    const s = this.s, kmh = Math.round((s.mode === 'air' ? s.airspeed : s.v) * 3.6);
    const power = this.powerWord();
    if (s.mode === 'air') return [
      ['airspeed', kmh + ' km/h'],
      ['height', Math.round(this.height) + ' m'],
      ['climb', (s.vs >= 0 ? '+' : '−') + Math.abs(s.vs).toFixed(1) + ' m/s'],
      ['power', power],
    ];
    const head = -(this.env.wind.x * Math.sin(s.chi) + this.env.wind.z * Math.cos(s.chi));
    return [
      ['speed', kmh + ' km/h'],
      ['lift-off', Math.round(this.A.stall * ROTATE_AT * 3.6) + ' km/h'],
      ['wind', Math.abs(head) < 0.5 ? 'calm' : (head > 0 ? 'head ' : 'tail ') + Math.abs(head).toFixed(0) + ' m/s'],
      ['power', power],
    ];
  }

  status(): string {
    const s = this.s, A = this.A;
    if (this.wreck > 0) return 'in the water';
    if (s.mode === 'air') return s.stalled ? 'stalled' : this.height < 12 && s.vs < -0.3 ? 'alighting' : s.vs > 1.5 ? 'climbing' : s.vs < -1.5 ? 'descending' : 'airborne';
    if (this.aground) return 'aground';
    if (s.startT > 0) return 'starting';
    if (!s.engine) return 'engine stopped';
    if (this.phase === 'casting') return 'casting off';
    if (s.v > 0.75 * A.stall) return s.power > 0.4 ? 'on the step' : 'running on';
    if (s.v > 1.5) return s.power > 0.6 ? 'take-off run' : s.v > 11 ? 'running on' : 'taxiing';
    return 'engine idling';
  }

  /** one line of advice for where she is in the flight (shown in the prompt pill when nothing else is) */
  hint(source: 'body' | 'keyboard'): { key: string; text: string } | null {
    const s = this.s, A = this.A, body = source === 'body', P = this.pilot;
    if (this.wreck > 0) return null;
    if (s.mode === 'water') {
      if (this.phase === 'aboard' && !s.engine && s.startT <= 0) return { key: body ? '↔' : 'E', text: body ? 'Spread both arms to start the engine' : 'Hold E to open the throttle and start her' };
      if (this.phase === 'aboard') return { key: '…', text: 'Starting' };
      if (this.phase === 'casting') return { key: '…', text: 'Casting off: the launch swings her bows out to sea' };
      const lift = Math.round(A.stall * ROTATE_AT * 3.6);
      if (s.power > 0.5 && s.airspeed > ROTATE_AT * A.stall) return this.assist === 'full' ? { key: '↑', text: 'Flying speed: she lifts off' } : { key: body ? '↑' : 'W', text: body ? 'Flying speed: lean back to lift off' : 'Flying speed: hold W to lift off' };
      if (s.power > 0.5) return { key: '…', text: this.a.torque > 0.4 ? `She swings left: lean right to hold her straight · flying speed is ${lift} km/h` : `Hold her straight · flying speed is ${lift} km/h` };
      const home = Math.hypot(s.x - this.berth.x, s.z - this.berth.z);
      if (this.stats.flights + this.stats.mishaps === 0 || (s.v < 1 && home > 60)) {
        if (P.lever < 0.02) return { key: body ? '↔' : 'E', text: body ? 'Spread both arms for taxi power' : 'Hold E for power' };
        if (home < 220) return { key: body ? '↔' : 'E', text: body ? 'She points down the bay. Hold both arms out for full power, and lean to keep her straight' : 'She points down the bay. Hold Shift for full power, and keep her straight with A and D' };
      }
      if (this.idleFar > TOW.wait) return { key: body ? '↑' : '↵', text: body ? 'A long way from the float. Raise both arms for a tow back, or arms out to taxi' : 'A long way from the float. Enter for a tow back, or E to taxi' };
      if (home < 45 && P.lever > 0.02 && this.stats.flights > 0) return { key: body ? '↓' : 'Q', text: body ? 'At the float: dip and stay down to close the throttle' : 'At the float: close the throttle (hold Q)' };
      if (s.v > 2.5 && P.lever < 0.02 && home > 40) return { key: '…', text: body ? 'Running on. Arms out for taxi power, and lean to steer for the float' : 'Running on. A little throttle (E), and steer for the float' };
      if (s.engine && P.lever < 0.02 && s.v <= 2.5 && home > HOME_RADIUS && this.stats.flights > 0) return { key: body ? '↔' : 'E', text: body ? 'Arms out for taxi power, and lean to steer for the float' : 'A little throttle (E), and steer for the float' };
      return null;
    }
    const closed = P.lever < 0.02, C = this.cue, aided = this.assist !== 'expert';
    if (closed) {
      // (not while she is being let down onto open water at the player's asking: then nothing is holding her off, and the line would be untrue)
      if (this.height < 14 && s.airspeed > ALIGHT_MAX * A.stall && aided && !((this.ctl.down ?? 0) > 0)) return { key: '…', text: `Too fast to alight: holding off until ${Math.round(ALIGHT_MAX * A.stall * 3.6)} km/h` };
      if (this.height < 15) return { key: '…', text: 'Wings level: she is settling onto the water' };
      if (C.over) return { key: body ? '↔' : 'E', text: body ? 'She will not stop before the float: arms out, and go round' : 'She will not stop before the float: open the throttle (E) and go round' };
      if (aided) return { key: '…', text: body ? 'Throttle closed: gliding down to alight. Arms out to go round again' : 'Throttle closed: gliding down to alight. E to go round again' };
      if (s.airspeed < 1.25 * A.stall) return { key: body ? '↔' : 'E', text: 'Slow, and the throttle is closed: she will sink. Open it, or come down to alight' };
      return null;
    }
    if (C.close) return { key: body ? '↓' : 'Q', text: body ? 'Dip and stay down to close the throttle: she will glide in from here' : 'Close the throttle now (hold Q): she will glide in from here' };
    if (C.wide) return { key: '↔', text: body ? 'Not lined up to alight: lean to turn out to sea, then come back in toward the float' : 'Not lined up to alight: turn out to sea, then come back in toward the float' };
    // off the water and clear of it at full power, not racing: cruise power is quieter, turns in half the room and comes down sooner
    if (P.notch === 3 && !this.cruised && !this.racing && this.airT > 8 && this.height > 28) return { key: body ? '↓' : 'Q', text: body ? 'Dip your knees once for cruise power: she turns in half the room' : 'Ease the throttle to about a third (Q) for cruise: she turns in half the room' };
    if (C.over && this.height < 60) return { key: '…', text: 'Too close to alight this time: fly on and come round again' };
    if (C.away) return { key: '↔', text: body ? 'A long way out. Lean to turn back for the float' : 'A long way out. Turn back for the float' };
    return null;
  }

  /** A mark to steer by: in the air, where to bring her to rest (off the bay's mouth, a short taxi
   *  from the float); on the water a long way out, the float itself. */
  homeMark(): { x: number; y: number; z: number; label: string } | null {
    const b = this.berth, s = this.s;
    const km = (d: number): string => (d >= 1000 ? (d / 1000).toFixed(1) + ' km' : Math.round(d / 10) * 10 + ' m');
    if (s.mode === 'air') {
      if (this.racing || this.yieldMark) return null;
      // low over the water and too fast to alight (a low pass, a skim): nobody is looking for the way home, and behind her
      // the mark's label lay on her own wake in the chase view (18's request of 2026-12-22 16:30, 09's finding)
      if (this.height < 12 && s.airspeed > ALIGHT_MAX * this.A.stall) return null;
      const d = Math.hypot(s.x - ALIGHT_AT.x, s.z - ALIGHT_AT.z);
      return d < 120 ? null : { x: ALIGHT_AT.x, y: 2, z: ALIGHT_AT.z, label: 'alight here · ' + km(d) };
    }
    const d = Math.hypot(s.x - b.x, s.z - b.z);
    if (d < 160) return null;
    return { x: b.x, y: 3, z: b.z, label: 'the float · ' + km(d) };
  }

  /** for the playtest harness, the session and the sound (06 reads this and the bus, and nothing else: see docs/arcade/04-seaplanes.md, "What the sound can read") */
  telemetry(): Record<string, unknown> {
    const s = this.s, P = this.pilot, C = this.cue;
    return {
      mode: s.mode, phase: this.phase, height: this.height, kmh: (s.mode === 'air' ? s.airspeed : s.v) * 3.6, vs: s.vs, chi: s.chi, phi: s.phi, gamma: s.gamma,
      lever: P.lever, notch: P.notch >= 0 ? P.notch : notchOf(P.lever, this.notches), engine: s.engine, starting: s.startT > 0, power: s.power,
      // the PROPELLER's speed, rev/min (what is drawn), and the crankshaft's (the S.6B is geared: 3,200 to the propeller's 1,770)
      rpm: Math.round(this.a.propRpm * this.rev), engineRpm: Math.round((ENGINES[this.id]?.engineRpm ?? this.a.propRpm) * this.rev), rev: this.rev,
      // for the sound: how hard she is pulling, whether the floats are planing, the spray they throw, the water's hold on her, and the air she feels
      load: this.load(), planing: this.planing(), spray: this.sprayAmount(), waterDrag: s.mode === 'water' ? clamp(s.waterDrag / this.a.thrustStatic, 0, 1) : 0, air: this.air(),
      stallKmh: this.A.stall * 3.6, wreck: this.wreck > 0, stats: this.stats, g: s.loadFactor, assist: this.assist, view: VIEWS[this.view], stalled: s.stalled,
      // where she would stop if the throttle were closed now (in the air), how far the resting place is, how much room she needs to turn back, and what the cue says
      stopM: Math.round(C.stopM), touchM: Math.round(C.touchM), toStop: Math.round(C.toStop), room: Math.round(C.room), cue: C.close ? 'close' : C.over ? 'over' : C.away ? 'back' : C.wide ? 'wide' : '',
    };
  }

  wakeScale(): number {
    const s = this.s;
    return s.mode === 'water' && this.wreck <= 0 ? 0.2 + 0.45 * clamp(s.v / 18, 0, 1) * clamp(s.waterLoad / this.A.W + 0.25, 0, 1) : 0;
  }

  canLeave(): { ok: boolean; why?: string } {
    const s = this.s;
    if (this.wreck > 0 || s.mode === 'air') return { ok: false };
    if (this.phase === 'casting') return { ok: false, why: 'Casting off' };
    return s.v < 2.5 ? { ok: true } : { ok: false, why: 'Close the throttle and let her stop' };
  }

  help(name: string): { title: string; lines: { move: string; does: string }[] } {
    const full = this.assist === 'full';
    return { title: 'Your body, flying the ' + name, lines: [
      { move: 'Spread both arms', does: 'More power, a notch at a time while you hold them out: taxi, cruise, full. Drop them and it stays.' },
      { move: 'Dip your knees', does: 'One notch less. Stay down a moment and the throttle closes.' },
      { move: 'Lean sideways', does: 'On the water it steers. In the air it banks, and she turns.' },
      { move: 'Lean back', does: full ? 'Climbs. She lifts off by herself at flying speed. Lean forward to come down.' : 'Stick back: lifts her off the water, then climbs. Lean forward to come down.' },
      { move: 'Stand straight', does: 'Wings level, level flight. With the throttle closed she glides down and settles on the water by herself.' },
      { move: 'Flying is a rest', does: 'It counts no active minutes. Look at the bay.' },
      { move: 'Keys', does: 'E / Q throttle · Shift full power · W climb · S descend · A / D turn · C view · R back to the mooring' },
      { move: name, does: this.spec.line ?? '' },
    ] };
  }
}
