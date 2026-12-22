#!/usr/bin/env node
// 06 Sound, for a TRIAL tree only: new and returning players in the real game in a real browser, with the game's own
// sound ON (no probe, no soundAuto: the arcade's sound waits for Tidewater's context, as it does for a player).
//
//   before the first click   the page is loaded and nothing has been pressed: no audio context exists yet, and the
//                            sound's state block already lists the narrators this build has whole sets for (what a
//                            settings sheet reads to build its choice)
//   a new player             after the click: the sound runs in Tidewater's one context, narration is off, nothing
//                            has been said
//   a returning player       who saved narration on with `george`: after a reload the same, read from the browser's
//                            own storage; then `naturalist` chosen with no reload (the set is fetched), and kept by a
//                            reload; then narration switched off: the choice is kept
//   levels                   master, music and narration levels saved, a reload, and the sound's own gains read back
//
// It makes NO judgement of which narrator a player with no saved choice gets (that default is reported as read), and
// it never has narration on with any narrator but the two named above. No outing is played, so no line is spoken.
// It takes a play slot through the lab's own lock, in a browser profile of its own that the browser throws away.
//
//   cd <trial tree> && node apps/tidewater-dolphin/src/arcade/audio/make/harness/narrator-returning.mjs --url=http://127.0.0.1:<port> --out=<new result.json>
//
// Needs tools/playtest/games/tidewater-sound.mjs in the tree (a copy of the file beside this one).
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out');
if (!url || !out) { console.error('usage: narrator-returning.mjs --url=http://127.0.0.1:<port> --out=<result.json>'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
const { launch } = await import(resolve(process.cwd(), 'tools/playtest/lib/browser.mjs'));
const adapter = (await import(resolve(process.cwd(), 'tools/playtest/games/tidewater-sound.mjs'))).default;

const address = adapter.url(url, '', { save: true }).replace('&noSave', '');
const result = { when: new Date().toISOString(), url: address, steps: [], checks: [], errors: [], console: [] };
const { browser, context } = await launch({ slot: 'play', label: 'new and returning players, sound on (06)' });
let code = 1;
try {
  const page = await context.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (/arcade audio/.test(m.text())) result.console.push(m.text().slice(0, 240)); });
  const open = async (again) => {
    if (again) await page.reload(); else await page.goto(address);
    await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs });
    // the list is there when the manifest has been read; give that a moment, with nothing pressed
    await page.waitForFunction(() => { const a = window.__ARCADE && window.__ARCADE.state(['audio']).audio; return !!(a && Array.isArray(a.narrators) && a.narrators.length); }, null, { timeout: 20000 }).catch(() => {});
  };
  const before = (label) => page.evaluate((lab) => {
    const a = window.__ARCADE.state(['audio']).audio ?? null;
    const host = window.__app.audio ?? null;
    return { step: lab, block: a ? { phase: a.phase, why: a.why ?? null, narrators: a.narrators ?? null, narration: a.narration ?? null } : null, api: window.__ARCADE.audio ? window.__ARCADE.audio.narrators() : null, hostContext: host && host.ctx ? host.ctx.state : null, driver: !!(window.__ARCADE.audio && window.__ARCADE.audio.driver) };
  }, label);
  const click = async () => {
    await adapter.begin(page);
    await page.waitForFunction(() => { const a = window.__ARCADE.state(['audio']).audio; return !!(a && a.phase === 'running' && a.voice); }, null, { timeout: 120000 });
  };
  const after = (label) => page.evaluate((lab) => {
    const a = window.__ARCADE.state(['audio']).audio, d = window.__ARCADE.audio.driver, g = (n) => Math.round(n.gain.value * 1000) / 1000;
    let doc = null;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); try { const v = JSON.parse(localStorage.getItem(k)); if (v && v.sections && v.sections.sound) doc = v.sections.sound; } catch { /* not a document */ } }
    return { step: lab, narrators: a.narrators, on: a.voice.on, narrator: a.voice.narrator, said: a.voice.said, fellBack: a.voice.fellBack, loaded: { george: a.voice.files, naturalist: a.voice.naturalist }, own: a.own, oneContext: d.core.ctx === window.__app.audio.ctx, contexts: window.__TW_SUM ? window.__TW_SUM.contexts : null,
      gains: { master: g(d.core.master), music: g(d.core.bus.music), voice: g(d.core.bus.voice), world: g(d.core.bus.world) }, hostVolume: window.__app.audio.volume, faults: a.faults, phase: a.phase, inStorage: doc };
  }, label);
  const note = async (f, label, wait = 0.8) => { await page.waitForTimeout(wait * 1000); const r = await f(label); result.steps.push(r); console.error(JSON.stringify(r)); return r; };
  const write = (o) => page.evaluate((v) => { const s = window.__ARCADE.progress.section('sound', {}); Object.assign(s.data, v); s.save(); }, o);

  await open(false);
  const b0 = await note(before, 'loaded, nothing pressed');
  await click();
  const fresh = await note(after, 'a new player, after the first click', 2);
  await write({ voiceOn: true, narrator: 'george' });
  await open(true);
  const b1 = await note(before, 'a returning player (narration on, george), loaded, nothing pressed');
  await click();
  const geo = await note(after, 'that player after the first click', 2);
  await write({ narrator: 'naturalist' });
  const nat = await note(after, 'naturalist chosen (no reload)', 2.5);
  await open(true);
  await click();
  const nat2 = await note(after, 'the page loaded again', 2);
  await write({ voiceOn: false });
  await open(true);
  await click();
  const off = await note(after, 'narration switched off, the page loaded again', 2);
  await write({ master: 0.5, music: 0.4, voice: 0.6, voiceOn: true });
  const lv = await note(after, 'levels written: master 0.5, music 0.4, narration 0.6 and on (no reload)', 2.5);
  await open(true);
  await click();
  const lv2 = await note(after, 'the page loaded again', 2);
  await write({ master: 1, music: 0.8, voice: 1, voiceOn: false });

  const has = (list, n) => Array.isArray(list) && list.includes(n);
  const check = (name, ok, detail) => { result.checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`); };
  check('before the first click there is no audio context and no driver, and the sound\'s state block already lists every narrator this build has a whole set for (george and naturalist among them), the same list from arcade.audio.narrators()', b0.hostContext === null && b0.driver === false && !!b0.block && has(b0.block.narrators, 'george') && has(b0.block.narrators, 'naturalist') && JSON.stringify(b0.block.narrators) === JSON.stringify(b0.api), b0);
  const offer = b0.block && b0.block.narration;
  check('and with it, still before the click, everything a settings sheet needs for the choice: the same ids, a name to show for each ("Original (George)", "Naturalist"), who will read the next cue, and that narration is off', !!offer && JSON.stringify(offer.narrators) === JSON.stringify(b0.block.narrators) && offer.names && offer.names.george === 'Original (George)' && offer.names.naturalist === 'Naturalist' && has(offer.narrators, offer.chosen) && offer.on === false, offer);
  const offer1 = b1.block && b1.block.narration;
  check('for the returning player it says, before the click, that narration is on and george will read', !!offer1 && offer1.on === true && offer1.chosen === 'george' && offer1.saved === 'george', offer1);
  check('a new player, after the click: the arcade\'s sound runs in Tidewater\'s one context, narration is off and nothing has been said', fresh.own === false && fresh.oneContext === true && fresh.on === false && fresh.said === 0 && fresh.gains.voice === 0, { own: fresh.own, oneContext: fresh.oneContext, contexts: fresh.contexts, on: fresh.on, said: fresh.said, voiceGain: fresh.gains.voice, narratorAsRead: fresh.narrator });
  check('a returning player who saved narration on with george: the list is there before the click again, and after it narration is on with george, from the browser\'s own storage, with nothing of the Naturalist\'s set fetched', has(b1.block && b1.block.narrators, 'george') && geo.on === true && geo.narrator === 'george' && geo.loaded.george === 6 && geo.loaded.naturalist === 0 && !!geo.inStorage && geo.inStorage.narrator === 'george', { before: b1.block, on: geo.on, narrator: geo.narrator, loaded: geo.loaded, inStorage: geo.inStorage });
  check('naturalist chosen: the sound has it within two and a half seconds with no reload, and has fetched its six lines', nat.narrator === 'naturalist' && nat.on === true && nat.loaded.naturalist === 6, { narrator: nat.narrator, loaded: nat.loaded });
  check('and a reload keeps it', nat2.narrator === 'naturalist' && nat2.on === true && !!nat2.inStorage && nat2.inStorage.narrator === 'naturalist', { narrator: nat2.narrator, inStorage: nat2.inStorage });
  check('narration switched off: the choice is kept across a reload, the voice bus is shut, and its set is not fetched for a player who is not listening', off.on === false && off.narrator === 'naturalist' && off.gains.voice === 0 && off.loaded.naturalist === 0, { on: off.on, narrator: off.narrator, voiceGain: off.gains.voice, loaded: off.loaded });
  check('levels written through the progress document are the sound\'s own gains with no reload (music 0.4, narration 0.6; the master down from where it was)', Math.abs(lv.gains.music - 0.4) < 0.02 && Math.abs(lv.gains.voice - 0.6) < 0.02 && lv.gains.master < fresh.gains.master - 0.05, { before: fresh.gains, after: lv.gains });
  check('and are the same after a reload', Math.abs(lv2.gains.music - lv.gains.music) < 0.02 && Math.abs(lv2.gains.voice - lv.gains.voice) < 0.02 && Math.abs(lv2.gains.master - lv.gains.master) < 0.02, { reloaded: lv2.gains });
  check('nothing was said by anyone in any of it (no outing was played), nothing fell back, the sound had no fault and the page threw nothing', [fresh, geo, nat, nat2, off, lv, lv2].every((r) => r.said === 0 && r.fellBack === 0 && r.faults === 0) && result.errors.length === 0, { errors: result.errors });
  result.reportedNotJudged = { 'the narrator a player with no saved choice is given, as this build reads it': fresh.narrator, 'every narrator the build lists': b0.block ? b0.block.narrators : null };
  result.ok = result.checks.every((c) => c.ok);
  code = result.ok ? 0 : 1;
} catch (e) { result.errors.push(String(e).slice(0, 500)); result.ok = false; }
await browser.close().catch(() => {});
writeFileSync(out, JSON.stringify(result, null, 1), { flag: 'wx' });
console.log(JSON.stringify({ ok: result.ok, checks: result.checks.map((c) => `${c.ok ? 'ok' : 'FAIL'} ${c.name}`), errors: result.errors }, null, 1));
process.exit(code);
