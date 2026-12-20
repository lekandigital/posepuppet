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
//   -- underwater (19): from the game's own `deep` block, sampled every frame (the policy must name it in `state`)
//   deep-reached:<m>  the dolphin was at least <m> metres down
//   no-penetration    at no sampled frame was the body further inside stone than the simulation's own skin (5 cm)
//   camera-clear      at no sampled frame was the camera's eye inside stone
//   touched-stone     the body met stone at least once (for a test that swims AT a wall: a wall never met proves nothing)
//   surfaced          the run ended within two metres of the surface after having been five or more down
//   -- flying animals (05): from the bus
//   bird-landed[:<on>]     a bird:land the game called clean (on a flower, the lighthouse, the ground)
//   bird-took-off[:<from>] a bird:takeoff (from the lighthouse, …)
//   -- sound (06): from its probe (?soundProbe: the whole engine running with its output shut)
//   sound-running     the engine reported itself running, played at least one sound, and no audio file was missing
//   sound-under       the engine was in its underwater state while the dolphin was a metre or more down, and out of it
//                     while the dolphin was in the air (a leap): both, in one run
//   -- interface (07): from the `ui` block
//   glass:<style>     the interface ended in this glass style, and the style was really drawn (not its fallback)
//
// A PASS verdict with a required fact missing is a FALSE SUCCESS: the run is classed a failure and
// says which fact was missing. A FAIL verdict with every required fact present is reported as
// "suspect the policy". A requirement this file does not know is itself a failure (a typo must
// not pass).
const r = (x, d = 1) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);

