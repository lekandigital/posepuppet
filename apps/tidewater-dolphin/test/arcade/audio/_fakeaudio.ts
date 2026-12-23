// A counting stand-in for the Web Audio API, for tests that run in Node.
//
// It makes no sound. It keeps the graph honest: every node made is counted, a source that was
// started ends when its time comes (and tells whoever is listening), and the clock only moves
// when a test moves it. With it the real driver, parts, graph and engine voice run unchanged, so
// "no node growth over thirty minutes" and "one event starts one sound, in the same call" are
// checked against the code that ships. What it cannot say is anything about what is heard: that
// is the offline renders' job (real Chrome, on the box).

import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import type { SoundManifest } from '../../../src/arcade/audio/manifest';

export const APP = join(dirname(fileURLToPath(import.meta.url)), '..', '..', '..');
export const AUDIO_DIR = join(APP, 'public', 'audio', 'arcade');
export const VENDOR_AUDIO = join(APP, 'vendor', 'tidewater', 'public', 'audio');

export function readManifest(): SoundManifest {
  return JSON.parse(readFileSync(join(AUDIO_DIR, 'manifest.json'), 'utf8')) as SoundManifest;
}

export class FakeParam {
  value: number;
  calls = 0;
  /** the kind of the last automation call. The stand-in applies every call at once; a browser does not run a FADE
   *  (setTargetAtTime, a ramp) on a node nothing is playing through, and applies a STEP (setValueAtTime) whenever the
   *  node next runs: so a check that a level reaches an idle bus asks which kind set it (2026-12-23) */
  last = '';
  constructor(v = 0, private ctx: FakeContext) { this.value = v; }
  setValueAtTime(v: number): this { this.value = v; this.calls++; this.ctx.automation++; this.last = 'setValueAtTime'; return this; }
  setTargetAtTime(v: number): this { this.value = v; this.calls++; this.ctx.automation++; this.last = 'setTargetAtTime'; return this; }
  linearRampToValueAtTime(v: number): this { this.value = v; this.calls++; this.ctx.automation++; this.last = 'linearRampToValueAtTime'; return this; }
  cancelScheduledValues(): this { return this; }
}

export class FakeNode {
  outs = new Set<FakeNode>();
  channelCount = 2; channelCountMode = 'max'; channelInterpretation = 'speakers';
  constructor(readonly ctx: FakeContext, readonly kind: string) { ctx.made[kind] = (ctx.made[kind] ?? 0) + 1; ctx.alive++; }
  connect(n: FakeNode): FakeNode { this.outs.add(n); return n; }
  disconnect(): void { this.outs.clear(); if (!this.gone) { this.gone = true; this.ctx.alive--; } }
  gone = false;
}

class Gain extends FakeNode { gain: FakeParam; constructor(c: FakeContext) { super(c, 'gain'); this.gain = new FakeParam(1, c); } }
class Biquad extends FakeNode { type = 'lowpass'; frequency: FakeParam; Q: FakeParam; gain: FakeParam; constructor(c: FakeContext) { super(c, 'biquad'); this.frequency = new FakeParam(350, c); this.Q = new FakeParam(1, c); this.gain = new FakeParam(0, c); } }
class Panner extends FakeNode { pan: FakeParam; constructor(c: FakeContext) { super(c, 'panner'); this.pan = new FakeParam(0, c); } }
class Comp extends FakeNode { threshold: FakeParam; knee: FakeParam; ratio: FakeParam; attack: FakeParam; release: FakeParam; constructor(c: FakeContext) { super(c, 'compressor'); this.threshold = new FakeParam(-24, c); this.knee = new FakeParam(30, c); this.ratio = new FakeParam(12, c); this.attack = new FakeParam(0.003, c); this.release = new FakeParam(0.25, c); } }

export interface FakeBuffer { duration: number; numberOfChannels: number; length: number; sampleRate: number }

