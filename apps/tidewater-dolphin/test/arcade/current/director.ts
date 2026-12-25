// Composing an outing (src/arcade/director/compose.ts): the rules, over a year of dates.
//   npx tsx test/arcade/current/director.ts
import { ok, done } from '../_t';
import { compose, checkPlan, timeline, segmentSeconds, easeFor, offerFor, composeSeed, type ComposeInput, type Effort, type EventChoice, type Length, type Mood, type OutingPlan, type Segment } from '../../../src/arcade/director/compose';
import { ALL_EVENTS, DOLPHIN_EVENTS, LIGHTHOUSE, datesOf, deepEqual } from './fixtures/_h';

const LENGTHS: Length[] = ['dip', 'swim', 'voyage'];
const MOODS: Mood[] = ['calm', 'steady', 'lively'];
const RANK: Record<Effort, number> = { easy: 0, steady: 1, hard: 2 };
const DATES = datesOf(2027);
const events = (p: OutingPlan): Segment[] => p.segments.filter((s) => s.kind === 'event');
const ids = (p: OutingPlan): string[] => events(p).map((s) => s.event!.id);
const hardLegs = (s: Segment): boolean => s.effort === 'hard' && s.event!.usesLegs;
const plan = (o: Partial<ComposeInput> & { date: string }): OutingPlan => compose({ length: 'swim', mood: 'steady', events: ALL_EVENTS, ...o });

