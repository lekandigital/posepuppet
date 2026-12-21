#!/usr/bin/env node
// 06 Sound, for a TRIAL tree only: the game in a real browser with its sound ON, and the controls a player has over
// it used one after another while a meter listens to everything that reaches the loudspeakers:
//
//   the first click (Tidewater's soundscape makes the one AudioContext; the arcade's sound starts in it)
//   mute and unmute (the M key's own function, app.audio.setMuted)
//   the master volume (app.audio.setMasterVolume)
//   the page hidden and shown again (visibilitychange)
//
// For each: what the arcade's output and Tidewater's own measured before, during and after; whether the level came
// back; whether any second peaked over full scale or leapt over the baseline. It takes a play slot through the lab's
// own lock, like any run of the game, and plays nothing audible (a headless browser).
//
//   cd <trial tree> && node apps/tidewater-dolphin/src/arcade/audio/make/harness/sound-controls.mjs --url=http://127.0.0.1:<port> --out=<new result.json>
//
// Needs tools/playtest/games/tidewater-sound.mjs in the tree (a copy of the file beside this one). NOT checked here:
// a card that pauses the game (the sound's hold is called through the game's frame; it is tested on the stand-in).
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out');
if (!url || !out) { console.error('usage: sound-controls.mjs --url=http://127.0.0.1:<port> --out=<result.json>'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
const { launch } = await import(resolve(process.cwd(), 'tools/playtest/lib/browser.mjs'));
const adapter = (await import(resolve(process.cwd(), 'tools/playtest/games/tidewater-sound.mjs'))).default;

const result = { when: new Date().toISOString(), url: adapter.url(url, 'soundProbe'), steps: [], checks: [], errors: [] };
const { browser, context } = await launch({ slot: 'play', label: 'sound controls check (06)' });
let code = 1;
try {
  const page = await context.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e).slice(0, 300)));
  await page.goto(result.url);
  await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs });
  await adapter.begin(page); // the meter goes in, then the start overlay is clicked
  await page.waitForFunction(() => { const s = window.__TW_SOUND && window.__TW_SOUND.state(); return !!(s && s.phase === 'running' && window.__TW_SUM && window.__TW_SUM.now); }, null, { timeout: 90000 });
  const read = (label) => page.evaluate((lab) => {
    const S = window.__TW_SUM, st = window.__TW_SOUND.state(), each = S.now.second.each;
    const of = (w) => Math.max(-200, ...each.filter((e) => e.who === w).map((e) => e.rmsDb));
    return { step: lab, t: S.now.t, contextsMade: S.contexts, connected: each.map((e) => e.who), arcadeRmsDb: of('arcade'), tidewaterRmsDb: of('tidewater'), sumPeakDb: S.now.second.peakDb, wholeRunPeakDb: S.now.totalPeakDb, samplesOverFullScale: S.now.totalOver,
      phase: st.phase, own: st.own, faults: st.faults, sources: st.sources, nodes: st.nodes, contextState: window.__app.audio.ctx.state, sampleRate: window.__app.audio.ctx.sampleRate,
      oneContext: window.__TW_SOUND.driver.core.ctx === window.__app.audio.ctx, hostMuted: window.__app.audio.muted, hostVolume: window.__app.audio.volume, soundSaysMuted: st.muted, narrators: st.narrators };
  }, label);
  const step = async (label, act, waitS = 3) => { if (act) await page.evaluate(act); await page.waitForTimeout(waitS * 1000); const r = await read(label); result.steps.push(r); console.error(JSON.stringify(r)); return r; };
  const base = await step('baseline (ten seconds after the first click)', null, 10);
  const muted = await step('muted (app.audio.setMuted(true), the M key\'s function)', () => window.__app.audio.setMuted(true));
  const unmuted = await step('unmuted', () => window.__app.audio.setMuted(false), 4);
  const half = await step('master volume 0.5', () => { window.__TW_V = window.__app.audio.volume; window.__app.audio.setMasterVolume(0.5); }, 4);
  const full = await step('master volume back', () => window.__app.audio.setMasterVolume(window.__TW_V), 4);
  const hidden = await step('the page hidden (visibilitychange)', () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => true }); document.dispatchEvent(new Event('visibilitychange')); });
  const shown = await step('the page shown again', () => { Object.defineProperty(document, 'hidden', { configurable: true, get: () => false }); document.dispatchEvent(new Event('visibilitychange')); }, 4);
  const near = (a, b, tol) => Math.abs(a - b) <= tol;
  const check = (name, ok, detail) => { result.checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`); };
  check('one AudioContext was made, and the arcade\'s sound is in it (Tidewater\'s own)', base.contextsMade === 1 && base.oneContext && base.own === false, { contextsMade: base.contextsMade, oneContext: base.oneContext, own: base.own, sampleRate: base.sampleRate });
  check('both soundscapes reach the loudspeakers, and nothing else does', base.connected.length === 2 && base.connected.includes('arcade') && base.connected.includes('tidewater') && base.arcadeRmsDb > -70 && base.tidewaterRmsDb > -70, { connected: base.connected, arcadeRmsDb: base.arcadeRmsDb, tidewaterRmsDb: base.tidewaterRmsDb });
  check('mute silences the arcade\'s sound with Tidewater\'s', muted.arcadeRmsDb < -90 && muted.tidewaterRmsDb < -90, { arcadeRmsDb: muted.arcadeRmsDb, tidewaterRmsDb: muted.tidewaterRmsDb });
  check('the sound\'s own state block says muted while it is, and not when it is not (what an automated check reads)', muted.soundSaysMuted === true && base.soundSaysMuted === false && unmuted.soundSaysMuted === false, { before: base.soundSaysMuted, during: muted.soundSaysMuted, after: unmuted.soundSaysMuted });
  check('unmute brings it back to where it was (within 4 dB: the bay is not the same from second to second)', near(unmuted.arcadeRmsDb, base.arcadeRmsDb, 4), { before: base.arcadeRmsDb, after: unmuted.arcadeRmsDb });
  check('the master volume moves the arcade\'s sound with Tidewater\'s (down at 0.5, back afterwards)', half.arcadeRmsDb < base.arcadeRmsDb - 3 && half.tidewaterRmsDb < base.tidewaterRmsDb - 3 && near(full.arcadeRmsDb, base.arcadeRmsDb, 4), { at05: [half.arcadeRmsDb, half.tidewaterRmsDb], back: [full.arcadeRmsDb, full.tidewaterRmsDb], hostVolume: [half.hostVolume, full.hostVolume] });
  check('with the page hidden the arcade\'s way to the loudspeakers is closed, and it opens again', hidden.arcadeRmsDb < -90 && near(shown.arcadeRmsDb, base.arcadeRmsDb, 4), { hidden: hidden.arcadeRmsDb, shown: shown.arcadeRmsDb });
  const peaks = result.steps.map((r) => r.sumPeakDb);
  check('no second of any of it peaked over full scale, and none leapt more than 6 dB over the baseline second', shown.samplesOverFullScale === 0 && Math.max(...peaks) <= Math.max(base.sumPeakDb + 6, -6), { peaksDb: peaks, samplesOverFullScale: shown.samplesOverFullScale, wholeRunPeakDb: shown.wholeRunPeakDb });
  check('the sound had no fault of its own and the page threw nothing', shown.faults === 0 && result.errors.length === 0, { faults: shown.faults, errors: result.errors });
  result.series = await page.evaluate(() => window.__TW_SUM.series);
  result.ok = result.checks.every((c) => c.ok);
  code = result.ok ? 0 : 1;
} catch (e) { result.errors.push(String(e).slice(0, 500)); result.ok = false; }
await browser.close().catch(() => {});
writeFileSync(out, JSON.stringify(result, null, 1), { flag: 'wx' });
console.log(JSON.stringify({ ok: result.ok, checks: result.checks.map((c) => `${c.ok ? 'ok' : 'FAIL'} ${c.name}`), errors: result.errors }, null, 1));
process.exit(code);
