// The airborne aircraft as a rigid body (18 Flight). Pure numbers; tested in test/arcade/flight/.
//
// Why it exists. 04's airborne model (craft/seaplane/FlightPhysics.ts) is a point mass in wind
// axes: right for a body, which cannot hold a roll, but it has no attitude of its own (bank is
// held inside 83 degrees and the climb angle inside 77), so it cannot roll, loop or fly inverted,
// and its nose and its path are one direction. War Thunder's Mouse Aim is built on those being
// different: the aim, the nose and the flight path are three directions, and the aircraft comes
// round only as fast as its wing and its controls allow. This model gives the aircraft an attitude,
// angular momentum and control surfaces, and nothing else new: the airframes, their mass, wing,
// drag polar, power and propeller are 04's (AIRFRAMES, aero(), thrust()), so top speed, stalling
// speed and climb are the figures 04 fitted to the record.
//
// What it does NOT do: anything on the water. Afloat, on the step, the take-off run, unsticking and
// the judgement of a touchdown are 04's flightStep, unchanged (flyer.ts hands over to it).
//
// Frames: see vec.ts. Angle of attack α is measured from the zero-lift line, as 04 measures it, so
// the body's Z axis is the zero-lift line (the model is drawn 2 degrees nose-down of it, as 04 draws it).
//
// Every handling figure below is marked as 04 marks its own:
//   [H] historical   [D] derived from [H] by ordinary relations   [E] an engineering estimate
// None of them is a War Thunder constant: the research (DR-WT-04, DR-WT-05) found no published
// stability derivative, inertia, roll rate or control deflection for any of the three racers.

import { aero, thrust, type Airframe } from '../craft/seaplane/FlightPhysics';
import { type Quat, type V3, v3, quat, clamp, sstep, rot, unrot, qIntegrate, qFromHPB, hpbOf, DEG } from './vec';

const RHO = 1.225;
const G0 = 9.81;

/** how an aircraft answers her controls: the figures the point mass did not need */
export interface Handling {
  /** radii of gyration, m: roll (about the nose), pitch (about the wing), yaw (about the vertical) [E] */
  kRoll: number; kPitch: number; kYaw: number;
  /** roll damping, dihedral effect, roll due to yaw rate (per radian, non-dimensional rates) [E] */
  clp: number; clBeta: number; clr: number;
  /** pitch stiffness and damping [E] */
  cmAlpha: number; cmq: number;
  /** how far full elevator moves the trimmed angle of attack, up and down, rad [E] */
  elevUp: number; elevDown: number;
  /** weathercock stability, yaw damping, side force [E] */
  cnBeta: number; cnr: number; cyBeta: number;
  /** the sideslip full rudder holds, rad [E] */
  rudderBeta: number;
  /** adverse yaw from aileron [E] */
  cnDa: number;
  /** the speed, as a multiple of the stalling speed, above which the controls stiffen (their effect falls as 1/q) [E].
   *  Above it the load full back stick can ask for stays about the same, 1 + stiffAt squared: set so that it is
   *  some four tenths more than her structure is given for (damage.ts), as a pilot could overstress these aircraft */
  stiffAt: number;
  /** the thrust line above the centre of gravity, m: power pitches the nose down [E, from the general arrangement] */
  thrustArm: number;
  /** control surfaces: full travel per second [E] */
  surfaceRate: number;
  /** the wing above the keels' waterline, m (04's seats.ts: how high the model's origin rides) */
  wingUp: number;
}

