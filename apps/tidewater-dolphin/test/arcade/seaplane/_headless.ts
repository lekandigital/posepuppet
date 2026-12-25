// A seaplane sortie without a screen: the same playtest policy the harness runs in the browser
// (tools/playtest/policies/fly-sortie.mjs), moving the same synthetic body, read by the same tracker
// chain (Predictive Pose Continuity + body-input, with the game's standing start), flying the same
// craft logic (src/arcade/craft/seaplane/Sortie.ts) over the bay's own terrain. What is NOT here is
// everything drawn or wired by the engine: the dolphin's swim to the float, the fleet's boarding
// rule (a plain stand-in below), the float's and pier's colliders, waves, the camera.
//
// It exists because a sortie in the browser takes four or five minutes and needs the machine; here
// it takes a second or two, so every player in every aircraft, and ten in a row, can be flown on
// every check. The browser runs remain the evidence that the game does it (docs/arcade/04-seaplanes.md).
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { createBodyInputCore, type BodySignal } from '../../../../../packages/body-input/src/index';
import { PoseContinuity } from '../../../../../packages/pose-runtime/src/continuity';
// @ts-expect-error plain JS module of the playtest harness (read-only use)
import { createPerformer } from '../../../../../tools/playtest/lib/performer.mjs';
import { Sortie, HOME_RADIUS } from '../../../src/arcade/craft/seaplane/Sortie';
import { NO_KEYS } from '../../../src/arcade/craft/seaplane/Pilot';
import { CourseRun, courseForWorld, lapMark, type WorldId } from '../../../src/arcade/events/seaplane/Course';

// ---- the bay: terrain heights every 40 m, as the game reported them (bay-heights.json)
const BAY = JSON.parse(readFileSync(fileURLToPath(new URL('./bay-heights.json', import.meta.url)), 'utf8')) as { min: number; step: number; n: number; h: number[][] };
export function ground(x: number, z: number): number {
  const fx = (x - BAY.min) / BAY.step, fz = (z - BAY.min) / BAY.step;
  if (fx < 0 || fz < 0 || fx >= BAY.n - 1 || fz >= BAY.n - 1) return -60;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j;
  const h = BAY.h;
  return (h[j][i] * (1 - u) + h[j][i + 1] * u) * (1 - v) + (h[j + 1][i] * (1 - u) + h[j + 1][i + 1] * u) * v;
}

// ---- the Moanara Isles (the world of branch bodyarcade-tidewater-archipelago): that world's own heightfield,
// every 40 m over its 8 km domain and every 10 m over the home cove (moanara-heights.json, made by _moanara-grid.mjs)
interface Grid { minX: number; minZ: number; step: number; nx: number; nz: number; h: number[][] }
let MOANARA: { wide: Grid; cove: Grid; commit: string } | null = null;
const moanara = (): { wide: Grid; cove: Grid; commit: string } => (MOANARA ??= JSON.parse(readFileSync(fileURLToPath(new URL('./moanara-heights.json', import.meta.url)), 'utf8')));
const sample = (g: Grid, x: number, z: number): number | null => {
  const fx = (x - g.minX) / g.step, fz = (z - g.minZ) / g.step;
  if (fx < 0 || fz < 0 || fx >= g.nx - 1 || fz >= g.nz - 1) return null;
  const i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, h = g.h;
  return (h[j][i] * (1 - u) + h[j][i + 1] * u) * (1 - v) + (h[j + 1][i] * (1 - u) + h[j + 1][i + 1] * u) * v;
};
export function groundMoanara(x: number, z: number): number {
  const M = moanara();
  return sample(M.cove, x, z) ?? sample(M.wide, x, z) ?? -60;
}
export const groundOf = (world: WorldId): ((x: number, z: number) => number) => (world === 'moanara' ? groundMoanara : ground);
export const moanaraCommit = (): string => moanara().commit;

// ---- the float and the berths, as world/DockSite.js and craft/seaplane/module.ts lay them out
const FLOAT = { z: -1.5734375, halfW: 1.25, xWest: 14, xEast: 53.45 };
const WEST = -Math.PI / 2;
export const BERTHS: Record<string, { x: number; z: number; psi: number; boardSide: number }> = {
  m33: { x: 44, z: FLOAT.z + FLOAT.halfW + 3.7, psi: WEST, boardSide: -3.17 },
  mc72: { x: 32.5, z: FLOAT.z + FLOAT.halfW + 2.3, psi: WEST, boardSide: -1.79 },
  s6b: { x: 21, z: FLOAT.z + FLOAT.halfW + 2.1, psi: WEST, boardSide: -1.58 },
};
const SPEC: Record<string, { draft: number; ride: number }> = { m33: { draft: 0.45, ride: 0.45 * 0.85 }, s6b: { draft: 0.5, ride: 0.5 * 0.85 }, mc72: { draft: 0.52, ride: 0.52 * 0.85 } };

