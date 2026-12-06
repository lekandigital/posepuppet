// Breach — the breach line's engine, and the game behind the Breach button. A short round around
// the best-looking thing the dolphin does: find a rhythm, dive, burst, scored in metres of air; kick
// to go again. (EXR's most-loved minigame, Buoy Blast, has exactly this shape on a rowing machine.)
//
// The game adds NO physics. It reads the dolphin's own state.
//
// Two ways to play a round, and both always work:
//   the verb     kick to build the surge, squat to dive and wind the coil, stand up fast to burst.
//                A clean entry keeps the round open for the chain window: dive and burst again and
//                the leaps add up, to a run of three. The number is the metres of air in the chain;
//                a single leap is a chain of one, so the old number is unchanged.
//   the old way  sprint, dive by leaning forward, climb by leaning back. One leap, then the result.
//                (Kept as the fallback if the squat does not suit a player.)
// With no verb input (the verb switched off) the game is exactly the one at game-keel-v1.

export type BreachPhase = 'idle' | 'rhythm' | 'sprint' | 'air' | 'result';

/** what the verb adds to a frame's input (absent: the game as it was before the verb) */
export interface BreachVerbInput {
  tier: number;
  coil: number;
  diving: boolean;
  /** leaps scored so far by the verb (counts up at each scored entry) */
  leaps: number;
  /** the last scored leap */
  last: { metres: number; clean: boolean; burst: boolean } | null;
  /** seconds left in which a new burst continues the chain */
  chainLeft: number;
  /** the fold (waist-up, seated) replaces the squat in the words */
  fold: boolean;
}

export interface BreachInput {
  /** dolphin sim phase */
  phase: 'swim' | 'air';
  y: number;
  waterline: number;
  speed: number;
  depth: number;
  kickRate: number;
  kicks: number;
  /** water column at the dolphin's position, metres (surface to floor) */
  floor: number;
  verb?: BreachVerbInput;
}

export interface BreachState {
  phase: BreachPhase;
  /** the water here is too shallow to build a jump: the game is waiting for the player to reach deeper water */
  shallow: boolean;
  /** seconds left in the current timed phase (rhythm, sprint, result) */
  left: number;
  /** live height above the waterline while airborne, metres */
  height: number;
  /** last result (metres of air in the round), and whether it is the best ever */
  result: number;
  isBest: boolean;
  best: number;
  rounds: number;
  /** what to do right now, in plain words */
  cue: string;
  kickRate: number;
  speed: number;
  /** leaps in the round so far (the chain), and the metres they add up to */
  chain: number;
  air: number;
}

const RHYTHM_S = 10;
const SPRINT_S = 16;
const RESULT_S = 6;
/** a round is at most a run of this many leaps */
export const BREACH_RUN = 3;
/** a jump needs room to dive and climb: the sprint only runs where the water is at least this deep */
export const BREACH_MIN_WATER_M = 5;

export class Breach {
  private phase: BreachPhase = 'idle';
  private left = 0;
  private height = 0;
  private result = 0;
  private isBest = false;
  private rounds = 0;
  private kicksAtResult = 0;
  private cue = '';
  private last: BreachInput | null = null;
  private shallow = false;
  // the chain within a round (the verb)
  private chain = 0;
  private air = 0;
  private leapsSeen = -1;
  /** rounds follow one another without waiting for two kicks (an event is running it) */
  auto = false;
  /** someone else is showing the number (an event's runner): the Breach panel stays away */
  external = false;
  /** best result since start() was last called from idle (an event's number) */
  sessionBest = 0;

  constructor(private best: number, private onResult: (heightM: number) => boolean) {}

  get active(): boolean {
    return this.phase !== 'idle';
  }

  start(): void {
    if (this.phase === 'idle') this.sessionBest = 0;
    this.phase = 'rhythm';
    this.left = RHYTHM_S;
    this.height = 0;
    this.chain = 0;
    this.air = 0;
  }

  stop(): void {
    this.phase = 'idle';
    this.auto = false;
    this.external = false;
  }

