// Session — what happened since the player started, counted honestly.
//
// "Active" means the body was actually doing rhythmic work that the tracker counted (kicking,
// rowing strokes, steps, wing beats) or holding a leg position the game asked for. Steering by
// leaning is not counted, and neither is anything done on a keyboard: active minutes are minutes of
// movement, never an energy or calorie figure (a camera cannot measure force; see the science brief).

import type { BodySignal } from '@bodyarcade/body-input';
import type { EventResult, Progress, SessionSummary } from './Progress';
import type { TideCrossing } from '../progress/tide';
import type { Mark } from '../progress/marks';
import { dayKey } from './Progress';

export interface ActivitySample {
  /** activity kind for totals: 'swim' | 'walk' | 'boat' | 'row' | 'fly' | 'ride' */
  kind: string;
  x: number;
  y: number;
  z: number;
  speed: number;
  /** extra effort the activity itself vouches for this frame (a held squat, a flap), beyond the signal's rhythms */
  working?: boolean;
}

/** seconds of grace after the last counted rhythm during which the player is still "active" */
const ACTIVE_HOLD_S = 1.2;

export class Session {
  startedAt: Date;
  playSec = 0;
  activeSec = 0;
  distanceM: Record<string, number> = {};
  topSpeed: Record<string, number> = {};
  kicks = 0;
  strokes = 0;
  steps = 0;
  flaps = 0;
  breaches = 0;
  bestBreachM = 0;
  places: string[] = [];
  newPlaces: string[] = [];
  passages: { id: string; seconds: number; best: boolean; name?: string; mark?: Mark }[] = [];
  /** events finished in this outing, in order (the director adds them) */
  events: EventResult[] = [];
  /** what the outing was (the director sets it) */
  outing: SessionSummary['outing'];
  /** marks of the week's bar passed since they were last read: 'kept', 'lighthouse', 'harbour' (the core module publishes them) */
  crossings: TideCrossing[] = [];

  private last: { kind: string; x: number; y: number; z: number } | null = null;
  private lastCounts: { swim: number; stroke: number; gait: number } | null = null;
  private activeHold = 0;
  private flushAcc = 0;

  constructor(private progress: Progress, now: Date = new Date()) {
    this.startedAt = now;
  }

  /** a calibrated body signal (from the body layer, or an external producer) */
  onSignal(s: BodySignal): void {
    const c = { swim: s.swim?.count ?? 0, stroke: s.stroke?.count ?? 0, gait: s.gait?.count ?? 0 };
    if (this.lastCounts) {
      // Kicks are a swimmer's. Aboard a craft the kick detector still sees the trunk move (2 and 4
      // "kicks" on the two real rowing tapes, 18 with the knee-dip source on), and those must neither
      // be counted nor make a second active (03 Oars' request, 2026-12-08).
      const swimming = !this.last || this.last.kind === 'swim';
      const dk = swimming ? Math.max(0, c.swim - this.lastCounts.swim) : 0;
      const ds = Math.max(0, c.stroke - this.lastCounts.stroke);
      const dg = Math.max(0, c.gait - this.lastCounts.gait);
      // a counter that jumps by a lot is a producer restart, not movement
      if (dk < 6) this.kicks += dk;
      if (ds < 6) this.strokes += ds;
      if (dg < 8) this.steps += dg;
      if (dk + ds + dg > 0) this.activeHold = ACTIVE_HOLD_S;
    }
    this.lastCounts = c;
  }

  /** the activity vouches for effort it measured itself (wing beats, a held squat) */
  work(kind: 'flap' | 'hold', n = 1): void {
    if (kind === 'flap') this.flaps += n;
    this.activeHold = ACTIVE_HOLD_S;
  }

  /** once per frame */
  update(dt: number, a: ActivitySample | null): void {
    this.playSec += dt;
    if (a) {
      if (this.last && this.last.kind === a.kind) {
        const d = Math.hypot(a.x - this.last.x, a.y - this.last.y, a.z - this.last.z);
        // a jump of more than 40 m in a frame is a teleport (mode switch, reset), not travel
        if (d < 40) this.distanceM[a.kind] = (this.distanceM[a.kind] ?? 0) + d;
      }
      this.last = { kind: a.kind, x: a.x, y: a.y, z: a.z };
      if (a.speed > (this.topSpeed[a.kind] ?? 0)) this.topSpeed[a.kind] = a.speed;
      if (a.working) this.activeHold = ACTIVE_HOLD_S;
    }
    if (this.activeHold > 0) {
      const d = Math.min(dt, this.activeHold);
      this.activeSec += d;
      this.flushAcc += d;
      this.activeHold -= dt;
      // the week's tide is fed as the session runs: closing the tab loses at most a few seconds
      if (this.flushAcc >= 5) {
        this.crossings.push(...this.progress.addActive(this.flushAcc));
        this.flushAcc = 0;
        this.progress.save();
      }
    }
  }

  breach(heightM: number): void {
    this.breaches++;
    if (heightM > this.bestBreachM) this.bestBreachM = heightM;
  }

  place(id: string): boolean {
    if (!this.places.includes(id)) this.places.push(id);
    const first = this.progress.visit(id);
    if (first) this.newPlaces.push(id);
    return first;
  }

  passage(id: string, seconds: number, ghost?: number[], name?: string, mark?: Mark, on?: { course: string; body: string }): boolean {
    const best = this.progress.passage(id, seconds, ghost, on);
    this.passages.push({ id, seconds, best, name, mark });
    return best;
  }

  /** an event of the outing ended (the director calls this with the result it recorded) */
  event(r: EventResult): void {
    this.events.push(r);
  }

  summary(): SessionSummary {
    return {
      date: dayKey(this.startedAt),
      playSec: this.playSec,
      activeSec: this.activeSec,
      distanceM: { ...this.distanceM },
      kicks: this.kicks,
      strokes: this.strokes,
      steps: this.steps,
      flaps: this.flaps,
      breaches: this.breaches,
      bestBreachM: this.bestBreachM,
      topSpeed: { ...this.topSpeed },
      places: [...this.places],
      newPlaces: [...this.newPlaces],
      passages: [...this.passages],
      records: [],
      events: [...this.events],
      outing: this.outing ? { ...this.outing } : undefined,
    };
  }

  /** close the session: flush the tide, fold into totals; returns the summary with its record lines */
  finish(felt?: number, effort?: number): SessionSummary {
    if (this.flushAcc > 0) {
      this.crossings.push(...this.progress.addActive(this.flushAcc));
      this.flushAcc = 0;
    }
    const s = this.summary();
    s.felt = felt;
    s.effort = effort;
    s.records = this.progress.finish(s);
    for (const p of this.passages) if (p.best) s.records.push(`Your best on ${p.name ?? p.id}: ${Math.floor(p.seconds / 60)}:${(p.seconds % 60).toFixed(1).padStart(4, '0')}`);
    return s;
  }
}
