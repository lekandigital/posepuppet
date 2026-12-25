// The rowing events — three small games inside an outing, each with one plain number (03 Oars):
//
//   the crossing    long steady strokes to a far mark                 metres made good for every stroke
//   the power ten   ten strokes at full length                        her speed at the tenth
//   the regatta     250 m (rowboat) or 500 m (scull) in lanes against three ghost crews   place, and time
//
// Each is an EventCard (kernel/registry.ts): 02 The Current's director offers, begins, updates and
// ends it; until that exists the runner in ./module.ts does. An event publishes `event:tick` and
// `event:end` itself and says what to show through view(). No DOM, no engine: what it knows of the
// boat and the bay comes through RowEnv, so the logic is tested in Node (test/arcade/row/events.ts).
// Strokes, metres, seconds: no watts, no calories.
//
// FOR THE DIRECTOR (02's decision of 2026-12-06, "How the director runs an event card"): the ids
// are `crossing`, `power-ten`, `regatta` for the scull and `crossing:rowboat`, `power-ten:rowboat`,
// `regatta:rowboat` for the rowboat (02's stand-in is `crossing`: this one takes its place). Each
// card carries the optional extras the director understands (better, done, cue, course, demo, peak,
// abandon, format, ghost, conditions), and when begin() is handed the director's context it rows the
// director's own course: the crossing to the end of `ctx.course`, the regatta down lanes laid
// along `ctx.course` from `ctx.site`.
//
// WHAT THE DIRECTOR DOES WITH A CARD, AND WHAT A RACE THEREFORE ASKS OF IT (read in 02's code and
// then played, 2026-12-25; docs/arcade/03-oars.md, "Stage B"):
//   - it ends an event when the time it gave is up, and it gives an outing's peak the card's own
//     `seconds[0]`. A race over a fixed distance is not over until the line is crossed, so
//     `seconds[0]` is the time a rower who is rowing takes over that distance, not a wish;
//   - it gives an event up when the player is more than 75 m from the course it laid for eight
//     seconds, and its water ends 336 m out. A race is therefore rowed down the director's own
//     line (course.ts DIRECTOR_LINE, asked for by name), and is as long as that line holds;
//   - it offers a card that says `conditions: 'calm'` only while the world says the sea is calm
//     (08 sets Tidewater's own "Calm" on such a day and says so on `world:weather`).

import type { EventCard, EventContext } from '../../kernel/registry';
import type { Marker } from '../../kernel/markers';
import type { NumberData } from '../../kernel/hud';
import type { Run, TenResult } from '../../craft/row/run';
import { DIRECTOR_LINE, PAR, REGATTA, along, clearWater, farMark, ghostAt, ghostCrews, lane, laneAlong, markFor, markForPlace, placeOf, pointOn, type GhostCrew, type Lane, type P2, type Terrain } from './course';

export type BoatId = 'scull' | 'rowboat';

/** the boat in hand, as the craft reports it (RowingCraft.facts()) */
export interface RowBoat {
  id: string;
  x: number; z: number; psi: number; speed: number;
  /** strokes counted this outing; the last one's length and quality; strokes a second; metres run */
  strokes: number; length: number; quality: number; rate: number; distance: number;
  run: Run;
}

export interface RowEnv {
  /** the rowing boat the player is in, or null */
  boat(): RowBoat | null;
  terrain: Terrain;
  /** named places of the bay (a crossing prefers one as its far mark) */
  places(): (P2 & { id: string; name: string })[];
  /** the player's best for a key ('regatta:scull', 'crossing:rowboat', 'ten:scull'), or null */
  best(key: string): number | null;
  /** record a result; returns true when it is a new best */
  saveBest(key: string, value: number, lowerIsBetter: boolean): boolean;
  emit(type: 'event:tick' | 'event:end', data: { event: string; number: number; unit?: string; mark?: 0 | 1 | 2 | 3 }): void;
  setMarker(m: Marker): void;
  clearMarkers(prefix: string): void;
}

/** what 02's director adds to the kernel's EventContext, as far as rowing reads it */
export interface DirectorContext extends Partial<EventContext> {
  seconds?: number;
  site?: { x: number; z: number; psi: number };
  course?: P2[];
}

