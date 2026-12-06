// Boarding — which craft the game offers. Pure logic, no world: tested in test/arcade/kernel/.
//
// The rule (prompt 00 Keel, after the Dec 5 regression): offer the craft the player is ALONGSIDE,
// then the one they FACE, and board the craft the player was answering when they asked for it.
//
//   alongside  every craft has a boarding line: `span` metres of hull either side of its boarding
//              point. A player level with that line is alongside the craft, however wide the float
//              between them; being off the END of a hull counts ALONG times as far as being abeam
//              of it. Along a float the craft's lines follow one another, so where the player is
//              along the float chooses the craft
//   facing     only between craft the player is NOT alongside (a gap between hulls, open water):
//              there the one ahead counts as nearer than one astern. A craft the player is level
//              with is not discounted for facing away, so the offer does not flicker as a swimmer
//              weaves; the bias also fades out within a couple of metres
//   steady     the craft on offer stays on offer until another is clearly better
//   reach      a craft is offered only within its reach, measured to the hull as the crow flies
//
// Why not simply the nearest boarding point, as before: the seaplanes lie along the float's seaward
// edge and the rowing boats behind the float, in water too shallow for the dolphin (under 1.8 m
// the swim simulation treats water as shore and its current holds a swimmer a few metres off the
// float). A swimmer therefore always comes in from the sea, where a seaplane's float is nearer
// than any boat, and was never offered a boat. And the arms-up gesture boarded whatever was
// nearest when the hold completed, four metres after the prompt the player had answered.

export interface BoardCandidate {
  id: string;
  /** the boarding point: where the craft is stepped onto (a boat's middle, an aircraft's dock-side float) */
  x: number;
  y: number;
  z: number;
  /** heading of the hull's long axis (forward = (sin psi, cos psi)) */
  psi: number;
  /** half the length of hull a player can come alongside, metres (0 = the point only) */
  span: number;
  /** reach, metres, measured to the hull */
  radius: number;
}

export interface BoardPlayer {
  x: number;
  y: number;
  z: number;
  /** which way the player faces (forward = (sin h, cos h)), or null when that is not known */
  heading: number | null;
}

export interface BoardScore {
  id: string;
  /** metres to the hull */
  dist: number;
  /** how good an offer this is: distance, with being off the hull's end and facing away counted against it; smallest is best */
  score: number;
  inReach: boolean;
}

/** being off the end of a hull counts this many times as far as being abeam of it */
export const ALONG = 6;
/** how much farther the end of a hull dead astern counts than one dead ahead (along × (1 + FACING · (1 − cos θ))) */
export const FACING = 1.5;
/** the facing bias is zero within NEAR_M of the hull and full beyond FAR_M */
const NEAR_M = 1;
const FAR_M = 4;
/** a new craft takes the offer only when its score beats the current one's by this factor and margin */
const KEEP_FACTOR = 0.75;
const KEEP_MARGIN_M = 0.3;
/** the craft already on offer stays within reach this much farther out (the edge of reach does not flicker) */
const KEEP_REACH_M = 1.5;
/** how far above or below the craft the player may be */
const MAX_DY = 6;

/** distance from a point to the craft's hull line: as the crow flies (d, and the nearest point),
 *  and split into how far off the end of the hull (along) and how far abeam (across) */
export function hullDistance(c: BoardCandidate, px: number, pz: number): { d: number; x: number; z: number; along: number; across: number } {
  const fx = Math.sin(c.psi), fz = Math.cos(c.psi);
  const t = (px - c.x) * fx + (pz - c.z) * fz;
  const tc = Math.max(-c.span, Math.min(c.span, t));
  const x = c.x + fx * tc, z = c.z + fz * tc;
  const along = Math.abs(t - tc);
  const across = Math.abs((px - c.x) * fz - (pz - c.z) * fx);
  return { d: Math.hypot(px - x, pz - z), x, z, along, across };
}

export function scoreCraft(p: BoardPlayer, c: BoardCandidate, extraReach = 0): BoardScore {
  const h = hullDistance(c, p.x, p.z);
  let face = 1;
  if (p.heading !== null && h.along > 0 && h.d > 1e-3) {
    const cos = ((h.x - p.x) * Math.sin(p.heading) + (h.z - p.z) * Math.cos(p.heading)) / h.d;
    const w = Math.max(0, Math.min(1, (h.d - NEAR_M) / (FAR_M - NEAR_M)));
    face = 1 + FACING * w * (1 - cos);
  }
  const score = Math.hypot(ALONG * h.along * face, h.across);
  return { id: c.id, dist: h.d, score, inReach: h.d < c.radius + extraReach && Math.abs(p.y - c.y) < MAX_DY };
}

