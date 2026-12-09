// Helpers for the flying animals' tests: fly a species on the shared core without a page.
import { flightStep, trimOf, wingOf } from '../../../src/arcade/craft/bird/core/flight';
import { newFlight, noIntent, seeded, stillAir, type AirSample, type Flight, type Intent, type Species } from '../../../src/arcade/craft/bird/core/types';

export const HZ = 60;

/** in trimmed flight at height y, heading +z */
export function aloft(sp: Species, y = 200): Flight {
  const t = trimOf(sp, wingOf(sp, 1, 0)), s = newFlight(0, y, 0, 0);
  s.vz = t.v * Math.cos(t.gamma); s.vy = t.v * Math.sin(t.gamma); s.theta = t.theta;
  return s;
}

export interface Run { s: Flight; rows: { t: number; x: number; y: number; z: number; v: number; vy: number; psi: number; phase: number; beats: number }[] }

/** fly for `seconds`; `ask(t, s)` gives the intent for the frame, `air(t, s)` the air (default: still) */
export function fly(sp: Species, s: Flight, seconds: number, ask: (t: number, s: Flight) => Partial<Intent> = () => ({}), air: (t: number, s: Flight, out: AirSample) => AirSample = (_t, _s, o) => o, seed = 7): Run {
  const rand = seeded(seed), a = stillAir(), rows: Run['rows'] = [];
  for (let i = 0; i < Math.round(seconds * HZ); i++) {
    const t = i / HZ;
    Object.assign(a, stillAir());
    air(t, s, a);
    flightStep(sp, s, { ...noIntent(), ...ask(t, s) }, a, 1 / HZ, rand);
    rows.push({ t, x: s.x, y: s.y, z: s.z, v: s.airspeed, vy: s.vy, psi: s.psi, phase: s.phase, beats: s.beatCount });
  }
  return { s, rows };
}

/** one player beat at each of these times (within half a frame) */
export const beatsAt = (hz: number, strength = 1) => (t: number): Partial<Intent> => {
  const k = Math.floor(t * hz), prev = Math.floor((t - 1 / HZ) * hz);
  return k !== prev ? { beats: 1, strength } : {};
};

export const mean = (a: number[]): number => a.reduce((x, y) => x + y, 0) / Math.max(1, a.length);
export const r2 = (x: number): number => Math.round(x * 100) / 100;
export const r3 = (x: number): number => Math.round(x * 1000) / 1000;
