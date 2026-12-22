// Scripted sequences: the same events and the same telemetry the game publishes, in order and on
// time, so that a move, a sortie or an outing can be heard (the listening page) or rendered and
// measured (render.ts) without the game. They drive the real driver; nothing here makes a sound.
//
// A sequence is a list of timed events and a function from time to the world (the craft in hand
// and its telemetry, the `bird` block, where the listener is). The numbers are the shapes prompt
// 04, 05, 03 and 01 publish (their DECISIONS.md entries), with the lags their own models have:
// power about a second behind the lever, the propeller half a second up and 1.6 s down.

import type { CraftNow } from '../driver';
import type { Listener } from '../graph/placed';

export interface WorldNow { craft: CraftNow | null; blocks: Record<string, Record<string, unknown> | null>; listener: Listener; paused?: boolean }
export type Ev = [number, string, Record<string, unknown>];
export interface Sequence {
  id: string; name: string; seconds: number;
  /** what to listen for, in a sentence or two */
  listen: string;
  events: Ev[];
  world(t: number): WorldNow;
  /** settings this sequence needs switched on to be heard at all */
  needs?: { voiceOn?: boolean; pteranodonVoice?: boolean };
}

const HEAD: Listener = { x: 0, y: 1.6, z: 0, vx: 0, vy: 0, vz: 0, fx: 0, fz: -1, underwater: false, depth: 0 };
const still = (o: Partial<Listener> = {}): Listener => ({ ...HEAD, ...o });
const lerp = (a: number, b: number, x: number): number => a + (b - a) * Math.min(1, Math.max(0, x));
const ramp = (t: number, a: number, b: number): number => Math.min(1, Math.max(0, (t - a) / (b - a)));

// ------------------------------------------------------------------ an aircraft's whole sortie, as telemetry

interface Fly { engine: boolean; starting: boolean; rev: number; power: number; load: number; mode: 'water' | 'air'; kmh: number; planing: number; spray: number; height: number }

/** the sortie's phases, seconds: start 2, catch 4.2, idle to 10, taxi to 20, the take-off run to 34, unstick 34,
 *  climb to 46, cruise to 58, full power to 68, the approach (throttle closed) to 84, alighting 84, run-out to 92, shutdown 94 */
export const SORTIE = { start: 2, on: 4.2, taxi: 10, run: 20, unstick: 34, cruise: 46, full: 58, approach: 68, touch: 84, stop: 94, end: 104 };

/** integrate a sortie at 50 steps a second so that power and propeller lag as prompt 04's do */
function flySortie(top: number): (t: number) => Fly {
  const dt = 0.02, n = Math.ceil(SORTIE.end / dt) + 2;
  const rows: Fly[] = [];
  let power = 0, rev = 0, kmh = 0;
  for (let i = 0; i < n; i++) {
    const t = i * dt, P = SORTIE;
    const engine = t >= P.on && t < P.stop, starting = t >= P.start && t < P.on;
    const lever = !engine ? 0 : t < P.taxi ? 0 : t < P.run ? 0.28 : t < P.cruise ? 1 : t < P.full ? 0.62 : t < P.approach ? 1 : 0;
    power += (lever - power) * (1 - Math.exp(-dt / 0.6));
    const air = t >= P.unstick && t < P.touch;
    // in the air the propeller is helped round by the air (18-flight): a closed throttle at speed still turns it
    const want = starting ? 0.11 : !engine ? 0 : air ? Math.max(0.15 + 0.85 * power, 0.2 + 0.5 * (kmh / top)) : 0.15 + 0.85 * power;
    rev += (want - rev) * (1 - Math.exp(-dt / (want > rev ? 0.5 : 1.6)));
    const vWant = t < P.taxi ? 0 : t < P.run ? 22 : t < P.unstick ? lerp(22, 0.3 * top, ramp(t, P.run, P.unstick)) : t < P.cruise ? 0.55 * top : t < P.full ? 0.75 * top : t < P.approach ? 0.97 * top : t < P.touch ? lerp(0.6 * top, 0.24 * top, ramp(t, P.approach, P.touch)) : t < P.stop - 2 ? lerp(0.22 * top, 8, ramp(t, P.touch, P.stop - 2)) : 0;
    kmh += (vWant - kmh) * (1 - Math.exp(-dt / 1.2));
    const onRun = t >= P.run && t < P.unstick, x = ramp(t, P.run, P.unstick);
    const planing = air ? 0 : onRun ? ramp(x, 0.45, 0.8) : t >= P.touch ? 1 - ramp(t, P.touch, P.touch + 3) : 0;
    // spray as the game gives it (a sortie played in the game, tw-fly-b: 0.9 in the second before she lifted, with the
    // wash at 0.75). The first version let it fall to nothing before unstick, which understated the step these
    // sequences are there to show.
    const spray = air ? 0 : onRun ? 0.9 * ramp(x, 0.08, 0.55) : t >= P.touch ? 0.9 * (1 - ramp(t, P.touch + 1, P.touch + 6)) : t >= P.taxi && engine ? 0.08 : 0;
    const load = !engine ? 0 : air ? (t < P.cruise ? 0.9 : 0.5) * power : Math.min(1, power * 1.05);
    const height = air ? (t < P.cruise ? lerp(0, 120, ramp(t, P.unstick, P.cruise)) : t < P.approach ? 120 : lerp(120, 0, ramp(t, P.approach, P.touch))) : 0;
    rows.push({ engine, starting, rev, power, load, mode: air ? 'air' : 'water', kmh, planing, spray, height });
  }
  return (t) => rows[Math.min(rows.length - 1, Math.max(0, Math.round(t / dt)))];
}

