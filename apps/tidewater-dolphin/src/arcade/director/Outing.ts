// An outing in play — the state machine that walks a composed plan (./compose.ts) through the bay
// (./bay.ts). Pure logic: it is told where the player is each frame and says what the current is
// doing; director/module.ts connects it to the game. So the rules that matter at run time are
// tests, not hopes:
//
//   it leads and never pushes   leave the current and it waits where it was; come back and it
//                               resumes. Nothing times out against the player but the way home.
//   the clock is the plan's     `t` is how much of the plan has gone by, and what is left is
//                               plan.totalSec - t: it never rises and is never left standing at
//                               nought. It runs with the player and WAITS with them: it does not
//                               run past the end of the stretch in hand, nor at a gate a swimmer has
//                               still to take. A stretch reached early gives its time to the next
//                               easy one, which is laid that much longer; time spent where the plan
//                               has none (to the float, aboard, out to a craft's gate, bringing her
//                               home) is taken from the easy stretches still to come, down to half
//                               of each. An event that is left or passed by takes its time off at
//                               once. On the way home the clock runs out: while the player is making
//                               way it never reads less than the way still needs, and when it does
//                               run out the ending comes to them where they are.
//   a gate, accepted or passed  an event begins by swimming THROUGH its gate and is declined by
//                               swimming PAST it. A declined event costs nothing.
//   a rest as long as its event the next gate does not open until the easy time since the last
//                               event is at least as long as that event actually ran.
//   the finish always succeeds  the glide home ends on arrival, and if the player never arrives the
//                               ending comes to them where they are.
//   bodies change at the float  an event for another body leads to the float; the player boards by
//                               raising both arms (the fleet's own rule); the current carries on
//                               from the boat, and brings her home afterwards.
//   free flight asks nothing    a player in a body that is open to everyone from the first minute (a
//                               flying animal) who has taken no event on is left alone: the outing is
//                               set aside, with its clock stopped, and resumes when they are back.

import { dist, lineLength, pointAlong, project, projectNear, PACE, type Leg, type Pt, type RouteLayer } from './bay';
import { segmentSeconds, type OutingPlan, type Segment, type SegmentKind, type Effort } from './compose';
import { crossing, gateFrame, type Gate, type OutingContext, type OutingEvent, type PlayerNow } from './events';
import type { Mark } from '../progress/marks';

export type OutingPhase = 'offered' | 'easy' | 'board' | 'gate' | 'event' | 'ashore' | 'ended';
export type EndedBy = 'arrived' | 'time' | 'finish';

/** THE TIMEOUT RULE (one rule, for 07 Glass's countdown and for everyone: COORDINATION/DECISIONS.md,
 *  2026-12-24). What is left is `plan.totalSec - t`. It can only run out on the way home, and when it
 *  does the outing is over: the ending comes to the player where they are, at once, and once. Until
 *  2026-12-24 a player who did not arrive was brought the ending after the glide's time and two-thirds
 *  again and 25 s: with a swim's two-minute glide the countdown stood at 0:00 for up to 109 s.
 *
 *  The way home is laid to bring a player who follows it in this many seconds before the clock runs
 *  out; and while they are making way along it the clock never reads less than the way still needs
 *  at their own pace, so for them it is arriving, not the clock, that ends the outing. */
export const ARRIVE_EARLY_S = 4;
/** on the way home, a player who has made no way along it for this long is not coming: the clock runs out */
export const HOME_STILL_S = 3;
/** An easy stretch is never laid for more than this many times its written time, however far ahead
 *  the outing has run; nor for less than this share of it, however much time went where the plan had
 *  none (a rest is still a rest; the rule that a rest is as long as its event is kept separately, by
 *  the gate). The way home keeps a little less: it is the one stretch that must be reached. */
const STRETCH_MOST = 1.8, STRETCH_LEAST = 0.5, HOME_LEAST = 0.45;

export interface ActualRow {
  kind: SegmentKind | 'board' | 'ashore';
  event: string | null;
  peak: boolean;
  effort: Effort;
  /** seconds on the outing's clock when it began, and how long it really lasted */
  at: number;
  seconds: number;
  planned: number;
  outcome: 'done' | 'declined' | 'left' | 'skipped' | 'cut' | '';
  number?: number;
  mark?: Mark;
  /** easy seconds between the previous event's end and this event's start (events only) */
  restBefore?: number;
  /** what that rest had to be at least */
  restNeeded?: number;
}

export interface OutingHooks {
  /** the card for an event id (null: not registered) */
  card(id: string): OutingEvent | null;
  /** everything a card is told when it begins */
  context(ev: OutingEvent, seg: Segment, leg: Leg): OutingContext;
  /** who the player is now: 'dolphin', or the id of the craft in hand */
  body(): string;
  /** where to come alongside to board a body, and where to bring a craft to step off */
  alongside(body: string): Pt | null;
  ashore(): Pt | null;
  /** record a finished (or abandoned) event; returns the mark of record */
  result(ev: OutingEvent, seg: Segment, number: number, mark: Mark, seconds: number, finished: boolean): Mark;
  emit(type: string, data: Record<string, unknown>): void;
  /** the outing is over (the module shows the ending). `by`: the player arrived home, the clock ran
   *  out on the way home, or the player pressed Finish */
  ended(finished: boolean, by?: EndedBy): void;
  /** the events the card itself published since it was last asked (so the director does not say them twice) */
  cardSaid(type: 'event:tick' | 'event:end', id: string): boolean;
}

