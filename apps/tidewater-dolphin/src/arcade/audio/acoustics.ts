// The physics the sound engine uses, as plain functions (no Web Audio, no DOM: tested in Node).
//
// Everything a placed source does to its sound comes from here: how much quieter it is with
// distance, how much of its top end the air takes, where it sits between the ears, how its pitch
// shifts as it passes, and what the water does to it. The engine applies the results to gain,
// filter, pan and playback rate; it computes none of it itself.

/** speed of sound in air at about 20 °C, m/s */
export const SOUND_AIR = 343;
/** speed of sound in sea water, m/s (used only to say why nothing is localised under water) */
export const SOUND_WATER = 1500;

export const clamp = (v: number, a: number, b: number): number => (v < a ? a : v > b ? b : v);
export const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
export const dB = (d: number): number => Math.pow(10, d / 20);
export const toDb = (g: number): number => 20 * Math.log10(Math.max(g, 1e-9));
export const smoothstep = (a: number, b: number, x: number): number => {
  const t = clamp((x - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};
/** equal-power pair for a crossfade position 0..1: [gain of the first, gain of the second] */
export const equalPower = (x: number): [number, number] => {
  const t = clamp(x, 0, 1) * (Math.PI / 2);
  return [Math.cos(t), Math.sin(t)];
};

/**
 * A point source's gain at `d` metres against its level at `ref` metres: inverse distance
 * (6 dB less for each doubling when `rolloff` is 1), and never louder than at the reference.
 * A line source (surf, a long wake) falls off more slowly: give it a rolloff near 0.6.
 */
export function distanceGain(d: number, ref: number, rolloff = 1): number {
  const x = Math.max(d, ref) / Math.max(ref, 1e-3);
  return Math.pow(x, -rolloff);
}

/**
 * The air takes the top end first. Absorption grows roughly with the square of frequency
 * (about 0.026 dB a metre at 4 kHz and 0.10 at 8 kHz in mild, humid sea air), so the frequency
 * that has lost 3 dB after `d` metres is sqrt(3 / (1.6e-9 · d)). That is the cut-off of the
 * low-pass a placed source gets: about 13.7 kHz at 10 m, 4.3 kHz at 100 m, 1.4 kHz at a kilometre.
 */
export function airCutoffHz(d: number): number {
  return clamp(Math.sqrt(3 / (1.6e-9 * Math.max(d, 1))), 350, 20000);
}

export interface Vec3 { x: number; y: number; z: number }

/**
 * How much a moving source's pitch is shifted for a moving listener: the factor to multiply a
 * source's playback rate by. `n` is the direction from the source to the listener; a source moving
 * along it is approaching (higher), a listener moving along it is leaving (lower):
 *
 *     rate = (c − v_listener·n) / (c − v_source·n)
 *
 * The Web Audio API no longer does this (PannerNode lost its Doppler in 2016), so every placed
 * source asks for it. Bounded to an octave either way, and to speeds below the speed of sound.
 */
export function dopplerRate(src: Vec3, srcVel: Vec3, lis: Vec3, lisVel: Vec3, c = SOUND_AIR): number {
  const dx = lis.x - src.x, dy = lis.y - src.y, dz = lis.z - src.z;
  const d = Math.hypot(dx, dy, dz);
  if (d < 1e-3) return 1;
  const nx = dx / d, ny = dy / d, nz = dz / d;
  const vs = clamp(srcVel.x * nx + srcVel.y * ny + srcVel.z * nz, -0.9 * c, 0.9 * c);
  const vl = clamp(lisVel.x * nx + lisVel.y * ny + lisVel.z * nz, -0.9 * c, 0.9 * c);
  return clamp((c - vl) / (c - vs), 0.5, 2);
}

/** the same, for a still listener and a source passing at `speed` m/s, `closing` = cosine of the angle between its velocity and the line to the listener */
export function dopplerPass(speed: number, closing: number, c = SOUND_AIR): number {
  return clamp(c / (c - clamp(speed * closing, -0.9 * c, 0.9 * c)), 0.5, 2);
}

/**
 * Where a source sits between the ears, −1 (left) to 1 (right), from the listener's forward
 * direction in the horizontal plane. Something very close is drawn toward the middle (a source a
 * hand's width away is in both ears).
 */
export function panOf(src: Vec3, lis: Vec3, fwdX: number, fwdZ: number, nearM = 1.5): number {
  const dx = src.x - lis.x, dz = src.z - lis.z;
  const d = Math.hypot(dx, dz);
  if (d < 1e-3) return 0;
  const f = Math.hypot(fwdX, fwdZ) || 1;
  // right = forward rotated a quarter turn clockwise seen from above (x east, z south, y up)
  const rx = -fwdZ / f, rz = fwdX / f;
  const side = (dx * rx + dz * rz) / d;
  return clamp(side * clamp(d / nearM, 0, 1), -1, 1);
}

/** how far behind the listener a source is, 0 (ahead or abeam) to 1 (dead astern): sounds behind lose a little top end */
export function behindOf(src: Vec3, lis: Vec3, fwdX: number, fwdZ: number): number {
  const dx = src.x - lis.x, dz = src.z - lis.z;
  const d = Math.hypot(dx, dz), f = Math.hypot(fwdX, fwdZ) || 1;
  if (d < 1e-3) return 0;
  return clamp(-(dx * fwdX + dz * fwdZ) / (d * f), 0, 1);
}

/**
 * Under water, to a person's ear: sound reaches the inner ear through the skull, so the top end
 * and all sense of direction go. For something that is itself in the air, almost nothing crosses
 * the surface. The cut-off for the listener's own world closes from 1,100 Hz just under the
 * surface to 500 Hz a few metres down.
 */
export function underwaterCutoffHz(depthM: number): number {
  return lerp(1100, 500, smoothstep(0.2, 4, depthM));
}

/** what is left of a sound made in the air when the listener is under water (and the reverse) */
export const ACROSS_SURFACE_DB = -22;

/**
 * Follow a value with a time constant, per frame: the smoothing every continuously driven
 * parameter gets before it reaches an AudioParam, so that a telemetry step never becomes a click.
 */
export function follow(current: number, target: number, dt: number, tau: number): number {
  if (tau <= 0) return target;
  return current + (target - current) * (1 - Math.exp(-dt / tau));
}

/** firing rate of a four-stroke, Hz: each cylinder fires once every two revolutions */
export const firingHz = (engineRpm: number, cylinders: number): number => (engineRpm / 60) * (cylinders / 2);
/** how often a blade passes a point, Hz */
export const bladePassHz = (propRpm: number, blades: number): number => (propRpm / 60) * blades;
