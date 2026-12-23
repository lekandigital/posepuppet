// The Web Audio graph every arcade sound goes through, and the three things that play into it:
// the bank (files, fetched and decoded by group), shots (one-off sounds) and loops.
//
//   moves, progress ─────────────────────────────→ effects ─┐
//   music layers ────────────────────────────────→ music ───┤
//   voice lines ─────────────────────────────────→ voice ───┤
//   engines, water, wind, wings, placed sources → air ─→ close-in LP ─→ world ─┤
//   bubbles, clicks, things heard only below ───→ under (× under water) ──────→┘
//                                              master (the player's and the host's volume, mute) → safety → gate → out
//
// "air" is everything that is in the world above the surface: when the listener goes under, its
// top end closes (acoustics.underwaterCutoffHz) and it drops (ACROSS_SURFACE_DB). The same filter
// closes part-way the instant a squat begins, before the camera is under: that is the "world
// closes in" cue of the feedback table, and it is sound's, not the picture's.
//
// It takes a BaseAudioContext, so the same code runs live (AudioContext), offline for the
// measurements (OfflineAudioContext in a page on the box) and in Node against a counting stand-in
// (test/arcade/audio/_fakeaudio.ts) for the soak test. Nothing here knows about the game.

import { ACROSS_SURFACE_DB, clamp, dB, underwaterCutoffHz } from '../acoustics';
import type { BusName, SoundEntry, SoundManifest } from '../manifest';
import { bodyFirst, NARRATOR, startAt } from '../mix';

export type Ctx = BaseAudioContext;

/** a count of what is alive, for the soak test and the `audio` state block */
export interface Census { sources: number; nodes: number; shots: number; loops: number; started: number; ended: number }

/** the safety is a straight line below this (half of full scale, -6 dBFS) and can never pass SAFETY_CEILING */
export const SAFETY_KNEE = 0.5, SAFETY_CEILING = 0.97, SAFETY_RANGE = 4;

/** the safety's curve, over inputs from -SAFETY_RANGE to +SAFETY_RANGE of full scale */
export function safetyAt(x: number): number {
  const a = Math.abs(x);
  if (a <= SAFETY_KNEE) return x;
  const room = SAFETY_CEILING - SAFETY_KNEE;
  return Math.sign(x) * (SAFETY_KNEE + room * Math.tanh((a - SAFETY_KNEE) / room));
}
function safetyCurve(n = 8193): Float32Array<ArrayBuffer> {
  const c = new Float32Array(new ArrayBuffer(n * 4));
  for (let i = 0; i < n; i++) c[i] = safetyAt(((2 * i) / (n - 1) - 1) * SAFETY_RANGE);
  return c;
}

const TAU = 0.03; // the default smoothing of any gain or rate change, seconds: no steps, no zipper noise

/** set a parameter toward a value, only when it has moved (keeps the automation list short) */
export class Param {
  private last = NaN;
  constructor(private p: AudioParam, private ctx: Ctx, private eps = 1e-4) {}
  to(v: number, tau = TAU): void {
    if (Math.abs(v - this.last) <= this.eps * Math.max(1, Math.abs(v))) return;
    this.last = v;
    this.p.setTargetAtTime(v, this.ctx.currentTime, Math.max(tau, 0.002));
  }
  now(v: number): void {
    this.last = v;
    this.p.cancelScheduledValues(this.ctx.currentTime);
    this.p.setValueAtTime(v, this.ctx.currentTime);
  }
  get target(): number { return this.last; }
}

export class Core {
  readonly ctx: Ctx;
  readonly master: GainNode;
  readonly safety: WaveShaperNode;
  /** what goes to the device, before the output gate: meters and probes listen here */
  readonly tap: GainNode;
  readonly out: GainNode;
  private outGain: Param;
  private level: Record<BusName, number> = { music: 1, effects: 1, world: 1, voice: 1 };
  private held = false;
  readonly bus: Record<BusName, GainNode>;
  /** everything in the world above the surface plays into this */
  readonly air: GainNode;
  /** everything heard only below the surface plays into this */
  readonly under: GainNode;
  private airLp: BiquadFilterNode;
  private airGain: Param; private airHz: Param; private underGain: Param; private masterGain: Param;
  private busGain: Record<BusName, Param>;
  private duck: Record<BusName, { g: GainNode; p: Param; until: number; to: number; release: number }>;
  readonly census: Census = { sources: 0, nodes: 0, shots: 0, loops: 0, started: 0, ended: 0 };
  /** 0..1 how far the world has closed in ahead of the camera going under (a squat) */
  closeIn = 0;
  private submerged = 0;

