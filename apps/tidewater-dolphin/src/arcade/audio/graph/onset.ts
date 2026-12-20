// When did the sound actually begin? A small audio worklet with sixteen inputs: each confirmation that
// is started has its own output (after its own gain) connected to an input of its own, and the worklet
// reports the context time of the first sample of THAT sound above a floor. So an onset is measured
// whatever else is sounding (the first version listened on the effects bus and could not tell a burst
// from the bell still ringing under it: every burst and every entry of a real run came back unmeasured).
// With AudioContext.getOutputTimestamp() that context time becomes a time on the page's clock, so three
// things can be told apart for a move's confirmation:
//
//   scheduled   the event's publication to the call that started the sound (JavaScript; driver.heard)
//   graph       the event's publication to the first samples of it in the graph (this file; the context's clock)
//   rendered    the same, moved to the page's clock by the browser's own estimate of when those samples
//               reach the output: the browser's figure for the device's delay is inside this one
//   body        the sound's own rise: how long after its first sample it is within 12 dB of its peak (measured of the
//               file, make/manifest.py). A sound that begins on time and swells for a quarter of a second is late.
//   device      the context's own reported output delay (baseLatency + outputLatency): REPORTED by
//               the browser, not measured here. What a speaker and a room add is not known to a page at all.
//
// Only made under ?soundProbe. It adds one node, takes a tap and is never in the path of the sound.

const SLOTS = 16;

const CODE = `
class Onset extends AudioWorkletProcessor {
  constructor() {
    super();
    this.n = ${SLOTS};
    this.armed = new Array(this.n).fill(0); this.deadline = new Array(this.n).fill(0);
    this.rise = new Array(this.n).fill(-1); this.quiet = new Array(this.n).fill(true);
    this.port.onmessage = (e) => {
      const m = e.data; if (!m || !m.arm) return;
      const i = m.slot;
      // the sound may have begun before this message arrived: a rise on its input since the start call is its onset
      if (this.rise[i] >= m.at - 0.004) { this.port.postMessage({ id: m.arm, t: this.rise[i] }); this.rise[i] = -1; }
      // this input never fell silent since its last sound: a rise on it could not be told from that one
      else if (!this.quiet[i]) this.port.postMessage({ id: m.arm, t: null });
      else { this.armed[i] = m.arm; this.deadline[i] = currentTime + 0.5; }
    };
  }
  process(inputs) {
    for (let i = 0; i < this.n; i++) {
      const ch = inputs[i] && inputs[i][0];
      let first = -1;
      if (ch) for (let k = 0; k < ch.length; k++) { const v = ch[k] < 0 ? -ch[k] : ch[k]; if (v > 0.0003) { first = k; break; } }
      if (first < 0) { if (!ch) this.quiet[i] = true; }
      else if (this.quiet[i]) {
        // the first sample above the floor on an input that was unconnected or silent: this sound's onset, to the sample
        this.quiet[i] = false;
        const t = currentTime + first / sampleRate;
        if (this.armed[i]) { this.port.postMessage({ id: this.armed[i], t }); this.armed[i] = 0; this.rise[i] = -1; } else this.rise[i] = t;
      }
      if (this.armed[i] && currentTime > this.deadline[i]) { this.port.postMessage({ id: this.armed[i], t: null }); this.armed[i] = 0; }
    }
    return true;
  }
}
registerProcessor('tw-onset', Onset);
`;

/** scheduledMs: the event's publication to the call that started the sound. graphMs: to the first samples of that sound
 *  in the graph (context time, to the sample). renderedMs: to when the browser estimates those samples reach the output
 *  device (its own estimate of the device's delay is in this one). null: not measured (every tap in use, or the sound
 *  never rose above the floor in half a second). */
export interface OnsetResult { type: string; id: string; scheduledMs: number; graphMs: number | null; renderedMs: number | null; bodyInMs: number; confirm: boolean }

export class OnsetProbe {
  private node: AudioWorkletNode | null = null;
  private pending = new Map<number, { type: string; id: string; ms: number; sched: number; at: number; slot: number; from: AudioNode; body: number; confirm: boolean }>();
  private busy = new Array<boolean>(SLOTS).fill(false);
  private next = 0;
  private seq = 0;
  readonly results: OnsetResult[] = [];
  ready = false;

