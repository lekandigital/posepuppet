// Run and the power ten — rowing's share of the grammar every body in Tidewater has: rhythm builds,
// a big move releases, a glide recovers (docs/arcade/design/GAME_DESIGN.md, sections 5 and 6).
//
//   RUN is what long, steady strokes build: the boat carries further between strokes. It is one
//   number, 0..1, in the same three tiers the dolphin's surge has, published as `row:run` so that
//   the sound and the interface answer a rower exactly as they answer a swimmer. Each counted stroke
//   moves the run toward that stroke's quality (its length against the player's own reach, the
//   hinge, the steadiness of the rhythm: packages/body-input/src/stroke.ts), so:
//     a whole, steady stroke (quality about 1)            settles in the top tier
//     full-length arms only, legs in view (about 0.7)     settles in the second
//     half-length (about 0.4)                             never passes the first
//   and stopping lets it drain in about eight seconds.
//
//   THE POWER TEN is the release: ten strokes, each scored on its length, the boat given a little
//   more of the rower's force for every one that is full length, and the boat's speed at the tenth
//   as the number. It is armed by reaching the top tier and begun by lifting the rate (or by an
//   event, or the button); it spends the run, and the boat glides.
//
// Pure numbers: no engine, no DOM. Tested in test/arcade/row/run.ts.

export const RUN = {
  /** run at which tier 1, 2 and 3 begin */
  tiers: [0.25, 0.5, 0.78] as const,
  /** a tier is kept until the run falls this far under its threshold */
  hysteresis: 0.04,
  /** how far a stroke moves the run toward its own quality: up, and down */
  gainUp: 0.22,
  gainDown: 0.3,
  /** drain per second: while rowing (between strokes), and when not */
  drainRowing: 0.012,
  drainResting: 0.08,
  /** the hull's forward resistance at full run (1 = no help) */
  dragAtFull: 0.86,
  ten: {
    strokes: 10,
    /** a stroke of at least this length is "full" and is given the extra force */
    fullLength: 0.85,
    boost: 1.22,
    /** lifting the rate begins an armed ten: two strokes running that average this much over the
     *  settled rate, or one stroke this much over it (liftOne). The stroke that shows the lift is
     *  the first of the ten */
    lift: 1.1,
    liftOne: 1.18,
    /** no stroke for this long abandons it (s) */
    abandonS: 4.5,
    /** what is left of the run afterwards, and how long before another can be armed (s) */
    runAfter: 0.3,
    cooldownS: 15,
  },
};

export type Tier = 0 | 1 | 2 | 3;

export interface StrokeFact {
  quality: number; length: number; speed: number;
  /** the tracker's stroke rate, strokes a second (smoothed over the last few strokes) */
  rate: number;
  /** this stroke's own rate: one over the time since the stroke before (absent: the smoothed rate is used) */
  inst?: number;
}
export interface TenStroke { n: number; quality: number; length: number; speed: number; full: boolean }
export interface TenResult { speed: number; meanLength: number; full: number; strokes: TenStroke[]; seconds: number }

/** what a stroke changed, for whoever publishes events */
export interface RunChange {
  tier?: { tier: Tier; direction: 'up' | 'down' };
  armed?: boolean;
  tenBegan?: boolean;
  tenStroke?: TenStroke;
  tenDone?: TenResult;
  tenAbandoned?: boolean;
}

export class Run {
  run = 0;
  tier: Tier = 0;
  /** the top tier has been reached: a power ten is there for the taking */
  armed = false;
  cooldown = 0;
  /** the settled stroke rate (strokes a second) */
  baseRate = 0;
  /** the settled rate when the ten was armed: the lift is measured against this, not against a
   *  rate that follows the rower up (measured headless: nine seconds from lifting the rate to the
   *  first stroke of the ten, with a base that kept following) */
  armRate = 0;
  private prevInst = 0;
  ten: { strokes: TenStroke[]; t: number; idle: number } | null = null;
  lastTen: TenResult | null = null;
  /** when true, reaching the top tier does not arm a ten (an event that wants steady rowing) */
  noTen = false;

  /** the hull's forward resistance, as a share of its own */
  dragScale(): number {
    const k = Math.min(Math.max((this.run - RUN.tiers[0]) / (1 - RUN.tiers[0]), 0), 1);
    return 1 - (1 - RUN.dragAtFull) * k;
  }

