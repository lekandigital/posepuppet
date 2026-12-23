// A real world for the offline player (Tidewater 19): the bay of _world.ts with the dolphin's sampler,
// obstacle correction, the world with depth, and the chase camera's own collision, wired as
// src/arcade/underwater/module.ts wires them in the page.
import { buildWorld, samplerFor, obstaclesFor, solidsFor, type World } from './_world';
import { TidewaterCameraCollision, type TidewaterWorldSampler } from '../../../src/dolphin/tidewaterWorld';
import { RIG } from '../../../src/dolphin/cameraRig';
import { DeepCameraCollision, DEEP_SWING, type LensLike } from '../../../src/arcade/underwater/camera';
import { ruinsOf } from '../../../src/arcade/underwater/site';
import type { SolidSet } from '../../../src/arcade/underwater/solids';
import type { DeepWorld, SimState } from '../../../src/dolphin/sim';
import type { OfflineWorld } from '../verb/_loop';

export interface Stage {
  w: World;
  set: SolidSet;
  deep: DeepWorld;
  ruins: Record<string, unknown> | null;
  /** an OfflineWorld for playOffline: `deep: false` is the parent build (the composite max-height field, the host's camera collision) */
  world(o?: { deep?: boolean; start?: OfflineWorld['start'] }): OfflineWorld & { cam: { minEyeStone: number; minEyeBed: number; minBoom: number; frames: number; eyeInStone: number; reset(): void } };
}

let stage: Stage | null = null;
export async function makeStage(): Promise<Stage> {
  if (stage) return stage;
  const w = await buildWorld();
  const sampler = samplerFor(w);
  const { set } = solidsFor(w);
  const deep: DeepWorld = { groundAt: w.bareGround, solid: (x, y, z, out) => set.sample(x, y, z, out) };
  const ruins = ruinsOf(w.additions.placed.drownedTemple as never, w.bareGround, true);
  const n = { x: 0, y: 0, z: 0 };
  stage = {
    w, set, deep, ruins,
    world(o = {}) {
      const on = o.deep !== false;
      // the camera: with the layer, the bed and the solids; without it, the host's own class over the composite field
      const bed = new TidewaterCameraCollision((on ? { terrain: w.terrain, terrainHeight: w.bareGround } : sampler) as unknown as TidewaterWorldSampler, w.colliders, RIG.COLLISION_RADIUS, 5);
      const deepCam = on ? new DeepCameraCollision(bed, deep.solid) : null;
      const cam = { minEyeStone: Infinity, minEyeBed: Infinity, minBoom: 1, frames: 0, eyeInStone: 0, reset() { cam.minEyeStone = Infinity; cam.minEyeBed = Infinity; cam.minBoom = 1; cam.frames = 0; cam.eyeInStone = 0; } };
      return {
        sampler, deep: on ? deep : undefined, obstacles: obstaclesFor(w),
        start: o.start ?? { x: 0, y: -2.5, z: 66, yaw: Math.PI },
        state: () => ({ ruins }),
        camera: (deepCam ?? bed) as never,
        // (as module.ts publishes them: `eye` the eye itself, `near` its lens's near plane, `cut` the point the boom was cut at)
        deepExtra: () => (deepCam ? { cam: { boom: deepCam.lastBoom, boomM: deepCam.lastBoomM, wantM: deepCam.lastWantM, cut: deepCam.lastCutClearM, eye: deepCam.lens.eye, near: deepCam.lens.near, dist: deepCam.lens.dist, sight: deepCam.lens.sight, booms: deepCam.stats.boom, eyes: deepCam.stats.eye, sights: deepCam.stats.sight, mode: deepCam.swinging ? 'swing' : 'default' } } : {}),
        // the eye as it actually was this frame, measured against the REAL stone and the real bed (whatever the collision believed)
        onFrame: (c: { x: number; y: number; z: number }, _s: SimState, _t?: number, view?: { camera: unknown; rig: unknown; dt: number }) => {
          cam.frames++;
          // (as module.ts does after the rig has moved the camera: the lens measured, and a frame told to the collision)
          if (deepCam && view) {
            deepCam.measureLens(view.camera as LensLike, _s);
            let pointer = false;
            if (deepCam.swinging) { const e = (view.rig as { evalState(): { orbitYawRad: number; orbitPitchRad: number } }).evalState(); pointer = Math.abs(e.orbitYawRad) > DEEP_SWING.POINTER_RAD || Math.abs(e.orbitPitchRad) > DEEP_SWING.POINTER_RAD; }
            deepCam.advance(view.dt, _s, pointer);
          }
          const d = set.sample(c.x, c.y, c.z, n);
          if (d < cam.minEyeStone) cam.minEyeStone = d;
          if (d < 0.1) cam.eyeInStone++;
          const b = c.y - w.bareGround(c.x, c.z);
          if (b < cam.minEyeBed) cam.minEyeBed = b;
          if (deepCam && deepCam.lastBoom < cam.minBoom) cam.minBoom = deepCam.lastBoom;
        },
        cam,
      };
    },
  };
  return stage;
}
