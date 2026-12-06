// BodyLayer — Tidewater's own body input, in the page (BodyArcade arcade layer; additive, optional).
//
// Until this layer, Tidewater only LISTENED for body signals; nothing in the page could see a body.
// This adds a producer with three sources, all ending in the same place:
//
//   camera   the PosePuppet runtime (camera → MediaPipe → continuity → body-input), started ONLY by
//            an explicit click, never on page load and never in development runs
//   video    the same runtime fed by a recorded clip (fixtures; end-to-end tests without a camera)
//   inject   landmark frames handed in by a test harness (synthetic performer); the same continuity
//            filter and body-input core run here, in the page
//
// What the layer adds on top of raw signals:
//
//   THE STANDING START. body-input learns "upright" from whatever posture the player holds 4.2 s
//   after tracking begins (measured on five real tapes), and until then leaning does nothing. Here
//   the player is asked to stand tall for a moment; upright is captured at that moment, on purpose,
//   and nothing reaches the game before it. Losing the player for more than a few seconds asks again.
//
//   NO ARMS-OUT RECENTRE. Holding the arms out is how people fly; on the live site it re-zeroed the
//   controls mid-turn. In this world recentring is the standing start (or R / the menu), so the
//   gesture is switched off in the core's configuration (no code path changed for other games).
//
//   LANDMARKS FOR AERODYNAMICS, IN PROCESS ONLY. Activities that turn posture into forces (cycling,
//   bird flight) read the latest landmark frame here. Landmarks never leave the page.
//
// Signals are delivered to consumers with the same window message envelope the game already accepts
// from an external PosePuppet tab, so the dolphin's controls need no new transport.
//
//   THE VERB (prompt 01). The legs detector (the squat, the burst, hops, kick quality) is switched on
//   through setVerbConfig() with the player's calibration, and only while the dolphin's profile is
//   active: aboard a craft it is off, so nothing else changes. framingSeen() says what the camera can
//   see of the player (the whole body, or from the waist up), from landmark visibility alone.

import {
  createBodyInputCore,
  type BodyInputCore,
  type BodySignal,
  type BodyInputConfig,
  type DeepPartial,
  type LandmarkPoint,
  type TrackingState,
} from '@bodyarcade/body-input';
import { PoseContinuity } from '@bodyarcade/pose-runtime';
import type { PoseRuntime } from '@bodyarcade/pose-runtime';

const ENVELOPE = 'bodyarcade.body-input.v1';

export type BodySourceKind = 'none' | 'camera' | 'video' | 'inject';
export type BodyPhase =
  | 'off' // no source
  | 'starting' // camera permission / model load in flight
  | 'finding' // tracking, but the player is not confidently in view yet
  | 'standing' // asking the player to stand tall; upright is captured when the ring completes
  | 'ready' // calibrated: signals reach the game
  | 'lost' // calibrated before, player out of view for a while
  | 'denied' // camera refused — keyboard play continues
  | 'error';

export interface BodyFrame {
  tsMs: number;
  /** mirrored convention (screen +x = the player's own right), post-continuity; null = not tracked */
  world: LandmarkPoint[] | null;
  norm: LandmarkPoint[] | null;
}

export interface BodyLayerState {
  source: BodySourceKind;
  phase: BodyPhase;
  calibrated: boolean;
  /** 0..1 progress of the stand-tall ring */
  standing: number;
  confidence: number;
  calibrations: number;
  poseFps: number;
  profile: string;
  error: string | null;
}

/** core settings every activity in this world shares */
const BASE_CONFIG: DeepPartial<BodyInputConfig> = {
  // armsOut never exceeds 1, so the T-pose recentre cannot fire (see header)
  events: { recenter: { armsOutMin: 2 } },
};

const FIND_MS = 400;
const STAND_MS = 1400;
/** upright = torso within this many degrees of vertical, sideways / toward the camera (depth is the noisier axis) */
const UPRIGHT_ROLL_DEG = 5;
const UPRIGHT_PITCH_DEG = 16;
const LOST_MS = 2500;
const MIN_CONF = 0.6;

export class BodyLayer {
  private runtime: PoseRuntime | null = null;
  private hud: { unmount(): void; setSafeArea(sa: { x?: number; y?: number }): void } | null = null;
  // inject path: the runtime's order, in the page (mirror already applied by the producer)
  private core: BodyInputCore | null = null;
  private cont: PoseContinuity | null = null;

