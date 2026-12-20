#!/usr/bin/env node
// From a harness run played with &soundProbe to what the sound did in it.
//
//   node src/arcade/audio/make/tape.mjs <run folder or events.json> [--tape=<out tape.json>]
//
// Reads the run's whole bus (events.json: the harness keeps it for every run), takes the
// `audio:tape` and `audio:probe` events the sound's adapter published, and prints: how late each
// confirmation was scheduled and rendered against the 150 ms target, by event; the sources, nodes
// and page memory over the run; anything that arrived that sound had not been told about. With
// --tape it writes the telemetry tape for an offline render (make/render.mjs --tape=...).
import { existsSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const src = process.argv[2];
if (!src) { console.error('usage: tape.mjs <run folder or events.json> [--tape=out.json]'); process.exit(2); }
const file = statSync(src).isDirectory() ? join(src, 'events.json') : src;
const raw = JSON.parse(readFileSync(file, 'utf8'));
const events = Array.isArray(raw) ? raw : raw.events ?? raw.bus ?? [];
const tapes = events.filter((e) => e.type === 'audio:tape'), probes = events.filter((e) => e.type === 'audio:probe');
if (!probes.length) { console.error(`no audio:probe events in ${file}: was the run played with &soundProbe, and is the sound in the tree?`); process.exit(1); }

// the harness records an event as { type, t, g, d }; the bus itself as { type, t, ms, data }. The large parts travel as a JSON string.
const body = (e) => { const d = e.d ?? e.data ?? {}; let j = {}; try { j = d.json ? JSON.parse(d.json) : {}; } catch { /* a cut-off string */ } return { ...d, ...j }; };
for (const e of [...tapes, ...probes]) e.data = body(e);
const frames = [], evs = [];
for (const t of tapes) { frames.push(...(t.data.frames ?? [])); evs.push(...(t.data.events ?? [])); }
const seconds = frames.length ? frames[frames.length - 1].t : 0;

// ---- lateness
const onsets = probes.flatMap((p) => p.data.onsets ?? []);
const by = new Map();
for (const o of onsets) { if (!by.has(o.type)) by.set(o.type, []); by.get(o.type).push(o); }
const pct = (a, q) => { const s = [...a].sort((x, y) => x - y); return s.length ? s[Math.min(s.length - 1, Math.floor(q * s.length))] : null; };
const rows = [...by.entries()].map(([type, list]) => {
  const sched = list.map((o) => o.scheduledMs), rend = list.filter((o) => o.renderedMs !== null).map((o) => o.renderedMs), graph = list.filter((o) => o.graphMs !== null && o.graphMs !== undefined).map((o) => o.graphMs);
  const r1 = (x) => (x === null ? null : Math.round(x * 10) / 10);
  const ids = {}; for (const o of list) ids[o.id] = (ids[o.id] ?? 0) + 1;
  // to the body of the sound: the browser's estimate of the first sample at the output, plus the sound's own rise
  const body = list.filter((o) => o.renderedMs !== null && typeof o.bodyInMs === 'number').map((o) => o.renderedMs + o.bodyInMs);
  const toBody = { toBodyMedianMs: r1(pct(body, 0.5)), toBodyP95Ms: r1(pct(body, 0.95)), toBodyMaxMs: body.length ? r1(Math.max(...body)) : null, bodyOver150: body.filter((x) => x > 150).length, ownRiseMaxMs: r1(Math.max(0, ...list.map((o) => o.bodyInMs ?? 0))) };
  return { event: type, n: list.length, sounds: ids, ...toBody, scheduledMedianMs: r1(pct(sched, 0.5)), scheduledMaxMs: r1(Math.max(...sched)), graphMedianMs: r1(pct(graph, 0.5)), graphMaxMs: graph.length ? r1(Math.max(...graph)) : null, renderedMedianMs: pct(rend, 0.5), renderedP95Ms: pct(rend, 0.95), renderedMaxMs: rend.length ? Math.max(...rend) : null, over150: rend.filter((x) => x > 150).length, unmeasured: list.length - rend.length };
}).sort((a, b) => b.n - a.n);
const withState = probes.filter((p) => p.data.state);
if (!withState.length) { console.error('the probes in this run carry no state (an older build of the sound, whose payloads the harness trimmed)'); process.exit(1); }
const last = withState[withState.length - 1].data, first = withState[0].data;
const census = withState.map((p) => ({ t: p.data.t, sources: p.data.state.sources, nodes: p.data.state.nodes, shots: p.data.state.shots, loops: p.data.state.loops, heapMB: p.data.memory ? Math.round(p.data.memory / 1048576) : null }));
// ---- did the sound run for the whole of the run, and without a fault of its own?
// (The first sortie played in the game stopped the sound, and the game, at the first frame aboard: its probes ended
// 35 s before the run did, and nothing else in this report would have said so.)
// The run's own record (run.json beside events.json) says how long it played and what the page threw.
let run = null;
try { run = JSON.parse(readFileSync(join(statSync(src).isDirectory() ? src : join(src, '..'), 'run.json'), 'utf8')); } catch { /* an events file on its own */ }
const playedS = run?.analysis?.durationS ?? null, loadS = run?.loadSeconds ?? 0;
// the tape's clock starts at the sound's first frame; the run's at the page's load. Probes come every five seconds.
const tapedS = Math.max(0, ...withState.map((p) => p.data.t ?? 0));
const firstProbeAtS = probes.length && typeof probes[0].t === 'number' ? probes[0].t / 1000 - (withState[0]?.data.t ?? 5) : null;
const silentTailS = playedS !== null && firstProbeAtS !== null ? Math.round(playedS - (firstProbeAtS + tapedS)) : null;
const faults = Math.max(0, ...withState.map((p) => p.data.faults ?? p.data.state.faults ?? 0));
const phases = [...new Set(withState.map((p) => p.data.phase ?? p.data.state.phase))];
const health = {
  faults, fault: withState.map((p) => p.data.state.fault).find(Boolean) ?? null, phases,
  // probes come every five seconds: a tail longer than two of them with none means the sound's frame had stopped
  runPlayedS: playedS, soundTapedS: Math.round(tapedS), secondsOfRunAfterTheLastProbe: silentTailS, stoppedEarly: silentTailS !== null && silentTailS > 12,
  pageErrors: run?.errors ?? null, harnessVerdict: run?.verdict ?? null, fps: run?.analysis?.frame?.fps ?? null, pressure: run?.pressure ?? null,
  kinds: [...new Set(frames.map((f) => (f.craft ? `${f.craft.kind}:${f.craft.id}` : 'swim')))],
};
health.ok = faults === 0 && !health.stoppedEarly && !phases.includes('failed') && !(run?.errors ?? []).length;
// ---- a run with the game's sound ON (make/harness/tidewater-sound.mjs): everything that reached a destination, metered
const sums = withState.map((p) => p.data.sum).filter(Boolean);
let together = null;
if (sums.length) {
  const lastSum = sums[sums.length - 1], med = (a) => pct(a.filter((x) => x > -190), 0.5);
  const who = (w) => sums.flatMap((x) => x.second.each.filter((e) => e.who === w).map((e) => e.rmsDb));
  const whoPeak = (w) => Math.max(-200, ...sums.flatMap((x) => x.second.each.filter((e) => e.who === w).map((e) => e.peakDb)));
  together = {
    contextsMade: lastSum.contexts, sampleRates: lastSum.rates, destinations: lastSum.destinations, connectedToADestination: lastSum.second.each.map((e) => `${e.who} (${e.node})`),
    wholeRunPeakDbFS: lastSum.totalPeakDb, samplesOverFullScale: lastSum.totalOver,
    // one reading in five (a probe carries the meter's last second)
    sampledSeconds: sums.length, sumRmsDbMedian: med(sums.map((x) => x.second.rmsDb)), sumRmsDbLoudest: Math.max(...sums.map((x) => x.second.rmsDb)),
    arcadeRmsDbMedian: med(who('arcade')), arcadePeakDb: whoPeak('arcade'), tidewaterRmsDbMedian: med(who('tidewater')), tidewaterPeakDb: whoPeak('tidewater'),
  };
}
const bodies = onsets.filter((o) => o.renderedMs !== null && typeof o.bodyInMs === 'number').map((o) => o.renderedMs + o.bodyInMs);
const toBodyAll = bodies.length ? { n: bodies.length, medianMs: pct(bodies, 0.5), p95Ms: pct(bodies, 0.95), maxMs: Math.max(...bodies), over150: bodies.filter((x) => x > 150).length } : null;
const report = {
  run: src, health, together, toBodyAll, seconds: Math.round(seconds), probes: probes.length, frames: frames.length, events: evs.length,
  device: last.state.device, sampleRate: last.state.sampleRate, own: last.state.own, silent: last.state.silent,
  lateness: rows,
  all: { n: onsets.length, measured: onsets.filter((o) => o.renderedMs !== null).length, scheduledMaxMs: Math.max(...onsets.map((o) => o.scheduledMs)), graphMedianMs: pct(onsets.filter((o) => o.graphMs != null).map((o) => o.graphMs), 0.5), graphP95Ms: pct(onsets.filter((o) => o.graphMs != null).map((o) => o.graphMs), 0.95), graphMaxMs: Math.max(...onsets.filter((o) => o.graphMs != null).map((o) => o.graphMs)), renderedMaxMs: Math.max(...onsets.filter((o) => o.renderedMs !== null).map((o) => o.renderedMs)), renderedMedianMs: pct(onsets.filter((o) => o.renderedMs !== null).map((o) => o.renderedMs), 0.5), renderedP95Ms: pct(onsets.filter((o) => o.renderedMs !== null).map((o) => o.renderedMs), 0.95), over150: onsets.filter((o) => o.renderedMs !== null && o.renderedMs > 150).length },
  census: { first: census[0], last: census[census.length - 1], maxSources: Math.max(...census.map((c) => c.sources)), maxNodes: Math.max(...census.map((c) => c.nodes)), series: census.filter((_, i) => i % Math.max(1, Math.floor(census.length / 12)) === 0) },
  startedAndEnded: { started: last.state.started, ended: last.state.ended },
  parts: { seaplane: last.state.seaplane, music: last.state.music, underwater: last.state.underwater, animals: last.state.animals, rowing: last.state.rowing, voice: last.state.voice },
  firstState: { phase: first.state.phase, running: first.state.running },
};
console.log(JSON.stringify(report, null, 1));
if (!health.ok) console.error(`THE SOUND DID NOT RUN CLEAN IN THIS RUN: ${JSON.stringify(health)}`);
const tapeOut = (process.argv.find((a) => a.startsWith('--tape=')) ?? '').slice(7);
if (tapeOut) {
  if (existsSync(tapeOut)) { console.error(`REFUSED: ${tapeOut} exists`); process.exit(1); }
  writeFileSync(tapeOut, JSON.stringify({ seconds, events: evs, frames }));
  console.error(`tape: ${frames.length} frames, ${evs.length} events, ${seconds} s -> ${tapeOut}`);
}
process.exitCode = health.ok ? 0 : 3;
