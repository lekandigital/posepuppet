// judge.mjs — what a run says about the GAME, not only about the code (09 Playtest Lab).
//
// Pure functions over a run's record: every step the body took (player log), every event the game
// published (the bus, kept for the whole run), the sampled state, the frame times, and what the
// game said at the end about its outing. Nothing here opens a browser.
//
// It answers the questions in the package's GAMEPLAY_VALIDATION.md, level 2, and nothing more:
//
//   responses   from the body's move to the game's cue and to the world's answer, per move
//   outing      the outing as composed against the outing as played: each rest against its event,
//               where the peak fell, two hard events in a row, whether it finished
//   effort      time in each effort band. AN ESTIMATE, from what the body was asked to do (cadence,
//               depth, squats) against the persona's own full form. It is not a measurement of
//               exertion and says nothing of how a person would feel.
//   earned      what the player earned on each event (numbers and marks)
//   dead        stretches with nothing on screen to do or follow
//   shown       for each event taken: was a cue or a number on screen, how soon and for how long (a PROXY for
//               "are goals clear": what was shown, not what would be understood)
//   stuck       the player working and going nowhere; tracking lost and not found; a run that ran out
//   frames      pacing, and whether it crept over the run
//   warnings    the warning signs of GAMEPLAY_VALIDATION.md's table, raised automatically
//
// What none of it can say: whether any of this is enjoyable, comfortable or worth returning to.
// `renderLab()` ends every report with that line.