const TOP: Record<string, number> = { m33: 330, s6b: 650, mc72: 700 };
const FULL: Record<string, [number, number]> = { m33: [2200, 2200], s6b: [3200, 1770], mc72: [3300, 1950] };
const NAME: Record<string, string> = { m33: 'Macchi M.33 (Curtiss D-12)', s6b: 'Supermarine S.6B (Rolls-Royce R)', mc72: 'Macchi-Castoldi M.C.72 (Fiat AS.6)' };

function tele(craft: string, f: Fly, view: string): Record<string, unknown> {
  const [eng, prop] = FULL[craft];
  return { mode: f.mode, phase: f.mode === 'air' ? 'free' : f.engine ? 'free' : 'moored', kmh: f.kmh, height: f.height, engine: f.engine, starting: f.starting, power: f.power, rev: f.rev, rpm: Math.round(prop * f.rev), engineRpm: Math.round(eng * f.rev),
    load: f.load, planing: f.planing, spray: f.spray, waterDrag: f.mode === 'water' ? 0.2 + 0.6 * Math.sin(Math.PI * Math.min(1, f.kmh / (0.3 * TOP[craft]))) : 0, air: { kmh: f.kmh, fromDeg: 0, windKmh: 12, windFromDeg: 0 }, view };
}

function sortie(craft: string, view: 'cockpit' | 'chase'): Sequence {
  const fly = flySortie(TOP[craft]), P = SORTIE;
  return {
    id: `sortie-${craft}-${view}`, name: `${NAME[craft]}: a whole sortie, ${view === 'cockpit' ? 'from the cockpit' : 'from outside (the chase camera)'}`, seconds: P.end,
    listen: `Cold at the mooring (water lapping). The start at ${P.start} s and the catch at ${P.on}; ticking over; taxi from ${P.taxi}; the take-off run from ${P.run} (slaps quicken, spray rises, she comes onto the step); AT ${P.unstick} s THE WATER STOPS; climb; cruise from ${P.cruise}; full power from ${P.full}; throttle closed from ${P.approach} (the wind is what is left); the touch at ${P.touch}; run-out; shutdown at ${P.stop}, and the ticking quiet.`,
    events: [
      [0.1, 'craft:board', { craft, kind: 'fly', name: craft }],
      [P.start, 'craft:engine', { craft, state: 'starting' }], [P.on, 'craft:engine', { craft, state: 'on' }],
      [P.taxi, 'fly:castoff', { craft }], [P.unstick, 'craft:takeoff', { craft }],
      [P.touch, 'fly:touch', { craft, kmh: 0.24 * TOP[craft], clean: true, count: 1 }], [P.touch + 0.05, 'craft:alight', { craft, hard: false, kmh: 0.24 * TOP[craft] }],
      [P.stop, 'craft:engine', { craft, state: 'off' }], [P.end - 0.5, 'craft:leave', { craft, kind: 'fly', forced: false }],
    ],
    world(t) {
      const f = fly(t), v = f.kmh / 3.6;
      // she flies north (z falling); the cockpit is aboard. The chase camera is the game's own, as measured in a sortie
      // played in the game (tw-fly-b, 2026-12-20, prompt 18's camera): 17 m behind and 4.6 m above on the water, drawing
      // back to 37 m and 7 m by about 220 km/h. (The first version of this put it 14 m behind throughout, which is why
      // these sequences never showed that the law of distance took 8 dB off the player's own engine in flight.)
      const z = -v * 0.5, pos = { x: 0, y: 1 + f.height, z };
      const back = ramp(f.kmh, 30, 220);
      const l = view === 'cockpit' ? still({ x: 0, y: pos.y + 0.8, z: z + 1.5, vz: -v }) : still({ x: 0, y: pos.y + 4.6 + 2.4 * back, z: z + 17 + 20 * back, vz: -v });
      return { craft: { id: craft, kind: 'fly', t: tele(craft, f, view), pos, vel: { x: 0, y: 0, z: -v } }, blocks: {}, listener: l };
    },
  };
}