  update(dt: number, s: BreachInput): BreachState {
    this.last = s;
    const v = s.verb;
    if (v && this.leapsSeen < 0) this.leapsSeen = v.leaps;
    const dive = v && v.fold ? 'Fold forward' : 'Squat';
    const up = v && v.fold ? 'sit tall, arms up' : 'stand up';
    if (this.phase === 'rhythm') {
      this.left -= dt;
      this.shallow = s.floor < BREACH_MIN_WATER_M;
      this.cue = this.shallow ? 'Too shallow to jump here. Swim out to the deep-water mark.' : s.kickRate > 0.4 ? 'Good. Keep that rhythm.' : 'Find your rhythm: kick.';
      // the sprint starts when the rhythm time is up AND there is water to dive into
      if (this.left <= 0 && !this.shallow) {
        this.phase = 'sprint';
        this.left = SPRINT_S;
      }
    } else if (this.phase === 'sprint') {
      this.shallow = s.floor < BREACH_MIN_WATER_M - 1.5;
      // the clock only runs where a jump is possible
      if (!this.shallow) this.left -= dt;
      if (this.shallow) this.cue = 'Too shallow here. Turn back to the deep-water mark.';
      else if (v) {
        this.cue = v.diving ? (v.coil >= 0.999 ? `Now ${up}, fast!` : 'Hold…')
          : this.chain > 0 ? `Clean! ${dive} and go again.` : `${dive} to dive, then ${up} fast.`;
      } else {
        // the jump needs depth to build speed on the way up: say so
        this.cue = s.depth < 2.5 ? 'Sprint! Kick hard and dive.' : s.speed < 5.5 ? 'Deep enough. Kick as fast as you can.' : 'Now climb: lean back!';
      }
      if (s.phase === 'air') {
        this.phase = 'air';
        this.height = Math.max(0, s.y - s.waterline);
      } else if (this.left <= 0) {
        this.finish(this.air, s);
      }
    } else if (this.phase === 'air') {
      this.height = Math.max(this.height, s.y - s.waterline);
      this.cue = v ? 'Stand tall and still.' : '';
      if (s.phase !== 'air') this.land(s);
    } else if (this.phase === 'result') {
      this.left -= dt;
      this.cue = this.result > 0 ? 'Kick to go again.' : v ? `No jump that time. ${dive} to dive, then ${up} fast. Kick to go again.` : 'No jump that time. Dive first, then climb fast. Kick to go again.';
      // two fresh kicks start the next round (so the player never has to touch anything)
      if (s.kicks - this.kicksAtResult >= 2 && this.left < RESULT_S - 1.5) this.start();
      else if (this.auto && this.left < RESULT_S - 3) this.start();
      else if (this.left <= -20) this.phase = 'idle';
    }
    if (v) this.leapsSeen = v.leaps;
    return this.state();
  }

  /** back in the water: the round goes on if the verb says the chain is open, otherwise the result */
  private land(s: BreachInput): void {
    const v = s.verb;
    if (!v) { this.finish(this.height, s); return; }
    // the verb scores the leap (above mean sea level); a leap it did not score is the height seen here
    const scored = v.leaps > this.leapsSeen && v.last ? v.last : null;
    const metres = scored ? scored.metres : this.height;
    this.chain++;
    this.air += metres;
    const open = !!scored && scored.clean && scored.burst && this.chain < BREACH_RUN && v.chainLeft > 0.5;
    if (open) {
      this.phase = 'sprint';
      this.left = v.chainLeft;
      this.height = 0;
      this.cue = `Clean! ${v.fold ? 'Fold forward' : 'Squat'} and go again.`;
    } else this.finish(this.air, s);
  }

  private finish(h: number, s: BreachInput): void {
    this.result = Math.round(h * 10) / 10;
    this.isBest = this.result > 0 && this.onResult(this.result);
    if (this.result > this.best) this.best = this.result;
    if (this.result > this.sessionBest) this.sessionBest = this.result;
    this.rounds++;
    this.phase = 'result';
    this.left = RESULT_S;
    this.kicksAtResult = s.kicks;
  }

  state(): BreachState {
    return {
      phase: this.phase, shallow: this.shallow && (this.phase === 'rhythm' || this.phase === 'sprint'), left: Math.max(0, this.left), height: this.height, result: this.result, isBest: this.isBest,
      best: this.best, rounds: this.rounds, cue: this.cue, kickRate: this.last?.kickRate ?? 0, speed: this.last?.speed ?? 0,
      chain: this.chain, air: Math.round(this.air * 10) / 10,
    };
  }
}