  constructor(private ctx: AudioContext) {
    if (!ctx.audioWorklet || typeof Blob === 'undefined') return;
    const url = URL.createObjectURL(new Blob([CODE], { type: 'application/javascript' }));
    ctx.audioWorklet.addModule(url).then(() => {
      this.node = new AudioWorkletNode(ctx, 'tw-onset', { numberOfInputs: SLOTS, numberOfOutputs: 0 });
      this.node.port.onmessage = (e: MessageEvent) => this.heard(e.data as { id: number; t: number | null });
      this.ready = true;
    }).catch(() => { /* no worklets here: scheduling is still measured */ });
  }

  /** a confirmation was just started for an event published at `eventMs` (performance.now); `from` is that sound's own output */
  arm(type: string, id: string, eventMs: number, scheduledMs: number, from: AudioNode, bodyIn = 0, confirm = true): void {
    if (!this.node) return;
    const bodyInMs = Math.round(bodyIn * 10000) / 10;
    // the next tap that is free (they are used in turn, so one is not reused in the block it was freed in)
    let slot = -1;
    for (let k = 0; k < SLOTS; k++) { const i = (this.next + k) % SLOTS; if (!this.busy[i]) { slot = i; break; } }
    if (slot < 0) { this.push({ type, id, scheduledMs, graphMs: null, renderedMs: null, bodyInMs, confirm }); return; }
    this.next = (slot + 1) % SLOTS;
    try { from.connect(this.node, 0, slot); } catch { this.push({ type, id, scheduledMs, graphMs: null, renderedMs: null, bodyInMs, confirm }); return; }
    this.busy[slot] = true;
    const n = ++this.seq;
    const at = this.ctx.currentTime;
    this.pending.set(n, { type, id, ms: eventMs, sched: scheduledMs, at, slot, from, body: bodyInMs, confirm });
    this.node.port.postMessage({ arm: n, slot, at });
  }

  private heard(m: { id: number; t: number | null }): void {
    const p = this.pending.get(m.id);
    if (!p) return;
    this.pending.delete(m.id);
    try { if (this.node) p.from.disconnect(this.node, 0, p.slot); } catch { /* the sound ended and took its connections with it */ }
    this.busy[p.slot] = false;
    if (m.t === null) { this.push({ type: p.type, id: p.id, scheduledMs: p.sched, graphMs: null, renderedMs: null, bodyInMs: p.body, confirm: p.confirm }); return; }
    // context time to the page's clock
    const ts = this.ctx.getOutputTimestamp ? this.ctx.getOutputTimestamp() : null;
    const at = ts && typeof ts.contextTime === 'number' && typeof ts.performanceTime === 'number' && ts.performanceTime > 0
      ? ts.performanceTime + (m.t - ts.contextTime) * 1000
      : performance.now() - (this.ctx.currentTime - m.t) * 1000;
    // in the graph: the context's own clock from the start call to the first samples, on top of the scheduling
    const graphMs = Math.round((p.sched + Math.max(0, m.t - p.at) * 1000) * 10) / 10;
    this.push({ type: p.type, id: p.id, scheduledMs: p.sched, graphMs, renderedMs: Math.round((at - p.ms) * 10) / 10, bodyInMs: p.body, confirm: p.confirm });
  }

  private push(r: OnsetResult): void { this.results.push(r); this.total++; if (this.results.length > 400) this.results.shift(); }

  /** how many have been measured since the start */
  total = 0;
  private taken = 0;
  /**
   * The results since the last call. (The reader used to keep an index into `results`, which holds the last 400: once
   * 400 had been measured the index stood at the end and nothing more was ever read. Every run longer than 400 sounds
   * reported its first 400 and no more: an outing 400 of 507, the half-hour soak 400 of 2,525. Found 2026-12-20.)
   */
  drain(): OnsetResult[] {
    const fresh = Math.min(this.total - this.taken, this.results.length);
    this.taken = this.total;
    return fresh > 0 ? this.results.slice(-fresh) : [];
  }

  /** what the device adds, as the browser reports it (not measured) */
  deviceMs(): { base: number; output: number } {
    return { base: Math.round((this.ctx.baseLatency ?? 0) * 10000) / 10, output: Math.round(((this.ctx as AudioContext).outputLatency ?? 0) * 10000) / 10 };
  }
}
