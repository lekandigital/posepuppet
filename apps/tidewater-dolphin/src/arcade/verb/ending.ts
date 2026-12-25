// The ending beat (prompt 01, 2026-12-25; Lekan's decision of that day, DECISIONS.md "Lekan's
// answers", item 7): "An ending lifts the camera above the water, for the ending beat only. The three
// play framings, the follow motion and the waterline shot stay exactly as they are … with a short
// hold before 07's results."
//
// This file is the beat's own small state machine, pure (no engine, no clock, no DOM): when the eye
// goes up, how long the view is held before the results may come, when it comes back down. The
// camera's part is the rig's opt-in ending lift (src/dolphin/cameraRig.ts, ENDING_CAM); the wiring is
// ending.module.ts. Every number is here.
//
//   idle ──(on the way home, the finishing place near and ahead)──▶ approach ──(the outing ends)──▶ hold
//     │                                                               │ (turned away, or too long)      │ (the view has been held)
//     └──────────────(the outing ends anywhere)──────────────────────▶ hold                            ▼
//   idle ◀──(the ending's card is put away, or none ever came)──────────────────────────────────── shown
//
// The results wait for `holdLeftS()`; nothing else in the game does.

export const ENDING = {
  /** on the way home the eye begins to rise this far from the finishing place … */
  APPROACH_M: 24,
  /** … if the dolphin is heading for it within this (rad) … */
  APPROACH_AHEAD: 0.9,
  /** … and an approach that has not become an ending in this long is given up (the player turned away, or stopped) */
  APPROACH_MAX_S: 12,
  /** gone this far from the place again, the approach is over */
  APPROACH_LEFT_M: 40,
  /** the view is held, fully lifted, this long before the results */
  HOLD_S: 2.4,
  /** the results are never kept back longer than this from the ending, whatever is left of the rise */
  HOLD_MAX_S: 4.4,
  /** with no ending card on the screen this long after the hold, the beat is over all the same */
  NO_CARD_S: 1.5,
  /** however long a card stays up, the eye is not left up for ever once it has gone: back down at once */
} as const;

export type EndingPhase = 'idle' | 'approach' | 'hold' | 'shown';

/** where the way home ends, when it is known */
export interface EndingTarget { id: string; x: number; z: number; face: number | null }

export interface EndingFrame {
  dt: number;
  /** the dolphin is the player, in the water, near the surface */
  dolphin: boolean;
  x: number; z: number; yaw: number;
  /** the way home is under way and where it ends is known */
  target: EndingTarget | null;
  /** the ending's card is on the screen */
  cardOpen: boolean;
  /** the rig's lift is up */
  liftActive: boolean;
}

/** what the beat asks of the camera */
export interface EndingRig {
  /** Raise the eye; `face`: the view to turn to, or null to go on following the dolphin. Asked again
   *  with a view of a lift that is already up, it turns to the view. False: the rig will not lift
   *  (a leap has the lens, the dolphin is deep) */
  begin(face: number | null): boolean;
  /** seconds until the lift has finished rising and turning */
  settleS(): number;
  /** back down to the chase pose */
  end(): void;
  /** at once */
  cancel(): void;
}

const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

export class EndingBeat {
  phase: EndingPhase = 'idle';
  /** seconds in the phase */
  t = 0;
  /** how long the results are still to be kept back, seconds (0: they may come) */
  private holdLeft = 0;
  /** the place this approach or hold is for */
  place: string | null = null;
  face: number | null = null;
  /** the approach to this place was given up: not begun again until the way home is laid again */
  private spent: string | null = null;
  private cardSeen = false;
  /** how the last beat went: 'held' (the view was held and the results let through), 'no-lift' (the rig refused), 'gave-up' (an approach with no ending), '' */
  last = '';
  beats = 0;

  constructor(private rig: EndingRig) {}

  /** seconds the results should still wait (0 when nothing is being shown) */
  holdLeftS(): number {
    return this.phase === 'hold' ? Math.max(0, this.holdLeft) : 0;
  }