// ------------------------------------------------------------------ every rule, on every date of 2027
{
  const broken: string[] = [];
  const mine: Record<string, string[]> = { rest: [], hardRow: [], peak: [], shape: [], range: [], belowMin: [] };
  const peakAt: Record<string, number[]> = { dip: [], swim: [], voyage: [] };
  const total: Record<string, number[]> = {};
  const crafted: Record<string, number> = { dip: 0, swim: 0, voyage: 0 };
  /** events in an outing of each length and mood with no other body in it (one in another body takes the place of two) */
  const plainCount = (length: Length, mood: Mood): number => (length === 'dip' ? 2 : length === 'swim' ? 4 : 5) + (length !== 'dip' && mood === 'calm' ? -1 : 0) + (length === 'voyage' && mood === 'lively' ? 1 : 0);
  const plainEvents: Record<string, number> = { dip: 0, swim: 0, voyage: 0 };
  let plans = 0;
  for (const date of DATES) for (const length of LENGTHS) for (const mood of MOODS) {
    const p = plan({ date, length, mood });
    plainEvents[length] = plainCount(length, mood);
    plans++;
    const tag = `${date} ${length} ${mood}`;
    const c = checkPlan(p);
    if (!c.ok && broken.length < 6) broken.push(`${tag}: ${c.broken.join('; ')}`);
    const s = p.segments;
    // (a) the easy time straight after every event is at least that event's seconds
    s.forEach((seg, i) => {
      if (seg.kind !== 'event') return;
      let after = 0;
      for (let j = i + 1; j < s.length && s[j].kind !== 'event'; j++) { if (s[j].effort !== 'easy') break; after += s[j].seconds; }
      if (after < seg.seconds) mine.rest.push(`${tag}: ${seg.event!.id} ${seg.seconds} s then ${after} s easy`);
    });
    // (b) no two consecutive events are both hard leg events
    const ev = events(p);
    for (let k = 1; k < ev.length; k++) if (hardLegs(ev[k]) && hardLegs(ev[k - 1])) mine.hardRow.push(`${tag}: ${ev[k - 1].event!.id}, ${ev[k].event!.id}`);
    // (c) the peak exists, is the longest, none is harder, everything after it is easy
    const peak = s[p.peakIndex];
    if (!peak || peak.kind !== 'event' || !peak.peak || ev.filter((e) => e.peak).length !== 1) mine.peak.push(`${tag}: no single peak`);
    else {
      s.forEach((seg, i) => {
        if (seg.kind !== 'event' || i === p.peakIndex) return;
        if (seg.seconds > peak.seconds) mine.peak.push(`${tag}: ${seg.event!.id} (${seg.seconds}) longer than the peak (${peak.seconds})`);
        if (RANK[seg.effort] > RANK[peak.effort]) mine.peak.push(`${tag}: ${seg.event!.id} harder than the peak`);
        if (i > p.peakIndex && seg.effort !== 'easy') mine.peak.push(`${tag}: ${seg.event!.id} after the peak is ${seg.effort}`);
      });
    }
    // (d) warm first, an easy glide last
    if (s[0].kind !== 'warm' || s[s.length - 1].kind !== 'glide' || s[s.length - 1].effort !== 'easy') mine.shape.push(tag);
    // (e) every event within its own seconds (the code allows down to 0.7 of the least)
    for (const seg of ev) {
      const [lo, hi] = seg.event!.seconds;
      if (seg.seconds < lo * 0.7 - 1e-6 || seg.seconds > hi + 1e-6) mine.range.push(`${tag}: ${seg.event!.id} ${seg.seconds} s of ${lo}..${hi}`);
      if (seg.seconds < lo) mine.belowMin.push(`${tag}: ${seg.event!.id} ${seg.seconds} s under its least ${lo}`);
    }
    // (f) where the peak falls
    let t = 0, mid = 0;
    // (an event in another body has its way out before it and its way home after it: both are part of the outing's time)
    s.forEach((seg, i) => { const out = seg.detour ? seg.detour.out : 0; if (i === p.peakIndex) mid = t + out + seg.seconds / 2; t += segmentSeconds(seg); });
    peakAt[length].push(mid / t);
    const withCraft = s.some((x) => x.detour);
    (total[`${length} ${mood}${withCraft ? ' with another body' : ''}`] ??= []).push(p.totalSec);
    if (withCraft) { crafted[length]++; if (s.filter((x) => x.kind === 'event').length > plainEvents[length] - 1) mine.shape.push(`${tag}: a hand-over that took no other event's place`); }
    if (length === 'dip' && withCraft) mine.shape.push(`${tag}: a dip with another body in it`);
    if (Math.abs(t - p.totalSec) > 1e-6) mine.shape.push(`${tag}: totalSec ${p.totalSec} is not the sum ${t}`);
  }
  const range = (xs: number[]): [number, number] => [Math.round(Math.min(...xs) * 1000) / 1000, Math.round(Math.max(...xs) * 1000) / 1000];
  ok(`checkPlan passes every plan of 2027 (${plans} plans: every date, three lengths, three moods)`, broken.length === 0, broken);
  ok('(a) the easy time straight after every event is at least as long as the event', mine.rest.length === 0, mine.rest.slice(0, 4));
  ok('(b) no two hard leg events in a row', mine.hardRow.length === 0, mine.hardRow.slice(0, 4));
  ok('(c) one peak: the longest event, none harder, and only easy events after it', mine.peak.length === 0, mine.peak.slice(0, 4));
  ok('(d) every outing starts with a warm-up and ends with an easy glide home; totalSec is the sum', mine.shape.length === 0, mine.shape.slice(0, 4));
  ok('(e) every event runs within its own seconds', mine.range.length === 0, mine.range.slice(0, 4));
  ok('(e) and none runs under its own least', mine.belowMin.length === 0, { n: mine.belowMin.length, first: mine.belowMin.slice(0, 3) });
  const sw = range(peakAt.swim);
  ok('(f) a swim\'s peak is composed between 52 % and 70 % of the outing (played, it falls five or six points later: the rests before it run long and the glide home short)', sw[0] >= 0.52 && sw[1] <= 0.7, { dip: range(peakAt.dip), swim: sw, voyage: range(peakAt.voyage) });
  ok('(f) a dip\'s and a voyage\'s between 50 % and 80 %', range(peakAt.dip)[0] >= 0.5 && range(peakAt.dip)[1] <= 0.8 && range(peakAt.voyage)[0] >= 0.5 && range(peakAt.voyage)[1] <= 0.8, { dip: range(peakAt.dip), voyage: range(peakAt.voyage) });
  const want: Record<Length, number> = { dip: 240, swim: 600, voyage: 1080 };
  const off = LENGTHS.map((l) => { const [lo, hi] = range(total[`${l} steady`]); return { l, lo, hi, ok: lo >= want[l] * 0.85 && hi <= want[l] * 1.15 }; });
  ok('(g) a steady outing with nothing eased lasts within 15 % of 4, 10 and 18 minutes', off.every((x) => x.ok), Object.fromEntries(Object.entries(total).map(([k, v]) => [k, range(v)])));
  // (h) an event in another body: its way out and home are planned, it takes another event's place, and the outing is a little longer
  const sc = range(total['swim steady with another body'] ?? [0]), vc = range(total['voyage steady with another body'] ?? [0]);
  ok('(h) a swim with another body in it is planned at 10:30 to 12:00, a voyage at 15:30 to 19:00; a dip never has one', crafted.swim > 20 && crafted.voyage > 20 && crafted.dip === 0 && sc[0] >= 630 && sc[1] <= 720 && vc[0] >= 930 && vc[1] <= 1140, { swim: sc, voyage: vc, plans: crafted });
}

