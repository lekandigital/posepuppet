// The verb's three events (prompt 01 The Verb), as cards for the kernel's event registry. Each is a
// small game with one plain number, played with the verb and nothing else:
//
//   breach-line      the Breach game as an event: rounds of rhythm, dive, burst; a clean entry keeps
//                    the round open for a chain. The number: metres of air in the best chain.
//   deep-hold        dive and stay down as long as is comfortable. The number: the longest hold, in
//                    seconds. Any squat past the dive threshold counts; deeper adds nothing; it is
//                    capped, and the cue then asks the player up.
//   porpoise-sprint  skip along the surface. The number: metres covered.
//
// 02 The Current's director offers, begins, updates and ends them (its ctx adds seconds, markFor
// and more: see COORDINATION/DECISIONS.md, "How the director runs an event card"). Until it is
// merged, ./module.ts runs one on request (?event=<id>). The cards set no number and publish no
// event themselves: whoever runs them does (so nothing is shown twice).
//
// Thresholds are named here and in verb/tuning.ts.

import type { EventCard, EventContext } from '../../kernel';
import type { Breach } from '../../play/Breach';
import type { VerbApi } from '../../verb/module';

/** the optional extras 02's director reads (its OutingExtras), as far as these cards use them */
export interface VerbEventCard extends EventCard {
  better: 'higher' | 'lower';
  /** one line while it runs, in world words */
  cue(): string;
  /** over before its time is up */
  done?(): boolean;
  /** what Luma shows before the gate */
  demo: 'pace' | 'dive' | 'leap' | 'weave' | 'none';
  /** the number as text */
  format(n: number): string;
  /** left before it ended */
  abandon(): void;
}

/** what the director's ctx may add to the kernel's EventContext */
type Ctx = EventContext & { seconds?: number; markFor?(n: number): 0 | 1 | 2 | 3 };

export const EVENTS = {
  /** breach line: metres of air in the best chain for low water, the lighthouse and the harbour mark */
  BREACH_MARKS: [2.5, 5, 9],
  /** deep hold: seconds; and the most that counts (then the cue asks the player up) */
  HOLD_MARKS: [6, 12, 18],
  HOLD_CAP_S: 20,
  /** the dolphin must be at least this far under for a hold to count, metres */
  HOLD_MIN_DEPTH_M: 1.2,
  /** porpoise sprint: average metres a second over the event */
  SPRINT_MARKS: [5.2, 6.8, 8.2],
  /** the kick's target cadence is shifted up by this while a sprint runs */
  SPRINT_BAND: 1.2,
} as const;

const markOf = (n: number, t: readonly number[]): 0 | 1 | 2 | 3 => (n >= t[2] ? 3 : n >= t[1] ? 2 : n >= t[0] ? 1 : 0);

export interface CardDeps {
  verb: VerbApi;
  breach: Breach;
  /** the dolphin is the player right now */
  dolphin(): { x: number; z: number; speed: number } | null;
}

export function makeCards(d: CardDeps): VerbEventCard[] {
  const { verb, breach } = d;

  // ------------------------------------------------------------------ the breach line
  let bCtx: Ctx | null = null;
  const breachLine: VerbEventCard = {
    id: 'breach-line', body: 'dolphin', name: 'Breach line', effort: 'hard', seconds: [45, 75], usesLegs: true,
    needs: { depth: 6, room: 80 }, unit: 'm', better: 'higher', demo: 'leap',
    begin(ctx) {
      bCtx = ctx as Ctx;
      breach.stop();
      breach.external = true;
      breach.auto = true;
      breach.start();
    },
    update() { /* the Breach game is fed every frame by play/breach.module.ts */ },
    number() {
      const st = breach.state();
      // the chain in hand counts as it grows
      return Math.round(Math.max(breach.sessionBest, st.phase === 'sprint' || st.phase === 'air' ? st.air : 0) * 10) / 10;
    },
    cue: () => breach.state().cue,
    format: (n) => n.toFixed(1),
    end() {
      const n = this.number();
      breach.stop();
      breach.external = false;
      return bCtx && bCtx.markFor ? bCtx.markFor(n) : markOf(n, EVENTS.BREACH_MARKS);
    },
    abandon() { breach.stop(); breach.external = false; },
  };

  // ------------------------------------------------------------------ the deep hold
  let hCur = 0, hBest = 0, hCtx: Ctx | null = null;
  const deepHold: VerbEventCard = {
    id: 'deep-hold', body: 'dolphin', name: 'The deep hold', effort: 'steady', seconds: [30, 50], usesLegs: true,
    needs: { depth: 6 }, unit: 's', better: 'higher', demo: 'dive',
    begin(ctx) { hCtx = ctx as Ctx; hCur = 0; hBest = 0; },
    update(dt) {
      const v = verb.view();
      const holding = !!v && verb.core.diving && v.phase === 'swim' && !v.launching && v.depthM >= EVENTS.HOLD_MIN_DEPTH_M;
      if (holding) { hCur = Math.min(EVENTS.HOLD_CAP_S, hCur + dt); if (hCur > hBest) hBest = hCur; }
      else hCur = 0;
    },
    number: () => Math.round(hBest * 10) / 10,
    cue() {
      const fold = verb.framing() !== 'full';
      if (hCur >= EVENTS.HOLD_CAP_S) return 'That is the whole hold. Up you come!';
      if (hCur > 0) return 'Holding. Stay as long as is comfortable.';
      if (hBest > 0) return 'Rest. Dive again if you like.';
      return fold ? 'Fold forward to dive, and hold it.' : 'Squat to dive, and hold it. A shallow squat counts.';
    },
    format: (n) => n.toFixed(1),
    end() { return hCtx && hCtx.markFor ? hCtx.markFor(this.number()) : markOf(hBest, EVENTS.HOLD_MARKS); },
    abandon() { hCur = 0; },
  };

  // ------------------------------------------------------------------ the porpoise sprint
  let dist = 0, elapsed = 0, last: { x: number; z: number } | null = null, pCtx: Ctx | null = null;
  const sprint: VerbEventCard = {
    id: 'porpoise-sprint', body: 'dolphin', name: 'Porpoise sprint', effort: 'hard', seconds: [25, 40], usesLegs: true,
    needs: { depth: 4, room: 300 }, unit: 'm', better: 'higher', demo: 'pace',
    begin(ctx) { pCtx = ctx as Ctx; dist = 0; elapsed = 0; last = null; verb.setBandShift(EVENTS.SPRINT_BAND); },
    update(dt) {
      elapsed += dt;
      const p = d.dolphin();
      if (!p) { last = null; return; }
      if (last) {
        const step = Math.hypot(p.x - last.x, p.z - last.z);
        if (step < 3) dist += step; // (being put somewhere else is not distance)
      }
      last = { x: p.x, z: p.z };
    },
    number: () => Math.round(dist),
    cue() {
      const c = verb.core, p = d.dolphin();
      if (c.surge.tier < 1) return 'Kick fast to build the surge.';
      if (c.hopRun > 0) return `Skipping! ${p ? p.speed.toFixed(1) : ''} m/s`;
      return verb.framing() === 'full' ? 'Now skip: quick shallow dips, one a second.' : 'Keep that rhythm: as fast as is steady.';
    },
    format: (n) => String(Math.round(n)),
    end() {
      verb.setBandShift(1);
      const n = this.number();
      return pCtx && pCtx.markFor ? pCtx.markFor(n) : markOf(elapsed > 1 ? dist / elapsed : 0, EVENTS.SPRINT_MARKS);
    },
    abandon() { verb.setBandShift(1); },
  };

  return [breachLine, deepHold, sprint];
}
