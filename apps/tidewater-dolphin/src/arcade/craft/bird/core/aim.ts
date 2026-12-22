// Mouse Aim for a flying animal: the player moves an AIM (a direction in the world), the VIEW looks
// along it, and the animal's HEADING is brought round to it by the animal itself, as fast as its
// kind can turn and no faster. The three are kept apart, as 18 Flight keeps them for the aircraft
// (src/arcade/flight/controls.ts on game/18-flight: the aim, the Instructor, the camera).
//
// What this file adds to a flight is two numbers of the player's intent, `turn` and `pitch`, each
// −1..1: exactly what the A/D and W/S keys or a lean give. The flight core takes them as it takes
// those: it is still the core that decides the speed, the lift, the stamina and where the wing
// stalls. A beat, a glide, drawn-in wings, the flare and settling stay the player's own keys.
// Pure numbers.

import { clamp, wrapPi, type Flight, type Species } from './types';

/** radians of aim per mouse count at sensitivity 1 (a thousand counts is 126 degrees): the aircraft's figure */
export const AIM_RAD_PER_COUNT = 0.0022;
/** the aim never points more steeply than this, up or down */
export const AIM_PITCH_MAX = 1.15;

export interface Aim {
  /** the aim is steering (the pointer is locked and Mouse Aim is on) */
  on: boolean;
  /** where it points: a heading (as the flight's psi: from +z toward +x) and a slope (+ up), radians */
  yaw: number; pitch: number;
  /** the slope the animal is really flying, smoothed over a wingbeat or two */
  gamma: number;
  /** the nose it has found it needs to hold a slope (what a hand would hold on the key, learned as it flies) */
  trim: number;
  /** seconds since the hand last moved it */
  idle: number;
}

export const newAim = (): Aim => ({ on: false, yaw: 0, pitch: 0, gamma: 0, trim: 0, idle: 9 });

/** the aim onto the animal's own path (taking it up, a reset, the pointer just locked) */
export function seedAim(a: Aim, s: Flight, flying: boolean): void {
  const vh = Math.hypot(s.vx, s.vz);
  a.yaw = s.psi; a.gamma = flying && vh > 0.3 ? Math.atan2(s.vy, vh) : 0; a.pitch = clamp(a.gamma, -0.5, 0.5); a.trim = 0; a.idle = 9;
}

/** the hand moved the mouse (counts: right and DOWN positive, as the browser gives them) */
export function moveAim(a: Aim, dx: number, dy: number, sensitivity: number, invertY: boolean): void {
  if (dx === 0 && dy === 0) return;
  const k = AIM_RAD_PER_COUNT * sensitivity;
  // (a turn to the right lowers the heading: psi runs from +z toward +x, which is to the left of a view along +z)
  a.yaw = wrapPi(a.yaw - dx * k);
  a.pitch = clamp(a.pitch - dy * k * (invertY ? -1 : 1), -AIM_PITCH_MAX, AIM_PITCH_MAX);
  a.idle = 0;
}

/** per species: how far off its heading the aim must be for it to turn as hard as it can; and how hard it leans its
 *  nose on a slope that is not the aim's (per radian, at once) and how fast it learns the nose that holds one (per
 *  radian a second) */
export function aimLaw(sp: Species): { fullTurn: number; lean: number; learn: number; forget: number } {
  // a 'yaw' animal (the butterfly) turns its body: it closes on the aim in about a third of a second, so "as hard as
  // it can" begins where a third of a second of its turning rate would not be enough. A 'bank' animal (the Pteranodon)
  // rolls and lets the lift pull it round: full bank when the aim is 40 degrees off. Its path answers its nose slowly
  // (its long, slow rise and fall), so it learns slowly; the butterfly's answers within a wingbeat or two.
  // `forget`: how many times faster it gives up a nose it had learned for a slope the aim has left (what it holds
  // pushes one way, the aim now asks the other). A glider aimed at the horizon ends with its nose as high as it goes;
  // without this, an aim then lowered ten degrees found the nose still a third up seven seconds later and the path
  // hardly steeper (in a page, 2026-12-20: 10.5 to 10.9 m/s): learned at 0.5 it was unlearned at 0.5.
  return sp.control.turn === 'yaw'
    ? { fullTurn: sp.control.yawRate * 0.35, lean: 1.6, learn: 2.2, forget: 1 }
    : { fullTurn: 0.7, lean: 2.4, learn: 0.8, forget: 6 };
}