const GATE_WIDTH = 12;
const REACHED_M = 7;
/** The way home ends nearer its place than any other stretch ends: the last metres are the ones on
 *  which the player is facing the finishing place's view (bay.ts, `approach`), and an ending that
 *  came ten metres short of the place came before they had turned to it. */
const HOME_REACHED_M = 3;
/** How far before a gate, along the way to it, the gate can be seen: lit, named and (if the rest has
 *  been long enough) open. As first built a gate appeared when the easy stretch before it was
 *  reached, seven metres and a second and a half short of it: nobody could look at it and swim by.
 *  (Found 2026-12-09: a player who meant to leave an event was through its gate two seconds after
 *  it was shown.) At an easy pace 75 m is some fifteen seconds. */
export const GATE_SIGHT_M = 75;
/** further than this from the line of the current, a player is not following it (the lane of light is 2.8 m either side) */
const OFF_THE_WAY_M = 9;
/** A craft boarded at the float for an event finds its gate at least this far from where she lay
 *  (and out along the event's own course): room to leave the float and turn toward it. */
export const CRAFT_GATE_CLEAR_M = 70;

export class Outing {
  phase: OutingPhase = 'offered';
  /** index of the segment in hand */
  i = 0;
  /** THE OUTING'S CLOCK: seconds of the plan that have gone by (see the header). What is left of the
   *  outing is `plan.totalSec - t`, and that is what a countdown shows. */
  t = 0;
  /** seconds the outing has really been running (not while a card holds the game, nor while it is set
   *  aside): never less than `t`. What happened (`actual`) is written in these. */
  ran = 0;
  segT = 0;
  /** metres made along the leg in hand, and how far off it the player is */
  along = 0;
  off = 0;
  /** easy seconds since the last event ended (or since the start), and what the next gate needs */
  restT = 0;
  restNeed = 0;
  gate: Gate | null = null;
  gateOpen = false;
  /** seconds spent near a gate that was not open yet (the longest single wait, and in all) */
  waitT = 0;
  waitMax = 0;
  waitAll = 0;
  declined = 0;
  /** seconds the player has spent well off the current */
  strayT = 0;
  readonly legs: (Leg | undefined)[];
  readonly actual: ActualRow[] = [];
  readonly results: { id: string; name: string; number: number; unit: string; mark: Mark; seconds: number }[] = [];
  /** the player's easy cruising speed, metres a second (learned as the outing goes) */
  pace: number;
  run: { ev: OutingEvent; ctx: OutingContext; seg: Segment; t: number; seconds: number; tickT: number; offT: number; restBefore: number; restNeeded: number } | null = null;
  private prev: Pt | null = null;
  private offeredAt = -1;
  private early = false;
  private row: ActualRow | null = null;
  private boardT = 0;
  private ashoreThen: 'next' | 'same' = 'next';
  private origin: Pt | null = null;

  constructor(readonly plan: OutingPlan, readonly layer: RouteLayer, private hooks: OutingHooks, pace = 4.2) {
    this.legs = new Array(plan.segments.length);
    this.pace = pace;
  }

  get seg(): Segment { return this.plan.segments[Math.min(this.i, this.plan.segments.length - 1)]; }
  get leg(): Leg | undefined { return this.legs[this.i]; }
  get started(): boolean { return this.phase !== 'offered'; }
  get over(): boolean { return this.phase === 'ended'; }
  /** the player's easy pace against the pace the route is written for */
  // (laid for their whole pace, not four-fifths of it: a player who does not ease in a rest then reaches the gate as it
  // opens instead of waiting at it; one who does ease simply has a longer rest)
  get paceFactor(): number { return Math.min(1.9, Math.max(0.7, this.pace / PACE.easy)); }

  /** set by line(): where the line it last gave begins on its leg, metres; and whether it is a line to something (fixed by its end) */
  lineS0 = 0;
  lineFromEnd = false;
  /** the way the player is heading (the current sets off that way when it can) */
  facing: number | null = null;
  /** something else has the player's attention (the sea trial): no gate opens while this is true */
  hold = false;
  /** The player is in a body that asks nothing (PlayerNow.free) and has taken nothing on, so the
   *  outing is set aside: it keeps its place, its clock is stopped, nothing is measured, counted or
   *  offered, and no ending comes. Being set aside is not leaving, declining or failing, and it lasts
   *  as long as the player likes. */
  aside = false;
  /** seconds set aside in all (for the record; never judged) */
  asideT = 0;
  /** how the outing ended (null until it has), and what the clock had left then */
  endedBy: EndedBy | null = null;
  endedWith = 0;
  /** how each easy stretch was laid against its written time (1 = as written), and how far ahead of the plan (behind it, when negative) the clock was then: for the record */
  readonly stretched: { i: number; k: number; ahead: number }[] = [];

