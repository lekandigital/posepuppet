// ghosts.mjs — a run's routes as ghosts, in the format 02 The Current defined (09 Playtest Lab).
//
// The format (COORDINATION/DECISIONS.md, 2026-12-06, "The ghost format (for 09's rivals), version 1";
// src/arcade/progress/ghost.ts on game/02-current):
//   run    { v: 1, on, kind, seconds, number?, unit?, date?, by?, hz: 4, samples }
//          on       what was run: 'passage:wreck-temple', 'event:pod-run', 'fly:island:m33'
//          kind     who ran it: 'swim' | 'row' | 'fly' | 'bird'
//          samples  flat, five numbers a sample, four samples a second:
//                   t (s from the start, 2 decimals), x, y, z (world metres, 1 decimal; y up, the sea is 0),
//                   yaw (radians, 2 decimals; forward = (sin yaw, cos yaw))
//   rival  { id, name, on, kind, skill: 1..5, number, unit, better: 'higher' | 'lower', run }
//
// The lab does not ask the game for its recording: it cuts each route out of the run's own record
// (the bus says when a passage, an event or a lap began and ended; the sampled state says where the
// player was), so every run of every policy leaves the ghosts of whatever it completed
// (ghosts.json), and a ladder can be assembled from any set of runs.

const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;

/** the player's pose in a sample: the craft in hand, or the dolphin */
function poseOf(s) {
  const c = s.arcade && s.arcade.mode === 'arcade' ? s.arcade.craft : null;
  if (c && Number.isFinite(c.x)) return { x: c.x, y: c.y ?? 0, z: c.z, yaw: c.psi ?? c.yaw ?? 0, craft: c.id };
  return { x: s.x, y: s.y, z: s.z, yaw: s.yaw, craft: null };
}

/** four samples a second between two moments of the run (ms on the run's clock), linearly between state samples */
export function cut(samples, t0, t1) {
  const out = [];
  let i = 0;
  const lerp = (a, b, k) => a + (b - a) * k;
  const lerpYaw = (a, b, k) => a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
  const push = (t) => {
    while (i < samples.length - 2 && samples[i + 1].t <= t) i++;
    const A = samples[i], B = samples[Math.min(i + 1, samples.length - 1)];
    if (!A || !A.s || !B || !B.s) return;
    const k = B.t > A.t ? Math.min(1, Math.max(0, (t - A.t) / (B.t - A.t))) : 0;
    const a = poseOf(A.s), b = poseOf(B.s);
    out.push(r2((t - t0) / 1000), r1(lerp(a.x, b.x, k)), r1(lerp(a.y, b.y, k)), r1(lerp(a.z, b.z, k)), r2(lerpYaw(a.yaw, b.yaw, k)));
  };
  for (let t = t0; t < t1; t += 250) push(t);
  push(t1);
  return out;
}

/**
 * Every route this run completed. `kinds`: craft id → kind ('row', 'fly', 'bird'), from the build's registry.
 *   passages   passage:start … passage:end        number = seconds, lower is better
 *   events     event:accept … event:end           number = the event's own, higher is better unless its unit is a time
 *   laps       fly:lap:start … fly:lap (clean)    number = seconds, lower is better, on 'fly:<course>:<craft>'
 */