export type Phase = 'idle' | 'approach' | 'ready' | 'live' | 'result';
/** the race both boats row inside an outing: what the director's line holds, in whole fifties (course.ts DIRECTOR_LINE is 258 m) */
export const DIRECTOR_RACE_M = 250;
const mmss = (s: number): string => `${Math.floor(s / 60)}:${(s % 60).toFixed(1).padStart(4, '0')}`;
const BOAT_NAME: Record<BoatId, string> = { scull: 'scull', rowboat: 'rowboat' };

/** what is common to the three */
export abstract class RowEvent implements EventCard {
  abstract readonly id: string;
  abstract readonly name: string;
  abstract readonly effort: 'easy' | 'steady' | 'hard';
  abstract readonly seconds: [number, number];
  abstract readonly unit: string;
  readonly usesLegs: boolean = true;
  needs?: { depth?: number; room?: number; place?: string; chapter?: number } = { depth: 1.5, room: 80, chapter: 2 };

  phase: Phase = 'idle';
  /** seconds since begin() */
  t = 0;
  mark: 0 | 1 | 2 | 3 = 0;
  best = false;
  /** why it could not be run, if it could not ("no open water ahead") */
  refused: string | null = null;

  constructor(readonly body: BoatId, protected env: RowEnv) {}

  get active(): boolean { return this.phase !== 'idle' && this.phase !== 'result'; }
  get finished(): boolean { return this.phase === 'result'; }

  // ---- the optional extras 02's director understands (director/events.ts: OutingExtras)
  better: 'higher' | 'lower' = 'higher';
  /** the sea it suits: 'calm' is offered by the director only on a day the world says is calm; 'any' in any sea */
  conditions: 'calm' | 'any' = 'any';
  /** Luma does not row: nothing is shown before the gate */
  readonly demo = 'none' as const;
  /** it is over before its time is up (the mark reached, the ten taken, the line crossed) */
  done(): boolean { return this.finished; }
  /** how the number reads in the number slot */
  format(n: number): string { return Number.isFinite(n) ? n.toFixed(1) : '—'; }
  /** it was left before the end (she was given up, or rowed away): tidy up, publish nothing */
  abandon(): void {
    if (!this.active) return;
    this.settle(false);
    this.mark = 0;
    this.phase = 'result';
    this.env.clearMarkers(`row:${this.id}:`);
    const b = this.env.boat();
    if (b) b.run.noTen = false;
  }

  begin(ctx?: EventContext): void {
    this.t = 0; this.mark = 0; this.best = false; this.refused = null;
    const b = this.env.boat();
    if (!b || b.id !== this.body) { this.refused = `Board the ${BOAT_NAME[this.body]} first`; this.phase = 'result'; return; }
    this.start(b, (ctx ?? {}) as DirectorContext);
  }

  update(dt: number): void {
    if (!this.active) return;
    this.t += dt;
    const b = this.env.boat();
    if (!b || b.id !== this.body) { this.finish(false); return; } // she was given up
    this.step(dt, b);
  }

  /** called once when it ends: by the director or the runner, or by the event itself when it is over */
  end(): 0 | 1 | 2 | 3 {
    if (this.active) this.finish(false);
    return this.mark;
  }

  abstract number(): number;
  /** what the number slot shows, or null */
  abstract view(): NumberData | null;
  /** one line of instruction in world terms */
  abstract cue(): string;
  protected abstract start(b: RowBoat, ctx: DirectorContext): void;
  protected abstract step(dt: number, b: RowBoat): void;
  /** work out the mark and tidy up; `complete` = the event ran to its own end */
  protected abstract settle(complete: boolean): void;

  protected finish(complete: boolean): void {
    if (!this.active) return;
    this.settle(complete);
    this.phase = 'result';
    this.env.clearMarkers(`row:${this.id}:`);
    const b = this.env.boat();
    if (b) b.run.noTen = false;
    this.env.emit('event:end', { event: this.id, number: this.number(), unit: this.unit, mark: this.mark });
  }
}

// ------------------------------------------------------------------ the crossing

export class Crossing extends RowEvent {
  readonly id: string;
  readonly name = 'The crossing';
  readonly effort = 'steady' as const;
  readonly seconds: [number, number];
  readonly unit = 'm/stroke';
  private target_: (P2 & { name: string; place?: string; distance: number }) | null = null;
  private d0 = 0;
  private strokes0 = 0;
  private made = 0;
  private strokes = 0;
  private toGo = 0;
  private arrived = false;

