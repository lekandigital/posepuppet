#!/usr/bin/env node
// glide-compare.mjs — the same glide on two builds, set side by side (09 Playtest Lab, 2026-12-21).
//
//   node tools/playtest/glide-compare.mjs <run A> <run B> [--out=<new file.md>]
//
// A and B are folders written by 05 Bird's `bird-route.mjs glide` (the Pteranodon put in the air at a
// fixed place, height, heading and speed and left alone): each holds result.json (the page's query),
// track.json (ten samples a second of the animal's own state: height, airspeed, climb, the wind where
// it is) and events.json (the bus). It answers, in this order, and stops at the first "no":
//   1. Were the two started the same? (the same query: place, height, heading, speed)
//   2. Did either beat its wings? (bird:beat on the bus: a glide with a flap in it is not one)
//   3. Was the wind matched? (the wind each animal met, second by second over the time both were in
//      the air: mean and largest difference; "matched" is within 0.3 m/s on average)
//   4. Then: airspeed and sink in the steady part (10 s in, to 10 s before the end), the time and the
//      distance to the surface. "Unchanged" is the lab's proposal: airspeed within 0.15 m/s, sink
//      within 0.08 m/s, time down within 3 %.
// It reads; it writes only the file named by --out (never over one that exists). Exit 0 unchanged,
// 1 changed, 4 not comparable.
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const args = process.argv.slice(2), dirs = args.filter((a) => !a.startsWith('--'));
const out = (args.find((a) => a.startsWith('--out=')) ?? '').slice(6);
if (dirs.length !== 2) { console.error('usage: glide-compare.mjs <run A> <run B> [--out=<new file.md>]'); process.exit(2); }
const read = (d, f) => { try { return JSON.parse(readFileSync(resolve(d, f), 'utf8')); } catch { return null; } };
const r = (x, d = 2) => (Number.isFinite(x) ? +x.toFixed(d) : null);
const mean = (a) => (a.length ? a.reduce((s, x) => s + x, 0) / a.length : NaN);