  constructor(ctx: Ctx) {
    this.ctx = ctx;
    // The safety at the end: not a compressor (the browser's adds make-up gain and lets peaks through), and not
    // a loudness maximiser. A fixed curve that is a straight line up to half of full scale (SAFETY_KNEE) and
    // bends smoothly to a ceiling just under full scale above that, so nothing can clip the device however
    // many things sound at once. In ordinary play the mix stays under the knee and this does nothing at all
    // (measured on every render: make/measure.py, "above the knee").
    this.master = ctx.createGain();
    const pre = ctx.createGain(); pre.gain.value = 1 / SAFETY_RANGE;
    this.safety = ctx.createWaveShaper();
    this.safety.curve = safetyCurve();
    this.safety.oversample = '2x';
    // the last gain before the device: closed while the page is hidden (no frames arrive to steer anything),
    // and held shut in a silent probe run (?noAudio&soundProbe), where everything is still made and measured
    this.out = ctx.createGain();
    this.tap = ctx.createGain();
    this.master.connect(pre); pre.connect(this.safety); this.safety.connect(this.tap); this.tap.connect(this.out); this.out.connect(ctx.destination);
    this.outGain = new Param(this.out.gain, ctx);
    this.masterGain = new Param(this.master.gain, ctx);
    const mk = (): GainNode => { const g = ctx.createGain(); this.census.nodes++; return g; };
    this.bus = { music: mk(), effects: mk(), world: mk(), voice: mk() };
    this.busGain = { music: new Param(this.bus.music.gain, ctx), effects: new Param(this.bus.effects.gain, ctx), world: new Param(this.bus.world.gain, ctx), voice: new Param(this.bus.voice.gain, ctx) };
    this.duck = {} as Core['duck'];
    for (const name of Object.keys(this.bus) as BusName[]) {
      const g = mk();
      this.bus[name].connect(g); g.connect(this.master);
      this.duck[name] = { g, p: new Param(g.gain, ctx), until: 0, to: 1, release: 0.25 };
    }
    this.air = mk(); this.under = mk();
    this.airLp = ctx.createBiquadFilter(); this.airLp.type = 'lowpass'; this.airLp.frequency.value = 20000; this.airLp.Q.value = 0.5;
    this.air.connect(this.airLp); this.airLp.connect(this.bus.world);
    this.under.gain.value = 0; this.under.connect(this.bus.world);
    this.airGain = new Param(this.air.gain, ctx); this.airHz = new Param(this.airLp.frequency, ctx, 1e-3);
    this.underGain = new Param(this.under.gain, ctx);
  }

  /** the host's own volume and mute (Tidewater's M key and slider), mirrored each frame */
  setMaster(volume: number, muted: boolean): void { this.masterGain.to(muted ? 0 : clamp(volume, 0, 1), 0.05); }

  setBus(name: BusName, level: number): void {
    this.level[name] = clamp(level, 0, 2);
    this.busGain[name].to(name === 'world' && this.held ? 0 : this.level[name], 0.08);
  }

  /**
   * Put a bus at its level AT ONCE, as a step. For a bus that may have been idle (nothing playing into it), before
   * sound is sent to it. A browser does not run a gain's fade while nothing is playing through the node: a level set
   * with a fade while the bus is idle is only begun when sound next arrives, and that sound then fades in over the
   * fade's time. Found in the game on 2026-12-23: narration switched off during a line and on again read 0 on the
   * voice bus three seconds later (the sound knew it was on), and the next line, a minute and a half on, began 17 dB
   * down and was up in a quarter of a second. A step is applied whenever the node next runs. Nothing is sounding in
   * the bus when this is called, so there is nothing to click.
   */
  snapBus(name: BusName): void { this.busGain[name].now(name === 'world' && this.held ? 0 : this.level[name]); }

  /** the game is stopped behind a card (the ending): the world's own sound waits; music, moves and voice do not */
  hold(on: boolean): void {
    if (on === this.held) return;
    this.held = on;
    this.busGain.world.to(on ? 0 : this.level.world, on ? 0.12 : 0.25);
  }

  /** open or close the way to the device (page hidden, or a silent probe run) */
  output(open: boolean, tau = 0.08): void { this.outGain.to(open ? 1 : 0, tau); }