/** a fast pass by a still listener: full power, level, 60 m off, from 700 m away to 700 m gone */
function pass(craft: string): Sequence {
  const v = (0.92 * TOP[craft]) / 3.6, half = 700, secs = (2 * half) / v + 2;
  return {
    id: `pass-${craft}`, name: `${NAME[craft]}: a fast pass (${Math.round(0.92 * TOP[craft])} km/h) by a still listener`, seconds: secs,
    listen: `She comes from the left, passes 60 m off and goes. Coming, every line is sharp by ${(100 * (343 / (343 - v) - 1)).toFixed(0)} % at most; going, flat by ${(100 * (1 - 343 / (343 + v))).toFixed(0)} %. The fall in pitch is quickest abeam. She is duller far off (the air) and moves from one ear to the other.`,
    events: [[0.05, 'craft:board', { craft, kind: 'fly', name: craft }], [0.06, 'craft:engine', { craft, state: 'on' }], [secs - 0.3, 'craft:leave', { craft, kind: 'fly', forced: false }]],
    world(t) {
      const x = -half + v * Math.max(0, t - 1);
      const f: Fly = { engine: true, starting: false, rev: 0.98, power: 1, load: 0.5, mode: 'air', kmh: v * 3.6, planing: 0, spray: 0, height: 40 };
      return { craft: { id: craft, kind: 'fly', t: tele(craft, f, 'chase'), pos: { x, y: 40, z: -60 }, vel: { x: v, y: 0, z: 0 } }, blocks: {}, listener: still() };
    },
  };
}

/** the engine alone, swept slowly from tick-over to full speed and back, load following: for the spectrogram */
function sweep(craft: string): Sequence {
  return {
    id: `sweep-${craft}`, name: `${NAME[craft]}: tick-over to full speed and back, in 40 s (outside, 14 m)`, seconds: 44,
    listen: 'The firing line and the blade line climb together with no step where one loop hands over to the next; the exhaust opens with load; coming back down on a closed throttle the bark is gone and the propeller is still there.',
    events: [[0.05, 'craft:board', { craft, kind: 'fly', name: craft }], [0.06, 'craft:engine', { craft, state: 'on' }], [43.5, 'craft:leave', { craft, kind: 'fly', forced: false }]],
    world(t) {
      const up = ramp(t, 2, 22), down = ramp(t, 24, 42);
      const rev = t < 23 ? lerp(0.15, 1.0, up) : lerp(1.0, 0.2, down);
      const power = t < 23 ? up : 0;
      const f: Fly = { engine: true, starting: false, rev, power, load: t < 23 ? 0.2 + 0.7 * up : 0, mode: 'air', kmh: 150, planing: 0, spray: 0, height: 30 };
      return { craft: { id: craft, kind: 'fly', t: tele(craft, f, 'chase'), pos: { x: 0, y: 30, z: -14 }, vel: { x: 0, y: 0, z: -41 } }, blocks: {}, listener: still({ y: 31, vz: -41 }) };
    },
  };
}

// ------------------------------------------------------------------ the dolphin