  readonly ghost = true;

  constructor(body: BoatId, env: RowEnv) {
    super(body, env);
    this.id = body === 'scull' ? 'crossing' : `crossing:${body}`;
    this.seconds = body === 'scull' ? [60, 170] : [70, 190];
  }

  /** what it asks of the water (the director lays a course of this length from its gate) */
  course(seconds: number): { room: number; depth: number } {
    const v = this.body === 'scull' ? 3.2 : 2.1;
    return { room: Math.round(Math.min(Math.max(seconds * v, 140), this.body === 'scull' ? 340 : 230)), depth: 1.5 };
  }

  protected start(b: RowBoat, ctx: DirectorContext): void {
    const scull = this.body === 'scull';
    // the director's own course, when it gives one that is far enough to be a crossing; else a far
    // mark found in open water ahead of her
    const end = ctx.course && ctx.course.length >= 2 ? ctx.course[ctx.course.length - 1] : null;
    const endD = end ? Math.hypot(end.x - b.x, end.z - b.z) : 0;
    this.target_ = end && endD >= 100 ? { x: end.x, z: end.z, name: 'the far mark', distance: endD }
      : farMark(this.env.terrain, { x: b.x, z: b.z }, b.psi, { near: scull ? 220 : 140, far: scull ? 340 : 230, places: this.env.places() });
    if (!this.target_) { this.refused = 'No open water ahead for a crossing: row out into the bay first'; this.phase = 'result'; return; }
    this.d0 = this.toGo = Math.hypot(this.target_.x - b.x, this.target_.z - b.z);
    this.strokes0 = b.strokes;
    this.made = 0; this.strokes = 0; this.arrived = false;
    b.run.noTen = true; // a crossing is steady rowing: reaching the top tier does not arm a power ten
    this.env.setMarker({ id: `row:${this.id}:buoy`, kind: 'buoy', x: this.target_.x, y: 0, z: this.target_.z });
    this.phase = 'live';
  }

  protected step(_dt: number, b: RowBoat): void {
    const t = this.target_!;
    this.toGo = Math.hypot(t.x - b.x, t.z - b.z);
    this.made = this.d0 - this.toGo;
    const n = b.strokes - this.strokes0;
    if (n !== this.strokes) { this.strokes = n; this.env.emit('event:tick', { event: this.id, number: this.number(), unit: this.unit }); }
    this.env.setMarker({ id: `row:${this.id}:label`, kind: 'label', x: t.x, y: 2.6, z: t.z, label: `${t.name} · ${Math.round(this.toGo)} m`, clamp: true });
    if (this.toGo < 12) { this.arrived = true; this.finish(true); } else if (this.t > this.seconds[1]) this.finish(true);
  }

  /** metres made good toward the mark for every stroke taken */
  number(): number { return this.strokes >= 2 ? Math.max(0, this.made) / this.strokes : 0; }

  /** where to row now (the side-on stance's cox steers for it; a playtest reads it) */
  target(): P2 | null { return this.active && this.target_ ? { x: this.target_.x, z: this.target_.z } : null; }

  protected settle(complete: boolean): void {
    const m = markFor(this.number(), PAR[this.body].crossing);
    // the marks are for getting there; most of the way is worth one at most
    this.mark = this.arrived ? m : complete && this.made > 0.6 * this.d0 ? (Math.min(m, 1) as 0 | 1) : 0;
    if (this.arrived && this.strokes >= 5) this.best = this.env.saveBest(this.id, Math.round(this.number() * 100) / 100, false);
  }

  cue(): string {
    if (this.refused) return this.refused;
    if (this.phase === 'result') return this.arrived ? `There in ${this.strokes} strokes` : 'The crossing is left for another day';
    return `Long, steady strokes to ${this.target_ ? this.target_.name : 'the far mark'}`;
  }

