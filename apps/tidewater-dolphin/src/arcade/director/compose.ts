// The director — composing an outing. Pure logic: no world, no clock, no storage.
//
// An outing has the shape people come back to (docs/arcade/design/CORE_GAMEPLAY_LOOP.md 6.1, and
// the exercise brief's session template): an easy start, the day's skill, events of 30 to 120
// seconds each followed by a rest at least as long, the hardest moment before the end, and an easy,
// beautiful finish that always succeeds.
//
//                 dip (4 min)    swim (10 min)      voyage (18 min)
//   warm          0:45           1:30               2:00
//   skill         —              1:30               1:30
//   events        1 + the peak   2, the peak,       3, a steady middle, the peak, 1 easy one after
//                                1 easy one after
//   peak          the 2nd event  composed at about 60 %, played at about 65 to 70 %      at about 65 %
//   glide home    1:10           2:00               2:30
//
// THE RULES (each is a test in test/arcade/current/director.ts, over a year of dates):
//   1. a rest is at least as long as the event before it (the glide home is the peak's rest);
//   2. no two hard leg events in a row;
//   3. the peak is the outing's longest and most intense event, and nothing harder follows it;
//   4. the outing ends in a glide home: an easy segment with no event in it;
//   5. after an outing rated bad or very hard, events shorten and rests lengthen; after three easy
//      good ones a livelier mood is OFFERED, never imposed;
//   6. a new player (the first two weeks) gets no all-out event unless they ask;
//   7. the same date, length, mood and history always give the same outing;
//   8. an event for another body has its way out and its way home planned (Segment.detour), and
//      takes the place of two of the events that would have led to the peak: an outing with a row
//      in it is a little longer than one without (a swim 11:30 for 10:20), and says so.
//
// What happens at run time (the route through the bay, gates, Luma) is director/Outing.ts; this
// file only decides what the outing is made of and how long each part is meant to last.

import { hashString, mulberry32 } from '../kernel/clock';

export type Length = 'dip' | 'swim' | 'voyage';
export type Mood = 'calm' | 'steady' | 'lively';
export type Effort = 'easy' | 'steady' | 'hard';
export type SegmentKind = 'warm' | 'skill' | 'event' | 'rest' | 'steady' | 'glide';

export const LENGTHS: Length[] = ['dip', 'swim', 'voyage'];
export const MOODS: Mood[] = ['calm', 'steady', 'lively'];
export const LENGTH_MIN: Record<Length, number> = { dip: 4, swim: 10, voyage: 18 };
const RANK: Record<Effort, number> = { easy: 0, steady: 1, hard: 2 };

/** an event as the composer needs to know it (a subset of the kernel's EventCard) */
export interface EventChoice {
  id: string;
  name: string;
  /** 'dolphin', or a craft id */
  body: string;
  effort: Effort;
  seconds: [number, number];
  usesLegs: boolean;
  unit: string;
  /** it may be the outing's peak (default: any steady or hard event) */
  peak?: boolean;
  /** offered only when asked for by name (the monthly lighthouse run) */
  special?: boolean;
}

export interface Segment {
  kind: SegmentKind;
  /** how long it is meant to last */
  seconds: number;
  effort: Effort;
  event?: EventChoice;
  /** this event is the outing's peak */
  peak?: boolean;
  /** the day's skill (a skill segment), by id */
  skill?: string;
  /** An event for another body (a boat, an aircraft): the time planned for getting to her and out to
   *  her gate (`out`), and for bringing her home and stepping off (`home`). Part of the outing's time
   *  (totalSec), so the clock tells the truth through a hand-over. */
  detour?: { out: number; home: number };
}

/** Seconds planned round an event for another body: to the float, aboard and out to her gate; and
 *  home again to step off. (Until 2026-12-24 the plan had no time for either: the hand-over outing
 *  played by body on 2026-12-09 ran 11:55 of a planned 10:40, two minutes of it rowing home.) */