// The M.33 is a flying boat with her engine on struts above the wing: a high thrust line (power
// pushes the nose down until the trim catches it), a light wing, and the quickest ailerons of the
// three. The two racers carry a third of their weight in floats two metres below the wing: heavy
// in roll, and their small surfaces are sized for 600 km/h, so they answer slowly when slow.
export const HANDLING: Record<string, Handling> = {
  m33: { kRoll: 1.3, kPitch: 1.55, kYaw: 1.95, clp: -0.45, clBeta: -0.08, clr: 0.09, cmAlpha: -0.85, cmq: -16, elevUp: 17 * DEG, elevDown: 12 * DEG, cnBeta: 0.095, cnr: -0.26, cyBeta: 0.7, rudderBeta: 13 * DEG, cnDa: -0.006, stiffAt: 3, thrustArm: 0.9, surfaceRate: 7, wingUp: 0.9 },
  s6b: { kRoll: 1.25, kPitch: 1.5, kYaw: 1.9, clp: -0.45, clBeta: -0.06, clr: 0.08, cmAlpha: -0.9, cmq: -18, elevUp: 17 * DEG, elevDown: 12 * DEG, cnBeta: 0.11, cnr: -0.28, cyBeta: 0.9, rudderBeta: 11 * DEG, cnDa: -0.004, stiffAt: 3.05, thrustArm: 0.3, surfaceRate: 7, wingUp: 1.3 },
  mc72: { kRoll: 1.25, kPitch: 1.6, kYaw: 2.0, clp: -0.45, clBeta: -0.06, clr: 0.08, cmAlpha: -0.9, cmq: -18, elevUp: 17 * DEG, elevDown: 12 * DEG, cnBeta: 0.11, cnr: -0.28, cyBeta: 0.9, rudderBeta: 11 * DEG, cnDa: -0.004, stiffAt: 3.05, thrustArm: 0.3, surfaceRate: 7, wingUp: 1.1 },
};

/** What a simulation preset changes about the air (modes.ts fills these; 1 and 1 and 1 is the aircraft as she is). */
export interface Tune {
  /** multiplies thrust */
  thrust: number;
  /** multiplies drag at zero lift, and drag due to lift */
  drag: number; induced: number;
  /** multiplies the power of all three controls, and how fast the surfaces move */
  control: number;
  /** 1: lift falls away past the stall as the wing lets go. 0: it holds its maximum (lift still saturates, drag still rises) */
  stallDrop: number;
  /** 1: a stalled wing drops and she can autorotate. 0: she stays the right way up */
  departure: number;
  /** share of the engine's torque reaction that is felt */
  torque: number;
  /** share of the thrust line's pitching moment that is felt */
  thrustPitch: number;
  /** what is left of her wing (1 whole; a structure that has failed keeps a quarter), and the roll that goes with
   *  losing it unevenly (a rolling-moment coefficient; 0 whole). Presets leave these alone: damage sets them */
  lift?: number; asym?: number;
}
export const TUNE_PLAIN: Tune = { thrust: 1, drag: 1, induced: 1, control: 1, stallDrop: 1, departure: 1, torque: 1, thrustPitch: 1 };

/** the control surfaces as the pilot (or the Instructor) asks for them, each -1..1 */
export interface Surfaces {
  /** + = roll to the right (right wing down) */
  aileron: number;
  /** + = nose up (stick back) */
  elevator: number;
  /** + = nose to the right */
  rudder: number;
}

export interface AirState {
  /** position and velocity over the ground, world; her acceleration over the last step */
  p: V3; v: V3; acc: V3;
  /** attitude (body -> world) and angular velocity in body axes (see vec.ts) */
  q: Quat; w: V3;
  /** where the surfaces are (they follow what is asked at a finite rate) */
  da: number; de: number; dr: number;
  /** the trimmed angle of attack the elevator is centred on (follows one g at this speed, slowly) */
  trim: number;
  /** the thrust the trim has already taken out, N */
  thrTrim: number;
  // ---- read-outs of the last step
  /** speed through the air, m/s; angle of attack and sideslip, rad (sideslip + = the air comes from the right) */
  V: number; alpha: number; beta: number;
  /** dynamic pressure, Pa */
  qbar: number;
  /** what the pilot feels along the aircraft's own up axis, in g (1 in level flight), and sideways (+ = pushed to the right) */
  n: number; ny: number;
  /** roll, pitch and yaw rates, rad/s (right wing down +, nose up +, nose right +) */
  pRate: number; qRate: number; rRate: number;
  /** heading, pitch attitude and bank, rad */
  psi: number; theta: number; phi: number;
  /** the climb angle of her path through the air */
  gamma: number;
  /** 0 flying .. 1 fully stalled; `stalled` is past the stalling angle */
  stall: number; stalled: boolean;
  lift: number; drag: number; thr: number;
  /** seconds this model has been flying her since it last took over */
  t: number;
}

