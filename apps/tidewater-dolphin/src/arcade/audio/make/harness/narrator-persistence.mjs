#!/usr/bin/env node
// 06 Sound, for a TRIAL tree: the narrator's choice in the real game in a real browser, through the game's own
// progress document and the browser's own storage, across a reload.
//
//   the default            a new player: narration off, the original narrator, and what the build offers
//   chosen                 voiceOn and narrator written into progress.section('sound') and saved, the way a control of
//                          the sheet writes them: the sound has both within half a second, with no reload
//   after a reload         the page loaded again in the same browser profile: both are still there, and they came from
//                          the browser's storage (the saved document is read and shown)
//   an unknown value       written and saved: after a reload the original reads, and the page throws nothing
//
// The profile is the launcher's own temporary one: nobody's saved game is touched. The run takes a play slot through
// the lab's lock like any run of the game. The game's sound is not needed for this (it is the settings that are
// followed), so the lab's own Tidewater adapter is used as it is, with ?noSave left out so that saving is real.
//
//   cd <trial tree> && node apps/tidewater-dolphin/src/arcade/audio/make/harness/narrator-persistence.mjs --url=http://127.0.0.1:<port> --out=<new result.json>
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out');
if (!url || !out) { console.error('usage: narrator-persistence.mjs --url=http://127.0.0.1:<port> --out=<result.json>'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
const { launch } = await import(resolve(process.cwd(), 'tools/playtest/lib/browser.mjs'));
const adapter = (await import(resolve(process.cwd(), 'tools/playtest/games/tidewater.mjs'))).default;

const address = adapter.url(url, 'soundProbe').replace('&noSave', '');
const result = { when: new Date().toISOString(), url: address, steps: [], checks: [], errors: [] };
const { browser, context } = await launch({ slot: 'play', label: 'narrator persistence check (06)' });
let code = 1;
try {
  const page = await context.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e).slice(0, 300)));
  const load = async (again) => {
    if (again) await page.reload(); else await page.goto(address);
    await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs });
    await adapter.begin(page);
    await page.waitForFunction(() => { const a = window.__ARCADE && window.__ARCADE.state(['audio']).audio; return !!(a && a.phase === 'running' && a.voice); }, null, { timeout: 120000 });
  };
  const read = (label) => page.evaluate((lab) => {
    const a = window.__ARCADE.state(['audio']).audio;
    let doc = null;
    for (let i = 0; i < localStorage.length; i++) { const k = localStorage.key(i); try { const v = JSON.parse(localStorage.getItem(k)); if (v && v.sections && v.sections.sound) doc = { key: k, sound: v.sections.sound }; } catch { /* not a document */ } }
    return { step: lab, narrators: a.narrators, on: a.voice.on, narrator: a.voice.narrator, files: a.voice.files, secondSetLoaded: a.voice.naturalist, faults: a.faults, phase: a.phase, inStorage: doc };
  }, label);
  const note = async (label, wait = 0.8) => { await page.waitForTimeout(wait * 1000); const r = await read(label); result.steps.push(r); console.error(JSON.stringify(r)); return r; };
  const write = (o) => page.evaluate((v) => { const s = window.__ARCADE.progress.section('sound', {}); Object.assign(s.data, v); s.save(); }, o);
  await load(false);
  const fresh = await note('a new player');
  await write({ voiceOn: true, narrator: 'naturalist' });
  const chosen = await note('chosen and saved (no reload)', 2.5);
  await load(true);
  const again = await note('the page loaded again');
  await write({ voiceOn: false });
  await load(true);
  const off = await note('narration switched off, the page loaded again');
  await write({ narrator: 'a narrator this build has never heard of' });
  await load(true);
  const odd = await note('an unknown value saved, the page loaded again');
  const check = (name, ok, detail) => { result.checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`); };
  check('a new player: narration is off, the narrator is the original, and nothing of the second set has been fetched', fresh.on === false && fresh.narrator === 'george' && fresh.secondSetLoaded === 0, { on: fresh.on, narrator: fresh.narrator, secondSetLoaded: fresh.secondSetLoaded });
  check('the build offers both narrators (all six lines of each are in it)', Array.isArray(fresh.narrators) && fresh.narrators.join() === 'george,naturalist', { narrators: fresh.narrators });
  check('chosen through the game\'s progress document: the sound has the switch and the narrator within two and a half seconds, with no reload, and has fetched the second set', chosen.on === true && chosen.narrator === 'naturalist' && chosen.secondSetLoaded === 6, { on: chosen.on, narrator: chosen.narrator, secondSetLoaded: chosen.secondSetLoaded });
  check('after a reload both are still there, read from the browser\'s own storage', again.on === true && again.narrator === 'naturalist' && !!again.inStorage && again.inStorage.sound.narrator === 'naturalist', { on: again.on, narrator: again.narrator, inStorage: again.inStorage });
  check('with narration switched off the choice is kept across a reload, and the second set is not fetched for a player who is not listening', off.on === false && off.narrator === 'naturalist' && off.secondSetLoaded === 0, { on: off.on, narrator: off.narrator, secondSetLoaded: off.secondSetLoaded });
  check('a value that is not one of the two is read as the original after a reload', odd.narrator === 'george', { narrator: odd.narrator, saved: odd.inStorage && odd.inStorage.sound.narrator });
  check('the sound had no fault of its own and the page threw nothing', [fresh, chosen, again, off, odd].every((r) => r.faults === 0) && result.errors.length === 0, { errors: result.errors });
  result.ok = result.checks.every((c) => c.ok);
  code = result.ok ? 0 : 1;
} catch (e) { result.errors.push(String(e).slice(0, 500)); result.ok = false; }
await browser.close().catch(() => {});
writeFileSync(out, JSON.stringify(result, null, 1), { flag: 'wx' });
console.log(JSON.stringify({ ok: result.ok, checks: result.checks.map((c) => `${c.ok ? 'ok' : 'FAIL'} ${c.name}`), errors: result.errors }, null, 1));
process.exit(code);