export const HANDOVER_OUT_S = 60, HANDOVER_HOME_S = 90;
/** an event for another body: not the dolphin's, and not one for whoever the player is */
export const forCraft = (e: { body: string } | undefined | null): boolean => !!e && e.body !== 'dolphin' && e.body !== 'any';

export interface Skill {
  id: string;
  /** one line, about the world and never about the body */
  cue: string;
  /** what Luma does to show it */
  demo: 'pace' | 'dive' | 'leap' | 'weave' | 'glide';
  /** needs a part of the game: 'verb' */
  feature?: string;
}

export const SKILLS: Skill[] = [
  { id: 'rhythm', cue: 'Find her rhythm, and let the water answer it.', demo: 'pace' },
  { id: 'dive', cue: 'Follow her down into the blue, and come up when she does.', demo: 'dive' },
  { id: 'breach', cue: 'Go deep, then race her to the light.', demo: 'leap' },
  { id: 'carve', cue: 'Lean into the turns as she does, wide and slow.', demo: 'weave' },
  { id: 'glide', cue: 'Three beats, then let the bay carry you.', demo: 'glide' },
  { id: 'clean-entry', cue: 'Leave the water, then slip back through the hole you made.', demo: 'leap', feature: 'verb' },
  { id: 'swell', cue: 'Hold the rhythm until the sea gathers behind you.', demo: 'pace', feature: 'verb' },
];

export interface Rating { felt: number; effort: number }

export interface ComposeInput {
  /** 'YYYY-MM-DD' */
  date: string;
  /** which outing of the day this is (0 = the first): later ones are different */
  nth?: number;
  length: Length;
  mood: Mood;
  /** every event that could be offered today (registered, its body available, its chapter open) */
  events: EventChoice[];
  /** the last few outings' two taps, oldest first */
  ratings?: Rating[];
  /** events of the last couple of outings (so today's are not the same again) */
  recent?: string[];
  /** in the first two weeks: no all-out events by default */
  newPlayer?: boolean;
  /** the player asked for all-out events */
  allOut?: boolean;
  /** five or more days away: a short easy current */
  welcomeBack?: boolean;
  /** nobody has finished a current in this browser before */
  first?: boolean;
  /** The length or the mood was CHOSEN by the player for this outing (in Today, or by ?length /
   *  ?mood), not merely left as it stood. A choice wins: the first current and a welcome back are a
   *  Dip (and a welcome back calm) only when nothing was chosen. What stays, whatever was chosen: a
   *  first current teaches the breach and has nothing all-out; a welcome back is eased. */
  explicit?: { length?: boolean; mood?: boolean };
  /** the monthly lighthouse run is due, and its event is registered: its id */
  monthly?: string | null;
  /** parts of the game in this build (which skills can be taught) */
  features?: string[];
}

export interface OutingPlan {
  date: string;
  nth: number;
  seed: number;
  length: Length;
  mood: Mood;
  segments: Segment[];
  /** index of the peak's segment (−1: the outing has no event at all) */
  peakIndex: number;
  totalSec: number;
  /** 0 as planned · 1 eased a little · 2 eased a lot (how the last outing was rated) */
  eased: 0 | 1 | 2;
  welcomeBack: boolean;
  first: boolean;
  /** the length and the mood were the player's own choice for this outing (ComposeInput.explicit) */
  explicit: { length: boolean; mood: boolean };
  /** a livelier mood is on offer (three easy, good outings in a row) */
  offer: Mood | null;
  skill: Skill | null;
  /** why it is as it is, in plain words (for the record and the harness) */
  notes: string[];
}

interface Shape { warm: number; skill: number; before: number; steady: number; peak: number; after: number; glide: number; event: number; rest: number }

/** seconds, as planned for a steady mood with nothing eased */
const SHAPES: Record<Length, Shape> = {
  dip: { warm: 45, skill: 0, before: 1, steady: 0, peak: 50, after: 0, glide: 70, event: 35, rest: 40 },
  // (as first written a swim's peak was the last of four events: played by body it fell at 77 to 82 % of the
  // outing, not near 70. Two events lead to it and one easy one follows, as in a voyage)
  swim: { warm: 90, skill: 90, before: 2, steady: 0, peak: 60, after: 1, glide: 120, event: 40, rest: 40 },
  // (as first written a voyage came to 16:35: its events and its steady middle are a little longer, for eighteen minutes)
  voyage: { warm: 120, skill: 90, before: 3, steady: 165, peak: 85, after: 1, glide: 150, event: 55, rest: 60 },
};

