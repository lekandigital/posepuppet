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
//
// NOT EVERY VIEW IS ABOVE THE WATER. Four of the twelve finishing places are described by what is
// under it ("Over the seagrass, with the manatees grazing", "Over the deep bowl, with the light going
// down into it", "Over the kelp wall, with the light coming down through it", "Above the drowned
// temple"), and the chase camera already shows exactly that (looked at 2026-12-25: the manatees are
// in the picture). Lifting the eye there would take the place's own view away. A place says from
// where its view is seen: 08 The Bay's `finish.look = { from: 'above' | 'under', eyeM, upDeg }`
// (game/08-bay, 2026-12-25: its five places; `eyeM` the eye's height over the local water, `upDeg`
// the lens's tilt above level). A place that does not say it yet (02's seven; 08's five in a build
// from before that commit) is looked up in UNDER_VIEWS here. At an `under` place nothing is lifted:
// the view is held as it is for HOLD_S, then the results come (08 offers a tip of the lens down as
// well: not built). At an `above` place the lifted eye takes the place's own height and tilt.
// Whether the eye should rise at the four all the same is Lekan's to say (COORDINATION/LEKAN.md).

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
  /** Finishing places whose view is UNDER the water, by the line their owners wrote for them (08:
   *  play/Places.ts; 02: director/bay.ts), for a place that does not say it itself with
   *  `finish.look.from`. The director names 08's places `place:<id>` */
  UNDER_VIEWS: ['place:meadow', 'meadow', 'place:bowl', 'bowl', 'wall', 'colonnade'] as readonly string[],
} as const;

export type ViewEye = 'above' | 'under';
/** from where a finishing place's view is seen, and who said so */
export interface ViewLook { from: ViewEye; eyeM: number | null; upDeg: number | null; said: 'place' | 'stand-in' | 'default' }

/** A finishing place's view: what its owner authored (`finish.look`), else the stand-in list, else above the water */
export function lookOf(id: string, authored?: unknown): ViewLook {
  const a = authored as { from?: unknown; eyeM?: unknown; upDeg?: unknown } | null | undefined;
  if (a && (a.from === 'under' || a.from === 'above')) {
    const num = (v: unknown): number | null => (typeof v === 'number' && Number.isFinite(v) ? v : null);
    return { from: a.from, eyeM: num(a.eyeM), upDeg: num(a.upDeg), said: 'place' };
  }
  return ENDING.UNDER_VIEWS.includes(id) ? { from: 'under', eyeM: null, upDeg: null, said: 'stand-in' } : { from: 'above', eyeM: null, upDeg: null, said: 'default' };
}

export type EndingPhase = 'idle' | 'approach' | 'hold' | 'shown';

/** where the way home ends, when it is known */
export interface EndingTarget { id: string; x: number; z: number; face: number | null; eye: ViewEye; eyeM?: number | null; upDeg?: number | null }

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
  /** Raise the eye; `face`: the view to turn to, or null to go on following the dolphin; `look`: the
   *  view's own eye height and tilt, where its place gives them. Asked again with a view of a lift
   *  that is already up, it goes to the view. False: the rig will not lift (a leap has the lens,
   *  the dolphin is deep) */
  begin(face: number | null, look?: { eyeM?: number | null; upDeg?: number | null }): boolean;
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
  /** this beat has the eye up (false: the view is under the water and is held as it is) */
  lifted = false;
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
   * The outing has ended (the same call that puts up its card). `view`: the place it ended at when
   * it arrived there (its heading, and whether its view is above or under the water), else null
   * (ended by its clock or by Finish somewhere in the bay: the eye rises where it is). `can`: the
   * dolphin is the player; and it is at the surface.
   */
  onEnd(view: { id: string; face: number | null; eye: ViewEye; eyeM?: number | null; upDeg?: number | null } | null, can: { dolphin: boolean; surface: boolean }): void {
    if (this.phase === 'hold' || this.phase === 'shown') return;
    const up = this.phase === 'approach';
    if (!can.dolphin) { if (up) this.rig.cancel(); this.last = 'no-lift'; this.go('idle'); return; }
    const face = view ? view.face : null;
    if (view && view.eye === 'under') {
      // the place's view is under the water, where the eye already is: held as it is, then the results
      if (up) this.rig.end();
      this.lifted = false;
      this.holdLeft = ENDING.HOLD_S;
    } else {
      if (!can.surface && !up) { this.last = 'no-lift'; this.go('idle'); return; }
      // (the eye that rose on the way in was still following the dolphin: now it turns to the view)
      if (!this.rig.begin(face, view ? { eyeM: view.eyeM, upDeg: view.upDeg } : undefined)) { this.last = 'no-lift'; this.go('idle'); return; }
      this.lifted = true;
      // what is left of the rise and the turn, then the hold; never longer than HOLD_MAX_S in all
      this.holdLeft = Math.min(ENDING.HOLD_MAX_S, this.rig.settleS() + ENDING.HOLD_S);
    }
    this.beats++;
    this.cardSeen = false;
    this.go('hold');
    this.place = view ? view.id : null; this.face = face;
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
        // (a place whose view is under the water is not risen to)
        if (!g || !f.dolphin || g.id === this.spent || g.eye === 'under') return;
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
        if (this.lifted && !f.liftActive) { this.holdLeft = 0; this.last = 'no-lift'; this.go('idle'); return; }
        if (this.holdLeft <= 0) { this.holdLeft = 0; this.last = 'held'; this.go('shown'); }
        return;
      }
      case 'shown': {
        if (f.cardOpen) { this.cardSeen = true; return; }
        // the card has been put away (or none came): back down, for the ending beat only
        if (this.cardSeen || this.t > ENDING.NO_CARD_S) { if (this.lifted) this.rig.end(); this.go('idle'); }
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
    if (p === 'idle') { this.place = null; this.face = null; this.lifted = false; }
  }
}