export function factsFromRun({ events = [], samples = [], loaded = null }) {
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
  // ---- underwater: the `deep` block, where the build has one and the policy sampled it
  const A = (x) => (x.s && x.s.arcade) || null;
  const deeps = samples.map((x) => A(x) && A(x).deep).filter(Boolean);
  let deep = null;
  if (deeps.length) {
    const on = deeps.filter((d) => d.ready !== false);
    const min = (f) => on.reduce((m, d) => { const v = f(d); return Number.isFinite(v) && v < m ? v : m; }, Infinity);
    deep = { ready: deeps.some((d) => d.ready), maxDepthM: r(Math.max(...deeps.map((d) => d.depth ?? 0))), endDepthM: r(deeps.at(-1).depth ?? 0), minStoneM: r(min((d) => d.stone), 2), minEyeM: r(min((d) => (d.cam ? d.cam.eye : NaN)), 2), minBoom: r(min((d) => (d.cam ? d.cam.boom : NaN)), 2),
      touches: (deeps.at(-1).touches ?? 0) - (deeps[0].touches ?? 0), pushes: (deeps.at(-1).pushes ?? 0) - (deeps[0].pushes ?? 0), worstPenM: r(Math.max(...deeps.map((d) => d.worstPen ?? 0)), 2), roofRefused: (deeps.at(-1).roofRefused ?? 0) - (deeps[0].roofRefused ?? 0), layerOn: of('deep:layer').filter((e) => e.d && e.d.on).length };
  }
  // ---- flying animals: the bus
  const lands = of('bird:land').map((e) => ({ atS: r(e.t / 1000), on: e.d ? e.d.on : null, clean: !!(e.d && e.d.clean) }));
  const birdOff = of('bird:takeoff').map((e) => ({ atS: r(e.t / 1000), from: e.d ? e.d.from ?? null : null }));
  const bird = lands.length || birdOff.length || of('bird:beat').length ? { lands, takeoffs: birdOff, dips: of('bird:dip').length, beats: of('bird:beat').length, stalls: of('bird:stall').length } : null;
  // ---- sound: the probe's own reports, and the sampled `audio` block
  const probes = of('audio:probe'), audios = samples.map((x) => A(x) && A(x).audio).filter(Boolean);
  let sound = null;
  if (probes.length || audios.length) {
    const lastP = probes.at(-1), lastA = audios.at(-1);
    const underAt = samples.filter((x) => A(x) && A(x).audio && A(x).audio.under).map((x) => x.t);
    // the engine's underwater state against where the dolphin really was: down (a metre or more under) and in the air
    const withAudio = samples.filter((x) => A(x) && A(x).audio), down = withAudio.filter((x) => -x.s.y >= 1), air = withAudio.filter((x) => x.s.phase === 'air' && x.s.y > 0.3);
    const share = (list) => (list.length ? Math.round((100 * list.filter((x) => A(x).audio.under).length) / list.length) : null);
    let flips = 0; for (let i = 1; i < withAudio.length; i++) if (!!A(withAudio[i]).audio.under !== !!A(withAudio[i - 1]).audio.under) flips++;
    sound = { probes: probes.length, state: lastP && lastP.d ? lastP.d.state ?? null : null, phase: lastA ? lastA.phase ?? null : null, why: lastA ? lastA.why ?? null : null, events: lastA ? lastA.events ?? null : null, started: lastA ? lastA.started ?? null : null, heard: lastP && lastP.d ? lastP.d.heard ?? null : null,
      underS: underAt.length ? [r(underAt[0] / 1000), r(underAt.at(-1) / 1000)] : null, underAtEnd: lastA ? !!lastA.under : null, underWhileDownPct: share(down), underWhileInAirPct: share(air), airSamples: air.length, downSamples: down.length, underChanges: flips, missing: loaded ? (loaded.missing || []).filter((m) => m.includes('/audio/')) : null, files: loaded ? (loaded.ok || []).filter((u) => u.startsWith('/audio/')).length : null };
  }
  // ---- the interface: the `ui` block, and the style changes on the bus
  const uis = samples.map((x) => A(x) && A(x).ui).filter(Boolean);
  const ui = uis.length ? { glass: uis.at(-1).glass ?? null, drawn: uis.at(-1).glassDrawn ?? null, theme: uis.at(-1).theme ?? null, styles: [...new Set(uis.map((u) => u.glass))], draws: [...new Set(uis.map((u) => `${u.glass}:${u.glassDrawn}`))], changes: of('ui:glass').map((e) => ({ atS: r(e.t / 1000), style: e.d ? e.d.style : null })) } : null;
  return {
    deep, bird, sound, ui,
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
    if (name === 'deep-reached' || name === 'no-penetration' || name === 'camera-clear' || name === 'touched-stone' || name === 'surfaced') {
      const D = F.deep;
      if (!D) return { fact: q, met: false, why: 'this build has no `deep` block, or the policy did not sample it (state: [\'deep\'])' };
      if (name === 'deep-reached') return { fact: q, met: D.maxDepthM >= Number(arg), why: `deepest ${D.maxDepthM} m` };
      if (name === 'no-penetration') return { fact: q, met: Number.isFinite(D.minStoneM) && D.minStoneM >= -0.05, why: `least water between the body and stone at any sampled frame: ${D.minStoneM} m (the simulation's skin is 0.05; its own worst penetration before pushing out: ${D.worstPenM} m; ${D.touches} touches, ${D.pushes} pushes)` };
      if (name === 'camera-clear') return { fact: q, met: Number.isFinite(D.minEyeM) && D.minEyeM >= 0, why: `least water round the camera's eye at any sampled frame: ${D.minEyeM} m; the boom drawn in to ${D.minBoom} of its length at the most` };
      if (name === 'touched-stone') return { fact: q, met: D.touches > 0, why: `${D.touches} touches, ${D.pushes} pushes` };
      return { fact: q, met: D.maxDepthM >= 5 && D.endDepthM < 2, why: `deepest ${D.maxDepthM} m; ended at ${D.endDepthM} m` };
    }
    if (name === 'bird-landed') { const L = F.bird ? F.bird.lands.filter((l) => l.clean && (!arg || l.on === arg)) : []; return { fact: q, met: L.length > 0, why: F.bird ? `landings the game called clean: ${F.bird.lands.filter((l) => l.clean).map((l) => `${l.on} at ${l.atS} s`).join(', ') || 'none'}; ${F.bird.dips} dips` : 'the bus carried no bird event at all' }; }
    if (name === 'bird-took-off') { const T = F.bird ? F.bird.takeoffs.filter((x) => !arg || x.from === arg) : []; return { fact: q, met: T.length > 0, why: F.bird ? `takeoffs: ${F.bird.takeoffs.map((x) => `${x.from ?? '?'} at ${x.atS} s`).join(', ') || 'none'}` : 'the bus carried no bird event at all' }; }
    if (name === 'sound-running') { const S = F.sound; return { fact: q, met: !!(S && (S.phase === 'running' || S.state === 'running') && (S.events > 0 || S.heard > 0 || S.started > 0) && !(S.missing && S.missing.length)), why: S ? `phase ${S.phase}${S.why ? ` (${S.why})` : ''}, ${S.events ?? '?'} events, ${S.started ?? '?'} sounds started, ${S.probes} probe reports${S.missing ? `, ${S.files} audio files loaded, ${S.missing.length} missing${S.missing.length ? ': ' + S.missing.slice(0, 3).join(', ') : ''}` : ''}` : 'no sound engine reported anything: with ?noAudio and no ?soundProbe the engine is not there at all (disabled, which is not a pass)' }; }
    if (name === 'sound-under') { const S = F.sound; return { fact: q, met: !!(S && S.downSamples > 0 && S.airSamples > 0 && S.underWhileDownPct >= 90 && S.underWhileInAirPct <= 10), why: !S ? 'no sound engine reported anything' : !S.airSamples ? `the dolphin never left the water in this run, so "out of it" could not be seen (under for ${S.underWhileDownPct ?? '?'} % of the frames a metre or more down)` : `under for ${S.underWhileDownPct} % of the ${S.downSamples} sampled frames a metre or more down, and for ${S.underWhileInAirPct} % of the ${S.airSamples} frames in the air; it changed ${S.underChanges} times` }; }
    if (name === 'glass') { const U = F.ui; return { fact: q, met: !!(U && U.glass === arg && U.drawn && U.drawn !== 'fallback'), why: U ? `ended in "${U.glass}", drawn by "${U.drawn}"; in order: ${U.draws.join(' → ')}; style changes on the bus: ${U.changes.map((c) => c.style).join(', ') || 'none'}` : 'this build has no `ui` block, or the policy did not sample it' }; }
    return { fact: q, met: false, why: 'the harness knows no such requirement (see lib/facts.mjs)' };
  });
}