export class FakeSource extends FakeNode {
  buffer: FakeBuffer | null = null;
  loop = false; loopStart = 0; loopEnd = 0;
  playbackRate: FakeParam;
  onended: (() => void) | null = null;
  startedAt = -1; endsAt = Infinity; ended = false;
  /** where in its buffer it was started, seconds */
  startOffset = 0;
  constructor(c: FakeContext) { super(c, 'source'); this.playbackRate = new FakeParam(1, c); }
  start(when = 0, offset = 0, duration?: number): void {
    if (this.startedAt >= 0) throw new Error('a source was started twice');
    const t = Math.max(when, this.ctx.currentTime);
    this.startedAt = t; this.startOffset = offset;
    this.ctx.lastSource = this;
    this.ctx.live.add(this); this.ctx.started++;
    this.ctx.maxLive = Math.max(this.ctx.maxLive, this.ctx.live.size);
    if (!this.loop) {
      const len = duration ?? Math.max(0, (this.buffer?.duration ?? 0) - offset);
      this.endsAt = t + len / Math.max(this.playbackRate.value, 0.01);
    }
  }
  stop(when = 0): void { this.endsAt = Math.min(this.endsAt, Math.max(when, this.ctx.currentTime)); }
}

export class FakeContext {
  currentTime = 0;
  sampleRate = 48000;
  state = 'running';
  baseLatency = 0; outputLatency = 0;
  destination: FakeNode;
  made: Record<string, number> = {};
  alive = 0;
  automation = 0;
  live = new Set<FakeSource>();
  started = 0; finished = 0; maxLive = 0;
  /** the source started last (a test reads where in its file a sound was started) */
  lastSource: FakeSource | null = null;
  constructor() { this.destination = new FakeNode(this, 'destination'); }
  createGain(): Gain { return new Gain(this); }
  createBiquadFilter(): Biquad { return new Biquad(this); }
  createStereoPanner(): Panner { return new Panner(this); }
  createDynamicsCompressor(): Comp { return new Comp(this); }
  createChannelSplitter(): FakeNode { return new FakeNode(this, 'splitter'); }
  createWaveShaper(): FakeNode & { curve: Float32Array | null; oversample: string } { return Object.assign(new FakeNode(this, 'shaper'), { curve: null as Float32Array | null, oversample: 'none' }); }
  createChannelMerger(): FakeNode { return new FakeNode(this, 'merger'); }
  createBufferSource(): FakeSource { return new FakeSource(this); }
  /** a "file" here is eight bytes: its duration and its channel count (see fakeFetcher) */
  decodeAudioData(data: ArrayBuffer, ok?: (b: FakeBuffer) => void): Promise<FakeBuffer> {
    const v = new DataView(data);
    const b: FakeBuffer = { duration: v.getFloat32(0), numberOfChannels: v.getFloat32(4), length: Math.round(v.getFloat32(0) * 48000), sampleRate: 48000 };
    ok?.(b);
    return Promise.resolve(b);
  }
  /** move the clock on, ending the sources whose time has come */
  advance(dt: number): void {
    this.currentTime += dt;
    for (const s of [...this.live]) {
      if (s.endsAt <= this.currentTime && !s.ended) {
        s.ended = true; this.live.delete(s); this.finished++;
        s.onended?.();
      }
    }
  }
}

/** every file of the manifest as eight bytes: its duration and channels, as the real file has them */
export function fakeFetcher(manifest: SoundManifest): (url: string) => Promise<ArrayBuffer> {
  const byFile = new Map(Object.values(manifest.sounds).map((s) => [s.file, s]));
  return async (url: string) => {
    const file = url.replace(/^base\//, '');
    const s = byFile.get(file);
    if (!s) throw new Error(`not in the manifest: ${file}`);
    const b = new ArrayBuffer(8), v = new DataView(b);
    v.setFloat32(0, s.duration); v.setFloat32(4, s.file.includes('/prop_') || s.file.includes('/charge_') || s.file.includes('/cross_') ? 1 : 2);
    return b;
  };
}

/** a seeded random stream, so a test is the same every time */
export function seeded(seed: number): () => number {
  let a = seed >>> 0;
  return () => { a = (a + 0x6d2b79f5) >>> 0; let t = a; t = Math.imul(t ^ (t >>> 15), t | 1); t ^= t + Math.imul(t ^ (t >>> 7), t | 61); return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
