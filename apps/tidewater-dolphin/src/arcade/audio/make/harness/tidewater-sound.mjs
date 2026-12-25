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
//
// Three more things, each only when the run asks for it by an environment variable (2026-12-22):
//   SOUND_RECORD_TO=<port>   everything that reaches a destination is also recorded (a MediaRecorder on a stream
//                            destination beside the real one: the same sum, Tidewater's soundscape and the arcade's)
//                            and posted every four seconds to make/tape-receiver.mjs on that port, which writes
//                            <its out>.webm. This is the game's actual output in the browser, for a person to
//                            listen to and for measuring; it is not a render.
//   SOUND_SET=<json>         written into the sound's section of the game's progress document before the player
//                            starts (a returning player's saved settings: {"voiceOn":true})
//   SOUND_BLOCK=<glob>       requests for these files are made to fail (`**/voice/voxcpm2/*.ogg`): recordings that
//                            cannot be fetched, to see in the game that nothing is said for their cues, by anyone,
//                            and that play goes on
//   SOUND_DURING=<list>      things done by a hand on the settings WHILE A LINE IS BEING READ, each as
//                            <line number>:<what>, comma between: `2:mute` (the game muted 0.5 s into the second
//                            line, unmuted 3.5 s later), `3:off` (narration switched off 0.5 s into the third, on
//                            again 3 s later), `1:level=0.4` (the narration level written 0.4 s into the first).
//                            What was done and what the sound's gains read just after is kept in
//                            window.__TW_HOOK.marks and sent to the run's tape receiver (<run>.marks.ndjson).
//   SOUND_TODAY=<length>     (2026-12-25) the outing is begun as a PLAYER begins it in the default interface: the page
//                            opens on Astra's Today (`today=1` is added to the lab's address), the length named
//                            (dip, swim or voyage) is chosen by a press on its radio, and the one launch button is
//                            pressed, all in Astra's own frame; only then does the policy's body play. Without it a
//                            run goes straight to the water, as every lab run does. What was pressed is kept in
//                            window.__TW_TODAY and in the run's record (`final.soundToday`).
//   SOUND_VIEW=<view>:<after>:<hold>   (2026-12-25, afternoon) the view key pressed for the player during a flight, as a
//                            player presses it: once the aircraft in hand has been more than 30 m up for <after>
//                            seconds (8), V is pressed until the craft's own state says <view> (`cockpit` or
//                            `close`), the view is left alone for <hold> seconds (12), and V is pressed until it says
//                            `chase` again. Real key presses; the body goes on flying. Nothing else is touched. What
//                            was pressed, and what the craft said its view was, is in the run's record
//                            (`final.soundView`). For a capture of the cockpit mix IN THE GAME that is long enough
//                            to measure (18's own look flight stays 0.8 s in it).
import base from './tidewater.mjs';

