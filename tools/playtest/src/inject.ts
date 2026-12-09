// In-page playtest agent, injected (addInitScript) before a game boots. It never touches the
// game's code: it publishes BodySignals on the two transports every BodyArcade game already
// listens to (BroadcastChannel 'bodyarcade.body-input.v1' and the window postMessage envelope;
// games dedupe by signal timestamp), times every animation frame, and samples the game's own
// eval handle once per frame. The harness reads everything back with __PLAYTEST.dump().

const ENVELOPE = 'bodyarcade.body-input.v1';

interface Signal { ts: number; [k: string]: unknown }
interface Sample { t: number; s: unknown }

const W = window as unknown as Record<string, unknown>;

const state = {
  signals: [] as Signal[],
  idx: 0,
  t0: -1,
  playing: false,
  /** page time (ms since t0) at which each signal was actually posted */
  postedAt: [] as number[],
  frames: [] as number[],
  samples: [] as Sample[],
  longTasks: [] as { t: number; d: number }[],
  sampler: null as null | (() => unknown),
  sampleEveryFrames: 1,
  frameNo: 0,
  bc: null as BroadcastChannel | null,
  marks: [] as { t: number; label: string }[],
  errors: [] as string[],
};

function now(): number {
  return state.t0 < 0 ? -1 : performance.now() - state.t0;
}

function publishDue(): void {
  if (!state.playing) return;
  const t = performance.now() - state.t0;
  const base = state.signals.length ? state.signals[0].ts : 0;
  while (state.idx < state.signals.length && state.signals[state.idx].ts - base <= t) {
    const sig = state.signals[state.idx];
    try {
      state.bc?.postMessage(sig);
      window.postMessage({ t: ENVELOPE, signal: sig }, '*');
    } catch (e) {
      state.errors.push(String(e));
    }
    state.postedAt.push(t);
    state.idx++;
  }
  if (state.idx >= state.signals.length) state.playing = false;
}

function onFrame(ts: number): void {
  state.frames.push(ts);
  state.frameNo++;
  publishDue();
  if (state.sampler && state.t0 >= 0 && state.frameNo % state.sampleEveryFrames === 0) {
    try {
      state.samples.push({ t: performance.now() - state.t0, s: state.sampler() });
    } catch (e) {
      if (state.errors.length < 20) state.errors.push(`sampler: ${String(e)}`);
    }
  }
  requestAnimationFrame(onFrame);
}
requestAnimationFrame(onFrame);
setInterval(publishDue, 4);

try {
  const po = new PerformanceObserver((list) => {
    for (const e of list.getEntries()) state.longTasks.push({ t: e.startTime, d: e.duration });
  });
  po.observe({ type: 'longtask', buffered: true });
} catch {
  /* longtask not supported */
}

W.__PLAYTEST = {
  /** load a signal tape (BodySignal[]) */
  load(signals: Signal[]): number {
    state.signals = signals;
    state.idx = 0;
    state.postedAt = [];
    return signals.length;
  },
  /** begin the clock: signals play from now, samples are stamped relative to now */
  start(samplerSrc?: string, sampleEveryFrames = 1): number {
    if (samplerSrc) state.sampler = new Function(`return (${samplerSrc})`)() as () => unknown;
    state.sampleEveryFrames = Math.max(1, sampleEveryFrames | 0);
    if (!state.bc) state.bc = new BroadcastChannel(ENVELOPE);
    state.t0 = performance.now();
    state.samples = [];
    state.frames = [];
    state.longTasks = [];
    state.marks = [];
    state.playing = state.signals.length > 0;
    return state.t0;
  },
  /** start sampling only (no signals) — e.g. keyboard calibration runs */
  sampleOnly(samplerSrc: string, sampleEveryFrames = 1): number {
    state.signals = [];
    return (W.__PLAYTEST as { start(s: string, n: number): number }).start(samplerSrc, sampleEveryFrames);
  },
  mark(label: string): void {
    state.marks.push({ t: now(), label });
  },
  progress(): { t: number; idx: number; n: number; playing: boolean; frames: number } {
    return { t: now(), idx: state.idx, n: state.signals.length, playing: state.playing, frames: state.frames.length };
  },
  /** sample the game right now (for the harness) */
  peek(): unknown {
    return state.sampler ? state.sampler() : null;
  },
  /** everything but the long lists (09: a long run's record is read in pieces with part(), never in one call) */
  meta(): unknown {
    return { t0: state.t0, counts: { frames: state.frames.length, samples: state.samples.length }, sampleEveryFrames: state.sampleEveryFrames,
      postedAt: state.postedAt, longTasks: state.longTasks.map((l) => ({ t: l.t - state.t0, d: l.d })), marks: state.marks, errors: state.errors };
  },
  /** a piece of 'frames' (ms on the run's clock) or 'samples' */
  part(name: string, from = 0, n = 2000): unknown[] {
    if (name === 'frames') return state.frames.slice(from, from + n).map((f) => f - state.t0);
    if (name === 'samples') return state.samples.slice(from, from + n);
    return [];
  },
  dump(): unknown {
    return {
      t0: state.t0,
      frames: state.frames.map((f) => f - state.t0),
      samples: state.samples,
      postedAt: state.postedAt,
      longTasks: state.longTasks.map((l) => ({ t: l.t - state.t0, d: l.d })),
      marks: state.marks,
      errors: state.errors,
    };
  },
};

export {};