  /** drop a bus by `db` for `hold` seconds, then let it back (the breath at the top of a leap).
   *  The return is made by tick(), so it works the same live, offline and in a test. */
  duckBus(name: BusName, db: number, hold: number, attack = 0.04, release = 0.25): void {
    const d = this.duck[name];
    d.to = dB(-Math.abs(db)); d.until = this.ctx.currentTime + hold; d.release = release;
    d.p.to(d.to, attack / 3);
  }

  /** is this bus being held down just now (a voice over the music)? */
  isDucked(name: BusName): boolean { return this.duck[name].to < 1; }

  /** once a frame, before anything else */
  tick(): void {
    const t = this.ctx.currentTime;
    for (const name of Object.keys(this.duck) as BusName[]) {
      const d = this.duck[name];
      if (d.to < 1 && t >= d.until) { d.to = 1; d.p.to(1, d.release / 3); }
    }
  }

  /** once a frame: where the listener is against the surface, and how far a squat has closed the world in */
  listen(underwater: boolean, depthM: number, dt: number): void {
    this.submerged += ((underwater ? 1 : 0) - this.submerged) * (1 - Math.exp(-dt / 0.06));
    const u = this.submerged, c = clamp(this.closeIn, 0, 1);
    // above: open. A squat's cue: the top closes to about 2.2 kHz. Under: the skull's low-pass.
    const hz = u > 0.5 ? underwaterCutoffHz(depthM) : 20000 * Math.pow(2200 / 20000, c);
    this.airHz.to(hz, 0.05);
    this.airGain.to(dB(ACROSS_SURFACE_DB * u - 3 * c * (1 - u)), 0.06);
    this.underGain.to(u, 0.06);
  }

  get underwater(): number { return this.submerged; }
}

// ------------------------------------------------------------------ the bank

export type Fetcher = (url: string) => Promise<ArrayBuffer>;

export class Bank {
  private buffers = new Map<string, AudioBuffer>();
  private loading = new Map<string, Promise<void>>();
  private failed = new Set<string>();

  constructor(private ctx: Ctx, readonly manifest: SoundManifest, private baseUrl: string, private fetcher: Fetcher = defaultFetch) {}

  entry(id: string): SoundEntry | undefined { return this.manifest.sounds[id]; }
  unavailable(id: string): boolean { return this.failed.has(id); }
  has(id: string): boolean { return this.buffers.has(id); }
  get(id: string): AudioBuffer | undefined { return this.buffers.get(id); }
  ids(group: string): string[] { return Object.keys(this.manifest.sounds).filter((id) => this.manifest.sounds[id].group === group); }
  groups(): string[] { return [...new Set(Object.values(this.manifest.sounds).map((s) => s.group))]; }
  ready(group: string): boolean { const ids = this.ids(group); return ids.length > 0 && ids.every((id) => this.buffers.has(id) || this.failed.has(id)); }

  /** fetch and decode a group (once); resolves when every file of it is ready or has failed */
  load(group: string): Promise<void> {
    let p = this.loading.get(group);
    if (!p) {
      p = Promise.all(this.ids(group).map((id) => this.one(id))).then(() => undefined);
      this.loading.set(group, p);
    }
    return p;
  }

  private async one(id: string): Promise<void> {
    if (this.buffers.has(id)) return;
    const e = this.manifest.sounds[id];
    try {
      // Refuse legacy/foreign voice entries even if mixed into a core effects group.
      if (e.class === 'voice' || e.bus === 'voice' || id.startsWith('voice.') || e.file.startsWith('voice/')) {
        const cue = id.split('.').pop()!;
        if (id !== `voice.${NARRATOR.id}.${cue}` || !['start', 'offer', 'peak', 'swell', 'flat', 'glide'].includes(cue)
          || e.file !== `voice/${NARRATOR.id}/${cue}.ogg` || e.meta?.voiceId !== NARRATOR.voiceId
          || e.class !== 'voice' || e.bus !== 'voice' || e.group !== `voice.${NARRATOR.id}`) {
          throw new Error('unexpected narration record');
        }
      }
      const data = await this.fetcher(this.baseUrl + e.file);
      const buf = await new Promise<AudioBuffer>((ok, no) => {
        const r = this.ctx.decodeAudioData(data, ok, no);
        if (r && typeof r.catch === 'function') r.catch(no);
      });
      this.buffers.set(id, buf);
    } catch (err) {
      this.failed.add(id);
      console.warn(`[arcade audio] ${id} (${e.file}) could not be loaded`, err);
    }
  }

