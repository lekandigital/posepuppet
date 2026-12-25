// Underwater exploration, wired into the page (Tidewater 19).
//
// What lives where:
//   underwater/solids.ts               signed-distance grids of the ruins' real triangles (pure)
//   underwater/build.ts                which instances, a few milliseconds a frame, and the bed that goes with them (pure)
//   underwater/camera.ts               the chase camera's collision at the ruins
//   src/dolphin/sim.ts (opt-in)        setDeep(): the deep layer, the flare, the body's spheres against stone and bed
//   src/input/swimControls.ts (opt-in) setDeepModel(): one arm held out ahead points the nose down (waist-up and seated)
//   src/dolphin/cameraRig.ts (opt-in)  setCollision(): who answers the rig's collision questions
//   this file                          the wiring, the state for the harness, one line of help when first deep
//
// Nothing of the scenery additions, their structure fields, the walker, the boats, the fish or the
// renderer is changed or written to: the additions are read (triangles, matrices, switches), and the
// arcade dolphin and its camera are given a world with depth. With ?deep=off none of this is
// constructed and the dolphin is as it was at game/01-verb.

import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import type { SwimSim, DeepWorld } from '../../dolphin/sim';
import { DEEP_SIM, SIM } from '../../dolphin/sim';
import { RIG, type CameraRig } from '../../dolphin/cameraRig';
import type { CameraCollisionLike } from '../../dolphin/cameraCollision';
import { TidewaterCameraCollision, type CollidersLike, type TidewaterWorldSampler } from '../../dolphin/tidewaterWorld';
import { DEEP_POINT, type DeepControlModel } from '../../input/swimControls';
// (read only: which imported models are solid)
import { MODELS } from '../../additions/SceneryAdditions.js';
import { SolidBuilder, buildBudgetMs, type AdditionsLike } from './build';
import { DeepCameraCollision, DEEP_SWING, type LensLike } from './camera';
import { ruinsOf, type RuinsPlaced } from './site';

interface DolphinLike {
  sim: SwimSim;
  rig: CameraRig;
  controls: { setDeepModel?(m: DeepControlModel | null): void; hudState(): { source: string } };
  camCollision: { addBox(cx: number, cz: number, hx: number, hz: number, rotY: number, yMin: number, yMax: number): void; lastClearanceM?: number };
  host: { boatDock: { x: number; z: number; heading: number } };
  state(): { phase: 'swim' | 'air'; x: number; y: number; z: number; yaw: number; speed: number; waterlineM: number; controlled: boolean };
}

/** what other owners reach through arcade.underwater */
export interface UnderwaterApi {
  /** every solid volume is built and in use */
  ready(): boolean;
  /** the dolphin is in the deep layer (it stays down) */
  deep(): boolean;
  /** 0..1: how far below the surface layer the dolphin is, for sound and light (0 at the layer's top, 1 at 20 m) */
  immersion(): number;
  /** start the state block's extremes again (a route's own minima) */
  resetMin(): void;
  builder: SolidBuilder;
  world: DeepWorld;
  camera: DeepCameraCollision;
}

const r2 = (v: number): number => (Number.isFinite(v) ? Math.round(v * 100) / 100 : 99);

