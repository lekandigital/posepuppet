// Bird flight — a large gull as a physical glider that can flap. Pure numbers, unit-tested.
//
// The posture is the aircraft: how far the wings are spread sets the span and the wing area, and
// with them the whole glide polar (spread wide she floats at 9 m/s losing two thirds of a metre a
// second; half folded she is a fast, steep glider; folded she stoops). Lift coefficient is the
// pitch control (lean back: slower, toward minimum sink and the stall; lean forward: faster).
// Flapping adds power, wing beat by wing beat. The air itself moves: the wind, and air pushed up
// where the wind meets rising ground (the lift gulls ride along a cliff).
//
// Figures, and their standing:
//   [H]  measured on herring gulls and similar birds: mass 1 kg, span 1.4 m, wing area 0.2 m²
//        (Pennycuick, "Bird Flight Performance"; Tucker 1987 for how area falls as the span is
//        drawn in); glide ratio about 12, minimum sink 0.6-0.8 m/s
//   [D]  derived here from those by the standard glide relations (best-glide and stalling speeds)
//   [E]  estimates: drag coefficients chosen so the [H] glide figures come out; the power a 1 kg
//        gull's flight muscles can give in a climb (about 20 W); one arm beat counts as one wing
//        beat although a gull beats three times a second and a person about once
// This is an analytic model. Wind Mirror's learned model is for a human body in a wind and is not
// used for a wing: that would be outside what it was validated for.
//
// Frame as the seaplanes: heading χ with forward (sin χ, cos χ); a right turn DEcreases χ; bank
// φ > 0 = right wing down; γ = climb angle.

const RHO = 1.225;
const G0 = 9.81;
const DEG = Math.PI / 180;
const clamp = (x: number, lo: number, hi: number): number => Math.min(Math.max(x, lo), hi);

export interface Bird {
  name: string;
  massKg: number;
  /** full span, m, and wing area at full span, m² [H] */
  span: number;
  wingArea: number;
  /** wing profile drag coefficient, body drag area m² [E] */
  cdPro: number;
  bodyDragArea: number;
  /** induced drag factor [E] and maximum lift coefficient [E] */
  kInduced: number;
  clMax: number;
  /** mechanical power from flapping flat out, W [E] */
  flapPowerW: number;
  /** roll rate, rad/s [E] */
  rollRate: number;
}

export const GULL: Bird = {
  name: 'Gull', massKg: 1.0, span: 1.4, wingArea: 0.2,
  cdPro: 0.02, bodyDragArea: 0.004, kInduced: 1.1, clMax: 1.6,
  flapPowerW: 22, rollRate: 3.2,
};

/** wing geometry for a spread s in 0..1 (0 = folded for a stoop, 1 = full span) */
export function wing(b: Bird, spread: number): { span: number; area: number } {
  const s = clamp(spread, 0, 1);
  // the span draws in to 35 %; the area falls more slowly than the span (the hand wing folds over the arm wing)
  const sigma = 0.35 + 0.65 * s;
  return { span: b.span * sigma, area: b.wingArea * (0.3 + 0.7 * sigma) };
}

/** drag (N) in steady flight at speed v carrying lift L, for a spread */
export function birdDrag(b: Bird, v: number, lift: number, spread: number): number {
  const w = wing(b, spread), q = 0.5 * RHO * v * v;
  return q * (w.area * b.cdPro + b.bodyDragArea) + (b.kInduced * lift * lift) / (q * Math.PI * w.span * w.span);
}

/** the glide for a spread: best-glide speed and ratio, minimum sink and its speed, stalling speed */
export function glide(b: Bird, spread = 1) {
  const W = b.massKg * G0, w = wing(b, spread);
  const stall = Math.sqrt((2 * W) / (RHO * w.area * b.clMax));
  let best = { v: 0, ratio: 0 }, sink = { v: 0, ms: 1e9 };
  for (let v = stall; v < 60; v += 0.05) {
    const D = birdDrag(b, v, W, spread);
    if (W / D > best.ratio) best = { v, ratio: W / D };
    if ((D * v) / W < sink.ms) sink = { v, ms: (D * v) / W };
  }
  return { stall, bestV: best.v, ratio: best.ratio, minSink: sink.ms, minSinkV: sink.v };
}

export interface BirdControls {
  /** -1..1 target bank as a share of 60°, + = right wing down */
  roll: number;
  /** -1..1: + = slower (more lift coefficient, toward minimum sink), - = faster */
  pitch: number;
  /** 0..1 how far the wings are spread */
  spread: number;
  /** 0..1 flapping effort right now (the size and steadiness of the beat) */
  flap: number;
}

export interface BirdState {
  mode: 'perched' | 'air';
  x: number; y: number; z: number;
  /** airspeed, m/s */
  v: number;
  chi: number; gamma: number; phi: number;
  /** lift coefficient in use, and the spread actually reached (wings do not snap) */
  cl: number;
  spread: number;
  stalled: boolean;
  /** read-outs */
  sink: number; vs: number; groundSpeed: number; lift: number; drag: number; thrust: number; loadFactor: number; glideRatio: number;
  airUp: number;
  events: string[];
  distance: number;
  airTime: number;
}

export function birdState(x = 0, y = 0, z = 0, chi = 0): BirdState {
  return { mode: 'perched', x, y, z, v: 0, chi, gamma: 0, phi: 0, cl: 0.8, spread: 1, stalled: false, sink: 0, vs: 0, groundSpeed: 0, lift: 0, drag: 0, thrust: 0, loadFactor: 1, glideRatio: 0, airUp: 0, events: [], distance: 0, airTime: 0 };
}