export function airState(): AirState {
  return {
    p: v3(), v: v3(), acc: v3(), q: quat(), w: v3(), da: 0, de: 0, dr: 0, trim: 3 * DEG, thrTrim: 0,
    V: 0, alpha: 0, beta: 0, qbar: 0, n: 1, ny: 0, pRate: 0, qRate: 0, rRate: 0, psi: 0, theta: 0, phi: 0, gamma: 0,
    stall: 0, stalled: false, lift: 0, drag: 0, thr: 0, t: 0,
  };
}

/** Lift coefficient over the whole circle of angle of attack. Up to the stall it is 04's straight
 *  line; past it the wing lets go (to `floor` of its maximum over a few degrees, by `drop`), and
 *  beyond thirty degrees it is a flat plate. A cambered wing lets go earlier inverted (at three quarters of the angle). */
export const NEG_STALL = 0.75;
export function cl6(a: Airframe, alpha: number, drop = 1): number {
  const A = aero(a);
  const neg = alpha < 0, x = Math.abs(alpha), as = A.alphaStall * (neg ? NEG_STALL : 1), clMax = A.clAlpha * as;
  let cl: number;
  if (x <= as) cl = A.clAlpha * x;
  else {
    const let_go = 0.58 + 0.42 * Math.exp(-(x - as) / (5 * DEG));
    const held = clMax * (1 - drop * (1 - let_go));
    const plate = 1.05 * Math.sin(2 * x);
    cl = held + (plate - held) * sstep(28 * DEG, 45 * DEG, x);
  }
  return neg ? -cl : cl;
}

/** what the air and the engine do to her this instant (forces in world, moments in body axes) */
const _vb = v3(), _f = v3(), _t = v3(), _x = v3(), _y = v3(), _z = v3(), _va = v3(), _lift = v3();
const _hpb = { psi: 0, theta: 0, phi: 0 };

export interface AirEnv { wind: { x: number; z: number }; /** rising or sinking air, m/s (rough air) */ up?: number }
/** a force from outside the air and the engine (the water, in a skim: skim.ts): N in the world, and its moment about her
 *  reference point in her own axes, N m (X, Y, Z as vec.ts has them) */
export interface Push { x: number; y: number; z: number; tx: number; ty: number; tz: number }

/** Close to the surface a wing's downwash is cut off and it drags less for the same lift. The share of the drag due to
 *  lift that is left at a height (wing above the surface, in spans): about 0.99 at one span, 0.80 at a quarter, 0.51 at
 *  a tenth. The published reductions are 1.4 %, 23.5 % and 47.6 % (FAA, Pilot's Handbook, quoted in DR-WT-04). */
export function groundEffect(heightOverSpan: number): number {
  const x = 33 * Math.pow(Math.max(heightOverSpan, 0), 1.5);
  return Math.max(0.4, x / (1 + x));
}

/** One step of the airborne aircraft. `power` is the engine's delivered power 0..1 (04's engineStep owns it);
 *  `height` is how far her reference point is above the sea or the ground (for the wing's ground effect). */
