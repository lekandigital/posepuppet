#!/usr/bin/env node
// 06 Sound, for a TRIAL tree only: new and returning players in the real game in a real browser, with the game's own
// sound ON (no probe, no soundAuto: the arcade's sound waits for Tidewater's context, as it does for a player).
// ONE narrator, and the only narration setting is on or off (Lekan, 2026-12-22).
//
//   before the first click   the page is loaded and nothing has been pressed: no audio context exists yet, and the
//                            sound's state block already says this build speaks with one narrator and that
//                            narration is on
//   a new player             after the click: the sound runs in Tidewater's one context, narration is on, nothing
//                            has been said
//   narration turned on      written into the progress document as a settings sheet writes it: heard by the sound
//                            with no reload; kept by a reload, read from the browser's own storage
//   a save of an earlier     with a `narrator` in it (each of the three ids a build of 2026-12-20 to 22 could write):
//   build                    narration stays on, the one narrator reads, the saved key is left where it is
//   narration off            kept across a reload, the voice bus shut
//   levels                   master, music and narration levels saved, a reload, and the sound's own gains read back
//   the network              every request the page made for the arcade's audio in all of it: of narration, only the
//                            narrator's six files; nothing of any other speaker, nothing from the archive
//
// No outing is played, so no line is spoken. It takes a play slot through the lab's own lock, in a browser profile
// of its own that the browser throws away.
//
// 2026-12-25: the page is opened as a player's is, on Today (`today=1` beside the lab's `noCamera`), in whichever
// interface the build shows by default (Astra's own package in its frame since 2026-12-23), and the result says which
// interface and which world it was. `--flags=world=legacy` is the original island; `--flags=ui=port` the hand port.
// The settings are written through the progress document here; a hand on the Narration switch is narration-sheet.mjs.
//
//   cd <trial tree> && node apps/tidewater-dolphin/src/arcade/audio/make/harness/narration-returning.mjs --url=http://127.0.0.1:<port> --out=<new result.json>
//
// Needs tools/playtest/games/tidewater-sound.mjs in the tree (a copy of the file beside this one).
import { existsSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out'), extra = arg('flags');
if (!url || !out) { console.error('usage: narration-returning.mjs --url=http://127.0.0.1:<port> --out=<result.json> [--flags=world=legacy]'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
const { launch } = await import(resolve(process.cwd(), 'tools/playtest/lib/browser.mjs'));
const adapter = (await import(resolve(process.cwd(), 'tools/playtest/games/tidewater-sound.mjs'))).default;
const A = await import(resolve(dirname(fileURLToPath(import.meta.url)), 'astra.mjs'));

const NARRATOR = 'voxcpm2', CUES = ['start', 'offer', 'peak', 'swell', 'flat', 'glide'];
const address = adapter.url(url, ['today=1', extra].filter(Boolean).join('&'), { save: true }).replace('&noSave', '');
const result = { when: new Date().toISOString(), url: address, interface: null, world: null, steps: [], checks: [], errors: [], console: [], audioRequests: {} };
const { browser, context } = await launch({ slot: 'play', label: 'new and returning players, sound on, one narrator (06)' });
let code = 1;
try {
  const page = await context.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (/arcade audio/.test(m.text())) result.console.push(m.text().slice(0, 240)); });
  // every request for the arcade's audio, and how it was answered
  const asked = new Map();
  page.on('response', (r) => { const u = new URL(r.url()); if (/\/audio\/arcade\/|\/archive\/narrators\//.test(u.pathname)) { const k = u.pathname; const e = asked.get(k) ?? { n: 0, status: [] }; e.n++; if (!e.status.includes(r.status())) e.status.push(r.status()); asked.set(k, e); } });
  page.on('requestfailed', (r) => { const u = new URL(r.url()); if (/\/audio\/arcade\//.test(u.pathname)) { const e = asked.get(u.pathname) ?? { n: 0, status: [] }; e.n++; e.status.push('failed'); asked.set(u.pathname, e); } });
  const open = async (again, extra = '') => {
    if (again) await page.reload(); else await page.goto(address + extra);
    await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs });
    // the block says whether the build can speak once the manifest has been read; give that a moment, with nothing pressed
    await page.waitForFunction(() => { const a = window.__ARCADE && window.__ARCADE.state(['audio']).audio; return !!(a && a.narration && Array.isArray(a.narration.narrators) && a.narration.narrators.length); }, null, { timeout: 20000 }).catch(() => {});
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
    return { step: lab, narrators: a.narrators, narration: a.narration, on: a.voice.on, narrator: a.voice.narrator, said: a.voice.said, missed: a.voice.missed, loaded: a.voice.files, voiceKeys: Object.keys(a.voice).sort(), own: a.own, oneContext: d.core.ctx === window.__app.audio.ctx, contexts: window.__TW_SUM ? window.__TW_SUM.contexts : null,
      gains: { master: g(d.core.master), music: g(d.core.bus.music), voice: g(d.core.bus.voice), world: g(d.core.bus.world) }, hostVolume: window.__app.audio.volume, faults: a.faults, phase: a.phase, inStorage: doc };
  }, label);
  const note = async (f, label, wait = 0.8) => { await page.waitForTimeout(wait * 1000); const r = await f(label); result.steps.push(r); console.error(JSON.stringify(r)); return r; };
  const write = (o) => page.evaluate((v) => { const s = window.__ARCADE.progress.section('sound', {}); Object.assign(s.data, v); s.save(); }, o);

  await open(false);
  const b0 = await note(before, 'loaded, nothing pressed');
  await click();
  result.interface = await A.interfaceUp(page, 120000).catch(() => null);
  result.world = await A.worldOf(page).catch(() => null);
  result.astraPage = result.interface === 'astra' ? await A.astraPage(page).catch(() => null) : null;
  const fresh = await note(after, 'a new player, after the first click', 2);
  await write({ voiceOn: false });
  const disabled = await note(after, 'narration off without a reload', 1);
  await write({ voiceOn: true });
  const on = await note(after, 'narration turned on (no reload)', 2.5);
  await open(true);
  const b1 = await note(before, 'a returning player (narration on), loaded, nothing pressed');
  await click();
  const back = await note(after, 'that player after the first click', 2);
  const old = [];
  for (const id of ['george', 'naturalist', 'voxcpm2', 'david', 'unknown', 7]) {
    await write({ narrator: id });
    await open(true);
    await click();
    old.push(await note(after, `a save of an earlier build with narrator "${id}", the page loaded again`, 2));
  }
  await write({ voiceOn: false });
  await open(false, '&soundVoice&soundNarrator=george');
  await click();
  const off = await note(after, 'narration switched off, the page loaded again', 2);
  await write({ master: 0.5, music: 0.4, voice: 0.6, voiceOn: true });
  const lv = await note(after, 'levels written: master 0.5, music 0.4, narration 0.6 and on (no reload)', 2.5);
  await open(true);
  await click();
  const lv2 = await note(after, 'the page loaded again', 2);
  await write({ master: 1, music: 0.8, voice: 1, voiceOn: false });

  for (const [k, v] of [...asked].sort()) result.audioRequests[k] = v;
  const paths = [...asked.keys()];
  const voicePaths = paths.filter((p) => /\/audio\/arcade\/voice\//.test(p)).sort();
  const want = CUES.map((c) => `voice/${NARRATOR}/${c}.ogg`).sort();
  const check = (name, ok, detail) => { result.checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`); };
  const one = (list) => Array.isArray(list) && list.length === 1 && list[0] === NARRATOR;
  check(`the interface is the one this run names (${result.interface}), on Today, with the bay held`, (extra && /(^|&)ui=port/.test(extra) ? result.interface === 'port' : result.interface === 'astra' && result.astraPage === 'Today'), { interface: result.interface, page: result.astraPage, world: result.world, address });
  check('before the first click there is no audio context and no driver, and the sound\'s state block already says this build speaks with one narrator (the same from arcade.audio.narrators()) and that narration is on', b0.hostContext === null && b0.driver === false && !!b0.block && one(b0.block.narrators) && one(b0.api) && !!b0.block.narration && one(b0.block.narration.narrators) && b0.block.narration.chosen === NARRATOR && b0.block.narration.on === true, b0);
  check('a new player, after the click: the arcade\'s sound runs in Tidewater\'s one context, narration is on, nothing has been said, and the six lines are loaded', fresh.own === false && fresh.oneContext === true && fresh.on === true && fresh.said === 0 && fresh.gains.voice === 1 && fresh.contexts === 1 && fresh.narrator === NARRATOR && fresh.loaded === 6, { own: fresh.own, oneContext: fresh.oneContext, contexts: fresh.contexts, on: fresh.on, said: fresh.said, voiceGain: fresh.gains.voice, narrator: fresh.narrator, loaded: fresh.loaded });
  check('the sound\'s own account of narration has one narrator in it and no other (no key for any other set)', JSON.stringify(fresh.voiceKeys) === JSON.stringify(['files', 'last', 'missed', 'narrator', 'on', 'said', 'speaking']), fresh.voiceKeys);
  check('narration turned on through the progress document: the sound has it within two and a half seconds with no reload (the voice bus opens)', disabled.on === false && on.on === true && on.gains.voice > 0.5 && !!on.inStorage && on.inStorage.voiceOn === true, { on: on.on, voiceGain: on.gains.voice, inStorage: on.inStorage });
  check('a reload keeps it: said before the click, and after it narration is on from the browser\'s own storage', !!b1.block && b1.block.narration.on === true && back.on === true && back.gains.voice > 0.5 && back.narrator === NARRATOR, { beforeTheClick: b1.block && b1.block.narration, after: { on: back.on, narrator: back.narrator } });
  check('a save an earlier build wrote a narrator into (legacy, unknown or malformed ID): narration stays on, the one narrator reads, and the saved key is left exactly where it is', old.every((r, i) => r.on === true && r.narrator === NARRATOR && one(r.narrators) && !!r.inStorage && r.inStorage.narrator === ['george', 'naturalist', 'voxcpm2', 'david', 'unknown', 7][i] && r.inStorage.voiceOn === true), old.map((r) => ({ on: r.on, narrator: r.narrator, saved: r.inStorage && r.inStorage.narrator })));
  check('narration switched off: kept across a reload, and the voice bus is shut', off.on === false && off.gains.voice === 0 && !!off.inStorage && off.inStorage.voiceOn === false, { on: off.on, voiceGain: off.gains.voice });
  check('levels written through the progress document are the sound\'s own gains with no reload (music 0.4, narration 0.6; the master down from where it was)', Math.abs(lv.gains.music - 0.4) < 0.02 && Math.abs(lv.gains.voice - 0.6) < 0.02 && lv.gains.master < fresh.gains.master - 0.05, { before: fresh.gains, after: lv.gains });
  check('and are the same after a reload', Math.abs(lv2.gains.music - lv.gains.music) < 0.02 && Math.abs(lv2.gains.voice - lv.gains.voice) < 0.02 && Math.abs(lv2.gains.master - lv.gains.master) < 0.02, { reloaded: lv2.gains });
  check('THE NETWORK, over every load: of narration the page asked for the narrator\'s six files and nothing else, each answered 200', JSON.stringify(voicePaths.map((p) => p.slice(p.indexOf('/voice/') + 1))) === JSON.stringify(want) && voicePaths.every((p) => asked.get(p).status.every((s) => s === 200 || s === 304)), voicePaths.map((p) => `${p} x${asked.get(p).n} ${asked.get(p).status.join('/')}`));
  check('and nothing of any other speaker or of the archive was asked for at all', !paths.some((p) => /george|naturalist|david|\/archive\//i.test(p)), paths.filter((p) => /george|naturalist|david|\/archive\//i.test(p)));
  check('no request for the arcade\'s audio failed', [...asked.values()].every((e) => e.status.every((s) => s === 200 || s === 206 || s === 304)), [...asked].filter(([, e]) => !e.status.every((s) => s === 200 || s === 206 || s === 304)));
  const all = [fresh, disabled, on, back, ...old, off, lv, lv2];
  check('nothing was said in any of it (no outing was played), no cue was missed, the sound had no fault and the page threw nothing', all.every((r) => r.said === 0 && r.missed === 0 && r.faults === 0) && result.errors.length === 0, { errors: result.errors });
  result.ok = result.checks.every((c) => c.ok);
  code = result.ok ? 0 : 1;
} catch (e) { result.errors.push(String(e).slice(0, 500)); result.ok = false; }
await browser.close().catch(() => {});
writeFileSync(out, JSON.stringify(result, null, 1), { flag: 'wx' });
console.log(JSON.stringify({ ok: result.ok, checks: result.checks.map((c) => `${c.ok ? 'ok' : 'FAIL'} ${c.name}`), errors: result.errors }, null, 1));
process.exit(code);