/** every craft within reach, best offer first (`prev`, the craft on offer, is held a little farther out) */
export function craftInReach(p: BoardPlayer, cands: BoardCandidate[], prev: string | null = null): BoardScore[] {
  return cands.map((c) => scoreCraft(p, c, c.id === prev ? KEEP_REACH_M : 0)).filter((s) => s.inReach).sort((a, b) => a.score - b.score);
}

/** the craft to offer: the best in reach, except that the one already on offer (`prev`) is kept
 *  until another is clearly better */
export function chooseCraft(p: BoardPlayer, cands: BoardCandidate[], prev: string | null): BoardScore | null {
  const reach = craftInReach(p, cands, prev);
  if (!reach.length) return null;
  const best = reach[0];
  const cur = prev ? reach.find((s) => s.id === prev) : undefined;
  if (cur && cur !== best && best.score > cur.score * KEEP_FACTOR - KEEP_MARGIN_M) return cur;
  return best;
}

/** the craft after `current` among those in reach (wraps); for the "next craft" key */
export function nextCraft(p: BoardPlayer, cands: BoardCandidate[], current: string | null): string | null {
  const reach = craftInReach(p, cands);
  if (!reach.length) return null;
  const i = reach.findIndex((s) => s.id === current);
  return reach[(i + 1) % reach.length].id;
}

/**
 * What was on offer a moment ago. A player answers the prompt they SAW when they decided to raise
 * their arms: reacting takes a quarter of a second, getting both arms above the shoulders about
 * half a second more, and a swimmer covers three or four metres meanwhile. So the craft that is
 * boarded is the one that was on offer when the arms began to rise (less a reaction time), not the
 * one that has the offer when they arrive.
 * (Found by the rowing playtest on 2026-12-06: offered the scull, arms up 0.7 s later, by which
 * time the M.C.72 had the offer and was boarded.)
 */
export class OfferHistory {
  static readonly ANSWER_S = 0.5;
  private log: { t: number; id: string | null }[] = [];

  /** once per frame: what is on offer now */
  note(t: number, id: string | null): void {
    const last = this.log[this.log.length - 1];
    if (!last || last.id !== id) this.log.push({ t, id });
    // keep what is needed to answer for the last few seconds
    while (this.log.length > 2 && this.log[1].t < t - 4) this.log.shift();
  }

  /** what was on offer at time t (null: nothing, or before the record begins) */
  at(t: number): string | null {
    let id: string | null = null;
    for (const e of this.log) { if (e.t <= t) id = e.id; else break; }
    return id;
  }

  /** the craft the player is answering when the arms arrive up at time `now`, having begun `ago`
   *  seconds earlier (ArmsUpGesture reports it; ANSWER_S when that is not known) */
  answered(now: number, ago: number = OfferHistory.ANSWER_S): string | null {
    return this.at(now - ago);
  }

  clear(): void {
    this.log = [];
  }
}

/**
 * The arms-up gesture (both arms held up for HOLD_S), as a small state machine.
 *   started  the arms have just arrived up: the caller latches the craft the player was answering,
 *            `ago` seconds back (when the arms were last down, less a reaction time)
 *   fired    the hold is complete: the caller boards the latched craft (or steps off)
 * After it fires AND IS ACTED ON the arms must come down before it can fire again, so holding them
 * up a little too long never boards and then steps straight off. A hold that completes when there
 * is nothing to do yet (not near enough to step off, nothing within reach) is kept: unfire() puts it
 * back, and it fires on the first frame there is. A dropout of a few frames does not restart the hold.
 */
export class ArmsUpGesture {
  static readonly HOLD_S = 0.8;
  static readonly DROPOUT_S = 0.25;
  static readonly REARM_S = 0.35;
  /** below this the arms are down (the `armsRaised` axis, 0..1) */
  static readonly DOWN = 0.25;
  static readonly REACTION_S = 0.25;
  static readonly MAX_AGO_S = 2;
  private held = 0;
  private down = 1;
  private armed = true;
  private clock = 0;
  private downAt: number | null = null;
  /** the arms are up, or were until a moment ago (within the dropout allowance) */
  active = false;

  /** `up`: both arms are up now. `raised`: the armsRaised axis (0..1) when it is known. */
  update(dt: number, up: boolean, raised: number | null = null): { started: boolean; fired: boolean; progress: number; ago: number } {
    this.clock += dt;
    if (raised !== null && raised < ArmsUpGesture.DOWN) this.downAt = this.clock;
    let started = false, fired = false;
    if (up) {
      this.down = 0;
      if (this.armed) {
        if (this.held === 0) started = true;
        this.held += dt;
        this.active = true;
        if (this.held >= ArmsUpGesture.HOLD_S) { fired = true; this.armed = false; this.held = 0; this.active = false; }
      }
    } else {
      this.down += dt;
      if (this.down > ArmsUpGesture.DROPOUT_S) { this.held = 0; this.active = false; }
      if (this.down > ArmsUpGesture.REARM_S) this.armed = true;
    }
    const ago = this.downAt === null ? OfferHistory.ANSWER_S : Math.min(ArmsUpGesture.MAX_AGO_S, this.clock - this.downAt + ArmsUpGesture.REACTION_S);
    return { started, fired, progress: Math.min(1, this.held / ArmsUpGesture.HOLD_S), ago };
  }