  view(): NumberData | null {
    if (this.phase === 'idle') return null;
    const best = this.env.best(this.id);
    return {
      style: 'big', label: this.finished ? (this.best ? 'The crossing · your best yet' : 'The crossing') : 'The crossing', phase: this.finished ? 'result' : 'rhythm',
      value: this.strokes >= 2 ? this.number().toFixed(1) : '—', unit: 'm a stroke', meter: this.d0 > 0 ? Math.min(1, Math.max(0, this.made / this.d0)) : 0,
      cue: this.cue(), foot: this.finished ? `{} · ${Math.round(this.t)} s` : `${Math.round(this.toGo)} m to go · {}`, footStrong: this.finished ? `${this.strokes} strokes` : best ? `best ${best.toFixed(1)}` : `${this.strokes} strokes`,
      marks: [...PAR[this.body].crossing],
    };
  }
}

// ------------------------------------------------------------------ the power ten

export class PowerTenEvent extends RowEvent {
  readonly id: string;
  readonly name = 'The power ten';
  readonly effort = 'hard' as const;
  readonly seconds: [number, number] = [20, 70];
  readonly unit = 'm/s';
  private before: TenResult | null = null;
  private result: TenResult | null = null;
  private n = 0;
  private speed = 0;

  constructor(body: BoatId, env: RowEnv) {
    super(body, env);
    this.id = body === 'scull' ? 'power-ten' : `power-ten:${body}`;
  }

  /** ten strokes need about a hundred metres of open water ahead */
  course(): { room: number; depth: number } { return { room: this.body === 'scull' ? 110 : 70, depth: 1.5 }; }

  protected start(b: RowBoat): void {
    this.before = b.run.lastTen;
    this.result = null; this.n = 0; this.speed = 0;
    this.phase = 'ready';
  }

  protected step(_dt: number, b: RowBoat): void {
    this.speed = b.speed;
    if (this.phase === 'ready') {
      // a breath to settle, then the next stroke is the first of the ten
      if (this.t > 2.5) { b.run.beginTen(); this.phase = 'live'; }
      return;
    }
    const ten = b.run.ten;
    if (ten) {
      if (ten.strokes.length !== this.n) { this.n = ten.strokes.length; this.env.emit('event:tick', { event: this.id, number: ten.strokes[this.n - 1].speed, unit: this.unit }); }
    } else if (b.run.lastTen && b.run.lastTen !== this.before) {
      this.result = b.run.lastTen; this.n = 10;
      this.env.emit('event:tick', { event: this.id, number: this.result.speed, unit: this.unit }); // the tenth
      this.finish(true);
    } else this.finish(true); // abandoned: no stroke for too long
    if (this.active && this.t > this.seconds[1]) this.finish(true);
  }

  /** her speed at the tenth stroke (while it runs: her speed now) */
  number(): number { return this.result ? this.result.speed : this.finished ? 0 : this.speed; }

  protected settle(): void {
    this.mark = this.result ? markFor(this.result.speed, PAR[this.body].ten) : 0;
    if (this.result) this.best = this.env.saveBest(this.id, Math.round(this.result.speed * 100) / 100, false);
  }

  cue(): string {
    if (this.refused) return this.refused;
    if (this.phase === 'ready') return 'Ten long strokes, from your next one';
    if (this.phase === 'live') return this.n < 10 ? `Stroke ${Math.min(this.n + 1, 10)} of ten. Reach, and pull right through` : '';
    return this.result ? `${this.result.full} of ten were full length` : 'The ten was let go';
  }

  view(): NumberData | null {
    if (this.phase === 'idle') return null;
    const best = this.env.best(this.id);
    if (this.finished) return { style: 'big', label: this.best ? 'Power ten · your fastest yet' : 'Power ten', phase: 'result', value: this.result ? this.result.speed.toFixed(1) : '—', unit: this.result ? 'm/s at the tenth' : '', meter: 0, cue: this.cue(), foot: best ? 'best {}' : '', footStrong: best ? `${best.toFixed(1)} m/s` : '', marks: [...PAR[this.body].ten] };
    return { style: 'big', label: 'Power ten', phase: this.phase === 'ready' ? 'rhythm' : 'sprint', value: this.phase === 'ready' ? '10' : String(this.n), unit: this.phase === 'ready' ? 'strokes' : 'of 10', meter: this.n / 10, cue: this.cue(), foot: `${this.speed.toFixed(1)} m/s · {}`, footStrong: best ? `best ${best.toFixed(1)}` : '', marks: [...PAR[this.body].ten] };
  }
}

// ------------------------------------------------------------------ the regatta