const breach: Sequence = {
  id: 'breach', name: 'A full breach: rhythm, surge, dive, coil, burst, air, a clean entry; then one that lands flat', seconds: 34,
  listen: 'Kicks on the pulse; a bell run at each tier and a layer of music with it; the squat closes the world in at once; a held fifth when the coil is full; the burst is a rush that rises; near-silence at the top; a neat stitch of water and bubbles below. The second leap lands flat: a slap.',
  events: (() => {
    const e: Ev[] = [[0.2, 'body:calibrated', { calibrations: 1, summary: { kick: { cadence: 65 / 60 } } }]];
    for (let i = 0; i < 20; i++) e.push([1 + i * (60 / 65), 'kick', { rate: 1.08, quality: i % 7 === 6 ? 0.2 : 0.85, count: i + 1 }]);
    e.push([5.6, 'surge:tier', { tier: 1, direction: 'up' }], [11.2, 'surge:tier', { tier: 2, direction: 'up' }], [17.6, 'surge:tier', { tier: 3, direction: 'up' }]);
    e.push([19.6, 'dive:start', { depth: 0.4 }], [20.9, 'coil:full', { depth: 3.2, coil: 1 }], [21.9, 'dive:end', { burst: true, coil: 1 }], [21.9, 'burst', { power: 1.1, tier: 3, coil: 1, reach: 1 }],
      [22.8, 'air:start', { tier: 3, vy: 9, hop: false }], [23.7, 'air:apex', { metres: 5.2, spins: 1 }], [24.6, 'entry', { kind: 'clean', chain: 1 }], [24.7, 'surge:tier', { tier: 2, direction: 'down' }]);
    e.push([26.4, 'dive:start', { depth: 0.4 }], [27.6, 'coil:full', { depth: 3, coil: 1 }], [28.4, 'dive:end', { burst: true, coil: 1 }], [28.4, 'burst', { power: 0.8, tier: 2, coil: 1, reach: 0 }],
      [29.3, 'air:start', { tier: 2, vy: 7, hop: false }], [30.0, 'air:apex', { metres: 3.1, spins: 0 }], [30.8, 'entry', { kind: 'flat', chain: 0 }], [30.9, 'surge:tier', { tier: 0, direction: 'down' }]);
    return e.sort((a, b) => a[0] - b[0]);
  })(),
  world(t) {
    const under = (t > 20.1 && t < 22.75) || (t > 24.65 && t < 25.9) || (t > 26.9 && t < 29.25);
    const depth = under ? (t < 23 ? lerp(0.3, 3.4, ramp(t, 20.1, 21.5)) : t < 26 ? lerp(2.5, 0.2, ramp(t, 24.65, 25.9)) : lerp(0.3, 3, ramp(t, 26.9, 28)) ) : 0;
    return { craft: null, blocks: {}, listener: still({ y: under ? -depth : 1.2, underwater: under, depth }) };
  },
};

const depth: Sequence = {
  id: 'depth', name: 'Surface to depth, and the drowned temple', seconds: 46,
  listen: 'Above: open. The listener goes under at 4 s: the top closes and the world drops. Deeper (to 16 m by 16 s): the weight of water comes in below it. From 20 s the temple is approached (60 m to 4 m): a hollow stillness, placed where it stands. Up again from 38 s: it all opens.',
  events: [[10, 'entry', { kind: 'clean', chain: 0 }], [0.5, 'place:first', { place: 'kelp', name: 'The kelp wall', found: 1, total: 9 }], [30, 'place:first', { place: 'temple', name: 'The drowned temple', found: 2, total: 9 }]],
  world(t) {
    const d = t < 4 ? 0 : t < 16 ? lerp(0.3, 16, ramp(t, 4, 16)) : t < 38 ? 16 : lerp(16, 0, ramp(t, 38, 43));
    const x = t < 20 ? 60 : lerp(60, 4, ramp(t, 20, 34));
    return { craft: null, blocks: {}, listener: still({ x: 120 + x, y: d > 0 ? -d : 1.5, z: 300, underwater: d > 0.05 && t < 43, depth: t < 43 ? d : 0, fx: -1, fz: 0 }) };
  },
};

// ------------------------------------------------------------------ rowing

