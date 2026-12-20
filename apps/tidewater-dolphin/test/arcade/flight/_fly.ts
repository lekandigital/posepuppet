// A seaplane flown by conventional controls without a screen (18 Flight's tests).
// 04's own Sortie (the real one: its phases, its fixed step, its events) with this layer's Flyer
// set on it, over open sea. What a test does is what controls.ts does in the browser: write the
// command (an aim, held axes, a throttle), then step.
import { Sortie } from '../../../src/arcade/craft/seaplane/Sortie';
import { NO_KEYS } from '../../../src/arcade/craft/seaplane/Pilot';
import { aero } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { Flyer } from '../../../src/arcade/flight/flyer';
import { PRESETS, type PresetId } from '../../../src/arcade/flight/modes';
import { DEG, wrapPi } from '../../../src/arcade/flight/vec';

const SPEC: Record<string, { draft: number; ride: number }> = { m33: { draft: 0.45, ride: 0.45 * 0.85 }, s6b: { draft: 0.5, ride: 0.5 * 0.85 }, mc72: { draft: 0.52, ride: 0.52 * 0.85 } };

export interface Rig {
  id: string;
  sortie: Sortie;
  flyer: Flyer;
  t: number;
  events: string[];
  /** the aim as a heading and an elevation (kept by the rig so a test can say "20 degrees right of where it was") */
  aimPsi: number; aimElev: number;
  wind: { x: number; z: number };
  groundAt(x: number, z: number): number;
}

export function rig(id: string, preset: PresetId = 'realistic', o: { wind?: { x: number; z: number }; ground?: (x: number, z: number) => number; source?: 'mouseAim' | 'direct' } = {}): Rig {
  const sortie = new Sortie(id, { x: 0, z: 0, psi: 0, boardSide: -2 }, SPEC[id]);
  const flyer = new Flyer(id);
  flyer.preset = PRESETS[preset];
  flyer.cmd.source = o.source ?? 'mouseAim';
  sortie.flyer = flyer;
  sortie.enter();
  sortie.phase = 'free';
  const r: Rig = { id, sortie, flyer, t: 0, events: [], aimPsi: 0, aimElev: 0, wind: o.wind ?? { x: 0, z: 0 }, groundAt: o.ground ?? (() => -60) };
  aim(r, 0, 0);
  return r;
}

/** point the aim: heading ψ (forward = (sin ψ, cos ψ)) and elevation above the horizon */
export function aim(r: Rig, psi: number, elev: number): void {
  // (as the page's controls do: the hand has just moved the aim)
  if (psi !== r.aimPsi || elev !== r.aimElev) r.flyer.cmd.aimIdle = 0;
  r.aimPsi = psi; r.aimElev = elev;
  const c = Math.cos(elev), a = r.flyer.cmd.aim;
  a.x = Math.sin(psi) * c; a.y = Math.sin(elev); a.z = Math.cos(psi) * c;
}

/** step the game for `seconds` at 60 frames a second (or at `rate` frames a second; or in frames whose lengths `rate`
 *  gives one by one); `each` runs before every frame and may end the run by returning true */
export function fly(r: Rig, seconds: number, each?: (r: Rig, dt: number) => boolean | void, rate: number | ((i: number) => number) = 60): void {
  const end = r.t + seconds;
  for (let i = 0; r.t < end - 1e-9; i++) {
    const dt = typeof rate === 'function' ? rate(i) : 1 / rate;
    if (each && each(r, dt) === true) return;
    r.sortie.pilot.lever = r.flyer.cmd.throttle;
    r.flyer.cmd.aimIdle += dt;
    const out = r.sortie.step(dt, { body: null, keys: NO_KEYS, wind: r.wind, waterH: 0, ground: r.groundAt }, true);
    for (const e of out.events) r.events.push(e.what);
    r.t += dt;
  }
}

/** put her in the air, flying level on heading ψ at a speed (a multiple of her stalling speed), engine at a power */
export function airborne(r: Rig, o: { height?: number; fast?: number; psi?: number; throttle?: number } = {}): void {
  const s = r.sortie.s, A = aero(r.sortie.a);
  s.mode = 'air'; s.x = 0; s.z = 0; s.y = o.height ?? 600; s.chi = o.psi ?? 0; s.gamma = 0; s.phi = 0;
  s.v = (o.fast ?? 2.2) * A.stall; s.alpha = A.alphaStall / (o.fast ?? 2.2) ** 2;
  s.engine = true; s.power = o.throttle ?? 0.6; s.startT = 0;
  r.flyer.cmd.throttle = o.throttle ?? 0.6;
  r.flyer.reset();
  aim(r, s.chi, 0);
}

/** the angle between her nose and the aim, degrees */
export const offAim = (r: Rig): number => r.flyer.inst.err / DEG;
export const headingErr = (r: Rig): number => wrapPi(r.flyer.air.psi - r.aimPsi) / DEG;
export { DEG };
