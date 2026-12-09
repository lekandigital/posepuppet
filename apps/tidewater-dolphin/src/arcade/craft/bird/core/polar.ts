// The steady glide of a species, worked out from its definition: what the tests hold against the
// published figures, and what the species record prints. Pure numbers.

import { G0, RHO, type Species } from './types';
import { wingOf } from './flight';

export interface Polar {
  /** m/s at the stall (level flight, the wing as held) */
  stall: number;
  /** best glide: airspeed, ratio */
  bestV: number; ratio: number;
  /** least sink: m/s down, and the airspeed it is flown at */
  minSink: number; minSinkV: number;
  /** wing loading N/m², aspect ratio */
  loading: number; aspect: number;
}

export function polarOf(sp: Species, open = 1, camber = 0): Polar {
  const w = wingOf(sp, open, camber), W = sp.massKg * G0;
  const stall = Math.sqrt((2 * W) / (RHO * w.area * w.clMax));
  let bestV = 0, ratio = 0, minSink = 1e9, minSinkV = 0;
  for (let cl = w.clMax; cl > 0.05; cl -= 0.005) {
    const cd = w.cdProfile + w.cdBody + w.ki * cl * cl;
    const v = Math.sqrt((2 * W) / (RHO * w.area * cl));
    const r = cl / cd, sink = v / Math.hypot(r, 1);
    if (r > ratio) { ratio = r; bestV = v; }
    if (sink < minSink) { minSink = sink; minSinkV = v; }
  }
  return { stall, bestV, ratio, minSink, minSinkV, loading: W / w.area, aspect: (w.span * w.span) / w.area };
}

/** a steady circle at `bankRad`, flown at the least-sink lift coefficient: radius, airspeed, sink */
export function circleOf(sp: Species, bankRad: number, open = 1, camber = 0): { radius: number; v: number; sink: number; seconds: number } {
  const p = polarOf(sp, open, camber), c = Math.cos(bankRad);
  const v = p.minSinkV / Math.sqrt(c), sink = p.minSink / Math.pow(c, 1.5);
  const radius = (v * v) / (G0 * Math.tan(bankRad));
  return { radius, v, sink, seconds: (2 * Math.PI * radius) / v };
}

/** the power needed to hold level flight at the best-glide speed, W (what flapping has to supply) */
export function levelPowerOf(sp: Species): number {
  const p = polarOf(sp);
  return (sp.massKg * G0 * p.bestV) / p.ratio;
}