export default defineModule({
  id: 'underwater',
  order: 85, // after the verb (80): it adds to the dolphin the verb has set up
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app as unknown as {
      dolphin: DolphinLike | null; playerMode: string; additions?: AdditionsLike;
      terrainData: { size: number; origin: number; heightAt(x: number, z: number): number };
      reef: { structureAt(x: number, z: number): number } | null; colliders: CollidersLike;
    };
    const dol = app.dolphin;
    const additions = app.additions;
    if (!dol || !dol.sim || typeof dol.sim.setDeep !== 'function' || !additions || !additions.categories) return;
    if (k.flags.get('deep') === 'off') {
      // nothing is constructed; only where the ruins are is said (plain data), so that the same route can be swum
      // on the parent build's behaviour and the two compared
      const off = ruinsOf((additions as unknown as { placed?: Record<string, RuinsPlaced | undefined> }).placed?.drownedTemple, (x, z) => Math.max(app.terrainData.heightAt(x, z), app.reef ? app.reef.structureAt(x, z) : -Infinity), !!additions.enabled.drownedTemple);
      k.registry.state.add('ruins', () => off);
      return;
    }
    const sim = dol.sim, rig = dol.rig;

    // ---- the solid volumes (built a little a frame; a category's height field answers until it is whole)
    const solidModel = (id: string): boolean => !!(MODELS as Record<string, { solid?: boolean }>)[id]?.solid;
    const builder = new SolidBuilder(additions, app.terrainData, app.reef, solidModel);
    builder.syncEnabled();
    if (k.flags.get('deepBuild') === 'now') builder.step(Infinity);
    const set = builder.set;
    const world: DeepWorld = { groundAt: builder.ground, solid: (x, y, z, out) => set.sample(x, y, z, out) };
    sim.setDeep(world);
    dol.controls.setDeepModel?.(DEEP_POINT);
    // (a test hook, only with ?deepTestPlace: a playtest policy puts the dolphin where a frame of an earlier run had it,
    // as it was moving then. As 08's ?bayStart= starts a run beside the colonnade. Nothing in play calls it.)
    if (k.flags.has('deepTestPlace')) {
      (globalThis as unknown as { __deepTestPlace?: (p: { x: number; y: number; z: number; yaw: number; pitch?: number; roll?: number; speed?: number }) => boolean }).__deepTestPlace = (p) => {
        const s = sim.state, v = p.speed ?? 0, pitch = p.pitch ?? 0;
        s.x = p.x; s.y = p.y; s.z = p.z; s.yaw = p.yaw; s.pitch = pitch; s.roll = p.roll ?? 0; s.speed = v;
        s.wvx = Math.sin(p.yaw) * Math.cos(pitch) * v; s.wvy = -Math.sin(pitch) * v; s.wvz = Math.cos(p.yaw) * Math.cos(pitch) * v;
        if (sim.deep) { sim.deep.on = SIM.SURFACE_Y - p.y > DEEP_SIM.LAYER_ON_M; sim.deep.relax = 1; sim.deep.pathN = 0; sim.deep.backing = false; }
        return true;
      };
    }

    // ---- the camera: the host's own collision class over the bed, and the structures at the eye's own depth
    const bed = new TidewaterCameraCollision({ terrain: app.terrainData, terrainHeight: builder.ground } as unknown as TidewaterWorldSampler, app.colliders, RIG.COLLISION_RADIUS, 5);
    // (the moored boat's envelope, as DolphinPlayer gives it to its own; and any box added to that one later is added here too)
    const dock = dol.host.boatDock;
    bed.addBox(dock.x, dock.z, 1.4 + 1.5, 4.6 + 1.5, dock.heading, -3, 3.5);
    const hostAdd = dol.camCollision.addBox.bind(dol.camCollision);
    dol.camCollision.addBox = (cx, cz, hx, hz, rotY, yMin, yMax) => { hostAdd(cx, cz, hx, hz, rotY, yMin, yMax); bed.addBox(cx, cz, hx, hz, rotY, yMin, yMax); };
    const camera = new DeepCameraCollision(bed as CameraCollisionLike, world.solid);
    rig.setCollision(camera);
    // (an experiment, off unless named: where stone would cut the boom shorter than the dolphin's own length, the eye
    // is taken round or above the dolphin to a direction that has room. camera.ts; docs/arcade/19-underwater.md 11)
    if (k.flags.get('deepCam') === 'swing') camera.setSwing(true);

    // ---- the frame
    const debug = k.flags.has('deepDebug');
    let wasDeep = false, told = 0, debugT = 0, touchesSeen = 0, nearUnbuilt = Infinity, clockS = 0, readyS = -1;
    // extremes since the page loaded, or since resetMin() (a 30 Hz sample would miss a one-step touch)
    // (the camera, each under its own name since 2026-12-23: `eye` the eye ITSELF and `near` its lens's near plane, as
    // the page drew with them; `cut` the point the boom was cut at, which until then was published as "eye"; `boomM` the
    // boom allowed in metres; `dist` the eye's distance from the dolphin's middle; `closeS` the seconds it was nearer
    // than the dolphin's own length; `blindS` the seconds stone lay on the line between them)
    const ext = { stone: Infinity, bed: Infinity, eye: Infinity, near: Infinity, cut: Infinity, boom: 1, boomM: Infinity, dist: Infinity, closeS: 0, blindS: 0, maxDepth: 0 };
    k.registry.systems.add({
      id: 'underwater', order: 46,
      update(f) {
        // the volumes: what is nearest the dolphin first, on a share of the frame's own time, harder when unbuilt stone
        // is close (build.ts)
        if (!builder.ready) {
          builder.focus(sim.state.x, sim.state.z);
          nearUnbuilt = builder.nearestUnbuiltM(sim.state.x, sim.state.z);
          builder.step(buildBudgetMs({ frameMs: f.dt * 1000, controlled: app.playerMode === 'dolphin' && dol.state().controlled, nearM: nearUnbuilt }));
          if (builder.ready) { nearUnbuilt = Infinity; readyS = clockS; }
        }
        clockS += f.dt;
        builder.syncEnabled();
        const d = sim.deep;
        if (!d) return;
        ext.stone = Math.min(ext.stone, d.solidClearM); ext.bed = Math.min(ext.bed, d.groundClearM);
        ext.maxDepth = Math.max(ext.maxDepth, -sim.state.y);
        const dolphinMode = app.playerMode === 'dolphin';
        // the camera. This runs after the rig has moved it and the page has drawn with it: the lens is measured as it
        // was drawn; and the collision is told a frame has passed (its next question from the dolphin is the chase
        // boom's) and, for the swing only, whether the player's own look has the view (it is then left alone)
        ext.cut = Math.min(ext.cut, camera.lastCutClearM); ext.boom = Math.min(ext.boom, camera.lastBoom); ext.boomM = Math.min(ext.boomM, camera.lastBoomM);
        if (dolphinMode) {
          camera.measureLens(rig.camera as unknown as LensLike, sim.state);
          const L = camera.lens;
          ext.eye = Math.min(ext.eye, L.eye); ext.near = Math.min(ext.near, L.near); ext.dist = Math.min(ext.dist, L.dist);
          if (sim.state.phase === 'swim') { if (L.dist < DEEP_SWING.SHORT_M) ext.closeS += f.dt; if (!L.sight) ext.blindS += f.dt; }
        }
        let pointer = false;
        if (camera.swinging) { const e = rig.evalState(); pointer = Math.abs(e.orbitYawRad) > DEEP_SWING.POINTER_RAD || Math.abs(e.orbitPitchRad) > DEEP_SWING.POINTER_RAD; }
        camera.advance(f.dt, sim.state, pointer);
        // one line the first times the dolphin is taken deep: how to come back (07 draws toasts; the words are in docs/arcade/19-underwater.md)
        if (d.on && !wasDeep && dolphinMode && told < 2) {
          told++;
          const kb = dol.controls.hudState().source !== 'body';
          k.hud.toast.show({ text: kb ? 'Deep water. The dolphin stays down: S climbs, W dives.' : 'Deep water. The dolphin stays down: lean back to climb.', ms: 3200 });
        }
        if (d.on !== wasDeep) { wasDeep = d.on; k.bus.emit('deep:layer', { on: d.on, depthM: r2(-sim.state.y) }); }
        // the body has just met stone (once per meeting, not per frame of it): for sound, and for the lab's record
        if (d.touches !== touchesSeen) { touchesSeen = d.touches; if (dolphinMode) k.bus.emit('deep:touch', { speed: r2(sim.state.speed), depthM: r2(-sim.state.y), part: d.last.sphere }); }
        if (debug) {
          debugT += f.dt;
          if (debugT > 1) {
            debugT = 0;
            k.hud.toast.show({ text: `depth ${(-sim.state.y).toFixed(1)} m · bed ${r2(sim.state.y - world.groundAt(sim.state.x, sim.state.z))} · body-bed ${r2(d.groundClearM)} · stone ${r2(d.solidClearM)} · boom ${r2(camera.lastBoomM)} m, cut at ${r2(camera.lastCutClearM)} · eye ${r2(camera.lens.eye)}, lens ${r2(camera.lens.near)}${camera.swinging ? ` · swing ${camera.swingState().on ? Math.round(camera.swingState().roundDeg) + '° round ' + Math.round(camera.swingState().upDeg) + '° up' : 'ready'}` : ''}${d.on ? ' · DEEP' : ''}`, ms: 1100 });
          }
        }
      },
    });

    // ---- the harness
    k.registry.state.add('deep', () => {
      const d = sim.deep, s = sim.state;
      const out = {
        ready: builder.ready, built: builder.built, of: builder.total, buildMs: Math.round(builder.ms), sliceMs: r2(builder.worstSliceMs),
        // seconds of play before every volume was whole (-1: not yet); metres to the nearest solid thing with no volume yet (99: none)
        readyS: r2(readyS), nearUnbuilt: r2(nearUnbuilt),
        on: !!d && d.on, relax: d ? r2(d.relax) : 0, depth: r2(-s.y), bed: r2(s.y - world.groundAt(s.x, s.z)),
        bodyBed: d ? r2(d.groundClearM) : 99, stone: d ? r2(d.solidClearM) : 99, touching: !!d && d.touching,
        touches: d ? d.touches : 0, pushes: d ? d.pushes : 0, bedPushes: d ? d.bedPushes : 0, worstPen: d ? r2(d.worstPenM) : 0, roofRefused: d ? d.roofRefused : 0,
        // flights not begun because their arc would have passed through stone (a breach, the verb's leap, a hop: 2026-12-25)
        arcRefused: d ? d.arcRefused : 0,
        // a pinch (stone on two sides, or stone and the bed): steps the step was not made, eased, backed off along the
        // body's own length because the player was steering, set back (a body put in stone); times the way back along
        // the path was taken (the last resort), and whether it is being taken now
        pinch: d ? { holds: d.holds, eased: d.easedOut, backOffs: d.backOffs, backOuts: d.backOuts, wedgeBacks: d.wedgeBacks, backing: d.backing } : null,
        last: d && d.last.sphere >= 0 ? { x: r2(d.last.x), y: r2(d.last.y), z: r2(d.last.z), n: [r2(d.last.nx), r2(d.last.ny), r2(d.last.nz)], sphere: d.last.sphere, t: r2(d.last.t) } : null,
        // the camera, each thing under its own name (2026-12-23): `eye` is the water between stone and the eye ITSELF,
        // `near` between stone and its lens's near plane (negative: in stone), `dist` the eye's distance from the
        // dolphin's middle, `sight` whether the line between them is clear of stone: all as the page last drew.
        // `cut` is the water round the point the boom was cut at (what `eye` named until 2026-12-23: where the rig
        // steers the eye, not where it is); `boom` the share of the boom stone allowed, `boomM` the boom allowed in
        // metres of the `wantM` the rig wanted. `mode`: 'default', or 'swing' with ?deepCam=swing (an experiment)
        cam: {
          boom: r2(camera.lastBoom), boomM: r2(camera.lastBoomM), wantM: r2(camera.lastWantM), cut: r2(camera.lastCutClearM),
          eye: r2(camera.lens.eye), near: r2(camera.lens.near), dist: r2(camera.lens.dist), sight: camera.lens.sight,
          booms: camera.stats.boom, eyes: camera.stats.eye, sights: camera.stats.sight, mode: camera.swinging ? 'swing' : 'default',
          ...(camera.swinging ? { swing: { on: camera.swingState().on, roundDeg: Math.round(camera.swingState().roundDeg), upDeg: Math.round(camera.swingState().upDeg), ...camera.swingStats } } : {}),
        },
        // the extremes since the page loaded (or arcade.underwater.resetMin()); closeS and blindS are seconds, summed
        min: { stone: r2(ext.stone), bodyBed: r2(ext.bed), eye: r2(ext.eye), near: r2(ext.near), cut: r2(ext.cut), boom: r2(ext.boom), boomM: r2(ext.boomM), dist: r2(ext.dist), closeS: r2(ext.closeS), blindS: r2(ext.blindS), maxDepth: r2(ext.maxDepth) },
        asked: set.stats.asked, near: set.stats.near,
      };
      return out;
    });

    // ---- where the ruins are in THIS world (the placement is deterministic but world by world): what a
    // route is laid from. Static; read by policies as s.arcade.ruins.
    // (over the BARE bed: the seabed and Tidewater's own reef. builder.ground still counts a category's height field
    // until its volumes are built, and the temple's "floor" would be its roof's top: seen in 09's first play, 2026-12-20)
    const bare = (x: number, z: number): number => Math.max(app.terrainData.heightAt(x, z), app.reef ? app.reef.structureAt(x, z) : -Infinity);
    const ruins = ruinsOf((additions as unknown as { placed?: Record<string, RuinsPlaced | undefined> }).placed?.drownedTemple, bare, !!additions.enabled.drownedTemple);
    k.registry.state.add('ruins', () => ruins);

    const api: UnderwaterApi = {
      ready: () => builder.ready,
      deep: () => !!sim.deep && sim.deep.on,
      immersion: () => Math.min(1, Math.max(0, (SIM.SURFACE_Y - sim.state.y - DEEP_SIM.LAYER_OFF_M) / (20 - DEEP_SIM.LAYER_OFF_M))),
      resetMin: () => { ext.stone = Infinity; ext.bed = Infinity; ext.eye = Infinity; ext.near = Infinity; ext.cut = Infinity; ext.boom = 1; ext.boomM = Infinity; ext.dist = Infinity; ext.closeS = 0; ext.blindS = 0; ext.maxDepth = 0; },
      builder, world, camera,
    };
    (arcade as unknown as { underwater: UnderwaterApi }).underwater = api;
  },
});

declare module '../kernel/events' {
  interface ArcadeEvents {
    /** the dolphin went below the squat's depth and will stay down (on), or came back up out of that layer (off) */
    'deep:layer': { on: boolean; depthM: number };
    /** the dolphin's body has just met stone (a column, a wall, a roof): its speed (m/s), its depth, and which part
     *  (0 nose, 1 chest, 2 back, 3 dorsal fin, 4 flukes). Once per meeting. */
    'deep:touch': { speed: number; depthM: number; part: number };
  }
}