export interface BirdEnv {
  /** the wind, m/s (world x / z), and the vertical speed of the air where the bird is, m/s */
  wind: { x: number; z: number };
  airUp: number;
  /** the surface under the bird: its height, and whether it is water */
  surfaceH: number;
  water: boolean;
}

/**
 * Air pushed up by rising ground: the wind's speed up the slope under the bird, fading with height
 * above the ground (most of it is gone 80 m up). slopeX / slopeZ are the ground's gradient.
 * [E] the usual first estimate glider pilots use for ridge lift.
 */
export function ridgeLift(wind: { x: number; z: number }, slopeX: number, slopeZ: number, heightAboveGround: number): number {
  const up = wind.x * slopeX + wind.z * slopeZ; // + where the wind blows uphill, - in the lee
  return clamp(up, -6, 8) * Math.exp(-Math.max(heightAboveGround, 0) / 45);
}

const MAX_BANK = 60 * DEG;

export function birdStep(b: Bird, s: BirdState, c: BirdControls, env: BirdEnv, dt: number): void {
  const W = b.massKg * G0, m = b.massKg;
  s.airUp = env.airUp;
  if (s.mode === 'perched') {
    // sitting (on the water, the ground, a post): a real beat of the wings and she is away, into the wind
    s.v = 0; s.vs = 0; s.gamma = 0; s.phi = 0; s.y = env.surfaceH; s.sink = 0; s.thrust = 0; s.groundSpeed = 0; s.stalled = false;
    s.spread += (clamp(c.spread, 0, 1) - s.spread) * (1 - Math.exp(-dt / 0.15));
    if (c.flap > 0.35) {
      s.mode = 'air';
      s.v = glide(b, 1).stall * 1.12;
      s.gamma = 14 * DEG;
      s.y = env.surfaceH + 0.4;
      s.cl = 1.1;
      s.events.push('take-off');
    }
    return;
  }

  // ---- wings: the spread follows the arms over a fraction of a second; a flapping wing is a spread wing
  const wantSpread = Math.max(clamp(c.spread, 0, 1), c.flap > 0.2 ? 0.85 : 0);
  s.spread += (wantSpread - s.spread) * (1 - Math.exp(-dt / 0.18));
  const w = wing(b, s.spread);
  const V = Math.max(s.v, 2);
  const q = 0.5 * RHO * V * V;

  // ---- lift coefficient: neutral holds this wing's best glide; lean back toward the stall, forward to go fast
  const clBest = Math.sqrt((Math.PI * w.span * w.span * (w.area * b.cdPro + b.bodyDragArea)) / (b.kInduced * w.area * w.area));
  let clCmd = c.pitch >= 0 ? clBest + (0.97 * b.clMax - clBest) * c.pitch : clBest * (1 + 0.72 * c.pitch);
  // in a turn the wing must carry more: she pulls (as far as the wing allows)
  clCmd = Math.min(clCmd / Math.max(Math.cos(s.phi), 0.4), b.clMax * 1.02);
  s.cl += (clCmd - s.cl) * (1 - Math.exp(-dt / 0.12));
  const need = W / (q * w.area); // lift coefficient that would carry her weight at this speed
  s.stalled = need > b.clMax * 1.03 && s.cl >= b.clMax * 0.97;
  const cl = s.stalled ? b.clMax * 0.75 : Math.min(s.cl, b.clMax);
  const L = q * w.area * cl;
  const D = q * (w.area * b.cdPro + b.bodyDragArea) + (b.kInduced * L * L) / (q * Math.PI * w.span * w.span) + (s.stalled ? q * w.area * 0.12 : 0);
  // ---- flapping: power along the flight path
  const T = (b.flapPowerW * clamp(c.flap, 0, 1)) / Math.max(V, 4);

  // ---- bank toward the angle asked for
  const pCmd = clamp((clamp(c.roll, -1, 1) * MAX_BANK - s.phi) * 4, -b.rollRate, b.rollRate);
  s.phi = clamp(s.phi + pCmd * dt, -1.3, 1.3);

  const sg = Math.sin(s.gamma), cg = Math.cos(s.gamma);
  s.v += ((T - D) / m - G0 * sg) * dt;
  if (s.v < 1.5) s.v = 1.5;
  s.gamma += ((L * Math.cos(s.phi) - W * cg) / (m * V)) * dt;
  s.gamma = clamp(s.gamma, -1.45, 1.2);
  s.chi -= ((L * Math.sin(s.phi)) / (m * V * Math.max(cg, 0.25))) * dt;

  const fx = Math.sin(s.chi), fz = Math.cos(s.chi);
  const vx = fx * cg * s.v + env.wind.x, vz = fz * cg * s.v + env.wind.z, vy = s.v * sg + env.airUp;
  s.x += vx * dt; s.z += vz * dt; s.y += vy * dt;
  s.distance += Math.hypot(vx, vz) * dt;
  s.airTime += dt;
  s.lift = L; s.drag = D; s.thrust = T; s.loadFactor = L / W;
  s.vs = vy; s.sink = -s.v * sg; s.groundSpeed = Math.hypot(vx, vz);
  s.glideRatio = s.sink > 0.05 ? (s.v * cg) / s.sink : 0;

  // ---- the surface: she alights on anything, gently if she is slow and not falling fast
  if (s.y <= env.surfaceH + 0.05 && vy <= 0) {
    const hard = -vy > 3.5 || s.groundSpeed > 16;
    s.events.push(env.water ? (hard ? 'splash-hard' : 'splash') : hard ? 'landed-hard' : 'landed');
    s.mode = 'perched';
    s.y = env.surfaceH; s.v = 0; s.gamma = 0; s.phi = 0;
  }
}
