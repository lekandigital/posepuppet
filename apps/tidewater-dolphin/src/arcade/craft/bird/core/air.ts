// The air the flying animals share: the game's own wind (the one the sea and the boats feel), how
// it slackens toward the ground, the lumps in it, the air pushed up where it meets rising ground,
// the air rising off sun-warmed land, and what plants keep off. One model for every species; a
// species only says how big a lump it feels and over what length it reads the slope.
//
// Standing of the parts (the species record repeats this):
//   wind speed and direction   the game's own (G.windDir, G.windSpeed), at 10 m
//   profile with height        the logarithmic law of the surface layer, roughness 2 mm over the sea
//                              and 5 cm over land [standard micrometeorology]
//   slope lift                 the wind's speed up the slope under the animal, fading with height:
//                              the first estimate glider pilots use [modelled]
//   thermals                   columns over warm ground, strongest in the middle third of their
//                              height, ringed by sinking air, leaning with the wind, scaled by the
//                              sun's height; none over water, none at night [modelled; where they
//                              stand is this game's choice: see findThermals]
//   gusts                      a sum of travelling waves, a share of the wind at that height, more in
//                              the lee of high ground and over hot land [invention, sized by the
//                              usual turbulence intensities]
//   shelter                    behind plants upwind (the caller's index) [invention, plausible]
// Pure numbers: the world is handed in as functions.

import { clamp, type AirSample } from './types';

export interface Thermal {
  id: number;
  x: number; z: number;
  /** radius of the core at mid-height, m */
  radius: number;
  /** speed of the rising air at the core's strongest, m/s, under a high sun */
  strength: number;
  /** height at which it has spent itself, m above the sea */
  top: number;
}

export interface AirWorld {
  /** height of the ground at a point (negative: sea bed) */
  ground(x: number, z: number): number;
  /** the wind at 10 m, m/s (read every sample: the game may change it) */
  wind(): { x: number; z: number };
  /** 0..1: how strong the sun is now (its height in the sky; 0 at night) */
  sun(): number;
  thermals: Thermal[];
  /** 0..1 of the wind kept off at a point by what stands upwind of it (plants); absent = none */
  shelter?: (x: number, y: number, z: number, wx: number, wz: number) => number;
  /** 0..1 shade at a point (under a crown); absent = none */
  shade?: (x: number, y: number, z: number) => number;
}

export interface AirOptions { gustScaleM: number; slopeScaleM: number; seed?: number; /** 0..1: a setting that calms the air (1 = as it is) */ realism?: number }

const Z0_SEA = 0.002, Z0_LAND = 0.05;

/** share of the 10 m wind at a height above the surface (the log law; 1 at 10 m) */
export function windProfile(agl: number, overLand: boolean): number {
  const z0 = overLand ? Z0_LAND : Z0_SEA;
  return clamp(Math.log(Math.max(agl, 0) / z0 + 1) / Math.log(10 / z0 + 1), 0, 1.5);
}

/** the rising air of one thermal at a point: core speed and how far inside (0..1) */
export function thermalAt(th: Thermal, x: number, y: number, z: number, groundH: number, wind: { x: number; z: number }, sun: number, out: { up: number; core: number }): void {
  out.up = 0; out.core = 0;
  const base = Math.max(groundH, 0), span = th.top - base, h = y - base;
  if (sun <= 0.02 || h <= 0 || h >= span) return;
  const f = h / span;
  // strongest a little under a quarter of the way up, gone nine tenths of the way (Lenschow's shape, normalised to 1)
  const shape = Math.cbrt(f) * (1 - 1.1 * f) / 0.458;
  if (shape <= 0) return;
  // (warm ground goes on giving off its heat through the afternoon: a thermal weakens slowly as the sun sinks)
  const w0 = th.strength * Math.pow(sun, 0.4);
  // the column leans downwind as it rises
  const lean = Math.min(h / Math.max(2.5 * w0, 1), 30) * 0.5;
  const dx = x - (th.x + wind.x * lean), dz = z - (th.z + wind.z * lean);
  const R = th.radius * (0.55 + 0.9 * f);
  const r2 = (dx * dx + dz * dz) / (R * R);
  if (r2 > 6.25) return; // beyond 2.5 radii: clear of it
  const core = Math.exp(-r2);
  // a core that rises, ringed by air that sinks a little
  out.up = w0 * shape * (1.18 * core - 0.18 * Math.exp(-r2 / 4));
  out.core = core;
}

export class Air {
  /** phases of the gust's waves (seeded) */
  private readonly ph: number[] = [];
  private readonly th = { up: 0, core: 0 };
  realism: number;

  constructor(readonly world: AirWorld, readonly opt: AirOptions) {
    let a = (opt.seed ?? 0x5eed) >>> 0;
    for (let i = 0; i < 12; i++) { a = (Math.imul(a, 1664525) + 1013904223) >>> 0; this.ph.push((a / 4294967296) * Math.PI * 2); }
    this.realism = opt.realism ?? 1;
  }

