// Flight — the three Schneider Trophy seaplanes as physical aircraft. Pure numbers, unit-tested.
//
// Each aircraft is its own set of measured or derived quantities; nothing is shared "arcade"
// performance. Every figure is marked:
//   [H]  historical — a published dimension, weight, power, speed or pilot's account
//   [D]  derived here from [H] figures by ordinary aircraft performance relations
//   [E]  an engineering estimate where no figure was found
// The full record, with the source of every [H] and the reasoning of every [E], is ./figures.ts
// (and docs/arcade/04-seaplanes.md prints it). The sources were read on 2026-12-06; where this file
// and figures.ts disagree, a test fails (test/arcade/seaplane/figures.ts).
//
// Model. In the air: a point mass in wind axes with a lift curve that stalls, a parabolic drag
// polar, a fixed-pitch propeller (thrust limited at low speed, power-limited at high speed), bank
// dynamics with each aircraft's roll rate, engine torque at low speed, and wind. On the water:
// the floats carry whatever weight the wing does not, water resistance follows the classic hump
// (peaking before the hull is on the step), the rudder steers, torque swings the nose, and the
// aircraft unsticks when the wing can carry it. Touchdowns are judged by sink rate and attitude.
//
// Frame: heading χ with forward f = (sin χ, cos χ); a turn to the right of the screen DEcreases χ.
// Bank φ > 0 = right wing down. γ = climb angle. α = angle of attack.