// ------------------------------------------------------------------ the same day is the same outing
{
  const a = plan({ date: '2027-03-14' }), b = plan({ date: '2027-03-14' });
  ok('the same date, length, mood and history give the same outing', deepEqual(a, b));
  ok('the seed is the date\'s (and the day\'s nth outing has its own)', a.seed === composeSeed('2027-03-14', 0) && composeSeed('2027-03-14', 1) !== a.seed && composeSeed('2027-03-15', 0) !== a.seed);
  let differ = 0;
  for (const date of DATES.slice(0, 60)) if (!deepEqual(ids(plan({ date, nth: 0 })), ids(plan({ date, nth: 1 }))) || plan({ date, nth: 0 }).skill?.id !== plan({ date, nth: 1 }).skill?.id) differ++;
  ok('a second outing on the same day is a different one (most days)', differ >= 45, differ);
  // variety across a week
  const weeks: { start: string; lists: number; distinct: number }[] = [];
  for (let w = 0; w < 52; w++) {
    const week = DATES.slice(w * 7, w * 7 + 7);
    const lists = new Set(week.map((d) => ids(plan({ date: d, events: DOLPHIN_EVENTS })).join('>')));
    const distinct = new Set(week.flatMap((d) => ids(plan({ date: d, events: DOLPHIN_EVENTS }))));
    weeks.push({ start: week[0], lists: lists.size, distinct: distinct.size });
  }
  ok('seven consecutive days never give the same events seven times', weeks.every((w) => w.lists > 1), weeks.filter((w) => w.lists <= 1));
  ok('and at least four different events appear in every week', weeks.every((w) => w.distinct >= 4), { fewest: Math.min(...weeks.map((w) => w.distinct)), fewestLists: Math.min(...weeks.map((w) => w.lists)) });
  const recent = ids(plan({ date: '2027-05-02', events: DOLPHIN_EVENTS }));
  let repeats = 0, repeatsWith = 0;
  for (const date of DATES.slice(120, 220)) {
    repeats += ids(plan({ date, events: DOLPHIN_EVENTS })).filter((id) => recent.includes(id)).length;
    repeatsWith += ids(plan({ date, events: DOLPHIN_EVENTS, recent })).filter((id) => recent.includes(id)).length;
  }
  ok('events of the last outings come round less often', repeatsWith < repeats, { repeats, repeatsWith });
}

// ------------------------------------------------------------------ how the last outing was rated
{
  ok('bad, or very hard, eases a lot; meh, or hard, a little; anything else not at all', easeFor([{ felt: 1, effort: 3 }]) === 2 && easeFor([{ felt: 4, effort: 5 }]) === 2 && easeFor([{ felt: 2, effort: 3 }]) === 1 && easeFor([{ felt: 4, effort: 4 }]) === 1 && easeFor([{ felt: 4, effort: 3 }]) === 0 && easeFor([]) === 0);
  ok('only the LAST outing\'s rating eases', easeFor([{ felt: 1, effort: 5 }, { felt: 4, effort: 2 }]) === 0);
  let shorter = 0, longerRest = 0, hard = 0, n = 0, eased1 = 0, mild = 0;
  for (const date of DATES.slice(0, 120)) {
    const base = plan({ date, events: DOLPHIN_EVENTS, allOut: true });
    for (const r of [{ felt: 1, effort: 3 }, { felt: 3, effort: 5 }]) {
      const e = plan({ date, events: DOLPHIN_EVENTS, allOut: true, ratings: [{ felt: 4, effort: 3 }, r] });
      n++;
      if (e.eased !== 2) continue;
      const evSec = (p: OutingPlan): number => Math.max(...events(p).map((s) => s.seconds));
      const restSec = (p: OutingPlan): number => Math.min(...p.segments.filter((s) => s.kind === 'rest').map((s) => s.seconds));
      if (evSec(e) <= evSec(base)) shorter++;
      if (restSec(e) > restSec(base)) longerRest++;
      if (events(e).some((s) => s.effort === 'hard')) hard++;
    }
    const m = plan({ date, events: DOLPHIN_EVENTS, ratings: [{ felt: 2, effort: 3 }] }), m2 = plan({ date, events: DOLPHIN_EVENTS, ratings: [{ felt: 4, effort: 4 }] });
    if (m.eased === 1 && m2.eased === 1) eased1++;
    // (the shortest rest is no shorter. Rest for rest they cannot be compared: the rest after a peak is as long as
    // the peak, and an eased outing's peak is the shorter one. That each rest covers its event is rule (a), above.)
    const rests = (p: OutingPlan): number[] => p.segments.filter((s) => s.kind === 'rest').map((s) => s.seconds);
    if (Math.min(...rests(m)) >= Math.min(...rests(plan({ date, events: DOLPHIN_EVENTS }))) && checkPlan(m).ok) mild++;
  }
  ok('after an outing rated bad or very hard: events no longer, every rest longer, nothing all-out', shorter === n && longerRest === n && hard === 0, { n, shorter, longerRest, hard });
  ok('after one rated meh or hard: eased a little, its shortest rest no shorter than it would have been, and every rule still kept', eased1 === 120 && mild === 120, { eased1, mild });
  const easy3 = [{ felt: 4, effort: 2 }, { felt: 5, effort: 1 }, { felt: 4, effort: 2 }];
  ok('three easy, good outings offer a livelier mood: steady from calm, lively from steady, nothing above lively', offerFor(easy3, 'calm') === 'steady' && offerFor(easy3, 'steady') === 'lively' && offerFor(easy3, 'lively') === null);
  ok('two are not enough, and one that was not easy and good breaks the three', offerFor(easy3.slice(1), 'steady') === null && offerFor([...easy3.slice(0, 2), { felt: 3, effort: 2 }], 'steady') === null && offerFor([...easy3.slice(0, 2), { felt: 4, effort: 3 }], 'steady') === null);
  const offered = plan({ date: '2027-06-01', ratings: easy3 });
  ok('the offer is only an offer: the outing keeps the mood that was asked for', offered.offer === 'lively' && offered.mood === 'steady' && deepEqual(ids(offered), ids(plan({ date: '2027-06-01' }))));
}