function load(d) {
  const res = read(d, 'result.json'), tr = read(d, 'track.json'), ev = read(d, 'events.json');
  if (!res || !tr || !Array.isArray(tr.rows)) return { dir: d, error: 'no result.json or track.json here' };
  const C = Object.fromEntries(tr.columns.map((k, i) => [k, i]));
  const air = tr.rows.filter((x) => x[C.mode] === 'air');
  const events = Array.isArray(ev) ? ev : (ev && ev.events) || [];
  if (air.length < 50) return { dir: d, error: `only ${air.length} samples in the air` };
  const t0 = air[0][C.t], t1 = air.at(-1)[C.t], steady = air.filter((x) => x[C.t] >= t0 + 10 && x[C.t] <= t1 - 10);
  const dist = (a, b) => Math.hypot(b[C.x] - a[C.x], b[C.z] - a[C.z]);
  return { dir: d, query: res.query ?? '', verdict: res.verdict ?? null, build: res.build ?? null, beats: events.filter((e) => e.type === 'bird:beat').length, flaps: events.filter((e) => e.type === 'flap').length,
    seconds: r(t1 - t0, 1), metres: r(dist(air[0], air.at(-1)), 0), startY: r(air[0][C.y], 1), airspeed: r(mean(steady.map((x) => x[C.airspeed]))), sink: r(-mean(steady.map((x) => x[C.climb]))), steadyN: steady.length,
    wind: air.map((x) => [r(x[C.t] - t0, 1), x[C.wind]]), windMean: r(mean(air.map((x) => x[C.wind]))) };
}
const A = load(dirs[0]), B = load(dirs[1]);
const L = ['# The Pteranodon\'s glide on two builds', '', `- A: \`${A.dir}\`${A.build ? ` · build ${JSON.stringify(A.build).slice(0, 120)}` : ''}`, `- B: \`${B.dir}\`${B.build ? ` · build ${JSON.stringify(B.build).slice(0, 120)}` : ''}`, ''];
let code = 0, verdict;
const start = (q) => (/birdAt=([^&]+)/.exec(q) ?? [null, null])[1];
if (A.error || B.error) { verdict = `NOT COMPARABLE: ${A.error ? `A: ${A.error}` : ''}${B.error ? ` B: ${B.error}` : ''}`; code = 4; }
else if (start(A.query) !== start(B.query) || !start(A.query)) { verdict = `NOT COMPARABLE: the two were not started the same (A: birdAt=${start(A.query)}; B: birdAt=${start(B.query)})`; code = 4; }
else if (A.beats + A.flaps + B.beats + B.flaps > 0) { verdict = `NOT COMPARABLE: a wingbeat on the bus (A: ${A.beats} beats, ${A.flaps} flaps; B: ${B.beats}, ${B.flaps}): a glide with a flap in it is not one`; code = 4; }
else {
  // the wind each met, second by second, over the time both were in the air
  const n = Math.min(A.wind.length, B.wind.length), diffs = [];
  for (let i = 0; i < n; i++) diffs.push(Math.abs(A.wind[i][1] - B.wind[i][1]));
  const wMean = r(mean(diffs)), wMax = r(Math.max(...diffs));
  L.push('| | A | B | Difference |', '|---|---|---|---|');
  L.push(`| Started at (place, height, heading, speed) | ${start(A.query)} | ${start(B.query)} | the same |`);
  L.push(`| Wingbeats on the bus | ${A.beats} | ${B.beats} | none in either |`);
  L.push(`| Wind met, mean m/s | ${A.windMean} | ${B.windMean} | mean ${wMean}, largest ${wMax} over ${n} samples |`);
  L.push(`| Airspeed in the steady part, m/s | ${A.airspeed} | ${B.airspeed} | ${r(B.airspeed - A.airspeed)} |`);
  L.push(`| Sink in the steady part, m/s | ${A.sink} | ${B.sink} | ${r(B.sink - A.sink)} |`);
  L.push(`| Glide ratio through the air | ${r(A.airspeed / A.sink, 1)} | ${r(B.airspeed / B.sink, 1)} | ${r(B.airspeed / B.sink - A.airspeed / A.sink, 1)} |`);
  L.push(`| Time in the air, s | ${A.seconds} | ${B.seconds} | ${r(((B.seconds - A.seconds) / A.seconds) * 100, 1)} % |`);
  L.push(`| Distance over the ground, m | ${A.metres} | ${B.metres} | ${B.metres - A.metres} |`, '');
  if (wMean > 0.3) { verdict = `NOT COMPARABLE: the wind was not matched (the two met winds ${wMean} m/s apart on average, ${wMax} at the most): a difference in the glide could be the air's`; code = 4; }
  else if (Math.abs(B.airspeed - A.airspeed) <= 0.15 && Math.abs(B.sink - A.sink) <= 0.08 && Math.abs(B.seconds - A.seconds) / A.seconds <= 0.03) verdict = `UNCHANGED: under a matched wind (${wMean} m/s apart on average) the two glides agree: airspeed within ${r(Math.abs(B.airspeed - A.airspeed))} m/s, sink within ${r(Math.abs(B.sink - A.sink))} m/s, time down within ${r((Math.abs(B.seconds - A.seconds) / A.seconds) * 100, 1)} %`;
  else { verdict = `CHANGED: under a matched wind (${wMean} m/s apart on average): airspeed ${A.airspeed} → ${B.airspeed} m/s, sink ${A.sink} → ${B.sink} m/s, time down ${A.seconds} → ${B.seconds} s (the lab's limits: 0.15 m/s, 0.08 m/s, 3 %)`; code = 1; }
}
L.push(`**${verdict}**`, '', '_The limits are the lab\'s proposals. The wind is the game\'s own, read from each animal\'s state; nothing was set by the lab._');
console.log(L.join('\n'));
if (out) { if (existsSync(resolve(out))) { console.error(`glide-compare: ${out} exists and is not written over`); process.exit(3); } writeFileSync(resolve(out), L.join('\n') + '\n', { flag: 'wx' }); }
process.exit(code);
