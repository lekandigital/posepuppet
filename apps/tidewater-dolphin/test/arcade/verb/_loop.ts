// The verb played offline, end to end, with no browser and no renderer (prompt 01 The Verb).
//
//   a synthetic body (the playtest harness's performer, rate-limited like a person)
//     → the game's own BodyLayer: Predictive Pose Continuity, the body-input core with the legs
//       detector, the standing start
//     → the dolphin's own controls (createSwimControls, body intent) → the swim simulation (120 Hz)
//     → the verb's state machine, calibration and sea trial → the launch, the air, the entry
//     → the chase rig and the breach shot (the real CameraRig on the engine's CPU camera)
//
// It is driven by the SAME policies the browser harness uses (tools/playtest/policies/verb-*.mjs),
// which see the game 220 ms late and may only move the body. What is not here: the page, Tidewater's
// renderer, the frame rate, the interface, sound. The glue below mirrors src/arcade/verb/module.ts
// (which cannot be imported outside the page); if the two ever disagree, the game is right and this
// file is to be brought back in line.
//
// Time is a counter, not the wall clock: a run is byte-for-byte repeatable and takes about a second.
// This is why it exists: on 2026-12-06 four agents shared the machine and nothing measured in the
// browser was a usable number; and on 2026-12-08 the disk was too full to run the game at all.

// CPU-only stubs for the vendored engine (as test/unit.ts)
(globalThis as unknown as { GPUBufferUsage: unknown }).GPUBufferUsage = { STORAGE: 1, COPY_DST: 2, COPY_SRC: 4, VERTEX: 8, INDEX: 16, INDIRECT: 32, UNIFORM: 64 };

import type { BodySignal } from '@bodyarcade/body-input';
import { BodyLayer } from '../../../src/arcade/body/BodyLayer';
import { SwimSim, SIM, VERB_SIM, type SwimIntent, type DeepWorld, type SimState } from '../../../src/dolphin/sim';
import { CameraRig } from '../../../src/dolphin/cameraRig';
import { createSwimControls, DEEP_POINT, type ControlsWindow } from '../../../src/input/swimControls';
import { PerspectiveCamera, Vector3 } from '../../../vendor/tidewater/src/engine/index.js';
import { VerbCore, type Leap, type VerbSignal, type VerbSimView } from '../../../src/arcade/verb/core';
import { Adapter, FramingWatch, SeaTrial, calibrationSummary, defaultCalibration, legsConfigFor, thresholdsFor, type Calibration } from '../../../src/arcade/verb/calibration';
import { LEGS, VERB, type AssistMode, type Framing } from '../../../src/arcade/verb/tuning';
// @ts-expect-error plain JS module shared with the playtest harness
import * as PERFORMER from '../../../../../tools/playtest/lib/performer.mjs';
const createPerformer = (PERFORMER as { createPerformer: (o?: unknown) => { step(dt: number, cmd: unknown): unknown } }).createPerformer;

// ---------------------------------------------------------------- a clock that is a counter
let nowMs = 0;
(globalThis.performance as unknown as { now: () => number }).now = () => nowMs;

const ENVELOPE = 'bodyarcade.body-input.v1';
/** the page's frame: sixty a second unless a run asks for another cadence (playOffline's `fps`: a loaded machine draws thirty) */
let FRAME = 1 / 60;
type Listener = (e: unknown) => void;
function fakeWindow() {
  const ls = new Map<string, Set<Listener>>();
  return {
    navigator: { getGamepads: () => [] as (Gamepad | null)[] },
    addEventListener(type: string, cb: Listener) { if (!ls.has(type)) ls.set(type, new Set()); ls.get(type)!.add(cb); },
    removeEventListener(type: string, cb: Listener) { ls.get(type)?.delete(cb); },
    dispatch(type: string, e: Record<string, unknown> = {}) { for (const cb of [...(ls.get(type) ?? [])]) cb(e); },
  };
}