export interface Policy {
  name: string;
  goal: Record<string, unknown>;
  policy(s: unknown, t: number, mem: Record<string, unknown>, goal: unknown): { pose?: Record<string, number>; kick?: unknown; dropout?: boolean; note?: string; done?: boolean; tag?: string } | undefined;
  score?(o: { mem: Record<string, unknown>; samples: { s: unknown }[] }): Record<string, unknown>;
}

export interface RunOpts {
  plane: string;
  persona: 'regular' | 'newcomer' | 'erratic';
  assist?: 'full' | 'standard' | 'expert';
  seed?: number;
  laps?: number;
  /** the throttle notch flown on the course (default: the policy's own choice) */
  lapNotch?: number;
  /** wind: the way the air is moving (default: the bay's own breeze as the craft's wind read-out showed it in the
   *  browser on 2026-12-08: 7 m/s off the land, 2 m/s on the nose lying bows west and 6 to 7 on the tail heading south) */
  wind?: { x: number; z: number };
  /** which world's terrain and course (default: the original island) */
  world?: WorldId;
  /** the longest the run may last, seconds of game time */
  seconds?: number;
  reactionMs?: number;
  /** called every step with the game's state as the policy sees it (for a trace) */
  watch?(t: number, state: Sampled, tag: string): void;
}

export interface Sampled { x: number; y: number; z: number; yaw: number; pitch: number; steer: number; body: { source: string; calibrated: boolean }; arcade: Record<string, unknown> }
export interface RunResult { score: Record<string, unknown>; notes: { t: number; note: string }[]; mem: Record<string, unknown>; seconds: number; events: string[]; sortie: Sortie; lost: number; wallMs: number }

/** Fly one sortie. */
/** the page's state().flight, as far as a policy reads it, for a sortie that has been given a flyer (18's Flyer: read by its shape, so this file imports nothing of the flight layer) */
function flightBlock(sortie: Sortie): Record<string, unknown> | undefined {
  const f = (sortie as unknown as { flyer: null | { rigid?: boolean; skimOn?: boolean; clear?: number; skim?: { touching: boolean; load: number; depth: number; clearance: number; contacts: number; hit: number; peak: number; crash: string }; damage?: { airframe: number } } }).flyer;
  if (!f || !f.skim) return undefined;
  const K = f.skim;
  return { rigid: !!f.rigid, skim: { on: !!f.skimOn, touching: !!f.rigid && K.touching, load: K.load, depth: K.depth, clearance: f.rigid ? K.clearance : 99, contacts: K.contacts, hit: K.hit, peak: K.peak, crash: K.crash, clear: f.clear ?? 1 }, damage: { airframe: f.damage ? f.damage.airframe : 0 } };
}

