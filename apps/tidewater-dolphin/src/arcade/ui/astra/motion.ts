// The Enhanced style's motion (07 Glass). Enhanced is Astra at rest: the same colour, the same milk,
// the same surface. Its extra character lives in narrow edges and in short interactions that can be
// interrupted at any moment: the chosen lens of a few stretches toward a new choice and gathers
// itself there, a pressed control gives and springs back, and a rim bends its rays a little harder
// while it is moving. Nothing here knows about the page: springs, and what they do to a box.

/** a damped spring toward a target that may change at any time (that is what makes it interruptible) */
export class Spring {
  v = 0;
  constructor(public x = 0) {}
  step(target: number, dt: number, stiffness: number, damping: number): number {
    let t = Math.min(Math.max(dt, 0), 0.1);
    while (t > 1e-6) {
      const h = Math.min(t, 1 / 240);
      this.v += (stiffness * (target - this.x) - damping * this.v) * h;
      this.x += this.v * h;
      t -= h;
    }
    return this.x;
  }
  snap(x: number): void { this.x = x; this.v = 0; }
}

export interface Box { x0: number; y0: number; x1: number; y1: number }
/** bend: how much harder the edge bends its rays (0 = Astra). glint: a thin light on the rim (0 = Astra). */
export interface Moved extends Box { bend: number; glint: number }

const clamp01 = (v: number): number => Math.min(1, Math.max(0, v));

/** The chosen one of a few. When the choice changes, the edge on the side of the new choice sets off
 *  quickly and the edge behind follows: the lens stretches toward the choice, thins a little as it
 *  does, and settles with one small overshoot. Its rim bends harder for as long as it is moving. */
export class TravellingLens {
  private a = new Spring();
  private b = new Spring();
  private has = false;
  private dir = 0;
  private last: Box = { x0: 0, y0: 0, x1: 0, y1: 0 };

  /** units are whatever the boxes are in; `speedRef` is the speed (units a second) at which the rim is at its strongest */
  /** `track`: the row the lens lives in. It never leaves it: what would carry it past the end swells it a little instead. */
  step(target: Box, dt: number, reduced: boolean, speedRef = 1400, track: Box | null = null): Moved {
    const moved = Math.abs(target.x0 - this.last.x0) > 0.5 || Math.abs(target.x1 - this.last.x1) > 0.5;
    const otherRow = Math.abs(target.y0 - this.last.y0) > 2 || Math.abs(target.y1 - this.last.y1) > 2;
    if (!this.has || reduced || otherRow) {
      // reduced motion: the same choice, shown at once
      this.a.snap(target.x0); this.b.snap(target.x1); this.has = true; this.dir = 0; this.last = { ...target };
      return { ...target, bend: 0, glint: 0 };
    }
    if (moved) { this.dir = Math.sign((target.x0 + target.x1) - (this.a.x + this.b.x)); this.last = { ...target }; }
    const lead = { k: 520, c: 34 }, trail = { k: 210, c: 26 };
    const L = this.dir < 0 ? lead : trail, R = this.dir > 0 ? lead : trail;
    this.a.step(target.x0, dt, L.k, L.c);
    this.b.step(target.x1, dt, R.k, R.c);
    const tw = target.x1 - target.x0, th = target.y1 - target.y0;
    // never thinner than most of itself, never inside out
    let x0 = this.a.x, x1 = this.b.x;
    if (x1 - x0 < 0.7 * tw) { const m = (x0 + x1) / 2; x0 = m - 0.35 * tw; x1 = m + 0.35 * tw; }
    let swell = 0;
    if (track) {
      const over = Math.max(0, x1 - track.x1, track.x0 - x0);
      if (over > 0) { x0 = Math.max(x0, track.x0); x1 = Math.min(x1, track.x1); swell = Math.min(0.06 * th, 0.4 * over); }
    }
    const stretch = clamp01(((x1 - x0) / Math.max(1, tw) - 1) / 1.5);
    const thin = 0.09 * th * stretch - swell;
    const speed = Math.max(Math.abs(this.a.v), Math.abs(this.b.v));
    const m = clamp01(speed / speedRef);
    if (m < 0.004 && Math.abs(x0 - target.x0) < 0.05 && Math.abs(x1 - target.x1) < 0.05) { this.a.snap(target.x0); this.b.snap(target.x1); this.dir = 0; return { ...target, bend: 0, glint: 0 }; }
    return { x0, y0: target.y0 + thin, x1, y1: target.y1 - thin, bend: 1.8 * m, glint: 0.45 * m };
  }
}

/** A control under a finger, a key or a held pose: it gives quickly, and on release springs back
 *  once past its rest. `give` is how far its edge moves in (negative: it swells), 0..1 of the most. */
export class Press {
  private s = new Spring();
  step(down: boolean, dt: number, reduced: boolean): { give: number; bend: number; glint: number } {
    if (reduced) {
      // reduced motion: pressed is a steady lit rim, nothing moves
      this.s.snap(down ? 1 : 0);
      return { give: 0, bend: 0, glint: down ? 0.22 : 0 };
    }
    const x = this.s.step(down ? 1 : 0, dt, down ? 900 : 380, down ? 48 : 17);
    if (!down && Math.abs(x) < 0.002 && Math.abs(this.s.v) < 0.02) { this.s.snap(0); return { give: 0, bend: 0, glint: 0 }; }
    return { give: x, bend: 0.9 * Math.max(0, x), glint: Math.min(0.3, Math.abs(this.s.v) * 0.02) };
  }
}

/** a pane arriving or leaving: its edge bends harder the less of it is there, and relaxes as it lands */
export function arriving(presence: number, reduced: boolean): number {
  return reduced ? 0 : 1.3 * (1 - clamp01(presence));
}