const powerTen: Sequence = {
  id: 'power-ten', name: 'Rowing: eight strokes building run, then a power ten', seconds: 52,
  listen: 'Each stroke: the catch, water working round the blade through the drive, the release with its two puddles sliding astern, and the counted stroke\'s soft confirmation about 0.4 s later. The hull\'s hiss carries between strokes and rises with the run. Then ten strokes at a higher rate, a note climbing on each, the tenth a chord.',
  events: (() => {
    const e: Ev[] = [[0.1, 'craft:board', { craft: 'scull', kind: 'row', name: 'Scull' }]];
    let t = 1.5;
    for (let i = 0; i < 18; i++) {
      const ten = i >= 8, per = ten ? 2.0 : 2.5, u = ten ? 3.8 + 0.12 * (i - 8) : 2.2 + 0.2 * i;
      e.push([t, 'row:catch', { craft: 'scull' }], [t + 0.62, 'row:release', { craft: 'scull', speed: u }], [t + 1.03, 'stroke', { craft: 'scull', force: ten ? 480 : 340, quality: 0.88, rate: 1 / per, tier: ten ? 3 : Math.min(3, Math.floor(i / 3)), length: 0.92 }]);
      if (i === 3) e.push([t + 1.1, 'row:run', { craft: 'scull', tier: 1 }]);
      if (i === 6) e.push([t + 1.1, 'row:run', { craft: 'scull', tier: 2 }]);
      if (ten) e.push([t + 1.04, 'row:powerten', { craft: 'scull', stroke: i - 7, speed: u }]);
      t += per;
    }
    e.push([t + 2, 'row:run', { craft: 'scull', tier: 1 }], [51.5, 'craft:leave', { craft: 'scull', kind: 'row', forced: false }]);
    return e.sort((a, b) => a[0] - b[0]);
  })(),
  world(t) {
    // wet between each catch and its release; the hull's speed saws up through the drive and runs down between
    let wet = false, u = 0.3, s = 1.5;
    for (let i = 0; i < 18; i++) {
      const ten = i >= 8, per = ten ? 2.0 : 2.5, top = ten ? 3.8 + 0.12 * (i - 8) : 2.2 + 0.2 * i;
      if (t >= s && t < s + per) { wet = t < s + 0.62; u = wet ? lerp(top * 0.8, top, (t - s) / 0.62) : lerp(top, top * 0.8, (t - s - 0.62) / (per - 0.62)); }
      s += per;
    }
    if (t >= s) u = Math.max(0.3, 5.2 * Math.exp(-(t - s) / 6));
    return { craft: { id: 'scull', kind: 'row', t: { u, wet, rowing: true }, pos: { x: 0, y: 0.2, z: 0 }, vel: { x: 0, y: 0, z: -u } }, blocks: {}, listener: still({ y: 1.4, z: 3 }) };
  },
};

// ------------------------------------------------------------------ the two flying animals

const bird = (species: string, o: Record<string, unknown>): Record<string, unknown> => ({ species, craft: species, mode: 'air', on: 'air', x: 0, y: 2, z: 0, airspeed: 0, agl: 0, beating: false, gliding: false, open: 1, camber: 0.2, pitch: 0, load: 1, stalled: false, rising: 0, gust: 0, wind: 2, shelter: 0.2, sun: 0.9, ...o });

const pteranodon: Sequence = {
  id: 'pteranodon', name: 'The Pteranodon: the launch, a climb in rising air, the flare, and the landing', seconds: 62,
  listen: 'On its rock, quiet. The vault at 3 s and six heavy wing strokes; then it soars: only the air over a wing several metres wide, rising and falling with its speed. A gust at 26 s. From 44 s it comes down slow and pitched up: the membrane fills. Feet on rock at 52, the wings folding after. NO VOICE: nobody knows what one sounded like (the game\'s guess is a separate switch, off by default).',
  events: [[0.1, 'craft:board', { craft: 'pteranodon', kind: 'bird', name: 'Pteranodon' }], [0.2, 'bird:rest', { species: 'pteranodon', state: 'standing', on: 'rock' }], [3, 'bird:vault', { species: 'pteranodon', power: 0.9, from: 'rock' }], [3.4, 'bird:takeoff', { species: 'pteranodon', from: 'rock' }],
    ...[3.6, 4.1, 4.6, 5.1, 5.6, 6.1].map((t, i): Ev => [t, 'bird:beat', { species: 'pteranodon', strength: 1 - 0.06 * i, rate: 2, beats: 1, by: 'body' }]),
    [12, 'bird:air', { species: 'pteranodon', kind: 'thermal', rising: 2.6 }], [26, 'bird:gust', { species: 'pteranodon', strength: 4 }], [38, 'bird:air', { species: 'pteranodon', kind: 'none', rising: 0 }],
    [47, 'bird:beat', { species: 'pteranodon', strength: 0.6, rate: 2, beats: 1, by: 'body' }], [48.6, 'bird:beat', { species: 'pteranodon', strength: 0.7, rate: 2, beats: 1, by: 'body' }],
    [52, 'bird:land', { species: 'pteranodon', on: 'ground', clean: true, speed: 2.1 }], [52.3, 'bird:rest', { species: 'pteranodon', state: 'standing', on: 'ground' }], [61.5, 'craft:leave', { craft: 'pteranodon', kind: 'bird', forced: false }]],
  world(t) {
    const flying = t > 3.4 && t < 52;
    const v = !flying ? 0 : t < 8 ? lerp(6, 13, ramp(t, 3.4, 8)) : t < 44 ? 13 + 2.5 * Math.sin(t / 3.1) : lerp(13, 6.5, ramp(t, 44, 52));
    const agl = !flying ? 0 : t < 12 ? lerp(8, 20, ramp(t, 3.4, 12)) : t < 38 ? lerp(20, 95, ramp(t, 12, 38)) : lerp(95, 0.3, ramp(t, 38, 52));
    const pitch = t > 44 && flying ? lerp(0, 0.45, ramp(t, 44, 51)) : 0;
    return { craft: { id: 'pteranodon', kind: 'bird', t: {}, pos: { x: 0, y: 12 + agl, z: 0 }, vel: { x: 0, y: 0, z: -v } }, blocks: { bird: bird('pteranodon', { mode: flying ? 'air' : 'ground', y: 12 + agl, airspeed: v, agl, gliding: flying && t > 7, camber: t > 44 ? lerp(0.2, 0.95, ramp(t, 44, 50)) : 0.2, pitch, rising: t > 12 && t < 38 ? 2.6 : 0 }) }, listener: still({ y: 13 + agl, z: 5, vz: -v }) };
  },
};

