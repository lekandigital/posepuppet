#!/usr/bin/env node
// 06 Sound, for a TRIAL tree that has 07's approved interface: narration in the settings a player really sees.
// 07 owns the interface; this only looks at it and at what the sound does with what it writes. Lekan, 2026-12-23:
// "The only narration control visible to players is Narration On/Off", and, of an old save with the narration level
// at zero: "When a player deliberately switches narration from off to on and the saved narration level is zero,
// restore the default narration level of 1. Preserve existing nonzero levels. Never rewrite saves simply because
// Settings was opened. Respect master volume and mute."
//
// In the real game in a real browser, the sound on, saving on, a profile of its own.
//
// 2026-12-25: re-pointed at the DEFAULT interface, which since 2026-12-23 is Astra's own package in its frame
// (`.ba-astra iframe`; 07's answer in REQUESTS.md, 2026-12-23 21:25: this file waited for `.ba-shell .apv`, which the
// default no longer has). The page says which interface it has. Under Astra the way in is a player's: Today, a real
// press on Settings (the first press of the visit, which wakes the sound), a press on its Sound tab, and the Narration
// switch pressed. With `--flags=ui=port` it is the hand port as before (?noCamera&today=1, the start clicked, the
// shell's own way to its Sound tab). `--flags=world=legacy` is the original island.
//
//   what is shown            the rows the sheet shows that are about narration, with narration off and with it on
//   the switch alone         the Narration switch turns narration on: saved, and heard by the sound with no reload
//   an old save, opened      a save an older sheet wrote (a level of 0.6 and a narrator), loaded and the sheet opened:
//                            is anything in its sound section rewritten by the opening alone?
//   an old level             with that save, narration on: the voice bus is at the saved level
//   an old level of ZERO     the same with the level at 0 and the master volume at 0.4: opened, nothing is rewritten;
//                            the switch pressed, the saved level is 1 and the voice bus is at 1; the master volume is
//                            where it was, in the save and at the output
//   ON at zero already       a save that already has narration on at zero: loaded and opened it is as it was left
//                            (enabled and silent); switched off and on again, the level is 1
//   muted                    a zero-level save, the game muted, the switch pressed: the level is back in the save,
//                            the output is shut; unmuted, it opens
//   the network              every request for the arcade's audio over all the loads: of narration, the narrator's six
//
//   cd <trial tree> && node <this file> --url=http://127.0.0.1:<port> --out=<new folder>
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out'), extra = arg('flags');
if (!url || !out) { console.error('usage: narration-sheet.mjs --url=http://127.0.0.1:<port> --out=<new folder> [--flags=world=legacy]'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
mkdirSync(out, { recursive: true });
const { launch } = await import(resolve(process.cwd(), 'tools/playtest/lib/browser.mjs'));
const A = await import(resolve(dirname(fileURLToPath(import.meta.url)), 'astra.mjs'));

const S = '.ba-shell .apv';
const result = { when: new Date().toISOString(), url: `${url}/?noCamera&today=1${extra ? '&' + extra : ''}`, interface: null, world: null, steps: [], checks: [], errors: [], audioRequests: {} };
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
  let ui = null;
  const running = () => page.waitForFunction(() => { const a = window.__ARCADE.state(['audio']).audio; return !!(a && a.phase === 'running' && a.voice); }, null, { timeout: 120000 });
  const start = async () => {
    ui = await A.interfaceUp(page, 120000).catch(() => null);
    if (ui === 'astra') {
      // a player's way: Today, a press on Settings (the first press of the visit: it wakes the sound), then Sound
      await A.waitAstraPage(page, 'Today', 60000);
      await A.openSound(page);
      await running();
      await page.waitForTimeout(1200);
      return;
    }
    await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
    await page.waitForFunction('!!window.__GLASS && window.__GLASS.approved && window.__GLASS.approved.isOpen', null, { timeout: 60000 });
    await running();
    // the shell opens on Today in a build with an outing; Sound is the third tab of its Settings. Reached by the shell's
    // own way there (what its gear and its Sound tab call), not by a press on either
    await page.evaluate(() => window.__GLASS.approved.go('Settings', { tab: 2 }));
    await page.waitForFunction(() => Array.from(document.querySelectorAll('.ba-shell .apv strong')).some((e) => e.textContent.trim() === 'Narration'), null, { timeout: 20000 }).catch(() => {});
    await page.waitForTimeout(1200);
  };
  const shown = async () => {
    if (ui === 'astra') { const r = await A.soundRows(page); return { rows: r.rows, groups: r.radioGroups, sliders: r.sliders, pressed: await A.narrationSwitch(page).getAttribute('aria-pressed') }; }
    return page.evaluate(() => ({ rows: [...new Set(Array.from(document.querySelectorAll('.ba-shell .apv strong, .ba-shell .apv h3, .ba-shell .apv label')).map((e) => e.textContent.trim()).filter(Boolean))], groups: Array.from(document.querySelectorAll('.ba-shell .apv [role="radiogroup"]')).map((g) => g.getAttribute('aria-label')), sliders: null, pressed: null }));
  };
  const look = async (label) => {
    const sh = await shown();
    const sound = await page.evaluate(() => {
      const a = window.__ARCADE.state(['audio']).audio, d = window.__ARCADE.audio.driver;
      return { on: a.voice.on, narrator: a.voice.narrator, files: a.voice.files, said: a.voice.said, missed: a.voice.missed, faults: a.faults, narration: a.narration, levelsRestored: a.levelsRestored, muted: a.muted, unknown: Object.fromEntries(d.unknown), voiceBus: Math.round(d.core.bus.voice.gain.value * 1000) / 1000, master: Math.round(d.core.master.gain.value * 10000) / 10000 };
    });
    return { step: label, rows: sh.rows, aboutNarration: sh.rows.filter((r) => /narrat/i.test(r)), radioGroups: sh.groups, sliders: sh.sliders, switchPressed: sh.pressed, sound };
  };
  const note = async (label, wait = 1.2) => { await page.waitForTimeout(wait * 1000); const r = await look(label); r.stored = await stored(); result.steps.push(r); console.error(JSON.stringify(r)); return r; };
  const flick = async () => {
    if (ui === 'astra') { await A.narrationSwitch(page).click({ timeout: 15000 }); return; }
    await page.locator(`${S} .row`, { has: page.locator('strong', { hasText: /^Narration$/ }) }).locator('button, [role="switch"]').first().click({ timeout: 15000 });
  };

  // ---- a new player
  await open(false);
  await start();
  result.interface = ui;
  result.world = await A.worldOf(page).catch(() => null);
  const fresh = await note('a new player: the sheet open, nothing touched');
  await page.screenshot({ path: join(out, '01-fresh-on.png') });
  await flick();
  const off = await note('Narration switched off');
  await page.screenshot({ path: join(out, '02-narration-off.png') });
  await flick();
  const on = await note('the Narration switch pressed', 3);
  await page.screenshot({ path: join(out, '03-narration-on.png') });
  // ---- a save an older sheet wrote: a level, and a narrator
  const OLD = { master: 1, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false, voiceOn: false, voice: 0.6, narrator: 'george' };
  const seeded = await seed(OLD);
  await open(true);
  const beforeStart = await stored();
  await start();
  const opened = await note('an old save (level 0.6, narrator george, narration off): loaded, the sheet open, nothing touched', 2);
  await flick();
  const old = await note('that save, the Narration switch pressed', 3);
  // ---- the same with the level at zero (and the master volume at 0.4, to see that the switch leaves it alone)
  const ZERO = { ...OLD, voice: 0, master: 0.4 };
  await seed(ZERO);
  await open(true);
  await start();
  const zeroOpened = await note('an old save with the level at ZERO, narration off, master 0.4: loaded, the sheet open, nothing touched', 2);
  await flick();
  const zero = await note('that save, the Narration switch pressed', 3);
  await page.screenshot({ path: join(out, '03-level-zero-narration-on.png') });
  await flick();
  const zeroOff = await note('and pressed again (off)', 2);
  await flick();
  const zeroOnAgain = await note('and again (on)', 3);
  // ---- a save that ALREADY has narration on at zero: loading and opening are not the switch
  const ONZERO = { ...OLD, voice: 0, voiceOn: true };
  await seed(ONZERO);
  await open(true);
  await start();
  const onZeroOpened = await note('a save that already has narration ON at zero: loaded, the sheet open, nothing touched', 3);
  await flick();
  const onZeroOff = await note('that save, the switch pressed (off)', 2);
  await flick();
  const onZeroOn = await note('and pressed again (on): the player switching narration on', 3);
  // ---- a zero-level save with the game muted (Tidewater's own mute, which the sound follows)
  await seed({ ...OLD, voice: 0 });
  await open(true);
  await start();
  await page.evaluate(() => window.__app.audio.setMuted(true));
  const mutedOpened = await note('a zero-level save, the game muted: the sheet open, nothing touched', 2);
  await flick();
  const mutedOn = await note('muted, the Narration switch pressed', 3);
  await page.evaluate(() => window.__app.audio.setMuted(false));
  const unmuted = await note('and the mute lifted', 2);

  for (const [k, v] of [...asked].sort()) result.audioRequests[k] = v;
  const paths = [...asked.keys()], voicePaths = paths.filter((p) => /\/audio\/arcade\/voice\//.test(p)).sort();
  const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
  const check = (name, ok, detail) => { result.checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`); };
  check(`the interface is the one this run names (${ui}: ${ui === 'astra' ? 'Astra\'s own package in its frame, the default' : 'not the default'}), in the world this run names`, extra && /(^|&)ui=port/.test(extra) ? ui === 'port' : ui === 'astra', { interface: ui, world: result.world, address: result.url });
  if (ui === 'astra') check('ASTRA\'S SOUND PAGE is exactly Sound · M, Narration, Everything, Music: one switch for narration, two levels (everything, music), no narration level, no narrator choice; and the switch shows what the sound has (pressed when on, not when off)', same(fresh.rows, ['Sound · M', 'Narration', 'Everything', 'Music']) && fresh.switchPressed === 'true' && off.switchPressed === 'false' && on.switchPressed === 'true' && !fresh.sliders.some((x) => /narrat|voice/i.test(x)), { rows: fresh.rows, sliders: fresh.sliders, pressed: [fresh.switchPressed, off.switchPressed, on.switchPressed] });
  check('07\'s sheet is open and has a Narration row; narration is on for a new player and nothing has been said', fresh.rows.includes('Narration') && fresh.sound.on === true && fresh.sound.said === 0 && fresh.sound.voiceBus === 1 && fresh.sound.narrator === 'voxcpm2' && fresh.sound.files === 6 && fresh.sound.narration.names.voxcpm2 === 'David', { rows: fresh.rows, sound: fresh.sound });
  check('WHAT IS SHOWN FOR NARRATION, narration off: the switch and no other row', off.sound.on === false && off.stored.sound.voiceOn === false && off.sound.voiceBus === 0 && [fresh, off].every((r) => same(r.aboutNarration, ['Narration']) && !r.radioGroups.includes('Narrator')), { aboutNarration: off.aboutNarration, radioGroups: off.radioGroups });
  check('THE SWITCH ALONE turns narration on: saved, and the sound has it with no reload (the voice bus opens)', on.sound.on === true && on.sound.voiceBus > 0.5 && !!on.stored && on.stored.sound && on.stored.sound.voiceOn === true && !('narrator' in on.stored.sound), { sound: on.sound, stored: on.stored && on.stored.sound });
  check('WHAT IS SHOWN FOR NARRATION, narration on: still the switch and no other row (Lekan, 2026-12-23: "Only Narration On/Off may be visible"). If this fails the row named is 07\'s to take out', same(on.aboutNarration, ['Narration']) && !on.radioGroups.includes('Narrator'), { aboutNarration: on.aboutNarration, radioGroups: on.radioGroups });
  check('an old save is in the browser as it was put there before the game started', seeded && !!beforeStart && same(beforeStart.sound, OLD), beforeStart && beforeStart.sound);
  check('NO REWRITE ON OPEN: with that save loaded and the sheet open, its sound section is exactly as it was (the level, the old narrator key and all)', !!opened.stored && same(opened.stored.sound, OLD), { was: OLD, is: opened.stored && opened.stored.sound });
  check('an old saved level is kept by the switch and is the level he is read at (0.6), and the old narrator key is left alone', old.sound.on === true && Math.abs(old.sound.voiceBus - 0.6) < 0.02 && old.stored.sound.voice === 0.6 && old.stored.sound.voiceOn === true && old.stored.sound.narrator === 'george' && old.sound.narrator === 'voxcpm2', { sound: old.sound, stored: old.stored.sound });
  check('an old save with the level at zero is not rewritten by opening the sheet either', !!zeroOpened.stored && same(zeroOpened.stored.sound, ZERO), zeroOpened.stored && zeroOpened.stored.sound);
  const near = (a, b) => Math.abs(a - b) < 0.02;
  check('THE LEVEL PUT BACK AT THE SWITCH (Lekan, 2026-12-23): on a save whose narration level is ZERO the Narration switch turns narration on and the saved level is 1; the sound has it with no reload (the voice bus is at 1); the old narrator key and every other setting are as they were', zero.sound.on === true && near(zero.sound.voiceBus, 1) && zero.stored.sound.voice === 1 && zero.stored.sound.voiceOn === true && same({ ...zero.stored.sound, voice: 0, voiceOn: false }, ZERO) && zero.sound.levelsRestored === 1, { sound: zero.sound, stored: zero.stored.sound });
  check('THE MASTER VOLUME IS RESPECTED: it is 0.4 in the save before and after the switch, and the output\'s own gain is the same before and after (the level that came back is under it)', zeroOpened.stored.sound.master === 0.4 && zero.stored.sound.master === 0.4 && zeroOpened.sound.master > 0 && Math.abs(zero.sound.master - zeroOpened.sound.master) < 1e-4, { saved: [zeroOpened.stored.sound.master, zero.stored.sound.master], outputGain: [zeroOpened.sound.master, zero.sound.master] });
  check('switched off and on again after that, the level stays 1 and nothing more is put back', zeroOff.sound.on === false && zeroOff.stored.sound.voice === 1 && zeroOff.sound.voiceBus === 0 && zeroOnAgain.sound.on === true && zeroOnAgain.stored.sound.voice === 1 && near(zeroOnAgain.sound.voiceBus, 1) && zeroOnAgain.sound.levelsRestored === 1, { off: zeroOff.stored.sound, on: zeroOnAgain.stored.sound, levelsRestored: zeroOnAgain.sound.levelsRestored });
  check('A NONZERO LEVEL IS PRESERVED and the sound wrote nothing for it: with the 0.6 save the count of levels put back is 0', old.sound.levelsRestored === 0 && old.stored.sound.voice === 0.6, { levelsRestored: old.sound.levelsRestored, voice: old.stored.sound.voice });
  check('A SAVE THAT ALREADY HAS NARRATION ON AT ZERO is not rewritten by loading or by opening the sheet: it is as it was left, enabled and silent (the raw legacy save)', !!onZeroOpened.stored && same(onZeroOpened.stored.sound, ONZERO) && onZeroOpened.sound.on === true && onZeroOpened.sound.voiceBus === 0 && onZeroOpened.sound.levelsRestored === 0, { stored: onZeroOpened.stored && onZeroOpened.stored.sound, sound: onZeroOpened.sound });
  check('and the player switching it off and on again is the switch: off leaves the level at zero, on puts it back to 1 and he is heard (the voice bus is at 1)', onZeroOff.sound.on === false && onZeroOff.stored.sound.voice === 0 && onZeroOn.sound.on === true && onZeroOn.stored.sound.voice === 1 && near(onZeroOn.sound.voiceBus, 1) && onZeroOn.sound.levelsRestored === 1, { off: onZeroOff.stored.sound, on: onZeroOn.stored.sound, voiceBus: onZeroOn.sound.voiceBus });
  check('THE MUTE IS RESPECTED: with the game muted the switch still puts the level back in the save, the output stays shut (its gain is 0), and lifting the mute opens it', mutedOpened.sound.muted === true && mutedOpened.sound.master === 0 && mutedOn.sound.on === true && mutedOn.stored.sound.voice === 1 && mutedOn.sound.muted === true && mutedOn.sound.master === 0 && unmuted.sound.muted === false && unmuted.sound.master > 0, { muted: { saved: mutedOn.stored.sound, outputGain: mutedOn.sound.master }, unmuted: { outputGain: unmuted.sound.master } });
  check('THE NETWORK, over every load: of narration the page asked for the narrator\'s six files and nothing else', same(voicePaths.map((p) => p.slice(p.indexOf('/voice/') + 1)), ['flat', 'glide', 'offer', 'peak', 'start', 'swell'].map((c) => `voice/voxcpm2/${c}.ogg`)) && !paths.some((p) => /george|naturalist|david|\/archive\//i.test(p)), voicePaths.map((p) => `${p} x${asked.get(p).n} ${asked.get(p).status.join('/')}`));
  check('nothing was said, no cue was missed, the sound had no fault and the page threw nothing', [fresh, off, on, opened, old, zeroOpened, zero, zeroOff, zeroOnAgain, onZeroOpened, onZeroOff, onZeroOn, mutedOpened, mutedOn, unmuted].every((r) => r.sound.said === 0 && r.sound.missed === 0 && r.sound.faults === 0) && result.errors.length === 0, { errors: result.errors });
  check('the interface\'s `settings:change` is known to the sound (it is not counted among events nobody had told it of)', [on, zero, onZeroOn, mutedOn].every((r) => !('settings:change' in r.sound.unknown)), { unknown: [on, zero, onZeroOn, mutedOn].map((r) => r.sound.unknown) });
  result.ok = result.checks.every((c) => c.ok);
  code = result.ok ? 0 : 1;
} catch (e) { result.errors.push(String(e).slice(0, 600)); result.ok = false; try { const p2 = context.pages()[0]; result.sheetAsItWas = await p2.evaluate(() => { const f = document.querySelector('.ba-astra iframe'); const a = document.querySelector('.ba-shell .apv') ?? (f && f.contentDocument ? f.contentDocument.querySelector('main, section') : null); return a ? a.innerHTML.replace(/<svg[\s\S]*?<\/svg>/g, '').slice(0, 5000) : null; }); await p2.screenshot({ path: join(out, '99-where-it-stopped.png') }); } catch { /* the page is gone */ } }
await browser.close().catch(() => {});
writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
console.log(JSON.stringify({ ok: result.ok, checks: result.checks.map((c) => `${c.ok ? 'ok' : 'FAIL'} ${c.name}`), errors: result.errors }, null, 1));
process.exit(code);
