// Rowing's calibration — the player's own reach and comfortable rate.
//
// Every number in the stroke is a fraction of the player's own range (docs/arcade/design/
// CORE_GAMEPLAY_LOOP.md, section 2). Prompt 01 The Verb owns the calibration object and the sea
// trial; until it lands this file keeps a default OF THE SAME SHAPE and learns from play, so that
// when 01's object exists rowing reads its `row` part instead and nothing else changes:
//
//   reach   the player's full reach along their stroke line, in arm lengths (the tracker's unit:
//           packages/body-input/src/stroke.ts). 0 = not known yet: the tracker then learns it
//           within the outing, never taking it to be less than its floor.
//   rate    their comfortable stroke rate, strokes a second
//
// Learnt from play as the design asks: a moving 80th percentile of the last sixty counted strokes'
// amplitudes (so the game grows with the player and never demands a reach they have not shown),
// and the median of their settled rates. Stored in the progress document's `row` section.
//
// THE SEA TRIAL, for 01: ROW_TRIAL below is the step rowing adds ("three long strokes"). Feed each
// counted stroke of it to a RowCalibrator and store result() as calibration.row.

export interface RowCalibration {
  reach: number;
  rate: number;
  /** how many strokes it is drawn from (under 12: too few to pin the reach) */
  strokes: number;
}

export const DEFAULT_ROW_CALIBRATION: RowCalibration = { reach: 0, rate: 24 / 60, strokes: 0 };

export const ROW_TRIAL = {
  id: 'row',
  say: 'Three long strokes. Reach as far forward as you can, then pull your hands to your ribs.',
  strokes: 3,
} as const;

const KEEP = 60;

export class RowCalibrator {
  private amps: number[] = [];
  private rates: number[] = [];
  private seen = 0;

  constructor(from?: Partial<RowCalibration> & { amps?: number[]; rates?: number[] }) {
    if (from?.amps) this.amps = from.amps.slice(-KEEP);
    if (from?.rates) this.rates = from.rates.slice(-KEEP);
    this.seen = from?.strokes ?? this.amps.length;
  }

  /** a counted stroke: its amplitude along the stroke line (arm lengths) and the rate it was rowed at (strokes a second) */
  add(amp: number, rate: number): void {
    if (!(amp > 0.15) || amp > 1.6) return;
    this.amps.push(Math.round(amp * 1000) / 1000);
    if (this.amps.length > KEEP) this.amps.shift();
    if (rate > 0.2 && rate < 1.1) { this.rates.push(Math.round(rate * 1000) / 1000); if (this.rates.length > KEEP) this.rates.shift(); }
    this.seen++;
  }

  result(): RowCalibration {
    const pct = (a: number[], p: number): number => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.round(p * (s.length - 1)))]; };
    return { reach: this.amps.length >= 3 ? pct(this.amps, 0.8) : 0, rate: this.rates.length >= 3 ? pct(this.rates, 0.5) : DEFAULT_ROW_CALIBRATION.rate, strokes: this.seen };
  }

  /** what to keep in the progress document */
  store(): { amps: number[]; rates: number[]; strokes: number } {
    return { amps: this.amps.slice(), rates: this.rates.slice(), strokes: this.seen };
  }
}

/** the reach to give the tracker for this outing: the calibrated one once there is enough to go on, else 0 (learn) */
export function reachFor(c: RowCalibration): number {
  return c.strokes >= 12 && c.reach >= 0.5 ? Math.min(c.reach, 1.3) : 0;
}