/** the most it heads off the aim to hold its track against a wind across it, rad (60 degrees) */
export const CRAB_MAX = Math.PI / 3;

/** how far to the left of the aim it must head for its track over the ground to lie along the aim, rad */
export function crabFor(s: Flight, yaw: number, drift?: { x: number; z: number } | null): number {
  if (!drift) return 0;
  // the wind's part across the aim, to the right of it (the right of a heading ψ is (−cos ψ, sin ψ))
  const across = drift.x * -Math.cos(yaw) + drift.z * Math.sin(yaw);
  const va = Math.max(Math.hypot(s.vx - drift.x, s.vz - drift.z), 1.5);
  return clamp(Math.asin(clamp(across / va, -1, 1)), -CRAB_MAX, CRAB_MAX);
}

/** the aim whose track the animal is already holding with the heading it has: yaw + crabFor(yaw) = its heading. What
 *  the aim is set to when it comes on, and while a turn key steers, so that neither moves the animal by itself. With
 *  no drift given it is the heading. (Where it is going over the ground with that heading in that wind: exact in a
 *  wind it can hold; in one it cannot, the aim it is sixty degrees off) */
export function aimOfHeading(s: Flight, drift?: { x: number; z: number } | null): number {
  if (!drift) return s.psi;
  const va = Math.max(Math.hypot(s.vx - drift.x, s.vz - drift.z), 1.5);
  const gx = va * Math.sin(s.psi) + drift.x, gz = va * Math.cos(s.psi) + drift.z;
  if (Math.hypot(gx, gz) < 1e-6) return s.psi;
  return wrapPi(s.psi - clamp(wrapPi(s.psi - Math.atan2(gx, gz)), -CRAB_MAX, CRAB_MAX));
}

/**
 * What the animal asks of its own wings to bring its path to the aim: `turn` (+ = to the right) and `pitch` (+ = nose
 * up), each −1..1 and never more. `dt` smooths the slope it measures and paces what it learns.
 *   turn    in proportion to how far the aim is off its heading, saturating: its turning rate and its bank stay its own
 *   pitch   it leans its nose by how far its real path is from the aim's slope, and keeps what it finds it needs: an
 *           animal with its wings working ends on the slope the aim has; one without the power for it (a glider aimed
 *           at the horizon) ends with its nose as high as its kind allows, and no higher, sinking below the aim
 */
export function steerToAim(sp: Species, s: Flight, a: Aim, dt: number, drift?: { x: number; z: number } | null): { turn: number; pitch: number } {
  const L = aimLaw(sp);
  // `drift`: the air's own movement over the ground where it is (given by an animal that holds its TRACK on the aim:
  // the butterfly). It heads far enough into the wind across the aim that where it GOES is where the aim points, as
  // insects flying near the ground do (by the ground moving under them: Srygley and Dudley 2008); a wind across it
  // that is most of its own speed it can only partly hold, and it is carried.
  const e = wrapPi(a.yaw + crabFor(s, a.yaw, drift) - s.psi); // + = where it should head is to the left
  const turn = clamp(-e / L.fullTurn, -1, 1);
  const vh = Math.hypot(s.vx, s.vz);
  const g = vh > 0.3 ? Math.atan2(s.vy, vh) : 0;
  a.gamma += (g - a.gamma) * (1 - Math.exp(-dt / 0.3));
  const off = a.pitch - a.gamma, raw = a.trim + L.lean * off;
  // (what it has learned stops growing when the nose is already as far as it goes that way)
  if (!((raw >= 1 && off > 0) || (raw <= -1 && off < 0))) a.trim = clamp(a.trim + L.learn * (a.trim * off < 0 ? L.forget : 1) * off * dt, -1, 1);
  return { turn, pitch: clamp(a.trim + L.lean * off, -1, 1) };
}