  private source: BodySourceKind = 'none';
  private phase: BodyPhase = 'off';
  private calibrated = false;
  private calibrations = 0;
  private standMs = 0;
  private inViewMs = 0;
  private confidentMs = 0;
  private lostMs = 0;
  private lastSignal: BodySignal | null = null;
  private lastSignalAt = -Infinity;
  private lastFrame: BodyFrame | null = null;
  private error: string | null = null;
  private profileName = 'dolphin';
  private profileConfig: DeepPartial<BodyInputConfig> = {};
  private listeners = new Set<(s: BodyLayerState) => void>();
  private signalListeners = new Set<(s: BodySignal) => void>();
  private lastPhaseEmitted: string = '';
  private wantRecenter = false;
  private model: 'lite' | 'full' = 'lite';
  /** prompt 01: the legs detector's configuration (the player's calibration), or null = off */
  private verbConfig: Record<string, unknown> | null = null;

  /** legacy switch: ?kick=legacy keeps the original kick detector */
  readonly legacyKick: boolean;

  constructor(private opts: { baseUrl: string; qs: URLSearchParams }) {
    this.legacyKick = opts.qs.get('kick') === 'legacy';
  }

  // ------------------------------------------------------------------ state

  state(): BodyLayerState {
    return {
      source: this.source,
      phase: this.phase,
      calibrated: this.calibrated,
      standing: Math.min(1, this.standMs / STAND_MS),
      confidence: this.lastSignal?.confidence ?? 0,
      calibrations: this.calibrations,
      poseFps: this.runtime ? this.runtime.poseFps() : 0,
      profile: this.profileName,
      error: this.error,
    };
  }

  /** true when this layer is producing and the player has not been calibrated yet: the game must not act on body input */
  gateClosed(): boolean {
    return this.source !== 'none' && !this.calibrated;
  }

  /** the layer is the producer (camera, clip or harness frames) */
  active(): boolean {
    return this.source !== 'none';
  }

  latestSignal(): BodySignal | null {
    return this.calibrated ? this.lastSignal : null;
  }

  /** latest landmark frame (in-process only), or null when not calibrated / not tracked */
  latestFrame(): BodyFrame | null {
    return this.calibrated ? this.lastFrame : null;
  }

  onState(cb: (s: BodyLayerState) => void): () => void {
    this.listeners.add(cb);
    return () => this.listeners.delete(cb);
  }

  /** calibrated signals, in process (activities subscribe; the dolphin's controls use the window message) */
  onSignal(cb: (s: BodySignal) => void): () => void {
    this.signalListeners.add(cb);
    return () => this.signalListeners.delete(cb);
  }

  // ------------------------------------------------------------------ profiles

  /** activity-specific core configuration, applied on top of the base */
  setProfile(name: string, config: DeepPartial<BodyInputConfig> = {}): void {
    this.profileName = name;
    this.profileConfig = config;
    this.applyConfig();
  }

  private applyConfig(): void {
    const c = this.activeCore();
    if (!c) return;
    c.setConfig(BASE_CONFIG);
    c.setConfig(this.profileConfig);
    // the legs detector runs for the dolphin only (aboard a craft the signal is as it always was)
    const legs = this.profileName === 'dolphin' && this.verbConfig ? this.verbConfig : { on: false };
    c.setConfig({ legs } as DeepPartial<BodyInputConfig>);
  }

  /** Prompt 01 The Verb: switch the legs detector on with this configuration (the player's
   *  calibration; see verb/calibration.ts legsConfigFor), or off with null. */
  setVerbConfig(cfg: Record<string, unknown> | null): void {
    this.verbConfig = cfg;
    this.applyConfig();
  }

  /** What the camera can see of the player right now, from landmark visibility: the whole body
   *  ('full': both ankles in view), from the waist up ('waist'), or not enough to say (null). */
  framingSeen(): 'full' | 'waist' | null {
    const w = this.lastFrame?.world;
    if (!w || w.length < 29) return null;
    const vis = (i: number): number => w[i].visibility ?? 0;
    if (Math.min(vis(11), vis(12)) < 0.5) return null;
    return Math.min(vis(27), vis(28)) >= 0.5 && Math.min(vis(25), vis(26)) >= 0.5 ? 'full' : 'waist';
  }

  /** which pose model the camera pipeline runs ('full' reads wrist depth, needed for rowing; 'lite' is cheaper) */
  setModel(variant: 'lite' | 'full'): void {
    if (this.model === variant) return;
    this.model = variant;
    if (this.runtime) void this.runtime.setModel(variant);
  }

