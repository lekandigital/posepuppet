// row-director.mjs — a rowing event as a player meets it in the game that has 02's director (03 Oars,
// 2026-12-25): inside an outing, by body, with no key pressed. The current leads to the float, the
// boat is boarded with both arms, she is rowed out through the director's gate, the event runs for
// as long as the director lets it, she is brought home and stepped off, and the outing ends.
//
// The body and the way it follows the current are 02's own cur-outing.mjs, unchanged (this file
// reads it and plays it): what is added here is a WATCH on the rowing card and on the boat, every
// step, and a verdict about the event itself: was the race rowed to its line, how long did the
// director give it, where did its course lie against the director's, what the sea did to her.
//
//   --flags=open&length=swim&events=regatta            the scull's regatta as the outing's peak
//   --flags=open&length=swim&events=regatta:rowboat    the rowboat's
//   --flags=open&length=swim&events=crossing           (or power-ten, crossing:rowboat …)
//   --date=2026-12-19                                   which day's sea (02's calendar, as 08 shows it)
//
// `open` because a clean profile has not opened the rowing chapter; `events=` because on any one
// day the composer may draw another event. Both are said in the record: this is the director's own
// route, not the game's first minute.
import base from './cur-outing.mjs';
import { PICTURE } from './row-picture.mjs';

