// The core: one BodySignal out per BodyInputFrame in. Pure state machine
// over the input stream — every timer runs on frame timestamps, so a
// recorded stream replays byte-identically. Landmarks stop here.

import { AXIS_NAMES, defaultConfig, mergeConfig } from './defaults';
import { HoldToFire, ImpulseDetector } from './events';
import {
  Extractor, Measure, NeutralState, StatureRef, captureNeutral, computeRawAxes,
} from './extract';
import { quantize } from './schema';
import { SeatedDetector, seatedCondition } from './seated';
import { GaitDetector } from './gait';
import { AxisShaper } from './stages';
import { StrokeDetector } from './stroke';
import { SwimV2, resolveSwimV2 } from './swim';
import { LegsDetector, resolveLegs } from './legs';
import { LM } from './lm';
import type {
  AxisName, BodyEvent, BodyInputConfig, BodyInputFrame, BodySignal, DeepPartial,
} from './types';
import { v3 } from './vec';

export interface AxisDebug {
  raw: number | null;
  shaped: number;
}

export interface BodyInputCore {
  /** Process one frame; returns the emitted signal (a fresh plain object). */
  push(frame: BodyInputFrame): BodySignal;
  /** Capture the current pose as neutral (explicit recenter). Returns false
   *  when the frame in hand can't support a capture (no valid torso). */
  recenter(): boolean;
  reset(): void;
  setConfig(over: DeepPartial<BodyInputConfig>): void;
  getConfig(): BodyInputConfig;
  /** Tuner hook: last raw + shaped value per axis. */
  getDebug(): Record<AxisName, AxisDebug>;
  /** null until a provisional or explicit neutral exists */
  getNeutral(): NeutralState | null;
  /** scalar extraction internals (no landmarks) — eval/tuner diagnostics */
  getMeasure(): {
    ok: boolean;
    thighsHorizontal: boolean | null;
    anklesForwardRatio: number | null;
    legFoldRatio: number | null;
    kneesVisible: boolean;
    anklesVisible: boolean;
    hipsVisible: boolean;
    statureWorld: number | null;
    armLenMeasured: number | null;
    shoulderWidth: number;
  } | null;
}

const clamp01 = (v: number): number => Math.min(Math.max(v, 0), 1);