const pteroVoice: Sequence = {
  id: 'pteranodon-voice', name: 'SPECULATIVE: the game\'s guess at a Pteranodon\'s voice (off unless switched on)', seconds: 12, needs: { pteranodonVoice: true },
  listen: 'This is not known and is labelled so everywhere. A slow hiss of breath and five dry knocks of a long bill; no call. In the game it is heard only at rest, after twelve seconds of rest, at most once in fifty-five seconds, and then only half the time. Here it is played once so it can be judged.',
  events: [[0.1, 'craft:board', { craft: 'pteranodon', kind: 'bird', name: 'Pteranodon' }], [1.0, '__play', { id: 'ptero.voice', lufs: -28 }], [11.5, 'craft:leave', { craft: 'pteranodon', kind: 'bird', forced: false }]],
  world() { return { craft: { id: 'pteranodon', kind: 'bird', t: {}, pos: { x: 0, y: 12, z: 0 }, vel: { x: 0, y: 0, z: 0 } }, blocks: { bird: bird('pteranodon', { mode: 'ground', on: 'rock' }) }, listener: still({ y: 13, z: 4 }) }; },
};

const butterfly: Sequence = {
  id: 'butterfly', name: 'A butterfly\'s minute in the grass', seconds: 60,
  listen: 'Almost nothing of the butterfly: the place from ten centimetres up (leaves, the day\'s insects), louder low down, fading as it climbs to 9 m at 30 s. A gust at 14 s is the loud thing in its world. From 40 s the camera is a hand\'s width behind it and a faint soft flutter can just be made out, always under the grass. It lands on a flower at 52 s: a stem takes half a gram.',
  events: [[0.1, 'craft:board', { craft: 'butterfly', kind: 'bird', name: 'Butterfly' }], [2, 'bird:takeoff', { species: 'butterfly', from: 'flower', plant: 'hibiscus' }],
    ...Array.from({ length: 24 }, (_, i): Ev => [2.5 + i * 2, 'bird:beat', { species: 'butterfly', strength: 0.8, rate: 9.8, beats: 5, by: 'body' }]),
    [14, 'bird:gust', { species: 'butterfly', strength: 4.5 }], [52, 'bird:land', { species: 'butterfly', on: 'flower', clean: true, speed: 0, plant: 'hibiscus' }], [52.2, 'bird:rest', { species: 'butterfly', state: 'feeding', on: 'flower' }], [59.5, 'craft:leave', { craft: 'butterfly', kind: 'bird', forced: false }]],
  world(t) {
    const flying = t > 2 && t < 52;
    const agl = !flying ? 0.4 : t < 20 ? 0.5 + 0.3 * Math.sin(t) : t < 30 ? lerp(0.6, 9, ramp(t, 20, 30)) : t < 40 ? lerp(9, 0.6, ramp(t, 30, 40)) : 0.5;
    const close = t > 40;
    const gust = t > 14 && t < 17 ? 4.5 * Math.sin(Math.PI * (t - 14) / 3) : 0;
    return { craft: { id: 'butterfly', kind: 'bird', t: {}, pos: { x: 0, y: agl, z: 0 }, vel: { x: 0, y: 0, z: -2 } }, blocks: { bird: bird('butterfly', { mode: flying ? 'air' : 'ground', on: flying ? 'air' : 'flower', y: agl, airspeed: flying ? 2.1 : 0, agl, beating: flying, wind: 1.8 + gust * 0.3, gust, shelter: agl < 1 ? 0.6 : 0.1 }) }, listener: still({ y: agl + 0.05, z: close ? 0.2 : 1.2 }) };
  },
};

// ------------------------------------------------------------------ an outing, in three minutes

