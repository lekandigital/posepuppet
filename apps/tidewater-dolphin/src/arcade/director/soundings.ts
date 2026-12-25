// The current's soundings of the sea — where the water stands along the light and under Luma, with
// however few of the engine's water-query points there are to be had. Pure logic over a small view
// of the query, so it is tested without a browser.
//
// Tidewater's water query has 64 points for the whole game and throws when they are spent. On its
// own branch the director asked for nine (one under Luma, eight along the ribbon) and got them. In
// a build with every lane 62 are taken before the director installs and its nine were REFUSED on
// every load: the light and Luma rode at the mean level of a sea that stands 0.4 to 1 m either way
// (10 First Light, COORDINATION/REQUESTS.md, 2026-12-25 00:19). So:
//
//   take what there is     nine if they can be had, else six, four, three, two or one. Two is
//                          enough for the current to read well.
//   share them in time     one point stays under Luma (a body riding the surface wants a fresh
//                          answer); the others go round the places along the ribbon, moving on each
//                          time the query answers (it answers every few frames, and says where each
//                          answer was asked: resultInputs).
//   keep what was learned  an answer is kept as a sounding AT THE PLACE IT WAS TAKEN, for a short
//                          while; the height anywhere is read from the soundings near it. Nothing is
//                          matched by index, so it does not matter how many points there are or how
//                          the places move with the player.
//
// With no point at all it still answers: null, and the caller uses the mean level, as before.

export interface QueryLike {
  allocate(name: string, n: number): number;
  setPoint(i: number, x: number, z: number): void;
  /** four numbers a point: height, nx, nz, floor */
  cpu: Float32Array;
  cpuValid: boolean;
  /** the points the latest answer was asked at (four numbers a point: x, z, …) */
  resultInputs?: Float32Array;
  /** counts answers */
  version?: number;
}

/** the sizes asked for, in turn, until one is given */
export const SOUNDING_SIZES = [9, 6, 4, 3, 2, 1] as const;
/** a sounding is used for this many answers of the query (about a second), then forgotten */
const KEEP_ANSWERS = 16;
const KEEP_MOST = 40;
/** a sounding says something about the sea within this of where it was taken, metres */
export const SOUNDING_REACH_M = 16;

interface Sounding { x: number; z: number; h: number; v: number }

export class Soundings {
  /** points held (0: none could be had) and the first of them */
  slots = 0;
  first = -1;
  /** the sea under Luma, as last answered (null: not known) */
  lumaH: number | null = null;
  private kept: Sounding[] = [];
  private cursor = 0;
  private seen = -1;
  private luma: { x: number; z: number } | null = null;
  private pts: { x: number; z: number }[] = [];
  /** which wanted place each held point was last put at: −1 Luma's, else an index into the places */
  private sent: { x: number; z: number; luma: boolean }[] = [];
  private answers = 0;
  private turn = 0;

  /** Take what the query will give. Returns how many points were had (0 if it is full or absent). */
  claim(q: QueryLike | null | undefined, name = 'current', sizes: readonly number[] = SOUNDING_SIZES): number {
    if (!q || this.slots > 0) return this.slots;
    for (const n of sizes) {
      try { this.first = q.allocate(name, n); this.slots = n; break; } catch { /* that many are not to be had: fewer */ }
    }
    if (this.slots > 0) this.sent = Array.from({ length: this.slots }, () => ({ x: 0, z: 0, luma: false }));
    return this.slots;
  }

  /** Where heights are wanted this frame: under Luma (null: she is not about), and at places along the current. */
  want(luma: { x: number; z: number } | null, pts: { x: number; z: number }[]): void {
    this.luma = luma;
    this.pts = pts;
  }

  /** Before the water query runs: put the held points where they are wanted. */
  issue(q: QueryLike | null | undefined): void {
    if (!q || this.slots <= 0) return;
    const n = this.pts.length;
    // with two points or more, the first is always Luma's; with one, she and the ribbon take turns
    const lumaSlots = this.luma ? (this.slots >= 2 ? 1 : this.turn % 2 === 0 || n === 0 ? 1 : 0) : 0;
    for (let s = 0; s < this.slots; s++) {
      const snt = this.sent[s];
      if (s < lumaSlots && this.luma) { snt.x = this.luma.x; snt.z = this.luma.z; snt.luma = true; }
      else if (n > 0) { const p = this.pts[(this.cursor + s - lumaSlots + n * 4) % n]; snt.x = p.x; snt.z = p.z; snt.luma = false; }
      else if (this.luma) { snt.x = this.luma.x; snt.z = this.luma.z; snt.luma = true; }
      q.setPoint(this.first + s, snt.x, snt.z);
    }
  }

  /** Each frame: take an answer if there is a new one, and move the ribbon's points on. True if one was taken. */
  take(q: QueryLike | null | undefined): boolean {
    if (!q || this.slots <= 0 || !q.cpuValid) return false;
    const v = q.version ?? this.seen + 1;
    if (v === this.seen) return false;
    this.seen = v;
    this.answers++;
    const ri = q.resultInputs;
    let ribbon = 0;
    for (let s = 0; s < this.slots; s++) {
      const k = (this.first + s) * 4;
      const h = q.cpu[k];
      // where this answer was asked (the query says; an engine that does not is taken at its word for where the point was last put)
      const x = ri ? ri[k] : this.sent[s].x, z = ri ? ri[k + 1] : this.sent[s].z;
      const wasLuma = this.sent[s].luma && Math.hypot(x - this.sent[s].x, z - this.sent[s].z) < 30;
      if (!wasLuma) ribbon++;
      if (!Number.isFinite(h) || !Number.isFinite(x) || !Number.isFinite(z)) continue;
      // (an answer at the world's origin from before the point was first put anywhere is nothing)
      if (x === 0 && z === 0 && this.answers <= 2) continue;
      if (wasLuma) this.lumaH = h;
      this.kept.push({ x, z, h, v: this.answers });
    }
    // the ribbon's points move on to the next places; with one point, the turn passes
    if (this.pts.length) this.cursor = (this.cursor + Math.max(1, ribbon)) % this.pts.length;
    this.turn++;
    // forget what is old
    const oldest = this.answers - KEEP_ANSWERS;
    if (this.kept.length > KEEP_MOST || (this.kept.length && this.kept[0].v < oldest)) this.kept = this.kept.filter((k2) => k2.v >= oldest).slice(-KEEP_MOST);
    return true;
  }

  /** The sea's height at a place, from the soundings near it (the nearer and the newer count for
   *  more). Null: nothing is known near there, and the caller uses the mean level. */
  at(x: number, z: number): number | null {
    let sum = 0, w = 0;
    for (const k of this.kept) {
      const d = Math.hypot(k.x - x, k.z - z);
      if (d > SOUNDING_REACH_M) continue;
      const wt = (1 / (1 + (d * d) / 16)) * (1 / (1 + (this.answers - k.v) * 0.25));
      sum += k.h * wt; w += wt;
    }
    return w > 0 ? sum / w : null;
  }

  /** for the harness: how many points are held, how many soundings are in hand, how many answers have come */
  state(): { slots: number; soundings: number; answers: number; luma: number | null } {
    return { slots: this.slots, soundings: this.kept.length, answers: this.answers, luma: this.lumaH === null ? null : Math.round(this.lumaH * 100) / 100 };
  }
}