export class Regatta extends RowEvent {
  readonly id: string;
  readonly name: string;
  readonly effort = 'hard' as const;
  readonly seconds: [number, number];
  readonly unit = 'place';
  /** the number is her place: lower is better */
  better: 'higher' | 'lower' = 'lower';
  readonly ghost = true;
  /** the lane this race is rowed down (the bay course, or the director's own line when it is open water) */
  lane: Lane;
  /** rival crews handed in by 09 (events/row/module.ts: arcade.rowCourse.addRival), raced instead of the stand-ins */
  rivals: GhostCrew[] = [];
  crews: GhostCrew[] = [];
  private base = 0;
  private prevD = -1;
  private d = 0;
  private off = 0;
  /** race clock: seconds since the player crossed the start line */
  clock = 0;
  time = 0;
  place = 0;
  private completed = false;
  private lastTick = -1;
  /** she is at or beyond the start line and has to come back behind it */
  private back = false;

  constructor(body: BoatId, env: RowEnv) {
    super(body, env);
    this.id = body === 'scull' ? 'regatta' : `regatta:${body}`;
    this.lane = REGATTA[body];
    // (the length is said where the race is shown: begun by a director it is the length of the line the director holds)
    this.name = 'The regatta';
    // THE TIME A RACE TAKES. The director gives an outing's peak `seconds[0]` and ends the event when
    // it is up (played 2026-12-25: at 110 s the scull's 500 m was ended 100 m short of its line, and
    // the rowboat's 250 m, given 90 s, 50 m short; nobody had ever finished a regatta inside an
    // outing). Inside an outing both boats race the director's 250 m line: a regular rower takes
    // 72 s of it in the scull and 108 to 113 s in the rowboat (the par is 110), so the scull's 110 s
    // stands and the rowboat's becomes 140 s: a rower a quarter slower than par still crosses the
    // line. (The scull's 500 m takes 117 to 147 s by body: it needs 180 s the day it is offered.)
    this.seconds = body === 'scull' ? [110, 330] : [140, 300];
    // THE SEA SHE SUITS. The shell has 18 cm of freeboard and a race is rowed hard, head to the sea,
    // out through the mouth of the bay; the rowboat has 40 cm. The scull's regatta asks for a calm
    // day (08 then sets Tidewater's own "Calm" sea and the director offers it); her crossing and her
    // power ten, and every card of the rowboat's, are offered in any sea, and free rowing is never
    // asked anything: no rough water is taken away. What was measured in each sea is in
    // docs/arcade/03-oars.md, "Stage B".
    this.conditions = body === 'scull' ? 'calm' : 'any';
  }

  /** What it asks of the water: the director's own straight line out through the mouth of the bay
   *  (course.ts DIRECTOR_LINE), by name, so that its gate stands on the line and the course it
   *  hands back IS the race. (Asked only for `room`, it laid a wandering line through its anchors
   *  that no straight race can follow, and gave the event up when the boat left it.) */
  course(): { room: number; depth: number; via: string[] } { return { room: Math.min(Math.round(REGATTA[this.body].lengthM), DIRECTOR_RACE_M), depth: 2, via: [...DIRECTOR_LINE] }; }
  format(n: number): string { return ['—', '1st', '2nd', '3rd', '4th'][Math.round(n)] ?? '—'; }
  /** the record's key: the boat's own course under the card's id, any other length beside it (a 250 m time is never a 500 m best) */
  bestKey(): string { const L = Math.round(this.lane.lengthM); return L === Math.round(REGATTA[this.body].lengthM) ? this.id : `${this.id}@${L}`; }

