// Offline renders: a scripted sequence (or a tape of real telemetry recorded in the game) played
// through the real driver into an OfflineAudioContext, in a real browser, and handed back as a WAV
// with its trace. This is how sound is measured here without anyone hearing it: loudness over
// time, true peak, where the lines sit in a spectrogram, whether the water stops at unstick.
//
// It is driven by tools of this folder (make/render.mjs) through window.__render; a person can
// also open render.html?seq=<id> and it will offer the file. It renders faster than real time
// and plays nothing.

import type { SoundManifest } from '../manifest';
import { DEFAULT_SETTINGS, type AudioSettings } from '../mix';
import { Runner } from './runner';
import { byId, SEQUENCES, type Ev, type Sequence, type WorldNow } from './sequences';

const SR = 48000;
/** a frame is six render quanta (768 samples, 16 ms): the context can be stopped exactly there */
const FRAME = 768;

function wav(buf: AudioBuffer): ArrayBuffer {
  const n = buf.length, ch = buf.numberOfChannels;
  const out = new ArrayBuffer(44 + n * ch * 2), v = new DataView(out);
  const w = (o: number, s: string): void => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + n * ch * 2, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, ch, true);
  v.setUint32(24, buf.sampleRate, true); v.setUint32(28, buf.sampleRate * ch * 2, true); v.setUint16(32, ch * 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, n * ch * 2, true);
  const d = Array.from({ length: ch }, (_, c) => buf.getChannelData(c));
  let o = 44, clipped = 0;
  for (let i = 0; i < n; i++) for (let c = 0; c < ch; c++) { let x = d[c][i]; if (x > 1 || x < -1) { clipped++; x = Math.max(-1, Math.min(1, x)); } v.setInt16(o, Math.round(x * 32767), true); o += 2; }
  (wav as unknown as { clipped: number }).clipped = clipped;
  return out;
}

/** a tape recorded in the game (module.ts under ?soundProbe): events and the world, twenty times a second */
export interface Tape { seconds: number; events: Ev[]; frames: { t: number; craft: WorldNow['craft']; blocks: WorldNow['blocks']; listener: WorldNow['listener']; paused?: boolean }[] }

export function fromTape(tape: Tape, id = 'tape', name = 'recorded in the game'): Sequence {
  let i = 0;
  return {
    id, name, seconds: tape.seconds, listen: '', events: tape.events,
    world(t) { while (i < tape.frames.length - 1 && tape.frames[i + 1].t <= t) i++; if (i > 0 && tape.frames[i].t > t) i = 0; const f = tape.frames[i]; return { craft: f.craft, blocks: f.blocks, listener: f.listener, paused: f.paused }; },
  };
}

export interface RenderResult { id: string; seconds: number; frames: number; clipped: number; peak: number; trace: unknown[]; heard: { t: number; type: string; ids: string[] }[]; census: unknown; limiterReductionDb: number; unknown: string[] }

async function render(seq: Sequence, settings: Partial<AudioSettings> = {}, traceEvery = 0.1): Promise<{ wav: ArrayBuffer; result: RenderResult }> {
  const base = new URL('/audio/arcade/', location.href).href; // the dev server serves the app's public folder at the root
  const manifest = (await (await fetch(`${base}manifest.json`)).json()) as SoundManifest;
  const frames = Math.ceil((seq.seconds + 1.5) * SR / FRAME);
  const ctx = new OfflineAudioContext(2, frames * FRAME, SR);
  let seed = 12345;
  const rnd = (): number => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };
  const runner = new Runner(ctx, manifest, base, { ...DEFAULT_SETTINGS, ...(seq.needs ?? {}), ...settings }, undefined, rnd);
  await runner.loadFor(seq);
  runner.traceEvery = traceEvery;
  const heard: RenderResult['heard'] = [];
  runner.onEvent = (t, type, ids) => { heard.push({ t: Math.round(t * 1000) / 1000, type, ids }); };
  runner.start(seq);
  let worstReduction = 0;
  const dt = FRAME / SR;
  for (let f = 1; f < frames; f++) {
    void ctx.suspend((f * FRAME) / SR).then(() => {
      runner.frame(dt);
      worstReduction = Math.min(worstReduction, runner.audio.core.limiter.reduction);
      void ctx.resume();
    });
  }
  runner.frame(dt);
  const buf = await ctx.startRendering();
  let peak = 0;
  for (let c = 0; c < buf.numberOfChannels; c++) { const d = buf.getChannelData(c); for (let i = 0; i < d.length; i++) { const a = d[i] < 0 ? -d[i] : d[i]; if (a > peak) peak = a; } }
  const bytes = wav(buf);
  return { wav: bytes, result: { id: seq.id, seconds: seq.seconds, frames, clipped: (wav as unknown as { clipped: number }).clipped, peak: Math.round(20 * Math.log10(Math.max(peak, 1e-9)) * 100) / 100, trace: runner.trace, heard, census: { ...runner.audio.core.census }, limiterReductionDb: Math.round(worstReduction * 100) / 100, unknown: [...runner.audio.unknown.keys()] } };
}

const api = {
  list: (): { id: string; name: string; seconds: number }[] => SEQUENCES.map((s) => ({ id: s.id, name: s.name, seconds: s.seconds })),
  /** render a sequence and POST the WAV and its trace to `to` (make/render.mjs is listening there); returns the result */
  async run(id: string, to: string, settings: Partial<AudioSettings> = {}, tape?: Tape, name?: string): Promise<RenderResult> {
    const seq = tape ? fromTape(tape, id) : byId(id);
    if (!seq) throw new Error(`no sequence ${id}`);
    const { wav: bytes, result } = await render(seq, settings);
    const out = name ?? id;
    await fetch(`${to}/save?name=${encodeURIComponent(out)}.wav`, { method: 'POST', body: bytes });
    await fetch(`${to}/save?name=${encodeURIComponent(out)}.json`, { method: 'POST', body: JSON.stringify(result) });
    return { ...result, trace: [], heard: [] };
  },
  render,
};
(window as unknown as Record<string, unknown>).__render = api;

// opened by a person: render.html?seq=<id> renders it and offers the file
const q = new URLSearchParams(location.search).get('seq');
const el = document.getElementById('out');
if (q && el) {
  const seq = byId(q);
  if (!seq) el.textContent = `No sequence "${q}". There are: ${SEQUENCES.map((s) => s.id).join(', ')}`;
  else {
    el.textContent = `Rendering ${seq.name} (${seq.seconds} s) …`;
    void render(seq).then(({ wav: bytes, result }) => {
      const a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([bytes], { type: 'audio/wav' })); a.download = `${seq.id}.wav`; a.textContent = `${seq.id}.wav (peak ${result.peak} dB, ${result.clipped} samples clipped)`;
      el.textContent = ''; el.appendChild(a);
    });
  }
} else if (el) el.textContent = `Add ?seq=<id>. There are: ${SEQUENCES.map((s) => s.id).join(', ')}`;