  /** the hold completed but nothing could be done with it: keep it, so that it fires again on the
   *  next frame (and so on, for as long as the arms stay up) */
  unfire(): void {
    this.armed = true;
    this.held = ArmsUpGesture.HOLD_S;
    this.active = true;
  }

  /** forget a hold in progress (the player changed craft some other way) */
  reset(): void {
    this.held = 0;
    this.active = false;
  }
}

export interface BoardingInput {
  /** both arms are up now */
  up: boolean;
  /** the armsRaised axis (0..1) when it is known */
  raised: number | null;
  /** the "next craft" key was pressed this frame */
  next?: boolean;
  /** something else owns the prompt (Tidewater's walker has its own E prompt): offer nothing */
  suppress?: boolean;
}

export interface BoardingOutput {
  /** the craft to show in the prompt, and to board on Enter */
  target: string | null;
  /** the arms-up hold completed this frame: board `target` */
  fired: boolean;
  /** more than one craft is within reach (the prompt mentions the next-craft key) */
  several: boolean;
  /** 0..1 through the arms-up hold */
  progress: number;
}

/**
 * The whole decision, frame by frame: what is on offer, what the prompt shows, and what an arms-up
 * hold boards. The fleet gives it the player and the craft as candidates and acts on the answer.
 *
 *   offer    chooseCraft(), held steady; N pins the next craft within reach for a few seconds; a
 *            swimmer who glides on past keeps the last offer for a few seconds while still close
 *   target   the offer, except while the arms are up: then the craft the player was answering
 *            when they began to raise them, for as long as it is still close by
 */
export class Boarding {
  static readonly LINGER_S = 3.5;
  static readonly LINGER_M = 12;
  static readonly PIN_S = 6;
  private offer: string | null = null;
  private history = new OfferHistory();
  private arms = new ArmsUpGesture();
  private latch: string | null = null;
  private pin: { id: string; until: number } | null = null;
  private last: { id: string; until: number } | null = null;
  private now = 0;

  update(dt: number, p: BoardPlayer, cands: BoardCandidate[], input: BoardingInput): BoardingOutput {
    this.now += dt;
    const close = (id: string): boolean => {
      const c = cands.find((x) => x.id === id);
      return !!c && hullDistance(c, p.x, p.z).d < c.radius + Boarding.LINGER_M;
    };
    let best = chooseCraft(p, cands, this.offer)?.id ?? null;
    const reach = craftInReach(p, cands, this.offer);
    if (input.next && reach.length > 1) this.pin = { id: nextCraft(p, cands, best)!, until: this.now + Boarding.PIN_S };
    if (this.pin) {
      if (this.now < this.pin.until && reach.some((s) => s.id === this.pin!.id)) best = this.pin.id;
      else this.pin = null;
    }
    if (best) this.last = { id: best, until: this.now + Boarding.LINGER_S };
    else if (this.last && this.now < this.last.until && close(this.last.id)) best = this.last.id;
    if (input.suppress) best = null;
    this.offer = best;
    this.history.note(this.now, best);

    const g = this.arms.update(dt, input.up, input.raised);
    if (g.started) this.latch = this.history.answered(this.now, g.ago) ?? best;
    else if (!this.arms.active && !g.fired) this.latch = null;
    let target = best;
    if (this.latch) {
      if (close(this.latch)) target = this.latch;
      else this.latch = null;
    }
    // arms held up with nothing to board yet: the hold waits, and boards as soon as there is
    if (g.fired && target === null) this.arms.unfire();
    else if (g.fired) this.latch = null;
    return { target, fired: g.fired && target !== null, several: reach.length > 1, progress: g.progress };
  }

  /** While aboard a craft only the gesture runs (it steps off). `allowed`: stepping off is possible
   *  now (at the float, slow enough); a hold that completes before that waits for it. */
  aboard(dt: number, input: BoardingInput, allowed = true): { fired: boolean; progress: number } {
    const g = this.arms.update(dt, input.up, input.raised);
    if (g.fired && !allowed) { this.arms.unfire(); return { fired: false, progress: 1 }; }
    return { fired: g.fired, progress: g.progress };
  }

  /** the player changed craft, or a card is open: forget the offer and any hold in progress */
  reset(): void {
    this.offer = this.latch = null;
    this.pin = this.last = null;
    this.history.clear();
    this.arms.reset();
  }
}