  sample(x: number, y: number, z: number, t: number, out: AirSample): AirSample {
    const W = this.world, g = W.ground(x, z), land = g > 0.3;
    const surface = Math.max(g, 0), agl = Math.max(y - surface, 0);
    const wind = W.wind();
    const w10 = Math.hypot(wind.x, wind.z);
    const sun = W.sun();
    const calm = this.realism;

    // ---- the mean wind at this height, less what the plants upwind keep off
    const prof = windProfile(agl, land);
    const shelter = W.shelter && w10 > 0.1 ? clamp(W.shelter(x, y, z, wind.x / w10, wind.z / w10), 0, 0.95) : 0;
    const k = prof * (1 - shelter) * (0.35 + 0.65 * calm);
    let ax = wind.x * k, az = wind.z * k, ay = 0;

    // ---- slope lift: the wind's speed up the ground's slope, fading with height above it
    const d = this.opt.slopeScaleM;
    const gx = (Math.max(W.ground(x + d, z), 0) - Math.max(W.ground(x - d, z), 0)) / (2 * d);
    const gz = (Math.max(W.ground(x, z + d), 0) - Math.max(W.ground(x, z - d), 0)) / (2 * d);
    const ridge = clamp(wind.x * gx + wind.z * gz, -3, 6) * Math.exp(-agl / 70) * Math.min(1, agl / Math.max(0.2 * d, 0.5));
    ay += ridge;

    // ---- thermals
    let thermal = 0, core = 0;
    for (const th of W.thermals) {
      const dx = x - th.x, dz = z - th.z;
      if (dx * dx + dz * dz > 640000) continue; // more than 800 m off: nothing of it here
      thermalAt(th, x, y, z, W.ground(th.x, th.z), wind, sun, this.th);
      thermal += this.th.up;
      if (this.th.core > core) core = this.th.core;
    }
    ay += thermal;

    // ---- gusts: travelling waves, a share of the wind here; rougher in the lee and over hot ground
    const L = this.opt.gustScaleM, P = this.ph;
    const intensity = (land ? 0.2 : 0.09) + (ridge < 0 ? 0.18 : 0) + (land ? 0.06 * sun : 0);
    const amp = (w10 * prof * intensity + (land ? 0.25 * sun : 0)) * (1 - 0.7 * shelter) * calm;
    const ux = x - wind.x * t * 0.8, uz = z - wind.z * t * 0.8; // the lumps travel with the wind
    const s1 = Math.sin((ux / L) * 6.283 + (uz / L) * 2.1 + t * 0.9 + P[0]);
    const s2 = Math.sin((uz / (0.47 * L)) * 6.283 - (ux / L) * 1.3 + t * 1.7 + P[1]);
    const s3 = Math.sin(((ux + uz) / (2.3 * L)) * 6.283 + t * 0.31 + P[2]);
    const c1 = Math.sin((uz / L) * 6.283 - (ux / L) * 1.7 + t * 1.1 + P[3]);
    const c2 = Math.sin((ux / (0.53 * L)) * 6.283 + (uz / L) * 0.9 + t * 1.9 + P[4]);
    const v1 = Math.sin(((ux - uz) / (0.8 * L)) * 6.283 + t * 1.3 + P[5]);
    const v2 = Math.sin((ux / (0.37 * L)) * 6.283 + t * 2.3 + P[6]);
    const gxv = amp * (0.55 * s1 + 0.3 * s2 + 0.35 * s3), gzv = amp * (0.55 * c1 + 0.3 * c2 + 0.25 * s3);
    // (the ground stops the air moving through it: no up-and-down lumps within a hand of it)
    const gyv = amp * 0.45 * (0.6 * v1 + 0.4 * v2) * Math.min(1, agl / Math.max(0.15 * L, 0.3));
    ax += gxv; az += gzv; ay += gyv;

    out.x = ax; out.y = ay; out.z = az;
    out.ridge = ridge; out.thermal = thermal; out.core = core;
    out.gust = Math.hypot(gxv, gyv, gzv);
    out.shelter = shelter;
    out.sun = sun * (1 - (W.shade ? clamp(W.shade(x, y, z), 0, 1) : 0));
    return out;
  }
}

/**
 * Where thermals stand. Rising air starts over ground the sun heats fastest: open, dry, dark or
 * sandy, tilted toward the sun, with cooler ground or water nearby to feed it. This looks over the
 * land in `bounds` on a coarse grid, scores each cell by `warmth(x, z)` (0..1, the caller's reading
 * of the ground cover: 1 = bare sand or rock in the open, 0 = water or deep forest), and keeps the
 * best cells that are at least `spacing` apart. Deterministic: the same world gives the same thermals.
 */
export function findThermals(
  ground: (x: number, z: number) => number,
  warmth: (x: number, z: number) => number,
  bounds: { x0: number; x1: number; z0: number; z1: number },
  { step = 40, spacing = 260, max = 14, minH = 2 }: { step?: number; spacing?: number; max?: number; minH?: number } = {},
): Thermal[] {
  const cand: { x: number; z: number; s: number; h: number }[] = [];
  for (let z = bounds.z0; z <= bounds.z1; z += step) for (let x = bounds.x0; x <= bounds.x1; x += step) {
    const h = ground(x, z);
    if (h < minH) continue;
    // the mean over the cell and its neighbours: a thermal wants a patch, not a point
    let s = 0;
    for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) s += ground(x + i * step, z + j * step) > minH ? warmth(x + i * step, z + j * step) : 0;
    s /= 9;
    if (s > 0.1) cand.push({ x, z, s, h });
  }
  cand.sort((a, b) => b.s - a.s || a.x - b.x || a.z - b.z);
  const out: Thermal[] = [];
  for (const c of cand) {
    if (out.length >= max) break;
    if (out.some((t) => Math.hypot(t.x - c.x, t.z - c.z) < spacing)) continue;
    out.push({ id: out.length, x: c.x, z: c.z, radius: 55 + 45 * c.s, strength: 2.2 + 2.2 * c.s, top: Math.max(c.h, 0) + 380 + 260 * c.s });
  }
  return out;
}