export function createBodyInputCore(over?: DeepPartial<BodyInputConfig>): BodyInputCore {
  let cfg = mergeConfig(defaultConfig(), over);

  const extractor = new Extractor();
  const seatedDet = new SeatedDetector();
  const shapers = {} as Record<AxisName, AxisShaper>;
  for (const name of AXIS_NAMES) {
    const lo = name === 'leanX' || name === 'leanY' ? -1 : 0;
    shapers[name] = new AxisShaper(cfg.axes[name], lo, 1);
  }
  const recenterMachine = new HoldToFire(cfg.events.recenter.holdMs, cfg.events.recenter.refractoryMs);
  const actionMachine = new ImpulseDetector(cfg.events.action);
  const strokeDet = new StrokeDetector(cfg.stroke);
  // Torso-wave (swim kick): the same detector on a different measured
  // scalar — vertical chest–hip extent in image space, self-normalized by
  // its own slow EMA (see defaults.swim for the measured floors).
  const swimDet = new StrokeDetector(cfg.swim);
  let swimRef: number | null = null;
  // Opt-in kick detector v2 (cfg.swim.v2; see swim.ts). Absent = the original path above, untouched.
  let swimV2: SwimV2 | null = cfg.swim.v2 ? new SwimV2(resolveSwimV2(cfg.swim.v2)) : null;
  let swimV2Key = cfg.swim.v2 ? JSON.stringify(cfg.swim.v2) : '';
  // Opt-in legs detector (cfg.legs.on; see legs.ts): squat depth and rate, burst, hops, kick
  // quality. Absent or off = no `legs` block and no `swim.quality`: every stream is as it was.
  let legsDet: LegsDetector | null = cfg.legs?.on ? new LegsDetector(resolveLegs(cfg.legs)) : null;
  let legsKey = cfg.legs?.on ? JSON.stringify(cfg.legs) : '';
  // Gait (steps): knee-lift alternation when legs are framed, lateral hip
  // sway when they aren't. One detector, one rhythm (see gait.ts).
  const gaitDet = new GaitDetector(cfg.gait);
  let gaitSwayRef: number | null = null;

  let neutral: NeutralState | null = null;
  let seatedRef: StatureRef | null = null;
  let neutralConfidence = 0;
  let confidence = 0;
  let speedEma: number | null = null;
  let stillness = 0;
  let lastTs: number | null = null;
  let lastMeasure: Measure | null = null;
  let provisionalSince: number | null = null;
  let confidentMs = 0; // cumulative, for the never-still fallback capture
  let neutralByFallback = false; // fallback capture upgrades on first stillness

  const raw: Record<AxisName, number | null> = {
    leanX: null, leanY: null, crouch: null, tallness: null,
    armsOut: null, armsRaised: null, handsForward: null, handPoint: null,
  };
  const scratch = v3();

  function captureFrom(m: Measure, kind: NeutralState['kind']): boolean {
    const n = captureNeutral(m, neutral, kind);
    if (!n) return false;
    neutral = n;
    // recentering re-references the stature axes for the current posture too
    seatedRef = { statureWorld: m.statureWorld, shoulderNormY: m.shoulderNormY };
    neutralConfidence = kind === 'explicit' ? 1 : 0.5;
    return true;
  }

  function dtSeconds(tsMs: number): number {
    const dt = lastTs === null ? 1 / 30 : Math.min(Math.max((tsMs - lastTs) / 1000, 1e-4), 0.25);
    return dt;
  }

  return {
    push(frame: BodyInputFrame): BodySignal {
      const dt = dtSeconds(frame.tsMs);
      const m = extractor.measure(frame, cfg.extraction);
      lastMeasure = m;

      // confidence: EMA toward the visibility target; exponential decay on
      // dropout frames (τ documented — the failure-mode test asserts it)
      if (m.present) {
        const a = 1 - Math.exp((-dt * 1000) / cfg.confidenceTauMs);
        confidence += (m.confidenceTarget - confidence) * a;
      } else {
        confidence *= Math.exp((-dt * 1000) / cfg.confidenceDecayTauMs);
      }
      confidence = clamp01(confidence);

      // seated (uses the standing neutral for its fallback condition)
      const sc = seatedCondition(m, neutral);
      const seatedStep = seatedDet.step(sc, frame.tsMs, cfg.extraction);
      if (seatedStep.flipped) {
        // stature axes re-reference to the new posture; the neutral itself
        // is no longer fully trusted until the user recenters
        seatedRef = m.ok ? { statureWorld: m.statureWorld, shoulderNormY: m.shoulderNormY } : null;
        neutralConfidence = Math.min(neutralConfidence, 0.3);
      }

      // provisional neutral: first confident, still dwell auto-captures.
      // If the stream starts mid-motion (walking into frame, sitting down),
      // a best-effort fallback captures once settled (4 s confident +
      // sub-walking speed; unconditionally at 8 s), and the FIRST completed
      // stillness dwell afterwards replaces it — a mid-motion capture must
      // not become a permanent reference (it pegged leanX on seated.mp4).
      if (m.ok && confidence > 0.6) {
        confidentMs += dt * 1000;
        const still = m.speed === null || m.speed < cfg.extraction.motionScale * 0.15;
        if (still && (!neutral || neutralByFallback)) {
          if (provisionalSince === null) provisionalSince = frame.tsMs;
          if (frame.tsMs - provisionalSince >= cfg.provisionalNeutralMs) {
            captureFrom(m, 'provisional');
            neutralByFallback = false;
            provisionalSince = null;
          }
        } else if (!still) {
          provisionalSince = null;
        }
        if (!neutral) {
          const settled = m.speed === null || m.speed < cfg.extraction.motionScale * 0.5;
          if ((confidentMs >= 4000 && settled) || confidentMs >= 8000) {
            if (captureFrom(m, 'provisional')) neutralByFallback = true;
          }
        }
      } else if (!neutral) {
        provisionalSince = null;
      }

      computeRawAxes(m, neutral, seatedStep.seated, seatedRef, cfg.extraction, raw, scratch);
      const shaped = {} as Record<AxisName, number>;
      for (const name of AXIS_NAMES) shaped[name] = shapers[name].step(raw[name], frame.tsMs);

      // stillness: EMA'd keypoint speed, inverted. Held (not zeroed) through
      // short dropouts so a flickering track doesn't read as motion.
      if (m.speed !== null) {
        const a = 1 - Math.exp(-dt / 0.6);
        speedEma = speedEma === null ? m.speed : speedEma + (m.speed - speedEma) * a;
        stillness = clamp01(1 - speedEma / cfg.extraction.motionScale);
      }

      // events (transition-triggered; inhibited at low confidence)
      const events: BodyEvent[] = [];
      const eventsOk = confidence >= cfg.events.minConfidence;
      const tpose =
        eventsOk &&
        shaped.armsOut > cfg.events.recenter.armsOutMin &&
        shaped.armsRaised < cfg.events.recenter.armsRaisedMax;
      if (recenterMachine.step(tpose, frame.tsMs)) {
        if (captureFrom(m, 'explicit')) {
          neutralByFallback = false;
          events.push('recenter');
        }
      }
      if (actionMachine.step(eventsOk ? shaped.handsForward : 0, frame.tsMs)) {
        events.push('action');
      }

      // stroke: per-arm fore-aft wrist oscillation (rowing / periodic
      // motion). Inhibited at low confidence like events; unavailable
      // frames decay the rhythm instead of spiking it.
      // Input landmarks are MIRRORED (the package contract), so the
      // "left" landmark slot holds the user's anatomical RIGHT arm —
      // swap here so ampL/ampR follow the user's own left/right, the
      // same user-side convention as leanX.
      const strokeArmLen = neutral?.armLength ?? 2.2 * m.shoulderWidth;
      const strokeOk = m.ok && eventsOk && strokeArmLen > 1e-3;
      strokeDet.step(
        frame.tsMs,
        strokeOk && m.right.visOk ? (m.right.rLocal.z - m.right.oLocal.z) / strokeArmLen : null,
        strokeOk && m.left.visOk ? (m.left.rLocal.z - m.left.oLocal.z) / strokeArmLen : null,
      );
      const stroke = strokeDet.snapshot(frame.tsMs);

      // swim: torso-wave oscillation of the vertical chest–hip extent
      // (image space). Two defenses against non-kick motion, both
      // measured on fixtures (2026-07-11): (1) a RIGID torso tilted by θ
      // shows extent·cos(θ) — divide the measured tilt back out, so lean
      // cycles cancel geometrically while the wave's CURL compression
      // (what a kick is) survives (lean_fb scored 3 kicks uncorrected);
      // (2) a slow EMA self-reference absorbs posture drift. One scalar —
      // fed to both detector channels.
      let swimSignal: number | null = null;
      if (m.ok && eventsOk && m.shoulderNormY !== null && m.hipNormY !== null) {
        let extent = m.hipNormY - m.shoulderNormY; // image y-down: hips below
        const DEG = Math.PI / 180;
        const tiltP = Math.cos((raw.leanY ?? 0) * cfg.extraction.maxLeanYDeg * DEG);
        const tiltR = Math.cos((raw.leanX ?? 0) * cfg.extraction.maxLeanXDeg * DEG);
        extent /= Math.max(0.7, tiltP * tiltR);
        if (extent > 1e-3) {
          const aRef = 1 - Math.exp((-dt * 1000) / cfg.swim.refTauMs);
          swimRef = swimRef === null ? extent : swimRef + (extent - swimRef) * aRef;
          swimSignal = extent / swimRef - 1;
        }
      }
      swimDet.step(frame.tsMs, swimSignal, swimSignal);
      const swim = swimDet.snapshot(frame.tsMs);
      // v2 (opt-in): same tilt-corrected extent, its own reference and detector, plus the hip-dip source
      let swimV2Out: { active: boolean; count: number; rate: number; phase: number; amp: number } | null = null;
      if (swimV2) {
        let ext2: number | null = null;
        const ok2 = m.ok && eventsOk && m.shoulderNormY !== null && m.hipNormY !== null;
        if (ok2) {
          // Sideways lean: divide out the torso's TRUE roll, read from the world landmarks (unclamped;
          // the original path uses the clamped lean axis, which under-corrects past 15 degrees — one
          // false kick on a real hard-lean tape). Lean toward / away from the camera: the clamped axis;
          // a torso foreshortened to under 60 % of its resting length is ignored inside the detector.
          const DEG2 = Math.PI / 180;
          const vy = m.basis.vy;
          const cosRoll = Math.abs(vy.y) / Math.max(1e-6, Math.hypot(vy.x, vy.y));
          const ly = raw.leanY ?? 0;
          const tP = Math.cos(ly * cfg.extraction.maxLeanYDeg * DEG2);
          ext2 = (m.hipNormY! - m.shoulderNormY!) / Math.max(0.5, tP * cosRoll);
        }
        swimV2.step(frame.tsMs, { ok: ok2 && ext2 !== null, extent: ext2, hipNormY: ok2 ? m.hipNormY : null });
        swimV2Out = swimV2.snapshot();
      }

      // gait: marching knee alternation ('legs') with lateral hip sway as
      // the kneeless fallback ('sway'). The sway DC reference keeps
      // updating whenever hips are measurable — posture drift and slow
      // repositioning pass through the reference instead of counting.
      let marchSignal: number | null = null;
      let swaySignal: number | null = null;
      if (m.ok && eventsOk) {
        if (m.kneeDiff !== null) marchSignal = m.kneeDiff;
        if (m.hipNormX !== null) {
          const widthRef = neutral?.shoulderWidthNorm ?? m.shoulderWidthNorm;
          if (widthRef !== null && widthRef > 1e-4) {
            const x = m.hipNormX / widthRef;
            const aRef = 1 - Math.exp((-dt * 1000) / cfg.gait.sway.refTauMs);
            gaitSwayRef = gaitSwayRef === null ? x : gaitSwayRef + (x - gaitSwayRef) * aRef;
            swaySignal = x - gaitSwayRef;
          }
        }
      }
      gaitDet.step(frame.tsMs, marchSignal, swaySignal);
      const gait = gaitDet.snapshot(frame.tsMs);

      // legs (opt-in): the squat that dives, the fast stand that bursts, hops, and the quality of
      // the kick the swim detector just counted. Reads raw (unshaped) values; emits scalars only.
      const legsOut = legsDet
        ? legsDet.step(frame.tsMs, {
            ok: m.ok && eventsOk,
            crouch: raw.crouch,
            legHeight: m.ok && m.hipsVisible && m.anklesVisible && frame.world
              ? (frame.world[LM.leftAnkle].y + frame.world[LM.rightAnkle].y - frame.world[LM.leftHip].y - frame.world[LM.rightHip].y) / 2
              : null,
            up: m.ok ? m.basis.vy : null,
            neutral: neutral ? neutral.basis : null,
            hipsValid: m.hipsValid,
            armsRaised: raw.armsRaised,
            kickCount: swimV2Out ? swimV2Out.count : swim.count,
            kickAmp: swimV2Out ? Math.min(swimV2Out.amp, 1) : Math.min(swim.ampL, 1),
          })
        : null;

      lastTs = frame.tsMs;
      return {
        v: 1,
        ts: frame.tsMs,
        confidence: quantize(confidence),
        seated: seatedStep.seated,
        stillness: quantize(stillness),
        neutralConfidence: quantize(neutralConfidence),
        axes: {
          leanX: quantize(shaped.leanX),
          leanY: quantize(shaped.leanY),
          crouch: quantize(shaped.crouch),
          tallness: quantize(shaped.tallness),
          armsOut: quantize(shaped.armsOut),
          armsRaised: quantize(shaped.armsRaised),
          handsForward: quantize(shaped.handsForward),
          handPoint: quantize(shaped.handPoint),
        },
        events,
        // per-limb continuity states pass straight through when the host
        // tracking layer provides them (additive, optional)
        ...(frame.tracking ? { tracking: frame.tracking } : {}),
        stroke: {
          active: stroke.active,
          count: stroke.count,
          rate: quantize(stroke.rate),
          phase: quantize(stroke.phase),
          ampL: quantize(stroke.ampL),
          ampR: quantize(stroke.ampR),
        },
        swim: swimV2Out
          ? {
              active: swimV2Out.active,
              count: swimV2Out.count,
              rate: quantize(swimV2Out.rate),
              phase: quantize(swimV2Out.phase),
              amp: quantize(Math.min(swimV2Out.amp, 1)),
              ...(legsOut ? { quality: legsOut.quality } : {}),
            }
          : {
              active: swim.active,
              count: swim.count,
              rate: quantize(swim.rate),
              phase: quantize(swim.phase),
              amp: quantize(Math.min(swim.ampL, 1)),
              ...(legsOut ? { quality: legsOut.quality } : {}),
            },
        gait: {
          active: gait.active,
          count: gait.count,
          cadence: quantize(gait.cadence),
          phase: quantize(gait.phase),
          amp: quantize(gait.amp),
          shift: quantize(gait.shift),
          source: gait.source,
        },
        ...(legsOut ? { legs: legsOut.legs } : {}),
      };
    },

    recenter(): boolean {
      if (!lastMeasure || !lastMeasure.ok) return false;
      return captureFrom(lastMeasure, 'explicit');
    },

    reset(): void {
      extractor.reset();
      seatedDet.reset();
      for (const name of AXIS_NAMES) shapers[name].reset();
      recenterMachine.reset();
      actionMachine.reset();
      strokeDet.reset();
      swimDet.reset();
      swimRef = null;
      if (swimV2) swimV2.reset();
      gaitDet.reset();
      gaitSwayRef = null;
      if (legsDet) legsDet.reset();
      neutral = null;
      seatedRef = null;
      neutralConfidence = 0;
      confidence = 0;
      speedEma = null;
      stillness = 0;
      lastTs = null;
      lastMeasure = null;
      provisionalSince = null;
      confidentMs = 0;
      neutralByFallback = false;
    },

    setConfig(overNew: DeepPartial<BodyInputConfig>): void {
      cfg = mergeConfig(cfg, overNew);
      for (const name of AXIS_NAMES) shapers[name].setConfig(cfg.axes[name]);
      recenterMachine.configure(cfg.events.recenter.holdMs, cfg.events.recenter.refractoryMs);
      actionMachine.configure(cfg.events.action);
      strokeDet.configure(cfg.stroke);
      swimDet.configure(cfg.swim);
      const k2 = cfg.swim.v2 ? JSON.stringify(cfg.swim.v2) : '';
      if (k2 !== swimV2Key) {
        swimV2Key = k2;
        swimV2 = cfg.swim.v2 ? new SwimV2(resolveSwimV2(cfg.swim.v2)) : null;
      }
      gaitDet.configure(cfg.gait);
      // legs: a change of calibration re-configures the running detector (its hop count is kept);
      // switching it off removes it
      const kL = cfg.legs?.on ? JSON.stringify(cfg.legs) : '';
      if (kL !== legsKey) {
        legsKey = kL;
        if (!cfg.legs?.on) legsDet = null;
        else if (legsDet) legsDet.configure(resolveLegs(cfg.legs));
        else legsDet = new LegsDetector(resolveLegs(cfg.legs));
      }
    },

    getConfig(): BodyInputConfig {
      return cfg;
    },

    getDebug(): Record<AxisName, AxisDebug> {
      const out = {} as Record<AxisName, AxisDebug>;
      for (const name of AXIS_NAMES) out[name] = { raw: raw[name], shaped: shapers[name].value };
      return out;
    },

    getNeutral(): NeutralState | null {
      return neutral;
    },

    getMeasure() {
      const m = lastMeasure;
      if (!m) return null;
      return {
        ok: m.ok,
        thighsHorizontal: m.thighsHorizontal,
        anklesForwardRatio: m.anklesForwardRatio,
        legFoldRatio: m.legFoldRatio,
        kneesVisible: m.kneesVisible,
        anklesVisible: m.anklesVisible,
        hipsVisible: m.hipsVisible,
        statureWorld: m.statureWorld,
        armLenMeasured: m.armLenMeasured,
        shoulderWidth: m.shoulderWidth,
      };
    },
  };
}