const outing: Sequence = {
  id: 'outing', name: 'An outing in three minutes: warm, an event, the peak, the way home, the ending (with narration if it is switched on)', seconds: 190,
  listen: 'The bed alone; kicks; layers come with the surge. An event is offered at 40 s and taken: a pulse goes under it. The peak from 90 s: its bell line. The way home from 130 s: the calmer bed, no pulse. The ending at 165 s slopes down to silence, and the bed returns, lower. With narration switched on, three short lines are spoken (start, peak, home); it is off by default.',
  events: (() => {
    const e: Ev[] = [[0.2, 'body:calibrated', { calibrations: 1, summary: { kick: { cadence: 65 / 60 } } }], [1, 'outing:start', { length: 'swim', mood: 'steady', seed: 7, date: '2026-12-20' }], [1.1, 'outing:segment', { name: 'warm', index: 0 }]];
    const kicks = (a: number, b: number, q = 0.85): void => { for (let t = a; t < b; t += 60 / 65) e.push([t, 'kick', { rate: 1.08, quality: q }]); };
    kicks(6, 38); e.push([14, 'surge:tier', { tier: 1, direction: 'up' }], [26, 'surge:tier', { tier: 2, direction: 'up' }], [39, 'surge:tier', { tier: 0, direction: 'down' }]);
    e.push([40, 'event:offer', { event: 'pod-run', body: 'dolphin' }], [46, 'outing:segment', { name: 'event', index: 2 }], [46.1, 'event:accept', { event: 'pod-run' }]);
    kicks(47, 78); e.push([52, 'surge:tier', { tier: 1, direction: 'up' }], [60, 'surge:tier', { tier: 2, direction: 'up' }], [70, 'surge:tier', { tier: 3, direction: 'up' }]);
    e.push([79, 'event:end', { event: 'pod-run', number: 31, unit: 's', mark: 2 }], [79.1, 'mark:earned', { on: 'pod-run', mark: 2 }], [79.2, 'outing:segment', { name: 'rest', index: 3 }], [80, 'surge:tier', { tier: 1, direction: 'down' }]);
    e.push([90, 'outing:segment', { name: 'event', index: 4 }], [90.1, 'outing:peak', { event: 'breach-line' }], [90.2, 'event:accept', { event: 'breach-line' }]);
    kicks(91, 126); e.push([96, 'surge:tier', { tier: 2, direction: 'up' }], [104, 'surge:tier', { tier: 3, direction: 'up' }]);
    for (const t of [108, 116, 123]) e.push([t, 'dive:start', { depth: 0.4 }], [t + 1.2, 'coil:full', { depth: 3, coil: 1 }], [t + 2, 'dive:end', { burst: true, coil: 1 }], [t + 2, 'burst', { power: 1, tier: 3, coil: 1, reach: 0 }], [t + 2.9, 'air:start', { tier: 3, vy: 9, hop: false }], [t + 3.7, 'air:apex', { metres: 4.6, spins: 0 }], [t + 4.5, 'entry', { kind: 'clean', chain: 1 }]);
    e.push([128, 'event:end', { event: 'breach-line', number: 13.8, unit: 'm', mark: 3 }], [128.1, 'mark:earned', { on: 'breach-line', mark: 3 }], [128.5, 'surge:tier', { tier: 0, direction: 'down' }], [130, 'outing:segment', { name: 'glide', index: 5 }], [130.1, 'outing:glide', { place: 'lighthouse' }]);
    e.push([150, 'place:first', { place: 'lighthouse', name: 'The lighthouse', found: 4, total: 9 }], [165, 'outing:end', { activeSec: 96, playSec: 164, length: 'swim' }], [166, 'tide:kept', { week: '2026-W51', weeks: 3 }]);
    return e.sort((a, b) => a[0] - b[0]);
  })(),
  world(t) {
    const dives = [108, 116, 123].some((d) => t > d + 0.4 && t < d + 2.9);
    return { craft: null, blocks: {}, listener: still({ y: dives ? -3 : 1.2, underwater: dives, depth: dives ? 3 : 0 }), paused: t > 166 && t < 176 };
  },
};

/**
 * An outing with narration on: ALL SIX cues over water and music, each from the event that brings it in the game
 * and at least 25 s after the one before (the game's own gap): the start (1 s), the first offer (30), the swell
 * (58: the surge falls a tier inside the event), the peak (90), a second flat entry (125), the way home (151, in the same instant as the last event's mark, as the game sends them: the line waits for the mark).
 */
