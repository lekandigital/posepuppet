// In-page closed-loop player. A policy (plain function, sent as source) looks at the game's own
// state — delayed by a human reaction time — and says what the body should do next; the streaming
// performer moves a rate-limited synthetic body toward that; the real Predictive Pose Continuity
// and body-input core turn the landmarks into BodySignals; the signals are published on the same
// two transports a camera-driven runtime uses. The game is never touched: no keys, no test hooks.
//
// Loaded after src/inject.ts (which times frames and samples state for the report).

// @ts-expect-error plain JS module shared with Node
import { createPerformer } from '../lib/performer.mjs';
import { createChain } from './offline';

const ENVELOPE = 'bodyarcade.body-input.v1';
const W = window as unknown as Record<string, any>;

interface Cmd { pose?: Record<string, number>; kick?: any; dip?: any; row?: any; march?: any; flap?: any; sway?: any; dropout?: boolean; note?: string; done?: boolean; tag?: string;
  /** press one key (a menu choice a player would make with a hand: KeyB, KeyG, ...). Never a control key. */
  key?: string }

const st = {
  running: false, t0: 0, due: 0, stepMs: 1000 / 30, reactionMs: 220,
  policy: null as null | ((s: any, t: number, mem: any, goal: any) => Cmd),
  sampler: null as null | (() => any),
  goal: null as any, mem: {} as any,
  perf: null as any, chain: null as any, bc: null as BroadcastChannel | null,
  seen: [] as { t: number; s: any }[],
  log: [] as any[], notes: [] as { t: number; note: string }[], errors: [] as string[],
  done: false, lastTag: '',
  /** hand landmark frames to the game's own body layer (window.__ARCADE.body.inject) instead of running the chain here */
  inject: false,
};

function tick(): void {
  if (!st.running) return;
  const now = performance.now() - st.t0;
  let guard = 0;
  while (now >= st.due && guard++ < 4) {
    const t = st.due;
    st.due += st.stepMs;
    let s: any = null;
    try { s = st.sampler ? st.sampler() : null; } catch (e) { if (st.errors.length < 10) st.errors.push(`sampler: ${String(e)}`); }
    st.seen.push({ t, s });
    while (st.seen.length > 2 && st.seen[1].t <= t - st.reactionMs) st.seen.shift();
    const delayed = st.seen[0].t <= t - st.reactionMs ? st.seen[0].s : st.seen[0].s; // oldest available
    let cmd: Cmd = {};
    try { cmd = (st.policy && delayed ? st.policy(delayed, t / 1000, st.mem, st.goal) : {}) || {}; } catch (e) { if (st.errors.length < 10) st.errors.push(`policy: ${String(e)}`); }
    if (cmd.note && (!st.notes.length || st.notes[st.notes.length - 1].note !== cmd.note)) st.notes.push({ t, note: cmd.note });
    if (cmd.key) {
      const init = { code: cmd.key, key: cmd.key.replace(/^Key/, '').toLowerCase(), bubbles: true };
      window.dispatchEvent(new KeyboardEvent('keydown', init));
      document.dispatchEvent(new KeyboardEvent('keydown', init));
      setTimeout(() => { window.dispatchEvent(new KeyboardEvent('keyup', init)); document.dispatchEvent(new KeyboardEvent('keyup', init)); }, 60);
    }
    if (cmd.done) st.done = true;
    const { frame, truth } = st.perf.step(st.stepMs / 1000, cmd);
    frame.tsMs = Math.round(t);
    let sig: any;
    const layer = st.inject ? (W.__ARCADE && W.__ARCADE.body) : null;
    if (layer) {
      // the game's body layer runs continuity + body-input itself, and its own standing start decides
      // when signals reach the game: this is the path a camera takes, minus the detector
      sig = layer.inject(frame);
    } else {
      sig = st.chain.push(frame);
      try {
        st.bc?.postMessage(sig);
        window.postMessage({ t: ENVELOPE, signal: sig }, '*');
      } catch (e) { if (st.errors.length < 10) st.errors.push(String(e)); }
    }
    st.log.push({
      t: Math.round(t), tag: cmd.tag ?? '',
      want: { lx: +(cmd.pose?.leanX ?? 0).toFixed(1), ly: +(cmd.pose?.leanY ?? 0).toFixed(1), kick: cmd.kick?.hz ?? 0, row: cmd.row?.spm ?? 0, march: cmd.march?.hz ?? 0, fwd: cmd.pose?.handsFwd ?? 0, out: cmd.pose?.armsOut ?? 0, cr: cmd.pose?.crouch ?? 0 },
      body: { lx: +truth.pose.leanX.toFixed(1), ly: +truth.pose.leanY.toFixed(1) },
      sig: { lx: sig.axes.leanX, ly: sig.axes.leanY, conf: sig.confidence, swim: sig.swim ? [sig.swim.count, sig.swim.rate] : null, stroke: sig.stroke ? [sig.stroke.count, sig.stroke.rate] : null, gait: sig.gait ? [sig.gait.count, sig.gait.cadence] : null, ev: sig.events },
    });
  }
  if (now >= st.due + 500) st.due = now; // the page stalled: do not replay a burst of stale frames
}

W.__PLAYER = {
  start(o: { policySrc: string; samplerSrc: string; goal?: any; reactionMs?: number; ppc?: boolean; performer?: any; inject?: boolean }): number {
    st.policy = new Function(`return (${o.policySrc})`)();
    st.sampler = new Function(`return (${o.samplerSrc})`)();
    st.goal = o.goal ?? null;
    st.mem = {};
    st.reactionMs = o.reactionMs ?? 220;
    st.inject = !!o.inject;
    st.perf = createPerformer(o.performer ?? {});
    st.chain = createChain({ mirror: false, ppc: o.ppc ?? true });
    if (!st.bc) st.bc = new BroadcastChannel(ENVELOPE);
    st.seen = []; st.log = []; st.notes = []; st.errors = []; st.done = false;
    st.t0 = performance.now();
    st.due = 0;
    st.running = true;
    return st.t0;
  },
  stop(): void { st.running = false; },
  progress(): { t: number; done: boolean; notes: number; steps: number } {
    return { t: st.running ? performance.now() - st.t0 : -1, done: st.done, notes: st.notes.length, steps: st.log.length };
  },
  dump(): unknown { return { t0: st.t0, log: st.log, notes: st.notes, errors: st.errors, mem: st.mem }; },
};
setInterval(tick, 4);

export {};