const WATCH = `
  try {
    const W = window.__ARCADE, a = window.__app;
    const R = mem.rowWatch || (mem.rowWatch = { id: null, phases: [], lane: null, leg: null, given: null, live: null, end: null, busEnd: null, sea: null, offMost: 0, legOffMost: 0 });
    if (!R.id) { const q = new URLSearchParams(location.search); const want = (q.get('events') || '').split(',').filter(Boolean); const all = W.kernel.registry.events.list(); const c = all.find((x) => want.includes(x.id) && (x.body === 'scull' || x.body === 'rowboat')); R.id = c ? c.id : 'regatta'; R.registered = c ? { seconds: c.seconds, conditions: c.conditions || null, name: c.name } : null; try { R.day = { bay: W.bay ? W.bay.world() : null, conditions: W.state(['outing']).outing.conditions }; } catch (e) { R.day = null; } }
    const card = W.kernel.registry.events.list().find((x) => x.id === R.id);
    const boat = W.fleet.active && W.fleet.active.kind === 'row' && a.playerMode === 'arcade' ? W.fleet.active : null;
    const dir = W.director, out = dir ? dir.outing : null;
    if (card) {
      const ph = card.phase;
      if (!R.phases.length || R.phases[R.phases.length - 1].phase !== ph) { if (R.phases.length < 24) R.phases.push({ t: +t.toFixed(1), phase: ph, refused: card.refused || null }); }
      const run = out && out.run && out.run.ev && out.run.ev.id === R.id ? out.run : null;
      if (run && !R.given) {
        const leg = out.leg; R.given = { seconds: run.seconds, at: +t.toFixed(1) };
        R.leg = leg ? { course: !!leg.course, to: leg.to, length: Math.round(leg.length || 0), gate: leg.gate ? { x: +leg.gate.x.toFixed(1), z: +leg.gate.z.toFixed(1), psiDeg: +(leg.gate.psi * 57.2958).toFixed(1) } : null, pts: (leg.pts || []).filter((p, i, arr) => i % Math.max(1, Math.floor(arr.length / 14)) === 0 || i === arr.length - 1).map((p) => [Math.round(p.x), Math.round(p.z)]) } : null;
        if (card.lane) R.lane = { start: [+card.lane.start.x.toFixed(1), +card.lane.start.z.toFixed(1)], finish: [+card.lane.finish.x.toFixed(1), +card.lane.finish.z.toFixed(1)], psiDeg: +(card.lane.psi * 57.2958).toFixed(1), lengthM: Math.round(card.lane.lengthM) };
        R.name = card.name;
      }
      if (boat && card.active) {
        const L = R.live || (R.live = { t0: +t.toFixed(1), frames: 0, deckWet: 0, deckMost: -9, camUnder: 0, camLeast: 9, seaLow: 9, seaHigh: -9, rough: 0, speed: 0, strokes0: boat.strokes, dMost: 0, last: null });
        L.frames++;
        if (boat.deckSea !== null && boat.deckSea !== undefined) { if (boat.deckSea > 0) L.deckWet++; if (boat.deckSea > L.deckMost) L.deckMost = boat.deckSea; }
        const camUp = a.camera.position.y - boat.seaAtCam; if (camUp < 0) L.camUnder++; if (camUp < L.camLeast) L.camLeast = camUp;
        if (boat.sea.h < L.seaLow) L.seaLow = boat.sea.h; if (boat.sea.h > L.seaHigh) L.seaHigh = boat.sea.h;
        L.rough += boat.rough; L.speed += boat.speed; L.strokes = boat.strokes - L.strokes0;
        if (card.lane) { const c = card.lane, fx = Math.sin(c.psi), fz = Math.cos(c.psi), dx = boat.s.x - c.start.x, dz = boat.s.z - c.start.z; const d = dx * fx + dz * fz, off = Math.abs(-dx * fz + dz * fx); if (d > L.dMost) L.dMost = d; if (off > R.offMost) R.offMost = off; }
        if (out && out.leg && out.leg.pts && out.leg.pts.length > 1) { let best = 1e9; const P = out.leg.pts; for (let i = 0; i + 1 < P.length; i++) { const ax = P[i].x, az = P[i].z, bx = P[i + 1].x - ax, bz = P[i + 1].z - az, L2 = bx * bx + bz * bz || 1; const u = Math.min(1, Math.max(0, ((boat.s.x - ax) * bx + (boat.s.z - az) * bz) / L2)); const dd = Math.hypot(boat.s.x - ax - bx * u, boat.s.z - az - bz * u); if (dd < best) best = dd; } if (best > R.legOffMost) R.legOffMost = best; }
        L.last = { t: +t.toFixed(1), x: +boat.s.x.toFixed(1), z: +boat.s.z.toFixed(1), runT: run ? +run.t.toFixed(1) : null, clock: card.clock !== undefined ? +card.clock.toFixed(1) : null, place: card.place !== undefined ? card.place : null, phase: ph, number: +(+card.number()).toFixed(2), toTheLine: card.lane && card.clock !== undefined ? Math.round(card.lane.lengthM - L.dMost) : null };
      }
      if (R.live && !R.end && card.finished) {
        R.end = { t: +t.toFixed(1), mark: card.mark, completed: card.completed === undefined ? null : !!card.completed, time: card.time !== undefined ? +(+card.time).toFixed(1) : null, place: card.place !== undefined ? card.place : null, number: +(+card.number()).toFixed(2), cue: card.cue ? card.cue() : null, refused: card.refused || null, cardT: +card.t.toFixed(1) };
        const ev = W.kernel.bus.recent(64).filter((e) => e.type === 'event:end' && e.data && e.data.event === R.id).pop(); R.busEnd = ev ? ev.data : null;
        try { const act = out ? out.actual : null; const row = act ? act.filter((r) => r.kind === 'event' && r.event === R.id).pop() : null; R.directorRow = row ? { outcome: row.outcome, seconds: row.seconds, planned: row.planned, mark: row.mark ?? null, number: row.number ?? null } : null; } catch (e) { R.directorRow = null; }
        try { const s = W.state(['current']).current; R.sea = s && s.sea ? s.sea : null; } catch (e) { /* none */ }
        R.query = { count: a.query.count, slots: Array.from(a.query.slots).map(([n, v]) => n + ':' + v.n).join(' ') };
      }
    }
  } catch (e) { mem.rowWatchError = String(e && e.message).slice(0, 200); }
`;

// (the page is sent this function's source: 02's policy, called as it is, and the watch after it)
const policy = new Function('s', 't', 'mem', 'goal', `const play = ${base.policy.toString()};\n  const act = play(s, t, mem, goal);\n${PICTURE}\n${WATCH}\n  return act;`);

