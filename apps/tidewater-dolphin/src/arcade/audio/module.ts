// The arcade layer's sound in the game (06 Sound): the adapter between the kernel and the driver.
//
// It does four things and nothing else:
//   1. attaches ONE driver to the kernel's sound seam (kernel.sound.attach): every bus event reaches
//      it as published, and it is called once a frame with the listener;
//   2. gives the driver its world, read-only: the craft in hand's telemetry(), pose() and
//      velocity(), other owners' state blocks by name, a place by id. It calls nothing that moves
//      anything, and reads nothing from a model;
//   3. plays into the audio context that already exists: Tidewater's own soundscape makes one on
//      the player's first click (app.audio.ctx), and the arcade's sound starts in that same context
//      on that same click. Its volume and its mute (the M key; prompt 07's Sound switch) are
//      mirrored every frame, under the player's own levels in progress.section('sound');
//   4. keeps quiet when it should: nothing is constructed under ?noAudio; the way to the device
//      closes while the page is hidden; the world's sound waits while a card has the game stopped.
//
// ?noAudio&soundProbe is for automated play: the whole engine runs in a context of its own with
// the way to the device held shut, so a harness run (which always says ?noAudio) can still measure
// what would have been heard and when.

import { defineModule } from '../kernel';
import type { Envelope } from '../kernel/bus';
import type { Arcade } from '../index';
import { ArcadeAudio, type AudioWorld, type CraftNow } from './driver';
import { Bank } from './graph/core';
import { OnsetProbe } from './graph/onset';
import type { Listener } from './graph/placed';
import type { SoundManifest } from './manifest';
import { readSettings, type AudioSettings } from './mix';

/** what is read of Tidewater's own soundscape (vendor/tidewater/src/audio/SoundScape.js); never written */
interface HostAudio { ctx?: AudioContext | null; muted?: boolean; volume?: number }
interface CraftLike { id: string; kind: string; pose(): { x: number; y: number; z: number }; velocity(out: { x: number; y: number; z: number }): { x: number; y: number; z: number }; telemetry?(): Record<string, unknown> }

/** the keys prompt 07's gear sheet binds (ui/logic/gear.ts SOUND_DEFAULTS); `world`, `voice`, `voiceOn` are read when present */
const SECTION_DEFAULTS = { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false };

