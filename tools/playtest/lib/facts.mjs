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
//   no-outing-aloft   from the moment a flying animal was boarded: no outing started, moved on, came back or ended,
//                     no event was offered or accepted and no passage began; and an outing that was already running
//                     when the animal was chosen (02 starts the day's current two seconds after a `journey` load)
//                     was set aside within a second of the boarding (outing:aside) and never resumed. Stricter than
//                     no-outing about the flight, and the reading for a tree that has 02's director in it
//   -- underwater (19): from the game's own `deep` block, sampled every frame (the policy must name it in `state`),
//      AND from the block's own minima over every frame the page drew (`deep.min`), which see a touch a sample can miss
//   deep-reached:<m>  the dolphin was at least <m> metres down
//   no-penetration    the body was never inside stone: the least water between body and stone was never below zero,
//                     by the samples and by the page's own minimum. (Until 2026-12-21 this allowed 5 cm inside, the
//                     simulation's skin, and looked at samples only: it is the stricter of the two now.)
//   camera-clear      the camera's eye was never inside stone (samples and the page's own minimum)
//   above-bed         no part of the body was ever below the true bed (the layer's own reading of the bed under the body)
//   touched-stone     the body met stone at least once (for a test that swims AT stone: stone never met proves nothing)
//   fast-impact:<m/s> the first contact was made at this speed or more (a "fast" impact that arrived slowly is not one)
//   oblique-impact    the first contact was made at an angle: 20 to 70 degrees between the dolphin's path and the
//                     stone's face normal there (the layer reports the normal of its last contact)
//   slid              in the two seconds after the first contact the dolphin travelled two metres or more (it slid
//                     along; it did not stop dead)
//   got-away          after its LAST contact the dolphin moved three metres or more away and ended clear: not touching,
//                     half a metre or more of water to stone (stone that holds a player for good is a fault too)
//   surfaced          after its deepest point (five metres or more) the dolphin came back to within two and a
//                     half metres of the surface. (Until 2026-12-21 this read the depth at the run's last sample:
//                     with assist off a dolphin that had come up to 2.2 m and was then let go, nose down, sank
//                     again in the seconds after the route ended, and a tour that HAD come back was failed.
//                     Where it ended is still reported.)
//   -- flying animals (05): from the bus
//   bird-landed[:<on>]     a bird:land the game called clean (on a flower, the lighthouse, the ground)
//   bird-took-off[:<from>] a bird:takeoff (from the lighthouse, …)
//   bird-relaunched        it took off again after a landing (a perch that cannot be left is a fault)
//   bird-flown-by:<source> for nine tenths or more of its sampled time in the air the animal was steered by this
//                          source (body, mouse, keys), as its own state says: a body route that the game quietly
//                          flew by something else did not test the body
//   bird-rest-held         at rest on a perch it never sank more than five centimetres (no drop off the rail)
//   no-passage-clock       no passage was started (02's clock: passage:start) and none was running at any sampled
//                          frame: free flight and choosing an animal must put no clock on the player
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
    const pageMin = [...deeps].reverse().find((d) => d.min) ?.min ?? null; // the page's own minima over every frame it drew
    const num = (v) => (typeof v === 'number' && Number.isFinite(v) && Math.abs(v) < 1e5 ? v : null);
    // the first and the last contact, with where the dolphin was and how it was moving (state samples carry the dolphin beside `deep`)
    const SD = samples.filter((x) => A(x) && A(x).deep);
    let first = -1, lastTouch = -1;
    for (let i = 1; i < SD.length; i++) if ((A(SD[i]).deep.touches ?? 0) > (A(SD[i - 1]).deep.touches ?? 0)) { if (first < 0) first = i; lastTouch = i; }
    const at = (i) => SD[i].s, dist = (i, j) => Math.hypot(at(i).x - at(j).x, at(i).y - at(j).y, at(i).z - at(j).z);
    const back = (i, ms) => { let j = i; while (j > 0 && SD[i].t - SD[j].t < ms) j--; return j; }, fwd = (i, ms) => { let j = i; while (j < SD.length - 1 && SD[j].t - SD[i].t < ms) j++; return j; };
    let impact = null;
    if (first > 0) {
      const j = back(first, 300), k = fwd(first, 2000), dt = (SD[first].t - SD[j].t) / 1000;
      const v = dt > 0 ? [(at(first).x - at(j).x) / dt, (at(first).y - at(j).y) / dt, (at(first).z - at(j).z) / dt] : null;
      const speed = v ? Math.hypot(...v) : null, n = A(SD[first]).deep.last && A(SD[first]).deep.last.n;
      // the angle between the path and the face's normal: 0 is head-on, 90 is along the face
      const inc = v && speed > 0.2 && Array.isArray(n) && Math.hypot(...n) > 0.5 ? (Math.acos(Math.min(1, Math.abs(v[0] * n[0] + v[1] * n[1] + v[2] * n[2]) / (speed * Math.hypot(...n)))) * 180) / Math.PI : null;
      // (the speed she ARRIVED at: the dolphin's own speed at the last sample before the touch was seen, or failing that what the
      // 0.3 s before it show. Until 2026-12-21 only the latter: an approach still gathering speed, 19's burst from twelve metres
      // out, read 6.75 m/s where the frame before the touch said 7.78)
      impact = { atS: r(SD[first].t / 1000), speedMs: r(Math.max(speed ?? 0, at(j).speed ?? 0, at(first - 1).speed ?? 0), 2), normal: Array.isArray(n) ? n : null, incidenceDeg: inc === null ? null : r(inc, 0), slidM: r(dist(k, first), 2), speedAfterMs: r(at(k).speed ?? 0, 2) };
    }
    const end = SD.length - 1;
    const away = lastTouch >= 0 ? { lastTouchAtS: r(SD[lastTouch].t / 1000), movedM: r(dist(end, lastTouch), 2), secondsAfter: r((SD[end].t - SD[lastTouch].t) / 1000), endStoneM: num(A(SD[end]).deep.stone) === null ? null : r(A(SD[end]).deep.stone, 2), endTouching: !!A(SD[end]).deep.touching } : null;
    // after the deepest sample, the shallowest the dolphin came back to
    let deepestAt = 0; for (let i = 1; i < deeps.length; i++) if ((deeps[i].depth ?? 0) > (deeps[deepestAt].depth ?? 0)) deepestAt = i;
    const backTo = Math.min(...deeps.slice(deepestAt).map((d) => d.depth ?? 99));
    deep = { ready: deeps.some((d) => d.ready), layer: deeps.some((d) => d.on), returnedToM: r(backTo), maxDepthM: r(Math.max(...deeps.map((d) => d.depth ?? 0))), endDepthM: r(deeps.at(-1).depth ?? 0), minStoneM: num(min((d) => num(d.stone))) === null ? null : r(min((d) => num(d.stone)), 2), minEyeM: num(min((d) => (d.cam ? num(d.cam.eye) : null))) === null ? null : r(min((d) => (d.cam ? num(d.cam.eye) : null)), 2), minBoom: r(min((d) => (d.cam ? d.cam.boom : NaN)), 2),
      minBodyBedM: num(min((d) => (d.on ? num(d.bodyBed) : null))) === null ? null : r(min((d) => (d.on ? num(d.bodyBed) : null)), 2), page: pageMin ? { stone: num(pageMin.stone), bodyBed: num(pageMin.bodyBed), eye: num(pageMin.eye), boom: num(pageMin.boom), maxDepth: num(pageMin.maxDepth) } : null,
      touches: (deeps.at(-1).touches ?? 0) - (deeps[0].touches ?? 0), pushes: (deeps.at(-1).pushes ?? 0) - (deeps[0].pushes ?? 0), worstPenM: r(Math.max(...deeps.map((d) => d.worstPen ?? 0)), 2), roofRefused: (deeps.at(-1).roofRefused ?? 0) - (deeps[0].roofRefused ?? 0), layerOn: of('deep:layer').filter((e) => e.d && e.d.on).length, impact, away };
  }
  // ---- flying animals: the bus
  const lands = of('bird:land').map((e) => ({ atS: r(e.t / 1000), on: e.d ? e.d.on : null, clean: !!(e.d && e.d.clean) }));
  const birdOff = of('bird:takeoff').map((e) => ({ atS: r(e.t / 1000), from: e.d ? e.d.from ?? null : null }));
  // (and from the sampled `bird` block, where the policy names it: who was steering, how it sat at rest, how it fell)
  const birds = samples.filter((x) => A(x) && A(x).bird);
  let flown = null;
  if (birds.length) {
    const air = birds.filter((x) => A(x).bird.mode === 'air'), by = {};
    for (const x of air) { const k = String(A(x).bird.source); by[k] = (by[k] ?? 0) + 1; }
    // a drop: in the air with the wings drawn in (open under 0.3) and falling faster than 3 m/s
    let dropS = 0, longest = 0, run = 0, restSink = 0, restY = null, restOn = null;
    for (let i = 1; i < birds.length; i++) {
      const b = A(birds[i]).bird, dt = Math.min(0.2, (birds[i].t - birds[i - 1].t) / 1000);
      if (b.mode === 'air' && (b.open ?? 1) < 0.3 && (b.climb ?? 0) < -3) { dropS += dt; run += dt; longest = Math.max(longest, run); } else run = 0;
      if (b.mode === 'perched') { if (restOn !== b.on || restY === null) { restOn = b.on; restY = b.y; } restSink = Math.max(restSink, restY - b.y); } else { restY = null; restOn = null; }
    }
    flown = { airSamples: air.length, by: Object.fromEntries(Object.entries(by).map(([k, v]) => [k, Math.round((100 * v) / Math.max(1, air.length))])), views: [...new Set(birds.map((x) => A(x).bird.view))], looked: birds.some((x) => A(x).bird.look && A(x).bird.look.held), dropS: r(dropS), longestDropS: r(longest, 2), restSinkM: r(restSink, 3), species: A(birds[0]).bird.species ?? null };
  }
  const bird = lands.length || birdOff.length || of('bird:beat').length || flown ? { lands, takeoffs: birdOff, relaunches: lands.length ? birdOff.filter((x) => x.atS > lands[0].atS).length : 0, dips: of('bird:dip').length, beats: of('bird:beat').length, stalls: of('bird:stall').length, flown } : null;
  // ---- what an outing did once a flying animal was boarded (02's director sets a running outing aside for free flight)
  const birdBoard = ev.find((e) => e.type === 'craft:board' && e.d && e.d.kind === 'bird');
  let aloft = null;
  if (birdBoard) {
    const tb = birdBoard.t, asks = ['outing:start', 'outing:segment', 'outing:resume', 'outing:peak', 'outing:glide', 'outing:end', 'event:offer', 'event:accept', 'passage:start'];
    const before = (type) => ev.filter((e) => e.type === type && e.t < tb).length;
    const running = before('outing:start') - before('outing:end') > 0;
    const aside = ev.find((e) => e.type === 'outing:aside' && Math.abs(e.t - tb) <= 1000);
    aloft = { boardedAtS: r(tb / 1000), craft: birdBoard.d.craft || null, runningAtBoarding: running, startedBeforeS: running ? r((tb - ev.filter((e) => e.type === 'outing:start' && e.t < tb).at(-1).t) / 1000, 2) : null,
      asideAtS: aside ? r(aside.t / 1000, 2) : null, after: ev.filter((e) => asks.includes(e.type) && e.t > tb).map((e) => ({ atS: r(e.t / 1000), type: e.type })) };
  }
  // ---- 02's passage clock: started on the bus, or running at a sampled frame
  const passageRuns = samples.filter((x) => A(x) && A(x).passage).length;
  const passage = { started: of('passage:start').map((e) => ({ atS: r(e.t / 1000), id: e.d ? e.d.id ?? e.d.passage ?? null : null })), ended: of('passage:end').length, runningSamples: passageRuns, ids: [...new Set(samples.filter((x) => A(x) && A(x).passage).map((x) => A(x).passage.id))] };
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
    deep, bird, sound, ui, passage,
    takeoffs: takeoffs.length, takeoffAtS: takeoffs.map((e) => r(e.t / 1000)), airborneS: r(airS), topM: r(topM),
    arrival: arrival ? { atS: r(arrival.t / 1000), hard: arrival.d ? arrival.d.hard : null, kmh: arrival.d && Number.isFinite(arrival.d.kmh) ? Math.round(arrival.d.kmh) : null } : null,
    alightings: alights.map((e) => ({ atS: r(e.t / 1000), hard: e.d ? e.d.hard : null })),
    mishaps: mishaps.map((e) => ({ atS: r(e.t / 1000), say: e.d && e.d.say ? String(e.d.say).slice(0, 80) : '' })), mishapsAfterTakeoff: mishapAfter.length,
    boarded: boards.map((e) => (e.d && e.d.craft) || '?'), left: leaves.map((e) => ({ craft: e.d && e.d.craft, forced: !!(e.d && e.d.forced) })),
    leaps: leaps.length, bestLeapM: leaps.length ? r(Math.max(...leaps), 2) : null, breaches,
    outings: { started: of('outing:start').length, ended: of('outing:end').length, accepted: of('event:accept').length, aloft },
  };
}