const narrated: Sequence = (() => {
  const flats = [117, 121.4];
  return {
    id: 'narrated', name: 'An outing with narration: all six lines over the water and the music', seconds: 186, needs: { voiceOn: true },
    listen: 'Narration is switched on for this sequence. The six lines over the music and the water: "The current is waiting." at 1 s; "There is a line of light ahead." at 30; "The swell is still there, if you want it." at 58, as the surge falls; "The water is with you. Take it." at 90; "The sea laughed. So can you." at 126.1, after a second flat entry; "Home is this way. Let the bay carry you." at 152.3, after the last event\'s mark has rung at 151 (they arrive together in the game; the line waits). Does the music step back for each and come back after? Is a line clear over the kicks and the water? Is the longest (the last) too long for the music to be held under?',
    events: (() => {
      const e: Ev[] = [[0.2, 'body:calibrated', { calibrations: 1, summary: { kick: { cadence: 65 / 60 } } }], [1, 'outing:start', { length: 'swim', mood: 'steady', seed: 7, date: '2026-12-20' }], [1.1, 'outing:segment', { name: 'warm', index: 0 }]];
      const kicks = (a: number, b: number, q = 0.85): void => { for (let t = a; t < b; t += 60 / 65) e.push([t, 'kick', { rate: 1.08, quality: q }]); };
      kicks(5, 28); e.push([12, 'surge:tier', { tier: 1, direction: 'up' }], [22, 'surge:tier', { tier: 2, direction: 'up' }], [29, 'surge:tier', { tier: 0, direction: 'down' }]);
      e.push([30, 'event:offer', { event: 'pod-run', body: 'dolphin' }], [34, 'outing:segment', { name: 'event', index: 2 }], [34.1, 'event:accept', { event: 'pod-run' }]);
      kicks(35, 84); e.push([40, 'surge:tier', { tier: 1, direction: 'up' }], [49, 'surge:tier', { tier: 2, direction: 'up' }], [58, 'surge:tier', { tier: 1, direction: 'down' }], [68, 'surge:tier', { tier: 2, direction: 'up' }]);
      e.push([85, 'event:end', { event: 'pod-run', number: 31, unit: 's', mark: 2 }], [85.1, 'mark:earned', { on: 'pod-run', mark: 2 }], [85.2, 'outing:segment', { name: 'rest', index: 3 }], [86, 'surge:tier', { tier: 1, direction: 'down' }]);
      e.push([90, 'outing:segment', { name: 'event', index: 4 }], [90.1, 'outing:peak', { event: 'breach-line' }], [90.2, 'event:accept', { event: 'breach-line' }]);
      kicks(91, 114); e.push([97, 'surge:tier', { tier: 2, direction: 'up' }]);
      for (const t of flats) e.push([t, 'dive:start', { depth: 0.4 }], [t + 1.2, 'coil:full', { depth: 3, coil: 1 }], [t + 2, 'dive:end', { burst: true, coil: 1 }], [t + 2, 'burst', { power: 0.8, tier: 2, coil: 1, reach: 0 }], [t + 2.8, 'air:start', { tier: 2, vy: 7, hop: false }], [t + 3.3, 'air:apex', { metres: 2.9, spins: 0 }], [t + 3.9, 'entry', { kind: 'flat', chain: 0 }]);
      kicks(127, 150, 0.8);
      // the last event ends, its mark is earned and the way home is announced in the same instant: that is how the game sends them
      e.push([151, 'event:end', { event: 'breach-line', number: 5.8, unit: 'm', mark: 1 }], [151.02, 'mark:earned', { on: 'breach-line', mark: 1 }], [151.03, 'outing:segment', { name: 'glide', index: 5 }], [151.05, 'outing:glide', { place: 'lighthouse' }], [152.5, 'surge:tier', { tier: 0, direction: 'down' }]);
      e.push([170, 'outing:end', { activeSec: 96, playSec: 169, length: 'swim' }], [171, 'tide:kept', { week: '2026-W51', weeks: 3 }]);
      return e.sort((a, b) => a[0] - b[0]);
    })(),
    world(t) {
      const dives = flats.some((d) => t > d + 0.4 && t < d + 2.8);
      return { craft: null, blocks: {}, listener: still({ y: dives ? -3 : 1.2, underwater: dives, depth: dives ? 3 : 0 }), paused: t > 171 && t < 181 };
    },
  };
})();

export const SEQUENCES: Sequence[] = [
  breach, depth, powerTen,
  ...['m33', 's6b', 'mc72'].flatMap((c) => [sortie(c, 'cockpit'), sortie(c, 'chase'), pass(c), sweep(c)]),
  pteranodon, pteroVoice, butterfly, outing, narrated,
];

export const byId = (id: string): Sequence | undefined => SEQUENCES.find((s) => s.id === id);
