// What the sound reads of a craft, through the kernel's own contract (kernel/craft.ts) and nothing else.
//
// Every craft answers velocity(out) with out.set(x, y, z): `out` must be an engine vector as far as a craft
// needs one (Vec3Like). The first version handed over a plain { x, y, z } under a loose type of its own, the
// compiler said nothing, and in the game the first frame aboard any craft threw from inside the craft
// ("out.set is not a function"): found by the first in-game sortie, 2026-12-20. So this is typed against the
// kernel's Craft, and tested with a craft that answers the way the real ones do.
import type { Craft, Vec3Like } from '../kernel/craft';
import type { CraftNow } from './driver';
import { narrationLevelAtSwitchOn, OWN_CRAFT_HOLD_M } from './mix';

/** what of a craft the sound reads: all of it read-only */
export type CraftRead = Pick<Craft, 'id' | 'kind' | 'pose' | 'velocity' | 'telemetry'>;

/** a vector of sound's own to hand to Craft.velocity(out) */
export function scratchVector(): Vec3Like {
  return { x: 0, y: 0, z: 0, set(x: number, y: number, z: number) { this.x = x; this.y = y; this.z = z; return this; } };
}

const finite = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : 0);

/** this frame's craft as the driver wants it: where she is, how she moves, her own telemetry */
export function craftNow(c: CraftRead, tmp: Vec3Like): CraftNow {
  const p = c.pose(), v = c.velocity(tmp);
  const t = c.telemetry ? c.telemetry() : null;
  return {
    id: c.id, kind: c.kind, t: t && typeof t === 'object' ? t : {},
    pos: { x: finite(p.x), y: finite(p.y), z: finite(p.z) }, vel: { x: finite(v.x), y: finite(v.y), z: finite(v.z) },
  };
}

/**
 * The player's sound settings as they are NOW in the progress document.
 *
 * `progress.section(name, defaults)` does not hand out the section that is in the document: it makes a new object
 * (the defaults under what was there), puts THAT in the document and returns it. So an object kept from one call is
 * left behind by the next call, by anyone, and by an imported save, which replaces the whole document. The sound
 * kept the one it was given as the game loaded, and went on reading it: a setting written through the document
 * later was not heard until the page was loaded again (found 2026-12-21 by a check in a real browser; the check
 * of today is make/harness/narration-returning.mjs). The settings are read from the document itself, every time.
 */
export function liveSection(progress: { data: unknown }, name: string, fallback: Record<string, unknown>): Record<string, unknown> {
  const all = (progress.data as { sections?: Record<string, unknown> } | null)?.sections;
  const s = all ? all[name] : null;
  return s && typeof s === 'object' ? (s as Record<string, unknown>) : fallback;
}

/**
 * A save with the narration level at ZERO, at the moment the player switches narration on (Lekan, 2026-12-23).
 *
 * 07 owns the switch. Its sheet writes `voiceOn` into the sound section in place, saves, and publishes
 * `settings:change { area: 'sound', key: 'voiceOn', value }` (ui/sources.ts `changed`, called by the Narration
 * switch in ui/logic/gear.ts). That event with `value: true`, with the document agreeing that narration is on, is
 * the player deliberately switching narration on, and it is the ONLY thing this answers: not a save being loaded,
 * not the sheet being opened, not any other setting, not narration being switched off, not the ?soundVoice flag.
 * Then, if the saved level is zero, it is put back to the default (mix.ts narrationLevelAtSwitchOn) in the section
 * that is in the document (the object the sheet itself holds: never through progress.section(), which would put a
 * new object there and cut the sheet off from its own), and the document is saved. A level above zero is left as
 * it is and nothing is written. Returns true when a level was put back.
 *
 * If 07's switch one day puts the level back itself (it may: the same helper, before it calls `changed`), this
 * finds a level above zero and does nothing.
 */
export function narrationSwitchedOn(progress: { data: unknown; save(): void } | null | undefined, ev: { type: string; data: unknown }): boolean {
  if (ev.type !== 'settings:change' || !progress) return false;
  const d = ev.data as { area?: unknown; key?: unknown; value?: unknown } | null;
  if (!d || d.area !== 'sound' || d.key !== 'voiceOn' || d.value !== true) return false;
  const all = (progress.data as { sections?: Record<string, unknown> } | null)?.sections;
  const s = all ? all.sound : null;
  if (!s || typeof s !== 'object') return false;
  const sound = s as Record<string, unknown>;
  if (sound.voiceOn !== true) return false;
  const level = narrationLevelAtSwitchOn(sound.voice);
  if (level === null) return false;
  sound.voice = level;
  progress.save();
  return true;
}

