// The last leap, as the game measured it (07 Glass). Pure: tested in Node.
//
// The approved design draws a leap as fourteen heights 150 ms apart (its teaching guide is such a list: model.ts
// TARGET). Its own leaps were made by a small formula in the prototype. The game's are measured: once a frame the
// interface reads the swim simulation's own state (the dolphin's height and the mean waterline: the same two numbers
// 01's Breach scores a jump from) and keeps the last few seconds. When a leap lands, the 1.95 seconds that END AT
// ITS TOP are cut out on the guide's grid, so the measured curve and the guide are compared top to top, as the
// design draws them. Nothing is constructed: a leap with less than 1.95 s of record behind its top gives no trace,
// and the panel then shows the guide alone.
//
// The three meters are measurements of that same leap against the guide's own figures, so that the white mark (68%)
// is the guide:
//   Swim   how hard the kick was being worked in the three seconds before the dive: the swim controls' own effort
//          figure, 0..1 (1 is a full cruise kick)
//   Dive   the deepest point below the waterline, against the guide's 1.12 m
//   Burst  the top of the leap above the waterline, against the guide's 1.39 m
// The tier is the kick tier the game itself last gave (01's ring: Ripple, Swell, Surge); a build without 01 gives none.

import { TARGET, METER_TARGET, type Attempt } from './model';

export const STEP_S = 0.15;
export const SPAN_S = STEP_S * (TARGET.length - 1);
const KEEP_S = 8;
/** a rise of less than this is not a leap (01's own threshold: play/breach.module.ts) */
export const MIN_LEAP_M = 0.2;
const GUIDE_DEPTH_M = -Math.min(...TARGET);
const GUIDE_PEAK_M = Math.max(...TARGET);
const TIERS = ['', 'Ripple', 'Swell', 'Surge'];

interface Sample { t: number; h: number; effort: number }

export class LeapRecorder {
  private buf: Sample[] = [];
  private air = false;
  private peak = 0;
  private peakT = 0;
  private tier = 0;
  /** the last leap with a whole record behind it, or null */
  last: Attempt | null = null;
  /** leaps seen since the last reset (with or without a trace) */
  leaps = 0;

  reset(): void { this.buf = []; this.air = false; this.last = null; this.leaps = 0; this.tier = 0; }

  /** once a frame while the player is the dolphin: simulation time (s), height above the mean waterline (m),
   *  whether the simulation says airborne, the kick effort 0..1, and the game's kick tier 0..3 if it has one */
  sample(t: number, h: number, airborne: boolean, effort: number, tier = 0): void {
    if (!Number.isFinite(t) || !Number.isFinite(h)) return;
    const lastT = this.buf.length ? this.buf[this.buf.length - 1].t : -Infinity;
    if (t < lastT) { this.buf = []; this.air = false; } // the simulation started again
    if (t === lastT) return;
    this.buf.push({ t, h, effort: Math.min(1, Math.max(0, effort || 0)) });
    while (this.buf.length && this.buf[0].t < t - KEEP_S) this.buf.shift();
    if (tier > 0) this.tier = tier;
    if (airborne) {
      if (!this.air) { this.air = true; this.peak = h; this.peakT = t; }
      else if (h > this.peak) { this.peak = h; this.peakT = t; }
    } else if (this.air) {
      this.air = false;
      if (this.peak > MIN_LEAP_M) { this.leaps++; this.last = this.cut() ?? this.last; }
    }
  }

  private at(t: number): number | null {
    const b = this.buf;
    if (!b.length || t < b[0].t || t > b[b.length - 1].t) return null;
    let i = b.length - 1;
    while (i > 0 && b[i - 1].t >= t) i--;
    if (i === 0) return b[0].h;
    const a = b[i - 1], c = b[i], f = c.t === a.t ? 0 : (t - a.t) / (c.t - a.t);
    return a.h + (c.h - a.h) * f;
  }

  /** the 1.95 s that end at the top of the leap, on the guide's grid */
  private cut(): Attempt | null {
    const start = this.peakT - SPAN_S;
    const samples: number[] = [];
    for (let i = 0; i < TARGET.length; i++) {
      const h = this.at(i === TARGET.length - 1 ? this.peakT : start + i * STEP_S);
      if (h === null) return null;
      samples.push(Math.round(h * 100) / 100);
    }
    const low = Math.min(...samples);
    const lowT = start + samples.indexOf(low) * STEP_S;
    const before = this.buf.filter((s) => s.t >= lowT - 3 && s.t <= lowT);
    const effort = before.length ? before.reduce((sum, s) => sum + s.effort, 0) / before.length : 0;
    const clamp = (v: number): number => Math.min(1, Math.max(0, v));
    return {
      samples,
      meters: [clamp(effort), clamp((Math.max(0, -low) / GUIDE_DEPTH_M) * METER_TARGET), clamp((Math.max(0, this.peak) / GUIDE_PEAK_M) * METER_TARGET)],
      tier: TIERS[Math.min(3, Math.max(0, Math.round(this.tier)))] ?? '',
    };
  }
}