export default {
  ...base,
  name: 'row-director',
  describe: 'A rowing event inside a director\'s outing, by body (02\'s cur-outing, unchanged), with a watch on the card and the boat: was the race rowed to its line in the time and on the course the director gave it.',
  seconds: 1500,
  state: ['current'],
  flags: 'open&length=swim',
  policy,
  score(ctx) {
    const { mem } = ctx;
    const b = base.score ? base.score(ctx) : {};
    const R = mem.rowWatch || {};
    const L = R.live, E = R.end;
    const out = { ...b };
    delete out.verdict;
    out['the card'] = `${R.id} "${R.name ?? '?'}", registered for ${R.registered ? R.registered.seconds.join(' to ') : '?'} s, conditions ${R.registered ? R.registered.conditions : '?'}`;
    out['the day'] = R.day ? `${JSON.stringify(R.day.conditions ? { date: R.day.conditions.date, swell: R.day.conditions.swell, words: R.day.conditions.words } : null)} · the sea 08 set: ${JSON.stringify(R.day.bay)}` : 'unknown';
    out['the director gave it'] = R.given ? `${R.given.seconds} s, from ${R.given.at} s into the run` : 'never begun';
    out['the director\'s leg'] = R.leg ? `${R.leg.course ? 'a course' : 'no course'} of ${R.leg.length} m toward ${R.leg.to}, gate ${JSON.stringify(R.leg.gate)}, through ${JSON.stringify(R.leg.pts)}` : 'none';
    out['the card\'s lane'] = R.lane ? `${R.lane.lengthM} m from ${JSON.stringify(R.lane.start)} to ${JSON.stringify(R.lane.finish)}, heading ${R.lane.psiDeg} degrees` : 'none (not a race in lanes)';
    out['the card\'s phases'] = (R.phases || []).map((p) => `${p.phase}@${p.t}${p.refused ? ` (${p.refused})` : ''}`).join(' → ');
    if (L) {
      out['while it ran'] = `${L.frames} looks; ${L.strokes} strokes; mean ${(L.speed / Math.max(L.frames, 1)).toFixed(2)} m/s; furthest ${Math.round(L.dMost)} m down the lane; most off its own lane ${R.offMost.toFixed(1)} m; most from the line of the director's leg ${R.legOffMost.toFixed(1)} m`;
      out['the sea under her'] = `${L.seaLow.toFixed(2)} to ${L.seaHigh.toFixed(2)} m amidships; roughness ${(L.rough / Math.max(L.frames, 1)).toFixed(3)}; water over a deck end in ${(100 * L.deckWet / Math.max(L.frames, 1)).toFixed(1)} % of looks (most ${L.deckMost.toFixed(2)} m); the camera under its own sea in ${(100 * L.camUnder / Math.max(L.frames, 1)).toFixed(1)} % (least ${L.camLeast.toFixed(2)} m above)`;
      out['the last look while it ran'] = JSON.stringify(L.last);
    }
    out['how it ended'] = E ? `${JSON.stringify(E)} · on the bus: ${JSON.stringify(R.busEnd)} · the director's row: ${JSON.stringify(R.directorRow)}` : 'it did not end while watched';
    if (R.query) out['the water query then'] = `${R.query.count} of 64: ${R.query.slots}; the current's: ${JSON.stringify(R.sea)}`;
    if (mem.rowWatchError) out['watch error'] = mem.rowWatchError;
    const isRace = !!R.lane;
    let verdict;
    if (!R.given) verdict = `FAIL: the ${R.id} was never begun by the director (${b.verdict ?? 'no outing verdict'})`;
    else if (!E) verdict = `FAIL: the ${R.id} was begun and never seen to end`;
    else if (isRace && !E.completed) verdict = `FAIL: the race was not rowed to its line: ended after ${E.cardT} s (the director gave it ${R.given.seconds} s) with ${L && L.last ? L.last.toTheLine : '?'} m to row; mark ${E.mark}; the director's row says "${R.directorRow ? R.directorRow.outcome : '?'}"`;
    else if (E.mark < 1) verdict = `FAIL: the ${R.id} ended with no mark (${E.cue ?? ''}); the director's row says "${R.directorRow ? R.directorRow.outcome : '?'}"`;
    else verdict = `PASS: the ${R.id} was rowed to its end inside the outing: ${isRace ? `${E.place} of 4 in ${E.time} s over ${R.lane.lengthM} m` : `number ${E.number}`}, mark ${E.mark}, in the ${R.given.seconds} s the director gave it${b.verdict && /^FAIL/.test(b.verdict) ? ` (the outing itself: ${b.verdict})` : ''}`;
    out.verdict = verdict;
    return out;
  },
};