  /** the plan's time, and what is left of it */
  get total(): number { return this.plan.totalSec; }
  get remaining(): number { return Math.max(0, this.total - this.t); }
  /** only the way home is left */
  get homeward(): boolean { return this.started && !this.over && this.i >= this.plan.segments.length - 1 && this.phase === 'easy'; }

  /** when segment `i` begins by the plan, seconds (for an event in another body: when its way out begins) */
  private planAt(i: number): number {
    let at = 0;
    for (let q = 0; q < i && q < this.plan.segments.length; q++) at += segmentSeconds(this.plan.segments[q]);
    return at;
  }

  /** the event in hand: the clock's reading when its planned time is up */
  private evEnd = 0;
  /** seconds the clock has run where the plan had no time, or no more: aboard and bringing a craft home beyond what was planned for it (`borrowed`), and making way along an easy stretch after its time was up (`overran`). Both are taken from the easy stretches still to come. For the record */
  borrowed = 0;
  overran = 0;
  /** the way home was shorter than the time left for it: what was taken off the clock when it was laid (seconds; for the record) */
  homeTrim = 0;
  /** the clock stood still on the last frame (it was waiting for the player) */
  stood = false;
  private wayAlong = 0;
  private wayStill = 0;
  /** the player is making way along the easy stretch in hand */
  private get makingWay(): boolean { return this.wayStill < HOME_STILL_S; }

  /** The least of the plan that must still be left when the clock runs where the plan has no time:
   *  every event not yet run in full (and a craft's way home), half of each easy stretch still to
   *  come, and a way home. */
  private reserve(): number {
    const segs = this.plan.segments, n = segs.length;
    // (the event in hand is still to run at a gate, at the float before it, or when a craft is brought home for a swimmer's gate)
    const pending = this.phase === 'gate' || this.phase === 'board' || (this.phase === 'ashore' && this.ashoreThen === 'same');
    let r = 0;
    for (let j = pending ? this.i : this.i + 1; j < n; j++) {
      const sg = segs[j];
      if (sg.kind === 'event') r += sg.seconds + (sg.detour ? sg.detour.home + (j > this.i ? sg.detour.out : 0) : 0);
      else r += j === n - 1 ? sg.seconds * HOME_LEAST + ARRIVE_EARLY_S : sg.seconds * STRETCH_LEAST;
    }
    return r;
  }

  /** How far the clock may run in the phase in hand (the header says the rule). */
  private limit(): number {
    const n = this.plan.segments.length;
    if (!n) return 0;
    const i = Math.min(this.i, n - 1), seg = this.plan.segments[i];
    if (this.phase === 'event') return this.evEnd;
    if (this.phase === 'easy') {
      if (i < n - 1) {
        // to the end of the stretch's own time; and on past it while the player is still making way
        // along it (the way was long, or they are slow: that time comes out of the easy stretches ahead)
        const end = this.planAt(i) + seg.seconds;
        return this.makingWay ? Math.max(end, this.total - this.reserve()) : end;
      }
      // the way home: it runs out, but not on a player who is still coming
      const leg = this.leg;
      const eta = leg && this.makingWay ? Math.max(0, leg.length - this.along - HOME_REACHED_M) / Math.max(this.pace, 1.5) : 0;
      return this.total - eta;
    }
    const out = seg.detour ? seg.detour.out : 0;
    // At a gate a swimmer has still to take, the clock runs no further than the event's planned start:
    // it is waiting for them. While the gate is still gathering it is the game that makes them wait, and
    // that time is the outing's (from the easy stretches still to come).
    // (And an event that is taken by coming up beside something that moves, the humpback, has a swim to
    // her that no gate has: the clock runs through it too.)
    if (this.phase === 'gate' && this.hooks.body() === 'dolphin') {
      const near = seg.event ? this.hooks.card(seg.event.id)?.accept === 'near' : false;
      return this.gateOpen && !near ? this.planAt(i) : Math.max(this.planAt(i), this.total - this.reserve());
    }
    // to the float, aboard, out to her gate: the time planned for it, then from the easy time still to come
    if (this.phase === 'gate' || this.phase === 'board') return Math.max(this.planAt(i) + out, this.total - this.reserve());
    // bringing her home: the same
    return Math.max(this.ashoreThen === 'next' ? this.planAt(i) + segmentSeconds(seg) : 0, this.total - this.reserve());
  }

  /** How long the easy stretch that begins at segment `i` is laid, against its written time. An
   *  outing that has run AHEAD of its plan (a first outing is laid for a pace the player then beats:
   *  it played 83 to 90 % of its time on 2026-12-09; an event that was over early) is given the
   *  difference here. One whose clock has run where the plan had no time (a hand-over at the float:
   *  11:55 of 10:40 on 2026-12-09) gives it back here, down to half the stretch. The way home is laid
   *  for all that is left, less a few seconds. */
  private schedule(i: number): number {
    const segs = this.plan.segments;
    if (!this.started) return 1;
    let R = 0, j = i;
    for (; j < segs.length && segs[j].kind !== 'event'; j++) R += segs[j].seconds;
    if (R <= 0) return 1;
    const home = j >= segs.length;
    const ahead = this.planAt(i) - this.t;
    const want = home ? this.remaining - ARRIVE_EARLY_S : R + ahead;
    // (never shorter than the rest still owed: a stretch cut below it only brings the player to a gate that is not open yet)
    const k = Math.min(STRETCH_MOST, Math.max(home ? HOME_LEAST : STRETCH_LEAST, home ? 0 : (this.restNeed - this.restT) / R, want / R));
    this.stretched.push({ i, k: Math.round(k * 100) / 100, ahead: Math.round(ahead * 10) / 10 });
    return k;
  }

