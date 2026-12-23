// What the sound reads of a craft, through the kernel's own contract (kernel/craft.ts) and nothing else.
//
// Every craft answers velocity(out) with out.set(x, y, z): `out` must be an engine vector as far as a craft
// needs one (Vec3Like). The first version handed over a plain { x, y, z } under a loose type of its own, the
// compiler said nothing, and in the game the first frame aboard any craft threw from inside the craft
// ("out.set is not a function"): found by the first in-game sortie, 2026-12-20. So this is typed against the
// kernel's Craft, and tested with a craft that answers the way the real ones do.
import type { Craft, Vec3Like } from '../kernel/craft';
import type { CraftNow } from './driver';
import { narrationLevelAtSwitchOn } from './mix';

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
