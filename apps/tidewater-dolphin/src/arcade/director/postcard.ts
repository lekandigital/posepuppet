// The postcard — the best moment of an outing as one still image, with its number. Taken at the
// top of the best leap, or failing that the outing's best view (a place seen for the first time,
// an event's finish, the arrival home). ONE still, kept only for this visit: no video is captured
// and nothing is stored (the document remembers what it was and its number, not the picture).
//
// The still is the game's own canvas as it stood that frame: the interface is not in it.

export interface Moment { image: string | null; what: string; number: number; unit: string; kind: string }

const W = 640, H = 360;

export class Postcard {
  best: (Moment & { score: number }) | null = null;
  private work: HTMLCanvasElement | null = null;

  constructor(private source: () => HTMLCanvasElement | null) {}

  reset(): void { this.best = null; }

  /** Offer a moment. It is taken (the frame just drawn is copied) only if it beats the one in hand.
   *  Call after the frame has been rendered. */
  offer(score: number, what: string, number: number, unit: string, kind: string): boolean {
    if (this.best && score <= this.best.score) return false;
    let image: string | null = null;
    try {
      const src = this.source();
      if (src && src.width > 0) {
        // a canvas of our own that is never put in the page: it only holds the copy
        const c = this.work ?? (this.work = document.createElement('canvas'));
        c.width = W; c.height = H;
        const ctx = c.getContext('2d');
        if (ctx) { ctx.drawImage(src, 0, 0, W, H); image = c.toDataURL('image/jpeg', 0.82); }
      }
    } catch {
      image = null; // (a browser that will not read the canvas back: the moment keeps its words and its number)
    }
    this.best = { score, image, what, number, unit, kind };
    return true;
  }

  moment(): Moment | null {
    return this.best ? { image: this.best.image, what: this.best.what, number: this.best.number, unit: this.best.unit, kind: this.best.kind } : null;
  }
}
