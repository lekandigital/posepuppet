// facts.mjs — what the game itself said happened, set against what a policy claims (09 Playtest Lab, 2026-12-20).
//
// A policy's verdict is its author's opinion of its own run. On 2026-12-09 two were wrong in ways
// only the record showed: an escort "passed" a dozen times beside the world's origin, and a set of
// arrivals was reported clean that the game itself had judged hard. So a run can be asked to
// REQUIRE facts, and they are read from the game's own bus and state, not from the policy:
//
//   play.mjs … --require=takeoff,soft-arrival        (a scenario step: requires: ['takeoff', 'soft-arrival'])
//
//   takeoff           the game published craft:takeoff, and the craft was then really in the air: at least five
//                     seconds of sampled state more than three metres up (a hop off a wave is not a flight)
//   soft-arrival      after the last takeoff the game published craft:alight with hard === false, and no
//                     craft:mishap between that takeoff and the end
//   no-mishap         no craft:mishap at all
//   boarded:<craft>   the FIRST craft the player was put aboard was this one
//   stepped-off       the last craft boarded was left, and not by being forced out
//   breach            a leap of 0.3 m or more (air:apex, or Keel's jump), or the dolphin's breach count rose
//   outing-finished   an outing ended (outing:end)
//   no-outing         no outing started and no event was accepted (free flight asks nothing)
//
// A PASS verdict with a required fact missing is a FALSE SUCCESS: the run is classed a failure and
// says which fact was missing. A FAIL verdict with every required fact present is reported as
// "suspect the policy". A requirement this file does not know is itself a failure (a typo must
// not pass).
const r = (x, d = 1) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);

export function factsFromRun({ events = [], samples = [] }) {
  const ev = events.filter((e) => !e.early);
  const of = (t) => ev.filter((e) => e.type === t);
  const takeoffs = of('craft:takeoff'), alights = of('craft:alight'), mishaps = of('craft:mishap'), boards = of('craft:board'), leaves = of('craft:leave');
  // seconds of sampled state with the craft more than three metres up
  let airS = 0, topM = 0;
  for (let i = 1; i < samples.length; i++) {
    const a = samples[i].s && samples[i].s.arcade, c = a && a.mode === 'arcade' ? a.craft : null;
    const h = c ? (c.height ?? c.y ?? 0) : 0;
    if (h > 3) airS += Math.min(1, (samples[i].t - samples[i - 1].t) / 1000);
    if (h > topM) topM = h;
  }
  const lastTakeoff = takeoffs.at(-1) ?? null;
  const arrival = lastTakeoff ? alights.filter((e) => e.t > lastTakeoff.t).at(-1) ?? null : null;
  const mishapAfter = lastTakeoff ? mishaps.filter((e) => e.t > lastTakeoff.t) : [];
  const leaps = ev.filter((e) => (e.type === 'air:apex' || e.type === 'jump') && e.d && e.d.metres >= 0.3).map((e) => e.d.metres);
  const first = samples.find((x) => x.s), last = [...samples].reverse().find((x) => x.s);
  const breaches = first && last && Number.isFinite(last.s.breaches) ? last.s.breaches - first.s.breaches : 0;
  return {
    takeoffs: takeoffs.length, takeoffAtS: takeoffs.map((e) => r(e.t / 1000)), airborneS: r(airS), topM: r(topM),
    arrival: arrival ? { atS: r(arrival.t / 1000), hard: arrival.d ? arrival.d.hard : null, kmh: arrival.d && Number.isFinite(arrival.d.kmh) ? Math.round(arrival.d.kmh) : null } : null,
    alightings: alights.map((e) => ({ atS: r(e.t / 1000), hard: e.d ? e.d.hard : null })),
    mishaps: mishaps.map((e) => ({ atS: r(e.t / 1000), say: e.d && e.d.say ? String(e.d.say).slice(0, 80) : '' })), mishapsAfterTakeoff: mishapAfter.length,
    boarded: boards.map((e) => (e.d && e.d.craft) || '?'), left: leaves.map((e) => ({ craft: e.d && e.d.craft, forced: !!(e.d && e.d.forced) })),
    leaps: leaps.length, bestLeapM: leaps.length ? r(Math.max(...leaps), 2) : null, breaches,
    outings: { started: of('outing:start').length, ended: of('outing:end').length, accepted: of('event:accept').length },
  };
}

/** [{ fact, met, why }] for a list of requirements */
export function checkRequires(requires = [], F) {
  return requires.map((q) => {
    const [name, arg] = q.split(':');
    if (name === 'takeoff') return { fact: q, met: F.takeoffs > 0 && F.airborneS >= 5, why: F.takeoffs ? `craft:takeoff at ${F.takeoffAtS.join(', ')} s; ${F.airborneS} s more than 3 m up (top ${F.topM} m)` : 'the game never published craft:takeoff' };
    if (name === 'soft-arrival') return { fact: q, met: !!(F.arrival && F.arrival.hard === false && F.mishapsAfterTakeoff === 0), why: !F.takeoffs ? 'there was no takeoff to arrive from' : !F.arrival ? 'no craft:alight after the last takeoff' : F.arrival.hard !== false ? `craft:alight at ${F.arrival.atS} s with hard = ${F.arrival.hard}` : F.mishapsAfterTakeoff ? `${F.mishapsAfterTakeoff} mishap(s) after the takeoff` : `craft:alight at ${F.arrival.atS} s, hard = false${F.arrival.kmh !== null ? `, ${F.arrival.kmh} km/h` : ''}` };
    if (name === 'no-mishap') return { fact: q, met: F.mishaps.length === 0, why: F.mishaps.length ? F.mishaps.map((m) => `${m.atS} s ${m.say}`).join('; ') : 'none' };
    if (name === 'boarded') return { fact: q, met: F.boarded[0] === arg, why: `boarded, in order: ${F.boarded.join(', ') || 'nothing'}` };
    if (name === 'stepped-off') { const l = F.left.at(-1); return { fact: q, met: !!(l && !l.forced && F.left.length >= F.boarded.length), why: l ? `left the ${l.craft}${l.forced ? ' (forced)' : ''}; boarded ${F.boarded.length}, left ${F.left.length}` : 'never left a craft' }; }
    if (name === 'breach') return { fact: q, met: F.leaps > 0 || F.breaches > 0, why: `${F.leaps} leaps of 0.3 m or more${F.bestLeapM !== null ? ` (best ${F.bestLeapM} m)` : ''}; breach count rose by ${F.breaches}` };
    if (name === 'outing-finished') return { fact: q, met: F.outings.ended > 0, why: `${F.outings.started} started, ${F.outings.ended} ended` };
    if (name === 'no-outing') return { fact: q, met: F.outings.started === 0 && F.outings.accepted === 0, why: `${F.outings.started} outing(s) started, ${F.outings.accepted} event(s) accepted` };
    return { fact: q, met: false, why: 'the harness knows no such requirement (see lib/facts.mjs)' };
  });
}
