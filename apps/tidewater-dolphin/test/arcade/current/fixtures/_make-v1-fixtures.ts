// Makes the version 1 progress documents that the migration tests read (progress-v1-*.json).
//
// The documents are written BY THE VERSION 1 CODE ITSELF: Progress.ts, Session.ts and the kernel's
// clock.ts as they stand at the tag game-keel-v1, driven here the way the game drove them (a
// session per visit, body signals, places, breaches, timed passages, the ending's two taps, another
// owner's section). Each file is exactly the string version 1 put in localStorage under
// bodyarcade.tidewater.progress.v1, byte for byte (no trailing newline).
//
//   H=/private/tmp/h1-v1 && mkdir -p $H/core $H/kernel
//   for f in core/Progress.ts core/Session.ts kernel/clock.ts; do
//     git show game-keel-v1:apps/tidewater-dolphin/src/arcade/$f > $H/$f; done
//   npx tsx test/arcade/current/fixtures/_make-v1-fixtures.ts $H
//
// (The name starts with an underscore so that the test runner does not take it for a test.)
// Nothing here is random: the same sources give the same files.

import { writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const src = process.argv[2];
if (!src) { console.error('usage: _make-v1-fixtures.ts <dir holding core/Progress.ts, core/Session.ts, kernel/clock.ts from game-keel-v1>'); process.exit(2); }
const HERE = dirname(fileURLToPath(import.meta.url));
const V1_KEY = 'bodyarcade.tidewater.progress.v1';

/* eslint-disable @typescript-eslint/no-explicit-any */
const { Progress } = (await import(pathToFileURL(resolve(src, 'core/Progress.ts')).href)) as any;
const { Session } = (await import(pathToFileURL(resolve(src, 'core/Session.ts')).href)) as any;

const r1 = (v: number): number => Math.round(v * 10) / 10;
const r2 = (v: number): number => Math.round(v * 100) / 100;

/** a passage path as version 1 kept it: [t, x, y, z, …] every quarter second, t to 0.01 and metres to 0.1 */
function path(from: [number, number, number], to: [number, number, number], seconds: number, wiggle: number): number[] {
  const out: number[] = [];
  for (let t = 0; t <= seconds + 1e-9; t += 0.25) {
    const k = t / seconds;
    const side = Math.sin(k * Math.PI * 3) * wiggle;
    out.push(r2(t), r1(from[0] + (to[0] - from[0]) * k + side), r1(from[1] + (to[1] - from[1]) * k + Math.sin(k * Math.PI) * 1.5), r1(from[2] + (to[2] - from[2]) * k - side * 0.4));
  }
  return out;
}

interface Visit {
  /** seconds in the world, and how many of them the body was kicking (rowing when kind is 'row') */
  seconds: number;
  activeSeconds: number;
  kind?: 'swim' | 'row';
  places?: string[];
  breaches?: number[];
  passages?: { key: string; seconds: number; name: string; from: [number, number, number]; to: [number, number, number]; wiggle: number }[];
  /** the two taps, when the player answered them */
  taps?: [number, number];
}

/** one visit, as the game ran it at the tag: a Session per visit, fed frames and body signals, closed by Finish */
function visit(p: any, now: Date, v: Visit, x0: number): void {
  const s = new Session(p, now);
  const kind = v.kind ?? 'swim';
  let count = 0, ts = now.getTime();
  s.onSignal({ ts, swim: { count: 0 }, stroke: { count: 0 }, gait: { count: 0 } });
  const frames = Math.round(v.seconds * 60), activeFrames = Math.round(v.activeSeconds * 60);
  for (let i = 0; i < frames; i++) {
    // a kick (or a stroke) every 0.8 s while the body is working
    if (i < activeFrames && i % 48 === 0) {
      count++;
      ts += 800;
      s.onSignal(kind === 'row' ? { ts, swim: { count: 0 }, stroke: { count }, gait: { count: 0 } } : { ts, swim: { count }, stroke: { count: 0 }, gait: { count: 0 } });
    }
    s.update(1 / 60, { kind, x: x0 + i * 0.06, y: kind === 'row' ? 0 : -2, z: 60 + Math.sin(i / 400) * 20, speed: i < activeFrames ? 3.6 : 1.2 });
  }
  for (const id of v.places ?? []) s.place(id);
  for (const h of v.breaches ?? []) s.breach(h);
  for (const g of v.passages ?? []) s.passage(g.key, g.seconds, path(g.from, g.to, g.seconds, g.wiggle), g.name);
  // Finish: the session is folded into the record (core/module.ts at the tag calls finish() with no
  // taps, then progress.feeling() and save() when the player answers them and presses Done)
  s.finish();
  if (v.taps) { p.feeling(v.taps[0], v.taps[1]); p.save(); }
}

function make(name: string, build: (p: any, at: (d: Date) => void) => void): void {
  const m = new Map<string, string>();
  const store = { getItem: (k: string) => m.get(k) ?? null, setItem: (k: string, val: string) => void m.set(k, val) };
  let now = new Date(2026, 8, 28, 9, 0, 0);
  const p = new Progress(store, () => now);
  build(p, (d) => { now = d; });
  p.save();
  const raw = m.get(V1_KEY);
  if (!raw) throw new Error('version 1 wrote nothing');
  writeFileSync(join(HERE, `${name}.json`), raw);
  const j = JSON.parse(raw);
  console.log(`${name}.json · ${raw.length} bytes · v ${j.v} · weeks ${Object.keys(j.weeks).join(' ')} · sessions ${j.totals.sessions} · places ${Object.keys(j.places).length} · passages ${Object.keys(j.records.passages).length}`);
}

const WRECK: [number, number, number] = [56, -11.3, 114], TEMPLE: [number, number, number] = [4.5, -16.5, 156], PIER: [number, number, number] = [64.5, 0, 36.5];

// ---- 1. a first week: two short visits, three places, a first breach, one answer to the two taps
make('progress-v1-first-week', (p, at) => {
  let now = new Date(2026, 11, 1, 18, 30); at(now); // Tuesday 1 December 2026 (2026-W49)
  visit(p, now, { seconds: 260, activeSeconds: 150, places: ['pier', 'wreck'], breaches: [0.8, 1.4], taps: [4, 2] }, 0);
  now = new Date(2026, 11, 3, 8, 10); at(now);
  visit(p, now, { seconds: 300, activeSeconds: 190, places: ['wreck', 'kelp'], breaches: [1.1] }, 40);
});

// ---- 2. ten weeks of play with gaps: kept W40 W41, a quiet W42 (played, but under five minutes),
// kept W43 W44, nothing at all in W45 and W46, kept W47 W48. Passages with their ghost paths (one
// beaten later by a better run), rowing, every place, records, feelings, two owners' sections.
make('progress-v1-rich', (p, at) => {
  const day = (m: number, d: number, h = 18): Date => { const x = new Date(2026, m, d, h, 15); at(x); return x; };
  // W40
  visit(p, day(8, 28), { seconds: 420, activeSeconds: 200, places: ['pier', 'wreck'], breaches: [0.9], taps: [3, 3] }, 0);
  visit(p, day(8, 30), { seconds: 400, activeSeconds: 210, places: ['kelp', 'temple'], breaches: [1.6, 1.2], passages: [{ key: 'swim:wreck-temple', seconds: 46.2, name: 'The colonnade run', from: WRECK, to: TEMPLE, wiggle: 4 }], taps: [4, 3] }, 30);
  // W41
  visit(p, day(9, 6), { seconds: 640, activeSeconds: 410, places: ['head', 'pier'], breaches: [2.1], passages: [{ key: 'swim:pier-wreck', seconds: 31.5, name: 'Out to the wall', from: PIER, to: WRECK, wiggle: 2 }], taps: [4, 2] }, 60);
  // W42: a short look around, well under five active minutes (the week is not kept)
  visit(p, day(9, 14), { seconds: 180, activeSeconds: 95, places: ['village'] }, 90);
  // W43
  visit(p, day(9, 20), { seconds: 700, activeSeconds: 470, places: ['wreck', 'temple', 'whale'], breaches: [2.6], passages: [{ key: 'swim:wreck-temple', seconds: 41.3, name: 'The colonnade run', from: WRECK, to: TEMPLE, wiggle: 1.5 }], taps: [5, 3] }, 120);
  // W44: a row, and a swim
  visit(p, day(9, 27), { seconds: 500, activeSeconds: 330, kind: 'row', places: ['pier'], passages: [{ key: 'row:pier-wreck', seconds: 58.8, name: 'Out to the wall', from: PIER, to: WRECK, wiggle: 3 }], taps: [4, 4] }, 150);
  visit(p, day(9, 29), { seconds: 380, activeSeconds: 240, places: ['lighthouse'], breaches: [1.9], passages: [{ key: 'swim:wreck-temple', seconds: 44.0, name: 'The colonnade run', from: WRECK, to: TEMPLE, wiggle: 3 }] }, 180);
  // W45, W46: away
  // W47
  visit(p, day(10, 17), { seconds: 520, activeSeconds: 320, places: ['wreck'], breaches: [1.4], taps: [2, 5] }, 210);
  // W48
  visit(p, day(10, 24), { seconds: 610, activeSeconds: 400, places: ['temple', 'head'], breaches: [3.1], passages: [{ key: 'swim:temple-pier', seconds: 37.9, name: 'Home to the pier', from: TEMPLE, to: PIER, wiggle: 2 }], taps: [5, 2] }, 240);
  // the Breach side game's best (play/breach.module.ts writes records.breachGameM and saves)
  p.data.records.breachGameM = 2.8;
  // two other owners' corners of the document
  const row = p.section('row', { crossings: 0, bestRunM: 0 });
  row.data.crossings = 3; row.data.bestRunM = 14.5; row.save();
  const ui = p.section('ui', { seenHelp: false, theme: 'dark' });
  ui.data.seenHelp = true; ui.save();
});
