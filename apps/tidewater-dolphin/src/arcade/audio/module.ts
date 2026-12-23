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
import { craftNow, listenerVelocity, liveSection, narrationSwitchedOn, newListenerMotion, scratchVector, type CraftRead } from './adapter';
import { ArcadeAudio, type AudioWorld, type CraftNow } from './driver';
import { Bank } from './graph/core';
import { OnsetProbe } from './graph/onset';
import type { Listener } from './graph/placed';
import type { SoundManifest } from './manifest';
import { BESIDE_TIDEWATER_DB, readSettings, type AudioSettings } from './mix';
import { narrationFor, VoiceCues } from './parts/voice';

// Two events of sound's own, published only under ?soundProbe: a few plain numbers every five seconds, so that any
// harness run holds the sound's census. Nobody else need listen to them.
//
// THE BULK IS NOT ON THE BUS. The tape (the craft's telemetry twenty times a second, the events, the listener) and the
// detail of the measurements (the state block, each confirmation's onset) were first published here as one long
// string each. The kernel keeps the last events in a ring that the playtest harness copies into every sample a policy
// asks `bus` for, so those strings were copied five times a second: sample files of 60 to 140 MB for a two-minute run,
// and two three-minute runs whose record the harness could not write at all (found 2026-12-20). They now go, when
// ?soundTapeTo=<port> is given, to a receiver on this machine (make/tape-receiver.mjs, 127.0.0.1 only); without one
// they are kept in the page (window.__TW_SOUND.record(), the last hour).
declare module '../kernel/events' {
  interface ArcadeEvents {
    /** five seconds of tape were taken: up to what time on the sound's clock, and how many frames */
    'audio:tape': { to: number; frames: number };
    /** the sound's census at that moment: plain numbers only */
    'audio:probe': { t: number; phase: string; faults: number; sources: number; nodes: number; shots: number; loops: number; started: number; ended: number; events: number; under: number; memory: number | null; sent: number };
  }
}

/** what is read of Tidewater's own soundscape (vendor/tidewater/src/audio/SoundScape.js); never written */
interface HostAudio { ctx?: AudioContext | null; muted?: boolean; volume?: number }

/** the keys prompt 07's gear sheet binds (ui/logic/gear.ts SOUND_DEFAULTS); `world`, `voice` and `voiceOn` are read when present */
const SECTION_DEFAULTS = { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false };