export function ghostsFromRun({ events = [], samples = [], kinds = {}, date = null, by = null }) {
  const out = [];
  const S = samples.filter((x) => x.s);
  if (S.length < 4) return out;
  const kindAt = (t) => { const x = S.find((q) => q.t >= t) ?? S.at(-1); const c = x.s.arcade && x.s.arcade.mode === 'arcade' ? x.s.arcade.craft : null; return c ? (kinds[c.id] ?? 'row') : 'swim'; };
  const open = { passage: {}, event: {}, lap: {} };
  for (const e of events) {
    const d = e.d || {};
    if (e.type === 'passage:start') open.passage[d.id] = e.t;
    else if (e.type === 'passage:abandon') delete open.passage[d.id];
    else if (e.type === 'passage:end' && open.passage[d.id] !== undefined) {
      const t0 = open.passage[d.id]; delete open.passage[d.id];
      out.push({ v: 1, on: `passage:${d.id}`, kind: d.kind === 'swim' || !d.kind ? kindAt(t0) : d.kind, seconds: r2(d.seconds ?? (e.t - t0) / 1000), number: r2(d.seconds ?? (e.t - t0) / 1000), unit: 's', better: 'lower', date, by, hz: 4, samples: cut(S, t0, e.t) });
    } else if (e.type === 'event:accept') open.event[d.event] = e.t;
    else if (e.type === 'event:decline') delete open.event[d.event];
    else if (e.type === 'event:end' && open.event[d.event] !== undefined) {
      const t0 = open.event[d.event]; delete open.event[d.event];
      const timed = d.unit === 's';
      out.push({ v: 1, on: `event:${d.event}`, kind: kindAt(t0), seconds: r2((e.t - t0) / 1000), number: d.number, unit: d.unit ?? '', better: timed ? 'lower' : 'higher', mark: d.mark ?? null, date, by, hz: 4, samples: cut(S, t0, e.t) });
    } else if (e.type === 'fly:lap:start') open.lap[d.craft] = e.t;
    else if (e.type === 'fly:lap:abandon') delete open.lap[d.craft];
    else if (e.type === 'fly:lap' && open.lap[d.craft] !== undefined) {
      const t0 = open.lap[d.craft]; delete open.lap[d.craft];
      if (d.clean !== false) out.push({ v: 1, on: `fly:${d.course ?? 'island'}:${d.craft}`, kind: 'fly', seconds: r2(d.seconds), number: r2(d.seconds), unit: 's', better: 'lower', date, by, hz: 4, samples: cut(S, t0, e.t) });
    }
  }
  return out.filter((g) => g.samples.length >= 5 * 8); // two seconds at least
}

/** the five names a ladder is given, gentlest first (02's own five: a rival is the same character on every route) */
export const RIVAL_NAMES = [['wren', 'Wren'], ['tamsin', 'Tamsin'], ['odo', 'Odo'], ['maren', 'Maren'], ['skerry', 'Skerry']];

/**
 * A ladder for every route from any pile of ghosts (each may carry `skill`, the skill it was played
 * at). For each route and kind: the runs ordered gentlest first by their result; five are kept,
 * spread evenly through that order when there are more; fewer than five are kept as they are, and
 * the route is reported as short. Returns { rivals, routes: [{ key, have, kept, numbers }] }.
 */
export function ladders(ghosts) {
  const by = new Map();
  for (const g of ghosts) { const key = `${g.kind}:${g.on}`; if (!by.has(key)) by.set(key, []); by.get(key).push(g); }
  const rivals = [], routes = [];
  for (const [key, list] of [...by.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
    const better = list[0].better ?? 'lower';
    list.sort((a, b) => (better === 'higher' ? a.number - b.number : b.number - a.number));
    // results that are the same to a tenth are one rung, not two
    const rungs = []; for (const g of list) { if (!rungs.length || Math.abs(g.number - rungs.at(-1).number) > 0.05) rungs.push(g); }
    const n = Math.min(5, rungs.length);
    const kept = n === rungs.length ? rungs : Array.from({ length: 5 }, (_, i) => rungs[Math.round((i / 4) * (rungs.length - 1))]);
    kept.forEach((g, i) => {
      const [id, name] = RIVAL_NAMES[n === 5 ? i : Math.round((i / Math.max(1, n - 1)) * 4)];
      const { better: _b, mark: _m, skill: _s, ...run } = g;
      rivals.push({ id, name, on: g.on, kind: g.kind, skill: i + 1, number: g.number, unit: g.unit, better, run: { ...run, by: id } });
    });
    routes.push({ key, have: list.length, kept: n, numbers: kept.map((g) => g.number), unit: list[0].unit, better });
  }
  return { rivals, routes };
}
