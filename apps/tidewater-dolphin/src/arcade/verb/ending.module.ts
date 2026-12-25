// The ending beat, wired into the page (prompt 01, 2026-12-25). Lekan's decision of that day: "An
// ending lifts the camera above the water, for the ending beat only. The three play framings, the
// follow motion and the waterline shot stay exactly as they are … with a short hold before 07's
// results."
//
//   verb/ending.ts               the beat: when the eye goes up, how long the view is held, when it comes down (pure)
//   src/dolphin/cameraRig.ts     the lift itself (opt-in: ENDING_CAM, beginEndingLift …), laid over the chase pose
//   this file                    the wiring: what the director says on the bus, the place's view, the rig told
//
// It reads, and changes nothing of, other owners' parts:
//   02 The Current   `outing:glide { place }` (the way home is laid to that place), `outing:end`
//                    (the ending, published in the same call that puts up its card)
//   08 The Bay       a place's `finish.face` (the heading of its view) and `finish.look` (from where
//                    it is seen: above or under the water, the eye's height, the tilt), from the
//                    kernel's place registry; a finishing place of the director's own from `arcade.director.bay`
//   the kernel       `hud.card.open === 'ending'` (the results are up or waiting)
// With none of them in the build it does nothing.
//
// WHAT THE INTERFACE NEEDS (07 Glass; the lines are in this lane's handoff): the ending's card is
// put up by 02 at once, and 07 goes to its results at once. For the view to be seen, 07 waits
// `arcade.endingBeat.holdMs()` milliseconds before it shows them (0 when there is no beat), or
// listens for `ending:ready`. Nothing else waits: the outing is already over and recorded.
//
// SWITCHING IT OFF: `?endCam=off` (nothing here is constructed; the chase camera at an ending is
// exactly as it was), or at run time `arcade.endingBeat.enable(false)`.
import { defineModule } from '../kernel';
import type { Arcade } from '../index';
import type { CameraRig } from '../../dolphin/cameraRig';
import { ENDING_CAM } from '../../dolphin/cameraRig';
import { ENDING, EndingBeat, lookOf, type EndingTarget, type ViewLook } from './ending';
import './events';

interface DolphinLike {
  rig: CameraRig;
  state(): { phase: 'swim' | 'air'; x: number; y: number; z: number; yaw: number; waterlineM: number };
}
interface PlaceLike { id: string; x: number; z: number; finish?: { face?: number; look?: unknown } }

/** what the interface and the harness reach through `arcade.endingBeat` */
export interface EndingBeatApi {
  /** Milliseconds the results should still be kept back so that the view is seen (0: show them).
   *  Bounded on the wall clock: never more than ENDING.HOLD_MAX_S from the ending, whatever the
   *  page's frames are doing (a tab in the background runs none) */
  holdMs(): number;
  /** the eye is up, or on its way up or down */
  active(): boolean;
  /** off: no lift at any ending from now on, and one that is up comes down */
  enable(on: boolean): void;
  enabled(): boolean;
  /** for looking at a view without playing an outing to it: raise the eye here, facing `face` (sim yaw, rad) or the camera's own heading; `end()` brings it down */
  look(face?: number | null): boolean;
  end(): void;
  /** from where a finishing place's view is seen, as the beat will treat it (`from` 'above': the eye rises, to `eyeM` and
   *  `upDeg` where the place gives them; 'under': the view is held as it is), and who said so */
  viewFor(place: string): ViewLook;
  /** the whole beat as an outing that ended at `place` just now would make it (the dolphin where it is; no card is put up, so it ends by itself). False if there is no such place */
  rehearse(place: string): boolean;
  state(): Record<string, unknown>;
}

