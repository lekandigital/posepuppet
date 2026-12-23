#!/usr/bin/env node
// 06 Sound, for a TRIAL tree that has 07's approved interface: narration in the settings a player really sees.
// 07 owns the interface; this only looks at it and at what the sound does with what it writes. Lekan, 2026-12-23:
// "Only Narration On/Off may be visible for narration."
//
// In the real game in a real browser, the sound on, saving on, a profile of its own (07's own way into the sheet:
// ?noCamera&today=1&glass=reference, the start clicked, the approved shell open):
//
//   what is shown            the rows the sheet shows that are about narration, with narration off and with it on
//   the switch alone         the Narration switch turns narration on: saved, and heard by the sound with no reload
//   an old save, opened      a save an older sheet wrote (a level of 0.6 and a narrator), loaded and the sheet opened:
//                            is anything in its sound section rewritten by the opening alone?
//   an old level             with that save, narration on: the voice bus is at the saved level
//   an old level of ZERO     the same with the level at 0: he is enabled and silent, and it is said so, for a decision
//   the network              every request for the arcade's audio over all the loads: of narration, the narrator's six
//
//   cd <trial tree> && node <this file> --url=http://127.0.0.1:<port> --out=<new folder>
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { join, resolve } from 'node:path';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out');
if (!url || !out) { console.error('usage: narration-sheet.mjs --url=http://127.0.0.1:<port> --out=<new folder>'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
mkdirSync(out, { recursive: true });
const { launch } = await import(resolve(process.cwd(), 'tools/playtest/lib/browser.mjs'));

const S = '.ba-shell .apv';
const result = { when: new Date().toISOString(), url: `${url}/?noCamera&today=1&glass=reference`, steps: [], checks: [], errors: [], audioRequests: {} };
const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, slot: 'play', label: 'narration in the approved settings sheet (06, trial)' });
let code = 1;
try {
  const page = await context.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e).slice(0, 300)));
  const asked = new Map();
  page.on('response', (r) => { const u = new URL(r.url()); if (/\/audio\/arcade\/|\/archive\/narrators\//.test(u.pathname)) { const e = asked.get(u.pathname) ?? { n: 0, status: [] }; e.n++; if (!e.status.includes(r.status())) e.status.push(r.status()); asked.set(u.pathname, e); } });
  const open = async (again) => {
    if (again) await page.reload({ waitUntil: 'domcontentloaded' }); else await page.goto(result.url, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__ARCADE)', null, { timeout: 15 * 60 * 1000, polling: 500 });
    await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  };
  // the saved document as the browser holds it, read without the game's help
  const stored = () => page.evaluate(() => { for (const k of Object.keys(localStorage)) { try { const j = JSON.parse(localStorage.getItem(k)); if (j && j.sections) return { key: k, sound: j.sections.sound ?? null }; } catch { /* not the document */ } } return null; });
  const seed = (sound) => page.evaluate((v) => { for (const k of Object.keys(localStorage)) { try { const j = JSON.parse(localStorage.getItem(k)); if (j && j.sections) { j.sections.sound = v; localStorage.setItem(k, JSON.stringify(j)); return true; } } catch { /* not the document */ } } return false; }, sound);
  const start = async () => {
    await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
    await page.waitForFunction('!!window.__GLASS && window.__GLASS.approved && window.__GLASS.approved.isOpen', null, { timeout: 60000 });
    await page.waitForFunction(() => { const a = window.__ARCADE.state(['audio']).audio; return !!(a && a.phase === 'running' && a.voice); }, null, { timeout: 120000 });
    // the shell opens on Today in a build with an outing; Sound is the third tab of its Settings. Reached by the shell's
    // own way there (what its gear and its Sound tab call), not by a press on either
    await page.evaluate(() => window.__GLASS.approved.go('Settings', { tab: 2 }));
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.ba-shell .apv strong')).some((e) => e.textContent.trim() === 'Narration'), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1200);
  };
  const look = (label) => page.evaluate((lab) => {
    const rows = [...new Set(Array.from(document.querySelectorAll('.ba-shell .apv strong, .ba-shell .apv h3, .ba-shell .apv label')).map((e) => e.textContent.trim()).filter(Boolean))];
    const groups = Array.from(document.querySelectorAll('.ba-shell .apv [role="radiogroup"]')).map((g) => g.getAttribute('aria-label'));
    const a = window.__ARCADE.state(['audio']).audio, d = window.__ARCADE.audio.driver;
    return { step: lab, rows, aboutNarration: rows.filter((r) => /narrat/i.test(r)), radioGroups: groups, sound: { on: a.voice.on, narrator: a.voice.narrator, files: a.voice.files, said: a.voice.said, missed: a.voice.missed, faults: a.faults, narration: a.narration, voiceBus: Math.round(d.core.bus.voice.gain.value * 1000) / 1000 } };
  }, label);
  const note = async (label, wait = 1.2) => { await page.waitForTimeout(wait * 1000); const r = await look(label); r.stored = await stored(); result.steps.push(r); console.error(JSON.stringify(r)); return r; };
  const flick = async () => { await page.locator(`${S} .row`, { has: page.locator('strong', { hasText: /^Narration$/ }) }).locator('button, [role="switch"]').first().click({ timeout: 15000 }); };

  // ---- a new player
  await open(false);
  await start();
  const fresh = await note('a new player: the sheet open, nothing touched');
  await page.screenshot({ path: join(out, '01-narration-off.png') });
  await flick();
  const on = await note('the Narration switch pressed', 3);
  await page.screenshot({ path: join(out, '02-narration-on.png') });
  // ---- a save an older sheet wrote: a level, and a narrator
  const OLD = { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false, voiceOn: false, voice: 0.6, narrator: 'george' };
  const seeded = await seed(OLD);
  await open(true);
  const beforeStart = await stored();
  await start();
  const opened = await note('an old save (level 0.6, narrator george, narration off): loaded, the sheet open, nothing touched', 2);
  await flick();
  const old = await note('that save, the Narration switch pressed', 3);
  // ---- the same with the level at zero
  const ZERO = { ...OLD, voice: 0 };
  await seed(ZERO);
  await open(true);
  await start();
  const zeroOpened = await note('an old save with the level at ZERO, narration off: loaded, the sheet open, nothing touched', 2);
  await flick();
  const zero = await note('that save, the Narration switch pressed', 3);
  await page.screenshot({ path: join(out, '03-level-zero-narration-on.png') });

  for (const [k, v] of [...asked].sort()) result.audioRequests[k] = v;
  const paths = [...asked.keys()], voicePaths = paths.filter((p) => /\/audio\/arcade\/voice\//.test(p)).sort();
  const check = (name, ok, detail) => { result.checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`); };
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  check('07\'s approved sheet is open and has a Narration row; narration is off for a new player and nothing has been said', fresh.rows.includes('Narration') && fresh.sound.on === false && fresh.sound.said === 0 && fresh.sound.voiceBus === 0, { rows: fresh.rows, sound: fresh.sound });
  check('WHAT IS SHOWN FOR NARRATION, narration off: the switch and no other row', same(fresh.aboutNarration, ['Narration']) && !fresh.radioGroups.includes('Narrator'), { aboutNarration: fresh.aboutNarration, radioGroups: fresh.radioGroups });
  check('THE SWITCH ALONE turns narration on: saved, and the sound has it with no reload (the voice bus opens)', on.sound.on === true && on.sound.voiceBus > 0.5 && !!on.stored && on.stored.sound && on.stored.sound.voiceOn === true && !('narrator' in on.stored.sound), { sound: on.sound, stored: on.stored && on.stored.sound });
  check('WHAT IS SHOWN FOR NARRATION, narration on: still the switch and no other row (Lekan, 2026-12-23: "Only Narration On/Off may be visible"). If this fails the row named is 07\'s to take out', same(on.aboutNarration, ['Narration']) && !on.radioGroups.includes('Narrator'), { aboutNarration: on.aboutNarration, radioGroups: on.radioGroups });
  check('an old save is in the browser as it was put there before the game started', seeded && !!beforeStart && same(beforeStart.sound, OLD), beforeStart && beforeStart.sound);
  check('NO REWRITE ON OPEN: with that save loaded and the sheet open, its sound section is exactly as it was (the level, the old narrator key and all)', !!opened.stored && same(opened.stored.sound, OLD), { was: OLD, is: opened.stored && opened.stored.sound });
  check('an old saved level is kept by the switch and is the level he is read at (0.6), and the old narrator key is left alone', old.sound.on === true && Math.abs(old.sound.voiceBus - 0.6) < 0.02 && old.stored.sound.voice === 0.6 && old.stored.sound.voiceOn === true && old.stored.sound.narrator === 'george' && old.sound.narrator === 'david', { sound: old.sound, stored: old.stored.sound });
  check('an old save with the level at zero is not rewritten by opening the sheet either', !!zeroOpened.stored && same(zeroOpened.stored.sound, ZERO), zeroOpened.stored && zeroOpened.stored.sound);
  check('FLAGGED FOR A DECISION, as the build stands: on a save whose narration level is ZERO the switch turns narration on, the level stays zero, and the narrator is ENABLED AND SILENT (the voice bus is at 0)', zero.sound.on === true && zero.sound.voiceBus === 0 && zero.stored.sound.voice === 0 && zero.stored.sound.voiceOn === true, { sound: zero.sound, stored: zero.stored.sound, rowsAboutNarration: zero.aboutNarration });
  check('THE NETWORK, over every load: of narration the page asked for the narrator\'s six files and nothing else', same(voicePaths.map((p) => p.slice(p.indexOf('/voice/') + 1)), ['flat', 'glide', 'offer', 'peak', 'start', 'swell'].map((c) => `voice/david/${c}.ogg`)) && !paths.some((p) => /george|naturalist|voxcpm2|\/archive\//i.test(p)), voicePaths.map((p) => `${p} x${asked.get(p).n} ${asked.get(p).status.join('/')}`));
  check('nothing was said, no cue was missed, the sound had no fault and the page threw nothing', [fresh, on, opened, old, zeroOpened, zero].every((r) => r.sound.said === 0 && r.sound.missed === 0 && r.sound.faults === 0) && result.errors.length === 0, { errors: result.errors });
  result.ok = result.checks.every((c) => c.ok);
  code = result.ok ? 0 : 1;
} catch (e) { result.errors.push(String(e).slice(0, 600)); result.ok = false; try { const p2 = context.pages()[0]; result.sheetAsItWas = await p2.evaluate(() => { const a = document.querySelector('.ba-shell .apv'); return a ? a.innerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '').slice(0, 5000) : null; }); await p2.screenshot({ path: join(out, '99-where-it-stopped.png') }); } catch { /* the page is gone */ } }
await browser.close().catch(() => {});
writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
console.log(JSON.stringify({ ok: result.ok, checks: result.checks.map((c) => `${c.ok ? 'ok' : 'FAIL'} ${c.name}`), errors: result.errors }, null, 1));
process.exit(code);
