// Breach — a two-minute game around the best-looking thing the dolphin does. Ten seconds to find
// a rhythm, a sprint, one jump, scored in metres of air; kick to go again. (EXR's most-loved
// minigame, Buoy Blast, has exactly this shape on a rowing machine.)
//
// The game adds NO physics. It reads the dolphin's own state: the score is how far the dolphin's
// body rose above the mean waterline during the airborne phase of the swim simulation, which is
// ballistic there. Kicking harder is faster, faster is higher; nothing else is.

export type BreachPhase = 'idle' | 'rhythm' | 'sprint' | 'air' | 'result';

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
}

export interface BreachState {
  phase: BreachPhase;
  /** the water here is too shallow to build a jump: the game is waiting for the player to reach deeper water */
  shallow: boolean;
  /** seconds left in the current timed phase (rhythm, sprint, result) */
  left: number;
  /** live height above the waterline while airborne, metres */
  height: number;
  /** last result (metres), and whether it is the best ever */
  result: number;
  isBest: boolean;
  best: number;
  rounds: number;
  /** what to do right now, in plain words */
  cue: string;
  kickRate: number;
  speed: number;
}

const RHYTHM_S = 10;
const SPRINT_S = 16;
const RESULT_S = 6;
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

  constructor(private best: number, private onResult: (heightM: number) => boolean) {}

  get active(): boolean {
    return this.phase !== 'idle';
  }

  start(): void {
    this.phase = 'rhythm';
    this.left = RHYTHM_S;
    this.height = 0;
  }

  stop(): void {
    this.phase = 'idle';
  }

  update(dt: number, s: BreachInput): BreachState {
    this.last = s;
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
      // the jump needs depth to build speed on the way up: say so
      this.cue = this.shallow ? 'Too shallow here. Turn back to the deep-water mark.'
        : s.depth < 2.5 ? 'Sprint! Kick hard and dive.' : s.speed < 5.5 ? 'Deep enough. Kick as fast as you can.' : 'Now climb: lean back!';
      if (s.phase === 'air') {
        this.phase = 'air';
        this.height = Math.max(0, s.y - s.waterline);
      } else if (this.left <= 0) {
        this.finish(0, s);
      }
    } else if (this.phase === 'air') {
      this.height = Math.max(this.height, s.y - s.waterline);
      this.cue = '';
      if (s.phase !== 'air') this.finish(this.height, s);
    } else if (this.phase === 'result') {
      this.left -= dt;
      this.cue = this.result > 0 ? 'Kick to go again.' : 'No jump that time. Dive first, then climb fast. Kick to go again.';
      // two fresh kicks start the next round (so the player never has to touch anything)
      if (s.kicks - this.kicksAtResult >= 2 && this.left < RESULT_S - 1.5) this.start();
      else if (this.left <= -20) this.phase = 'idle';
    }
    return this.state();
  }

  private finish(h: number, s: BreachInput): void {
    this.result = Math.round(h * 10) / 10;
    this.isBest = this.result > 0 && this.onResult(this.result);
    if (this.result > this.best) this.best = this.result;
    this.rounds++;
    this.phase = 'result';
    this.left = RESULT_S;
    this.kicksAtResult = s.kicks;
  }

  state(): BreachState {
    return {
      phase: this.phase, shallow: this.shallow && (this.phase === 'rhythm' || this.phase === 'sprint'), left: Math.max(0, this.left), height: this.height, result: this.result, isBest: this.isBest,
      best: this.best, rounds: this.rounds, cue: this.cue, kickRate: this.last?.kickRate ?? 0, speed: this.last?.speed ?? 0,
    };
  }
}