  private lay(i: number, from: Pt): void {
    if (this.legs[i]) return;
    const part = this.layer.layStretch(i, from, this.paceFactor * this.schedule(i), this.facing);
    part.forEach((l, k) => { this.legs[i + k] = l; });
  }

  /** lay the first stretch (the current is on the water before the player has moved) */
  offer(at: Pt): void {
    this.origin = { x: at.x, z: at.z };
    this.lay(0, at);
  }

  /** the outing's clock starts */
  begin(at: Pt): void {
    if (this.started) return;
    if (!this.legs[0]) this.offer(at);
    this.phase = 'easy';
    this.t = 0;
    this.ran = 0;
    this.hooks.emit('outing:start', { length: this.plan.length, mood: this.plan.mood, seed: this.plan.seed, date: this.plan.date });
    this.enterSegment(0, at);
  }

  private openRow(kind: ActualRow['kind'], seg: Segment | null): void {
    this.closeRow('');
    this.row = { kind, event: seg && seg.event ? seg.event.id : seg && seg.skill ? `skill:${seg.skill}` : null, peak: !!(seg && seg.peak), effort: seg ? seg.effort : 'easy', at: Math.round(this.ran * 10) / 10, seconds: 0, planned: seg ? seg.seconds : 0, outcome: '' };
    this.actual.push(this.row);
  }

  private closeRow(outcome: ActualRow['outcome']): void {
    if (!this.row) return;
    this.row.seconds = Math.round((this.ran - this.row.at) * 10) / 10;
    if (outcome) this.row.outcome = outcome;
    else if (!this.row.outcome) this.row.outcome = 'done';
    this.row = null;
  }

  private enterSegment(j: number, from: Pt): void {
    const segs = this.plan.segments;
    if (j >= segs.length) { this.end(true); return; }
    this.i = j;
    this.segT = 0;
    this.along = 0;
    this.wayAlong = 0; this.wayStill = 0;
    this.gate = null; this.gateOpen = false; this.offeredAt = -1; this.early = false; this.waitT = 0;
    const seg = segs[j];
    this.lay(j, from);
    if (seg.kind === 'event') { this.enterGate(from); return; }
    this.phase = 'easy';
    this.openRow(seg.kind, seg);
    this.hooks.emit('outing:segment', { name: seg.kind, index: j });
    // The way home is laid: if it is shorter than the time that was left for it (the bay had no longer
    // way; a quick swimmer), the outing will be over sooner, and the clock says so now.
    if (j === segs.length - 1 && this.leg) {
      const eta = this.leg.length / Math.max(this.pace, 1.5) + ARRIVE_EARLY_S;
      if (this.remaining > eta + 1) { this.homeTrim = Math.round((this.remaining - eta) * 10) / 10; this.t = this.total - eta; }
    }
    if (seg.kind === 'glide') this.hooks.emit('outing:glide', { place: this.leg ? this.leg.to : undefined });
  }

  private enterGate(from: Pt): void {
    const seg = this.seg;
    const ev = this.hooks.card(seg.event!.id);
    const leg = this.leg;
    if (!ev || !leg) { this.skip(from, 'skipped'); return; }
    // a swimmer's event, and the player is in a craft (one they took on their own): home with her first
    if (ev.body === 'dolphin' && this.hooks.body() !== 'dolphin') { this.goAshore('same'); return; }
    // another body: to the float first
    if (ev.body !== this.hooks.body() && ev.body !== 'any') {
      this.phase = 'board';
      this.boardT = 0;
      this.openRow('board', seg);
      this.hooks.emit('outing:segment', { name: 'board', index: this.i });
      return;
    }
    this.phase = 'gate';
    const g = leg.gate ?? { x: leg.pts[0].x, z: leg.pts[0].z, psi: 0 };
    this.gate = { x: g.x, z: g.z, psi: g.psi, width: ev.body === 'dolphin' ? GATE_WIDTH : GATE_WIDTH + 6 };
    this.prev = null;
  }

  private skip(from: Pt, outcome: ActualRow['outcome']): void {
    const seg = this.seg;
    this.closeRow('');
    this.actual.push({ kind: 'event', event: seg.event ? seg.event.id : null, peak: !!seg.peak, effort: seg.effort, at: Math.round(this.ran * 10) / 10, seconds: 0, planned: seg.seconds, outcome });
    // (an event that is not taken is not coming: its time is off the clock at once; and so are its way
    // out and home, if the player never took the craft)
    this.t = Math.max(this.t, this.planAt(this.i) + (seg.detour ? seg.detour.out : 0)) + seg.seconds;
    if (seg.detour && this.hooks.body() === 'dolphin') this.t += seg.detour.home;
    this.carryOn(from);
  }

