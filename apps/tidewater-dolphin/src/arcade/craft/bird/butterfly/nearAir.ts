// The air as an insect a few centimetres across meets it within a few metres of the ground: the butterfly's own
// reading of the shared air (core/air.ts), which is built for a flier of six metres at fifty to two hundred.
// Nothing here changes that air or is read by any other animal: the craft hands each sample to `nearGround` after the
// shared model has made it, and adds `bankLee` to what keeps the wind off it.
//
// Why (2026-12-22, from flying the finished bay: 08's records and docs/arcade/05-bird.md): in the ordinary breeze a
// monarch that left the lighthouse's rail could reach no flower and could not come back. Three things of the air
// were wrong at its size, and each made that worse than the place itself does:
//
//   the air's rise over a slope   was the WHOLE breeze's speed up the slope under the animal, measured over three
//                                 metres of ground, at any height: 1.3 m/s of rising air a hand above a bank where
//                                 the air itself moves at 2.5 m/s, and two metres a second up or down over every
//                                 wrinkle of the ground from ten metres above it. Air over ground follows the ground:
//                                 it rises at ITS OWN speed there times the slope, and from higher up only ground of
//                                 a size to match that height is felt at all.
//   rising air off warm ground    was as strong two metres over the grass as twenty: 2 m/s under a high sun, three
//                                 times what a monarch sinks at. The ground stops air moving through it: a plume
//                                 gathers speed with height, and within a few metres of the ground it is hardly
//                                 begun.
//   the lee of a bank             did not exist under forty metres: only the island's own wake was known. A hummock
//                                 or a knoll ten metres upwind keeps the wind off what flies low behind it, and that
//                                 is where a small flier goes in a breeze.
//
// What is NOT done here: the breeze is not turned down. At ten metres over open ground it is the game's own, and a
// monarch cannot fly against it there (it cruises at 4.5 m/s; Gibo and Pallett: in headwinds monarchs flap within a
// metre of the ground, or sit it out). What changes is how the air is slack and still near the ground and behind
// things, which is where the real one flies ("the flight boundary layer": Taylor 1974; Srygley and Dudley 2008).
// Pure numbers.

import { windProfile } from '../core/air';
import { clamp, type AirSample } from '../core/types';

/** how far upwind a bank is looked for, m (the island's own wake, from 40 m out, is core/air.ts's `leeOf`) */
const BANK_REACH = [3, 6, 12, 24];
/** the most of the wind a bank keeps off */
const BANK_MOST = 0.75;
/** rising air off warm ground is whole from this height above the ground, m */
export const PLUME_WHOLE_M = 20;

/**
 * 0..1 of the wind kept off a point by ground that stands above it within 24 m upwind: the lee of a bank, a hummock,
 * the back of a knoll. (ux, uz): the unit vector pointing UPWIND. Ground upwind standing above the point at one in
 * four or more: three quarters of the wind is kept off; level with it or below: none. [modelled, as `leeOf` is]
 */
export function bankLee(ground: (x: number, z: number) => number, x: number, y: number, z: number, ux: number, uz: number): number {
  let t = -1;
  for (const d of BANK_REACH) { const s = (Math.max(ground(x + ux * d, z + uz * d), 0) - y) / d; if (s > t) t = s; }
  const k = clamp((t + 0.03) / 0.28, 0, 1);
  return BANK_MOST * k * k * (3 - 2 * k);
}

/**
 * Makes a sample of the shared air what a butterfly near the ground meets, in place: the rise of the air over
 * sloping ground and the rising air off warm ground (the mean wind, its shelter and the gusts are left as they are).
 * `a`: the sample as core/air.ts made it at (x, y, z); `wind`: the game's wind at ten metres.
 */
export function nearGround(a: AirSample, ground: (x: number, z: number) => number, x: number, y: number, z: number, wind: { x: number; z: number }, slopeScaleM: number): void {
  const g = ground(x, z), surface = Math.max(g, 0), agl = Math.max(y - surface, 0);
  // how much of the ten-metre wind is here: its fall toward the ground, less what stands in its way
  const here = clamp(windProfile(agl, g > 0.3) * (1 - a.shelter), 0, 1);
  // the slope the air at this height follows: the ground's, over a length that grows with the height above it
  const L = clamp(2.5 * agl, slopeScaleM, 40);
  const gx = (Math.max(ground(x + L, z), 0) - Math.max(ground(x - L, z), 0)) / (2 * L);
  const gz = (Math.max(ground(x, z + L), 0) - Math.max(ground(x, z - L), 0)) / (2 * L);
  const up = clamp(wind.x * gx + wind.z * gz, -6, 6) * here;
  // (down a lee slope the flow has left the ground: it sinks less than it rose, as in the shared air)
  const ridge = (up > 0 ? up : 0.4 * up) * Math.exp(-agl / 70);
  const thermal = a.thermal * Math.min(1, Math.sqrt(agl / PLUME_WHOLE_M));
  a.y += ridge - a.ridge + (thermal - a.thermal);
  a.ridge = ridge; a.thermal = thermal;
}