  private activeCore(): BodyInputCore | null {
    return this.runtime ? this.runtime.core : this.core;
  }

  // ------------------------------------------------------------------ sources

  /** Open the camera. Call ONLY from a user gesture (the "Use my camera" button). */
  async startCamera(): Promise<BodyPhase> {
    return this.startRuntime((rt) => rt.start(), 'camera');
  }

  /** Play a recorded clip through the full in-page pipeline (fixtures / end-to-end tests). */
  async startVideo(src: string): Promise<BodyPhase> {
    return this.startRuntime((rt) => rt.startVideoFile(src), 'video');
  }

  private async startRuntime(go: (rt: PoseRuntime) => Promise<string>, kind: BodySourceKind): Promise<BodyPhase> {
    if (this.source !== 'none') this.stop();
    this.source = kind;
    this.setPhase('starting');
    try {
      const [{ createPoseRuntime }, { mountPoseHud }] = await Promise.all([
        import('@bodyarcade/pose-runtime'),
        import('@bodyarcade/pose-hud'),
      ]);
      const rt = createPoseRuntime({
        model: this.model, // 'lite' for swimming (no wrist depth needed); rowing asks for 'full'
        // Detection runs on the main thread here. Measured 2026-11-15 (M5, lite model, 30 Hz): the game
        // holds 60 fps with no frame over 33 ms. The worker path (?bodyWorker=1) fails to initialise
        // under this app ("ModuleFactory not set": MediaPipe's loader inside a module worker) and
        // wastes about 20 s before falling back, so it is opt-in until that is fixed in pose-runtime.
        worker: this.opts.qs.get('bodyWorker') === '1',
        captureSize: { width: 640, height: 360 },
        election: 'strict',
        broadcast: false, // signals stay in this page
        assets: { modelsBase: `${this.opts.baseUrl}pose/models`, wasmBase: `${this.opts.baseUrl}pose/mediapipe-wasm` },
      });
      this.runtime = rt;
      this.applyConfig();
      rt.signals.subscribe((s) => this.onRawSignal(s));
      rt.onFrame((f) => {
        this.lastFrame = { tsMs: f.tsMs, world: f.world, norm: f.norm };
      });
      if (this.opts.qs.get('hud') !== '0') this.hud = mountPoseHud(rt, { safeArea: { x: 12, y: 96 }, title: 'BODY', collapsed: true });
      const st = await go(rt);
      if (st === 'denied') {
        this.setPhase('denied');
      } else if (st === 'error') {
        this.error = rt.cameraError();
        this.setPhase('error');
      } else {
        this.setPhase('finding');
      }
    } catch (e) {
      this.error = String(e);
      this.setPhase('error');
    }
    return this.phase;
  }

  /** Test harness: one landmark frame (mirrored convention). Runs continuity + body-input here. */
  inject(frame: { tsMs: number; world: LandmarkPoint[] | null; norm: LandmarkPoint[] | null }): BodySignal {
    if (this.source !== 'inject') {
      if (this.source !== 'none') this.stop();
      this.source = 'inject';
      this.core = createBodyInputCore();
      this.cont = new PoseContinuity();
      this.cont.enabled = true;
      this.applyConfig();
      this.setPhase('finding');
    }
    const cont = this.cont!;
    const c = cont.apply(frame.world, frame.norm, frame.tsMs);
    const tracking: Record<string, TrackingState> = {};
    for (const s of cont.states()) tracking[s.name] = s.state.toLowerCase() as TrackingState;
    const sig = this.core!.push({ tsMs: frame.tsMs, world: c ? c.world : null, norm: c ? c.norm : null, tracking: tracking as never });
    this.lastFrame = { tsMs: frame.tsMs, world: c ? c.world : null, norm: c ? c.norm : null };
    const plain = JSON.parse(JSON.stringify(sig)) as BodySignal;
    this.onRawSignal(plain);
    return plain;
  }

  stop(): void {
    if (this.hud) this.hud.unmount();
    this.hud = null;
    if (this.runtime) {
      this.runtime.stop();
      this.runtime.dispose();
    }
    this.runtime = null;
    this.core = null;
    this.cont = null;
    this.source = 'none';
    this.calibrated = false;
    this.lastSignal = null;
    this.lastFrame = null;
    this.standMs = 0;
    this.confidentMs = 0;
    this.inViewMs = 0;
    this.setPhase('off');
  }