export default defineModule({
  id: 'audio',
  order: 90, // after every owner whose state blocks and craft it reads
  install(k, a) {
    const arcade = a as Arcade;
    // A rule about the SAVE, not a sound, so it holds whatever the audio is doing (before the first click, with
    // ?noAudio, in a browser with no audio at all): when the player switches narration on in the settings sheet and
    // the saved narration level is zero, the level is put back to the default (Lekan, 2026-12-23: adapter.ts
    // narrationSwitchedOn). The seam receives the event before this listener. Read the switch after restoration.
    let levelsRestored = 0;
    const cues = new VoiceCues();
    let syncSwitch: (() => void) | undefined;
    k.bus.onAny((ev) => {
      if (narrationSwitchedOn(arcade.progress, ev)) levelsRestored++;
      if ((ev.type as string) !== 'settings:change') return;
      const data = ev.data as { area?: string; key?: string } | null;
      if (data?.area === 'sound' && data.key === 'voiceOn') syncSwitch?.();
    });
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
    const vel = { x: 0, y: 0, z: 0 }, motion = newListenerMotion();
    const tmp = scratchVector();
    // a fault of sound's own must never stop the game: it is caught, counted and said, and after half a second of
    // nothing but faults the sound closes its output and stands down (phase 'failed', with the reason in the state block)
    let faults = 0, faultRun = 0, faultWhy = '';
    const fault = (where: string, err: unknown): void => {
      faults++; faultRun++;
      if (faults === 1) { faultWhy = `${where}: ${String((err as Error)?.message ?? err)}`; console.error('[arcade audio] a fault in sound (the game goes on):', err); }
      if (faultRun >= 30 && phase !== 'failed') { phase = 'failed'; why = `stood down after repeated faults (${faultWhy})`; try { audio?.core.output(false, 0.05); } catch { /* a closed context */ } }
    };

    const settings = (): AudioSettings => {
      // from the document itself, each time: an object kept from progress.section() is left behind by the next call (adapter.ts)
      const s = readSettings(liveSection(arcade.progress, 'sound', section.data));
      if (k.flags.has('soundQuiet')) s.quieter = true;
      if (k.flags.has('soundPteroVoice')) s.pteranodonVoice = true;
      return s;
    };

    syncSwitch = () => {
      const s = settings();
      if (!s.voiceOn) cues.opening = null;
      audio?.setSettings(s);
      settingsKey = JSON.stringify(s);
    };

    const world: AudioWorld = {
      craft(): CraftNow | null {
        const c: CraftRead | null = app.playerMode === 'arcade' ? arcade.fleet.active : null;
        return c ? craftNow(c, tmp) : null;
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

    // The manifest is read as the game loads, before there is any sound to make: it says whether this build can speak,
    // which a settings sheet may want to know before the first click. The audio context still waits for that click.
    let manifest: SoundManifest | null = null;
    const manifestRead: Promise<SoundManifest> = fetch(`${base}manifest.json`).then((r) => { if (!r.ok) throw new Error(`manifest.json: ${r.status}`); return r.json() as Promise<SoundManifest>; }).then((m) => (manifest = m));
    manifestRead.catch(() => { /* said when the sound tries to start */ });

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
      manifestRead.then((read) => {
        const bank = new Bank(use, read, base);
        audio = new ArcadeAudio(use, bank, world, settings(), undefined, undefined, cues);
        if (!audio.settings.voiceOn) cues.opening = null;
        // beside Tidewater's own soundscape: room for the sum of the two (not in a silent probe run's own context, which reaches nothing)
        if (!own) audio.setHostTrim(BESIDE_TIDEWATER_DB);
        if (silent) audio.core.output(false, 0);
        if (probing) {
          onset = new OnsetProbe(use);
          audio.onPlayed = (id, by, scheduledMs, eventMs, atOnce, from, bodyIn, confirm) => { if (atOnce && by !== 'frame') onset?.arm(by, id, eventMs, scheduledMs, from, bodyIn, confirm); };
          (window as unknown as Record<string, unknown>).__TW_SOUND = api;
        }
        phase = 'running'; why = '';
        void audio.loadCore();
        if (own && use.state !== 'running') void use.resume().catch(() => { why = 'the browser has not let the context start'; });
      }).catch((err) => { phase = 'failed'; why = String(err && (err as Error).message || err); console.warn('[arcade audio] not started:', err); });
    };

    const frame = (dt: number, at: { x: number; y: number; z: number; underwater: boolean; depth: number }): void => {
      if (phase === 'failed') return;
      try { frameOf(dt, at); faultRun = 0; } catch (err) { fault('frame', err); }
    };
    const frameOf = (dt: number, at: { x: number; y: number; z: number; underwater: boolean; depth: number }): void => {
      if (!audio) { if (phase === 'waiting') start(); return; }
      // ---- the listener: where the seam says, facing and moving as the game's camera does
      const e = app.camera.matrixWorldInverse.elements;
      // how it moves, for the pitch of things passing: with the craft in hand while the camera is framing her (the
      // camera's movement round her is framing, not travel), by the camera's own movement otherwise, and a cut of the
      // camera is never a movement (adapter.ts listenerVelocity, with what was found in a flight on 2026-12-23)
      listenerVelocity(motion, at, dt, world.craft(), vel);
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
      if (probing) tapeFrame(dt, l);
    };

    // ---- ?soundProbe: a tape of what the sound was told (events, telemetry, the listener, twenty times a second)
    // and what it did with it, published on the bus every five seconds as `audio:tape` and `audio:probe`. A
    // harness run keeps the whole bus (events.json), so any owner's policy played with &soundProbe leaves a
    // record this sound can be measured from and rendered again offline (listen/render.ts, make/tape.mjs).
    const KEEP = ['mode', 'phase', 'kmh', 'height', 'engine', 'starting', 'power', 'rev', 'rpm', 'engineRpm', 'load', 'planing', 'spray', 'waterDrag', 'view', 'u', 'wet', 'rowing', 'stalled', 'g'];
    const tape = { frames: [] as unknown[], events: [] as unknown[], t0: -1, since: 0, nextFrame: 0, onsets: 0, heardTo: -1, sent: 0, unsent: 0 };
    /** every chunk of the last hour, in the page (the receiver has them all when one was given) */
    const record: Record<string, unknown>[] = [];
    const tapePort = Number(k.flags.get('soundTapeTo'));
    const tapeTo = probing && Number.isInteger(tapePort) && tapePort > 1023 && tapePort < 65536 ? tapePort : 0;
    const tapeFrame = (dt: number, l: Listener): void => {
      if (tape.t0 < 0) tape.t0 = k.time.t;
      const t = Math.round((k.time.t - tape.t0) * 1000) / 1000;
      tape.since += dt; tape.nextFrame -= dt;
      if (tape.nextFrame <= 0) {
        tape.nextFrame = 0.05;
        const c = world.craft();
        const pick: Record<string, unknown> = {};
        if (c) { for (const key of KEEP) if (c.t[key] !== undefined) pick[key] = c.t[key]; const air = c.t.air as Record<string, unknown> | undefined; if (air) pick.air = { kmh: air.kmh }; }
        const r3 = (v: number): number => Math.round(v * 100) / 100;
        const blocks: Record<string, unknown> = {};
        const bird = world.block('bird'); if (bird) blocks.bird = bird;
        const flight = world.block('flight'); if (flight) blocks.flight = { damage: flight.damage, buffet: flight.buffet };
        const course = world.block('flyCourse'); if (course && Array.isArray(course.ghosts) && course.ghosts.length) blocks.flyCourse = { ghosts: course.ghosts };
        const cur = world.block('current'); if (cur && cur.luma) blocks.current = { luma: cur.luma };
        tape.frames.push({ t, craft: c ? { id: c.id, kind: c.kind, t: pick, pos: { x: r3(c.pos.x), y: r3(c.pos.y), z: r3(c.pos.z) }, vel: { x: r3(c.vel.x), y: r3(c.vel.y), z: r3(c.vel.z) } } : null, blocks,
          listener: { x: r3(l.x), y: r3(l.y), z: r3(l.z), vx: r3(l.vx), vy: r3(l.vy), vz: r3(l.vz), fx: r3(l.fx), fz: r3(l.fz), underwater: l.underwater, depth: r3(l.depth) }, paused });
      }
      if (tape.since >= 5) {
        tape.since = 0;
        k.bus.emit('audio:tape', { to: t, frames: tape.frames.length });
        const chunk: Record<string, unknown> = { t, frames: tape.frames, events: tape.events };
        tape.frames = []; tape.events = [];
        const res = onset ? onset.drain() : [];
        const st = api.state() as Record<string, unknown>, n = (key: string): number => (typeof st[key] === 'number' ? (st[key] as number) : 0);
        const memory = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory?.usedJSHeapSize ?? null;
        k.bus.emit('audio:probe', { t, phase, faults, sources: n('sources'), nodes: n('nodes'), shots: n('shots'), loops: n('loops'), started: n('started'), ended: n('ended'), events: n('events'), under: n('under'), memory, sent: tape.sent });
        // the detail: the whole state block, each confirmation's onset, what was started and by what; and, in a trial run
        // with the game's sound on, the meter on everything that reaches the loudspeakers (make/harness/tidewater-sound.mjs)
        chunk.probe = { t, phase, faults, memory, state: st, onsets: res, sum: (window as unknown as { __TW_SUM?: { now: unknown } }).__TW_SUM?.now ?? null,
          heard: audio ? audio.heard.filter((h) => h.t > tape.heardTo).slice(-400).map((h) => [h.id, h.by, Math.round(h.lateMs * 10) / 10]) : [] };
        // kept in the page only when there is no receiver: with one, a chunk is sent and let go. (Keeping the last hour
        // of them made the page's memory rise by about 0.2 MB every five seconds in the half-hour soak: the probe's own
        // weight, read as if it were the game's.)
        record.push(chunk); if (record.length > (tapeTo ? 6 : 720)) record.shift();
        if (tapeTo) {
          // to the receiver on this machine; a chunk that cannot be sent is counted, and is still in the page
          tape.sent++;
          fetch(`http://127.0.0.1:${tapeTo}/chunk`, { method: 'POST', body: JSON.stringify(chunk), keepalive: false }).catch(() => { tape.sent--; tape.unsent++; });
        }
        if (audio && audio.heard.length) tape.heardTo = audio.heard[audio.heard.length - 1].t;
      }
    };

    const onEvent = (ev: Envelope): void => {
      const type = ev.type as string;
      if (type === 'audio:tape' || type === 'audio:probe') return;
      if (phase === 'failed') return;
      try {
        if (probing && tape.t0 >= 0) tape.events.push([Math.round((k.time.t - tape.t0) * 1000) / 1000, type, ev.data]);
        if (!audio) {
          cues.observe(type, (ev.data ?? {}) as Record<string, unknown>, ev.ms, type === 'outing:start' && settings().voiceOn);
          return;
        }
        audio.onEvent(ev as unknown as { type: string; t: number; ms: number; data: unknown });
      } catch (err) { fault(`event ${type}`, err); }
    };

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
      /** One entry when this build can speak, none when it cannot or before the manifest is read. There is one
       *  narrator and no choice of one (Lekan, 2026-12-22); the list is kept so that a sheet written to the earlier
       *  contract, which offers a choice only for two or more, offers none. */
      narrators: (): string[] => narrationFor(manifest, settings()).narrators,
      /** under ?soundProbe: every five-second chunk of the last hour (tape and measurements); the last half minute when a receiver has the rest */
      record: (): Record<string, unknown>[] => record,
      // `narration` is in the block from the moment the manifest is read, with or without a running context: whether
      // this build can speak (`narrators` has one entry or none) and whether narration is on: parts/voice.ts narrationFor
      // `muted`: the game's own mute (Tidewater's M key, or 07's Sound switch through the seam) as the sound last saw it
      // (asked for by 09: with it an automated check can see mute take hold)
      // `levelsRestored`: how many times this page put a narration level of zero back to the default at the switch
      state: (): Record<string, unknown> => (audio ? { ...audio.state(), narrators: api.narrators(), narration: narrationFor(manifest, settings()), levelsRestored, muted: !!(app.audio && app.audio.muted) || seamMuted, phase, faults, ...(faults ? { fault: faultWhy } : {}), own, silent, device: onset ? onset.deviceMs() : null, sampleRate: audio.core.ctx.sampleRate } : { phase, why, silent, narrators: api.narrators(), narration: narrationFor(manifest, settings()), levelsRestored }),
    };
    (arcade as unknown as Record<string, unknown>).audio = api;
    k.registry.state.add('audio', api.state);
  },
});