  /** After an event (finished, left, or passed by): on to the next segment, unless the player is in a
   *  craft and what comes next is not hers. Then she is brought home first. (As first written only a
   *  FINISHED event did this: a boat's event that was rowed past left the player in the boat for the
   *  rest, and the next swimmer's gate then "waited for a dolphin at the float". Played 2026-12-09.) */
  private carryOn(from: Pt): void {
    const next = this.plan.segments.slice(this.i + 1).find((s) => s.kind === 'event');
    const body = this.hooks.body();
    if (body !== 'dolphin' && !(next && (next.event!.body === body || next.event!.body === 'any'))) { this.goAshore('next'); return; }
    this.enterSegment(this.i + 1, from);
  }

  /** bring the craft home and wait for the player to step off; then the next segment, or (when it
   *  was a swimmer's gate that was come to in a craft) the same one */
  private goAshore(then: 'next' | 'same'): void {
    this.phase = 'ashore';
    this.ashoreThen = then;
    this.gate = null;
    this.openRow('ashore', null);
    this.hooks.emit('outing:segment', { name: 'ashore', index: this.i });
  }

  private accept(p: PlayerNow): void {
    const seg = this.seg, leg = this.leg!;
    const ev = this.hooks.card(seg.event!.id)!;
    this.hooks.emit('event:accept', { event: ev.id });
    const ctx = this.hooks.context(ev, seg, leg);
    this.closeRow('');
    this.openRow('event', seg);
    this.row!.restBefore = Math.round(this.restT * 10) / 10;
    this.row!.restNeeded = Math.round(this.restNeed * 10) / 10;
    this.run = { ev, ctx, seg, t: 0, seconds: seg.seconds, tickT: 0, offT: 0, restBefore: this.restT, restNeeded: this.restNeed };
    this.evEnd = this.t + seg.seconds;
    this.phase = 'event';
    this.gate = null;
    if (seg.peak) this.hooks.emit('outing:peak', { event: ev.id });
    ev.begin(ctx);
    void p;
  }

  private decline(p: PlayerNow): void {
    const seg = this.seg;
    this.hooks.emit('event:decline', { event: seg.event!.id });
    this.declined++;
    this.skip(p, 'declined');
  }

  private finishEvent(p: PlayerNow, finished: boolean): void {
    const r = this.run;
    if (!r) return;
    this.run = null;
    const number = r.ev.number();
    let mark: Mark = 0;
    if (finished) mark = r.ev.end();
    else if (r.ev.abandon) r.ev.abandon();
    else r.ev.end();
    mark = this.hooks.result(r.ev, r.seg, number, finished ? mark : 0, r.t, finished);
    if (!this.hooks.cardSaid('event:end', r.ev.id)) this.hooks.emit('event:end', { event: r.ev.id, number, unit: r.ev.unit, mark });
    if (this.row) { this.row.number = number; this.row.mark = mark; }
    this.closeRow(finished ? 'done' : 'left');
    if (finished) this.results.push({ id: r.ev.id, name: r.ev.name, number, unit: r.ev.unit, mark, seconds: Math.round(r.t * 10) / 10 });
    // a rest at least as long as the event actually ran
    this.restNeed = r.t;
    this.restT = 0;
    // An event that was LEFT is not coming back: what was left of its time is off the clock at once.
    // One that was over early (the narrows threaded inside its forty seconds) keeps its time: the
    // outing is that much ahead of its plan, and the next easy stretch is laid that much longer.
    if (!finished) this.t = Math.max(this.t, this.evEnd);
    // a craft goes home before the current carries on, unless the next event is hers too
    this.carryOn(p);
  }

  /** Finish was pressed (it may be at any time): what is in hand is put down, and the ending comes */
  finishNow(): void {
    if (this.phase === 'ended' || this.phase === 'offered') { this.phase = 'ended'; return; }
    if (this.run) { const r = this.run; this.run = null; if (r.ev.abandon) r.ev.abandon(); else r.ev.end(); this.closeRow('cut'); }
    this.end(this.seg.kind === 'glide', 'finish');
  }

  /** the outing ends, ONCE: however many things ask for it in a frame (an arrival, the clock, Finish) */
  private end(finished: boolean, by: EndedBy = 'arrived'): void {
    if (this.phase === 'ended') return;
    this.closeRow(finished ? 'done' : 'cut');
    if (by === 'time') this.t = this.total;
    this.endedBy = by;
    this.endedWith = Math.round(this.remaining * 10) / 10;
    this.phase = 'ended';
    this.gate = null;
    this.hooks.ended(finished, by);
  }