export interface Policy {
  name: string;
  seconds?: number;
  flags?: string;
  performer?: Record<string, unknown>;
  policy(s: unknown, t: number, mem: Record<string, unknown>): Record<string, unknown> | undefined;
  score?(o: { mem: Record<string, unknown>; samples: { t: number; s: Sample }[] }): Record<string, unknown>;
}
export interface BusEvent { seq: number; type: string; t: number; ms: number; data: Record<string, unknown> }
export interface Sample {
  x: number; y: number; z: number; yaw: number; pitch: number; roll: number; speed: number; phase: 'swim' | 'air';
  depthHere: number; wl: number; steer: number; body: { calibrated: boolean; phase: string };
  arcade: { verb: Record<string, unknown>; bus: BusEvent[]; deep?: Record<string, unknown> };
}
/** A real world to play in instead of the flat-bottomed sea (Tidewater 19): the dolphin's own sampler, and
 *  optionally the world with depth, the obstacle correction, and where to start. */
export interface OfflineWorld {
  sampler: { inWater(x: number, z: number): boolean; shoreDistance(x: number, z: number): number; depthAt(x: number, z: number): number; containmentBand?: number; terrainHeight?(x: number, z: number): number };
  deep?: DeepWorld;
  obstacles?: { correct(px: number, py: number, pz: number, s: SimState): boolean };
  start?: { x: number; y: number; z: number; yaw: number; speed?: number };
  /** more state blocks for the policy's sample (s.arcade.<name>), as the page's registry would give them */
  state?: () => Record<string, unknown>;
  /** the chase camera's collision (the default answers "nothing in the way") */
  camera?: { resolve(from: Vector3, to: Vector3): { pos: Vector3; obstructed: boolean }; clampPoint(p: Vector3): Vector3; losClear(a: Vector3, b: Vector3): boolean };
  /** more for the sample's `deep` block (the camera's numbers) */
  deepExtra?: () => Record<string, unknown>;
  /** called once a frame after the camera has moved (the camera's own position, for a test's measurements) */
  onFrame?: (cam: { x: number; y: number; z: number }, s: SimState, t: number, view?: { camera: unknown; rig: unknown; dt: number }) => void;
}
export interface ShotCheck { airFrames: number; inFrame: number; lensAbove: number; level: number; shots: number; refused: number; worstOffAxisDeg: number }
/** one breach shot's composition, in frame coordinates: x −1 (left edge) to +1 (right), y −1 (bottom) to +1 (top) */
export interface ShotFrame {
  apexM: number;
  /** where the dolphin was in the frame when it left the water, at the top, and at the entry */
  exit: [number, number]; top: [number, number]; entry: [number, number];
  /** the horizon's height in the frame at the top of the leap */
  horizonY: number;
  /** the dolphin's length as a share of the frame's width, at the top */
  size: number;
  /** metres from the lens to the dolphin at the top, and seconds from the cut to the surface breaking */
  dist: number; lead: number;
}
export interface RunResult {
  policy: string;
  seconds: number;
  score: Record<string, unknown>;
  verdict: string;
  mem: Record<string, unknown>;
  events: BusEvent[];
  leaps: Leap[];
  cal: Calibration;
  framing: Framing;
  shot: ShotCheck;
  shots: ShotFrame[];
  samples: { t: number; s: Sample }[];
  /** a digest of everything that happened (for the replay check) */
  digest: string;
}

const flag = (flags: string, name: string): string | null => new URLSearchParams(flags).get(name);

