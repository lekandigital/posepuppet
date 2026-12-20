// Runs a scripted sequence through the real driver: used by the listening page (a live audio
// context, in real time) and by the offline renders the measurements are made from (render.ts).
// Nothing here makes or changes a sound; it only does what the game does: publish events, say
// what the world is, call the driver once a frame.

import { ArcadeAudio, type AudioWorld } from '../driver';
import { Bank, type Fetcher } from '../graph/core';
import type { SoundManifest } from '../manifest';
import type { AudioSettings } from '../mix';
import type { Sequence, WorldNow } from './sequences';

/** where the drowned temple stands in the scripted world (the `depth` sequence swims to it) */
export const TEMPLE = { x: 120, y: -14, z: 300 };

export interface Trace { t: number; state: Record<string, unknown> }

export class Runner {
  readonly audio: ArcadeAudio;
  readonly bank: Bank;
  private now: WorldNow | null = null;
  private seq: Sequence | null = null;
  private t = 0;
  private next = 0;
  private ms = 0;
  /** a snapshot of the driver's state block every `traceEvery` seconds while a sequence runs */
  trace: Trace[] = [];
  traceEvery = 0;
  private sinceTrace = 0;
  onEvent: ((t: number, type: string, heard: string[]) => void) | null = null;

  constructor(ctx: BaseAudioContext, manifest: SoundManifest, base: string, settings: AudioSettings, fetcher?: Fetcher, rnd: () => number = Math.random) {
    this.bank = new Bank(ctx, manifest, base, fetcher);
    const world: AudioWorld = {
      craft: () => this.now?.craft ?? null,
      block: (n) => this.now?.blocks[n] ?? null,
      place: (id) => (id === 'temple' ? TEMPLE : null),
      swimmer: () => (this.now && !this.now.craft ? { x: this.now.listener.x, y: this.now.listener.y, z: this.now.listener.z, speed: 3 } : null),
    };
    this.audio = new ArcadeAudio(ctx, this.bank, world, settings, rnd, () => this.ms);
  }

  /** everything a sequence can need, fetched and decoded before it starts (so nothing is skipped for not being ready) */
  async loadFor(seq: Sequence | null): Promise<void> {
    const groups = new Set(this.audio.coreGroups());
    if (seq) {
      for (const [, type, d] of seq.events) {
        if (type !== 'craft:board') continue;
        const kind = String(d.kind), craft = String(d.craft);
        if (kind === 'fly') { groups.add(`engine:${craft}`); groups.add('seaplane'); }
        if (kind === 'row') groups.add('rowing');
        if (kind === 'bird') groups.add(`animal:${craft}`);
      }
    } else for (const g of this.bank.groups()) groups.add(g);
    await Promise.all([...groups].map((g) => this.bank.load(g)));
  }

  get playing(): Sequence | null { return this.seq; }
  get time(): number { return this.t; }

  start(seq: Sequence): void {
    this.stop();
    this.seq = seq; this.t = 0; this.next = 0; this.trace = []; this.sinceTrace = 0;
    this.now = seq.world(0);
  }

  /** end whatever is running: the craft is left, the outing is over, so that every loop it started is let go */
  stop(): void {
    if (!this.seq) return;
    const c = this.now?.craft;
    if (c) this.emit('craft:leave', { craft: c.id, kind: c.kind, forced: true });
    this.emit('surge:tier', { tier: 0, direction: 'down' });
    this.emit('dive:end', { burst: false, coil: 0 });
    this.seq = null;
    if (this.now) this.now = { ...this.now, craft: null, blocks: {}, paused: false, listener: { ...this.now.listener, underwater: false, depth: 0, vx: 0, vy: 0, vz: 0 } };
  }

  private emit(type: string, data: Record<string, unknown>): void {
    const n = this.audio.heard.length;
    if (type === '__play') this.audio.shots.play(String(data.id), { lufs: Number(data.lufs ?? -23), dest: this.audio.core.air, cat: 'animal' });
    else this.audio.onEvent({ type, t: this.t, ms: this.ms, data });
    this.onEvent?.(this.t, type, this.audio.heard.slice(n).map((h) => h.id));
  }

  /** one frame. Returns false when the sequence has ended. */
  frame(dt: number): boolean {
    this.ms += dt * 1000;
    const seq = this.seq;
    if (seq) {
      this.t += dt;
      this.now = seq.world(this.t);
      while (this.next < seq.events.length && seq.events[this.next][0] <= this.t) { const [, type, data] = seq.events[this.next++]; this.emit(type, data); }
    }
    const l = this.now?.listener ?? { x: 0, y: 1.6, z: 0, vx: 0, vy: 0, vz: 0, fx: 0, fz: -1, underwater: false, depth: 0 };
    this.audio.core.hold(!!this.now?.paused);
    this.audio.frame(dt, l);
    if (seq && this.traceEvery > 0) {
      this.sinceTrace += dt;
      if (this.sinceTrace >= this.traceEvery) { this.sinceTrace = 0; this.trace.push({ t: Math.round(this.t * 100) / 100, state: this.audio.state() }); }
    }
    if (seq && this.t >= seq.seconds) { this.stop(); return false; }
    return !!seq;
  }
}