  /** once a frame while the game is not held by a card */
  update(dt: number, p: PlayerNow): void {
    if (this.phase === 'ended' || dt <= 0) return;
    const here: Pt = { x: p.x, z: p.z };
    this.facing = p.yaw;
    if (this.phase === 'offered') {
      // the clock starts when the player sets off (never by moving about in a body that asks nothing)
      if (!p.free && this.origin && dist(this.origin, here) > 5) this.begin(here);
      this.prev = here;
      return;
    }
    // free flight asks nothing: set aside until they are back, unless they are with the current after all
    const aside = !!p.free && !this.withCurrent();
    if (aside !== this.aside) { this.aside = aside; this.hooks.emit(aside ? 'outing:aside' : 'outing:resume', { index: this.i }); }
    if (aside) { this.asideT += dt; this.prev = null; return; }
    this.ran += dt;
    this.segT += dt;
    // the clock runs with the player, and waits with them (limit())
    {
      const was = this.t, lim = this.limit();
      this.t = Math.min(this.t + dt, Math.max(this.t, lim));
      const went = this.t - was;
      this.stood = went < dt * 0.5;
      if (went > 0) {
        const sg = this.seg, at = this.planAt(this.i);
        if (this.phase === 'easy' && this.i < this.plan.segments.length - 1 && this.t > at + sg.seconds) this.overran += went;
        else if ((this.phase === 'board' || this.phase === 'gate') && this.t > at + (sg.detour ? sg.detour.out : 0)) this.borrowed += went;
        else if (this.phase === 'ashore' && this.t > (this.ashoreThen === 'next' ? at + segmentSeconds(sg) : at)) this.borrowed += went;
      }
    }
    const seg = this.seg, leg = this.leg;
    // (the pace is a swimmer's: a boat, or anything that flies, is not a quick or a slow swimmer)
    if (p.kind === 'swim' && !p.airborne && p.speed > 1.5 && (this.phase === 'easy')) this.pace += (Math.min(p.speed, 8) - this.pace) * Math.min(1, dt / 20);

    if (this.phase === 'easy' && leg) {
      this.restT += dt;
      // (followed near where the player last was on it: a leg that comes back beside itself must not
      // carry them from the way out to the way back, nor end because its end lies near its beginning)
      let pr = projectNear(leg.pts, here, this.along, 20, 15);
      // (a player who comes back to the current further up it than where they left it has rejoined it there)
      if (pr.off > 25) { const g = project(leg.pts, here); if (g.off < 10 && g.s > this.along) pr = g; }
      this.off = pr.off;
      if (pr.off < 40) this.along = Math.max(this.along, pr.s);
      this.strayT = pr.off > 40 ? this.strayT + dt : this.strayT;
      const end = leg.pts[leg.pts.length - 1];
      const last = this.i + 1 >= this.plan.segments.length;
      // (is the player still making way along it)
      if (this.along > this.wayAlong + 0.3) { this.wayAlong = this.along; this.wayStill = 0; } else this.wayStill += dt;
      const reached = last ? this.along >= leg.length - HOME_REACHED_M : this.along >= leg.length - REACHED_M || (dist(here, end) < 10 && this.along >= leg.length - 40);
      // A gate in sight is come to by any way: cutting the corner to it, or swimming wide of it, is
      // arriving at it. (Otherwise a player who saw it and swam by, off the way, had not "reached"
      // the end of the stretch: nothing was declined and the current waited behind them.)
      // (Only for a player who has LEFT the way. The way itself may cross the gate's line off to one
      // side before it comes round to the gate: a swimmer following the light was "declined" there, in
      // both worlds on the same date, in the third round. And only close by: see crossing().)
      const sg = reached || pr.off <= OFF_THE_WAY_M ? null : this.sight;
      const came = sg && this.prev ? crossing(sg.gate, this.prev, here) : 'none';
      if (reached) { if (last) this.end(true, 'arrived'); else this.enterSegment(this.i + 1, here); }
      else if (came !== 'none') {
        const was = this.prev;
        this.enterSegment(this.i + 1, here);
        // (the crossing that brought them is the crossing that counts)
        if ((this.phase as OutingPhase) === 'gate' && this.gate) { this.prev = was; if (this.atGate(0, p, here)) return; }
      }
      // THE TIMEOUT RULE: the finish always succeeds. On the way home the clock runs out, and when it
      // does the ending comes to the player where they are (nothing is left standing at 0:00).
      else if (last && this.t >= this.total - 1e-6) this.end(true, 'time');
    } else if (this.phase === 'board') {
      this.restT += dt;
      this.boardT += dt;
      const ev = this.hooks.card(seg.event!.id);
      if (ev && this.hooks.body() === ev.body) {
        // aboard: the current carries on from the boat
        this.closeRow('done');
        this.legs[this.i] = undefined;
        // (the event's leg is laid again from where the boat lies, with its gate standing out along
        // its own course, clear of her berth and facing down the course: she leaves the float, rows
        // out through the gate, and is on her way to the far mark. bay.ts, layStretch, says what was
        // seen when the gate stood at the course's start.)
        const part = this.layer.layStretch(this.i, here, this.paceFactor, this.facing, { from: here, clear: CRAFT_GATE_CLEAR_M });
        if (part.length) this.legs[this.i] = part[part.length - 1];
        this.phase = 'gate';
        const l = this.legs[this.i]!;
        const g = l.gate ?? { x: l.pts[0].x, z: l.pts[0].z, psi: 0 };
        this.gate = { x: g.x, z: g.z, psi: g.psi, width: GATE_WIDTH + 6 };
        this.prev = null;
      }
    } else if (this.phase === 'ashore') {
      this.restT += dt;
      if (this.hooks.body() === 'dolphin') { this.closeRow('done'); this.enterSegment(this.ashoreThen === 'same' ? this.i : this.i + 1, here); }
    } else if (this.phase === 'gate' && this.gate) {
      if (this.atGate(dt, p, here)) return;
    } else if (this.phase === 'event' && this.run) {
      const r = this.run;
      r.t += dt;
      r.ev.update(dt);
      r.tickT += dt;
      if (r.tickT >= 0.5) {
        r.tickT = 0;
        if (!this.hooks.cardSaid('event:tick', r.ev.id)) this.hooks.emit('event:tick', { event: r.ev.id, number: r.ev.number(), unit: r.ev.unit });
      }
      // left it: well off its course for a while, or changed body
      if (leg) {
        let far: boolean;
        if (leg.course) { const pr = projectNear(leg.pts, here, this.along, 20, 15); far = pr.off > 75; if (!far) this.along = Math.max(this.along, pr.s); }
        else far = r.ev.accept === 'near' ? false : dist(here, leg.pts[leg.pts.length - 1]) > 140;
        r.offT = far ? r.offT + dt : 0;
      }
      if (r.t >= r.seconds || (r.ev.done && r.ev.done())) this.finishEvent(p, true);
      else if (r.offT > 8 || (r.ev.body !== 'any' && r.ev.body !== this.hooks.body())) this.finishEvent(p, false);
    }
    this.prev = here;
  }