/** Play one policy offline. `o.flags` adds to the policy's own (as play.mjs --flags does). */
export function playOffline(pol: Policy, o: { flags?: string; seconds?: number; swellM?: number; floorM?: number; world?: OfflineWorld; fps?: number; /** the pointer's look, as a drag on the view gives it to the camera: radians of yaw and pitch this frame (Tidewater 19, 2026-12-22) */ look?: (t: number) => [number, number] | null } = {}): RunResult {
  nowMs = 0;
  // (the cadence of the page's frames: the policy looks once a frame and the simulation takes two steps a frame at sixty,
  // four at thirty. On 2026-12-21 a route that passed at sixty failed in the page at thirty.)
  FRAME = 1 / (o.fps ?? 60);
  const flags = [pol.flags ?? '', o.flags ?? ''].filter(Boolean).join('&');
  // the page's query, for policies that read it (verb-probe's `probe=`)
  (globalThis as unknown as { location: { search: string } }).location = { search: `?${flags}` };
  const assistFlag = flag(flags, 'assist');
  const assist: AssistMode = assistFlag === 'standard' || assistFlag === 'expert' ? assistFlag : 'full';
  const trialFlag = flag(flags, 'trial');
  const swellM = o.swellM ?? 0.3;
  const floorM = o.floorM ?? 7;
  const seconds = o.seconds ?? pol.seconds ?? 120;

  // ---- the sea: flat-bottomed open water with a travelling swell (height only; the simulation's sea is flat)
  const wave = (x: number, z: number, t: number): number => swellM * Math.sin(0.18 * x + 0.11 * z - 1.25 * t);
  const world = o.world ? o.world.sampler : { inWater: () => true, shoreDistance: () => 500, depthAt: () => floorM, containmentBand: 12 };
  const depthHere = (x: number, z: number): number => (o.world ? o.world.sampler.depthAt(x, z) : floorM);
  const collision = o.world && o.world.camera ? o.world.camera : { resolve: (_f: unknown, to: Vector3) => ({ pos: to.clone(), obstructed: false }), clampPoint: (p: Vector3) => p, losClear: () => true };

  // ---- the game's own parts
  const w = fakeWindow();
  const controls = createSwimControls(w as unknown as ControlsWindow, {});
  const sim = new SwimSim(world as never);
  sim.state.x = 0; sim.state.z = 66; sim.state.y = -2.5; sim.state.yaw = Math.PI;
  sim.state.wvx = Math.sin(sim.state.yaw) * sim.state.speed; sim.state.wvz = Math.cos(sim.state.yaw) * sim.state.speed;
  sim.assist = assist;
  sim.setVerb(true);
  if (o.world && o.world.start) {
    const st = o.world.start;
    sim.state.x = st.x; sim.state.y = st.y; sim.state.z = st.z; sim.state.yaw = st.yaw; if (st.speed !== undefined) sim.state.speed = st.speed;
    sim.state.wvx = Math.sin(st.yaw) * sim.state.speed; sim.state.wvz = Math.cos(st.yaw) * sim.state.speed;
  }
  // (Tidewater 19: the world with depth, as src/arcade/underwater/module.ts gives it to the simulation and the controls)
  if (o.world && o.world.deep) {
    sim.setDeep(o.world.deep);
    // (the page's test hook of ?deepTestPlace, src/arcade/underwater/module.ts: the same policies call it here)
    (globalThis as unknown as { __deepTestPlace?: (p: { x: number; y: number; z: number; yaw: number; pitch?: number; roll?: number; speed?: number }) => boolean }).__deepTestPlace = (p) => {
      const s = sim.state, v = p.speed ?? 0, pitch = p.pitch ?? 0;
      s.x = p.x; s.y = p.y; s.z = p.z; s.yaw = p.yaw; s.pitch = pitch; s.roll = p.roll ?? 0; s.speed = v;
      s.wvx = Math.sin(p.yaw) * Math.cos(pitch) * v; s.wvy = -Math.sin(pitch) * v; s.wvz = Math.cos(p.yaw) * Math.cos(pitch) * v;
      if (sim.deep) { sim.deep.on = SIM.SURFACE_Y - p.y > 8; sim.deep.relax = 1; sim.deep.pathN = 0; sim.deep.backing = false; }
      return true;
    };
    controls.setDeepModel(DEEP_POINT);
  }
  const camera = new PerspectiveCamera(55, 16 / 9, 0.1, 60000);
  let t = 0;
  let wlDolphin = 0;
  const rig = new CameraRig(camera as never, collision as never, { terrainCompression: true, waterlineAt: () => wlDolphin });
  rig.levelInAir = true;
  const body = new BodyLayer({ baseUrl: '', qs: new URLSearchParams('') });
  body.setProfile('dolphin', { swim: { v2: { source: 'either' } } });
  controls.setBodyGate(() => !body.gateClosed());
  controls.setKickModel('effort');
  controls.setScreenTurn(true);
  const steerSign = -1;

  // ---- the verb's wiring (mirrors src/arcade/verb/module.ts)
  const events: BusEvent[] = [];
  const emit = (type: string, data: unknown): void => { events.push({ seq: events.length + 1, type, t, ms: nowMs, data: data as Record<string, unknown> }); };
  const ff = flag(flags, 'framing');
  const forced: Framing | null = ff === 'waist' || ff === 'seated' || ff === 'full' ? ff : null;
  let framing: Framing = forced ?? 'full';
  const watch = new FramingWatch(forced, framing);
  let cal: Calibration = defaultCalibration(framing);
  let adapter = new Adapter(cal);
  let trial: SeaTrial | null = null;
  let trialRaw = false;
  let lastQ = 0;
  const leaps: Leap[] = [];
  const shot: ShotCheck = { airFrames: 0, inFrame: 0, lensAbove: 0, level: 0, shots: 0, refused: 0, worstOffAxisDeg: 0 };
  const shots: ShotFrame[] = [];
  let cur: (ShotFrame & { began: number; topY: number; seen: boolean }) | null = null;
  // eslint-disable-next-line prefer-const
  let core: VerbCore;
  const applyCalibration = (): void => {
    const c = trial && !trial.done ? trial.current() : cal;
    body.setVerbConfig(legsConfigFor(c, assist, { raw: trialRaw, bandShift: 1, overrides: LEGS }));
    const th = thresholdsFor(c);
    controls.setVerbModel({ diveDepth: th.dive, diveFull: Math.max(VERB.DIVE_FULL, th.dive + 0.15), leanLeft: c.lean.left, leanRight: c.lean.right });
    if (core) { core.cueDepth = th.cue; core.cueEarlyDepth = th.cueEarly; core.diveDepth = th.dive; core.reachBonus = c.framing === 'full' ? VERB.REACH_BONUS : 0; }
  };
  core = new VerbCore(assist, (type, data) => emit(type, data), {
    launch(vy) {
      const s = sim.state;
      const ok = sim.launch(vy);
      if (ok) {
        const began = rig.beginBreachShot({ x: s.x, z: s.z, yaw: s.yaw, depthM: Math.max(0, wlDolphin - s.y), vy: Math.min(vy, VERB_SIM.EXIT_VY_MAX), angle: VERB_SIM.LAUNCH_ANGLE, toward: { x: 0, z: 0 } });
        if (began) shot.shots++; else shot.refused++;
      }
      return ok;
    },
    hop: (boost) => sim.hop(boost),
    boostLaunch: (f) => sim.boostLaunch(f),
  }, {
    burstAllowed: () => !trial || trial.burstAllowed,
    holdSurge: () => !!trial && trial.holdsSurge,
    kickFloor: () => (trial ? trial.kickFloor : 0),
    onKick: (amp, rate, q) => { lastQ = q; if (!trial) adapter.kick(amp, rate, q); },
    onSquat: (peak) => { if (!trial) adapter.squat(peak); },
    onStand: (p) => { if (!trial) adapter.stand(p); },
    onLeap: (leap) => { leaps.push({ ...leap }); },
  });
  const publishCalibration = (): void => emit('body:calibrated', { calibrations: body.state().calibrations, summary: calibrationSummary(cal) });
  const startTrial = (): void => {
    trial = new SeaTrial(framing, defaultCalibration(framing));
    trialRaw = false;
    applyCalibration();
    emit('trial:step', { step: trial.step, index: 0, of: 8, cue: trial.cue()?.text ?? '' });
  };
  const setFraming = (f: Framing, start: boolean): void => {
    if (f !== framing) { framing = f; cal = defaultCalibration(f); adapter = new Adapter(cal); if (trial) { trial = null; trialRaw = false; } }
    emit('body:framing', { framing });
    applyCalibration();
    if (!start || trial || trialFlag === 'skip') publishCalibration();
    else startTrial();
  };
  const onTrialProgress = (): void => {
    if (!trial) return;
    for (const step of trial.drain()) {
      const raw = trial.raw;
      if (raw !== trialRaw || step === 'squat-2' || step === 'done') { trialRaw = raw; applyCalibration(); }
      if (step === 'done') {
        cal = trial.current();
        adapter = new Adapter(cal);
        trial = null;
        trialRaw = false;
        applyCalibration();
        emit('trial:done', { summary: calibrationSummary(cal) });
        publishCalibration();
        return;
      }
      emit('trial:step', { step, index: trial.index, of: 8, cue: trial.cue()?.text ?? '' });
    }
  };
  let lastSigTs = -1;
  body.onSignal((s: BodySignal) => {
    // the dolphin's controls hear the signal as they do in the page (the window message envelope)
    w.dispatch('message', { data: { t: ENVELOPE, signal: s } });
    const dt = lastSigTs < 0 ? 1 / 30 : Math.min(0.25, Math.max(0, (s.ts - lastSigTs) / 1000));
    lastSigTs = s.ts;
    const v: VerbSignal = {
      leanX: s.axes.leanX, leanY: s.axes.leanY, armsRaised: s.axes.armsRaised,
      depth: s.legs ? s.legs.squatDepth : 0, rate: s.legs ? s.legs.crouchRate : 0, burst: s.legs ? s.legs.burst : 0, hops: s.legs ? s.legs.hops : 0,
      kickCount: s.swim ? s.swim.count : 0, kickAmp: s.swim ? s.swim.amp : 0, kickRate: s.swim ? s.swim.rate : 0,
      kickQuality: s.swim && s.swim.quality !== undefined ? s.swim.quality : 0.6,
    };
    const first = !watch.settled;
    const f = watch.see(s.seated ? 'seated' : body.framingSeen(), core.squatting);
    if (f) setFraming(f, first);
    if (trial && !trial.done) {
      trial.onSample({ leanX: v.leanX, armsRaised: v.armsRaised, depth: v.depth, rate: v.rate, kickCount: v.kickCount, kickAmp: v.kickAmp, kickRate: v.kickRate, burst: v.burst }, dt);
      onTrialProgress();
    }
    core.onSignal(v);
  });
  let lastBodyPhase = 'off';
  body.onState((st) => {
    if (st.phase === lastBodyPhase) return;
    lastBodyPhase = st.phase;
    if (st.phase === 'ready') {
      emit('body:calibrated', { calibrations: st.calibrations });
      const f = watch.restart();
      if (f) setFraming(f, true);
    }
  });
  applyCalibration();

  // ---- the player: the policy, seeing the game 220 ms late, moving a rate-limited body 30 times a second
  const perf = createPerformer(pol.performer ?? {});
  // (Tidewater 19) One arm held out ahead. The synthetic body of game-keel-v1 moves its two arms together, so a twin
  // body is told the same things with both hands forward wherever the player points, and one of its arms is the
  // player's. 09's body has had the pose itself since 2026-12-20 (`pointFwd`, made from `point: true` on a command,
  // on the body's OTHER arm): where the body is that one, the twin is left out. With both, the two arms went forward
  // together, which is the speed burst and not a dive: in a merge of 09 with 19 the waist-up tour stayed at 2 m and
  // five checks failed (06 found it by merging one branch at a time, REQUESTS.md 2026-12-23 03:16).
  const bodyPoints = !!(PERFORMER as { EXTRA_RATES?: Record<string, number> }).EXTRA_RATES && 'pointFwd' in (PERFORMER as { EXTRA_RATES: Record<string, number> }).EXTRA_RATES;
  const twin = createPerformer(pol.performer ?? {});
  const ONE_ARM = [14, 16, 18, 20, 22];
  const mem: Record<string, unknown> = {};
  const seen: { t: number; s: Sample }[] = [];
  const samples: { t: number; s: Sample }[] = [];
  const REACTION_MS = 220;
  const sample = (): Sample => {
    const s = sim.state, vb = sim.verb!;
    return {
      x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll, speed: s.speed, phase: s.phase,
      depthHere: depthHere(s.x, s.z), wl: wlDolphin, steer: steerSign, body: { calibrated: body.state().calibrated, phase: body.state().phase },
      arcade: {
        verb: {
          assist, framing, surge: Math.round(core.surge.s * 100) / 100, tier: core.surge.tier, coil: Math.round(core.coil * 100) / 100,
          squat: core.depth(), squatting: core.squatting, diving: core.diving, launching: !!vb.launch, inAir: core.inAir,
          chain: core.chain, runs: core.runs, hops: core.hopsTotal, leaps: core.leaps, q: lastQ,
          trial: trial ? { step: trial.step, index: trial.index, t: Math.round(trial.t * 100) / 100, cue: trial.cue()?.text ?? '' } : null,
        },
        bus: events.slice(-24),
        ...(o.world && o.world.state ? o.world.state() : {}),
        ...(sim.deep ? { deep: { on: sim.deep.on, depth: -s.y, bed: s.y - sim.deep.world.groundAt(s.x, s.z), bodyBed: sim.deep.groundClearM, stone: sim.deep.solidClearM, touching: sim.deep.touching, touches: sim.deep.touches, pushes: sim.deep.pushes, worstPen: sim.deep.worstPenM, ready: true, roofRefused: sim.deep.roofRefused, arcRefused: sim.deep.arcRefused, pinch: { holds: sim.deep.holds, eased: sim.deep.easedOut, backOffs: sim.deep.backOffs, backOuts: sim.deep.backOuts, wedgeBacks: sim.deep.wedgeBacks, backing: sim.deep.backing }, last: sim.deep.last.sphere >= 0 ? { x: sim.deep.last.x, y: sim.deep.last.y, z: sim.deep.last.z, n: [sim.deep.last.nx, sim.deep.last.ny, sim.deep.last.nz], sphere: sim.deep.last.sphere, t: sim.deep.last.t } : null, ...(o.world && o.world.deepExtra ? o.world.deepExtra() : {}) } } : {}),
      },
    };
  };

  // ---- the keyboard (a policy may hold keys: `keys: ['KeyW', 'Space']`, as 09's harness presses them in the page).
  // Real key events through the controls' own listeners; and the verb's keyboard glue, as in module.ts.
  const held = new Set<string>();
  const keyEvent = (code: string) => ({ code, key: code === 'Space' ? ' ' : code.replace(/^Key/, '').toLowerCase(), target: null, ctrlKey: false, metaKey: false, altKey: false, preventDefault() {} });
  const holdKeys = (want: string[]): void => {
    for (const c of [...held]) if (!want.includes(c)) { held.delete(c); w.dispatch('keyup', keyEvent(c)); if (c === 'KeyC') { if (keyC) keyBurst = true; keyC = false; } }
    for (const c of want) if (!held.has(c)) { held.add(c); w.dispatch('keydown', keyEvent(c)); if (c === 'KeyC') keyC = true; }
  };
  let keyC = false, keyBurst = false, lastSource = '';
  const keyboardSignal = (): VerbSignal | null => {
    const src = controls.hudState().source;
    if (src !== lastSource) { lastSource = src; core.resync(); }
    if (src !== 'keyboard') { keyBurst = false; return null; }
    const burst = keyBurst ? 1 : 0;
    keyBurst = false;
    return { leanX: 0, leanY: 0, armsRaised: 0, depth: keyC ? 1 : 0, rate: keyC ? 0.5 : burst ? -1 : 0, burst, hops: 0, kickCount: sim.state.kickCount, kickAmp: 0.8, kickRate: 1.2, kickQuality: 0.7 };
  };

  // ---- the loop: 60 frames a second; the body 30 times a second
  let acc = 0, frameNo = 0, done = false, doneAt = Infinity;
  let wlPrev = 0, swell = 0, lastEntrySeq = 0;
  const cmdNow: { v: Record<string, unknown> } = { v: {} };
  const fwd = new Vector3(), to = new Vector3(), right = new Vector3();
  while (t < seconds && t < doneAt + 2.5) {
    // the body (every other frame), as tools/playtest/src/player.ts does
    if (frameNo % 2 === 0) {
      const s = sample();
      seen.push({ t: nowMs, s });
      while (seen.length > 2 && seen[1].t <= nowMs - REACTION_MS) seen.shift();
      const cmd = pol.policy(seen[0].s, t, mem) ?? {};
      if (cmd.done && !done) { done = true; doneAt = t; }
      cmdNow.v = cmd;
      if (Array.isArray(cmd.keys)) holdKeys(cmd.keys as string[]); else if (held.size) holdKeys([]);
      // (a keyboard player has no camera: with `noBody` the policy's body is not shown to the game at all)
      if (!cmd.noBody) {
        const { frame } = perf.step(1 / 30, cmd) as { frame: { tsMs: number; world: unknown[] | null; norm: unknown[] | null } };
        const tw = (twin.step(1 / 30, cmd.point ? { ...cmd, pose: { ...((cmd.pose as object) ?? {}), handsFwd: 1 } } : cmd) as { frame: { world: unknown[] | null; norm: unknown[] | null } }).frame;
        if (!bodyPoints && frame.world && tw.world && frame.norm && tw.norm) for (const j of ONE_ARM) { frame.world[j] = tw.world[j]; frame.norm[j] = tw.norm[j]; }
        frame.tsMs = Math.round(t * 1000);
        body.inject(frame as never);
      }
    }
    // the game frame (DolphinPlayer.update, distilled): controls → fixed-step sim → camera
    nowMs += FRAME * 1000;
    t += FRAME;
    frameNo++;
    body.update(FRAME);
    const intent: SwimIntent = controls.intent(FRAME * 1000);
    controls.cameraInput(FRAME);
    acc += FRAME;
    let kicks = intent.kicks;
    while (acc >= SIM.DT - 1e-9) {
      const px = sim.state.x, py = sim.state.y, pz = sim.state.z;
      sim.step({ ...intent, kicks });
      if (o.world && o.world.obstacles) o.world.obstacles.correct(px, py, pz, sim.state);
      kicks = 0; acc -= SIM.DT;
    }
    const st = sim.state, vb = sim.verb!;
    wlDolphin = wave(st.x, st.z, t);
    if (o.look) { const l = o.look(t); if (l) rig.addLook(l[0], l[1]); } // (as dolphinPlayer.ts gives the controls' look to the rig)
    rig.update(st, FRAME, { bodyY: st.y, steer: Math.max(Math.abs(intent.pitch), Math.abs(intent.roll)) });
    if (o.world && o.world.onFrame) o.world.onFrame(camera.position as unknown as { x: number; y: number; z: number }, st, t, { camera, rig, dt: FRAME });

    // the verb's drive() and update(), as in module.ts
    const inp = core.simInputs();
    vb.formIn = inp.formIn; vb.spinIn = inp.spinIn * steerSign; vb.soft = inp.soft; vb.float = inp.float;
    sim.setVerbCruise(inp.cruise);
    const camWl = wave(camera.position.x, camera.position.z, t);
    rig.setShotWater(camWl);
    rig.diveClose += ((core.diving ? 1 : 0) - rig.diveClose) * Math.min(1, FRAME * 3);
    const skim = core.hopRun > 0 ? 1 : 0;
    rig.skimLift += (skim - rig.skimLift) * Math.min(1, FRAME * (skim ? 4 : 1.2));
    const rate = (wlDolphin - wlPrev) / FRAME;
    wlPrev = wlDolphin;
    swell += (rate - swell) * Math.min(1, FRAME * 6);
    const view: VerbSimView = {
      phase: st.phase, depthM: Math.max(0, wlDolphin - st.y), floorM: depthHere(st.x, st.z), speed: st.speed,
      launching: !!vb.launch, hopping: vb.hopping, airSeq: vb.airSeq, apexSeq: vb.apexSeq, airHop: vb.air.hop,
      apexM: vb.air.apexY, spins: Math.floor(Math.abs(vb.air.spin) / (2 * Math.PI) + 0.12), vy0: vb.air.vy0,
      entry: { seq: vb.entry.seq, clean: vb.entry.clean, hop: vb.entry.hop, apexM: vb.entry.apexM, spins: vb.entry.spins, airS: vb.entry.airS, nose: vb.entry.nose, rollOff: vb.entry.rollOff },
      swellRate: swell,
    };
    { const ks = keyboardSignal(); if (ks) core.onSignal(ks); }
    core.update(FRAME, view);
    if (vb.entry.seq !== lastEntrySeq) { lastEntrySeq = vb.entry.seq; if (!vb.entry.hop) rig.endBreachShot(); }
    if (rig.breachShot().active && st.phase === 'swim' && !vb.launch && core.leap && core.leap.riseS === -1) rig.cancelBreachShot('no-leap');

    // was the moment on screen? (the breach shot, every airborne frame)
    if (rig.breachShot().active && st.phase === 'air') {
      shot.airFrames++;
      const q = camera.quaternion as unknown as { x: number; y: number; z: number; w: number };
      fwd.set(0, 0, -1).applyQuaternion(q as never);
      right.set(1, 0, 0).applyQuaternion(q as never);
      to.set(st.x - camera.position.x, st.y - camera.position.y, st.z - camera.position.z);
      // angles off the lens axis, against the lens's half field of view (50° tall, 16:9)
      const depth = to.dot(fwd);
      const x = to.dot(right);
      const upv = new Vector3().crossVectors(right, fwd);
      const y = to.dot(upv);
      const halfV = Math.tan((camera.fov * Math.PI) / 360), halfH = halfV * (16 / 9);
      const nx = depth > 0 ? x / (depth * halfH) : 9, ny = depth > 0 ? y / (depth * halfV) : 9;
      if (Math.abs(nx) < 0.92 && Math.abs(ny) < 0.92) shot.inFrame++;
      // the composition of this shot
      if (!cur) cur = { apexM: 0, exit: [nx, ny], top: [nx, ny], entry: [nx, ny], horizonY: 0, size: 0, dist: 0, lead: rig.breachShot().t, began: t, topY: -9, seen: true };
      cur.entry = [nx, ny];
      if (st.y > cur.topY) {
        cur.topY = st.y; cur.top = [nx, ny]; cur.apexM = st.y; cur.dist = to.length();
        cur.horizonY = fwd.y / Math.max(1e-6, Math.hypot(fwd.x, fwd.z)) / -halfV; // the horizon sits below the centre by the lens's upward tilt
        cur.size = 2.86 / (Math.max(depth, 0.1) * 2 * halfH);
      }
      if (camera.position.y > camWl) shot.lensAbove++;
      if (Math.abs(right.y) < 1e-6) shot.level++;
      shot.worstOffAxisDeg = Math.max(shot.worstOffAxisDeg, rig.breachShot().offAxisDeg);
    }
    if (cur && st.phase !== 'air') { const r3 = (v: number): number => Math.round(v * 1000) / 1000; shots.push({ apexM: r3(cur.apexM), exit: [r3(cur.exit[0]), r3(cur.exit[1])], top: [r3(cur.top[0]), r3(cur.top[1])], entry: [r3(cur.entry[0]), r3(cur.entry[1])], horizonY: r3(cur.horizonY), size: r3(cur.size), dist: r3(cur.dist), lead: r3(cur.lead) }); cur = null; }
    samples.push({ t: nowMs, s: sample() });
  }
  controls.dispose(); // (its broadcast channel would keep the process alive)
  const score = pol.score ? pol.score({ mem, samples }) : {};
  const digest = events.map((e) => `${e.type}@${e.ms.toFixed(1)}:${JSON.stringify(e.data)}`).join('|') + `|${sim.state.x.toFixed(6)},${sim.state.y.toFixed(6)},${sim.state.z.toFixed(6)}`;
  return { policy: pol.name, seconds: t, score, verdict: String(score.verdict ?? ''), mem, events, leaps, cal, framing, shot, shots, samples, digest };
}

/** load a policy from tools/playtest/policies by name */
export async function loadPolicy(name: string): Promise<Policy> {
  const m = await import(`../../../../../tools/playtest/policies/${name}.mjs`);
  return m.default as Policy;
}