  /** the way home was laid (again): an approach given up on the old one is forgotten */
  onGlide(): void {
    this.spent = null;
  }

  /**
   * The outing has ended (the same call that puts up its card). `face`: the view of the place it ended
   * at when it arrived there, else null (ended by its clock or by Finish somewhere in the bay: the eye
   * rises where it is). `can`: the dolphin is the player and at the surface.
   */
  onEnd(face: number | null, can: boolean): void {
    if (this.phase === 'hold' || this.phase === 'shown') return;
    const lifted = this.phase === 'approach';
    if (!can && !lifted) { this.last = 'no-lift'; this.go('idle'); return; }
    // (the eye that rose on the way in was still following the dolphin: now it turns to the view)
    if (!this.rig.begin(face)) { this.last = 'no-lift'; this.go('idle'); return; }
    const place = this.place;
    this.beats++;
    this.cardSeen = false;
    // what is left of the rise and the turn, then the hold; never longer than HOLD_MAX_S in all
    this.holdLeft = Math.min(ENDING.HOLD_MAX_S, this.rig.settleS() + ENDING.HOLD_S);
    this.go('hold');
    this.place = place; this.face = face;
  }

  /** the dolphin is no longer the player: nothing of the beat is left up, at once */
  drop(): void {
    if (this.phase === 'idle') return;
    this.rig.cancel();
    this.last = this.phase === 'approach' ? 'gave-up' : this.last;
    this.go('idle');
  }

  /** the beat is called off (a leap has begun, the beat was switched off): the eye comes back down */
  stop(): void {
    if (this.phase === 'idle') return;
    if (this.phase === 'approach') { this.spent = this.place; this.last = 'gave-up'; }
    this.rig.end();
    this.go('idle');
  }

  update(f: EndingFrame): void {
    this.t += f.dt;
    if (this.phase === 'approach' && !f.dolphin) { this.giveUp(); return; }
    switch (this.phase) {
      case 'idle': {
        const g = f.target;
        if (!g || !f.dolphin || g.id === this.spent) return;
        const dx = g.x - f.x, dz = g.z - f.z, dist = Math.hypot(dx, dz);
        if (dist > ENDING.APPROACH_M) return;
        // heading for it (the bearing to the place against the dolphin's heading), or already on top of it
        const ahead = dist < 4 || Math.abs(wrap(Math.atan2(dx, dz) - f.yaw)) <= ENDING.APPROACH_AHEAD;
        if (!ahead) return;
        // (the eye rises and goes on following the dolphin, which the player is still steering: the
        // view is turned to when the outing ends)
        if (!this.rig.begin(null)) return;
        this.go('approach');
        this.place = g.id;
        return;
      }
      case 'approach': {
        const g = f.target;
        const dist = g ? Math.hypot(g.x - f.x, g.z - f.z) : Infinity;
        if (!g || g.id !== this.place || this.t > ENDING.APPROACH_MAX_S || dist > ENDING.APPROACH_LEFT_M) this.giveUp();
        return;
      }
      case 'hold': {
        this.holdLeft -= f.dt;
        if (f.cardOpen) this.cardSeen = true;
        // a rig that lost the lift meanwhile (a leap took the lens) has nothing left to hold for
        if (!f.liftActive) { this.holdLeft = 0; this.last = 'no-lift'; this.go('idle'); return; }
        if (this.holdLeft <= 0) { this.holdLeft = 0; this.last = 'held'; this.go('shown'); }
        return;
      }
      case 'shown': {
        if (f.cardOpen) { this.cardSeen = true; return; }
        // the card has been put away (or none came): back down, for the ending beat only
        if (this.cardSeen || this.t > ENDING.NO_CARD_S) { this.rig.end(); this.go('idle'); }
        return;
      }
    }
  }

  private giveUp(): void {
    this.spent = this.place;
    this.rig.end();
    this.last = 'gave-up';
    this.go('idle');
  }

  private go(p: EndingPhase): void {
    this.phase = p;
    this.t = 0;
    if (p === 'idle') { this.place = null; this.face = null; }
  }
}