const clamp = (v: number, lo: number, hi: number): number => Math.min(Math.max(v, lo), hi);
const round5 = (v: number): number => Math.round(v / 5) * 5;

/** how much to ease, from the last outing's two taps: bad (1) or max (5) eases a lot; meh (2) or hard (4) a little */
export function easeFor(ratings: Rating[] = []): 0 | 1 | 2 {
  const last = ratings[ratings.length - 1];
  if (!last) return 0;
  if (last.felt <= 1 || last.effort >= 5) return 2;
  if (last.felt === 2 || last.effort === 4) return 1;
  return 0;
}

/** three easy, good outings in a row: a livelier mood may be offered */
export function offerFor(ratings: Rating[] = [], mood: Mood): Mood | null {
  const last3 = ratings.slice(-3);
  if (last3.length < 3 || !last3.every((r) => r.effort <= 2 && r.felt >= 4)) return null;
  return mood === 'calm' ? 'steady' : mood === 'steady' ? 'lively' : null;
}

/** the day's random stream for composing (the same for everyone on a date) */
export function composeSeed(date: string, nth = 0): number {
  return hashString(`tidewater:${date}:outing:${nth}`);
}

export function compose(inp: ComposeInput): OutingPlan {
  const nth = inp.nth ?? 0;
  const seed = composeSeed(inp.date, nth);
  const rnd = mulberry32(seed);
  const notes: string[] = [];
  const features = inp.features ?? [];
  let eased = easeFor(inp.ratings);
  const offer = offerFor(inp.ratings, inp.mood);
  let length = inp.length;
  let mood = inp.mood;
  const ex = { length: !!inp.explicit?.length, mood: !!inp.explicit?.mood };
  // Welcome back, and the very first current: short and easy BY DEFAULT. (As first written they were a
  // Dip "whatever was asked for": a player who chose Swim in Today was shown ten minutes and given
  // four. A choice wins now; only the unchosen default is the Dip.)
  if (inp.welcomeBack) {
    if (!ex.length) length = 'dip';
    if (!ex.mood) mood = 'calm';
    eased = Math.max(eased, 1) as 0 | 1 | 2;
    notes.push(ex.length ? `welcome back: an easy current, of the length chosen (${length})` : 'welcome back: a short easy current');
  }
  // the first current of all: about five minutes, the breach as its skill, one easy event and a small peak
  if (inp.first) {
    if (!ex.length) length = 'dip';
    notes.push(ex.length ? `first current: the length chosen (${length}), nothing all-out, the breach is the skill` : 'first current: about five minutes, nothing all-out, the breach is the skill');
  }
  if (eased) notes.push(eased === 2 ? 'the last outing was rated bad or very hard: shorter events, longer rests, nothing all-out' : 'the last outing was rated a little hard: events a little shorter');
  const S = SHAPES[length];

  // ---- how long things last
  const evK = (mood === 'calm' ? 0.85 : mood === 'lively' ? 1.15 : 1) * (eased === 2 ? 0.7 : eased === 1 ? 0.85 : 1);
  const restK = eased === 2 ? 1.35 : eased === 1 ? 1.15 : 1;
  const noHard = eased === 2 || mood === 'calm' || !!inp.welcomeBack || !!inp.first || (!!inp.newPlayer && !inp.allOut);
  if (inp.newPlayer && !inp.allOut) notes.push('first two weeks: no all-out events');
  let before = S.before;
  if (length !== 'dip' && mood === 'calm') before -= 1;
  if (length === 'voyage' && mood === 'lively') before += 1;
  if (inp.welcomeBack && !ex.length) before = Math.min(before, 1);

  // ---- which events: the peak first, then the others around it
  // (a dip has no time for another body: four minutes would be mostly the way out and home)
  const usable = inp.events.filter((e) => (!e.special || e.id === inp.monthly) && !(length === 'dip' && forCraft(e)));
  const cap = (e: EventChoice): Effort => (noHard && e.effort === 'hard' ? 'steady' : e.effort);
  const recent = new Set(inp.recent ?? []);
  const used = new Set<string>();
  const twice = new Set<string>();
  // (an event comes round again in one outing only when there is little else, and never a third time)
  const weight = (e: EventChoice): number => (twice.has(e.id) ? 0 : used.has(e.id) ? 0.05 : 1) * (recent.has(e.id) ? 0.35 : 1);
  const take = (e: EventChoice): void => { if (used.has(e.id)) twice.add(e.id); used.add(e.id); };
  const pick = (cands: EventChoice[]): EventChoice | null => {
    const w = cands.map(weight);
    const total = w.reduce((a, b) => a + b, 0);
    if (!cands.length || total <= 0) return null;
    let r = rnd() * total;
    for (let i = 0; i < cands.length; i++) { r -= w[i]; if (r <= 0) return cands[i]; }
    return cands[cands.length - 1];
  };
  const fits = (e: EventChoice, sec: number): boolean => sec >= e.seconds[0] * 0.75;

  // the peak: the monthly run when it is due, else the most intense event there is (a dolphin's by preference)
  let peakEv: EventChoice | null = null;
  if (inp.monthly) { peakEv = usable.find((e) => e.id === inp.monthly) ?? null; if (peakEv) notes.push('the monthly lighthouse run is the peak'); }
  if (!peakEv) {
    const peaks = usable.filter((e) => !e.special && e.peak !== false && e.effort !== 'easy');
    const top = peaks.filter((e) => e.effort === 'hard');
    peakEv = pick(top.length ? top : peaks) ?? pick(usable.filter((e) => !e.special));
  }
  const peakSec = peakEv ? round5(clamp(S.peak * evK, peakEv.seconds[0], Math.max(peakEv.seconds[0], peakEv.seconds[1]))) : 0;
  const peakEffort: Effort = peakEv ? cap(peakEv) : 'easy';
  if (peakEv) take(peakEv);
  // (a peak in another body brings its own way out and home: one event fewer leads to it)
  if (forCraft(peakEv)) before = Math.max(0, before - 1);
  // (the easy event after the peak is a swimmer's: a craft's would add a second way out and home before the glide)

  // the others: none harder than the peak, none longer, no two hard leg events in a row
  const evSec = (e: EventChoice): number => round5(clamp(S.event * evK, e.seconds[0], Math.min(e.seconds[1], Math.max(e.seconds[0], peakSec - 5))));
  const others = usable.filter((e) => !e.special && RANK[cap(e)] <= RANK[peakEffort] && e.seconds[0] <= Math.max(peakSec - 5, 20));
  const chosen: EventChoice[] = [];
  for (let i = 0; i < before; i++) {
    const prev = chosen[chosen.length - 1];
    const isLast = i === before - 1;
    const cands = others.filter((e) => {
      if (!fits(e, S.event * evK)) return false;
      const hardLegs = cap(e) === 'hard' && e.usesLegs;
      if (hardLegs && prev && cap(prev) === 'hard' && prev.usesLegs) return false;
      // the event just before the peak leaves the legs something for it
      if (hardLegs && isLast && peakEv && peakEffort === 'hard' && peakEv.usesLegs) return false;
      // the first event of an outing is never the hardest kind
      if (i === 0 && cap(e) === 'hard') return false;
      // an event in another body takes the place of two (itself and the next), so it is never the last of several before the peak
      if (forCraft(e) && isLast && before > 1) return false;
      return true;
    });
    const e = pick(cands);
    if (!e) break;
    chosen.push(e);
    take(e);
    // (an event in another body, with its way out and home, takes the place of two: itself and the next
    // event that would have led to the peak)
    if (forCraft(e)) i++;
  }
  const afterEv = S.after && peakEv && !(inp.welcomeBack && !ex.length) ? pick(others.filter((e) => cap(e) === 'easy' && !forCraft(e) && fits(e, S.event * evK * 0.9))) : null;
  if (afterEv) take(afterEv);

  // ---- the day's skill
  let skill: Skill | null = null;
  if (S.skill > 0 || inp.first) {
    const pool = SKILLS.filter((s) => !s.feature || features.includes(s.feature));
    skill = inp.first ? pool.find((s) => s.id === 'breach') ?? pool[0] : pool[Math.floor(rnd() * pool.length)];
  }

  // ---- lay the segments out
  const segs: Segment[] = [];
  segs.push({ kind: 'warm', seconds: S.warm, effort: 'easy' });
  if (skill && (S.skill > 0 || inp.first)) segs.push({ kind: 'skill', seconds: S.skill || 60, effort: 'easy', skill: skill.id });
  const addEvent = (e: EventChoice, sec: number, peak = false): number => {
    segs.push({ kind: 'event', seconds: sec, effort: cap(e), event: e, peak: peak || undefined });
    return sec;
  };
  const rest = (after: number): void => { segs.push({ kind: 'rest', seconds: round5(Math.max(after, S.rest * restK, after * restK)), effort: 'easy' }); };
  const half = Math.ceil(chosen.length / 2);
  chosen.forEach((e, i) => {
    rest(addEvent(e, evSec(e)));
    // the voyage's steady middle: two or three minutes at a pace that could be held all day
    // (with another body's way out and home before the peak, the steady middle gives up the difference: the peak stays where it belongs)
    if (S.steady && i === half - 1) segs.push({ kind: 'steady', seconds: (mood === 'lively' ? S.steady - 30 : S.steady) - (chosen.some(forCraft) ? 35 : 0), effort: 'steady' });
  });
  let peakIndex = -1;
  if (peakEv) {
    peakIndex = segs.length;
    const sec = addEvent(peakEv, peakSec, true);
    if (afterEv) {
      rest(sec);
      rest(addEvent(afterEv, Math.min(evSec(afterEv), peakSec - 5)));
      // (that last rest and the glide home are one easy stretch: fold the rest into the glide)
      const last = segs.pop()!;
      segs.push({ kind: 'glide', seconds: Math.max(S.glide, last.seconds), effort: 'easy' });
    } else segs.push({ kind: 'glide', seconds: round5(Math.max(S.glide, sec * restK)), effort: 'easy' });
  } else {
    // nothing to offer (no event is registered): an easy swim out and home
    if (segs[segs.length - 1].kind === 'rest') segs.pop();
    segs.push({ kind: 'glide', seconds: S.glide, effort: 'easy' });
    notes.push('no event could be offered: an easy swim');
  }

  // ---- the way out and the way home of each event for another body (one way out for a run of events in the same body, one way home after the last of them)
  const evs = segs.filter((x) => x.kind === 'event');
  evs.forEach((x, q) => {
    if (!forCraft(x.event)) return;
    const prev = evs[q - 1], next = evs[q + 1];
    const out = prev && prev.event!.body === x.event!.body ? 0 : HANDOVER_OUT_S, home = next && next.event!.body === x.event!.body ? 0 : HANDOVER_HOME_S;
    if (out || home) x.detour = { out, home };
  });
  if (evs.some((x) => x.detour)) notes.push('an event in another body: its way out and home are part of the outing\'s time');
  const totalSec = segs.reduce((s, x) => s + segmentSeconds(x), 0);
  return { date: inp.date, nth, seed, length, mood, segments: segs, peakIndex, totalSec, eased, welcomeBack: !!inp.welcomeBack, first: !!inp.first, explicit: ex, offer, skill, notes };
}