  /** At a gate: is it open yet, has the player come through it, past it, or gone on by. Returns true
   *  when the frame is finished with (the event was passed over). */
  private atGate(dt: number, p: PlayerNow, here: Pt): boolean {
    const seg = this.seg, leg = this.leg;
    if (!this.gate) return false;
    this.restT += dt;
    const ev = this.hooks.card(seg.event!.id)!;
    const near = ev.accept === 'near';
    if (near) {
      const tgt = ev.target ? ev.target() : null;
      if (!tgt) { this.skip(here, 'skipped'); this.prev = here; return true; }
      this.gate.x = tgt.x; this.gate.z = tgt.z;
    }
    const wasOpen = this.gateOpen;
    this.gateOpen = this.restT >= this.restNeed && !this.hold;
    const d = dist(here, this.gate);
    if (!this.gateOpen && d < 30) { this.waitT += dt; this.waitAll += dt; this.waitMax = Math.max(this.waitMax, this.waitT); }
    if (this.gateOpen && !wasOpen) {
      this.offeredAt = this.ran;
      this.hooks.emit('event:offer', { event: ev.id, body: ev.body, place: leg ? leg.to : undefined });
    }
    if (near) {
      if (this.gateOpen && d < 21) this.accept(p);
      // she has gone on her way and the player theirs: the current moves on without a word
      else if (this.gateOpen && this.ran - this.offeredAt > 80 && d > 70) this.decline(p);
    } else {
      const x = this.prev ? crossing(this.gate, this.prev, here) : 'none';
      const f = gateFrame(this.gate, here);
      if (x === 'through') { if (this.gateOpen) this.accept(p); else this.early = true; }
      else if (x === 'past' && this.gateOpen) this.decline(p);
      // came through a moment before it opened and is still just beyond it: that was a yes
      else if (this.early && this.gateOpen && f.ahead >= 0 && f.ahead < 45 && Math.abs(f.side) < 30) this.accept(p);
      // swam on down the bay beside it: that is a no
      else if (this.gateOpen && f.ahead > 70 && Math.abs(f.side) < 90) this.decline(p);
      if (!this.gateOpen && f.ahead > 60) this.early = false;
    }
    return false;
  }

  /** The gate of the event that comes next, once the player is near enough to see it (and null
   *  before that, in an event, or when the next thing is not a gate to swim through). It is where
   *  the gate will stand, so what is drawn for it does not move when the stretch ends. */
  get sight(): { gate: Gate; open: boolean; gather: number; event: string } | null {
    if (this.phase !== 'easy' || this.aside) return null;
    const next = this.plan.segments[this.i + 1], leg = this.leg, nl = this.legs[this.i + 1];
    if (!next || next.kind !== 'event' || !leg || !nl || !nl.gate) return null;
    if (leg.length - this.along > GATE_SIGHT_M) return null;
    const ev = this.hooks.card(next.event!.id);
    if (!ev || ev.accept === 'near' || (ev.body !== this.hooks.body() && ev.body !== 'any')) return null;
    const g = nl.gate;
    return {
      gate: { x: g.x, z: g.z, psi: g.psi, width: ev.body === 'dolphin' ? GATE_WIDTH : GATE_WIDTH + 6 },
      open: this.restT >= this.restNeed && !this.hold, gather: this.restNeed > 0 ? Math.min(1, this.restT / this.restNeed) : 1, event: ev.id,
    };
  }