  /** the share of a person's force the next stroke is given */
  effort(quality: number, length: number): number {
    // steeply: a whole stroke is given a person's whole force, an arms-only one about half, a
    // half-length one a fifth (a camera cannot see force; this is what the stroke looked like)
    const q = Math.min(Math.max(quality, 0), 1);
    const base = 0.1 + 0.9 * q * q;
    return this.ten && length >= RUN.ten.fullLength ? base * RUN.ten.boost : base;
  }

  /** begin a power ten now (an event, the button), whatever the run */
  beginTen(): RunChange {
    if (this.ten) return {};
    this.ten = { strokes: [], t: 0, idle: 0 };
    this.armed = false;
    return { tenBegan: true };
  }

  /** a counted stroke */
  stroke(s: StrokeFact): RunChange {
    const out: RunChange = {};
    const q = Math.min(Math.max(s.quality, 0), 1);
    this.run += (q - this.run) * (q > this.run ? RUN.gainUp : RUN.gainDown);
    this.run = Math.min(Math.max(this.run, 0), 1);
    const before = this.tier;
    this.retier();
    if (this.tier !== before) out.tier = { tier: this.tier, direction: this.tier > before ? 'up' : 'down' };

    // an armed ten is begun by lifting the rate; the stroke that shows the lift is its first
    const inst = s.inst && s.inst > 0 ? s.inst : s.rate;
    if (!this.ten && this.armed && this.armRate > 0 && (inst >= this.armRate * RUN.ten.liftOne || (this.prevInst > 0 && (inst + this.prevInst) / 2 >= this.armRate * RUN.ten.lift))) Object.assign(out, this.beginTen());
    this.prevInst = inst;

    if (this.ten) {
      const t = this.ten;
      t.idle = 0;
      const st: TenStroke = { n: t.strokes.length + 1, quality: q, length: s.length, speed: s.speed, full: s.length >= RUN.ten.fullLength };
      t.strokes.push(st);
      out.tenStroke = st;
      if (t.strokes.length >= RUN.ten.strokes) {
        const res: TenResult = { speed: s.speed, meanLength: t.strokes.reduce((a, x) => a + x.length, 0) / t.strokes.length, full: t.strokes.filter((x) => x.full).length, strokes: t.strokes, seconds: t.t };
        this.lastTen = res;
        this.ten = null;
        out.tenDone = res;
        // spent: the boat glides
        this.run = Math.min(this.run, RUN.ten.runAfter);
        this.cooldown = RUN.ten.cooldownS;
        const b2 = this.tier;
        this.retier(true);
        if (this.tier !== b2) out.tier = { tier: this.tier, direction: 'down' };
      }
      return out;
    }

    // not in a ten: the settled rate follows the strokes
    this.baseRate = this.baseRate > 0 ? this.baseRate + (s.rate - this.baseRate) * 0.3 : s.rate;
    if (this.tier === 3 && !this.armed && this.cooldown <= 0 && !this.noTen) { this.armed = true; this.armRate = this.baseRate; out.armed = true; }
    return out;
  }

  /** every frame */
  update(dt: number, rowing: boolean): RunChange {
    const out: RunChange = {};
    this.cooldown = Math.max(0, this.cooldown - dt);
    this.run = Math.max(0, this.run - (rowing ? RUN.drainRowing : RUN.drainResting) * dt);
    const before = this.tier;
    this.retier();
    if (this.tier !== before) out.tier = { tier: this.tier, direction: this.tier > before ? 'up' : 'down' };
    if (this.tier < 3 && this.armed) { this.armed = false; out.armed = false; }
    if (!rowing) this.baseRate = 0;
    if (this.ten) {
      this.ten.t += dt;
      this.ten.idle += dt;
      if (this.ten.idle > RUN.ten.abandonS) { this.ten = null; out.tenAbandoned = true; this.cooldown = 4; }
    }
    return out;
  }

  reset(): void {
    this.run = 0; this.tier = 0; this.armed = false; this.cooldown = 0; this.baseRate = 0; this.armRate = 0; this.prevInst = 0; this.ten = null;
  }

  private retier(force = false): void {
    const T = RUN.tiers, h = force ? 0 : RUN.hysteresis;
    let up: Tier = 0;
    for (let i = 0; i < 3; i++) if (this.run >= T[i]) up = (i + 1) as Tier;
    if (up > this.tier) { this.tier = up; return; }
    // falling: only once the run is clearly under the tier's own threshold
    while (this.tier > 0 && this.run < T[this.tier - 1] - h) this.tier = (this.tier - 1) as Tier;
  }
}
