// 06 Sound, for a TRIAL tree only: the playtest lab's Tidewater adapter with the game's sound left ON, and a
// meter on everything that reaches the loudspeakers.
//
// The lab's adapter (tools/playtest/games/tidewater.mjs, prompt 09's) builds every run's URL with ?noAudio,
// which is right for almost every run. Under ?noAudio&soundProbe the arcade's sound runs silently in a
// context of its own; what that cannot show is the path a player actually hears: Tidewater's own soundscape
// and the arcade's sound together in the one AudioContext Tidewater makes at the first click. This adapter
// is the lab's, unchanged, with `noAudio` left out of the URL and, before the start overlay is clicked, a
// meter put on every connection to an AudioDestinationNode. Nothing of the game is changed and nothing is
// audible to anyone (a headless browser on a machine nobody is listening to).
//
// To use: copy this file into tools/playtest/games/ of a trial tree (it is not put into 09's folder on any
// branch), then
//   node tools/playtest/play.mjs tidewater-sound --policy=<name> --inject --flags=soundProbe --out=<new folder>
// The meter's readings travel in the sound's own `audio:probe` events (module.ts reads window.__TW_SUM), so
// make/tape.mjs prints them with everything else: how many contexts were made, how many things are connected
// to a destination, and for each of them and for their sum: peak, RMS, and samples over full scale.
import base from './tidewater.mjs';

const METER = () => {
  const S = (window.__TW_SUM = { contexts: 0, rates: [], inputs: [], ready: false, now: null, failed: null });
  const AC = window.AudioContext;
  window.AudioContext = new Proxy(AC, { construct(target, args) { const c = new target(...args); S.contexts++; S.rates.push(c.sampleRate); return c; } });
  const CODE = `
  class Sum extends AudioWorkletProcessor {
    constructor() { super(); this.n = 8; this.reset(); this.total = { peak: 0, over: 0, blocks: 0 }; this.since = 0; }
    reset() { this.pk = new Array(this.n + 1).fill(0); this.sq = new Array(this.n + 1).fill(0); this.cnt = 0; this.over = 0; }
    process(inputs) {
      const N = 128, sumL = new Float32Array(N), sumR = new Float32Array(N);
      for (let i = 0; i < this.n; i++) {
        const inp = inputs[i]; if (!inp || !inp.length) continue;
        const L = inp[0], R = inp[1] || inp[0];
        let pk = 0, sq = 0;
        for (let k = 0; k < L.length; k++) { const a = L[k], b = R[k]; sumL[k] += a; sumR[k] += b; const m = Math.max(a < 0 ? -a : a, b < 0 ? -b : b); if (m > pk) pk = m; sq += (a * a + b * b) / 2; }
        if (pk > this.pk[i]) this.pk[i] = pk; this.sq[i] += sq;
      }
      let pk = 0, sq = 0;
      for (let k = 0; k < N; k++) { const a = sumL[k], b = sumR[k]; const m = Math.max(a < 0 ? -a : a, b < 0 ? -b : b); if (m > pk) pk = m; if (m > 1) this.over++; sq += (a * a + b * b) / 2; }
      if (pk > this.pk[this.n]) this.pk[this.n] = pk; this.sq[this.n] += sq; this.cnt += N;
      if (pk > this.total.peak) this.total.peak = pk; this.total.blocks++;
      this.since += N;
      if (this.since >= sampleRate) {
        this.total.over += this.over;
        this.port.postMessage({ t: currentTime, peak: this.pk.slice(), rms: this.sq.map((s) => Math.sqrt(s / Math.max(1, this.cnt))), over: this.over, totalPeak: this.total.peak, totalOver: this.total.over });
        this.reset(); this.since = 0;
      }
      return true;
    }
  }
  registerProcessor('tw-sum', Sum);`;
  const meters = new Map();
  const connect = AudioNode.prototype.connect;
  const meterFor = (ctx) => {
    let m = meters.get(ctx);
    if (m) return m;
    m = { node: null, waiting: [], used: 0 };
    meters.set(ctx, m);
    ctx.audioWorklet.addModule(URL.createObjectURL(new Blob([CODE], { type: 'application/javascript' }))).then(() => {
      m.node = new AudioWorkletNode(ctx, 'tw-sum', { numberOfInputs: 8, numberOfOutputs: 0 });
      m.node.port.onmessage = (e) => {
        const d = e.data, db = (x) => (x > 0 ? Math.round(200 * Math.log10(x)) / 10 : -200);
        const second = { peakDb: db(d.peak[8]), rmsDb: db(d.rms[8]), over: d.over, each: S.inputs.map((inp, i) => ({ ...inp, peakDb: db(d.peak[i]), rmsDb: db(d.rms[i]) })) };
        S.now = { t: Math.round(d.t * 10) / 10, contexts: S.contexts, rates: S.rates, destinations: meters.size, connected: S.inputs.length, totalPeakDb: db(d.totalPeak), totalOver: d.totalOver, second };
        (S.series ??= []).push([S.now.t, second.peakDb, second.rmsDb, second.over, ...second.each.map((x) => x.rmsDb)]);
        if (S.series.length > 4000) S.series.shift();
      };
      S.ready = true;
      for (const n of m.waiting) tap(n, m);
      m.waiting = [];
    }).catch((e) => { S.failed = String(e); });
    return m;
  };
  const tap = (node, m) => {
    if (m.used >= 8) return;
    const i = m.used++;
    // which of the two soundscapes this is: the arcade's own output, or anything else (Tidewater's limiter)
    const mine = () => { try { return window.__TW_SOUND?.driver?.core?.out === node; } catch { return false; } };
    S.inputs.push({ get who() { return mine() ? 'arcade' : 'tidewater'; }, node: node.constructor.name });
    connect.call(node, m.node, 0, i);
  };
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = connect.call(this, dest, ...rest);
    try { if (dest instanceof AudioDestinationNode) { const m = meterFor(dest.context); if (m.node) tap(this, m); else m.waiting.push(this); } } catch (e) { S.failed = String(e); }
    return r;
  };
};

export default {
  ...base,
  id: 'tidewater',
  label: 'Tidewater Dolphin (sound on, metered)',
  url(b, flags = '') { return base.url(b, flags).replace('?noAudio&', '?'); },
  async begin(page) {
    await page.evaluate(METER);
    await base.begin.call(this, page);
  },
};