const RHO = 1.225;
const G0 = 9.81;
const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);
const sstep = (a: number, b: number, x: number): number => { const t = clamp((x - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
const DEG = Math.PI / 180;
export const WINDMILL = 0.08;
export const HP = 745.7;

export interface Airframe {
  id: string;
  name: string;
  year: number;
  /** take-off mass, kg [H] */
  massKg: number;
  /** wing area m², span m [H] */
  wingArea: number;
  span: number;
  /** shaft power W [H] and propeller efficiency at speed [H for the S.6B, else E] */
  powerW: number;
  propEff: number;
  /** propeller radius, m [H: the published diameter. The models' own propellers are drawn a little differently: see figures.ts] */
  propRadius: number;
  /** static thrust, N [D/E]: actuator-disc ideal for the disc area, times a factor for a coarse fixed-pitch propeller */
  thrustStatic: number;
  /** zero-lift drag coefficient on wing area [D: fitted so the measured top speed is reached at the published power] */
  cd0: number;
  /** Oswald efficiency [E] and maximum lift coefficient, no flaps [H for the S.6B's family, else E] */
  oswald: number;
  clMax: number;
  /** maximum roll rate, rad/s, at rollRef m/s [E] */
  rollRate: number;
  rollRef: number;
  /** engine torque felt at low speed and high power: 0 none (contra-rotating) .. 1 violent [H: pilots' accounts] */
  torque: number;
  /** water: the speed of greatest resistance, m/s [H for the S.6B's family, else E]; that resistance as a share of
   *  the load on the floats [H for the S.6B's family, else E]; and the share when planing [E] */
  humpV: number;
  humpRatio: number;
  planeRatio: number;
  /** the measured speed this parameter set is checked against in the tests */
  record: { topKmh: number; note: string };
  /** propeller revolutions a minute at full power [H or D] */
  propRpm: number;
}

function airframe(a: Omit<Airframe, 'thrustStatic'> & { staticFactor: number }): Airframe {
  const disc = Math.PI * a.propRadius * a.propRadius;
  const ideal = Math.cbrt(2 * RHO * disc * a.powerW * a.powerW);
  return { ...a, thrustStatic: ideal * a.staticFactor };
}

// Macchi M.33. Weights and wing from Weyl's 1932 tabulation (NACA TM 712) and Le Fana 1978; the
// span from the general arrangement drawing in Flight, 8 Oct 1925. Her two second-hand Curtiss
// D-12s never gave their rating: published figures run from 400 to 507 hp and no 1925 measurement
// exists, so the middle published value (450 hp) is used. The speed she is fitted to is the one
// she showed: about 320 km/h in Italian trials. The 350 km/h in most summaries was a design figure
// that was never demonstrated; she raced at 271 km/h, eased for her engine and her wing.
export const M33 = airframe({
  id: 'm33', name: 'Macchi M.33', year: 1925,
  massKg: 1255, wingArea: 15, span: 9.74,
  powerW: 450 * HP, propEff: 0.75, propRadius: 1.14, staticFactor: 0.5,
  cd0: 0.0372, oswald: 0.78, clMax: 1.4,
  rollRate: 1.2, rollRef: 60, torque: 0.2,
  humpV: 12.6, humpRatio: 0.2, planeRatio: 0.12,
  record: { topKmh: 320, note: 'About 320 km/h reached in trials in Italy (the 350 km/h often quoted was the design figure). Third in the 1925 Schneider Trophy at 271.08 km/h, not at full throttle' },
  propRpm: 2200,
});

// Supermarine S.6B. Supermarine's own particulars of 2 Oct 1931 (Flight; NACA Aircraft Circular
// 154): 5,995 lb in race trim, 145 sq ft, 30 ft span, 9 ft 1.5 in airscrew. The Rolls-Royce R gave
// 2,350 bhp for an hour on the bench on 12 Aug 1931. With that engine S1596 averaged 379.05 mph
// (610 km/h) over three kilometres on the afternoon of the race: the speed she is fitted to. The
// 407.5 mph record of 29 Sep used a sprint engine of about 2,530 hp and is not this aircraft's trim.
// Propeller efficiency 0.78 and the hump (a quarter of the weight at 34 km/h) are the S.6's, from
// Weyl; maximum lift 1.37 is the S.5's, measured in flight.
export const S6B = airframe({
  id: 's6b', name: 'Supermarine S.6B', year: 1931,
  massKg: 2720, wingArea: 13.5, span: 9.14,
  powerW: 2350 * HP, propEff: 0.78, propRadius: 1.39, staticFactor: 0.38,
  cd0: 0.0332, oswald: 0.8, clMax: 1.37,
  rollRate: 1.05, rollRef: 110, torque: 0.65, // one fixed-pitch propeller on 2,350 hp: "swung violently to port, even with full starboard rudder"
  humpV: 9.4, humpRatio: 0.23, planeRatio: 0.13,
  record: { topKmh: 610, note: '379.05 mph (610 km/h) over 3 km, S1596, race engine, 13 Sep 1931. Won the Trophy that day at 340.08 mph (547.3 km/h) round the course. The 407.5 mph (655.8 km/h) record of 29 Sep 1931 used a sprint engine' },
  propRpm: 1770,
});

// Macchi-Castoldi M.C.72. 2,907 kg loaded, 15 m2, 9.48 m (Munson; the Italian Air Force, which
// owns the survivor). Fiat's own engineer (Bona, NACA TM 944) says the engine of the record was
// "capable of 3,000 horsepower at 3,300 revolutions per minute but not used to full capacity":
// 3,000 hp is used, and the drag is fitted to the 709.209 km/h of 23 Oct 1934 at that power. The
// only published propeller diameter is 8.5 ft (2.59 m). Nothing is published about her on the
// water: her hump and lift are estimates from the British racers.
export const MC72 = airframe({
  id: 'mc72', name: 'Macchi-Castoldi M.C.72', year: 1934,
  massKg: 2907, wingArea: 15, span: 9.48,
  powerW: 3000 * HP, propEff: 0.84, propRadius: 1.295, staticFactor: 0.38,
  cd0: 0.0263, oswald: 0.8, clMax: 1.35,
  rollRate: 1.05, rollRef: 115, torque: 0, // contra-rotating propellers: "the compensation for the reaction and gyroscopic couples"
  humpV: 10, humpRatio: 0.23, planeRatio: 0.13,
  record: { topKmh: 709, note: '709.209 km/h, 23 Oct 1934, Francesco Agello (FAI file 4497): still the record for piston seaplanes' },
  propRpm: 1950,
});

export const AIRFRAMES: Record<string, Airframe> = { m33: M33, s6b: S6B, mc72: MC72 };

// ------------------------------------------------------------------ derived quantities

export function aero(a: Airframe) {
  const AR = (a.span * a.span) / a.wingArea;
  const clAlpha = (2 * Math.PI * AR) / (AR + 2);
  const k = 1 / (Math.PI * a.oswald * AR);
  const alphaStall = a.clMax / clAlpha;
  const W = a.massKg * G0;
  const stall = Math.sqrt((2 * W) / (RHO * a.wingArea * a.clMax));
  return { AR, clAlpha, k, alphaStall, W, stall };
}

/** lift coefficient against angle of attack (measured from zero lift), with a stall */
export function liftCoef(a: Airframe, alpha: number): number {
  const { clAlpha, alphaStall } = aero(a);
  if (alpha <= alphaStall) return clAlpha * alpha;
  // past the stall the wing lets go: lift falls away over the next few degrees
  return a.clMax * Math.max(0.55, 1 - 2.2 * (alpha - alphaStall));
}

export function thrust(a: Airframe, airspeed: number, power: number): number {
  const p = clamp(power, 0, 1);
  const v = Math.max(airspeed, 1);
  // a fixed-pitch propeller pitched for top speed: thrust-limited when slow, power-limited when fast
  const drive = Math.min(a.thrustStatic * Math.pow(p, 2 / 3), (a.propEff * a.powerW * p) / v);
  // throttle closed at speed: the airflow drives the propeller and it brakes the aircraft. [E] about
  // 0.08 of the dynamic pressure on the disc (blade area of a two-blader, broadside), fading out by
  // a quarter throttle. On these aircraft that is as much drag again as the whole airframe.
  const brake = WINDMILL * (1 - clamp(p / 0.25, 0, 1)) * 0.5 * RHO * v * v * Math.PI * a.propRadius * a.propRadius;
  return drive - brake;
}

/** on the water: the turn rate, rad/s, that full rudder gives (water rudders when slow, the air rudder as speed builds) */
export function rudderAuthority(v: number, va: number): number {
  return 0.55 / (1 + v / 14) + 0.25 * sstep(8, 40, va);
}

/** on the water: the rate, rad/s, at which engine torque swings the nose to the left (gone once there is airflow over the fin) */
export function swingRate(a: Airframe, power: number, va: number): number {
  return a.torque * 0.42 * clamp((power - 0.25) / 0.75, 0, 1) * Math.exp(-va / 26);
}

// ------------------------------------------------------------------ state

export interface FlightControls {
  /** -1..1, + = nose up */
  pitch: number;
  /** -1..1 target bank as a share of MAX_BANK, + = right wing down */
  roll: number;
  /** -1..1, + = right rudder */
  yaw: number;
  /** 0..1 throttle lever */
  throttle: number;
  /** how many g the back-pressure a pilot adds in a turn may reach (default 1.6) */
  turnG?: number;
  /** (assist() says, for whoever words a cue) how far a let-down onto open water is being asked for, 0..1: 0 while she
   *  is held off or nothing is asked; 1 when the water itself is the height she is let down to */
  down?: number;
}

export interface FlightState {
  mode: 'water' | 'air';
  x: number; y: number; z: number;
  /** airspeed (air) / speed through the water (water), m/s */
  v: number;
  chi: number; gamma: number; phi: number; alpha: number;
  p: number;
  /** engine: running, and the power actually delivered 0..1 */
  engine: boolean;
  power: number;
  startT: number;
  /** read-outs */
  lift: number; drag: number; thr: number; loadFactor: number; stalled: boolean;
  airspeed: number; groundSpeed: number; vs: number;
  pitchAttitude: number;
  waterLoad: number; waterDrag: number;
  /** events raised by the last step (cleared by the caller) */
  events: string[];
  distance: number;
  airTime: number;
}

export function flightState(x = 0, z = 0, chi = 0, y = 0): FlightState {
  return {
    mode: 'water', x, y, z, v: 0, chi, gamma: 0, phi: 0, alpha: 3 * DEG, p: 0, engine: false, power: 0, startT: 0,
    lift: 0, drag: 0, thr: 0, loadFactor: 0, stalled: false, airspeed: 0, groundSpeed: 0, vs: 0, pitchAttitude: 3 * DEG,
    waterLoad: 0, waterDrag: 0, events: [], distance: 0, airTime: 0,
  };
}

export interface FlightEnv {
  /** wind the air moves with, m/s, world x / z */
  wind: { x: number; z: number };
  /** water surface height and ground height under the aircraft */
  waterH: number;
  groundH: number;
  /** floats: how far the float keels sit below the aircraft's reference point when afloat */
  floatDrop: number;
}

// idle: about 4 % of static thrust [E], less than the floats' resistance at rest, so closed throttle
// lets her stop on the water; a touch of throttle taxis her
export const IDLE = 0.008;
/** the bank a full roll command asks for (`FlightControls.roll` is a share of this) */
export const MAX_BANK = 75 * DEG;
/** how much angle of attack full stick adds on the water */
export const STICK_WATER = 9.5 * DEG;

/** the engine alone: a starter, then power follows the lever with the lag of a big supercharged engine
 *  (also used while the aircraft is being handled at her mooring and the rest of the physics is not running) */
export function engineStep(s: FlightState, throttle: number, dt: number): void {
  if (!s.engine && throttle > 0.02 && s.startT <= 0) { s.startT = 2.2; s.events.push('starter'); }
  if (s.startT > 0) { s.startT -= dt; if (s.startT <= 0) { s.engine = true; s.events.push('engine-on'); } }
  const want = s.engine ? IDLE + (1 - IDLE) * clamp(throttle, 0, 1) : 0;
  s.power += (want - s.power) * (1 - Math.exp(-dt / (want > s.power ? 1.1 : 0.7)));
}

export function flightStep(a: Airframe, s: FlightState, c: FlightControls, env: FlightEnv, dt: number): void {
  const A = aero(a);
  const m = a.massKg;
  engineStep(s, c.throttle, dt);

  const fx = Math.sin(s.chi), fz = Math.cos(s.chi);
  const headwind = -(env.wind.x * fx + env.wind.z * fz);
  const rx = -Math.cos(s.chi), rz = Math.sin(s.chi);
  const crossFromRight = -(env.wind.x * rx + env.wind.z * rz); // + = wind coming from the right

  if (s.mode === 'water') {
    // ============================================================ on the water
    const va = Math.max(0, s.v + headwind); // air over the wing
    const q = 0.5 * RHO * va * va;
    // attitude on the water: nose-up through the hump, then on the step; the stick adds or takes off a few degrees
    const hump = a.humpV;
    const trim = (3 + 5.5 * Math.exp(-(((s.v - hump) / (0.45 * hump)) ** 2))) * DEG;
    // on the step the stick can bring the heels of the floats down a long way (STICK_WATER): with it
    // held back she unsticks at about 1.15 times her stalling speed, "in the neighbourhood of
    // 200 km/h" for the racers [H: Weyl, NACA TM 712]
    const alphaW = clamp(trim + c.pitch * STICK_WATER, 0, A.alphaStall * 0.97);
    s.alpha += (alphaW - s.alpha) * (1 - Math.exp(-dt / 0.3));
    const cl = liftCoef(a, s.alpha);
    const L = q * a.wingArea * cl;
    const Dair = q * a.wingArea * (a.cd0 + A.k * cl * cl);
    const T = thrust(a, va, s.power);
    const load = Math.max(0, A.W - L);
    // water resistance per unit load: low at rest, the hump as the bow wave builds, then planing
    const ratio = 0.03 + (a.humpRatio - 0.03) * Math.exp(-(((s.v - hump) / (0.55 * hump)) ** 2)) + a.planeRatio * sstep(hump, 1.7 * hump, s.v) * (1 - Math.exp(-(((s.v - hump) / (0.55 * hump)) ** 2)));
    const R = load * ratio * Math.sign(s.v || 1) + 60 * s.v;
    s.v += ((T - Dair - R) / (m * 1.08)) * dt;
    if (s.v < 0) s.v = 0;
    // steering: water rudders bite when slow, the air rudder as speed builds; the nose weathercocks
    // into the wind; engine torque swings the nose to the left until there is airflow over the fin
    const rudder = c.yaw * rudderAuthority(s.v, va);
    const swing = swingRate(a, s.power, va);
    const cock = clamp(crossFromRight * 0.006, -0.05, 0.05) * Math.exp(-s.v / 20);
    const turnRight = rudder - swing + cock;
    s.chi -= turnRight * dt;
    // the wings stay near level on the water; torque and a hard turn lean her a little
    const phiW = clamp(c.roll * 4 * DEG - swing * 0.2 + turnRight * s.v * 0.004, -8 * DEG, 8 * DEG);
    s.phi += (phiW - s.phi) * (1 - Math.exp(-dt / 0.5));
    s.p = 0;
    s.gamma = 0;
    const f2x = Math.sin(s.chi), f2z = Math.cos(s.chi);
    s.x += f2x * s.v * dt; s.z += f2z * s.v * dt;
    s.y = env.waterH;
    s.distance += s.v * dt;
    s.lift = L; s.drag = Dair; s.thr = T; s.waterLoad = load; s.waterDrag = R;
    s.loadFactor = L / A.W; s.stalled = false;
    s.airspeed = va; s.groundSpeed = s.v; s.vs = 0;
    s.pitchAttitude = s.alpha;
    // unstick: the wing carries the aircraft and she is flying fast enough to keep doing so
    if (L >= A.W && va > A.stall * 1.03) {
      s.mode = 'air';
      s.v = va; // airspeed from here on
      s.gamma = 0.015;
      s.events.push('unstick');
    }
    return;
  }

  // ================================================================ in the air
  const V = Math.max(s.v, 5);
  const q = 0.5 * RHO * V * V;
  // trim: stick neutral holds one g wings-level at this speed (and, as a pilot does, a little more
  // back-pressure in a turn, up to turnG); the stick adds or removes angle of attack
  const clTrim = (A.W / (q * a.wingArea)) * Math.min(1 / Math.max(Math.cos(s.phi), 0.3), c.turnG ?? 1.6) * Math.cos(clamp(s.gamma, -1, 1));
  // (a pilot carrying a turn does not pull the wing through its stall: that takes the stick)
  const aTrim = Math.min(clTrim / A.clAlpha, 0.93 * A.alphaStall);
  const aCmd = clamp(aTrim + c.pitch * (c.pitch > 0 ? 7 : 5) * DEG, -3 * DEG, A.alphaStall + 5 * DEG);
  s.alpha += (aCmd - s.alpha) * (1 - Math.exp(-dt / 0.22));
  const cl = liftCoef(a, s.alpha);
  s.stalled = s.alpha > A.alphaStall;
  const cd = a.cd0 + A.k * cl * cl + (s.stalled ? 0.9 * (s.alpha - A.alphaStall) + 0.02 : 0);
  const L = q * a.wingArea * cl;
  const D = q * a.wingArea * cd;
  const T = thrust(a, V, s.power);

  // roll: toward the bank asked for, at the aircraft's own rate (ailerons do less when slow)
  const pMax = a.rollRate * clamp(V / a.rollRef, 0.25, 1.15);
  let pCmd = clamp((clamp(c.roll, -1, 1) * MAX_BANK - s.phi) * 2.6, -pMax, pMax);
  // torque at low speed and high power rolls her left; a stalled wing drops
  pCmd -= a.torque * 0.5 * clamp((s.power - 0.3) / 0.7, 0, 1) * clamp(1 - V / (1.6 * A.stall), 0, 1);
  if (s.stalled) pCmd += (s.phi >= 0 ? 1 : -1) * 0.9;
  s.p += (pCmd - s.p) * (1 - Math.exp(-dt / 0.22));
  s.phi = clamp(s.phi + s.p * dt, -1.45, 1.45);

  const sg = Math.sin(s.gamma), cg = Math.cos(s.gamma);
  s.v += ((T * Math.cos(s.alpha) - D) / m - G0 * sg) * dt;
  s.gamma += ((L * Math.cos(s.phi) + T * Math.sin(s.alpha) - A.W * cg) / (m * V)) * dt;
  s.gamma = clamp(s.gamma, -1.35, 1.35);
  const turnRight = (L * Math.sin(s.phi)) / (m * V * Math.max(cg, 0.2)) + c.yaw * 0.12 * clamp(V / a.rollRef, 0.2, 1);
  s.chi -= turnRight * dt;

  const f2x = Math.sin(s.chi), f2z = Math.cos(s.chi);
  const vx = f2x * cg * s.v + env.wind.x, vz = f2z * cg * s.v + env.wind.z, vy = s.v * sg;
  s.x += vx * dt; s.z += vz * dt; s.y += vy * dt;
  s.distance += Math.hypot(vx, vz) * dt;
  s.airTime += dt;
  s.lift = L; s.drag = D; s.thr = T; s.loadFactor = L / A.W; s.waterLoad = 0; s.waterDrag = 0;
  s.airspeed = s.v; s.groundSpeed = Math.hypot(vx, vz); s.vs = vy;
  s.pitchAttitude = s.gamma + s.alpha;

  // ---- the surface
  if (s.y <= env.groundH + env.floatDrop + 0.2 && env.groundH > env.waterH - 0.3) {
    s.events.push('crash-land');
    return;
  }
  if (s.y <= env.waterH && vy <= 0) {
    const sink = -vy;
    const bad = sink > 6 || Math.abs(s.phi) > 35 * DEG || s.pitchAttitude < -6 * DEG || s.v > 2.4 * A.stall;
    if (bad) { s.events.push('crash-water'); return; }
    const hard = sink > 2.6 || Math.abs(s.phi) > 12 * DEG || s.pitchAttitude < -1.5 * DEG || s.v > 1.7 * A.stall;
    s.events.push(hard ? 'touchdown-hard' : 'touchdown');
    s.mode = 'water';
    s.y = env.waterH;
    // the speed through the water is the ground speed along the heading; a hard arrival costs a lot of it
    s.v = Math.max(0, f2x * vx + f2z * vz) * (hard ? 0.55 : 0.92);
    s.gamma = 0;
    s.p = 0;
  }
}

// ------------------------------------------------------------------ the flying aid
//
// The flight-playground demo these aircraft come from flies by attitude: the stick asks for a bank
// and a climb, and letting go levels the aircraft. That handling is kept, but through the physical
// aircraft above: the aid moves the controls a pilot would (bank toward the angle asked for, hold
// the climb angle asked for, carry the turn), and the aircraft still has its own speed, power,
// weight and wing. The aid never adds performance: it only decides what is asked of the airframe.
//
// A body cannot hold a stick still, lets a lean run on, and reacts a quarter of a second late, so
// how much the aid does is a LEVEL (the game's three: full, standard, expert):
//
//                          full                       standard                expert
//   take-off run           meets 70 % of the swing    meets 35 %              nothing: the lean is the rudder
//   lift-off               she flies herself off      lean back to lift off   lean back to lift off
//                          at flying speed
//   after lift-off         climbs to 35 m by herself  climbs clear (5 m)      nothing
//   bank at full lean      60°, gentle near centre    60°                     72° (3.2 g)
//   bank at low speed      no steeper than the speed in hand carries level (15 % margin; expert 5 %)
//   wing                   never past 95 % of its lift                        can be stalled
//   leaning forward        not below 12 m with        the hold-off and        nothing
//   too long               the power on               flare below
//   throttle closed,       a glide at 1.35 × the stalling speed               nothing
//   stick left alone
//   hold-off, flare,       yes: too fast to alight, she is held a few         nothing: fly her on
//   settling               metres up; the last metres are let down gently
//
// What each rule is for:
//   climb-out  just off the water with power on, it holds a climb (waves would catch the floats)
//   hold-off   above alighting speed it holds her a few metres off the water until the speed is gone
//   flare      near the water it eases the sink to an alighting rate
//   margin     it never asks the wing for more than 95 % of its maximum lift, eases a climb off as the
//              speed falls toward the stall, and banks no steeper than the speed in hand can carry
//   settling   throttle closed near the water and no climb asked for: she is let down at the alighting rate
//   floor      (full) a lean forward that runs on levels out at 12 m instead of meeting the sea
//   glide      (full, standard) with the throttle closed she is set up at a safe gliding speed, so
//              closing the throttle at any height ends in an alighting, not a stall

export type AssistLevel = 'full' | 'standard' | 'expert';

export interface PilotStick {
  /** -1..1, + = to the right of the screen */
  x: number;
  /** -1..1, + = climb (stick back) */
  y: number;
  /** 0..1 throttle lever */
  lever: number;
}

interface AidRules {
  /** bank at full stick, and the shape of the stick near centre (1 = straight line) */
  bank: number; expo: number;
  /** the g a carried turn may reach */
  turnG: number;
  /** share of the level-turn load the speed in hand is trusted for */
  speed: number;
  /** share of the stalling angle the wing may be asked for */
  alpha: number;
  /** share of the torque swing met on the take-off run */
  run: number;
  /** lifts off by herself at flying speed */
  rotate: boolean;
  /** with power on and no descent asked for, she climbs to this height, m */
  climbTo: number;
  /** with power on she is not let below this height, m (0 = no floor) */
  floor: number;
  /** throttle closed and the stick left alone: a glide at a safe speed */
  glide: boolean;
  /** hold-off, flare and settling near the water */
  alight: boolean;
}

export const AID: Record<AssistLevel, AidRules> = {
  full: { bank: 60 * DEG, expo: 1.5, turnG: 3, speed: 0.85, alpha: 0.95, run: 0.7, rotate: true, climbTo: 35, floor: 12, glide: true, alight: true },
  standard: { bank: 60 * DEG, expo: 1, turnG: 3, speed: 0.85, alpha: 0.95, run: 0.35, rotate: false, climbTo: 5, floor: 0, glide: true, alight: true },
  expert: { bank: 72 * DEG, expo: 1, turnG: 3.6, speed: 0.95, alpha: 1.03, run: 0, rotate: false, climbTo: 0, floor: 0, glide: false, alight: false },
};

/** the bank a full stick asks for at the standard level (kept for the tests and the read-outs) */
export const BANK_FULL = 60 * DEG;
export const CLIMB_FULL = 20 * DEG;
export const DIVE_FULL = 15 * DEG;
/** the aid lets her onto the water below this multiple of the stalling speed (a firm arrival is anything over 1.7) */
export const ALIGHT_MAX = 1.5;
/** the gliding speed the aid sets up with the throttle closed, as a multiple of the stalling speed */
export const GLIDE_AT = 1.35;
/** flying speed on the water, as a multiple of the stalling speed: from here the stick held back lifts her off (at about 1.15) */
export const ROTATE_AT = 1.1;
/** with power on, below this multiple of the stalling speed the aid gives up height for speed */
export const SLOW_AT = 1.25;
const HOLD_OFF = 3.5;
const ROUND_G = 0.6;
/** Onto open water at speed, when it is asked for (2026-12-25; see assist()). She is let down to a SINK at the water,
 *  m/s, not to an angle: the sink allowed is this at the water and grows by one over SKIM_ROUND_S for each metre she is
 *  up, so she arrives along the surface whatever her speed (0.8 degrees, which is the flare's, is 0.7 m/s at 180 km/h
 *  and 1.7 at 440). Flown by 18 on 2026-12-22 in all three aircraft, both presets, at 1.6 to 2.5 times the stall and
 *  leans of 0.2 to 1.0: every touch at 0.33 to 0.53 m/s, no damage (docs/arcade/18-flight.md, "A body and the old keys") */
export const SKIM_SINK = 0.4;
export const SKIM_ROUND_S = 4;
/** ...and the seconds grow with her speed above this, m/s, up to twice as many: a racer's path answers more slowly (she
 *  may be asked for no more than half a g), and let down in the M.33's four seconds from a fast descent begun high she
 *  arrived at one and a half to two metres a second (whole sorties by body, 2026-12-25: test/arcade/flight/bodyskim.ts) */
export const SKIM_ROUND_V = 55;
/** near the water her bank is kept to what leaves her wing and her floats dry (the M.33's tip floats are wet at 8.6
 *  degrees; a touch banked past 12 is a hard one and past 35 a wreck, by 04's own alighting rule and by the skim's):
 *  this much at the water, rad, and this much more for each metre she is up. Only where a let-down can bring her to the
 *  water at all: over open water, in the rigid aircraft, at the two aided levels */
export const SKIM_BANK = 8 * DEG;
export const SKIM_BANK_PER_M = 9 * DEG;
/** the stick forward of this asks for the water (standard level); the climb-out then acts only while it is not */
export const SKIM_LEAN = 0.05;
/** the fullest level keeps its floor for a newcomer: there the floor is brought down by the lean, from its full height
 *  at the first of these to the water at the second. A lean of a third is a slouch or a tracker's wander and changes
 *  nothing; a lean of two thirds is meant */
export const SKIM_MEANT: readonly [number, number] = [0.35, 0.65];
const FLARE_REF = 40;
const PATH_TAU = 1.5;

export function assist(a: Airframe, s: FlightState, stick: PilotStick, height: number, out: FlightControls, level: AssistLevel = 'standard', openWater = 0): FlightControls {
  const A = aero(a), K = AID[level];
  const x = clamp(stick.x, -1, 1), y = clamp(stick.y, -1, 1);
  out.throttle = clamp(stick.lever, 0, 1);
  out.down = 0;
  if (s.mode === 'water') {
    out.pitch = y; out.roll = x * 0.5; out.turnG = 1.6;
    // the take-off run: part of the swing is met for her; the rest is the player's to hold with a lean
    out.yaw = clamp(x + (K.run * swingRate(a, s.power, s.airspeed)) / Math.max(rudderAuthority(s.v, s.airspeed), 0.05), -1, 1);
    // flying speed with the power on: she is eased off the water
    if (K.rotate && s.power > 0.55 && s.airspeed > ROTATE_AT * A.stall) out.pitch = Math.max(out.pitch, 0.8);
    return out;
  }
  const V = Math.max(s.v, 5), fast = V / A.stall;
  // bank: no steeper than the speed in hand can carry in a level turn (with a margin)
  const nHave = K.speed * fast * fast;
  let bankMax = nHave > 1.02 ? Math.acos(1 / nHave) : 0.2;
  // (low over open water, where she can now be let down onto it: no steeper than leaves her wing and floats dry)
  if (openWater > 0.5 && K.alight) bankMax = Math.min(bankMax, SKIM_BANK + SKIM_BANK_PER_M * Math.max(height, 0));
  const xs = Math.sign(x) * Math.pow(Math.abs(x), K.expo);
  out.roll = clamp(xs * K.bank, -bankMax, bankMax) / MAX_BANK;
  out.yaw = 0;
  out.turnG = K.turnG;
  const closed = out.throttle < 0.15;
  // climb: eased off as the speed falls toward the stall, so a held climb settles at what she can sustain
  let want = y >= 0 ? y * CLIMB_FULL * sstep(1.12, 1.4, fast) : y * DIVE_FULL;
  // throttle closed and the stick left alone: nose down to a safe gliding speed, and hold it
  if (K.glide && closed && Math.abs(y) < 0.2 && height > 12) want = clamp(-7 * DEG + 40 * DEG * (fast - GLIDE_AT), -14 * DEG, -1.5 * DEG);
  // not enough power to hold this height (the taxi notch, in the air): she is let down rather than
  // slowed, so that a low throttle is a descent at a safe speed and never a mush toward the stall
  else if (K.glide && !closed && y > -0.2 && fast < SLOW_AT) want = Math.min(want, -30 * DEG * (SLOW_AT - fast));
  // the steepest descent from which she can still be rounded out, pulling ROUND_G extra, by height h0;
  // while that limit is what holds her, the pull itself is fed forward (so she follows the curve)
  const round = (h0: number): number => Math.sqrt(2 * G0 * ROUND_G * Math.max(height - h0, 0)) / V;
  let pull = 0;
  // Open water, asked for (2026-12-25). `openWater` is the flight layer's share of open water under and ahead of her
  // (flyer.clear: deep enough to be in, nothing solid in it), passed for the rigid aircraft only. 04's point mass passes
  // nothing and is held off exactly as before: it has no skim, and let down fast it is a hard arrival. `down` is how far
  // the water is meant, 0..1: at the standard level any lean forward; at the fullest, the lean brings the floor down.
  // Nothing here is a speed limit and nothing asks her to slow down: at any speed a lean forward is a let-down to the
  // surface. She is still caught: the lean alone never puts her in steeper than SKIM_SINK (the sea may still be rough)
  const open = openWater > 0.5 && K.alight;
  const down = !open ? 0 : K.floor > 0 ? sstep(SKIM_MEANT[0], SKIM_MEANT[1], -y) : y < -SKIM_LEAN ? 1 : 0;
  if (K.climbTo > 0 && height < K.climbTo && out.throttle > 0.5 && y > (open && K.floor <= 0 ? -SKIM_LEAN : -0.15)) {
    // climb-out: power on, no descent asked for (over open water at the standard level a lean of a twentieth is a
    // descent asked for: at 0.15 an unsteady lean of 0.2 to 0.3 was climbed back up and never let her touch)
    want = Math.max(want, Math.min(5 * DEG, (K.climbTo - height + 5) * 0.5 * DEG));
  } else if (K.floor > 0 && !closed && want < 0 && down <= 0) {
    // floor: with the power on, a descent levels out above the sea (to alight, close the throttle)
    const floor = height > K.floor ? -round(K.floor) : Math.min(((K.floor - height) * 0.35) / V, 4 * DEG);
    if (floor > want) { want = floor; pull = height > K.floor ? ROUND_G : 0; }
  } else if (down > 0 && (V > ALIGHT_MAX * A.stall || (K.floor > 0 && !closed))) {
    // the let-down: to the height the lean has brought the floor to (the water itself at the standard level, and at
    // the fullest with a lean that is meant), arriving at a sink and not at an angle; no pull is fed forward. Under
    // that height she is eased back up to it, as the floor does
    const h0 = K.floor * (1 - down);
    const T = SKIM_ROUND_S * clamp(V / SKIM_ROUND_V, 1, 2);
    const floor = height >= h0 ? -Math.asin(clamp((SKIM_SINK * down + (height - h0) / T) / V, 0, 0.9)) : Math.min(((h0 - height) * 0.35) / V, 4 * DEG);
    if (floor > want) want = floor;
    out.down = down;
  } else if (K.alight && V > ALIGHT_MAX * A.stall) {
    // hold-off: too fast to alight, she is held a few metres up until the speed comes off
    const floor = height > HOLD_OFF ? -round(HOLD_OFF) : Math.min((HOLD_OFF - height) * 0.35 / V, 4 * DEG);
    if (floor > want) { want = floor; pull = height > HOLD_OFF ? ROUND_G : 0; }
  } else if (K.alight) {
    // flare: the last metres are let down gently. How early it begins goes with her speed (a
    // quarter of a degree of descent for every metre of height at 40 m/s, less if she is faster),
    // so that a racer coming down at 65 m/s has the same seconds to round out in as the M.33
    const gentle = (0.8 + 0.25 * Math.min(1, FLARE_REF / V) * Math.max(height, 0)) * DEG, curve = 0.8 * DEG + round(0);
    const floor = -Math.min(gentle, curve);
    if (floor > want) { want = floor; pull = curve < gentle ? ROUND_G : 0; }
    // throttle closed near the water and no climb asked for: she is let down at the alighting rate
    else if (closed && height < 15 && y < 0.2) want = floor;
  }
  const q = 0.5 * RHO * V * V;
  const aTrim = ((A.W / (q * a.wingArea)) / A.clAlpha) * Math.min(1 / Math.max(Math.cos(s.phi), 0.3), out.turnG) * Math.cos(clamp(s.gamma, -1, 1));
  // no more than 1.5 g of manoeuvre from the stick, whatever the speed
  const lim = clamp((1.5 * aTrim) / (7 * DEG), 0.08, 1);
  // how hard the path is held: a heavily loaded wing answers the stick more slowly (her path
  // turns at lift over mass over speed), so the aid leads more, to keep her path's response under
  // about a second and a half
  const hold = Math.max(4, (2 * a.massKg) / (PATH_TAU * 7 * DEG * A.clAlpha * RHO * V * a.wingArea));
  let p = clamp((pull * aTrim) / (7 * DEG) + hold * (want - s.gamma), -lim, lim);
  // (when the wing is already asked for more than the margin allows, this eases the nose down: she unloads and gains speed)
  p = Math.min(p, (K.alpha * A.alphaStall - aTrim) / (7 * DEG));
  out.pitch = clamp(p, -1, 1);
  return out;
}

/** Where she would end up if the throttle were closed now and the stick left alone: a forward run
 *  of the same physics and the same aid (coarser steps), to the touchdown and on until she has all
 *  but stopped. For the "close the throttle now" cue and for the playtest policies: nothing is
 *  guessed, the aircraft itself is asked. Distances are along the ground from where she is. */
export function predictAlight(a: Airframe, from: FlightState, level: AssistLevel, env: FlightEnv, surface: number): { touchM: number; stopM: number; seconds: number; kmh: number; ok: boolean } {
  const s: FlightState = { ...from, events: [] };
  const c: FlightControls = { pitch: 0, roll: 0, yaw: 0, throttle: 0 };
  const stick: PilotStick = { x: 0, y: 0, lever: 0 };
  const e: FlightEnv = { wind: env.wind, waterH: env.waterH, groundH: -1e3, floatDrop: env.floatDrop };
  const dt = 1 / 40, d0 = s.distance;
  let t = 0, touchM = -1, kmh = 0, ok = true;
  while (t < 240) {
    assist(a, s, stick, s.y - surface, c, level === 'expert' ? 'standard' : level);
    flightStep(a, s, c, e, dt);
    t += dt;
    if (s.events.length) {
      for (const ev of s.events) {
        if (ev.startsWith('crash')) ok = false;
        if (ev.startsWith('touchdown') && touchM < 0) { touchM = s.distance - d0; kmh = s.v * 3.6; }
      }
      s.events.length = 0;
      if (!ok) break;
    }
    if (s.mode === 'water' && touchM >= 0 && s.v < 3) break;
  }
  return { touchM: touchM < 0 ? s.distance - d0 : touchM, stopM: s.distance - d0, seconds: t, kmh, ok: ok && touchM >= 0 };
}

/** quantities for the handover notes and the tests: computed, not asserted */
export function performance(a: Airframe) {
  const A = aero(a);
  // level top speed at full power: thrust = drag
  let v = 60;
  for (let i = 0; i < 4000; i++) {
    const q = 0.5 * RHO * v * v, cl = A.W / (q * a.wingArea);
    const D = q * a.wingArea * (a.cd0 + A.k * cl * cl);
    v += (thrust(a, v, 1) - D) * 0.0004;
  }
  return { stallKmh: A.stall * 3.6, topKmh: v * 3.6, wingLoading: a.massKg / a.wingArea, aspect: A.AR, staticThrustToWeight: a.thrustStatic / A.W };
}