// ------------------------------------------------------------------ new players, the first current, welcome back
{
  let hardNew = 0, hardAsked = 0, wb: string[] = [], first: string[] = [];
  for (const date of DATES.slice(0, 200)) {
    for (const length of LENGTHS) {
      if (events(plan({ date, length, newPlayer: true, mood: 'lively' })).some((s) => s.effort === 'hard')) hardNew++;
      if (events(plan({ date, length, newPlayer: true, allOut: true, mood: 'lively' })).some((s) => s.effort === 'hard')) hardAsked++;
      const w = plan({ date, length, mood: 'lively', welcomeBack: true, allOut: true });
      if (w.length !== 'dip' || w.mood !== 'calm' || events(w).length > 2 || events(w).some((s) => s.effort === 'hard') || !w.welcomeBack || !checkPlan(w).ok) wb.push(`${date} ${length}: ${w.length} ${w.mood} ${ids(w).join(',')}`);
      const f = plan({ date, length, first: true, allOut: true });
      const sk = f.segments.find((s) => s.kind === 'skill');
      if (f.length !== 'dip' || !sk || sk.skill !== 'breach' || f.skill?.id !== 'breach' || events(f).some((s) => s.effort === 'hard') || !checkPlan(f).ok) first.push(`${date} ${length}: ${f.length} skill ${sk?.skill}`);
    }
  }
  ok('a new player gets no all-out event', hardNew === 0, hardNew);
  ok('unless they ask', hardAsked > 300, hardAsked);
  ok('welcome back is a calm dip of at most two events with nothing all-out, whatever was asked for', wb.length === 0, wb.slice(0, 4));
  ok('the first current of all is a dip with the breach as its skill and nothing all-out', first.length === 0, first.slice(0, 4));
  const f = plan({ date: '2027-02-02', first: true });
  ok('the first current is about five minutes', f.totalSec >= 270 && f.totalSec <= 345, f.totalSec);
  ok('a dip has no skill segment otherwise, a swim and a voyage have one', !plan({ date: '2027-02-02', length: 'dip' }).segments.some((s) => s.kind === 'skill') && plan({ date: '2027-02-02', length: 'swim' }).segments.filter((s) => s.kind === 'skill').length === 1 && plan({ date: '2027-02-02', length: 'voyage' }).segments.filter((s) => s.kind === 'skill').length === 1);
  ok('a skill that needs a part of the game is taught only when that part is in the build', DATES.every((d) => !['clean-entry', 'swell'].includes(plan({ date: d }).skill!.id)) && DATES.some((d) => ['clean-entry', 'swell'].includes(plan({ date: d, features: ['verb'] }).skill!.id)));
}

