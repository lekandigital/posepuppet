// The real driver on the counting stand-in: one place where the tests build it, move its clock and
// say what the world is. Nothing of the driver, the parts, the graph or the engine voice is faked.
import { ArcadeAudio, type AudioWorld, type CraftNow } from '../../../src/arcade/audio/driver';
import { Bank } from '../../../src/arcade/audio/graph/core';
import type { Listener } from '../../../src/arcade/audio/graph/placed';
import { DEFAULT_SETTINGS, type AudioSettings } from '../../../src/arcade/audio/mix';
import type { SoundManifest } from '../../../src/arcade/audio/manifest';
import { FakeContext, fakeFetcher, readManifest, seeded } from './_fakeaudio';

export interface Rig {
  ctx: FakeContext; audio: ArcadeAudio; manifest: ReturnType<typeof readManifest>;
  world: { craft: CraftNow | null; blocks: Record<string, Record<string, unknown> | null>; places: Record<string, { x: number; y: number; z: number }> };
  listener: Listener;
  ms: number;
  emit(type: string, data?: Record<string, unknown>): string[];
  step(seconds: number, dt?: number, each?: (t: number) => void): void;
  heardSince(n: number): string[];
}

/** `groups`: 'all' (everything decoded, as most tests want), 'core' (only what the game fetches at its start: the rest
 *  loads when a part first wants it, as in the game), or a list. `opts.manifest` edits this rig's own copy of the
 *  manifest (a build without some sounds, or with labelled fixtures); `opts.failFiles` are files whose fetch fails. */
export async function makeRig(settings: Partial<AudioSettings> = {}, groups: string[] | 'all' | 'core' = 'all', seed = 7, opts: { manifest?: (m: SoundManifest) => void; failFiles?: string[] } = {}): Promise<Rig> {
  const ctx = new FakeContext();
  const manifest = readManifest();
  opts.manifest?.(manifest);
  const fetchFake = fakeFetcher(manifest), fail = new Set(opts.failFiles ?? []);
  const bank = new Bank(ctx as unknown as BaseAudioContext, manifest, 'base/', (url) => (fail.has(url.replace(/^base\//, '')) ? Promise.reject(new Error('a fetch made to fail by the test')) : fetchFake(url)));
  const rig = { ms: 0 } as Rig;
  rig.world = { craft: null, blocks: {}, places: { temple: { x: 120, y: -14, z: 300 } } };
  const world: AudioWorld = {
    craft: () => rig.world.craft,
    block: (n) => rig.world.blocks[n] ?? null,
    place: (id) => rig.world.places[id] ?? null,
    swimmer: () => (rig.world.craft ? null : { x: rig.listener.x, y: rig.listener.y, z: rig.listener.z, speed: 3 }),
  };
  const audio = new ArcadeAudio(ctx as unknown as BaseAudioContext, bank, world, { ...DEFAULT_SETTINGS, ...settings }, seeded(seed), () => rig.ms);
  for (const g of groups === 'all' ? bank.groups() : groups === 'core' ? audio.coreGroups() : groups) await bank.load(g);
  rig.ctx = ctx; rig.audio = audio; rig.manifest = manifest;
  rig.listener = { x: 0, y: 2, z: 0, vx: 0, vy: 0, vz: 0, fx: 0, fz: -1, underwater: false, depth: 0 };
  rig.emit = (type, data = {}) => {
    const n = audio.heard.length;
    audio.onEvent({ type, t: ctx.currentTime, ms: rig.ms, data });
    return audio.heard.slice(n).map((h) => h.id);
  };
  rig.step = (seconds, dt = 1 / 60, each) => {
    const n = Math.round(seconds / dt);
    for (let i = 0; i < n; i++) {
      each?.(ctx.currentTime);
      ctx.advance(dt); rig.ms += dt * 1000;
      audio.frame(dt, rig.listener);
    }
  };
  rig.heardSince = (n) => audio.heard.slice(n).map((h) => h.id);
  return rig;
}

/** what prompt 04's telemetry looks like (the fields the sound reads), for a moment of a sortie */
export function flyTelemetry(o: Partial<{ engine: boolean; starting: boolean; rev: number; power: number; load: number; mode: string; kmh: number; planing: number; spray: number; view: string; airKmh: number }> = {}): Record<string, unknown> {
  const rev = o.rev ?? 0.15;
  return { engine: o.engine ?? true, starting: o.starting ?? false, rev, power: o.power ?? 0, load: o.load ?? 0.1, mode: o.mode ?? 'water', kmh: o.kmh ?? 0, planing: o.planing ?? 0, spray: o.spray ?? 0, waterDrag: 0.3, view: o.view ?? 'chase', air: { kmh: o.airKmh ?? o.kmh ?? 0, fromDeg: 0, windKmh: 10, windFromDeg: 0 }, rpm: 2200 * rev, engineRpm: 2200 * rev };
}