  /** let a group's decoded sound go (an aircraft the player has left) */
  drop(group: string): void {
    for (const id of this.ids(group)) this.buffers.delete(id);
    this.loading.delete(group);
  }

  /** the linear gain that brings a file to a target loudness (LUFS) */
  gain(id: string, targetLufs: number): number {
    const e = this.manifest.sounds[id];
    return e ? dB(targetLufs - e.lufs) : 0;
  }

  get decodedSeconds(): number { let s = 0; for (const b of this.buffers.values()) s += b.duration * b.numberOfChannels; return s; }
}

const defaultFetch: Fetcher = async (url) => {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`${r.status} ${url}`);
  return r.arrayBuffer();
};

// ------------------------------------------------------------------ shots

export interface ShotOpts {
  /** where it plays into (default: the effects bus) */
  dest?: AudioNode;
  /** target loudness of this playing, LUFS (momentary, as the file measures) */
  lufs: number;
  /** playback rate (1) */
  rate?: number;
  /** which slice of a sprite (default: a random one, never the one before) */
  slice?: number;
  /** seconds from now */
  delay?: number;
  /** −1..1 */
  pan?: number;
  /** the category whose limit applies */
  cat?: string;
  /** fade in, seconds (0) */
  attack?: number;
  /** stop after this long, with a short fade (for a held tone cut by its event) */
  maxS?: number;
}

export interface Shot { stop(fade?: number): void; readonly gain: GainNode; readonly startedAt: number; done: boolean;
  /** seconds from its start to its body (within 12 dB of its own peak), as measured of the file and where it was started */
  readonly bodyIn: number;
  /** a confirmation (its body must come at once), or a swell by nature */
  readonly confirm: boolean }

/** the most voices of a category at once: the oldest is faded out beyond this */
export const SHOT_LIMITS: Record<string, number> = { kick: 3, move: 4, water: 4, oar: 4, wing: 3, engine: 2, progress: 2, voice: 1, animal: 3, default: 4 };

export class Shots {
  private live = new Map<string, Shot[]>();
  private lastSlice = new Map<string, number>();
  private rnd: () => number;

  constructor(private core: Core, private bank: Bank, rnd: () => number = Math.random) { this.rnd = rnd; }

  /** play a file (or a slice of it) once. Returns null when it is not loaded: a sound that is not
   *  ready is skipped, never queued (a late confirmation is worse than none). */
  play(id: string, o: ShotOpts): Shot | null {
    const buf = this.bank.get(id), e = this.bank.entry(id);
    if (!buf || !e) return null;
    const ctx = this.core.ctx, c = this.core.census;
    const cat = o.cat ?? 'default';
    const src = ctx.createBufferSource();
    src.buffer = buf;
    src.playbackRate.value = o.rate ?? 1;
    const g = ctx.createGain();
    const level = this.bank.gain(id, o.lufs);
    const t0 = ctx.currentTime + (o.delay ?? 0);
    let tail: AudioNode = g;
    let pan: StereoPannerNode | null = null;
    if (o.pan !== undefined && Math.abs(o.pan) > 0.01 && typeof ctx.createStereoPanner === 'function') {
      pan = ctx.createStereoPanner(); pan.pan.value = clamp(o.pan, -1, 1);
      g.connect(pan); tail = pan; c.nodes++;
    }
    src.connect(g); tail.connect(o.dest ?? this.core.bus.effects);
    c.sources++; c.nodes++; c.shots++; c.started++;
    let off = 0, dur: number | undefined, sliceAt = 0;
    if (e.slices && e.slices.length) {
      let k = o.slice ?? -1;
      if (k < 0) {
        k = Math.floor(this.rnd() * e.slices.length);
        if (e.slices.length > 1 && k === this.lastSlice.get(id)) k = (k + 1) % e.slices.length;
      }
      k = clamp(k, 0, e.slices.length - 1);
      this.lastSlice.set(id, k);
      [off, dur] = e.slices[k];
      sliceAt = k;
    }
    // started where the sound is, not where its file begins (mix.ts: a confirmation's body comes at once)
    const at = startAt(id, e, sliceAt);
    if (at.lead > 0) { off += at.lead; if (dur !== undefined) dur = Math.max(0.02, dur - at.lead); }
    const attack = Math.max(o.attack ?? 0, at.fade);
    if (attack > 0) { g.gain.setValueAtTime(0, t0); g.gain.linearRampToValueAtTime(level, t0 + attack); } else g.gain.value = level;
    const shot: Shot = {
      gain: g, startedAt: t0, done: false, confirm: bodyFirst(id, e.class), bodyIn: Math.max(0, (e.rise ? e.rise[Math.min(sliceAt, e.rise.length - 1)][2] : 0) - at.lead, attack) / Math.max(0.05, o.rate ?? 1),
      stop: (fade = 0.05) => {
        if (shot.done) return;
        const t = ctx.currentTime;
        g.gain.cancelScheduledValues(t); g.gain.setTargetAtTime(0, t, Math.max(fade, 0.005) / 3);
        try { src.stop(t + fade + 0.02); } catch { /* already stopped */ }
      },
    };
    src.onended = () => {
      if (shot.done) return;
      shot.done = true;
      try { src.disconnect(); g.disconnect(); pan?.disconnect(); } catch { /* a closed context */ }
      c.sources--; c.nodes -= pan ? 2 : 1; c.shots--; c.ended++;
      const list = this.live.get(cat);
      if (list) { const i = list.indexOf(shot); if (i >= 0) list.splice(i, 1); }
    };
    if (dur !== undefined) src.start(t0, off, dur); else src.start(t0, off);
    if (o.maxS !== undefined) { g.gain.setTargetAtTime(0, t0 + o.maxS, 0.03); try { src.stop(t0 + o.maxS + 0.15); } catch { /* */ } }
    let list = this.live.get(cat);
    if (!list) this.live.set(cat, (list = []));
    list.push(shot);
    const limit = SHOT_LIMITS[cat] ?? SHOT_LIMITS.default;
    while (list.length > limit) list.shift()!.stop(0.04);
    return shot;
  }