const r = (x, d = 1) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);
const q = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))]; };
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.round(s % 60)).padStart(2, '0')}`;

/** the limits of GAMEPLAY_VALIDATION.md's table ("a warning sign"), in one place */
export const LIMITS = {
  cueMs: 150, diveMs: 600, surfaceMs: 1500,
  deadS: 10,
  peakFrom: 0.6, peakTo: 0.8,
  stuckS: 15, stuckM: 1.0, lostS: 5,
  playedShort: 0.8, playedLong: 1.25,
  creepPct: 15,
};

// ---------------------------------------------------------------- the body's moves, from the log
/**
 * Moments at which the body BEGAN something, from the performer's own truth (log[i].b):
 *   squat      the knees begin to bend, and reach a real squat (not the knee dips of a kick)
 *   stand      from a held squat, the body begins to rise
 *   arms up    both arms begin to rise, and get there
 *   kick / row / flap   a rhythm begins after at least a second without it
 * Each: { move, t (ms on the run's clock), i (log index) }. `t` is the first frame in which the body had moved: the
 * first a camera could have seen. (The frame before is the last still one; counting from it adds a frame, 33 ms,
 * that no player and no detector could have used.)
 */
export function bodyMoves(log) {
  const moves = [];
  const n = log.length;
  const B = (i) => log[i].b || null;
  // when a step really ran (`rt`), where the record has it: a busy page runs steps late, and the bus stamps real time
  const T = (i) => log[i].rt ?? log[i].t;
  let quiet = { kick: 1e9, row: 1e9, flap: 1e9 };
  for (let i = 1; i < n; i++) {
    const a = B(i - 1), b = B(i);
    if (!a || !b) continue;
    const dt = (log[i].t - log[i - 1].t) / 1000;
    // rhythms
    for (const k of ['kick', 'row', 'flap']) {
      if (a[k] > 0) quiet[k] = 0; else quiet[k] += dt;
      if (b[k] > 0 && !(a[k] > 0) && quiet[k] >= 1) moves.push({ move: k, t: T(i), i });
    }
    // squat: leaves 0 and reaches 0.25 within 1.5 s, with no knee-dip rhythm in hand
    if (a.cr <= 0.02 && b.cr > 0.02 && !(b.dip > 0)) {
      let reached = -1;
      for (let j = i; j < n && log[j].t - log[i].t <= 1500; j++) { const c = B(j); if (!c || c.dip > 0) break; if (c.cr >= 0.25) { reached = j; break; } }
      if (reached >= 0) moves.push({ move: 'squat', t: T(i), i, depth: null });
    }
    // stand: after 0.3 s at 0.25 or more, the crouch begins to fall and reaches 0.1 within 2 s
    if (a.cr >= 0.25 && b.cr < a.cr - 0.015 && !(b.dip > 0)) {
      let held = 0; for (let j = i - 1; j >= 0 && B(j) && B(j).cr >= 0.25; j--) held = (log[i - 1].t - log[j].t) / 1000;
      const rising = moves.length && moves.at(-1).move === 'stand' && log[i].t - moves.at(-1).t < 1200;
      if (held >= 0.3 && !rising) {
        let down = -1;
        for (let j = i; j < n && log[j].t - log[i].t <= 2000; j++) { const c = B(j); if (!c) break; if (c.cr < 0.1) { down = j; break; } }
        if (down >= 0) { let peak = 0; for (let j = i - 1; j >= 0 && B(j) && B(j).cr >= 0.25; j--) peak = Math.max(peak, B(j).cr); moves.push({ move: 'stand', t: T(i), i, from: r(peak, 2), riseMs: log[down].t - log[i].t }); }
      }
    }
    // arms up
    if (a.up <= 0.05 && b.up > 0.05) {
      let reached = false;
      for (let j = i; j < n && log[j].t - log[i].t <= 1500; j++) { const c = B(j); if (!c) break; if (c.up >= 0.5) { reached = true; break; } }
      if (reached) moves.push({ move: 'arms up', t: T(i), i });
    }
  }
  // how deep each squat got (before the stand that followed, or within 3 s)
  for (const m of moves) if (m.move === 'squat') { let d = 0; for (let j = m.i; j < n && log[j].t - m.t <= 3000; j++) { const c = B(j); if (c) d = Math.max(d, c.cr); } m.depth = r(d, 2); }
  return moves;
}

// ---------------------------------------------------------------- responses
/**
 * For each move, each answer the game adapter expects of it: how long from the body's move.
 *   adapter.responses = { <move>: [ { name, events?: [types], family?: [types], sample?: (s, s0) => bool, warnMs?, windowMs?, when?: (s0) => bool } ] }
 * An answer is looked for on the bus first (exact to a millisecond), then in the sampled state.
 * Returns { rows, unanswered, unmeasurable }.
 */
export function responseTimes({ moves, events, samples, responses = {} }) {
  const rows = [], unanswered = [], unmeasurable = [];
  const seenTypes = new Set(events.map((e) => e.type));
  const sampleAt = (t) => { // the first sample at or after t
    let lo = 0, hi = samples.length - 1, at = -1;
    while (lo <= hi) { const m = (lo + hi) >> 1; if (samples[m].t >= t) { at = m; hi = m - 1; } else lo = m + 1; }
    return at;
  };
  for (const [move, answers] of Object.entries(responses)) {
    const mine = moves.filter((m) => m.move === move);
    for (const ans of answers) {
      const lat = [], missed = [];
      let considered = 0;
      const haveEvent = (ans.events ?? []).some((t) => seenTypes.has(t));
      // an answer this build never publishes: not measurable (the Keel tag has no verb) — unless the build publishes
      // the rest of that answer's family (`family`: events that only exist where this one should), in which case
      // every such move went unanswered and that is a fault
      const familySeen = (ans.family ?? []).some((t) => seenTypes.has(t));
      // (an answer marked `needsFamily` is one the world only gives where that family exists: at the Keel tag a
      // stand does not launch a leap, so a stand with no leap is no fault there)
      if (ans.needsFamily && !familySeen && !haveEvent) { if (mine.length) unmeasurable.push({ move, answer: ans.name, why: 'this build has no such answer (none of its events were published)' }); continue; }
      const orphan = !haveEvent && !ans.sample && familySeen;
      if (!haveEvent && !ans.sample && !orphan) { if (mine.length) unmeasurable.push({ move, answer: ans.name, why: `this build never published ${(ans.events ?? []).map((t) => `\`${t}\``).join(' or ')}` }); continue; }
      for (const m of mine) {
        const i0 = sampleAt(m.t);
        const s0 = i0 >= 0 ? samples[i0].s : null;
        if (ans.when && (!s0 || !ans.when(s0))) continue;
        considered++;
        const win = ans.windowMs ?? 3000;
        let at = null, by = null;
        if (haveEvent) { const e = events.find((x) => x.t >= m.t && x.t <= m.t + win && ans.events.includes(x.type)); if (e) { at = e.t; by = e.type; } }
        if (at === null && ans.sample && i0 >= 0) {
          for (let j = i0; j < samples.length && samples[j].t <= m.t + win; j++) { let hit = false; try { hit = !!ans.sample(samples[j].s, s0); } catch { hit = false; } if (hit) { at = samples[j].t; by = 'state'; break; } }
        }
        if (at === null) missed.push(r(m.t / 1000)); else lat.push({ ms: Math.round(at - m.t), by });
      }
      if (!considered) continue;
      const ms = lat.map((x) => x.ms);
      const row = { move, answer: ans.name, n: considered, answered: ms.length, medianMs: q(ms, 0.5), p90Ms: q(ms, 0.9), maxMs: ms.length ? Math.max(...ms) : null, warnMs: ans.warnMs ?? null, by: [...new Set(lat.map((x) => x.by))].join(', '), missedAtS: missed };
      rows.push(row);
      if (missed.length) unanswered.push({ move, answer: ans.name, atS: missed, of: considered });
    }
  }
  return { rows, unanswered, unmeasurable };
}

// ---------------------------------------------------------------- the outing
/**
 * `outings`: what the game said about each outing when it ended (02 The Current's `state().outing`:
 * the plan's timeline and the played record), with `cards` (the event cards' effort, from the registry).
 * Without it, a coarse timeline is rebuilt from the bus alone.
 */
export function outingReport({ outings = [], cards = [], events = [] }) {
  const effortOf = Object.fromEntries(cards.map((c) => [c.id, c.effort]));
  const out = [];
  for (const o of outings) {
    const plan = (o.plan && o.plan.timeline) || [], act = o.actual || [];
    const planned = plan.reduce((x, y) => x + (y.seconds || 0), 0), played = act.reduce((x, y) => x + (y.seconds || 0), 0);
    const evs = act.filter((x) => x.kind === 'event');
    const done = evs.filter((x) => x.outcome === 'done');
    const peak = done.find((x) => x.peak);
    const peakAt = peak && played > 0 ? (peak.at + peak.seconds / 2) / played : null;
    const shortRests = done.filter((x) => x.restBefore !== undefined && x.restNeeded !== undefined && x.restBefore + 0.5 < x.restNeeded).map((x) => ({ event: x.event, restS: x.restBefore, neededS: x.restNeeded }));
    const hardPairs = [];
    for (let i = 1; i < evs.length; i++) if (effortOf[evs[i - 1].event] === 'hard' && effortOf[evs[i].event] === 'hard' && evs[i - 1].outcome === 'done' && evs[i].outcome === 'done') hardPairs.push([evs[i - 1].event, evs[i].event]);
    out.push({
      date: o.plan ? o.plan.date : null, length: o.plan ? o.plan.length : null, mood: o.plan ? o.plan.mood : null,
      plannedS: r(planned, 0), playedS: r(played, 0), ratio: planned > 0 ? r(played / planned, 2) : null,
      finished: !!o.finished, ending: o.ending ?? null,
      events: evs.map((x) => ({ event: x.event, outcome: x.outcome, number: x.number ?? null, mark: x.mark ?? null, peak: !!x.peak, atS: r(x.at, 0), seconds: r(x.seconds, 0), effort: effortOf[x.event] ?? null, restS: x.restBefore ?? null, restNeededS: x.restNeeded ?? null })),
      peakAt: peakAt === null ? null : r(peakAt, 2), shortRests, hardPairs,
      segments: act.map((x) => ({ kind: x.kind, event: x.event ?? null, atS: r(x.at, 0), seconds: r(x.seconds, 0), outcome: x.outcome ?? null })),
      plan: plan.map((x) => ({ kind: x.kind, event: x.event ?? null, seconds: r(x.seconds, 0), peak: !!x.peak })),
      source: 'the director\'s own record',
    });
  }
  if (!out.length) {
    // the bus alone: outing:start … outing:segment … event:accept / event:end … outing:end
    let cur = null;
    for (const e of events) {
      if (e.type === 'outing:start') cur = { date: e.d && e.d.date, length: e.d && e.d.length, mood: e.d && e.d.mood, t0: e.t, segments: [], events: [], finished: false, source: 'the bus (no record from a director)' };
      else if (cur && e.type === 'outing:segment') { const last = cur.segments.at(-1); if (last) last.seconds = r((e.t - last.t) / 1000, 0); cur.segments.push({ kind: e.d && e.d.name, t: e.t, atS: r((e.t - cur.t0) / 1000, 0), seconds: null, event: null, outcome: null }); }
      else if (cur && e.type === 'event:accept') cur.events.push({ event: e.d && e.d.event, outcome: 'taken', t: e.t, atS: r((e.t - cur.t0) / 1000, 0), number: null, mark: null, peak: false, seconds: null, effort: effortOf[e.d && e.d.event] ?? null, restS: null, restNeededS: null });
      else if (cur && e.type === 'outing:peak') { const x = cur.events.at(-1); if (x) x.peak = true; }
      else if (cur && e.type === 'event:end') { const x = [...cur.events].reverse().find((y) => y.event === (e.d && e.d.event)); if (x) { x.outcome = 'done'; x.number = e.d.number; x.mark = e.d.mark; x.seconds = r((e.t - x.t) / 1000, 0); } }
      else if (cur && e.type === 'event:decline') cur.events.push({ event: e.d && e.d.event, outcome: 'declined', atS: r((e.t - cur.t0) / 1000, 0), number: null, mark: null, peak: false, seconds: null, effort: null, restS: null, restNeededS: null });
      else if (cur && (e.type === 'outing:end' || e.type === 'session:finish')) {
        const last = cur.segments.at(-1); if (last) last.seconds = r((e.t - last.t) / 1000, 0);
        cur.playedS = r((e.t - cur.t0) / 1000, 0); cur.finished = true;
        const peak = cur.events.find((x) => x.peak && x.outcome === 'done');
        cur.peakAt = peak && cur.playedS > 0 ? r((peak.atS + (peak.seconds ?? 0) / 2) / cur.playedS, 2) : null;
        cur.plannedS = null; cur.ratio = null; cur.shortRests = []; cur.hardPairs = []; cur.plan = [];
        for (const s of cur.segments) delete s.t; for (const x of cur.events) delete x.t;
        delete cur.t0; out.push(cur); cur = null;
      }
    }
    if (cur) { cur.playedS = null; cur.peakAt = null; cur.plannedS = null; cur.ratio = null; cur.shortRests = []; cur.hardPairs = []; cur.plan = []; for (const s of cur.segments) delete s.t; for (const x of cur.events) delete x.t; delete cur.t0; out.push(cur); }
  }
  return out;
}

// ---------------------------------------------------------------- effort (an estimate)
/**
 * Time in each band, from what the body was asked to do against the persona's own full form
 * (`full`: the cadence and depth the persona calibrated with). A squat and stand counts three
 * seconds of hard work; a held squat is steady work.
 */
export function effortBands({ log, moves, full = { kickHz: 1.2, kickAmp: 0.25, rowSpm: 26, flapHz: 1.2 } }) {
  const bands = { rest: 0, easy: 0, steady: 0, hard: 0 };
  const stands = moves.filter((m) => m.move === 'stand').map((m) => m.t);
  let si = 0, n = 0;
  for (let i = 1; i < log.length; i++) {
    const b = log[i].b; if (!b) continue;
    const dt = Math.min(0.2, (log[i].t - log[i - 1].t) / 1000);
    while (si < stands.length && stands[si] < log[i].t - 2000) si++;
    const burst = si < stands.length && Math.abs(stands[si] - log[i].t) <= 2000 && log[i].t >= stands[si] - 1000;
    let x = 0;
    if (b.kick > 0) x = Math.max(x, (b.kick / full.kickHz) * ((b.ka || full.kickAmp) / full.kickAmp));
    if (b.dip > 0) x = Math.max(x, b.dip / full.kickHz);
    if (b.row > 0) x = Math.max(x, b.row / full.rowSpm);
    if (b.flap > 0) x = Math.max(x, b.flap / full.flapHz);
    if (b.cr > 0.3) x = Math.max(x, 0.8);
    const band = burst ? 'hard' : x < 0.15 ? 'rest' : x < 0.7 ? 'easy' : x <= 1.1 ? 'steady' : 'hard';
    bands[band] += dt; n += dt;
  }
  const share = Object.fromEntries(Object.entries(bands).map(([k, v]) => [k, n > 0 ? r((100 * v) / n, 0) : 0]));
  return { estimate: true, seconds: Object.fromEntries(Object.entries(bands).map(([k, v]) => [k, r(v, 0)])), share, activeS: r(n - bands.rest, 0), squats: stands.length,
    basis: 'what the body was asked to do (cadence × depth against the persona\'s own full form; a squat and stand counts three hard seconds; a held squat is steady). An estimate: not a measurement of exertion.' };
}

// ---------------------------------------------------------------- what was earned
export function earned(events) {
  const out = [];
  for (const e of events) {
    const d = e.d || {};
    if (e.type === 'event:end') out.push({ atS: r(e.t / 1000), what: `event ${d.event}`, number: d.number, unit: d.unit ?? '', mark: d.mark });
    else if (e.type === 'mark:earned') out.push({ atS: r(e.t / 1000), what: `mark on ${d.on}`, number: null, unit: '', mark: d.mark });
    else if (e.type === 'breach:round') out.push({ atS: r(e.t / 1000), what: `Breach round ${d.round}`, number: d.metres, unit: 'm', mark: null, best: !!d.best });
    else if (e.type === 'passage:end') out.push({ atS: r(e.t / 1000), what: `passage ${d.id}`, number: d.seconds, unit: 's', mark: null, best: !!d.best });
    else if (e.type === 'fly:lap') out.push({ atS: r(e.t / 1000), what: `lap ${d.course ?? ''} in ${d.craft ?? ''}`, number: d.seconds, unit: 's', mark: null, best: !!d.best, clean: d.clean });
    else if (e.type === 'rival:beaten') out.push({ atS: r(e.t / 1000), what: `beat ${d.rival} on ${d.on}`, number: null, unit: '', mark: null });
    else if (e.type === 'place:first') out.push({ atS: r(e.t / 1000), what: `found ${d.name}`, number: d.found, unit: `of ${d.total}`, mark: null });
  }
  const leaps = events.filter((e) => e.type === 'air:apex' || e.type === 'jump').map((e) => (e.d && e.d.metres) || 0);
  const marks = out.filter((x) => x.mark !== null && x.mark !== undefined).map((x) => x.mark);
  return { rows: out, bestLeapM: leaps.length ? r(Math.max(...leaps), 2) : null, leaps: leaps.length, bestMark: marks.length ? Math.max(...marks) : null };
}

// ---------------------------------------------------------------- dead time
// what counts as the game addressing the player: something offered, begun, finished, reached or earned. What the
// player's own moves produce (a kick counted, a dive begun, a leap, a stroke) is not: a player leaping alone with
// nothing on screen has still been given nothing to do.
const ADDRESSES = ['event:', 'outing:', 'place:', 'passage:', 'trial:', 'mark:', 'chapter:', 'tide:', 'log:', 'welcome:', 'rival:', 'breach:', 'sealegs:', 'postcard:',
  'craft:board', 'craft:leave', 'craft:refuse', 'craft:engine', 'craft:takeoff', 'craft:alight', 'craft:mishap', 'craft:reset', 'fly:lap', 'fly:pylon', 'fly:castoff', 'fly:touch', 'row:powerten'];
const addresses = (type) => type !== 'event:tick' && ADDRESSES.some((p) => type.startsWith(p));
/**
 * Stretches in which nothing was on screen to do or follow (no cue, prompt, number or card: the
 * log's `u` digests) and the game addressed nothing to the player on its bus. Counted from the
 * standing start (`fromS`).
 */
export function deadTime({ log, events, fromS = 0, minS = 3 }) {
  const busy = [];
  for (const l of log) if (l.u) busy.push(l.t);
  for (const e of events) if (addresses(e.type) && !e.early) busy.push(e.t);
  busy.sort((a, b) => a - b);
  const haveDigest = log.some((l) => l.u !== undefined);
  const end = log.length ? log.at(-1).t : 0;
  const stretches = [];
  let last = fromS * 1000;
  for (const t of [...busy.filter((t) => t >= last), end]) { if (t - last >= minS * 1000) stretches.push({ fromS: r(last / 1000), toS: r(t / 1000), seconds: r((t - last) / 1000) }); last = Math.max(last, t); }
  stretches.sort((a, b) => b.seconds - a.seconds);
  return { longestS: stretches.length ? stretches[0].seconds : 0, stretches: stretches.slice(0, 5), haveDigest };
}

// ---------------------------------------------------------------- was the goal on screen? (a proxy)
/**
 * For each event the player took (event:accept … event:end): how soon after it began something was on
 * screen saying what to do (a cue, a number or a card: the log's `u` digests), and for what share of
 * the event it stayed. A PROXY for "are goals clear": it says whether words and numbers were there,
 * not whether a person would understand them.
 */
export function shownDuringEvents({ log, events }) {
  const out = [];
  const open = {};
  const digests = log.filter((l) => l.u !== undefined);
  for (const e of events) {
    const id = e.d && e.d.event;
    if (e.type === 'event:accept') open[id] = e.t;
    else if (e.type === 'event:end' && open[id] !== undefined) {
      const t0 = open[id]; delete open[id];
      const D = digests.filter((l) => l.t >= t0 && l.t <= e.t);
      if (!D.length) { out.push({ event: id, seconds: r((e.t - t0) / 1000), firstShownS: null, share: null }); continue; }
      const told = (l) => /[cnk]/.test(l.u);
      const first = D.find(told);
      out.push({ event: id, seconds: r((e.t - t0) / 1000), firstShownS: first ? r((first.t - t0) / 1000) : null, share: r((100 * D.filter(told).length) / D.length, 0) });
    }
  }
  return out;
}

// ---------------------------------------------------------------- stuck states
/**
 * position(s) → { x, y, z } of whatever the player is (the adapter says); working(l) → the body is
 * doing something that should move it. Also: tracking the game reported lost for more than five
 * seconds; a run that reached its time limit without the policy saying it was done.
 */
export function stuckStates({ log, samples, position, tracking, seconds, done, usesDone }) {
  const out = [];
  if (position && samples.length > 2 && log.length) {
    // working: the body has done something that should move it within the last four seconds (a rhythm, or keys
    // held). A pause to squat or to look does not end a stretch of being stuck; standing idle does.
    const works = (l) => !!(l.b && (l.b.kick > 0 || l.b.row > 0 || l.b.flap > 0 || l.b.dip > 0)) || !!(l.keys && l.keys.length);
    const lastWork = new Array(log.length); let lw = -Infinity;
    for (let i = 0; i < log.length; i++) { if (works(log[i])) lw = log[i].t; lastWork[i] = lw; }
    const working = (l, i) => l.t - lastWork[i] <= 4000;
    let li = 0, from = null, anchor = null;
    for (let i = 0; i < samples.length; i += 6) {
      const sm = samples[i]; if (!sm.s) continue;
      while (li < log.length - 1 && log[li].t < sm.t) li++;
      const p = position(sm.s);
      const w = working(log[li], li);
      if (!p || !w) { if (from !== null && sm.t - from >= LIMITS.stuckS * 1000) out.push({ kind: 'working and going nowhere', fromS: r(from / 1000), toS: r(sm.t / 1000), seconds: r((sm.t - from) / 1000), where: anchor }); from = null; anchor = null; continue; }
      if (from === null) { from = sm.t; anchor = { x: r(p.x), y: r(p.y), z: r(p.z) }; continue; }
      if (Math.hypot(p.x - anchor.x, p.y - anchor.y, p.z - anchor.z) > LIMITS.stuckM) {
        if (sm.t - from >= LIMITS.stuckS * 1000) out.push({ kind: 'working and going nowhere', fromS: r(from / 1000), toS: r(sm.t / 1000), seconds: r((sm.t - from) / 1000), where: anchor });
        from = sm.t; anchor = { x: r(p.x), y: r(p.y), z: r(p.z) };
      }
    }
    if (from !== null && samples.at(-1).t - from >= LIMITS.stuckS * 1000) out.push({ kind: 'working and going nowhere', fromS: r(from / 1000), toS: r(samples.at(-1).t / 1000), seconds: r((samples.at(-1).t - from) / 1000), where: anchor });
  }
  if (tracking && samples.length) {
    let from = null;
    for (const sm of samples) {
      if (!sm.s) continue;
      const lost = /lost|none|off/i.test(String(tracking(sm.s)));
      if (lost && from === null) from = sm.t;
      if (!lost && from !== null) { if (sm.t - from >= LIMITS.lostS * 1000) out.push({ kind: 'tracking lost', fromS: r(from / 1000), toS: r(sm.t / 1000), seconds: r((sm.t - from) / 1000) }); from = null; }
    }
    if (from !== null && samples.at(-1).t - from >= LIMITS.lostS * 1000) out.push({ kind: 'tracking lost and never found again', fromS: r(from / 1000), toS: r(samples.at(-1).t / 1000), seconds: r((samples.at(-1).t - from) / 1000) });
  }
  if (usesDone && !done && log.length && log.at(-1).t >= seconds * 1000 - 500) out.push({ kind: 'the run reached its time limit before the player was done', fromS: null, toS: r(log.at(-1).t / 1000), seconds: null });
  return out;
}

// ---------------------------------------------------------------- frames over the run
/** mean frame time of the first and last fifths: creep is the last against the first, in per cent */
export function frameTrend(frames) {
  if (!frames || frames.length < 600) return null;
  const d = []; for (let i = 1; i < frames.length; i++) d.push(frames[i] - frames[i - 1]);
  const fifth = Math.floor(d.length / 5);
  const m = (a) => a.reduce((x, y) => x + y, 0) / a.length;
  const first = m(d.slice(0, fifth)), last = m(d.slice(-fifth));
  const perMin = []; let t0 = frames[0], acc = [], k = 0;
  for (let i = 1; i < frames.length; i++) { acc.push(frames[i] - frames[i - 1]); if (frames[i] - t0 >= 60000) { perMin.push({ minute: ++k, ms: r(m(acc), 2), worst: r(Math.max(...acc), 1) }); acc = []; t0 = frames[i]; } }
  return { firstMs: r(first, 2), lastMs: r(last, 2), creepPct: r((100 * (last - first)) / first, 1), perMinute: perMin };
}

// ---------------------------------------------------------------- everything, and the warnings
export function judge({ log = [], events = [], samples = [], frames = [], adapter = {}, persona = null, seconds = 0, done = false, usesDone = false, final = {}, memory = [], pressure = [] }) {
  const moves = bodyMoves(log);
  const readyEvent = events.find((e) => e.type === 'body:calibrated' && !e.early);
  const fromS = readyEvent ? readyEvent.t / 1000 : 0;
  const lab = {
    moves: Object.fromEntries(['squat', 'stand', 'arms up', 'kick', 'row', 'flap'].map((k) => [k, moves.filter((m) => m.move === k).length])),
    responses: responseTimes({ moves, events, samples, responses: adapter.responses ?? {} }),
    outings: outingReport({ outings: final.outings ?? [], cards: final.cards ?? [], events }),
    effort: effortBands({ log, moves }),
    earned: earned(events),
    dead: deadTime({ log, events, fromS }),
    shown: shownDuringEvents({ log, events }),
    stuck: stuckStates({ log, samples, position: adapter.position, tracking: adapter.channels && adapter.channels.tracking, seconds, done, usesDone }),
    frames: frameTrend(frames),
    // the page's memory: the middle reading of the first third against the middle reading of the last third (a
    // script's memory rises and is collected: two single readings say little)
    memory: (() => { if (memory.length < 2) return null; const third = Math.max(1, Math.floor(memory.length / 3)); const mid = (a) => q(a.map((x) => x.mb), 0.5); const first = mid(memory.slice(0, third)), last = mid(memory.slice(-third)); return { firstMB: first, lastMB: last, growthMB: r(last - first), samples: memory.length, seconds: r((memory.at(-1).t - memory[0].t) / 1000, 0) }; })(),
    shared: pressure.includes('shared'),
    notJudged: [],
    // the bodies the player was put in, in order (the hand-over: was it the craft that was wanted?)
    crafts: { boarded: events.filter((e) => e.type === 'craft:board' && !e.early).map((e) => (e.d && e.d.craft) || '?'), left: events.filter((e) => e.type === 'craft:leave' && !e.early).length, refused: events.filter((e) => e.type === 'craft:refuse').map((e) => `${e.d && e.d.craft}: ${e.d && e.d.why}`), mishaps: events.filter((e) => e.type === 'craft:mishap').length },
    bus: { events: events.length, types: [...new Set(events.map((e) => e.type))].sort() },
    warnings: [],
  };
  const W = (id, question, text) => lab.warnings.push({ id, question, text });
  // a response time is held to its limit only on a run that had the graphics card to itself: with the card shared the
  // page draws thirty or forty frames a second and every answer is a frame or two late (on 2026-12-09 01's own
  // policy read 108 ms for a cue that the same build gave in 61 ms on a quieter card). Shared: said, not judged.
  lab.notJudged = [];
  for (const row of lab.responses.rows) {
    if (row.warnMs && row.medianMs !== null && row.medianMs > row.warnMs) {
      const text = `${row.move} → ${row.answer}: median ${row.medianMs} ms (limit ${row.warnMs} ms) over ${row.answered} moves`;
      if (lab.shared) lab.notJudged.push(`${text}: taken with the graphics card shared, so not held to the limit; repeat alone`); else W(`slow:${row.move}:${row.answer}`, 'Are controls responsive?', text);
    }
  }
  for (const u of lab.responses.unanswered) W(`unanswered:${u.move}:${u.answer}`, 'Do actions have understandable effects?', `${u.atS.length} of ${u.of} ${u.move} moves had no ${u.answer} (at ${u.atS.slice(0, 6).join(', ')} s)`);
  for (const [i, o] of lab.outings.entries()) {
    const name = `outing ${i + 1}${o.date ? ` (${o.length ?? ''} ${o.date})` : ''}`;
    for (const s of o.shortRests) W(`rest:${i}:${s.event}`, 'Is the outing paced?', `${name}: the rest before ${s.event} was ${s.restS} s; it needed ${s.neededS} s (a rest shorter than its event)`);
    for (const p of o.hardPairs) W(`hard:${i}:${p.join('+')}`, 'Is the outing paced?', `${name}: two hard events in a row (${p.join(', then ')})`);
    if (o.peakAt !== null && o.peakAt > LIMITS.peakTo) W(`peak:${i}`, 'Is the outing paced?', `${name}: the peak fell at ${Math.round(o.peakAt * 100)} % of the outing (after 80 %)`);
    if (o.ratio !== null && (o.ratio < LIMITS.playedShort || o.ratio > LIMITS.playedLong)) W(`length:${i}`, 'Is the outing paced?', `${name}: played ${mmss(o.playedS)} of a planned ${mmss(o.plannedS)} (${Math.round(o.ratio * 100)} %)`);
    if (!o.finished) W(`unfinished:${i}`, 'Can the player recover?', `${name}: not finished`);
  }
  for (const x of lab.shown) if (x.share !== null && (x.firstShownS === null || x.firstShownS > 5 || x.share < 50)) W(`unshown:${x.event}`, 'Are goals clear?', `${x.event}: ${x.firstShownS === null ? 'nothing was ever on screen saying what to do' : `the first cue or number came ${x.firstShownS} s in and was up for ${x.share} % of the event`} (a proxy: it says what was on screen, not whether it would be understood)`);
  if (lab.dead.longestS > LIMITS.deadS) W('dead', 'Are goals clear?', `${lab.dead.longestS} s with nothing on screen to do or follow (from ${lab.dead.stretches[0].fromS} s; the limit is ${LIMITS.deadS} s)${lab.dead.haveDigest ? '' : ' (this build shows no interface slots to the harness: judged from the bus alone)'}`);
  for (const s of lab.stuck) W(`stuck:${s.kind}`, 'Can the player recover?', `${s.kind}${s.seconds ? ` for ${s.seconds} s` : ''}${s.fromS !== null ? ` from ${s.fromS} s` : ''}${s.where ? ` at (${s.where.x}, ${s.where.z})` : ''}`);
  // creep and growth are findings only on a run of two minutes or more (five for memory) that did not share the
  // graphics card: another game starting half way through slows the frames of this one, and that is not the game's doing
  const long = log.length ? (log.at(-1).t - log[0].t) / 1000 : 0;
  if (lab.frames && lab.frames.creepPct > LIMITS.creepPct && long >= 120 && !lab.shared) W('creep', 'Does the world support the play?', `frame time crept from ${lab.frames.firstMs} to ${lab.frames.lastMs} ms over the run (${lab.frames.creepPct} %)`);
  if (lab.memory && long >= 300 && lab.memory.growthMB > 100 && lab.memory.growthMB / Math.max(1, lab.memory.firstMB) > 0.25) W('memory', 'Does the world support the play?', `the page's memory grew from ${lab.memory.firstMB} to ${lab.memory.lastMB} MB over the run (the middle of its first third against the middle of its last)`);
  lab.persona = persona ? { id: persona.id, variant: persona.variant ?? null } : null;
  return lab;
}