/** "Got away" asks for this much water to stone at the end, where the game can say (metres). The game's `deep.stone` is
 *  0.35 m AT THE MOST inside a structure's own box and no number outside every box (19, REQUESTS.md 2026-12-21 18:12): the
 *  lab's first limit, half a metre, could not be met by any dolphin still inside a box, however far from the stone. */
export const AWAY_STONE_M = 0.34;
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
    if (['deep-reached', 'no-penetration', 'camera-clear', 'above-bed', 'touched-stone', 'fast-impact', 'oblique-impact', 'slid', 'got-away', 'surfaced'].includes(name)) {
      const D = F.deep;
      if (!D) return { fact: q, met: false, why: 'this build has no `deep` block, or the policy did not sample it (state: [\'deep\'])' };
      if (!D.layer && name !== 'deep-reached' && name !== 'surfaced') return { fact: q, met: false, why: 'the underwater layer was never on in this run (deep=off, or the dolphin never went below its top): there is nothing of the new layer here to judge' };
      const both = (a, b) => [a, b].filter((v) => v !== null && v !== undefined); // the samples' figure and the page's own
      if (name === 'deep-reached') return { fact: q, met: D.maxDepthM >= Number(arg), why: `deepest ${D.maxDepthM} m` };
      // (the layer reports "no stone anywhere within reach" as no number at all: with the layer on, that is clear water,
      // not a missing reading. Until this was handled, 2026-12-21, a dive over open sand failed camera-clear and a dolphin
      // 41 m from the column it had left failed got-away: the lab's mistakes, runs focus-swimming-03/bed and /getaway.)
      const none = ' (no stone came within the layer\'s reach at any frame)';
      if (name === 'no-penetration') { const v = both(D.minStoneM, D.page && D.page.stone); if (!v.length) return { fact: q, met: true, why: `the body was never near stone${none}; ${D.touches} touches` }; return { fact: q, met: v.every((x) => x >= 0), why: `least water between the body and stone: ${D.minStoneM} m at the sampled frames${D.page && D.page.stone !== null ? `, ${D.page.stone} m by the page's own minimum over every frame` : ''} (below zero is inside stone; ${D.touches} touches, ${D.pushes} corrections, the simulation's own deepest overlap before one ${D.worstPenM} m)` }; }
      if (name === 'camera-clear') { const v = both(D.minEyeM, D.page && D.page.eye); if (!v.length) return { fact: q, met: true, why: `the camera's eye was never near stone${none}; the boom at ${D.minBoom} of its length at the least` }; return { fact: q, met: v.every((x) => x >= 0), why: `least water round the camera's eye: ${D.minEyeM} m at the sampled frames${D.page && D.page.eye !== null ? `, ${D.page.eye} m by the page's own minimum` : ''}; the boom drawn in to ${D.minBoom} of its length at the most` }; }
      if (name === 'above-bed') { const v = both(D.minBodyBedM, D.page && D.page.bodyBed); return { fact: q, met: v.length > 0 && v.every((x) => x >= 0), why: `least water between the body and the bed: ${D.minBodyBedM} m at the sampled frames${D.page && D.page.bodyBed !== null ? `, ${D.page.bodyBed} m by the page's own minimum` : ''} (below zero is in the bed)` }; }
      if (name === 'touched-stone') return { fact: q, met: D.touches > 0, why: `${D.touches} touches, ${D.pushes} corrections${D.impact ? `; first contact at ${D.impact.atS} s` : ''}` };
      if (name === 'fast-impact') return { fact: q, met: !!(D.impact && D.impact.speedMs >= Number(arg)), why: D.impact ? `first contact at ${D.impact.atS} s, at ${D.impact.speedMs} m/s (asked: ${arg} or more)` : 'there was no contact' };
      if (name === 'oblique-impact') return { fact: q, met: !!(D.impact && D.impact.incidenceDeg !== null && D.impact.incidenceDeg >= 20 && D.impact.incidenceDeg <= 70), why: !D.impact ? 'there was no contact' : D.impact.incidenceDeg === null ? 'the angle could not be measured (no surface normal reported, or the dolphin was hardly moving)' : `first contact at ${D.impact.atS} s, ${D.impact.incidenceDeg} degrees off the face's normal at ${D.impact.speedMs} m/s (0 is head-on, 90 along the face; oblique is 20 to 70)` };
      if (name === 'slid') return { fact: q, met: !!(D.impact && D.impact.slidM >= 2), why: D.impact ? `${D.impact.slidM} m travelled in the two seconds after the first contact; ${D.impact.speedAfterMs} m/s at the end of them` : 'there was no contact' };
      if (name === 'got-away') return { fact: q, met: !!(D.away && D.away.movedM >= 3 && !D.away.endTouching && (D.away.endStoneM === null || D.away.endStoneM >= AWAY_STONE_M)), why: D.away ? `last contact at ${D.away.lastTouchAtS} s; ${D.away.secondsAfter} s later the dolphin was ${D.away.movedM} m from there, ${D.away.endTouching ? 'STILL touching' : 'not touching'}, ${D.away.endStoneM === null ? 'no stone within reach' : `${D.away.endStoneM} m of water to stone${D.away.endStoneM >= AWAY_STONE_M ? ' (0.35 m is the most the game reports inside a structure\'s own box: that far or further)' : ''}`}` : 'there was no contact to get away from' };
      return { fact: q, met: D.maxDepthM >= 5 && D.returnedToM <= 2.5, why: `deepest ${D.maxDepthM} m; came back up to ${D.returnedToM} m; the run ended at ${D.endDepthM} m` };
    }
    if (name === 'bird-landed') { const L = F.bird ? F.bird.lands.filter((l) => l.clean && (!arg || l.on === arg)) : []; return { fact: q, met: L.length > 0, why: F.bird ? `landings the game called clean: ${F.bird.lands.filter((l) => l.clean).map((l) => `${l.on} at ${l.atS} s`).join(', ') || 'none'}; ${F.bird.dips} dips` : 'the bus carried no bird event at all' }; }
    if (name === 'bird-took-off') { const T = F.bird ? F.bird.takeoffs.filter((x) => !arg || x.from === arg) : []; return { fact: q, met: T.length > 0, why: F.bird ? `takeoffs: ${F.bird.takeoffs.map((x) => `${x.from ?? '?'} at ${x.atS} s`).join(', ') || 'none'}` : 'the bus carried no bird event at all' }; }
    if (name === 'bird-relaunched') return { fact: q, met: !!(F.bird && F.bird.relaunches > 0), why: F.bird ? `${F.bird.lands.length} landings, ${F.bird.takeoffs.length} takeoffs, ${F.bird.relaunches} of them after the first landing` : 'the bus carried no bird event at all' };
    if (name === 'bird-flown-by') { const f = F.bird && F.bird.flown; return { fact: q, met: !!(f && f.airSamples > 30 && (f.by[arg] ?? 0) >= 90), why: f ? `of ${f.airSamples} sampled frames in the air, steered by: ${Object.entries(f.by).map(([k, v]) => `${k} ${v} %`).join(', ') || 'nothing'}` : 'the `bird` block was not sampled (state: [\'bird\']), or the player was never an animal' }; }
    if (name === 'bird-rest-held') { const f = F.bird && F.bird.flown; return { fact: q, met: !!(f && f.restSinkM <= 0.05), why: f ? `at rest it sank ${f.restSinkM} m at the most` : 'the `bird` block was not sampled' }; }
    if (name === 'no-outing-aloft') {
      const a = F.outings.aloft;
      if (!a) return { fact: q, met: false, why: 'no flying animal was boarded (craft:board with kind bird), so there was no free flight to read' };
      const quiet = a.after.length === 0, put = !a.runningAtBoarding || a.asideAtS !== null;
      return { fact: q, met: quiet && put, why: `${a.craft} boarded at ${a.boardedAtS} s; ${a.runningAtBoarding ? `an outing was already running (started ${a.startedBeforeS} s before, as the dolphin) and ${a.asideAtS !== null ? `was set aside at ${a.asideAtS} s` : 'was NOT set aside'}` : 'no outing was running'}; after the boarding: ${quiet ? 'no outing, event or passage moved' : a.after.map((x) => `${x.type} at ${x.atS} s`).join(', ')}` };
    }
    if (name === 'no-passage-clock') return { fact: q, met: F.passage.started.length === 0 && F.passage.runningSamples === 0, why: F.passage.started.length || F.passage.runningSamples ? `passage:start ${F.passage.started.length} times (${F.passage.started.map((p) => `${p.id ?? '?'} at ${p.atS} s`).join(', ')}); a passage running at ${F.passage.runningSamples} sampled frames (${F.passage.ids.join(', ')})` : 'no passage started and none was running at any sampled frame' };
    if (name === 'sound-running') { const S = F.sound; return { fact: q, met: !!(S && (S.phase === 'running' || S.state === 'running') && (S.events > 0 || S.heard > 0 || S.started > 0) && !(S.missing && S.missing.length)), why: S ? `phase ${S.phase}${S.why ? ` (${S.why})` : ''}, ${S.events ?? '?'} events, ${S.started ?? '?'} sounds started, ${S.probes} probe reports${S.missing ? `, ${S.files} audio files loaded, ${S.missing.length} missing${S.missing.length ? ': ' + S.missing.slice(0, 3).join(', ') : ''}` : ''}` : 'no sound engine reported anything: with ?noAudio and no ?soundProbe the engine is not there at all (disabled, which is not a pass)' }; }
    if (name === 'sound-under') { const S = F.sound; return { fact: q, met: !!(S && S.downSamples > 0 && S.airSamples > 0 && S.underWhileDownPct >= 90 && S.underWhileInAirPct <= 10), why: !S ? 'no sound engine reported anything' : !S.airSamples ? `the dolphin never left the water in this run, so "out of it" could not be seen (under for ${S.underWhileDownPct ?? '?'} % of the frames a metre or more down)` : `under for ${S.underWhileDownPct} % of the ${S.downSamples} sampled frames a metre or more down, and for ${S.underWhileInAirPct} % of the ${S.airSamples} frames in the air; it changed ${S.underChanges} times` }; }
    if (name === 'glass') { const U = F.ui; return { fact: q, met: !!(U && U.glass === arg && U.drawn && U.drawn !== 'fallback'), why: U ? `ended in "${U.glass}", drawn by "${U.drawn}"; in order: ${U.draws.join(' → ')}; style changes on the bus: ${U.changes.map((c) => c.style).join(', ') || 'none'}` : 'this build has no `ui` block, or the policy did not sample it' }; }
    return { fact: q, met: false, why: 'the harness knows no such requirement (see lib/facts.mjs)' };
  });
}