  protected start(b: RowBoat, ctx: DirectorContext): void {
    // The bay course (no director: the stand-in runner's day gate). Begun by the director at its own
    // gate: lanes along the course it laid, for as much of the race as that line holds; or, handed a
    // gate and no straight course, a lane straight on from the gate when the whole of it is open water.
    const full = REGATTA[this.body];
    this.lane = full;
    let flying = false;
    if (ctx.site) {
      const gate = { x: ctx.site.x, z: ctx.site.z };
      const wide = (c: Lane, over: number): boolean => clearWater(this.env.terrain, pointOn(c, -10), pointOn(c, c.lengthM + over), 1.5, c.laneM * 2.5, 8);
      const laid = ctx.course && ctx.course.length >= 2 ? laneAlong(gate, ctx.course, full.lengthM, full.laneM) : null;
      const on = lane(gate, { x: gate.x + Math.sin(ctx.site.psi) * full.lengthM, z: gate.z + Math.cos(ctx.site.psi) * full.lengthM }, full.laneM);
      const own = laid && wide(laid, 20) ? laid : wide(on, 40) ? on : null;
      if (own) { this.lane = own; flying = Math.abs(along(own, b).d) < 14; }
    }
    const c = this.lane;
    const pb = this.env.best(this.bestKey());
    // (the par is for the boat's own course: over another length, the same pace)
    this.base = pb ?? (PAR[this.body].regatta * c.lengthM) / full.lengthM;
    // rivals when there are any (three at most, gentlest first), else the three stand-in crews
    this.crews = this.rivals.length ? this.rivals.slice(0, 3).map((g, i) => ({ ...g, lane: [-1, 1, 2][i] })) : ghostCrews(this.base, pb !== null);
    this.clock = 0; this.time = 0; this.place = 0; this.completed = false; this.lastTick = -1;
    const p = along(c, b);
    this.prevD = p.d; this.d = p.d; this.off = p.off;
    this.back = p.d > -3;
    // the start and finish lines, and the two edges of the player's lane
    this.env.setMarker({ id: `row:${this.id}:start`, kind: 'gate', x: c.start.x, y: 0, z: c.start.z, psi: c.psi, width: c.laneM });
    this.env.setMarker({ id: `row:${this.id}:finish`, kind: 'gate', x: c.finish.x, y: 0, z: c.finish.z, psi: c.psi, width: c.laneM });
    for (const side of [-1, 1]) {
      const a = pointOn(c, 12, (side * c.laneM) / 2), e = pointOn(c, c.lengthM - 12, (side * c.laneM) / 2);
      this.env.setMarker({ id: `row:${this.id}:edge${side}`, kind: 'ribbon', x: a.x, y: 0, z: a.z, points: [a, e], spacing: 25 });
    }
    // begun at the director's gate she is already on the line: the clock starts now
    this.phase = flying ? 'live' : 'approach';
    if (flying) this.prevD = Math.max(p.d, 0);
  }

  protected step(dt: number, b: RowBoat): void {
    const c = this.lane;
    const p = along(c, b);
    this.d = p.d; this.off = p.off;
    if (this.phase === 'approach') {
      if (p.d > -3 && !(this.prevD < 0)) this.back = true;
      if (p.d < -24) this.back = false;
      this.env.setMarker({ id: `row:${this.id}:label`, kind: 'label', x: c.start.x, y: 4.6, z: c.start.z, label: `Regatta start · ${Math.round(Math.hypot(c.start.x - b.x, c.start.z - b.z))} m`, clamp: true });
      // a flying start: the clock runs from the moment her bow crosses the line, within a lane's width of her own
      if (this.prevD < 0 && p.d >= 0 && Math.abs(p.off) < c.laneM * 1.5) {
        this.phase = 'live';
        // the part of this frame after the line was crossed
        this.clock = b.speed > 0.2 ? Math.min(dt, p.d / b.speed) : 0;
        this.env.clearMarkers(`row:${this.id}:label`);
      } else if (this.t > 150) this.finish(false);
      this.prevD = p.d;
      return;
    }
    this.clock += dt;
    // the crews, each in its lane
    let ahead = 0;
    for (const g of this.crews) {
      const gd = ghostAt(g, c.lengthM, this.clock);
      if (gd > this.d) ahead++;
      const q = pointOn(c, Math.min(gd, c.lengthM + 6), g.lane * c.laneM);
      this.env.setMarker({ id: `row:${this.id}:ghost:${g.name}`, kind: 'ghost', x: q.x, y: 0.7, z: q.z, label: g.name });
    }
    this.place = 1 + ahead;
    const sec = Math.floor(this.clock);
    if (sec !== this.lastTick) { this.lastTick = sec; this.env.emit('event:tick', { event: this.id, number: this.place, unit: this.unit }); }
    if (this.d >= c.lengthM) {
      // the moment the line was crossed, within this frame
      this.time = this.clock - (b.speed > 0.2 ? Math.min(dt, (this.d - c.lengthM) / b.speed) : 0);
      this.place = placeOf(this.time, this.crews);
      this.completed = true;
      this.finish(true);
    } else if (this.clock > Math.max(2.4 * this.base, this.seconds[1])) this.finish(true);
    this.prevD = p.d;
  }