// ------------------------------------------------------------------ how the listener moves

/** a camera that covers ground faster than this between two frames has been cut, not moved (m/s: the fastest thing in the bay does under 200) */
export const CAMERA_CUT_MPS = 400;
/** beyond the distance at which the camera is framing the craft in hand, the camera's own movement comes back in over this many metres, so nothing steps */
export const FRAMING_BLEND_M = 15;

/** the camera's place a frame ago and its own movement, kept between frames */
export interface ListenerMotion { x: number; y: number; z: number; has: boolean; cam: { x: number; y: number; z: number } }
export const newListenerMotion = (): ListenerMotion => ({ x: 0, y: 0, z: 0, has: false, cam: { x: 0, y: 0, z: 0 } });

/**
 * How fast the listener is moving, for the pitch of things passing (graph/placed.ts). The listener's PLACE is the
 * camera's, always; this is only its velocity.
 *
 * While the camera is framing the craft the player has in hand (it is within OWN_CRAFT_HOLD_M of her: the same
 * distance inside which she is heard at her own level, for the same reason), the listener travels WITH HER: its
 * velocity is hers, exactly. The camera's movement round her is framing, not travel. Before 2026-12-23 the velocity
 * was always the camera's own movement from one frame to the next, and every movement of the camera round the
 * aircraft bent the pitch of her own engine: in a flight of 18's played in the game (flight-long-sound-rec-b, the
 * pilot looking back over the tail and forward again: the camera goes round her in a third of a second, 14 m off)
 * the sound's own tape has the listener at 170 m/s beside an aircraft doing 59, and her engine's loops played a
 * fourth flat (0.75) for a quarter of a second, twice. A change of view at speed did the same for a frame or two,
 * because a cut was answered by calling the listener still while she flew on. Now none of these reach the pitch:
 * her own engine is under no shift at all whatever the camera does, and everything else in the world is shifted by
 * how she is really flying past it.
 *
 * With no craft in hand (swimming), or a camera far from her (beyond the held distance and the blend), it is the
 * camera's own movement, smoothed over a tenth of a second, and a cut of the camera is not a movement, as before.
 *
 * @param m     kept by the caller between frames
 * @param at    where the camera is now
 * @param craft the craft in hand as the driver has her this frame (the same place and velocity it gives her sound), or null
 * @param out   written and returned
 */
export function listenerVelocity<T extends { x: number; y: number; z: number }>(m: ListenerMotion, at: { x: number; y: number; z: number }, dt: number, craft: { pos: { x: number; y: number; z: number }; vel: { x: number; y: number; z: number } } | null, out: T): T {
  const cam = m.cam;
  if (m.has && dt > 1e-4) {
    const dx = at.x - m.x, dy = at.y - m.y, dz = at.z - m.z;
    if (Math.hypot(dx, dy, dz) / dt > CAMERA_CUT_MPS) { cam.x = cam.y = cam.z = 0; }
    else { const q = 1 - Math.exp(-dt / 0.1); cam.x += (dx / dt - cam.x) * q; cam.y += (dy / dt - cam.y) * q; cam.z += (dz / dt - cam.z) * q; }
  }
  m.x = at.x; m.y = at.y; m.z = at.z; m.has = true;
  let w = 1; // how much of it is the camera's own movement
  if (craft) {
    const d = Math.hypot(at.x - craft.pos.x, at.y - craft.pos.y, at.z - craft.pos.z);
    w = Math.min(1, Math.max(0, (d - OWN_CRAFT_HOLD_M) / FRAMING_BLEND_M));
  }
  if (w >= 1 || !craft) { out.x = cam.x; out.y = cam.y; out.z = cam.z; }
  else if (w <= 0) { out.x = craft.vel.x; out.y = craft.vel.y; out.z = craft.vel.z; }
  else { out.x = craft.vel.x + (cam.x - craft.vel.x) * w; out.y = craft.vel.y + (cam.y - craft.vel.y) * w; out.z = craft.vel.z + (cam.z - craft.vel.z) * w; }
  return out;
}
