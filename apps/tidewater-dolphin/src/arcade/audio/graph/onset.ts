// When did the sound actually begin? A small audio worklet on one node (the effects bus, which is
// silent between confirmations) that reports the context time of the first block to rise above a
// floor after it was armed. With AudioContext.getOutputTimestamp() that context time becomes a
// time on the page's clock, so three things can be told apart for a move's confirmation:
//
//   scheduled   the event's publication to the call that started the sound (JavaScript; driver.heard)
//   rendered    the event's publication to the first samples of it in the graph (this file)
//   device      the context's own reported output delay (baseLatency + outputLatency): REPORTED by
//               the browser, not measured here, and not included in the other two
//
// Only made under ?soundProbe. It adds one node and is never in the path of the sound.

const CODE = `
class Onset extends AudioWorkletProcessor {
  constructor() {
    super(); this.armed = 0; this.deadline = 0; this.quiet = 99; this.lastRise = -1;
    this.port.onmessage = (e) => {
      const m = e.data; if (!m || !m.arm) return;
      // the sound may have begun before this message arrived: a rise since the event is that onset
      if (this.lastRise >= m.at - 0.004) this.port.postMessage({ id: m.arm, t: this.lastRise });
      else if (this.quiet >= 8) { this.armed = m.arm; this.deadline = currentTime + 0.3; }
      // the bus was already sounding (a bell still ringing): this onset cannot be told from it
      else this.port.postMessage({ id: m.arm, t: null });
    };
  }
  process(inputs) {
    const ch = inputs[0] && inputs[0][0];
    let peak = 0;
    if (ch) for (let i = 0; i < ch.length; i++) { const v = ch[i] < 0 ? -ch[i] : ch[i]; if (v > peak) peak = v; }
    if (peak < 0.0006) this.quiet++; else {
      // a rise out of at least 20 ms of quiet is an onset
      if (this.quiet >= 8) { this.lastRise = currentTime; if (this.armed) { this.port.postMessage({ id: this.armed, t: currentTime }); this.armed = 0; } }
      this.quiet = 0;
    }
    if (this.armed && currentTime > this.deadline) { this.port.postMessage({ id: this.armed, t: null }); this.armed = 0; }
    return true;
  }
}
registerProcessor('tw-onset', Onset);
`;

/** scheduledMs: the event's publication to the call that started the sound. graphMs: to the first samples of it in the
 *  graph (context time). renderedMs: to when the browser estimates those samples reach the output device (its own
 *  estimate of the device's delay is in this one). null: the bus was already sounding, so the onset could not be told. */
export interface OnsetResult { type: string; id: string; scheduledMs: number; graphMs: number | null; renderedMs: number | null }

export class OnsetProbe {
  private node: AudioWorkletNode | null = null;
  private pending = new Map<number, { type: string; id: string; ms: number; sched: number; at: number }>();
  private seq = 0;
  readonly results: OnsetResult[] = [];
  ready = false;

  constructor(private ctx: AudioContext, private tapped: AudioNode) {
    if (!ctx.audioWorklet || typeof Blob === 'undefined') return;
    const url = URL.createObjectURL(new Blob([CODE], { type: 'application/javascript' }));
    ctx.audioWorklet.addModule(url).then(() => {
      this.node = new AudioWorkletNode(ctx, 'tw-onset', { numberOfInputs: 1, numberOfOutputs: 0 });
      this.tapped.connect(this.node);
      this.node.port.onmessage = (e: MessageEvent) => this.heard(e.data as { id: number; t: number | null });
      this.ready = true;
    }).catch(() => { /* no worklets here: scheduling is still measured */ });
  }

  /** a confirmation was just started for an event published at `eventMs` (performance.now) */
  arm(type: string, id: string, eventMs: number, scheduledMs: number): void {
    if (!this.node) return;
    const n = ++this.seq;
    const at = this.ctx.currentTime;
    this.pending.set(n, { type, id, ms: eventMs, sched: scheduledMs, at });
    this.node.port.postMessage({ arm: n, at });
    if (this.pending.size > 8) { const first = this.pending.keys().next().value as number; const p = this.pending.get(first)!; this.pending.delete(first); this.push({ type: p.type, id: p.id, scheduledMs: p.sched, graphMs: null, renderedMs: null }); }
  }

  private heard(m: { id: number; t: number | null }): void {
    const p = this.pending.get(m.id);
    if (!p) return;
    this.pending.delete(m.id);
    if (m.t === null) { this.push({ type: p.type, id: p.id, scheduledMs: p.sched, graphMs: null, renderedMs: null }); return; }
    // context time to the page's clock
    const ts = this.ctx.getOutputTimestamp ? this.ctx.getOutputTimestamp() : null;
    const at = ts && typeof ts.contextTime === 'number' && typeof ts.performanceTime === 'number' && ts.performanceTime > 0
      ? ts.performanceTime + (m.t - ts.contextTime) * 1000
      : performance.now() - (this.ctx.currentTime - m.t) * 1000;
    // in the graph: the context's own clock from the start call to the first samples, on top of the scheduling
    const graphMs = Math.round((p.sched + Math.max(0, m.t - p.at) * 1000) * 10) / 10;
    this.push({ type: p.type, id: p.id, scheduledMs: p.sched, graphMs, renderedMs: Math.round((at - p.ms) * 10) / 10 });
  }

  private push(r: OnsetResult): void { this.results.push(r); if (this.results.length > 400) this.results.shift(); }

  /** what the device adds, as the browser reports it (not measured) */
  deviceMs(): { base: number; output: number } {
    return { base: Math.round((this.ctx.baseLatency ?? 0) * 10000) / 10, output: Math.round(((this.ctx as AudioContext).outputLatency ?? 0) * 10000) / 10 };
  }
}
