// Which of the engine's water-query points the skim asks through. Pure logic over a small view of the query (no
// engine, no DOM): tested in test/arcade/flight/points.ts.
//
// Tidewater answers 64 points a frame for the whole game and throws when a 65th is asked for. In a build with every
// lane (First Light's candidate A, 2026-12-24) 62 were taken before 02's director asked for its nine, and they were
// refused on every load: the current's light rode at the mean level of a sea that stands half a metre either way.
// Eight of the 62 were the skim's, taken when the game loaded, and MEASURED IDLE in every state but one: an aircraft in
// hand, in the air, under thirty metres (04's probe of 2026-12-25 on candidate A, both worlds: not one of the eight is
// set at rest, with a boat or an animal in hand, or with an aircraft boarded at her berth). So, by the budget settled
// with 03, 02 and 10 that day (COORDINATION/DECISIONS.md):
//
//   nothing is taken at load      the director then finds its nine free.
//   while the skim is live        it asks through the LAST EIGHT of the points named `current`, and leaves the first
//                                 (Luma's; with no Luma about, 02's soundings send it round the ribbon's places).
//   when it is not                it sets nothing: the current's own places are asked again the next frame.
//
// A loan is safe because neither side knows a point by its number: the skim's SeaPatch keeps an answer at the place the
// query says it was asked (resultInputs), and so do 02's soundings. An answer read from the other's turn is the true
// sea at a true place. Who asks is the frame's order: the director's system sets its points in queueQueries (order
// 60), the flight's `flight-sea` after it (order 70), on live frames only.
//
// With no `current` (02 absent, or refused) the skim takes points of its own the first time it is live, from what is
// free: up to ten, leaving two for whoever comes later. With fewer than three in all it has none, and the flight layer
// flies on the one height the fleet keeps under her, as it always could.

export interface QueryLike {
  count: number;
  slots: Map<string, { start: number; n: number }>;
  allocate(name: string, n: number): number;
  setPoint(i: number, x: number, z: number): void;
}

export const SEA_POINTS = {
  /** the engine's points in all */
  all: 64,
  /** whose points are asked through while the skim is live, and how many of its first are never touched */
  lender: 'current', keep: 1,
  /** how many the skim asks through (the M.33: six along her keel and one under each tip float; a racer: four along each float) */
  want: 8,
  /** its own, when there is nobody to borrow from: up to this many, leaving `spare` free */
  most: 10, spare: 2,
  /** fewer than this in all and it has none */
  least: 3,
  /** the name its own are taken under */
  name: 'flight-skim',
} as const;

export class SeaPoints {
  /** the points asked through on the last live frame: indices into the engine's 64 (empty: none to be had) */
  idx: number[] = [];
  /** how many of them are its own, how many are lent, and by whom */
  own = 0; lent = 0; from: string | null = null;
  private first = -1;
  private claimed = false;

  /** The points to ask through now. Call it only on a frame the skim is live: the first call takes its own (if any). */
  use(q: QueryLike | null | undefined): number[] {
    const P = SEA_POINTS, idx = this.idx;
    idx.length = 0;
    if (!q) { this.lent = 0; this.from = null; return idx; }
    const lender = q.slots.get(P.lender);
    const lendable = lender ? Math.max(lender.n - P.keep, 0) : 0;
    if (!this.claimed) {
      // once, the first time she is low: by now every module has installed and taken what it takes
      this.claimed = true;
      const free = P.all - q.count;
      const n = Math.min(lender ? Math.max(P.want - lendable, 0) : P.most, free - P.spare);
      // (none is taken that could not be used: with what can be borrowed it must come to a patch of sea)
      if (n >= 1 && n + Math.min(Math.max(P.want - n, 0), lendable) >= P.least) { try { this.first = q.allocate(P.name, n); this.own = n; } catch { this.first = -1; this.own = 0; } }
    }
    for (let i = 0; i < this.own; i++) idx.push(this.first + i);
    const b = lender ? Math.min(Math.max(P.want - this.own, 0), lendable) : 0;
    for (let i = 0; i < b; i++) idx.push(lender!.start + lender!.n - b + i);
    this.lent = b; this.from = b > 0 ? P.lender : null;
    if (idx.length < P.least) { idx.length = 0; this.lent = 0; this.from = null; }
    return idx;
  }

  /** She is not low (or not flying): nothing is asked through, and nothing is lent. */
  rest(): void { this.idx.length = 0; this.lent = 0; this.from = null; }

  /** for the harness: what the skim holds and what it is lent */
  state(): { points: number; own: number; lent: number; from: string | null } {
    return { points: this.idx.length, own: this.own, lent: this.lent, from: this.from };
  }
}