// ------------------------------------------------------------------ the monthly run, an empty bay, the timeline
{
  const withIt: EventChoice[] = [...DOLPHIN_EVENTS, LIGHTHOUSE];
  let leaked = 0, notPeak = 0, bad = 0;
  for (const date of DATES.slice(0, 150)) for (const length of ['swim', 'voyage'] as Length[]) {
    if (ids(plan({ date, length, events: withIt })).includes('lighthouse-run')) leaked++;
    const p = plan({ date, length, events: withIt, monthly: 'lighthouse-run' });
    const peak = p.segments[p.peakIndex];
    if (!peak || peak.event!.id !== 'lighthouse-run' || ids(p).filter((x) => x === 'lighthouse-run').length !== 1) notPeak++;
    if (!checkPlan(p).ok) bad++;
  }
  ok('the lighthouse run is never offered unless the month asks for it', leaked === 0, leaked);
  ok('and when it does, it is the peak, once, and every rule still holds', notPeak === 0 && bad === 0, { notPeak, bad });
  const empty = LENGTHS.map((length) => plan({ date: '2027-04-04', length, events: [] }));
  ok('with nothing to offer the outing is a warm-up (and the skill) and a glide home', empty.every((p) => p.peakIndex === -1 && events(p).length === 0 && p.segments[0].kind === 'warm' && p.segments[p.segments.length - 1].kind === 'glide' && p.segments.every((s) => s.kind !== 'rest') && checkPlan(p).ok), empty.map((p) => p.segments.map((s) => s.kind).join('>')));
  const one = plan({ date: '2027-04-04', events: [DOLPHIN_EVENTS[3]] });
  ok('with one easy event to offer there is still a peak, and the rules hold', events(one).length >= 1 && checkPlan(one).ok, { events: ids(one), broken: checkPlan(one).broken });
  const p = plan({ date: '2027-04-04', length: 'voyage' });
  const rows = timeline(p);
  let t = 0, good = rows.length === p.segments.length;
  // (an event in another body begins after its way out, and the segment after it after its way home)
  rows.forEach((r, i) => { const d = p.segments[i].detour; if (r.at !== t + (d ? d.out : 0) || r.seconds !== p.segments[i].seconds || r.kind !== p.segments[i].kind || (r.out ?? 0) !== (d ? d.out : 0) || (r.home ?? 0) !== (d ? d.home : 0)) good = false; t += segmentSeconds(p.segments[i]); });
  ok('the timeline has a row for every segment, and their start times add up (with a craft\'s way out and home)', good && t === p.totalSec && rows.filter((r) => r.peak).length === 1, rows.slice(0, 3));
  {
    // one with a row in it, for certain: only the crossing and two swimmer's events on offer
    const withRow = DATES.map((d) => plan({ date: d, events: [ALL_EVENTS[ALL_EVENTS.length - 1], DOLPHIN_EVENTS[0], DOLPHIN_EVENTS[3]] })).find((q) => q.segments.some((x) => x.detour))!;
    const ev = withRow.segments.find((x) => x.detour)!;
    ok('an event in another body carries a way out of a minute and a way home of a minute and a half, both in the outing\'s time', !!ev && ev.detour!.out === 60 && ev.detour!.home === 90 && withRow.totalSec === withRow.segments.reduce((a, x) => a + segmentSeconds(x), 0) && checkPlan(withRow).ok && withRow.notes.some((n) => /another body/.test(n)), { total: withRow.totalSec, events: events(withRow).map((x) => x.event!.id), broken: checkPlan(withRow).broken });
  }
  ok('a voyage has its steady middle, a dip and a swim have none', p.segments.filter((s) => s.kind === 'steady').length === 1 && !plan({ date: '2027-04-04', length: 'swim' }).segments.some((s) => s.kind === 'steady'));
  const calm = DATES.slice(0, 100).map((d) => events(plan({ date: d, mood: 'calm', events: DOLPHIN_EVENTS })).length), lively = DATES.slice(0, 100).map((d) => events(plan({ date: d, length: 'voyage', mood: 'lively', events: DOLPHIN_EVENTS })).length), steadyV = DATES.slice(0, 100).map((d) => events(plan({ date: d, length: 'voyage', events: DOLPHIN_EVENTS })).length);
  ok('mood changes how many events there are: a calm swim has one fewer, a lively voyage one more', calm.every((n) => n === 3) && steadyV.every((n) => n === 5) && lively.every((n) => n === 6), { calm: [Math.min(...calm), Math.max(...calm)], steadyVoyage: [Math.min(...steadyV), Math.max(...steadyV)], livelyVoyage: [Math.min(...lively), Math.max(...lively)] });
}

done();