export default defineModule({
  id: 'verb/ending',
  order: 81,
  install(k, a) {
    const arcade = a as Arcade;
    const app = arcade.app as unknown as { dolphin: DolphinLike | null; playerMode: string; cameraWaterHeight?: number };
    const dol = app.dolphin;
    if (!dol || !dol.rig || typeof dol.rig.beginEndingLift !== 'function' || k.flags.get('endCam') === 'off') return;
    const rig = dol.rig;
    let on = true;
    // a player who has asked their system for less motion gets the rise without the turn, and slower
    const gentle = (): boolean => { try { return typeof matchMedia === 'function' && matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return false; } };

    const beat = new EndingBeat({
      begin: (face, look) => rig.beginEndingLift({ face, gentle: gentle(), eyeM: look ? look.eyeM : null, upDeg: look ? look.upDeg : null }),
      settleS: () => rig.endingSettleS(),
      end: () => rig.endEndingLift(),
      cancel: () => rig.cancelEndingLift(),
    });

    // ---- where the way home ends (02 says which place; its view is the place's own)
    let target: EndingTarget | null = null;
    /** when the last outing ended, on the page's wall clock (the results' wait is bounded against it) */
    let endedAtMs = -Infinity;
    const placeOf = (id: string | undefined): EndingTarget | null => {
      if (!id) return null;
      let p: PlaceLike | undefined;
      // the director's own account of where its way home ends comes first: it has moved a place
      // that stood in stone, and turned the point's view to the lighthouse of the world in play
      const dir = (arcade as unknown as { director?: { bay?: { byId?(id: string): PlaceLike | undefined } } }).director;
      try { p = dir && dir.bay && dir.bay.byId ? dir.bay.byId(id) : undefined; } catch { p = undefined; }
      // else the kernel's place registry (08's places; the director names them `place:<id>`)
      if (!p) { try { p = (k.registry.places.byId(id) ?? k.registry.places.byId(id.replace(/^place:/, ''))) as unknown as PlaceLike | undefined; } catch { p = undefined; } }
      if (!p || !Number.isFinite(p.x) || !Number.isFinite(p.z)) return null;
      const face = p.finish && typeof p.finish.face === 'number' && Number.isFinite(p.finish.face) ? p.finish.face : null;
      const v = viewOf(id, p);
      return { id, x: p.x, z: p.z, face, eye: v.from, eyeM: v.eyeM, upDeg: v.upDeg };
    };
    /** from where the place's view is seen: what the place itself says (the director's copy of a place of 08's may not
     *  carry `look`: the kernel's own entry is asked too), else the stand-in */
    function viewOf(id: string, p?: PlaceLike): ViewLook {
      const own = lookOf(id, p && p.finish ? p.finish.look : undefined);
      if (own.said === 'place') return own;
      let reg: PlaceLike | undefined;
      try { reg = (k.registry.places.byId(id) ?? k.registry.places.byId(id.replace(/^place:/, ''))) as unknown as PlaceLike | undefined; } catch { reg = undefined; }
      const r = lookOf(id, reg && reg.finish ? reg.finish.look : undefined);
      return r.said === 'place' ? r : own;
    }
    const here = (): { dolphin: boolean; surface: boolean; x: number; z: number; yaw: number } => {
      const d = dol.state();
      const surface = d.phase === 'swim' && d.waterlineM - d.y <= ENDING_CAM.MAX_DEPTH;
      return { dolphin: on && app.playerMode === 'dolphin', surface, x: d.x, z: d.z, yaw: d.yaw };
    };
    /** the outing has ended (or is rehearsed as ended) at `at`, or nowhere in particular */
    const ended = (at: EndingTarget | null): void => {
      const h = here();
      const was = beat.beats;
      endedAtMs = performance.now();
      beat.onEnd(at ? { id: at.id, face: at.face, eye: at.eye, eyeM: at.eyeM, upDeg: at.upDeg } : null, { dolphin: h.dolphin, surface: h.surface });
      if (beat.beats !== was) k.bus.emit('ending:view', { place: at ? at.id : null, face: at ? at.face : null, eye: at ? at.eye : 'above', lifted: beat.lifted, holdS: Math.round(beat.holdLeftS() * 100) / 100 });
    };

    k.bus.on('outing:glide', (d) => { target = placeOf((d as { place?: string }).place); beat.onGlide(); });
    k.bus.on('outing:end', () => {
      const h = here(), g = target;
      target = null;
      if (!on) return;
      // the view is the place's when the outing ended at it; anywhere else the eye rises where it is
      ended(g && Math.hypot(g.x - h.x, g.z - h.z) <= ENDING.APPROACH_M ? g : null);
    });
    // a leap takes the lens (the waterline shot is its own view above the water)
    k.bus.on('air:start', (d) => { if (!(d as { hop?: boolean }).hop && beat.phase === 'approach') beat.stop(); });

    let wasHold = false;
    k.registry.systems.add({
      id: 'verb/ending', order: 46,
      drive(dt, freeCam) {
        // (the verb's own system, order 45, has told the rig the water at the camera; with ?verb=off nobody has)
        rig.setShotWater(app.cameraWaterHeight ?? 0);
        if (app.playerMode !== 'dolphin') { if (beat.phase !== 'idle' || rig.endingLift().active) { beat.drop(); rig.cancelEndingLift('mode'); } return; }
        const h = here();
        beat.update({ dt, dolphin: h.dolphin && h.surface, x: h.x, z: h.z, yaw: h.yaw, target, cardOpen: k.hud.card.open === 'ending', liftActive: rig.endingLift().active });
        const hold = beat.phase === 'hold';
        if (wasHold && !hold && beat.last === 'held') k.bus.emit('ending:ready', {});
        wasHold = hold;
        // while a card holds the bay the host does not update the rig: the lift goes on over the held scene
        if (!freeCam) rig.stepEndingLift(dt);
      },
    });

    const r2 = (v: number): number => Math.round(v * 100) / 100;
    const state = (): Record<string, unknown> => {
      const l = rig.endingLift();
      return {
        on, phase: beat.phase, t: r2(beat.t), holdLeftS: r2(beat.holdLeftS()), place: beat.place, face: beat.face === null ? null : r2(beat.face), lifted: beat.lifted, last: beat.last, beats: beat.beats,
        target: target ? { id: target.id, face: target.face === null ? null : r2(target.face), eye: target.eye } : null, gentle: gentle(),
        lift: { active: l.active, up: l.up, w: r2(l.w), eye: { x: r2(l.eye.x), y: r2(l.eye.y), z: r2(l.eye.z) }, aboveWaterM: r2(l.aboveWaterM), turnedDeg: Math.round(l.turnedDeg), eyeM: r2(l.eyeM), upDeg: r2(l.upDeg), ended: l.ended, lifts: l.lifts },
      };
    };
    k.registry.state.add('endingBeat', state);

    const api: EndingBeatApi = {
      holdMs: () => Math.max(0, Math.round(Math.min(beat.holdLeftS() * 1000, ENDING.HOLD_MAX_S * 1000 - (performance.now() - endedAtMs)))),
      active: () => rig.endingLift().active,
      enable(v) { on = !!v; if (!on) { beat.stop(); rig.endEndingLift(); } },
      enabled: () => on,
      look(face = null) { return rig.beginEndingLift({ face, gentle: gentle() }); },
      end() { rig.endEndingLift(); },
      viewFor(place) { return viewOf(place); },
      rehearse(place) { const p = placeOf(place); if (!p || !on) return false; ended(p); return true; },
      state,
    };
    (arcade as unknown as { endingBeat: EndingBeatApi }).endingBeat = api;
  },
});
