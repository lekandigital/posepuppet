// Playtest harness — the PosePuppet signal chain run offline, outside any page.
//
// Same order as packages/pose-runtime/src/runtime.ts onDetect():
//   [mirror] → Predictive Pose Continuity → @bodyarcade/body-input core → BodySignal
// No wall clock: every timestamp comes from the frames, so a tape run twice gives the
// same signals byte for byte. Bundled for Node by tools/playtest/lib/bundle.mjs.

import { createBodyInputCore, canonicalStreamJSON } from '../../../packages/body-input/src/index';
import type { BodySignal, BodyInputConfig, DeepPartial, LandmarkPoint, TrackingState } from '../../../packages/body-input/src/index';
import { PoseContinuity } from '../../../packages/pose-runtime/src/continuity';
import { mirrorNorm, mirrorWorld } from '../../../packages/pose-runtime/src/mirror';

export interface RawFrame {
  tsMs: number;
  world: LandmarkPoint[] | null;
  norm: LandmarkPoint[] | null;
}

export interface OfflineOptions {
  /** true for raw MediaPipe output (video extraction); synthetic frames are produced already mirrored */
  mirror?: boolean;
  /** Predictive Pose Continuity on (the runtime default) */
  ppc?: boolean;
  config?: DeepPartial<BodyInputConfig>;
}

export interface OfflineResult {
  signals: BodySignal[];
  /** per frame: did continuity carry a frame the detector missed / was it predicted */
  ppc: { present: boolean; carried: boolean; states: Record<string, string> }[];
}

export function landmarksToSignals(frames: RawFrame[], opts: OfflineOptions = {}): OfflineResult {
  const mirror = opts.mirror ?? false;
  const ppcOn = opts.ppc ?? true;
  const core = createBodyInputCore(opts.config);
  const cont = new PoseContinuity();
  cont.enabled = ppcOn;
  const mW: LandmarkPoint[] = [];
  const mN: LandmarkPoint[] = [];
  const signals: BodySignal[] = [];
  const ppc: OfflineResult['ppc'] = [];
  for (const f of frames) {
    let world = f.world;
    let norm = f.norm;
    if (world && norm && mirror) {
      norm = mirrorNorm(norm, mN);
      world = mirrorWorld(world, mW);
    }
    const c = cont.apply(world, norm, f.tsMs);
    const tracking: Record<string, TrackingState> = {};
    const states: Record<string, string> = {};
    for (const s of cont.states()) {
      tracking[s.name] = s.state.toLowerCase() as TrackingState;
      states[s.name] = s.state;
    }
    const sig = core.push({
      tsMs: f.tsMs,
      world: c ? c.world : null,
      norm: c ? c.norm : null,
      tracking: ppcOn ? (tracking as never) : undefined,
    });
    signals.push(JSON.parse(JSON.stringify(sig)) as BodySignal);
    ppc.push({ present: !!f.world, carried: !f.world && !!c, states });
  }
  return { signals, ppc };
}

export { canonicalStreamJSON };

/** The same chain, one frame at a time (closed-loop play: the next frame depends on the game). */
export function createChain(opts: OfflineOptions = {}): { push(f: RawFrame): BodySignal } {
  const mirror = opts.mirror ?? false;
  const ppcOn = opts.ppc ?? true;
  const core = createBodyInputCore(opts.config);
  const cont = new PoseContinuity();
  cont.enabled = ppcOn;
  const mW: LandmarkPoint[] = [];
  const mN: LandmarkPoint[] = [];
  return {
    push(f: RawFrame): BodySignal {
      let world = f.world;
      let norm = f.norm;
      if (world && norm && mirror) {
        norm = mirrorNorm(norm, mN);
        world = mirrorWorld(world, mW);
      }
      const c = cont.apply(world, norm, f.tsMs);
      const tracking: Record<string, TrackingState> = {};
      for (const s of cont.states()) tracking[s.name] = s.state.toLowerCase() as TrackingState;
      const sig = core.push({
        tsMs: f.tsMs,
        world: c ? c.world : null,
        norm: c ? c.norm : null,
        tracking: ppcOn ? (tracking as never) : undefined,
      });
      return JSON.parse(JSON.stringify(sig)) as BodySignal;
    },
  };
}