  /** the player's place (live: as it stands) */
  number(): number { return this.place; }

  /** where to row now: to a point behind the start line and through it, then down her own lane */
  target(): P2 | null {
    if (!this.active) return null;
    const c = this.lane;
    if (this.phase === 'approach') {
      // beyond the line, or on top of it: back to a point well behind; off to one side: onto her
      // lane's centre line a little ahead of where she is; lined up: through the gate
      if (this.back) return pointOn(c, -32, 0);
      if (Math.abs(this.off) > 4) return pointOn(c, Math.min(Math.max(this.d + 12, -40), -8), 0);
      return pointOn(c, 30, 0);
    }
    return pointOn(c, Math.min(this.d + 40, c.lengthM + 30), 0);
  }

  protected settle(): void {
    this.mark = this.completed ? markForPlace(this.place) : 0;
    if (!this.completed) this.place = 0;
    else this.best = this.env.saveBest(this.bestKey(), Math.round(this.time * 10) / 10, true);
  }

  /** the nearest crew ahead or behind, and by how far (m; + = it is ahead) */
  private nearest(): { name: string; gap: number } | null {
    let best: { name: string; gap: number } | null = null;
    for (const g of this.crews) {
      const gap = ghostAt(g, this.lane.lengthM, this.clock) - this.d;
      if (!best || Math.abs(gap) < Math.abs(best.gap)) best = { name: g.name, gap };
    }
    return best;
  }

  cue(): string {
    if (this.refused) return this.refused;
    if (this.phase === 'approach') return this.back ? 'Come back behind the start line' : 'Row through the start gate: the clock starts as you cross';
    if (this.phase === 'live') return Math.abs(this.off) > this.lane.laneM * 0.6 ? `Your lane is to the ${this.off > 0 ? 'left' : 'right'}` : `${Math.max(0, Math.round(this.lane.lengthM - this.d))} m to the line`;
    if (!this.completed) return 'The race was left unfinished';
    const beat = this.crews.filter((g) => g.time > this.time).map((g) => g.name);
    return beat.length === this.crews.length ? 'First home' : beat.length ? `Ahead of ${beat.join(' and ')}` : 'All three were home first';
  }

  view(): NumberData | null {
    if (this.phase === 'idle') return null;
    const L = Math.round(this.lane.lengthM);
    const ord = ['', '1st', '2nd', '3rd', '4th'];
    if (this.finished) {
      return { style: 'big', label: this.best ? `Regatta · ${L} m · your best time` : `Regatta · ${L} m`, phase: 'result', value: this.completed ? mmss(this.time) : '—', unit: this.completed ? `${ord[this.place]} of 4` : '', meter: 0, cue: this.cue(), foot: '', footStrong: '', tone: this.place === 1 ? 'ahead' : '' };
    }
    if (this.phase === 'approach') return { style: 'big', label: `Regatta · ${L} m`, phase: 'rhythm', value: String(L), unit: 'm', meter: 0, cue: this.cue(), foot: `three crews: {}`, footStrong: this.crews.map((g) => g.name).join(', ') };
    const n = this.nearest();
    return {
      style: 'big', label: `Regatta · ${L} m`, phase: 'sprint', value: mmss(this.clock), unit: `${ord[this.place]} of 4`, meter: Math.min(1, Math.max(0, this.d / this.lane.lengthM)), cue: this.cue(),
      foot: n ? `${n.name} {}` : '', footStrong: n ? `${Math.abs(n.gap).toFixed(0)} m ${n.gap > 0 ? 'ahead' : 'behind'}` : '', tone: n && n.gap <= 0 ? 'ahead' : 'behind',
    };
  }
}

export const ROW_EVENT_KINDS = ['crossing', 'powerten', 'regatta'] as const;
export type RowEventKind = (typeof ROW_EVENT_KINDS)[number];

/** every rowing event, for both boats */
export function makeRowEvents(env: RowEnv): RowEvent[] {
  const out: RowEvent[] = [];
  for (const body of ['scull', 'rowboat'] as const) out.push(new Crossing(body, env), new PowerTenEvent(body, env), new Regatta(body, env));
  return out;
}