export function airStep(a: Airframe, H: Handling, T: Tune, s: AirState, u: Surfaces, power: number, env: AirEnv, dt: number, height = 1e3, push: Push | null = null): void {
  const A = aero(a), m = a.massKg, S = a.wingArea, b = a.span, c = S / b;
  // ---- the surfaces follow the stick
  const rate = H.surfaceRate * T.control * dt;
  s.da += clamp(clamp(u.aileron, -1, 1) - s.da, -rate, rate);
  s.de += clamp(clamp(u.elevator, -1, 1) - s.de, -rate, rate);
  s.dr += clamp(clamp(u.rudder, -1, 1) - s.dr, -rate, rate);

  // ---- the air she meets, in her own axes
  _va.x = s.v.x - env.wind.x; _va.y = s.v.y - (env.up ?? 0); _va.z = s.v.z - env.wind.z;
  unrot(_vb, s.q, _va);
  const V = Math.hypot(_vb.x, _vb.y, _vb.z), Vs = Math.max(V, 6);
  const alpha = Math.atan2(-_vb.y, _vb.z);
  const beta = Math.asin(clamp(-_vb.x / Math.max(V, 1e-3), -1, 1)); // + = moving toward the right wing: the air comes from the right
  const qbar = 0.5 * RHO * V * V, qS = qbar * S;
  const stall = sstep(A.alphaStall, A.alphaStall + 6 * DEG, Math.abs(alpha) * (alpha < 0 ? 1 / NEG_STALL : 1));
  const p = s.w.z, q = -s.w.x, r = -s.w.y;
  const ph = (p * b) / (2 * Vs), qh = (q * c) / (2 * Vs), rh = (r * b) / (2 * Vs);

  // ---- forces
  const cl = cl6(a, alpha, T.stallDrop) * (T.lift ?? 1);
  const xs = Math.abs(alpha) - A.alphaStall;
  const cd = Math.min(1.4, a.cd0 * T.drag + A.k * T.induced * groundEffect((height + H.wingUp) / b) * cl * cl + (xs > 0 ? 0.02 + 0.9 * xs : 0) + 0.6 * Math.sin(beta) ** 2);
  const L = qS * cl, D = qS * cd, Y = -qS * H.cyBeta * beta; // Y + = toward the right wing
  const thr = thrust(a, Math.max(_vb.z, 1), power) * T.thrust;
  _x.x = 1; _x.y = 0; _x.z = 0; rot(_x, s.q, _x);
  _y.x = 0; _y.y = 1; _y.z = 0; rot(_y, s.q, _y);
  _z.x = 0; _z.y = 0; _z.z = 1; rot(_z, s.q, _z);
  // drag along the air's own direction; lift at right angles to it, in her plane of symmetry
  const ivx = V > 1e-3 ? _va.x / V : _z.x, ivy = V > 1e-3 ? _va.y / V : _z.y, ivz = V > 1e-3 ? _va.z / V : _z.z;
  // lift direction = (air direction) x (her left axis), normalised
  let lx = ivy * _x.z - ivz * _x.y, ly = ivz * _x.x - ivx * _x.z, lz = ivx * _x.y - ivy * _x.x;
  const ll = Math.hypot(lx, ly, lz) || 1; lx /= ll; ly /= ll; lz /= ll;
  _lift.x = lx; _lift.y = ly; _lift.z = lz;
  _f.x = -D * ivx + L * lx - Y * _x.x + thr * _z.x;
  _f.y = -D * ivy + L * ly - Y * _x.y + thr * _z.y - m * G0;
  _f.z = -D * ivz + L * lz - Y * _x.z + thr * _z.z;
  if (push) { _f.x += push.x; _f.y += push.y; _f.z += push.z; }

  // ---- moments (roll L' right wing down +, pitch M nose up +, yaw N nose right +)
  const Ix = m * H.kPitch * H.kPitch, Iy = m * H.kYaw * H.kYaw, Iz = m * H.kRoll * H.kRoll; // about body X (pitch), Y (yaw), Z (roll)
  const vStiff = H.stiffAt * A.stall;
  const stiff = Math.min(1, (vStiff / Vs) ** 2);
  const dep = stall * T.departure;
  // roll: ailerons hold a helix angle (so the rate grows with speed) until they stiffen; 04's roll rate at its reference speed
  const helix = (a.rollRate * b) / (2 * a.rollRef);
  // (a tenth over: the sideslip a roll brings takes that much back, and the rate she then holds is 04's figure)
  const clDa = -H.clp * helix * 1.1 * Math.min(1, (1.15 * a.rollRef) / Vs) * T.control;
  const clpNow = H.clp * (1 - 1.7 * dep);
  // engine torque at low speed and high power rolls her left (04's figure, as the roll rate it would hold against the damping)
  const torqueRate = a.torque * T.torque * 0.5 * clamp((power - 0.3) / 0.7, 0, 1) * clamp(1 - V / (1.6 * A.stall), 0, 1);
  // (no two wings let go together: a stalled aircraft that can depart leans one way, the way her propeller's wash takes her [E])
  const Lr = qS * b * (clDa * s.da * (1 - 0.6 * stall) + clpNow * ph + H.clBeta * beta + H.clr * (1 + 4 * dep) * rh + H.clp * ((torqueRate * b) / (2 * Vs)) - 0.008 * dep - (T.asym ?? 0));
  // pitch: the elevator moves the angle she trims at; the trim follows one g slowly; the thrust line pushes the nose down
  const cmDe = -H.cmAlpha * (s.de >= 0 ? H.elevUp : H.elevDown) * stiff * T.control;
  // (the trim takes a steady thrust out within a couple of seconds: what is felt is a CHANGE of power)
  if (s.thrTrim < 0) s.thrTrim = thr;
  s.thrTrim += (thr - s.thrTrim) * (1 - Math.exp(-dt / 1.5));
  const Mt = -(thr - s.thrTrim) * H.thrustArm * T.thrustPitch;
  const Mp = qS * c * (H.cmAlpha * (alpha - s.trim) + H.cmq * qh + cmDe * s.de - 0.15 * stall) + Mt;
  // yaw: the fin weathercocks her into the air, the rudder holds a sideslip, ailerons drag the nose the wrong way a little
  const cnDr = H.cnBeta * H.rudderBeta * Math.min(1, (1.4 * vStiff / Vs) ** 2) * T.control;
  const Ny = qS * b * (H.cnBeta * (1 - 0.6 * dep) * beta + H.cnr * (1 - 0.5 * dep) * rh + cnDr * s.dr + H.cnDa * s.da - 0.03 * ph);
  // body torque: X = -M, Y = -N, Z = L'
  _t.x = -Mp; _t.y = -Ny; _t.z = Lr;
  if (push) { _t.x += push.tx; _t.y += push.ty; _t.z += push.tz; }

  // ---- integrate (semi-implicit: rates first, then attitude and position with the new rates)
  const wx = s.w.x, wy = s.w.y, wz = s.w.z;
  s.w.x += ((_t.x - (wy * Iz * wz - wz * Iy * wy)) / Ix) * dt;
  s.w.y += ((_t.y - (wz * Ix * wx - wx * Iz * wz)) / Iy) * dt;
  s.w.z += ((_t.z - (wx * Iy * wy - wy * Ix * wx)) / Iz) * dt;
  s.acc.x = _f.x / m; s.acc.y = _f.y / m; s.acc.z = _f.z / m;
  s.v.x += s.acc.x * dt; s.v.y += s.acc.y * dt; s.v.z += s.acc.z * dt;
  qIntegrate(s.q, s.w.x, s.w.y, s.w.z, dt);
  s.p.x += s.v.x * dt; s.p.y += s.v.y * dt; s.p.z += s.v.z * dt;

  // ---- the trim follows one g at this speed (a second and a half behind), never past four fifths of the stalling angle
  const cg = Math.cos(Math.asin(clamp(ivy, -1, 1)));
  const a1g = clamp((A.W * cg) / Math.max(qS * A.clAlpha, 1), 0, 0.8 * A.alphaStall);
  s.trim += (a1g - s.trim) * (1 - Math.exp(-dt / 1.5));

  // ---- read-outs
  s.V = V; s.alpha = alpha; s.beta = beta; s.qbar = qbar; s.stall = stall; s.stalled = Math.abs(alpha) > A.alphaStall;
  s.lift = L; s.drag = D; s.thr = thr;
  // what is felt: everything but gravity, along her own up and right
  s.n = (_f.x * _y.x + (_f.y + m * G0) * _y.y + _f.z * _y.z) / (m * G0);
  s.ny = -(_f.x * _x.x + (_f.y + m * G0) * _x.y + _f.z * _x.z) / (m * G0);
  s.pRate = s.w.z; s.qRate = -s.w.x; s.rRate = -s.w.y;
  hpbOf(s.q, _hpb, s.phi);
  s.psi = _hpb.psi; s.theta = _hpb.theta; s.phi = _hpb.phi;
  s.gamma = Math.asin(clamp(ivy, -1, 1));
  s.t += dt;
}