  /** ask for the standing start again (R / menu) */
  recalibrate(): void {
    if (this.source === 'none') return;
    this.calibrated = false;
    this.standMs = 0;
    this.inViewMs = 0;
    this.confidentMs = 0;
    this.setPhase('finding');
  }

  // ------------------------------------------------------------------ the standing start

  private onRawSignal(s: BodySignal): void {
    const prev = this.lastSignal;
    const dt = prev ? Math.min(Math.max(s.ts - prev.ts, 0), 250) : 33;
    this.lastSignal = s;
    this.lastSignalAt = performance.now();
    const seen = s.confidence >= MIN_CONF;

    if (this.phase === 'finding' || this.phase === 'lost') {
      this.confidentMs = seen ? this.confidentMs + dt : 0;
      if (this.confidentMs >= FIND_MS) {
        this.standMs = 0;
        this.inViewMs = 0;
        this.setPhase('standing');
      }
    } else if (this.phase === 'standing') {
      if (!seen) {
        this.standMs = 0;
        this.confidentMs = 0;
        this.setPhase('finding');
      } else {
        this.inViewMs += dt;
        // The ring fills only while the torso is actually upright. That is measured from the landmarks
        // themselves (an absolute angle, no reference needed), so a player who is leaning or moving
        // about is never taken as "upright" — the fault this start exists to remove.
        const up = this.uprightNow();
        this.standMs = up ? this.standMs + dt : Math.max(0, this.standMs - 2 * dt);
        if (this.standMs >= STAND_MS) this.wantRecenter = true;
      }
      if (this.wantRecenter) {
        const core = this.activeCore();
        if (core && core.recenter()) {
          this.wantRecenter = false;
          this.calibrated = true;
          this.calibrations++;
          this.lostMs = 0;
          this.setPhase('ready');
          return; // the capturing frame's own signal still carries the old neutral: deliver from the next one
        }
      }
    } else if (this.phase === 'ready') {
      this.lostMs = seen ? 0 : this.lostMs + dt;
      if (this.lostMs >= LOST_MS) {
        this.calibrated = false;
        this.confidentMs = 0;
        this.setPhase('lost');
        return;
      }
      // calibrated: deliver. Same envelope an external PosePuppet tab uses; consumers dedupe by timestamp.
      try {
        window.postMessage({ t: ENVELOPE, signal: s }, '*');
      } catch {
        /* not a window (unit tests) */
      }
      for (const cb of this.signalListeners) cb(s);
    }
    this.emit();
  }

  /** absolute torso tilt from the latest landmarks (MediaPipe world axes: y down, z away from the camera) */
  private uprightNow(): boolean {
    const w = this.lastFrame?.world;
    if (!w || w.length < 25) return false;
    const sx = (w[11].x + w[12].x) / 2, sy = (w[11].y + w[12].y) / 2, sz = (w[11].z + w[12].z) / 2;
    const hx = (w[23].x + w[24].x) / 2, hy = (w[23].y + w[24].y) / 2, hz = (w[23].z + w[24].z) / 2;
    const up = hy - sy; // shoulders above hips: positive
    if (up <= 0.05) return false;
    const roll = Math.abs(Math.atan2(sx - hx, up)) * (180 / Math.PI);
    const pitch = Math.abs(Math.atan2(sz - hz, up)) * (180 / Math.PI);
    return roll <= UPRIGHT_ROLL_DEG && pitch <= UPRIGHT_PITCH_DEG;
  }

  /** once per game frame: time-based checks that must run even when no signal arrives */
  update(_dt: number): void {
    if (this.source === 'none') return;
    if (this.phase === 'ready' && performance.now() - this.lastSignalAt > LOST_MS) {
      this.calibrated = false;
      this.confidentMs = 0;
      this.setPhase('lost');
    }
    if (this.runtime && (this.phase === 'starting' || this.phase === 'finding')) {
      if (this.runtime.state() === 'denied') this.setPhase('denied');
    }
  }

  private setPhase(p: BodyPhase): void {
    this.phase = p;
    this.emit(true);
  }

  private emit(force = false): void {
    const key = `${this.phase}:${Math.round((this.standMs / STAND_MS) * 20)}`;
    if (!force && key === this.lastPhaseEmitted) return;
    this.lastPhaseEmitted = key;
    const st = this.state();
    for (const cb of this.listeners) cb(st);
  }
}