export default defineModule({
  id: 'audio',
  order: 90, // after every owner whose state blocks and craft it reads
  install(k, a) {
    const arcade = a as Arcade;
    if (typeof window === 'undefined' || typeof AudioContext === 'undefined') return;
    const probing = k.flags.has('soundProbe');
    const silent = k.sound.disabled; // ?noAudio
    if (silent && !probing) return; // ?noAudio: no context, no nodes, no files

    const app = arcade.app as unknown as { audio?: HostAudio | null; camera: Arcade['app']['camera']; cameraWaterHeight?: number; playerMode: string };
    const base = `${import.meta.env.BASE_URL}audio/arcade/`;
    const section = arcade.progress.section<Record<string, unknown>>('sound', { ...SECTION_DEFAULTS });
    let audio: ArcadeAudio | null = null;
    let onset: OnsetProbe | null = null;
    let phase: 'waiting' | 'loading' | 'running' | 'failed' = 'waiting';
    let why = silent ? 'probe' : 'waiting for the first click (Tidewater\'s own sound makes the context)';
    let own = false;
    let seamMuted = false;
    let paused = false;
    let settingsKey = '';
    let settingsIn = 0;
    const vel = { x: 0, y: 0, z: 0 }, last = { x: 0, y: 0, z: 0, has: false };
    const tmp = { x: 0, y: 0, z: 0 };

    const settings = (): AudioSettings => {
      const s = readSettings(section.data);
      if (k.flags.has('soundQuiet')) s.quieter = true;
      if (k.flags.has('soundVoice')) s.voiceOn = true;
      if (k.flags.has('soundPteroVoice')) s.pteranodonVoice = true;
      return s;
    };

    const world: AudioWorld = {
      craft(): CraftNow | null {
        const c = app.playerMode === 'arcade' ? (arcade.fleet.active as unknown as CraftLike | null) : null;
        if (!c) return null;
        const p = c.pose(), v = c.velocity(tmp);
        return { id: c.id, kind: c.kind, t: c.telemetry ? c.telemetry() : {}, pos: { x: p.x, y: p.y, z: p.z }, vel: { x: v.x, y: v.y, z: v.z } };
      },
      block(name: string): Record<string, unknown> | null {
        if (!k.registry.state.names().includes(name)) return null;
        const b = k.registry.state.snapshot([name])[name];
        return b && typeof b === 'object' ? (b as Record<string, unknown>) : null;
      },
      place(id: string) {
        const p = k.registry.places.byId(id);
        if (!p) return null;
        const at = p.follow ? p.follow() : null;
        return at ? { x: at.x, y: at.y, z: at.z } : { x: p.x, y: p.y, z: p.z };
      },
      swimmer() { return swim; },
    };
    let swim: { x: number; y: number; z: number; speed: number } | null = null;

    const start = (): void => {
      let ctx: AudioContext | null = null;
      if (silent || k.flags.has('soundAuto')) {
        // automated play: a context of our own (the harness lets one start without a click)
        try { ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' }); own = true; } catch { ctx = null; }
      } else {
        const host = app.audio ?? null;
        if (host && host.ctx) ctx = host.ctx; // made by Tidewater's soundscape on the player's first click
      }
      if (!ctx) return;
      phase = 'loading'; why = 'reading the manifest';
      const use = ctx;
      fetch(`${base}manifest.json`).then((r) => { if (!r.ok) throw new Error(`manifest.json: ${r.status}`); return r.json() as Promise<SoundManifest>; }).then((manifest) => {
        const bank = new Bank(use, manifest, base);
        audio = new ArcadeAudio(use, bank, world, settings());
        if (silent) audio.core.output(false, 0);
        if (probing) {
          onset = new OnsetProbe(use, audio.core.bus.effects);
          audio.onPlayed = (id, by, scheduledMs, eventMs, plain) => { if (plain && by !== 'frame') onset?.arm(by, id, eventMs, scheduledMs); };
          (window as unknown as Record<string, unknown>).__TW_SOUND = api;
        }
        phase = 'running'; why = '';
        void audio.loadCore();
        if (own && use.state !== 'running') void use.resume().catch(() => { why = 'the browser has not let the context start'; });
      }).catch((err) => { phase = 'failed'; why = String(err && (err as Error).message || err); console.warn('[arcade audio] not started:', err); });
    };

    const frame = (dt: number, at: { x: number; y: number; z: number; underwater: boolean; depth: number }): void => {
      if (!audio) { if (phase === 'waiting') start(); return; }
      // ---- the listener: where the seam says, facing and moving as the game's camera does
      const e = app.camera.matrixWorldInverse.elements;
      if (last.has && dt > 1e-4) {
        const dx = at.x - last.x, dy = at.y - last.y, dz = at.z - last.z;
        // a cut of the camera is not a movement: it must not bend the pitch of everything for a frame
        // (the fastest thing in the bay does under 200 m/s)
        if (Math.hypot(dx, dy, dz) / dt > 400) { vel.x = vel.y = vel.z = 0; }
        else { const q = 1 - Math.exp(-dt / 0.1); vel.x += (dx / dt - vel.x) * q; vel.y += (dy / dt - vel.y) * q; vel.z += (dz / dt - vel.z) * q; }
      }
      last.x = at.x; last.y = at.y; last.z = at.z; last.has = true;
      const l: Listener = { x: at.x, y: at.y, z: at.z, vx: vel.x, vy: vel.y, vz: vel.z, fx: -e[2], fz: -e[10], underwater: at.underwater, depth: at.depth };
      // ---- the host's own volume and mute, the seam's mute, the player's levels
      const host = app.audio ?? null;
      audio.setMaster(host && typeof host.volume === 'number' ? host.volume : 0.8, !!(host && host.muted) || seamMuted);
      settingsIn -= dt;
      if (settingsIn <= 0) {
        settingsIn = 0.25;
        const s = settings(), key = JSON.stringify(s);
        if (key !== settingsKey) { settingsKey = key; audio.setSettings(s); }
      }
      audio.core.hold(paused);
      audio.frame(dt, l);
    };

    const onEvent = (ev: Envelope): void => { audio?.onEvent(ev as unknown as { type: string; t: number; ms: number; data: unknown }); };

    if (!silent) {
      k.sound.attach({ onEvent, update: frame, setMuted: (m) => { seamMuted = m; }, dispose: () => { audio?.core.output(false, 0.05); } });
    } else {
      // ?noAudio&soundProbe: the seam is closed, so the same two calls are made from the bus and a system
      k.bus.onAny(onEvent);
    }
    k.registry.systems.add({
      id: 'audio', order: 96,
      update(f) {
        paused = f.paused;
        swim = f.player.kind === 'swim' ? { x: f.player.x, y: f.player.y, z: f.player.z, speed: f.player.speed } : null;
        if (silent) {
          const cam = app.camera.position, wh = app.cameraWaterHeight ?? 0;
          frame(f.dt, { x: cam.x, y: cam.y, z: cam.z, underwater: cam.y < wh, depth: Math.max(0, wh - cam.y) });
        }
      },
    });

    // the page hidden: no frames come, so nothing could steer a loop; the way to the device closes until it is back
    document.addEventListener('visibilitychange', () => { audio?.core.output(!document.hidden && !silent, 0.12); });

    const api = {
      get driver(): ArcadeAudio | null { return audio; },
      get onset(): OnsetProbe | null { return onset; },
      state: (): Record<string, unknown> => (audio ? { ...audio.state(), phase, own, silent, device: onset ? onset.deviceMs() : null, sampleRate: audio.core.ctx.sampleRate } : { phase, why, silent }),
    };
    (arcade as unknown as Record<string, unknown>).audio = api;
    k.registry.state.add('audio', api.state);
  },
});
