#!/usr/bin/env node
// Rebuild a run's contact sheet from its video.mp4 at even intervals, each frame labelled with what the
// game was doing at that moment (from samples.json via the adapter's `caption`, else turn / speed).
// Used automatically for single-segment runs (real footage), and by hand for older runs:
//   node tools/playtest/lib/resheet.mjs <runDir> [--n=12]

import { readFileSync, mkdirSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { execFileSync } from 'node:child_process';
import { contactSheet } from './report.mjs';
import { PT } from './bundle.mjs';

export async function resheet(runDir, n = 12) {
  const run = JSON.parse(readFileSync(resolve(runDir, 'run.json'), 'utf8'));
  const dump = JSON.parse(readFileSync(resolve(runDir, 'samples.json'), 'utf8'));
  const video = resolve(runDir, 'video.mp4');
  if (!existsSync(video)) return null;
  const adapter = (await import(resolve(PT, 'games', `${run.game.id}.mjs`))).default;
  const S = dump.samples.filter((x) => x.s);
  const dur = Number(execFileSync('ffprobe', ['-v', 'error', '-show_entries', 'format=duration', '-of', 'csv=p=0', video]).toString().trim());
  const t0Video = run.videoStartMs ?? 0; // run-clock ms of the video's first frame
  // (09, 2026-12-20: nothing is removed or written over: the frames go into a folder of their own and stay, and the
  // sheet gets a name no earlier sheet has)
  let k = 1; while (existsSync(resolve(runDir, `resheet-${k}`))) k++;
  const tmp = resolve(runDir, `resheet-${k}`);
  mkdirSync(tmp, { recursive: true });
  const frames = [];
  const items = [];
  for (let k = 0; k < n; k++) {
    const tv = ((k + 0.5) / n) * dur;
    const file = resolve(tmp, `${String(k).padStart(3, '0')}.jpg`);
    execFileSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-i', video, '-ss', tv.toFixed(2), '-frames:v', '1', '-q:v', '3', file]);
    const t = t0Video + tv * 1000;
    let best = S[0];
    for (const x of S) if (Math.abs(x.t - t) < Math.abs(best.t - t)) best = x;
    const cap = adapter.caption ? adapter.caption(best.s) : defaultCaption(best.s, adapter);
    frames.push({ file, t });
    items.push({ t, label: cap });
  }
  return contactSheet(runDir, frames, items, `contact-resheet-${k}.jpg`);
}

function defaultCaption(s, adapter) {
  const ch = adapter.channels ?? {};
  const parts = [];
  if (ch.turnRateDeg) parts.push(`turn ${Math.round(ch.turnRateDeg(s) * (ch.rightSign ?? 1))}°/s`);
  if (ch.speed) parts.push(`speed ${Number(ch.speed(s)).toFixed(2)}`);
  if (ch.tracking) parts.push(String(ch.tracking(s)));
  return parts.join(' · ');
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const dir = process.argv[2];
  const n = Number((process.argv.find((a) => a.startsWith('--n=')) ?? '--n=12').slice(4));
  console.log(await resheet(resolve(dir), n));
}