/** all the time a segment is planned to take: its own, and for an event in another body its way out and home */
export function segmentSeconds(s: Segment): number {
  return s.seconds + (s.detour ? s.detour.out + s.detour.home : 0);
}

// ------------------------------------------------------------------ checking a plan against the rules

export interface PlanCheck { ok: boolean; broken: string[]; peakAt: number; events: number; hardLegs: number }

/** every rule that can be read off a plan; `broken` names the ones it fails */
export function checkPlan(p: OutingPlan): PlanCheck {
  const broken: string[] = [];
  const s = p.segments;
  let t = 0, peakStart = 0, peakEnd = 0;
  const events: { i: number; seg: Segment; start: number }[] = [];
  s.forEach((seg, i) => { const out = seg.detour ? seg.detour.out : 0; if (seg.kind === 'event') events.push({ i, seg, start: t + out }); if (i === p.peakIndex) { peakStart = t + out; peakEnd = t + out + seg.seconds; } t += segmentSeconds(seg); });
  if (Math.abs(t - p.totalSec) > 1e-6) broken.push(`totalSec ${p.totalSec} is not the sum of its segments (${t})`);
  if (!s.length || s[0].kind !== 'warm') broken.push('starts with a warm-up');
  if (!s.length || s[s.length - 1].kind !== 'glide' || s[s.length - 1].effort !== 'easy') broken.push('ends with an easy glide home');
  for (const e of events) {
    // the easy time straight after the event (rest, steady middle excluded, glide; bringing a craft home is easy time too)
    let after = e.seg.detour ? e.seg.detour.home : 0;
    for (let j = e.i + 1; j < s.length && s[j].kind !== 'event' && s[j].kind !== 'steady'; j++) after += s[j].seconds;
    if (after + 1e-6 < e.seg.seconds) broken.push(`rest after ${e.seg.event!.id} (${after} s) is shorter than the event (${e.seg.seconds} s)`);
    const [lo, hi] = e.seg.event!.seconds;
    if (e.seg.seconds < lo * 0.7 - 1e-6 || e.seg.seconds > hi + 1e-6) broken.push(`${e.seg.event!.id} runs ${e.seg.seconds} s, outside its own ${lo} to ${hi}`);
  }
  let hardLegs = 0;
  for (let k = 0; k < events.length; k++) {
    const a = events[k].seg;
    const hl = a.effort === 'hard' && a.event!.usesLegs;
    if (hl) hardLegs++;
    if (k > 0) { const b = events[k - 1].seg; if (hl && b.effort === 'hard' && b.event!.usesLegs) broken.push(`two hard leg events in a row (${b.event!.id}, ${a.event!.id})`); }
  }
  if (events.length) {
    const peak = s[p.peakIndex];
    if (!peak || peak.kind !== 'event' || !peak.peak) broken.push('has a peak');
    else {
      for (const e of events) {
        if (e.i === p.peakIndex) continue;
        if (RANK[e.seg.effort] > RANK[peak.effort]) broken.push(`${e.seg.event!.id} is harder than the peak`);
        if (e.seg.seconds > peak.seconds) broken.push(`${e.seg.event!.id} is longer than the peak`);
        if (e.i > p.peakIndex && e.seg.effort !== 'easy') broken.push(`${e.seg.event!.id} after the peak is not easy`);
      }
    }
  }
  const mid = t > 0 ? (peakStart + peakEnd) / 2 / t : 0;
  return { ok: !broken.length, broken, peakAt: Math.round(mid * 1000) / 1000, events: events.length, hardLegs };
}

/** the plan as a timeline: one row per segment (for the record, and the harness's comparison with the template) */
export function timeline(p: OutingPlan): { at: number; kind: SegmentKind; seconds: number; effort: Effort; event: string | null; peak: boolean; out?: number; home?: number }[] {
  let t = 0;
  // (`at` is when the segment itself begins: for an event in another body, after its way out)
  return p.segments.map((s) => { const out = s.detour ? s.detour.out : 0; const row = { at: t + out, kind: s.kind, seconds: s.seconds, effort: s.effort, event: s.event ? s.event.id : s.skill ? `skill:${s.skill}` : null, peak: !!s.peak, ...(s.detour ? { out: s.detour.out, home: s.detour.home } : {}) }; t += segmentSeconds(s); return row; });
}