export function flySortie(pol: Policy, o: RunOpts): RunResult {
  const wall = Date.now();
  const persona = o.persona, assist = o.assist ?? (persona === 'regular' ? 'standard' : 'full');
  const goal = { ...pol.goal, plane: o.plane, persona, assist, seed: o.seed ?? 1, laps: o.laps ?? 0, climbTo: o.plane === 'm33' ? 80 : 120, outM: o.plane === 'm33' ? 1500 : 3000, ...(o.lapNotch ? { lapNotch: o.lapNotch } : {}) };
  const wind = o.wind ?? { x: 2, z: 6.7 };
  const berth = BERTHS[o.plane];
  const sortie = new Sortie(o.plane, berth, SPEC[o.plane]);
  sortie.assist = assist;
  const world = o.world ?? 'legacy', theCourse = courseForWorld(world), ground = groundOf(world);
  const course = new CourseRun(theCourse);
  const laps = { best: null as number | null, last: null as null | { seconds: number; clean: boolean; best: boolean; mark: number }, against: false };

  // ---- the tracker chain, as the game's body layer runs it for injected frames (body/BodyLayer.ts)
  const perf = createPerformer({ seed: (o.seed ?? 1) * 7 + 3 });
  const core = createBodyInputCore();
  core.setConfig({ events: { recenter: { armsOutMin: 2 } } });
  const cont = new PoseContinuity(); cont.enabled = true;
  const B = { phase: 'finding' as 'finding' | 'standing' | 'ready' | 'lost', calibrated: false, confidentMs: 0, standMs: 0, lostMs: 0, lastTs: -1, want: false, lost: 0 };
  let signal: BodySignal | null = null;
  const inject = (frame: { tsMs: number; world: { x: number; y: number; z: number }[] | null; norm: unknown }): void => {
    const c = cont.apply(frame.world as never, frame.norm as never, frame.tsMs);
    const tracking: Record<string, string> = {};
    for (const s of cont.states()) tracking[s.name] = s.state.toLowerCase();
    const sig = core.push({ tsMs: frame.tsMs, world: c ? c.world : null, norm: c ? c.norm : null, tracking: tracking as never });
    const dt = B.lastTs < 0 ? 33 : Math.min(Math.max(sig.ts - B.lastTs, 0), 250);
    B.lastTs = sig.ts;
    const seen = sig.confidence >= 0.6;
    signal = null;
    if (B.phase === 'finding' || B.phase === 'lost') {
      B.confidentMs = seen ? B.confidentMs + dt : 0;
      if (B.confidentMs >= 400) { B.standMs = 0; B.phase = 'standing'; }
    } else if (B.phase === 'standing') {
      if (!seen) { B.standMs = 0; B.confidentMs = 0; B.phase = 'finding'; }
      else {
        // upright: the torso's own tilt, from the landmarks (shoulders over hips), as the body layer measures it
        const w = c ? c.world : null;
        let up = false;
        if (w && w.length >= 25) {
          const sx = (w[11].x + w[12].x) / 2, sy = (w[11].y + w[12].y) / 2, sz = (w[11].z + w[12].z) / 2;
          const hx = (w[23].x + w[24].x) / 2, hy = (w[23].y + w[24].y) / 2, hz = (w[23].z + w[24].z) / 2;
          const rise = hy - sy;
          up = rise > 0.05 && Math.abs(Math.atan2(sx - hx, rise)) * 57.2958 <= 5 && Math.abs(Math.atan2(sz - hz, rise)) * 57.2958 <= 16;
        }
        B.standMs = up ? B.standMs + dt : Math.max(0, B.standMs - 2 * dt);
        if (B.standMs >= 1400) B.want = true;
      }
      if (B.want && core.recenter()) { B.want = false; B.calibrated = true; B.lostMs = 0; B.phase = 'ready'; }
    } else {
      B.lostMs = seen ? 0 : B.lostMs + dt;
      if (B.lostMs >= 2500) { B.calibrated = false; B.confidentMs = 0; B.phase = 'lost'; B.lost++; }
      else signal = JSON.parse(JSON.stringify(sig)) as BodySignal;
    }
  };

  // ---- the fleet, as far as a sortie needs it: boarding and stepping off by raising both arms
  const F = { active: false, nearT: 0, armsT: 0, armed: true, source: 'body' as 'body' | 'keyboard', events: [] as string[] };
  const armsUp = (): boolean => !!signal && signal.axes.armsRaised > 0.7 && signal.confidence > 0.5;
  const nearFloat = (): boolean => {
    const s = sortie.s;
    return Math.hypot(s.x - berth.x, s.z - berth.z) < HOME_RADIUS || (Math.abs(s.z - FLOAT.z) < 9 && s.x > FLOAT.xWest - 6 && s.x < FLOAT.xEast + 3);
  };
  const prompt = (): { key: string; text: string } | null => {
    if (!F.active) return B.calibrated && F.nearT > 0 ? { key: '↵', text: `Board the ${sortie.a.name} · Enter, or raise both arms` } : null;
    const can = sortie.canLeave(), near = nearFloat(), hint = sortie.hint(F.source);
    if (near && can.ok) return hint ? { key: hint.key, text: `${hint.text} · Enter to step off` } : { key: '↵', text: 'Make fast and step off · Enter, or raise both arms' };
    if (hint) return hint;
    if (near && can.why) return { key: '…', text: can.why };
    return null;
  };

  // ---- what the policy sees (the harness's sampler: games/tidewater.mjs)
  const sample = (): Sampled => {
    const s = sortie.s, st = course.state;
    return {
      x: berth.x, y: -1, z: berth.z + 3, yaw: 0, pitch: 0, steer: 1,
      body: { source: 'inject', calibrated: B.calibrated },
      arcade: {
        mode: F.active ? 'arcade' : 'dolphin', near: !F.active && F.nearT > 0 ? o.plane : null, berths: BERTHS, prompt: prompt(),
        craft: F.active ? { id: o.plane, x: s.x, y: s.y, z: s.z, psi: s.chi, speed: sortie.speed, status: sortie.status(), source: F.source, ...sortie.telemetry() } : null,
        // (when a test has set a flyer of the flight layer on the sortie: the part of the page's `flight` block a policy reads)
        flight: flightBlock(sortie),
        flyCourse: { course: theCourse.id, lengthM: theCourse.lengthM, pylons: theCourse.pylons.map((p) => [p.x, p.z]), centre: [theCourse.centre.x, theCourse.centre.z], line: [theCourse.line.a.x, theCourse.line.a.z, theCourse.line.b.x, theCourse.line.b.z], running: st.running, t: st.t, next: st.next, cuts: st.cuts, laps: st.laps, last: laps.last, ghost: laps.against && st.running, best: laps.best },
        session: { activeSec: 0, distanceM: { fly: sortie.s.distance } },
      },
    };
  };

  const input = { body: null as null | { leanX: number; leanY: number; crouch: number; armsOut: number; armsRaised: number; seated: boolean }, keys: NO_KEYS, wind, waterH: 0, ground };
  const mem: Record<string, unknown> = {}, notes: { t: number; note: string }[] = [], seen: { t: number; s: Sampled }[] = [];
  const reaction = o.reactionMs ?? 220, stepMs = 1000 / 30, maxS = o.seconds ?? 700;
  let t = 0, doneAt = -1, last: Sampled = sample();
  while (t < maxS * 1000 && (doneAt < 0 || t < doneAt + 2500)) {
    // the player: sees the game a reaction time late, and moves a rate-limited body (tools/playtest/src/player.ts)
    last = sample();
    seen.push({ t, s: last });
    while (seen.length > 2 && seen[1].t <= t - reaction) seen.shift();
    const cmd = pol.policy(seen[0].s, t / 1000, mem, goal) ?? {};
    if (cmd.note && (!notes.length || notes[notes.length - 1].note !== cmd.note)) notes.push({ t: Math.round(t / 100) / 10, note: cmd.note });
    if (cmd.done && doneAt < 0) doneAt = t;
    if (o.watch) o.watch(t / 1000, last, cmd.tag ?? '');
    const { frame } = perf.step(stepMs / 1000, cmd);
    frame.tsMs = Math.round(t);
    inject(frame);
    const sig = signal as BodySignal | null;
    input.body = sig ? { leanX: sig.axes.leanX, leanY: sig.axes.leanY, crouch: sig.axes.crouch, armsOut: sig.axes.armsOut, armsRaised: sig.axes.armsRaised, seated: !!sig.seated } : null;
    // the game: two frames of 1/60 s to each step of the player
    for (let k = 0; k < 2; k++) {
      const dt = 1 / 60;
      const out = sortie.step(dt, input, F.active);
      for (const e of out.events) F.events.push(e.what);
      if (F.active) {
        F.source = sortie.pilot.source;
        const s = sortie.s;
        const fly = s.mode === 'air';
        sortie.racing = course.state.running;
        for (const e of course.update(dt, s, fly, sortie.wreck <= 0)) {
          if (e.type === 'start') laps.against = laps.best !== null;
          else if (e.type === 'lap') {
            const best = e.clean && (laps.best === null || e.seconds < laps.best);
            if (best) laps.best = e.seconds;
            laps.last = { seconds: e.seconds, clean: e.clean, best, mark: lapMark(o.plane, e.seconds, e.clean, theCourse) };
          }
        }
        // stepping off: both arms up, held, once they have come down since boarding, near the float and stopped
        const up = armsUp();
        if (!up && signal && signal.axes.armsRaised < 0.3) F.armed = true;
        F.armsT = up && F.armed ? F.armsT + dt : 0;
        if (F.armsT >= 0.8 && nearFloat() && sortie.canLeave().ok) { sortie.leave(); sortie.moor(); F.active = false; F.armsT = 0; course.reset(); }
      } else if (B.calibrated) {
        // the dolphin is taken as having swum up to her (the swim is the browser run's to show)
        F.nearT += dt;
        F.armsT = armsUp() && F.nearT > 1 ? F.armsT + dt : 0;
        if (F.armsT >= 0.8 && doneAt < 0 && !(mem.stage === 'ashore' || mem.stage === 'leave')) { sortie.moor(); sortie.enter(); F.active = true; F.armed = false; F.armsT = 0; }
      }
    }
    t += stepMs;
  }
  last = sample();
  const score = pol.score ? pol.score.call({ ...pol, goal }, { mem, samples: [{ s: last }] }) : {};
  return { score, notes, mem, seconds: t / 1000, events: F.events, sortie, lost: B.lost, wallMs: Date.now() - wall };
}