// (exported: sound-capture-preload.mjs puts the same meter and recorder into a page another owner's script opens)
export const METER = (recordTo) => {
  const S = (window.__TW_SUM = { contexts: 0, rates: [], inputs: [], ready: false, now: null, failed: null, recorded: 0, recordFailed: null });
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
  // Observe what the game actually schedules, without connecting a source to the output
  // or modifying the buffer. In particular, do not trust a sound ID alone.
  if (recordTo) {
    const start = AudioBufferSourceNode.prototype.start;
    const report = (data) => fetch(`http://127.0.0.1:${recordTo}/marks`, { method: 'POST', body: JSON.stringify(data) }).catch(() => {});
    const drivers = new Set();
    AudioBufferSourceNode.prototype.start = function (...args) {
      const result = start.apply(this, args);
      const api = window.__ARCADE?.audio, d = api?.driver;
      if (!d) return result;
      drivers.add(d);
      const bank = d.bank, id = Object.keys(bank.manifest.sounds)
        .find((key) => key.startsWith('voice.') && bank.get(key) === this.buffer);
      if (!id) return result;
      const ctx = this.context, [when, offset = 0] = args, entry = bank.entry(id);
      const base = { id, when, offset, requestedAt: ctx.currentTime, t: d.t, by: d.late(), entry,
        duration: this.buffer.duration, sampleRate: this.buffer.sampleRate, sameHost: ctx === window.__app.audio.ctx,
        sameBuffer: this.buffer === bank.get(id), drivers: drivers.size };
      const snapshot = (what) => {
        const sum = window.__TW_SUM;
        report({ ...base, what, at: ctx.currentTime, state: d.parts.voice.state(), contexts: sum.contexts,
          mute: window.__app.audio.muted, sample: sum.now, master: d.core.master.gain.value,
          music: d.core.bus.music.gain.value, duck: d.core.duck.music.g.gain.value, duckUntil: d.core.duck.music.until,
          voice: d.core.bus.voice.gain.value, files: performance.getEntriesByType('resource').filter((r) => r.name.includes('/voice/')).map((r) => new URL(r.name).pathname) });
      };
      queueMicrotask(() => snapshot('scheduled'));
      setTimeout(() => snapshot('during'), 1000 * (when - ctx.currentTime + 0.7));
      this.addEventListener('ended', () => snapshot('ended'), { once: true });
      return result;
    };
  }
  const meters = new Map();
  const connect = AudioNode.prototype.connect;
  const meterFor = (ctx) => {
    let m = meters.get(ctx);
    if (m) return m;
    m = { node: null, waiting: [], used: 0, rec: null };
    meters.set(ctx, m);
    if (recordTo) {
      // the same sum the loudspeakers get, into a recorder: posted in numbered pieces, put in order by the receiver
      try {
        m.rec = ctx.createMediaStreamDestination();
        const r = new MediaRecorder(m.rec.stream, { mimeType: 'audio/webm;codecs=opus', audioBitsPerSecond: 256000 });
        let seq = 0;
        r.ondataavailable = (e) => { if (!e.data || !e.data.size) return; const n = seq++; fetch(`http://127.0.0.1:${recordTo}/audio?seq=${n}`, { method: 'POST', body: e.data }).then(() => { S.recorded++; }).catch((err) => { S.recordFailed = String(err); }); };
        r.start(4000);
        S.recorder = r;
      } catch (e) { S.recordFailed = String(e); m.rec = null; }
    }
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
  const record = (node, m) => { if (m.rec) { try { connect.call(node, m.rec); } catch (e) { S.recordFailed = String(e); } } };
  AudioNode.prototype.connect = function (dest, ...rest) {
    const r = connect.call(this, dest, ...rest);
    try { if (dest instanceof AudioDestinationNode) { const m = meterFor(dest.context); record(this, m); if (m.node) tap(this, m); else m.waiting.push(this); } } catch (e) { S.failed = String(e); }
    return r;
  };
};

/** a returning player's saved sound settings, and a hand on them while a line is being read */
const HOOK = ({ set, during }) => {
  const H = (window.__TW_HOOK = { marks: [], set: null, failed: null });
  const at = () => Math.round(performance.now()) / 1000;
  const sound = () => window.__TW_SOUND && window.__TW_SOUND.driver;
  const gains = () => { const d = sound(); if (!d) return null; const g = (n) => Math.round(n.gain.value * 1000) / 1000; return { master: g(d.core.master), voice: g(d.core.bus.voice), music: g(d.core.bus.music), contextTime: Math.round(d.core.ctx.currentTime * 100) / 100 }; };
  const voice = () => { const d = sound(); try { return d ? d.parts.voice.state() : null; } catch { return null; } };
  // (kept in the page, and sent at once to the run's tape receiver, which writes <run>.marks.ndjson: the lab's
  // player keeps only part of what an adapter reads at the end of a run)
  const port = new URLSearchParams(location.search).get('soundTapeTo');
  const mark = (what, more = {}) => { const m = { at: at(), what, ...more, voice: voice(), gains: gains() }; H.marks.push(m); if (port) fetch(`http://127.0.0.1:${port}/marks`, { method: 'POST', body: JSON.stringify(m) }).catch(() => {}); };
  // the game's own progress document, written the way its settings sheet writes (in place), never saved to storage in
  // a run that has noSave
  const write = (v) => { const P = window.__ARCADE && window.__ARCADE.progress; if (!P) throw new Error('no progress document'); const s = P.section('sound', {}); Object.assign(s.data, v); try { s.save(); } catch { /* a run with noSave */ } };
  try { if (set) { write(set); H.set = set; } } catch (e) { H.failed = String(e); }
  // the last two seconds before each mark of a line's beginning: the voice bus, whether the sound thinks narration is on,
  // and what the progress document's sound section says, every 40 ms (a line that began with the bus part shut, once,
  // on 2026-12-22, after narration had been switched off and on again: this is what was missing to say why)
  const ring = [];
  const look = () => { const d = sound(), P = window.__ARCADE && window.__ARCADE.progress, sec = P && P.data && P.data.sections ? P.data.sections.sound : undefined; return [at(), d ? Math.round(d.core.bus.voice.gain.value * 1000) / 1000 : null, d ? (d.settings.voiceOn ? 1 : 0) : null, sec === undefined ? null : sec.voiceOn === true ? 1 : 0, sec === undefined ? null : typeof sec.voice === 'number' ? sec.voice : 'unset']; };
  const todo = new Map();
  for (const item of during) { const [n, what] = item.split(':'); todo.set(Number(n), what); }
  let lines = 0, was = false;
  setInterval(() => {
    const v = voice();
    if (!v) return;
    ring.push(look()); if (ring.length > 55) ring.shift();
    if (v.speaking && !was) {
      lines++;
      mark('a line begins', { line: lines, before: { columns: ['at', 'voice bus', 'the sound has narration on', 'the saved switch', 'the saved level'], every40ms: ring.slice() } });
      const what = todo.get(lines);
      try {
        if (what && what.startsWith('level=')) setTimeout(() => { write({ voice: Number(what.slice(6)) }); mark(`the narration level written as ${what.slice(6)}, 0.4 s into the line`, { line: lines }); setTimeout(() => mark('0.6 s after the level was written', { line: lines }), 600); }, 400);
        else if (what === 'mute') setTimeout(() => { window.__app.audio.setMuted(true); mark('the game muted, 0.5 s into the line', { line: lines }); setTimeout(() => mark('0.15 s after the mute', { line: lines }), 150); setTimeout(() => { window.__app.audio.setMuted(false); mark('unmuted, 3.5 s later', { line: lines }); setTimeout(() => mark('0.5 s after the unmute', { line: lines }), 500); }, 3500); }, 500);
        else if (what === 'off') setTimeout(() => { write({ voiceOn: false }); mark('narration switched off, 0.5 s into the line', { line: lines }); setTimeout(() => mark('0.5 s after narration was switched off', { line: lines }), 500); setTimeout(() => { write({ voiceOn: true }); mark('narration switched on again, 3 s later', { line: lines }); setTimeout(() => mark('0.6 s after narration was switched on again', { line: lines }), 600); setTimeout(() => mark('3 s after narration was switched on again', { line: lines }), 3000); }, 3000); }, 500);
      } catch (e) { H.failed = String(e); }
    }
    if (!v.speaking && was) mark('the line has ended', { line: lines });
    was = v.speaking;
  }, 40);
};

const recordTo = Number(process.env.SOUND_RECORD_TO || 0) || 0;
const set = process.env.SOUND_SET ? JSON.parse(process.env.SOUND_SET) : null;
const during = (process.env.SOUND_DURING || '').split(',').map((x) => x.trim()).filter(Boolean);
const block = process.env.SOUND_BLOCK || '';
const today = (process.env.SOUND_TODAY || '').toLowerCase();
const LENGTHS = { dip: 'Dip', swim: 'Swim', voyage: 'Voyage' };
const viewSpec = process.env.SOUND_VIEW || '';
// (not awaited: it watches the flight from Node while the policy's body flies, and can fail without touching the run)
const watchView = (page, spec) => {
  const [want = 'cockpit', afterS = '8', holdS = '12'] = spec.split(':');
  const V = { asked: spec, want, pressed: [], inView: null, heldFromS: null, heldToS: null, backTo: null, failed: null, done: false };
  const nap = (ms) => new Promise((r) => setTimeout(r, ms));
  const read = () => page.evaluate(() => { const a = window.__ARCADE && window.__ARCADE.state(['craft', 'mode']); const c = a && a.mode === 'arcade' ? a.craft : null; return c ? { id: c.id, mode: c.mode, height: c.height, view: c.view, t: Math.round(performance.now()) / 1000 } : null; }).catch(() => null);
  const keep = () => page.evaluate((v) => { window.__TW_VIEW = v; }, V).catch(() => {});
  const pressTo = async (view) => {
    for (const key of ['KeyV', 'KeyC']) {          // V is the flight layer's key for it; C is the Sortie's own where that layer is off
      for (let i = 0; i < 3; i++) {
        const c = await read(); if (!c) return null; if (c.view === view) return c;
        await page.keyboard.press(key); V.pressed.push({ key, atS: c.t, from: c.view }); await nap(450);
      }
      const c = await read(); if (!c || c.view === view) return c;
    }
    return read();
  };
  (async () => {
    try {
      let up = null;
      for (;;) {
        const c = await read();
        if (c && c.mode === 'air' && c.height > 30) { up = up ?? Date.now(); if (Date.now() - up > Number(afterS) * 1000) break; } else up = null;
        await nap(300);
      }
      const c1 = await pressTo(want); V.inView = c1 ? c1.view : null; V.heldFromS = c1 ? c1.t : null; await keep();
      await nap(Number(holdS) * 1000);
      const c2 = await read(); V.heldToS = c2 ? c2.t : null; V.viewAtTheEndOfTheHold = c2 ? c2.view : null;
      const c3 = await pressTo('chase'); V.backTo = c3 ? c3.view : null;
    } catch (e) { V.failed = String(e); }
    V.done = true; await keep();
  })();
};
if (today && !LENGTHS[today]) throw new Error(`SOUND_TODAY=${today}: dip, swim or voyage`);

export default {
  ...base,
  id: 'tidewater',
  label: 'Tidewater Dolphin (sound on, metered)',
  // (the lab's adapter takes { save, audio } since 2026-12-21; an older one has ?noAudio in every URL)
  url(b, flags = '', o = {}) { return base.url(b, [today ? 'today=1' : '', flags].filter(Boolean).join('&'), { ...o, audio: true }).replace('?noAudio&', '?'); },
  async begin(page) {
    if (block) await page.route(block, (r) => r.abort());
    await page.evaluate(METER, recordTo);
    if (set || during.length) await page.evaluate(HOOK, { set, during });
    if (viewSpec) watchView(page, viewSpec);
    if (!today) { await base.begin.call(this, page); return; }
    // a player's start: Astra's Today, the length chosen, the launch button pressed (real presses in Astra's frame;
    // the first of them is the first press of the visit and wakes the sound, as it does for a person)
    const T = { asked: today, interface: null, offered: null, pressed: null, at: null };
    await page.waitForFunction(() => { const G = window.__GLASS; return !!(G && G.mode === 'astra' && G.astra && G.astra.isShown); }, null, { timeout: 120000, polling: 250 });
    await page.waitForFunction(() => { const u = window.__ARCADE.state(['ui']).ui; return !!(u && u.astra && u.astra.page === 'Today'); }, null, { timeout: 60000, polling: 250 });
    T.interface = 'astra';
    const F = page.frameLocator('.ba-astra iframe');
    const duration = () => page.evaluate(() => window.__GLASS.astra.api.read().preferences.duration);
    T.offered = ['dip', 'swim', 'voyage'][await duration()];
    const want = ['dip', 'swim', 'voyage'].indexOf(today);
    if ((await duration()) !== want) {
      await F.getByRole('radio', { name: new RegExp('^' + LENGTHS[today]) }).first().click();
      await page.waitForFunction((n) => window.__GLASS.astra.api.read().preferences.duration === n, want, { timeout: 15000, polling: 150 });
    }
    const b = F.getByRole('button', { name: /^(Dip|Swim|Voyage) as / }).first();
    T.pressed = (await b.innerText()).replace(/\s+/g, ' ').trim();
    await b.click();
    await page.waitForFunction(() => { const u = window.__ARCADE.state(['ui']).ui; return !!(u && u.astra && u.astra.page === 'Play'); }, null, { timeout: 30000, polling: 200 });
    T.at = await page.evaluate(() => Math.round(performance.now()) / 1000);
    await page.evaluate((t) => { window.__TW_TODAY = t; }, T);
    await page.waitForTimeout(300);
  },
  // the hook's marks and the recorder's count go into the run's record with what the lab's adapter reads at the end
  // (play.mjs keeps it as `final`)
  finalSrc: `() => { const f = (${base.finalSrc})() || {}; f.soundHook = window.__TW_HOOK ? { set: window.__TW_HOOK.set, failed: window.__TW_HOOK.failed, marks: window.__TW_HOOK.marks } : null; f.soundRecorder = window.__TW_SUM ? { pieces: window.__TW_SUM.recorded, failed: window.__TW_SUM.recordFailed } : null; f.soundToday = window.__TW_TODAY ?? null; f.soundView = window.__TW_VIEW ?? null; return f; }`,
};