// ---------------------------------------------------------------- Markdown
export function renderLab(lab, { where = null } = {}) {
  const M = [];
  M.push('## What the run says about the game (automated play: level 2)');
  if (lab.warnings.length) { M.push('', '**Warning signs:**'); for (const w of lab.warnings) M.push(`- ${w.text} _(${w.question})_`); } else M.push('', 'No warning sign was raised.');
  M.push('', '### Response: from the body\'s move to the game\'s answer');
  if (lab.responses.rows.length) {
    M.push('| Move | Answer | Moves | Answered | Median ms | 90th ms | Worst ms | Limit ms | Read from |', '|---|---|---|---|---|---|---|---|---|');
    for (const x of lab.responses.rows) M.push(`| ${x.move} | ${x.answer} | ${x.n} | ${x.answered} | ${x.medianMs ?? '—'} | ${x.p90Ms ?? '—'} | ${x.maxMs ?? '—'} | ${x.warnMs ?? '—'} | ${x.by || '—'} |`);
    M.push('', 'Times run from the frame the synthetic body began to move. They include the body\'s own travel and the tracker; they leave out the camera and the pose detector, which a real player adds.');
  } else M.push('No move this run had an answer the adapter knows how to time.');
  for (const u of lab.responses.unmeasurable) M.push(`- Not measurable here: ${u.move} → ${u.answer} (${u.why}).`);
  for (const x of lab.notJudged ?? []) M.push(`- Not judged: ${x}.`);
  M.push('', `Moves the body made: ${Object.entries(lab.moves).filter(([, v]) => v).map(([k, v]) => `${v} × ${k}`).join(', ') || 'none recognised'}.`);
  if (lab.outings.length) {
    M.push('', '### The outing, composed and played');
    lab.outings.forEach((o, i) => {
      M.push(`**Outing ${i + 1}**${o.date ? `: ${o.length ?? ''} ${o.mood ?? ''} ${o.date}` : ''} (from ${o.source}). ${o.plannedS !== null ? `Planned ${mmss(o.plannedS)}, played ${mmss(o.playedS ?? 0)}${o.ratio !== null ? ` (${Math.round(o.ratio * 100)} %)` : ''}. ` : o.playedS !== null ? `Played ${mmss(o.playedS)}. ` : ''}${o.finished ? 'Finished.' : 'Not finished.'}${o.peakAt !== null ? ` The peak fell at ${Math.round(o.peakAt * 100)} %.` : ''}`);
      if (o.events.length) {
        M.push('', '| Event | Effort | At | Seconds | Outcome | Number | Mark | Rest before / needed |', '|---|---|---|---|---|---|---|---|');
        for (const e of o.events) M.push(`| ${e.event}${e.peak ? ' (peak)' : ''} | ${e.effort ?? '—'} | ${e.atS !== null ? mmss(e.atS) : '—'} | ${e.seconds ?? '—'} | ${e.outcome ?? '—'} | ${e.number ?? '—'} | ${e.mark ?? '—'} | ${e.restS !== null ? `${e.restS} / ${e.restNeededS}` : '—'} |`);
      }
      M.push('');
    });
  }
  M.push('', '### Effort bands (an estimate)');
  const E = lab.effort;
  M.push(`rest ${E.seconds.rest} s (${E.share.rest} %) · easy ${E.seconds.easy} s (${E.share.easy} %) · steady ${E.seconds.steady} s (${E.share.steady} %) · hard ${E.seconds.hard} s (${E.share.hard} %) · ${E.squats} squat-and-stands. Estimated from ${E.basis}`);
  M.push('', '### Earned');
  if (lab.earned.rows.length) for (const x of lab.earned.rows.slice(0, 40)) M.push(`- ${x.atS} s: ${x.what}${x.number !== null && x.number !== undefined ? `: ${x.number} ${x.unit}` : ''}${x.mark !== null && x.mark !== undefined ? ` · mark ${x.mark}` : ''}${x.best ? ' · a best' : ''}`);
  else M.push('- Nothing the bus calls earned.');
  if (lab.earned.leaps) M.push(`- ${lab.earned.leaps} leaps measured; the best ${lab.earned.bestLeapM} m.`);
  if (lab.shown.length) {
    M.push('', '### Was the goal on screen during each event? (a proxy for "are goals clear")', '| Event | Seconds | First cue or number after | On screen for |', '|---|---|---|---|');
    for (const x of lab.shown) M.push(`| ${x.event} | ${x.seconds} | ${x.firstShownS === null ? 'never' : `${x.firstShownS} s`} | ${x.share === null ? '—' : `${x.share} %`} |`);
    M.push('', 'A proxy: whether a cue, a number or a card was on screen, not whether a person would understand it.');
  }
  M.push('', '### Nothing to do, and stuck');
  M.push(`- Longest stretch with nothing on screen to do or follow: ${lab.dead.longestS} s${lab.dead.stretches.length ? ` (from ${lab.dead.stretches[0].fromS} s)` : ''}.`);
  if (lab.stuck.length) for (const s of lab.stuck) M.push(`- Stuck: ${s.kind}${s.seconds ? `, ${s.seconds} s` : ''}${s.fromS !== null ? `, from ${s.fromS} s` : ''}.`); else M.push('- No stuck state.');
  if (lab.crafts.boarded.length || lab.crafts.refused.length) M.push('', '### Bodies', `Boarded, in order: ${lab.crafts.boarded.join(', ') || 'none'}. Stepped off ${lab.crafts.left} times.${lab.crafts.refused.length ? ` Refused: ${lab.crafts.refused.join('; ')}.` : ''}${lab.crafts.mishaps ? ` Mishaps: ${lab.crafts.mishaps}.` : ''}`);
  if (lab.frames) M.push('', '### Frame time over the run', `First fifth ${lab.frames.firstMs} ms, last fifth ${lab.frames.lastMs} ms (${lab.frames.creepPct >= 0 ? '+' : ''}${lab.frames.creepPct} %).${lab.shared ? ' The graphics card was shared with another run for some of this one: a change over the run is not a finding about the game.' : ''}${where && where !== 'mac' ? ' Measured on the box: not a performance number for the game.' : ''}`);
  if (lab.memory) M.push(`Page memory ${lab.memory.firstMB} → ${lab.memory.lastMB} MB (${lab.memory.samples} readings).`);
  M.push('', `The game published ${lab.bus.events} events of ${lab.bus.types.length} kinds on its bus during the run.`);
  M.push('', '_What this cannot say: whether any of it is enjoyable, comfortable, or worth coming back to. Those need a person (level 4)._');
  return M;
}