  /** stop everything of a category (leaving a craft) */
  stop(cat: string, fade = 0.1): void { for (const s of [...(this.live.get(cat) ?? [])]) s.stop(fade); }
}

// ------------------------------------------------------------------ loops

/** a file that repeats, with a gain and a rate that are followed smoothly */
export class Loop {
  private src: AudioBufferSourceNode | null = null;
  readonly out: GainNode;
  private g: Param; private r: Param | null = null;
  private level = 1;
  readonly id: string;

  constructor(private core: Core, bank: Bank, id: string, dest: AudioNode, targetLufs: number) {
    this.id = id;
    const ctx = core.ctx;
    this.out = ctx.createGain(); this.out.gain.value = 0; this.out.connect(dest);
    this.g = new Param(this.out.gain, ctx);
    core.census.nodes++;
    this.level = bank.gain(id, targetLufs);
    const buf = bank.get(id), e = bank.entry(id);
    if (!buf || !e) return;
    const src = ctx.createBufferSource();
    src.buffer = buf; src.loop = true;
    if (e.loop) { src.loopStart = e.loop.start; src.loopEnd = e.loop.end; }
    src.connect(this.out);
    this.src = src; this.r = new Param(src.playbackRate, ctx, 1e-5);
    core.census.sources++; core.census.loops++;
    this.startOffset = e.loop ? e.loop.start : 0;
  }

  private startOffset = 0;
  private started = false;

  get ok(): boolean { return this.src !== null; }

  /** begin at `when` (context time), from the loop's own start, or `phase` 0..1 of the way round it */
  start(when = 0, phase = 0): void {
    if (!this.src || this.started) return;
    this.started = true;
    const len = (this.src.loopEnd || this.src.buffer!.duration) - this.startOffset;
    this.src.start(when, this.startOffset + clamp(phase, 0, 0.999) * len);
  }

  /** linear gain on top of the file's own level */
  gain(v: number, tau = TAU): void { this.g.to(v * this.level, tau); }
  rate(v: number, tau = TAU): void { this.r?.to(v, tau); }
  rateNow(v: number): void { this.r?.now(v); }

  stop(fade = 0.1): void {
    if (!this.src) { this.out.disconnect(); this.core.census.nodes--; return; }
    const src = this.src, ctx = this.core.ctx, c = this.core.census;
    this.src = null;
    this.out.gain.cancelScheduledValues(ctx.currentTime);
    this.out.gain.setTargetAtTime(0, ctx.currentTime, Math.max(fade, 0.005) / 3);
    src.onended = () => { try { src.disconnect(); this.out.disconnect(); } catch { /* */ } c.sources--; c.loops--; c.nodes--; };
    if (this.started) { try { src.stop(ctx.currentTime + fade + 0.03); } catch { /* */ } }
    else { src.onended = null; try { src.disconnect(); this.out.disconnect(); } catch { /* */ } c.sources--; c.loops--; c.nodes--; }
  }
}