  /** A player in a body that asks nothing is with the current all the same while an event they took
   *  on is running, and at the gate of an event that is for the body they are in (or for any body):
   *  an offer may stand, and be flown past. Otherwise the outing is aside. */
  private withCurrent(): boolean {
    if (this.phase === 'event') return true;
    // (the gate of an event for this body; or the current was waiting for them to become this body, and they have)
    if ((this.phase === 'gate' || this.phase === 'board') && this.seg.event) {
      const ev = this.hooks.card(this.seg.event.id);
      return !!ev && (ev.body === this.hooks.body() || (ev.body === 'any' && this.phase === 'gate'));
    }
    return false;
  }

  /** The outing's clock, for whoever shows it (director.clock() adds 'none' and 'held'). `waiting`:
   *  it stood still on the last frame, for the player (the end of a stretch not yet reached, a gate to
   *  take, and on the way home a player who is still coming). */
  clock(): { state: 'offered' | 'running' | 'waiting' | 'aside' | 'ended'; totalSec: number; elapsedSec: number; remainingSec: number; ranSec: number; homeward: boolean; endedBy: EndedBy | null } {
    const state = this.phase === 'offered' ? 'offered' : this.phase === 'ended' ? 'ended' : this.aside ? 'aside' : this.stood ? 'waiting' : 'running';
    return { state, totalSec: this.total, elapsedSec: Math.round(this.t * 10) / 10, remainingSec: this.phase === 'ended' ? 0 : Math.round(this.remaining * 10) / 10, ranSec: Math.round(this.ran * 10) / 10, homeward: this.homeward, endedBy: this.endedBy };
  }

  /** The current as a line on the water, from the player onward (null: there is nothing to follow
   *  just now: a spot event, or the outing is over). What the ribbon draws and Luma leads along. */
  line(p: Pt): Pt[] | null {
    const leg = this.leg;
    this.lineS0 = 0; this.lineFromEnd = false;
    if (this.phase === 'ended' || !leg) return null;
    // set aside: the light lies where it was left on an easy stretch; nothing leads TO anything
    if (this.aside && this.phase !== 'easy') return null;
    const rest = (l: Leg, from: number): Pt[] => {
      const a = pointAlong(l.pts, from);
      const out: Pt[] = [{ x: a.x, z: a.z }];
      for (let k = a.i + 1; k < l.pts.length; k++) out.push(l.pts[k]);
      return out;
    };
    if (this.phase === 'offered') return rest(leg, 0);
    if (this.phase === 'easy') { this.lineS0 = this.along; return rest(leg, this.along); }
    // (the rest are drawn from the player to something: their light is fixed by its distance from that)
    this.lineFromEnd = true;
    if (this.phase === 'board') { const a = this.hooks.alongside(this.seg.event!.body); return a ? [p, a] : null; }
    if (this.phase === 'ashore') { const a = this.hooks.ashore(); return a ? [p, a] : null; }
    if (this.phase === 'gate' && this.gate) {
      // up to the gate, then a little way through it
      const g = this.gate;
      return [p, { x: g.x, z: g.z }, { x: g.x + Math.sin(g.psi) * 14, z: g.z + Math.cos(g.psi) * 14 }];
    }
    if (this.phase === 'event' && this.run) {
      if (leg.course) { const a = Math.min(this.along, lineLength(leg.pts) - 1); this.lineFromEnd = false; this.lineS0 = a; return rest(leg, a); }
      const t = this.run.ev.target ? this.run.ev.target() : null;
      return t ? [p, t] : null;
    }
    return null;
  }

  /** what is planned and what has happened, small enough to read thirty times a second */
  state(): Record<string, unknown> {
    const seg = this.seg, r = this.run;
    return {
      phase: this.phase, i: this.i, kind: seg ? seg.kind : null, event: seg && seg.event ? seg.event.id : null, peak: !!(seg && seg.peak),
      // (`t` here is as it has always been for the harness: seconds the outing has really run. The clock is `clock` and `remaining`.)
      t: Math.round(this.ran * 10) / 10, segT: Math.round(this.segT * 10) / 10, planned: seg ? seg.seconds : 0,
      clock: Math.round(this.t * 10) / 10, total: this.total, remaining: Math.round(this.remaining * 10) / 10, homeward: this.homeward, stood: this.stood, borrowed: Math.round(this.borrowed), overran: Math.round(this.overran),
      along: Math.round(this.along), legLength: this.leg ? Math.round(this.leg.length) : 0, off: Math.round(this.off),
      gate: this.gate ? { x: Math.round(this.gate.x * 10) / 10, z: Math.round(this.gate.z * 10) / 10, psi: Math.round(this.gate.psi * 100) / 100, width: this.gate.width, open: this.gateOpen } : null,
      restT: Math.round(this.restT * 10) / 10, restNeed: Math.round(this.restNeed * 10) / 10,
      waitMax: Math.round(this.waitMax * 10) / 10, waitAll: Math.round(this.waitAll * 10) / 10, declined: this.declined, strayT: Math.round(this.strayT),
      run: r ? { id: r.ev.id, t: Math.round(r.t * 10) / 10, seconds: r.seconds, number: r.ev.number() } : null,
      pace: Math.round(this.pace * 100) / 100, results: this.results.length,
      aside: this.aside, asideT: Math.round(this.asideT),
    };
  }
}