/** Put the rigid body where a point-mass state is: used when this model takes over (at unstick, or
 *  when the player takes the controls from the body-flown model in the air). */
export function airFromPath(s: AirState, o: { x: number; y: number; z: number; v: number; chi: number; gamma: number; phi: number; alpha: number }, wind: { x: number; z: number }): void {
  const cg = Math.cos(o.gamma), sg = Math.sin(o.gamma);
  s.p.x = o.x; s.p.y = o.y; s.p.z = o.z;
  s.v.x = Math.sin(o.chi) * cg * o.v + wind.x; s.v.y = sg * o.v; s.v.z = Math.cos(o.chi) * cg * o.v + wind.z;
  qFromHPB(s.q, o.chi, o.gamma + o.alpha, o.phi);
  s.w.x = 0; s.w.y = 0; s.w.z = 0;
  s.acc.x = 0; s.acc.y = 0; s.acc.z = 0;
  s.da = 0; s.de = 0; s.dr = 0;
  s.trim = clamp(o.alpha, 0, 0.3);
  s.thrTrim = -1; // (set to the thrust of the first step: nothing is felt at the hand-over)
  s.V = o.v; s.alpha = o.alpha; s.beta = 0; s.qbar = 0.5 * RHO * o.v * o.v; s.n = 1; s.ny = 0;
  s.psi = o.chi; s.theta = o.gamma + o.alpha; s.phi = o.phi; s.gamma = o.gamma;
  s.pRate = 0; s.qRate = 0; s.rRate = 0; s.stall = 0; s.stalled = false; s.t = 0;
}

/** quantities for the tests and the record: computed from the model, not asserted */
export function handlingOf(a: Airframe, H: Handling, V: number) {
  const A = aero(a), S = a.wingArea, b = a.span, c = S / b, qbar = 0.5 * RHO * V * V;
  const Iroll = a.massKg * H.kRoll ** 2, Ipitch = a.massKg * H.kPitch ** 2;
  const helix = (a.rollRate * b) / (2 * a.rollRef) * Math.min(1, (1.15 * a.rollRef) / V);
  const rollRate = (helix * 2 * V) / b;
  const rollTau = Iroll / (0.25 * RHO * V * S * b * b * -H.clp);
  const wn = Math.sqrt((qbar * S * c * -H.cmAlpha) / Ipitch);
  const stiff = Math.min(1, ((H.stiffAt * A.stall) / V) ** 2);
  const a1g = A.W / (qbar * S * A.clAlpha);
  const gStick = Math.min((a1g + H.elevUp * stiff) / a1g, (V / A.stall) ** 2);
  return { rollRateDegS: rollRate / DEG, rollTauS: rollTau, shortPeriodHz: wn / (2 * Math.PI), gAtFullStick: gStick, cornerKmh: H.stiffAt * A.stall * 3.6 };
}
