#!/usr/bin/env node
// lab-frame — the DEFAULT interface, reached and used as a player reaches and uses it (09 Playtest Lab, 2026-12-24).
//
// Since 2026-12-23 the game's default interface is Astra's own package in a same-origin frame over the bay
// (`.ba-astra iframe`; 07 Glass, docs/arcade/07-glass-astra.md). The lab's earlier policies run INSIDE the page and
// press things with `element.click()` and dispatched key events: good for a body, wrong for an interface (a scripted
// click goes to an element whatever lies over it, and a dispatched key starts where no person's key starts). This
// script drives the browser from outside instead: every press is a real pointer press at a point on the screen,
// hit-tested by the browser, and every key is a real key given to whatever has the focus. What it judges is read from
// the GAME (the swim simulation's kick count, the arcade session's clock, the host's mute, the real gains of the sound
// engine's mixer, the saved progress document, the bus), never from the interface's own word alone.
//
//   node tools/playtest/policies/lab-frame.mjs <part> <new folder> <url> [--flags=<query>] [--need=<state blocks>]
//        [--expect-world=archipelago|legacy] [--headed]
//
//   today      the opening (?today=1, as a player the game may offer the camera gets it by default): Astra's Today up
//              with the bay held and nothing pressed to begin; the outing launched by its own button; one real Space
//              is one kick; Pause holds the clock and Resume lets it go; Finish, the results, Done, Today again
//   keys       no key pressed in a menu reaches the game: Space, D, C and W held for two seconds on Today, on Paused
//              and on Settings (kicks, the dolphin's bank, the session's clock); and the game has its keys back after
//   glass      the four glass styles through Settings · Look, each by its own radio: the radio checked, Astra's own
//              choice, the game's state, the saved document and `ui:glass` on the bus; then THE PICTURE: a fixed test
//              picture is put under the glass (through 07's own `remount`), each style is drawn over it by Astra's
//              real renderer, and every two styles must differ by more than either differs from itself half a second
//              later; the live bay is put back; then a style that is NOT the default is left chosen, the page loaded
//              again, and the style must come back
//   sound      the game's sound really on: M mutes the arcade engine's master and the play display then shows its
//              Sound control, which is PRESSED to give the sound back, and pressed again while it shows; Pause holds
//              the world bus and not the master; Settings · Sound's own switch is pressed both ways. Narration is
//              saved Off for this run and must stay silent
//   release    a seaplane chosen from Astra's roster and launched; after a press on the open water the first Escape
//              releases the aim without pausing, and the second pauses (whether or not the browser locks the pointer)
//   lock       the browser's own pointer lock: asked first of a blank page of this address (a headless browser refuses
//              it everywhere: the part is then inconclusive, never a pass); where it is granted: a press on the open
//              water locks the pointer to the game's canvas, 18's own state says so, Escape gives it back without
//              pausing. Give --headed where there is a display (on Linux without one it runs itself under xvfb-run)
//   aloft      the Pteranodon chosen in Astra's roster, launched by Today's own button, taken into the air by a real
//              Space and flown by keys for ninety seconds: it stays up, and from two seconds after the boarding the
//              director asks nothing of it (no outing moves on, no event, no passage, no card, no number)
//   look       PICTURES FOR A PERSON: the interface over the bay on Today, the water, Paused and Settings, light and
//              dark, and the Pteranodon in the air (the frame mirror put up where the browser presents no canvas).
//              Judged only: that each screen was reached and pictured
//   roster     the Pteranodon and the butterfly offered by name in Astra's roster; the Pteranodon chosen and launched:
//              who the player then is, which model files the page was given, and that no passage clock is put on it
//   providers  which owners' systems are really in this build, on the route a player gets (sound on, saving on):
//              Astra's own list of what it could not find, the state blocks, the registries, and the module files the
//              page was given. A required provider that is missing is a FAILURE, never a note
//   expire     a session left to run out: a Dip launched and swum by the keyboard (a kick every second or so) with
//              nobody pressing Finish. Judged: the countdown the player is shown must not stand at zero while the
//              outing goes on (whether an outing ends by itself or waits is Lekan's rule, not the lab's); where the
//              game ends it, its results are its own, and after Done a new outing launches from zero
//   interrupt  a session interrupted: the window loses the focus for three seconds with a key held (another tab is
//              brought to the front); then the tab is closed in the middle of the outing and the game opened again in
//              the same profile: Today, no outing under way, the save readable, and a new outing launches and takes a key
//   denied     the camera refused: the game's plain address with no camera flag (the browser refuses every request
//              for the camera, as a person pressing Block does); Today by itself; "How you play" asked for the body;
//              what the player is told (reported); and the game still played by the keyboard
//   returning  a returning player: an older save is in the browser's storage before the game loads (three sessions,
//              fifteen minutes, their own glass style, their sound levels, narration off). Nothing of it may be lost
//              or rewritten by opening the game and its settings; an outing played and finished only adds to it
//   slow       a slowed machine: the browser's own processor throttle (four times slower) on the same build. One key
//              is still one kick, Pause still holds, Resume still lets go. Frame rates are reported, never judged
//
// The result is `<folder>/result.json`: `ok` true or false and a `verdict` only when every check could be judged; a
// check that could not be judged on this machine leaves the result `inconclusive` (never a pass); a build whose
// default interface is not Astra's frame FAILS every part (the default interface is what is being accepted: `?ui=port`
// or a legacy interface never makes this pass). Every result says which world the page built (lib/world.mjs).
// Pictures taken on the way are in `<folder>/stills/`.
// Exit status: 0 pass · 1 fail · 4 inconclusive or not in this build · 5 not the meant build · 6 the script broke.
//
// What it cannot say: whether the glass looks right, whether the sound is pleasant, whether any of it is comfortable.
// Those are a person's; the stills are for that person. Every "player" here is this script: real presses and real
// keys, and no person.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { spawnSync } from 'node:child_process';
import { resolve, join } from 'node:path';
import { hostname } from 'node:os';
import { launch } from '../lib/browser.mjs';
import { mirrorWanted, installMirror, mirrorFresh } from '../lib/mirror.mjs';
import { verifyServed, servedLine } from '../lib/served.mjs';
import { worldSrc, worldOf, worldLine } from '../lib/world.mjs';

const PARTS = ['today', 'keys', 'glass', 'sound', 'release', 'lock', 'roster', 'aloft', 'look', 'providers', 'expire', 'interrupt', 'denied', 'returning', 'slow'];
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [part, dir, url] = pos;
if (!PARTS.includes(part) || !dir || !url) { console.error(`usage: lab-frame.mjs <${PARTS.join('|')}> <new folder> <url> [--flags=<query>] [--need=<state blocks>] [--expect-world=archipelago|legacy] [--headed]`); process.exit(2); }
const HEADED = process.argv.includes('--headed');
// a browser with a window needs a display: on Linux without one, the whole script runs again under a virtual display
if (HEADED && process.platform === 'linux' && !process.env.DISPLAY && !process.env.LAB_FRAME_XVFB) {
  const r = spawnSync('xvfb-run', ['-a', '-s', '-screen 0 1440x900x24', process.execPath, ...process.argv.slice(1)], { stdio: 'inherit', env: { ...process.env, LAB_FRAME_XVFB: '1' } });
  if (r.error) { console.error(`lab-frame: --headed needs a display, and xvfb-run could not be started: ${r.error.message}`); process.exit(6); }
  process.exit(r.status ?? 6);
}
if (existsSync(resolve(dir, 'result.json')) || (existsSync(dir) && readdirSync(dir).length)) { console.error(`lab-frame: ${dir} is not empty. A record is never written over: name a new folder.`); process.exit(2); }
mkdirSync(resolve(dir, 'stills'), { recursive: true });
const FLAGS = opt('flags', '');
const NEED = opt('need', '').split(',').filter(Boolean);
const EXPECT_WORLD = opt('expect-world', '');
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());
const MIRROR = mirrorWanted();
/** the fewest judged checks a part can honestly end with */
const MIN = { today: 10, keys: 7, glass: 14, sound: 9, release: 5, lock: 4, roster: 4, aloft: 6, look: 3, providers: 2, expire: 5, interrupt: 6, denied: 4, returning: 6, slow: 5 };

// ---------------------------------------------------------------- the record
const checks = [], pageErrors = [], consoleErrors = [], requests = { audio: [], models: [], modules: [], world: [], failed: [] };
const judge = (name, ok, text) => { checks.push({ name, judged: true, ok: !!ok, text: String(text ?? '') }); console.log(`  ${ok ? 'yes ' : 'NO  '} ${name}: ${text ?? ''}`); return !!ok; };
const note = (name, text) => { checks.push({ name, judged: false, ok: null, text: String(text ?? '') }); console.log(`  note ${name}: ${text ?? ''}`); };
/** a check that could not be made here: the result is then inconclusive, never a pass */
const cannot = (name, text) => { checks.push({ name, judged: true, ok: null, text: String(text ?? '') }); console.log(`  ?    ${name}: ${text ?? ''}`); };
const result = { lab: 'lab-frame', part, url, flags: FLAGS || null, at: new Date().toISOString(), where, headed: HEADED, route: null, interface: null, world: null, served: null, checks, stills: [] };
let stillN = 0;
function finish(extra = {}) {
  Object.assign(result, extra);
  result.pageErrors = pageErrors.slice(0, 12); result.consoleErrors = consoleErrors.slice(0, 12);
  result.requests = { audio: requests.audio.slice(0, 400), models: requests.models.slice(0, 200), modules: requests.modules.slice(0, 200), world: requests.world.slice(0, 80), failed: requests.failed.slice(0, 60) };
  if (!result.class) {
    const judged = checks.filter((c) => c.judged), failed = judged.filter((c) => c.ok === false), open = judged.filter((c) => c.ok === null);
    if (failed.length) { result.ok = false; result.verdict = `FAIL: ${failed.map((c) => c.name).join('; ')}`.slice(0, 600); }
    else if (open.length) { result.class = 'inconclusive'; result.outcome = `could not be judged here: ${open.map((c) => c.name).join('; ')}`.slice(0, 600); result.verdict = `INCONCLUSIVE: ${result.outcome}`; }
    else if (judged.length < (MIN[part] ?? 3)) { result.class = 'harness'; result.outcome = `only ${judged.length} checks were made (${MIN[part]} at the least are this part's): the script did not get through it`; }
    else { result.ok = true; result.verdict = `PASS: ${judged.length} of ${judged.length} checks`; }
  }
  writeFileSync(resolve(dir, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
  console.log(`[lab-frame ${part}] ${result.verdict ?? `${result.class}: ${result.outcome}`}`);
  return result.ok === true ? 0 : result.ok === false ? 1 : result.class === 'harness' ? 6 : result.class === 'environment' ? 5 : 4;
}

// ---------------------------------------------------------------- the page
/** audio: leave the game's sound on · save: let it save (this run's own profile) · camera: do not tell the game there is no camera */
async function boot(context, { audio = false, save = false, today = true, camera = false, query = '' } = {}) {
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) consoleErrors.push(m.text().slice(0, 300)); });
  page.on('response', (res) => {
    const u = res.url().replace(/^https?:\/\/[^/]+/, '').split('?')[0], s = res.status();
    // (a dev server answers a file that is not there with the page itself and status 200: 10 First Light's finding of
    // 2026-12-24. So what came back is looked at, not only its status)
    const page0 = /text\/html/.test(res.headers()['content-type'] || '') ? ' ANSWERED WITH A PAGE, not the file' : '';
    if (page0 && /^\/(audio|models|world)\//.test(u) && requests.failed.length < 60) requests.failed.push(`${s} ${u}${page0}`);
    if (/^\/audio\//.test(u)) requests.audio.push(`${s} ${u}${page0}`);
    else if (/^\/models\//.test(u)) requests.models.push(`${s} ${u}${page0}`);
    else if (/^\/world\//.test(u)) requests.world.push(u);
    else if (/\/src\/arcade\/.*module\.ts$/.test(u)) requests.modules.push(`${s} ${u}`);
    if (s >= 400 && !/favicon/.test(u) && requests.failed.length < 60) requests.failed.push(`${s} ${u}`);
  });
  const q = [audio ? '' : 'noAudio', camera ? '' : 'noCamera', save ? '' : 'noSave', today && !camera ? 'today=1' : '', query, FLAGS].filter(Boolean).join('&');
  const address = `${url.replace(/\/$/, '')}/${q ? `?${q}` : ''}`;
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  // the engine's own start screen. Under the arcade's interface it is stood down (`display: none`, 07's vendor.css):
  // a player never sees it and cannot press it, and the interface wakes the game at the player's first press or key.
  // So it is pressed here ONLY when it is really on the screen; a hidden one is left alone, as a player leaves it.
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  const startSeen = await page.locator('.tw-start').first().isVisible().catch(() => false);
  let startBy = startSeen ? '' : 'no start screen is shown to a player (it is stood down under this interface); nothing was pressed to begin';
  if (startSeen) {
    try { await page.locator('.tw-start').click({ timeout: 8000 }); startBy = 'a real press on the start screen'; }
    catch (e) {
      const why = String(e && e.message ? e.message : e).split('\n').map((l) => l.trim()).filter((l) => /intercepts|not visible|not stable|outside of the viewport|detached|disabled/.test(l)).slice(0, 3).join(' · ').slice(0, 300);
      startBy = `the start screen is on the screen and a real press on it was not taken${why ? ` (${why})` : ''}`;
    }
  }
  // which interface came up by itself
  const up = '!!window.__GLASS && window.__GLASS.mode === "astra" && !!window.__GLASS.astra && window.__GLASS.astra.isShown';
  let cameUp = await page.waitForFunction(up, null, { timeout: 45000 }).then(() => true).catch(() => false);
  let scripted = false;
  if (!cameUp && !(await page.evaluate(() => !!window.__GLASS && window.__GLASS.mode !== 'astra').catch(() => false)) && await page.locator('.tw-start').count()) {
    // nothing came up by itself: the hidden start screen is clicked by script, and the record says so (a player could not)
    scripted = await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) { s.click(); return true; } return false; });
    if (scripted) { startBy += ' · THEN A SCRIPTED CLICK on the start screen, because nothing had come up 45 s after the game was ready'; cameUp = await page.waitForFunction(up, null, { timeout: 45000 }).then(() => true).catch(() => false); }
  }
  const iface = await page.evaluate(() => ({ layer: !!window.__GLASS, mode: window.__GLASS ? window.__GLASS.mode ?? null : null, shown: !!(window.__GLASS && window.__GLASS.astra && window.__GLASS.astra.isShown), frame: !!document.querySelector('.ba-astra iframe') }));
  await page.waitForTimeout(1200);
  // everything on the bus from here on, kept in the page (small: type, time, and the data cut short)
  await page.evaluate(() => {
    window.__LAB_BUS = [];
    const cut = (d) => { try { return JSON.parse(JSON.stringify(d, (k, v) => (typeof v === 'string' && v.length > 60 ? v.slice(0, 60) : v))); } catch (e) { return null; } };
    try { window.__ARCADE.kernel.bus.onAny((e) => { if (window.__LAB_BUS.length < 6000) window.__LAB_BUS.push({ type: e.type, ms: Math.round(e.ms), d: cut(e.data) }); }); } catch (e) { window.__LAB_BUS_ERROR = String(e && e.message); }
  }).catch(() => {});
  const world = worldOf(await page.evaluate((src) => new Function(`return (${src})`)()(), worldSrc).catch(() => null), requests.world);
  return { page, address, startBy, iface, startSeen, scripted, world };
}
const st = (page) => page.evaluate(() => {
  const A = window.__ARCADE.state(), G = window.__GLASS, d = window.__TIDEWATER_DOLPHIN.state();
  const app = window.__app, host = app && app.audio ? app.audio : null;
  const api = window.__ARCADE.audio || null, drv = api && api.driver ? api.driver : null, core = drv ? drv.core : null;
  const as = A.audio || (api && api.state ? api.state() : null);
  const g = (n) => (n && n.gain ? +n.gain.value.toFixed(3) : null);
  let pauses = null; try { pauses = !!window.__ARCADE.kernel.hud.card.pauses; } catch (e) { /* no kernel card */ }
  let snap = null; try { snap = G && G.astra && G.astra.api ? G.astra.api.read() : null; } catch (e) { /* not mounted */ }
  let saved = null;
  for (const k of ['bodyarcade.tidewater.progress.v2', 'bodyarcade.tidewater.progress.v1']) { const v = localStorage.getItem(k); if (v) { try { const j = JSON.parse(v); saved = { key: k, sections: j.sections || {}, totals: j.totals || null, records: j.records || null }; } catch (e) { saved = { key: k, unreadable: true, sections: {}, totals: null, records: null }; } break; } }
  let who = null; try { who = G.providers.who().id; } catch (e) { /* no interface layer */ }
  const ui = A.ui || {}, a = ui.astra || null, fl = A.flight || null;
  return { mode: G ? G.mode ?? null : null, card: ui.card ?? null, glass: ui.glass ?? null,
    astra: a ? { page: a.page, active: a.active ?? null, completed: a.completed ?? null, missing: a.missing ?? [], errors: a.errors ?? [], mounted: a.mounted, shown: a.shown, remounts: a.remounts, notice: a.notice ?? null } : { page: null, active: null, completed: null, missing: [], errors: [], notice: null },
    playSec: A.session && typeof A.session.playSec === 'number' ? +A.session.playSec.toFixed(3) : null, pauses,
    kicks: d.kickCount, rollDeg: +(Math.abs(d.roll || 0) * 180 / Math.PI).toFixed(1), x: d.x, z: d.z, yaw: d.yaw, sea: d.time, phase: d.phase, who, playerMode: A.mode ?? null,
    craft: A.craft ? { id: A.craft.id, status: A.craft.status ?? null } : null,
    body: A.body ? { source: A.body.source ?? null, phase: A.body.phase ?? null } : null,
    flight: fl ? { locked: fl.locked ?? null, scheme: fl.scheme ?? null, aim: fl.aim ?? null } : null,
    host: !!host, muted: host ? !!host.muted : null, hostCtx: host && host.ctx ? host.ctx.state : null, engine: !!drv, ctx: core && core.ctx ? core.ctx.state : null,
    master: core ? g(core.master) : null, world: core && core.bus ? g(core.bus.world) : null, music: core && core.bus ? g(core.bus.music) : null,
    voice: as && as.voice ? { on: as.voice.on, said: as.voice.said, missed: as.voice.missed, speaking: !!as.voice.speaking } : null,
    prefs: snap ? snap.preferences : null, remaining: snap ? snap.remaining ?? null : null, elapsed: snap && snap.session ? snap.session.elapsed ?? null : null, verb: A.verb ? { diving: !!A.verb.diving, kicks: A.verb.kicks ?? null, leaps: A.verb.leaps ?? null } : null, saved,
    lock: !!document.pointerLockElement, lockOn: document.pointerLockElement ? document.pointerLockElement.tagName.toLowerCase() : null, camAsked: window.__LAB_GUM || 0,
    passage: A.passage ?? null, current: A.current ? { phase: A.current.phase ?? null, length: A.current.length ?? null } : null, blocks: Object.keys(A) };
});
const F = (page) => page.frameLocator('.ba-astra iframe');
const bus = (page, re) => page.evaluate((src) => (window.__LAB_BUS || []).filter((e) => new RegExp(src).test(e.type)), re.source);
async function still(page, name) {
  const file = `${String(++stillN).padStart(2, '0')}-${name}.jpg`;
  try { if (MIRROR) { await page.evaluate(mirrorFresh).catch(() => -1); await page.waitForTimeout(120); } await page.screenshot({ path: join(resolve(dir, 'stills'), file), type: 'jpeg', quality: 86 }); result.stills.push(file); } catch (e) { /* a picture is evidence, not a check */ }
}
/** look at the game every 100 ms until `test` holds, for at most `ms`; gives the last look and how long it took */
async function until(page, test, ms) {
  const t0 = Date.now(); let s = await st(page);
  while (!test(s) && Date.now() - t0 < ms) { await page.waitForTimeout(100); s = await st(page); }
  return { s, took: (Date.now() - t0) / 1000, held: !!test(s) };
}
const press = async (page, name, { exact = true, wait = 600 } = {}) => { await F(page).getByRole('button', { name, exact }).first().click({ timeout: 8000 }); await page.waitForTimeout(wait); };
/** the Paused page's own Resume (its name to a reader is more than the word: it is found by what it shows) */
const resume = async (page) => { await F(page).locator('section.pause button').filter({ hasText: /^\s*Resume\s*$/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(600); };
/** every control the frame is showing now (kept when a part stops, so that a control that was not found can be told from one that is not there) */
const controls = (page) => page.evaluate(() => { try { const d = document.querySelector('.ba-astra iframe').contentDocument; return [...d.querySelectorAll('button, [role=button], [role=radio], [role=tab], [role=slider], [role=switch], a[href]')].slice(0, 90).map((e) => `${e.getAttribute('role') || e.tagName.toLowerCase()}${e.getAttribute('aria-label') ? `[${e.getAttribute('aria-label')}]` : ''} "${(e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)}"${e.getAttribute('aria-pressed') ? ` pressed=${e.getAttribute('aria-pressed')}` : ''}${e.getAttribute('aria-checked') ? ` checked=${e.getAttribute('aria-checked')}` : ''}${e.closest('section') ? ` in section.${e.closest('section').className.split(' ')[0]}` : ''}`); } catch (e) { return [`unreadable: ${String(e && e.message)}`]; } }).catch(() => []);
/** the words the frame is showing now */
const words = (page) => page.evaluate(() => { try { return (document.querySelector('.ba-astra iframe').contentDocument.body.innerText || '').replace(/\s+/g, ' ').trim().slice(0, 1200); } catch (e) { return ''; } }).catch(() => '');
/** the words the page itself is showing outside the frame (another owner's notice or prompt) */
// (2026-12-25, the lab's own mistake: this asked `offsetParent`, which is null for anything laid out `fixed`, so a chip
// fixed to a corner of the page read as "nothing". On candidate A the body layer's chip "BODY · CAMERA DENIED" was on the
// screen and this said the page showed nothing. It now reads every element that has words of its own, has a box, and is
// neither hidden nor transparent, wherever it is laid out.)
const wordsOutside = (page) => page.evaluate(() => {
  try {
    const out = [];
    for (const e of document.body.querySelectorAll('*')) {
      if (e.closest('.ba-astra') || /^(SCRIPT|STYLE|NOSCRIPT|CANVAS|IFRAME|TEMPLATE)$/.test(e.tagName)) continue;
      const own = [...e.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ').replace(/\s+/g, ' ').trim();
      if (!own) continue;
      const r = e.getBoundingClientRect(); if (r.width < 2 || r.height < 2 || r.bottom < 0 || r.right < 0 || r.top > innerHeight || r.left > innerWidth) continue;
      let seen = true; for (let n = e; n && n.nodeType === 1; n = n.parentElement) { const c = getComputedStyle(n); if (c.display === 'none' || c.visibility === 'hidden' || Number(c.opacity) < 0.05) { seen = false; break; } }
      if (seen) out.push(own);
    }
    return out.join(' / ').slice(0, 600);
  } catch (e) { return ''; }
}).catch(() => '');
/** one of Settings' pages (Look, Bay, Sound, Data), by its own tab */
async function tab(page, name) {
  const t = F(page).getByRole('tab', { name, exact: true });
  if (await t.count()) await t.first().click({ timeout: 8000 }); else await F(page).getByRole('button', { name, exact: true }).first().click({ timeout: 8000 });
  await page.waitForTimeout(700);
}
const focusOf = (page) => page.evaluate(() => {
  const top = document.activeElement; let inner = null;
  try { const d = top && top.tagName === 'IFRAME' ? top.contentDocument : null; const a = d ? d.activeElement : null; inner = d ? (a && a !== d.body ? `${a.tagName.toLowerCase()}${a.getAttribute('aria-label') ? `[${a.getAttribute('aria-label')}]` : a.textContent ? ` "${a.textContent.trim().slice(0, 24)}"` : ''}` : 'nothing in the frame') : null; } catch (e) { inner = 'unreadable'; }
  return top && top !== document.body ? `${top.tagName.toLowerCase()}${inner ? ` → ${inner}` : ''}` : 'nothing (the page body)';
});
/** is the interface the default one, and which world is this? Every part begins here; a build that needs another interface to pass has not passed */
function requireFrame(b) {
  result.route = `${b.address.replace(/^https?:\/\/[^/]+/, '')} · ${b.startBy}`;
  result.interface = b.iface; result.world = b.world;
  if (!b.iface.layer) { result.class = 'unavailable'; result.outcome = 'this build has no interface layer (07 Glass): there is no frame to reach'; return false; }
  if (b.scripted) judge('the game comes up for a player by itself', false, `nothing came up until the engine's start screen was clicked BY SCRIPT; that screen is ${b.startSeen ? 'on the screen' : 'hidden from a player'}: a person could not have begun`);
  if (EXPECT_WORLD) { if (b.world.id === null) cannot(`the world built is the one named (${EXPECT_WORLD})`, worldLine(b.world)); else judge(`the world built is the one named (${EXPECT_WORLD})`, b.world.id === EXPECT_WORLD, worldLine(b.world)); }
  else note('the world this page built (no world was named to hold it to)', worldLine(b.world));
  return judge('the default interface is Astra\'s own frame', b.iface.mode === 'astra' && b.iface.shown && b.iface.frame, `the interface that came up by itself is "${b.iface.mode}"${b.iface.frame ? ', in its frame over the bay' : ', and there is NO `.ba-astra iframe`'}${b.iface.shown ? '' : ' (not shown)'}${/(^|&)ui(=|Off)/.test(FLAGS) ? ` · the address asked for another interface (${FLAGS}): that is never the default` : ''}`);
}
/** from Today to the water by Today's own launch button */
async function launchOuting(page) {
  const b = F(page).locator('section.daily .row.launch button', { hasText: /^(Swim|Row|Fly)$/ }).first();
  const label = (await b.innerText({ timeout: 8000 }).catch(() => '')).trim();
  await b.click({ timeout: 8000 });
  const r = await until(page, (s) => s.astra.page === 'Play' && s.card === 'none', 12000);
  return { label, ...r };
}
const thrown = (s) => {
  const lost = requests.failed.filter((x) => /^\d+ \/(audio|models|world)\//.test(x) );
  judge('every model, sound and world file the page asked for was given to it', lost.length === 0, lost.length ? `NOT given: ${lost.slice(0, 8).join(' · ')}` : `${requests.models.length} model, ${requests.audio.length} sound and ${requests.world.length} world requests, none refused and none answered with a page`);
  return judge('nothing was thrown, in the page or in Astra\'s frame', s.astra.errors.length === 0 && pageErrors.length === 0, `Astra's frame: ${s.astra.errors.join(' | ').slice(0, 300) || 'none'}; the page: ${pageErrors.join(' | ').slice(0, 300) || 'none'}`);
};
/** how different two pictures are: the mean difference of their colours, 0 to 255 (computed in a blank page) */
async function differ(context, a, b) {
  const p = await context.newPage();
  try {
    return await p.evaluate(async ([x, y]) => {
      const load = (s) => new Promise((ok, no) => { const i = new Image(); i.onload = () => ok(i); i.onerror = no; i.src = 'data:image/png;base64,' + s; });
      const [ia, ib] = await Promise.all([load(x), load(y)]);
      const w = Math.min(ia.width, ib.width), h = Math.min(ia.height, ib.height), c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d', { willReadFrequently: true });
      g.drawImage(ia, 0, 0); const da = g.getImageData(0, 0, w, h).data; g.drawImage(ib, 0, 0); const db = g.getImageData(0, 0, w, h).data;
      let sum = 0, lum = 0; for (let i = 0; i < da.length; i += 4) { sum += Math.abs(da[i] - db[i]) + Math.abs(da[i + 1] - db[i + 1]) + Math.abs(da[i + 2] - db[i + 2]); lum += da[i] + da[i + 1] + da[i + 2]; }
      return { diff: +(sum / (w * h * 3)).toFixed(3), light: +(lum / (w * h * 3)).toFixed(1), w, h };
    }, [a.toString('base64'), b.toString('base64')]);
  } finally { await p.close(); }
}
/** frames a second the page is drawing, over `ms` */
const fpsOf = (page, ms) => page.evaluate((span) => new Promise((ok) => { let n = 0; const t0 = performance.now(); const f = (t) => { n++; if (t - t0 >= span) ok(+((n * 1000) / (t - t0)).toFixed(1)); else requestAnimationFrame(f); }; requestAnimationFrame(f); }), ms).catch(() => null);

// ---------------------------------------------------------------- the parts
async function partToday(context) {
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  let s = await st(page);
  await page.waitForTimeout(2000);
  const s2 = await st(page);
  judge('Today is up before play, with the bay held', s.astra.page === 'Today' && s.card === 'menu' && s2.pauses === true && s2.playSec !== null && s2.playSec - s.playSec <= 0.1 && s2.kicks === 0, `Astra's page "${s.astra.page}", the kernel's card "${s.card}"${s2.pauses ? ' (pauses)' : ' (does NOT pause)'}; in two seconds the session's play clock went ${s.playSec} → ${s2.playSec} s; ${s2.kicks} kicks`);
  await still(page, 'today');
  const L = await launchOuting(page);
  judge('the outing is launched by Today\'s own button', L.held, `"${L.label}" pressed: Astra's page "${L.s.astra.page}", card "${L.s.card}", ${L.took.toFixed(1)} s later; the player is "${L.s.who}"`);
  if (!L.held) return;
  const a0 = await st(page); await page.waitForTimeout(2500); const a1 = await st(page);
  judge('on the water the session\'s clock runs', a1.playSec - a0.playSec >= 1.5, `${(a1.playSec - a0.playSec).toFixed(2)} s of play in 2.5 s`);
  // one real Space is one kick (07: a key during play is given to the game once)
  const k0 = (await st(page)).kicks, f0 = await focusOf(page);
  await page.keyboard.press('Space'); await page.waitForTimeout(700);
  const k1 = (await st(page)).kicks;
  judge('one real Space is one kick', k1 - k0 === 1, `Space pressed once with the focus on ${f0}: the swim simulation counted ${k1 - k0}`);
  await still(page, 'play');
  // Pause by its own button, the clock, Resume
  // (so that "held" can be told from "was not moving": two more kicks, and how fast it is going just before the press)
  await page.keyboard.press('Space'); await page.waitForTimeout(350); await page.keyboard.press('Space'); await page.waitForTimeout(350);
  const m0 = await st(page); await page.waitForTimeout(500); const m1 = await st(page);
  const speedBefore = Math.hypot(m1.x - m0.x, m1.z - m0.z) / 0.5;
  await F(page).getByRole('button', { name: 'Pause', exact: true }).first().click({ timeout: 8000 });
  const P = await until(page, (x) => x.astra.page === 'Paused' && x.card === 'menu', 5000);
  const p0 = await st(page); await page.waitForTimeout(2000); const p1 = await st(page);
  // (2026-12-25: "Pause holds the bay" below asked the clocks only, and passed on a build whose dolphin swam on behind
  // the menu: 10 First Light measured 15 to 18 m in 7 s on candidate A. The place is asked now. Half a metre in two
  // seconds is the lab's own allowance for a body coming to rest; a body that was not moving cannot show it either way.)
  {
    const moved = Math.hypot(p1.x - p0.x, p1.z - p0.z), text = `it was going ${speedBefore.toFixed(1)} m/s when Pause was pressed and travelled ${moved.toFixed(2)} m in the next two seconds behind "Paused"`;
    if (speedBefore < 0.5) cannot('Pause holds the dolphin where it is', `${text}: too slow at the press for this to show anything`);
    else judge('Pause holds the dolphin where it is', moved <= 0.5, text);
  }
  judge('Pause holds the bay', P.held && p1.pauses === true && p1.playSec - p0.playSec <= 0.1, `the Pause button: page "${P.s.astra.page}", card "${P.s.card}"${p1.pauses ? ' (pauses)' : ' (does NOT pause)'}; the play clock went ${p0.playSec} → ${p1.playSec} s in two seconds (the sea's own ${(p1.sea - p0.sea).toFixed(2)} s: the water is not stopped)`);
  await still(page, 'paused');
  await resume(page);
  const R = await until(page, (x) => x.astra.page === 'Play' && x.card === 'none', 5000);
  const r0 = await st(page); await page.waitForTimeout(2000); const r1 = await st(page);
  judge('Resume lets it go', R.held && r1.playSec - r0.playSec >= 1.2, `page "${R.s.astra.page}", card "${R.s.card}"; ${(r1.playSec - r0.playSec).toFixed(2)} s of play in two seconds`);
  // Escape pauses too; Finish; the results are the outing's; Done; Today
  await page.keyboard.press('Escape');
  const E = await until(page, (x) => x.astra.page === 'Paused', 5000);
  judge('Escape pauses', E.held && E.s.card === 'menu', `page "${E.s.astra.page}", card "${E.s.card}"`);
  await F(page).getByRole('button', { name: /Finish session/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(600);
  const asked = (await F(page).locator('h1').first().innerText().catch(() => '')).trim();
  const before = await st(page);
  await press(page, 'Finish', { wait: 1500 });
  const Z = await until(page, (x) => x.card === 'ending' || (!!x.astra.completed && !x.astra.active), 8000);
  judge('Finish ends the outing once, and the results are its own', /^Finish/.test(asked) && !!before.astra.active && Z.held && !Z.s.astra.active && !!Z.s.astra.completed, `asked "${asked}" with the outing still under way; then page "${Z.s.astra.page}", card "${Z.s.card}", the ended outing: ${JSON.stringify(Z.s.astra.completed).slice(0, 140)}`);
  await still(page, 'results');
  await press(page, 'Done', { wait: 1200 });
  const D = await until(page, (x) => x.astra.page === 'Today' && x.card === 'menu', 6000);
  judge('Done returns to Today', D.held, `page "${D.s.astra.page}", card "${D.s.card}"`);
  s = await st(page);
  thrown(s);
  note('what Astra says this build lacks on this route (the sound is switched off by the address here: see the providers part)', s.astra.missing.length ? s.astra.missing.join(' | ') : 'nothing');
}

async function partKeys(context) {
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  const KEYS = ['Space', 'KeyD', 'KeyC', 'KeyW'];
  /** two seconds of game keys in a menu: what did the game do? */
  const behind = async (label, { keepFocus = false } = {}) => {
    // (a control with the focus takes Space as its own press: that is the control's key, not a leak. Unless this case
    // is ABOUT a focused control, the focus is first taken off by a real press on the page's heading, as a person's is.)
    if (!keepFocus && !/nothing/.test(await focusOf(page))) await F(page).locator('h1').first().click({ timeout: 4000 }).catch(() => {});
    const f = await focusOf(page), a = await st(page); let roll = 0;
    for (const k of KEYS) await page.keyboard.down(k);
    for (let i = 0; i < 10; i++) { await page.waitForTimeout(200); roll = Math.max(roll, (await st(page)).rollDeg); }
    for (const k of [...KEYS].reverse()) await page.keyboard.up(k);
    await page.waitForTimeout(300);
    const z = await st(page);
    judge(`no key reaches the game on ${label}`, z.kicks === a.kicks && roll <= 3 && z.playSec - a.playSec <= 0.1 && z.pauses === true && z.card === 'menu',
      `Space, D, C and W held for two seconds with the focus on ${f}: ${z.kicks - a.kicks} kicks, the dolphin banked ${roll}° at the most (a steering key banks it 51°), the session's play clock ${a.playSec} → ${z.playSec} s, the card "${z.card}" ${z.pauses ? 'pauses' : 'does NOT pause'}; Astra's page "${a.astra.page}"${z.astra.page === a.astra.page ? '' : ` → "${z.astra.page}"`}; reported: it moved ${Math.hypot(z.x - a.x, z.z - a.z).toFixed(2)} m (a dolphin gliding from before glides on)`);
  };
  await behind('Today (before any outing)');
  if ((await st(page)).astra.page !== 'Today') note('Today', 'the keys moved Astra off Today: the rest is played from where it is');
  const L = await launchOuting(page);
  judge('the outing is launched by Today\'s own button', L.held, `"${L.label}": page "${L.s.astra.page}", card "${L.s.card}"`);
  if (!L.held) return;
  await page.waitForTimeout(1500);
  const k0 = (await st(page)).kicks; await page.keyboard.press('Space'); await page.waitForTimeout(700); const k1 = (await st(page)).kicks;
  judge('on the water a real Space is one kick', k1 - k0 === 1, `the swim simulation counted ${k1 - k0}`);
  await page.keyboard.press('Escape');
  const P = await until(page, (x) => x.astra.page === 'Paused' && x.card === 'menu', 5000);
  judge('Escape pauses', P.held, `page "${P.s.astra.page}", card "${P.s.card}"`);
  await behind('Paused');
  await F(page).getByRole('button', { name: 'Settings' }).first().click({ timeout: 8000 }); await page.waitForTimeout(700);
  await behind('Settings (opened from Paused)');
  // a slider with the focus takes its own keys, and still none is the game's
  await tab(page, 'Sound');
  const slider = F(page).getByRole('slider', { name: 'Music' }).first();
  if (await slider.count()) { await slider.focus(); await behind('Settings · Sound with the Music slider in focus', { keepFocus: true }); } else note('the Music slider', 'not found by its name: the focused-control case was not played');
  await still(page, 'settings-sound');
  await press(page, 'Back');
  await resume(page);
  const R = await until(page, (x) => x.astra.page === 'Play' && x.card === 'none', 5000);
  await page.waitForTimeout(800);
  const g0 = (await st(page)).kicks; await page.keyboard.press('Space'); await page.waitForTimeout(700); const g1 = (await st(page)).kicks;
  judge('after Resume the game has its keys back', R.held && g1 - g0 === 1, `page "${R.s.astra.page}"; one Space: ${g1 - g0} kick(s)`);
  thrown(await st(page));
}

async function partGlass(context) {
  let b = await boot(context, { save: true }); let { page } = b;
  if (!requireFrame(b)) return;
  const NAMES = ['original', 'astra', 'enhanced', 'reference'], RADIO = ['Original', 'Astra', 'Enhanced', 'Astra Reference'];
  let s = await st(page);
  const ui0 = s.saved ? s.saved.sections.ui ?? {} : {};
  judge('a save with no glass style shows Astra Reference and is not written to', !!s.prefs && s.prefs.glass === 3 && s.glass === 'reference' && !('glass' in ui0), `Astra's choice ${s.prefs ? s.prefs.glass : '?'} (3 is Astra Reference), the game's state "${s.glass}"; the saved document's ui section has ${'glass' in ui0 ? `glass "${ui0.glass}"` : 'no glass'}`);
  note('refraction', `Astra's own switch for it (bend) is ${s.prefs ? (s.prefs.bend ? 'on' : 'OFF: with it off the styles are not meant to differ in depth') : 'unreadable'}`);
  if (MIRROR) { result.mirror = await page.evaluate(installMirror, { fps: 12 }).catch((e) => ({ error: String(e.message || e) })); await page.evaluate(() => window.__GLASS.astra.remount(document.querySelector('#fly-mirror'))).catch(() => {}); await page.waitForTimeout(1500); }
  const openLook = async () => { if ((await st(page)).astra.page !== 'Settings') { await F(page).getByRole('button', { name: 'Settings' }).first().click({ timeout: 8000 }); await page.waitForTimeout(700); } await tab(page, 'Look'); };
  await openLook();
  const group = () => F(page).getByRole('radiogroup', { name: 'Glass style' });
  const radios = (await group().getByRole('radio').count().catch(() => 0));
  judge('Settings · Look has the four styles, each a radio of its own', await group().count() === 1 && radios === 4, `${radios} radios: ${(await group().getByRole('radio').allInnerTexts().catch(() => [])).map((x) => x.trim()).join(', ')}`);
  if (radios !== 4) return;
  const marker = () => page.evaluate(() => {
    const d = document.querySelector('.ba-astra iframe').contentDocument, pick = (e) => (e ? Object.fromEntries([...e.attributes].filter((a) => /^data-|^class$/.test(a.name)).map((a) => [a.name, a.value.slice(0, 80)])) : null);
    const cv = [...d.querySelectorAll('canvas')].map((c) => { let lost = null, kind = null; for (const k of ['webgl2', 'webgl', '2d']) { try { const g = c.getContext(k); if (g) { kind = k; lost = typeof g.isContextLost === 'function' ? g.isContextLost() : false; break; } } catch (e) { /* another kind of context */ } } return { w: c.width, h: c.height, kind, lost }; });
    const h = document.documentElement;
    return { root: pick(d.body.firstElementChild), canvases: cv, page: { glass: h.getAttribute('data-ba-glass'), draw: h.getAttribute('data-ba-glass-draw'), ui: h.getAttribute('data-ba-ui') } };
  });
  // ---- each style chosen by its own radio, over the live bay: the radio, Astra's choice, the game's state, the save, the bus
  const seen = [];
  for (const i of [1, 2, 0, 3]) {
    const n0 = (await bus(page, /^ui:glass$/)).length;
    await group().getByRole('radio', { name: RADIO[i], exact: true }).click({ timeout: 8000 });
    await page.waitForTimeout(1400);
    s = await st(page);
    const checked = await group().getByRole('radio', { name: RADIO[i], exact: true }).getAttribute('aria-checked');
    const ev = (await bus(page, /^ui:glass$/)).slice(n0), mk = await marker();
    seen.push({ style: NAMES[i], checked, prefs: s.prefs ? s.prefs.glass : null, state: s.glass, saved: s.saved && s.saved.sections.ui ? s.saved.sections.ui.glass ?? null : null, bus: ev.map((e) => (e.d ? e.d.style : null)), marker: mk });
    await still(page, `glass-${NAMES[i]}-over-the-bay`);
  }
  result.styles = seen;
  for (const x of seen) {
    const alive = x.marker.canvases.length > 0 && x.marker.canvases.every((c) => c.lost !== true) && x.marker.canvases.some((c) => c.kind === 'webgl2');
    judge(`${x.style}: chosen by its own radio, and the game and the save agree`, x.checked === 'true' && x.prefs === NAMES.indexOf(x.style) && x.state === x.style && x.saved === x.style && x.bus.includes(x.style),
      `radio checked: ${x.checked}; Astra's choice ${x.prefs}; the game's state "${x.state}"; saved "${x.saved}"; ui:glass on the bus: ${x.bus.join(', ') || 'none'}`);
    judge(`${x.style}: drawn by Astra's own renderer`, alive, `the frame's ${x.marker.canvases.length} canvas(es): ${x.marker.canvases.map((c) => `${c.kind ?? '?'} ${c.w}×${c.h}${c.lost ? ' CONTEXT LOST' : ''}`).join(', ') || 'none'}; its root says ${JSON.stringify(x.marker.root).slice(0, 160)}; the page's own compositor: ${JSON.stringify(x.marker.page)}`);
  }
  judge('all four styles were reached', NAMES.every((k) => seen.some((x) => x.style === k && x.state === k)), `reached: ${[...new Set(seen.map((x) => x.state))].join(', ')}`);

  // ---- THE PICTURE. The water under the glass never stands still, and on its own differs from itself by several
  // levels of 255 in half a second: more than two neighbouring styles differ. So a fixed test picture (bands, blocks,
  // fine lines) is put under the glass through 07's own `remount`, and Astra's real renderer draws each style over it.
  // What differs between two pictures is then the glass alone. This is a test hook, and the record says so.
  result.stillPicture = 'for the comparison of pictures a fixed test picture was put under the glass (window.__GLASS.astra.remount(<a canvas>), 07\'s own way of changing the scene), and the live bay put back after';
  const made = await page.evaluate(async () => {
    try {
      const g = window.__app.engine.canvas, c = document.createElement('canvas'); c.id = 'lab-still'; c.width = g.width || 1440; c.height = g.height || 900;
      c.style.cssText = 'position:fixed;left:0;top:0;width:2px;height:2px;opacity:0;pointer-events:none';
      const x = c.getContext('2d'), w = c.width, h = c.height, grad = x.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, '#0b3d5c'); grad.addColorStop(0.5, '#3aa0b8'); grad.addColorStop(1, '#e8d8a8'); x.fillStyle = grad; x.fillRect(0, 0, w, h);
      for (let i = 0; i < 40; i++) for (let j = 0; j < 25; j++) { if ((i + j) % 2) continue; x.fillStyle = `hsl(${(i * 37 + j * 61) % 360} 60% ${35 + ((i * j) % 4) * 10}%)`; x.fillRect((i * w) / 40, (j * h) / 25, w / 40, h / 25); }
      x.strokeStyle = 'rgba(255,255,255,.7)'; x.lineWidth = 2; for (let k = -h; k < w; k += 24) { x.beginPath(); x.moveTo(k, 0); x.lineTo(k + h, h); x.stroke(); }
      document.body.appendChild(c);
      await window.__GLASS.astra.remount(c);
      return { ok: true, w, h };
    } catch (e) { return { ok: false, why: String(e && e.message ? e.message : e).slice(0, 200) }; }
  }).catch((e) => ({ ok: false, why: String(e.message || e).slice(0, 200) }));
  await page.waitForTimeout(1500);
  if (!made.ok) cannot('the four styles draw four different pictures', `the test picture could not be put under the glass (${made.why}): the styles' pictures were not compared`);
  else {
    await openLook();
    // where the glass is looked at: the settings panel above the style's own row (its heading, the tabs) and below it.
    // Never the row itself: its radio's mark and its one line of description change with the choice whatever is drawn
    const gb = await group().boundingBox(), ob = await F(page).locator('.options').first().boundingBox().catch(() => null), vp = page.viewportSize(), clips = [];
    if (ob && gb) {
      const above = { x: Math.max(0, Math.floor(ob.x)), y: Math.max(0, Math.floor(gb.y - 210)), width: Math.floor(ob.width), height: 140 };
      const below = { x: Math.max(0, Math.floor(ob.x)), y: Math.ceil(gb.y + gb.height + 14), width: Math.floor(ob.width), height: Math.floor(Math.min(vp.height, ob.y + ob.height) - (gb.y + gb.height + 14)) };
      for (const c of [above, below]) if (c.width > 40 && c.height > 30 && c.y >= 0 && c.y + c.height <= vp.height) clips.push(c);
    }
    result.lookedAt = clips;
    if (!clips.length) cannot('the four styles draw four different pictures', 'the parts of the settings page could not be measured, so the glass could not be looked at apart from the style\'s own row');
    else {
      const shot = () => Promise.all(clips.map((clip) => page.screenshot({ type: 'png', clip })));
      const most = async (A, B) => { let out = { diff: 0, light: 0 }; for (let i = 0; i < A.length; i++) { const d = await differ(context, A[i], B[i]); if (d.diff >= out.diff) out = d; } return out; };
      const pics = [];
      for (const i of [0, 1, 2, 3]) {
        await group().getByRole('radio', { name: RADIO[i], exact: true }).click({ timeout: 8000 }); await page.waitForTimeout(1300);
        const a = await shot(); await page.waitForTimeout(500); const again = await shot();
        const self = await most(a, again);
        pics.push({ style: NAMES[i], a, self: self.diff, light: self.light, state: (await st(page)).glass });
        const whole = await page.screenshot({ type: 'jpeg', quality: 88 }), file = `${String(++stillN).padStart(2, '0')}-glass-${NAMES[i]}-over-the-test-picture.jpg`;
        writeFileSync(join(resolve(dir, 'stills'), file), whole); result.stills.push(file);
      }
      const pairs = [];
      for (let i = 0; i < 4; i++) for (let j = i + 1; j < 4; j++) { const d = await most(pics[i].a, pics[j].a), floor = Math.max(3 * Math.max(pics[i].self, pics[j].self), 0.3); pairs.push({ a: pics[i].style, b: pics[j].style, diff: d.diff, floor: +floor.toFixed(3), distinct: d.diff > floor }); }
      result.pictures = { self: pics.map((p) => ({ style: p.style, self: p.self, light: p.light, state: p.state })), pairs };
      const dark = pics.filter((p) => p.light < 2);
      if (dark.length) cannot('the four styles draw four different pictures', `the picture of the frame is black on this machine (${dark.map((p) => `${p.style}: mean light ${p.light} of 255`).join(', ')}): nothing can be compared here`);
      else {
        judge('the four styles draw four different pictures', pairs.every((p) => p.distinct) && pics.every((p, i) => p.state === NAMES[i]),
          `over the same fixed picture, mean difference of 255 a colour: ${pairs.map((p) => `${p.a} and ${p.b} ${p.diff}${p.distinct ? '' : ` (NOT over ${p.floor})`}`).join('; ')} · each style against itself half a second later: ${pics.map((p) => `${p.style} ${p.self}`).join(', ')} (a pair counts as different over three times that, and over 0.3: the lab's own limit)`);
      }
    }
    const back = await page.evaluate(async () => { try { await window.__GLASS.astra.remount(document.querySelector('#fly-mirror') ?? undefined); return null; } catch (e) { return String(e && e.message ? e.message : e).slice(0, 200); } }).catch((e) => String(e.message || e).slice(0, 200));
    await page.waitForTimeout(1500);
    s = await st(page);
    judge('the live bay is put back under the glass', back === null && s.astra.mounted !== false && s.astra.errors.length === 0, back ? `it could not be: ${back}` : `Astra's surface put up again (${s.astra.remounts} times in this visit), on page "${s.astra.page}", nothing thrown`);
  }
  // ---- change and reload: Enhanced is left chosen and is not the default; the same profile loads the game again
  await openLook();
  await group().getByRole('radio', { name: 'Enhanced', exact: true }).click({ timeout: 8000 }); await page.waitForTimeout(1200);
  s = await st(page);
  judge('Enhanced is left chosen and saved', s.glass === 'enhanced' && !!s.saved && !!s.saved.sections.ui && s.saved.sections.ui.glass === 'enhanced', `the game's state "${s.glass}"; saved "${s.saved && s.saved.sections.ui ? s.saved.sections.ui.glass : null}"`);
  await page.close();
  b = await boot(context, { save: true }); page = b.page;
  s = await st(page);
  const savedGlass = s.saved && s.saved.sections.ui ? s.saved.sections.ui.glass ?? null : null;
  judge('after a reload the chosen style comes back (Enhanced, which is not the default)', b.iface.mode === 'astra' && !!s.prefs && s.prefs.glass === 2 && s.glass === 'enhanced' && savedGlass === 'enhanced', `Astra's choice ${s.prefs ? s.prefs.glass : '?'} (2 is Enhanced); the game's state "${s.glass}"; saved "${savedGlass}"`);
  await still(page, 'after-reload');
  thrown(s);
}

async function partSound(context) {
  // narration saved Off before the game loads, as a visit that switched it off leaves it: this run is about mute and
  // pause, and it must not hear a line (that is checked at the end)
  await context.addInitScript(() => { try { const k = 'bodyarcade.tidewater.progress.v1'; if (!localStorage.getItem(k) && !localStorage.getItem('bodyarcade.tidewater.progress.v2')) localStorage.setItem(k, JSON.stringify({ v: 1, sections: { sound: { voiceOn: false } } })); } catch (e) { /* no storage */ } });
  result.preload = 'the saved progress document says narration is off (sections.sound.voiceOn false), as a visit that switched it off leaves it';
  const b = await boot(context, { audio: true, save: true }); const { page } = b;
  if (!requireFrame(b)) return;
  const L = await launchOuting(page);
  judge('the outing is launched by Today\'s own button', L.held, `"${L.label}": page "${L.s.astra.page}", card "${L.s.card}"`);
  if (!L.held) return;
  await page.waitForTimeout(4000);
  let s = await st(page);
  if (!s.host) { result.class = 'unavailable'; result.outcome = 'the game\'s own sound is not there (the host has no audio): mute cannot be judged, and this is not a pass'; return; }
  if (!s.engine) { result.class = 'unavailable'; result.outcome = 'the arcade\'s sound engine (06 Sound) is not in this build, or did not start: its mixer cannot be read, and this is not a pass'; return; }
  if (s.ctx !== 'running') { cannot('the sound is running', `the arcade engine's audio context is "${s.ctx}" in this browser (no sound device, or no gesture it accepts): its gains do not move, so nothing of the sound can be judged here`); return; }
  const base = s;
  judge('the sound is really on', base.master > 0.05 && base.muted === false && base.world > 0.05, `host not muted: ${base.muted === false}; context ${base.ctx}; master ${base.master}, world bus ${base.world}, music bus ${base.music}`);
  const tap = async (want, act) => { await act(); return until(page, (x) => x.muted === want && (want ? x.master <= 0.01 : Math.abs(x.master - base.master) <= 0.05), 1500); };
  const row = (x) => `host ${x.muted ? 'MUTED' : 'not muted'}, the arcade engine's master ${x.master}`;
  // the play display's own Sound control. Astra shows it while the sound is off, and for a moment after a change:
  // with the sound on and nothing just changed there is no such control to press (reported, as Astra is made)
  const ctl = () => F(page).getByRole('button', { name: /^Sound (on|off)$/ }).first();
  const shows = async () => ((await ctl().isVisible().catch(() => false)) ? (await ctl().innerText().catch(() => '')).trim() : null);
  const c0 = await shows();
  note('the play display with the sound on and nothing just changed', c0 ? `shows a control reading "${c0}"` : 'shows no Sound control (Astra shows one while the sound is off, and for a moment after a change): muting by a press from here is Settings · Sound');
  // M, once
  let T = await tap(true, () => page.keyboard.press('m'));
  judge('M mutes, once', T.held, `${row(T.s)} (a key heard twice would leave it unmuted), ${base.master} before`);
  const c1 = await shows();
  judge('muted, the play display shows its Sound control', c1 === 'Sound off', c1 ? `it reads "${c1}"` : 'no Sound control is on the play display');
  await still(page, 'muted');
  if (c1) {
    T = await tap(false, () => ctl().click({ timeout: 8000 }));
    judge('the Sound control, pressed, gives the sound back (a press, not a key)', T.held, `${row(T.s)} (it was ${base.master}), ${T.took.toFixed(1)} s after the press`);
    const c2 = await shows();
    if (c2 === 'Sound on') {
      T = await tap(true, () => ctl().click({ timeout: 8000 }));
      judge('pressed again while it still shows, it mutes (click-to-mute)', T.held, `it read "Sound on" and was pressed: ${row(T.s)}; it reads "${(await shows()) ?? 'nothing: gone'}"`);
      T = await tap(false, () => ctl().click({ timeout: 8000 }));
      judge('and pressed once more it gives the sound back', T.held, row(T.s));
    } else note('click-to-mute from the play display', `after the sound came back the control ${c2 ? `read "${c2}"` : 'had already gone'}: it could not be pressed to mute. Muting by a press is Settings · Sound's switch, below`);
  }
  T = await tap(true, () => page.keyboard.press('m'));
  const m2 = T.held;
  T = await tap(false, () => page.keyboard.press('m'));
  judge('M mutes again and M gives it back', m2 && T.held, row(T.s));
  // Pause: the world's sound held, the master and the music left
  await page.keyboard.press('Escape');
  const P = await until(page, (x) => x.astra.page === 'Paused' && x.world !== null && x.world <= 0.02, 2500);
  judge('Pause holds the world\'s sound and is not a mute', P.held && P.s.master > 0.05 && P.s.muted === false && Math.abs(P.s.master - base.master) <= 0.05, `page "${P.s.astra.page}"; world bus ${base.world} → ${P.s.world} in ${P.took.toFixed(1)} s; master ${P.s.master}; host ${P.s.muted ? 'MUTED' : 'not muted'}; music bus ${P.s.music}`);
  // Settings · Sound's own switch, while paused (the switch inside the page, not the tab of the same name)
  await F(page).getByRole('button', { name: 'Settings' }).first().click({ timeout: 8000 }); await page.waitForTimeout(700);
  await tab(page, 'Sound');
  const names = (await F(page).locator('.options h3, .options strong, .options label').allInnerTexts().catch(() => [])).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  note('what Settings · Sound shows', names.join(' · ') || 'could not be read');
  const sw = F(page).locator('.options').getByRole('button', { name: 'Sound', exact: true }).first();
  if (await sw.count()) {
    T = await tap(true, () => sw.click({ timeout: 8000 }));
    judge('Settings · Sound\'s switch, pressed, mutes', T.held, row(T.s));
    T = await tap(false, () => sw.click({ timeout: 8000 }));
    judge('and pressed again gives the sound back', T.held, row(T.s));
  } else cannot('Settings · Sound\'s switch', 'no button named "Sound" inside the Sound page: its switch could not be found by its name');
  await still(page, 'settings-sound');
  await press(page, 'Back');
  await resume(page);
  const R = await until(page, (x) => x.astra.page === 'Play' && x.world !== null && x.world >= 0.9 * base.world, 2500);
  judge('Resume gives the world\'s sound back', R.held, `world bus back to ${R.s.world} (it was ${base.world}) in ${R.took.toFixed(1)} s`);
  await page.waitForTimeout(1500);
  s = await st(page);
  const voiceAsked = requests.audio.filter((x) => /\/voice\//.test(x));
  judge('narration saved Off stayed off', s.voice ? s.voice.on === false && s.voice.said === 0 : false, s.voice ? `the engine's own word: narration ${s.voice.on ? 'ON' : 'off'}, ${s.voice.said} line(s) begun in this visit` : 'the engine\'s state has no voice part to read');
  note('narration files the page asked for in this visit (reported)', voiceAsked.length ? `${voiceAsked.length}: ${voiceAsked.slice(0, 8).join(', ')}` : 'none');
  thrown(s);
}

/** choose a character in Astra's roster by its name */
async function choose(page, re) {
  await F(page).getByRole('button', { name: /^Choose your character/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(600);
  const options = (await F(page).locator('.audience-option').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim()).filter(Boolean);
  const want = options.find((o) => re.test(o)) ?? null;
  if (want) { await F(page).locator('.audience-option', { hasText: want }).first().click({ timeout: 8000 }); await page.waitForTimeout(800); }
  else await page.keyboard.press('Escape');
  return { options, want };
}
/** aboard the M.33 by Astra's own roster and launch: common to release and lock */
async function aboard(page) {
  const C = await choose(page, /M\.?\s?33/);
  judge('a seaplane is offered in Astra\'s roster', !!C.want, `offered: ${C.options.join(' | ')}`);
  if (!C.want) return null;
  const L = await launchOuting(page);
  judge('launched as the seaplane', L.held && L.s.who !== 'dolphin', `"${L.label}": page "${L.s.astra.page}"; the player is "${L.s.who}", the craft ${JSON.stringify(L.s.craft)}`);
  if (!L.held) return null;
  await page.waitForTimeout(2500);
  const s = await st(page);
  note('mouse aim', `Astra's preference: ${s.prefs ? s.prefs.aim : '?'}; 18's scheme: ${s.flight ? s.flight.scheme : 'no flight state'}`);
  return s;
}
const water = (page) => { const v = page.viewportSize(); return [Math.round(v.width * 0.5), Math.round(v.height * 0.36)]; };

async function partRelease(context) {
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  if (!(await aboard(page))) return;
  await still(page, 'aboard');
  const [x, y] = water(page);
  await page.mouse.click(x, y);
  const K = await until(page, (q) => q.lock, 1500);
  note('the browser\'s own pointer lock after the press', K.held ? `granted: the pointer is locked to the ${K.s.lockOn}` : 'not granted in this browser (the `lock` part asks about that by itself); the aim is Astra\'s own until released');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(900);
  let s = await st(page);
  judge('after a press on the open water, the first Escape releases the aim and does not pause', s.astra.page === 'Play' && s.card === 'none' && !s.lock, `page "${s.astra.page}", card "${s.card}", Astra's notice "${s.astra.notice}", pointer ${s.lock ? 'STILL LOCKED' : 'free'} (with nothing to release, one Escape pauses: the today part shows that)`);
  judge('and the player is told it was released', s.astra.notice === 'released', `Astra's notice: "${s.astra.notice}"`);
  await still(page, 'released');
  await page.keyboard.press('Escape');
  const E2 = await until(page, (q) => q.astra.page === 'Paused' && q.card === 'menu', 3000);
  judge('the second Escape pauses', E2.held, `page "${E2.s.astra.page}", card "${E2.s.card}"`);
  thrown(await st(page));
}

async function partLock(context) {
  // does this browser grant pointer lock at all? Asked of a blank page at the game's own address, with a real press
  const probe = await context.newPage();
  await probe.route('**/lab-pointer-probe', (rt) => rt.fulfill({ contentType: 'text/html', body: '<!doctype html><canvas id=c width=600 height=400 style="position:fixed;left:0;top:0;background:#246"></canvas><script>window.log=[];const c=document.getElementById("c");document.addEventListener("pointerlockerror",()=>log.push("pointerlockerror"));c.addEventListener("mousedown",()=>{try{const r=c.requestPointerLock();if(r&&r.catch)r.catch((e)=>log.push(e.name+": "+e.message));}catch(e){log.push("threw: "+e.message);}});</script>' }));
  await probe.goto(`${url.replace(/\/$/, '')}/lab-pointer-probe`); await probe.bringToFront(); await probe.waitForTimeout(400);
  await probe.mouse.click(300, 200); await probe.waitForTimeout(1200);
  const pr = await probe.evaluate(() => ({ lock: !!document.pointerLockElement, log: window.log, focus: document.hasFocus() }));
  if (pr.lock) await probe.evaluate(() => document.exitPointerLock());
  await probe.close();
  result.browserLock = pr;
  if (!pr.lock) {
    cannot('this browser grants pointer lock', `asked of a blank page at this address with a real press, it refused: ${pr.log.join(' | ') || 'no word'} (${HEADED ? 'a browser with a window' : 'a headless browser: it refuses everywhere; play this part with --headed where there is a display, or by hand'}). The lock on the game's canvas was not exercised`);
    return;
  }
  judge('this browser grants pointer lock', true, 'a blank page at this address was given it on a real press');
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  if (!(await aboard(page))) return;
  await page.bringToFront();
  const [x, y] = water(page);
  const a0 = (await st(page)).flight;
  await page.mouse.click(x, y);
  const K = await until(page, (q) => q.lock, 2500);
  judge('a press on the open water locks the pointer to the game\'s canvas', K.held && K.s.lockOn === 'canvas' && K.s.astra.page === 'Play', K.held ? `locked to the ${K.s.lockOn} ${K.took.toFixed(1)} s after the press; page "${K.s.astra.page}"` : `no lock two and a half seconds after the press, in a browser that grants one to a blank page; Astra's notice "${K.s.astra.notice}"`);
  if (!K.held) return;
  judge('18\'s own state says it has the pointer', !!K.s.flight && K.s.flight.locked === true, `flight.locked: ${K.s.flight ? K.s.flight.locked : 'no flight state'}`);
  await page.mouse.move(x + 120, y - 40, { steps: 8 }); await page.waitForTimeout(700);
  const a1 = (await st(page)).flight;
  note('the aim under the locked pointer (reported: at the float with the engine stopped 18 may hold it)', `before ${JSON.stringify(a0 ? a0.aim : null)}, after the pointer moved right and up ${JSON.stringify(a1 ? a1.aim : null)}`);
  await still(page, 'locked');
  await page.keyboard.press('Escape');
  const E1 = await until(page, (q) => !q.lock, 2500);
  await page.waitForTimeout(600);
  const s = await st(page);
  judge('the first Escape gives the pointer back and does not pause', E1.held && s.astra.page === 'Play' && s.card === 'none', `pointer ${s.lock ? 'STILL LOCKED' : 'free'}; page "${s.astra.page}", card "${s.card}", notice "${s.astra.notice}"`);
  await page.keyboard.press('Escape');
  const E2 = await until(page, (q) => q.astra.page === 'Paused' && q.card === 'menu', 3000);
  judge('the second Escape pauses', E2.held, `page "${E2.s.astra.page}", card "${E2.s.card}"`);
  thrown(await st(page));
}

async function partRoster(context) {
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  const C = await choose(page, /Pteranodon/i);
  judge('the Pteranodon and the butterfly are both offered by name', C.options.some((o) => /Pteranodon/i.test(o)) && C.options.some((o) => /Butterfly|Monarch/i.test(o)), `offered: ${C.options.join(' | ')}`);
  if (!C.want) return;
  await still(page, 'planned');
  const L = await launchOuting(page);
  judge('launched as the Pteranodon, and as nothing else', L.held && /ptera/i.test(String(L.s.who)), `"${L.label}": page "${L.s.astra.page}"; the player is "${L.s.who}" (an S.6B or the dolphin here is the fault of 2026-12-09), the craft ${JSON.stringify(L.s.craft)}`);
  if (!L.held) return;
  // twenty seconds as the animal: is a passage clock put on it?
  const t0 = Date.now(); let running = 0, looks = 0, lines = 0, last = L.s;
  while (Date.now() - t0 < 20000) { await page.waitForTimeout(500); last = await st(page); looks++; if (last.passage) running++; if (last.voice) lines = Math.max(lines, last.voice.said); }
  await still(page, 'as-the-pteranodon');
  const pb = await bus(page, /^passage:/), ob = await bus(page, /^(outing|event):/);
  const models = requests.models.filter((m) => /ptera/i.test(m)), bad = requests.models.filter((m) => /^[45]/.test(m));
  judge('its model is the one the page was given', models.some((m) => m.startsWith('200') && !/ANSWERED WITH A PAGE/.test(m)) && !bad.length && !models.some((m) => /ANSWERED WITH A PAGE/.test(m)), `asked for: ${models.join(', ') || 'no file with its name'}${bad.length ? ` · refused: ${bad.join(', ')}` : ''}`);
  judge('no passage clock is put on a flying animal', pb.length === 0 && running === 0, `passage messages on the bus in twenty seconds: ${pb.map((e) => e.type).join(', ') || 'none'}; a passage was running at ${running} of ${looks} looks`);
  note('what the director did with a launch as an animal (reported, not judged: what a launch from Today begins is 02\'s and 07\'s to say)', `outing and event messages: ${[...new Set(ob.map((e) => e.type))].join(', ') || 'none'}; the current: ${JSON.stringify(last.current)}; lines of narration begun: ${lines}`);
  thrown(last);
}

/** the free flight a player has from normal play: Astra's roster, Today's own launch button, then real keys only.
 *  (2026-12-25. Until now a flying animal was put aboard by address or by a call, and the roster part stopped at the
 *  launch: nothing took the route a person takes and then flew. The keys are 05's own grammar for the Pteranodon:
 *  Space held gathers it, let go it vaults; Space held beats the wings; A and D turn it.)
 *  What it cannot say: whether the flight is good to fly, or anything a body does (05's own policies fly by body). */
async function partAloft(context) {
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  const C = await choose(page, /Pteranodon/i);
  judge('the Pteranodon is offered by name in Astra\'s roster', !!C.want, `offered: ${C.options.join(' | ')}`);
  if (!C.want) return;
  const L = await launchOuting(page);
  judge('launched as the Pteranodon by Today\'s own button', L.held && /ptera/i.test(String(L.s.who)), `"${L.label}": page "${L.s.astra.page}"; the player is "${L.s.who}", the craft ${JSON.stringify(L.s.craft)}`);
  if (!L.held || !/ptera/i.test(String(L.s.who))) return;
  const bird = () => page.evaluate(() => {
    const s = window.__ARCADE.state(['bird', 'craft', 'hud', 'prompt', 'ui', 'passage']), v = s.bird || null, h = s.hud || {};
    const card = h.card ? (typeof h.card === 'string' ? h.card : h.card.id ?? h.card.kind ?? 'a card') : null;
    return { mode: v ? v.mode : null, agl: v && typeof v.agl === 'number' ? v.agl : null, reserve: v && typeof v.reserve === 'number' ? v.reserve : null, x: v ? v.x : null, z: v ? v.z : null,
      crouch: s.craft && typeof s.craft.crouch === 'number' ? s.craft.crouch : null, prompt: s.prompt && s.prompt.text ? String(s.prompt.text).slice(0, 90) : null, cue: h.cue && h.cue.text ? String(h.cue.text).slice(0, 90) : null,
      numbers: h.number ? Object.keys(h.number).length : 0, card: card === 'none' ? null : card, uiCard: s.ui ? s.ui.card ?? null : null, astraPage: s.ui && s.ui.astra ? s.ui.astra.page : null, passage: !!s.passage };
  });
  let v = await bird();
  note('as it stands before any key', `mode "${v.mode}"; the line it is given: ${v.prompt ? `"${v.prompt}"` : 'none'}`);
  await still(page, 'standing');
  // ---- the vault: Space held, then let go
  await page.keyboard.down('Space'); await page.waitForTimeout(700);
  const gathered = await bird();
  await page.keyboard.up('Space');
  const tv = Date.now();
  while (Date.now() - tv < 6000) { await page.waitForTimeout(150); v = await bird(); if (v.mode === 'air') break; }
  const off = await bus(page, /^bird:(vault|takeoff)$/);
  if (!judge('a real Space, held and let go, takes it into the air', v.mode === 'air' && off.some((e) => e.type === 'bird:takeoff'), `held 0.7 s (gathered ${gathered.crouch ?? '?'}), let go: mode "${v.mode}" ${((Date.now() - tv) / 1000).toFixed(1)} s later; on the bus: ${off.map((e) => e.type).join(', ') || 'no take-off'}`)) { thrown(await st(page)); return; }
  await still(page, 'airborne');
  // ---- ninety seconds of flight by keys: beats in bursts while there is strength, a turn now and then to stay near
  const SECONDS = 90, t0 = Date.now(); let looks = 0, air = 0, lowest = Infinity, highest = -Infinity, down = new Set(), passageLooks = 0, pages = new Set(), spaceS = 0, lastT = 0;
  const seen = { cues: new Set(), prompts: new Set(), cards: new Set(), numbers: 0, modes: new Set() };
  const hold = async (want) => { for (const k of [...down]) if (!want.has(k)) { await page.keyboard.up(k); down.delete(k); } for (const k of want) if (!down.has(k)) { await page.keyboard.down(k); down.add(k); } };
  for (;;) {
    const t = (Date.now() - t0) / 1000; if (t >= SECONDS) break;
    v = await bird(); looks++;
    if (v.mode) seen.modes.add(v.mode);
    if (v.mode === 'air') { air += t - lastT; if (v.agl !== null) { lowest = Math.min(lowest, v.agl); highest = Math.max(highest, v.agl); } }
    lastT = t;
    if (v.cue) seen.cues.add(v.cue); if (v.prompt) seen.prompts.add(v.prompt); if (v.card) seen.cards.add(v.card); seen.numbers = Math.max(seen.numbers, v.numbers);
    if (v.passage) passageLooks++; if (v.astraPage) pages.add(v.astraPage);
    const want = new Set();
    if (v.mode === 'air') {
      const strong = v.reserve === null || v.reserve > 0.3;
      if (strong && ((v.agl !== null && v.agl < 30) || t % 9 < 3)) want.add('Space');
      if (t % 14 > 11) want.add('KeyA');
    } else if (v.mode === 'stand' && t % 4 < 0.8) want.add('Space'); // (down again: gather and vault once more)
    if (want.has('Space')) spaceS += 0.25;
    await hold(want);
    await page.waitForTimeout(250);
  }
  await hold(new Set());
  await still(page, 'after-the-flight');
  const last = await st(page);
  judge('it stays in the air by keys for most of ninety seconds', air >= 60, `${air.toFixed(0)} s of ${SECONDS} in the air (modes seen: ${[...seen.modes].join(', ')}); between ${Number.isFinite(lowest) ? lowest.toFixed(0) : '?'} and ${Number.isFinite(highest) ? highest.toFixed(0) : '?'} m over the ground; Space held for about ${spaceS.toFixed(0)} s; it ended "${v.mode}"`);
  // ---- what the director did from the boarding on (the bus, with its own times)
  const all = await page.evaluate(() => ({ list: (window.__LAB_BUS || []).filter((e) => /^(outing|event|passage|craft):/.test(e.type)).map((e) => ({ type: e.type, ms: e.ms, kind: e.d && e.d.kind })), kept: (window.__LAB_BUS || []).length, error: window.__LAB_BUS_ERROR || null }));
  // (the boarding of the animal: the message that says kind "bird"; failing that the first boarding of anything, and it is said)
  const boards = all.list.filter((e) => e.type === 'craft:board'), board = boards.find((e) => e.kind === 'bird') ?? boards[0] ?? null, tb = board ? board.ms : null;
  const ASKS = ['outing:start', 'outing:segment', 'outing:resume', 'outing:peak', 'outing:glide', 'outing:end', 'event:offer', 'event:accept', 'passage:start'];
  const at = (e) => (tb === null ? '?' : `${((e.ms - tb) / 1000).toFixed(1)} s`);
  if (all.kept >= 6000 || all.error || tb === null) cannot('from two seconds after the boarding the director asks nothing of a flying animal', all.error ? `the bus could not be listened to: ${all.error}` : tb === null ? 'no boarding was seen on the bus (craft:board)' : 'the lab\'s own list of bus messages was full (6000): later ones were not kept');
  else {
    const started = all.list.filter((e) => e.type === 'outing:start').length, aside = all.list.find((e) => e.type === 'outing:aside');
    const late = all.list.filter((e) => ASKS.includes(e.type) && e.ms > tb + 2000);
    if (board.kind !== 'bird') note('the boarding read', `no craft:board said kind "bird"; the first boarding on the bus was used (kind ${JSON.stringify(board.kind ?? null)})`);
    note('at the launch, in order (reported: times from the boarding)', all.list.filter((e) => /^(outing|event|passage):/.test(e.type) && e.ms <= tb + 2000).map((e) => `${e.type} at ${at(e)}`).join(', ') || 'no outing, event or passage message');
    if (started) judge('an outing begun by the launch is set aside for the flight', !!aside && aside.ms <= tb + 2000, aside ? `outing:aside ${at(aside)} from the boarding` : 'an outing was started and never set aside');
    judge('from two seconds after the boarding the director asks nothing of a flying animal', late.length === 0, late.length ? late.slice(0, 8).map((e) => `${e.type} at ${at(e)}`).join(', ') : `no outing moved on, no event was offered or accepted and no passage began in ${((Date.now() - t0) / 1000).toFixed(0)} s of flight`);
  }
  judge('no passage clock is put on it', passageLooks === 0, `a passage was running at ${passageLooks} of ${looks} looks`);
  judge('no card and no number is put up in flight, and the interface stays on Play', seen.cards.size === 0 && seen.numbers === 0 && pages.size === 1 && pages.has('Play'), `cards: ${[...seen.cards].join(', ') || 'none'}; numbers: ${seen.numbers}; Astra's page(s): ${[...pages].join(', ') || 'none read'}`);
  note('the lines it was given in flight (reported: 05\'s own hints are shown in Astra\'s pill)', `cues: ${[...seen.cues].map((x) => `"${x}"`).join(' · ') || 'none'}; prompts: ${[...seen.prompts].map((x) => `"${x}"`).join(' · ') || 'none'}`);
  thrown(last);
}

/** PICTURES FOR A PERSON, and nothing else: the default interface over the bay on each of its screens, light and dark,
 *  and a flying animal in the air. (2026-12-25. On the box the browser presents no WebGPU canvas, so every still of
 *  the other parts but the glass one shows the interface over black: nobody could judge the look from them. Here the
 *  frame mirror is put up first and Astra's surface is given it to draw through, as the glass part does. On a machine
 *  that presents its canvas, the Mac, nothing is put up.) What is judged is only that each screen was reached and
 *  pictured. How any of it looks is a person's to say. */
async function partLook(context) {
  const shots = [];
  const mirror = async (page) => { if (!MIRROR) return null; const m = await page.evaluate(installMirror, { fps: 12 }).catch((e) => ({ error: String(e.message || e) })); await page.evaluate(() => window.__GLASS.astra.remount(document.querySelector('#fly-mirror'))).catch(() => {}); await page.waitForTimeout(1500); return m; };
  const shot = async (page, name, want) => { await page.waitForTimeout(900); const s = await st(page); await still(page, name); shots.push({ name, page: s.astra.page, who: s.who, ok: want ? want(s) : true }); return s; };
  // ---- the dolphin: Today, the water at the surface and under it, Paused, Settings, and the same in the dark
  let b = await boot(context); let { page } = b;
  if (!requireFrame(b)) return;
  result.mirror = await mirror(page);
  note('how the bay gets into these pictures', MIRROR ? `this browser presents no game canvas: the frame mirror was put up (${JSON.stringify(result.mirror).slice(0, 140)}) and Astra's surface draws through it. The bay in a picture can trail the interface by up to a second` : 'this browser presents the game\'s canvas: nothing was put up');
  await shot(page, 'today', (s) => s.astra.page === 'Today');
  const L = await launchOuting(page);
  if (!judge('the outing is launched by Today\'s own button', L.held, `"${L.label}": page "${L.s.astra.page}"`)) return;
  await page.waitForTimeout(2500);
  await shot(page, 'play-dolphin-at-the-surface', (s) => s.astra.page === 'Play');
  await page.keyboard.down('KeyC'); await page.waitForTimeout(2600);
  await shot(page, 'play-dolphin-under-water', (s) => s.astra.page === 'Play');
  await page.keyboard.up('KeyC');
  await page.keyboard.press('Escape'); await until(page, (x) => x.astra.page === 'Paused', 5000);
  await shot(page, 'paused', (s) => s.astra.page === 'Paused');
  await F(page).getByRole('button', { name: 'Settings' }).first().click({ timeout: 8000 }); await page.waitForTimeout(700); await tab(page, 'Look');
  await shot(page, 'settings-look', (s) => s.astra.page === 'Settings');
  // (dark glass: Settings · Look, "Light or dark", its own radio)
  const dark = F(page).getByRole('radiogroup', { name: /Light or dark/i }).getByRole('radio', { name: 'Dark', exact: true });
  if (await dark.count().catch(() => 0)) {
    await dark.first().click({ timeout: 8000 }); await page.waitForTimeout(1500);
    const on = await dark.first().getAttribute('aria-checked').catch(() => null);
    judge('Dark is chosen by its own radio', on === 'true', `aria-checked ${on}`);
    await shot(page, 'settings-look-dark', (s) => s.astra.page === 'Settings');
    await F(page).getByRole('button', { name: /^Back$/ }).first().click({ timeout: 8000 }).catch(() => {}); await until(page, (x) => x.astra.page === 'Paused', 4000);
    await shot(page, 'paused-dark', (s) => s.astra.page === 'Paused');
    await resume(page); await until(page, (x) => x.astra.page === 'Play' && x.card === 'none', 5000); await page.waitForTimeout(1500);
    await shot(page, 'play-dark', (s) => s.astra.page === 'Play');
  } else cannot('Dark is chosen by its own radio', 'no radio named "Dark" in a group named "Light or dark" was found in Settings · Look: the dark pictures were not taken');
  const first = await st(page);
  await page.close().catch(() => {});
  // ---- the Pteranodon: standing where it lives, just off, and flying
  b = await boot(context); page = b.page;
  await mirror(page);
  const C = await choose(page, /Pteranodon/i);
  if (C.want) {
    const L2 = await launchOuting(page);
    if (L2.held) {
      await shot(page, 'pteranodon-standing', (s) => /ptera/i.test(String(s.who)));
      await page.keyboard.down('Space'); await page.waitForTimeout(700); await page.keyboard.up('Space'); await page.waitForTimeout(3000);
      await shot(page, 'pteranodon-just-off', (s) => /ptera/i.test(String(s.who)));
      await page.keyboard.down('Space'); await page.waitForTimeout(9000);
      await shot(page, 'pteranodon-flying', (s) => /ptera/i.test(String(s.who)));
      await page.keyboard.up('Space');
    }
  }
  const birdAir = await page.evaluate(() => { const v = window.__ARCADE.state(['bird']).bird; return v ? v.mode : null; }).catch(() => null);
  judge('the Pteranodon was pictured in the air', shots.some((x) => x.name === 'pteranodon-flying' && x.ok) && birdAir === 'air', `its mode at the last picture: "${birdAir}"`);
  const missed = shots.filter((x) => !x.ok);
  judge('every screen that was pictured was the screen meant', missed.length === 0 && shots.length >= 5, `${shots.length} pictures: ${shots.map((x) => `${x.name} (${x.page}${x.ok ? '' : ': NOT the screen meant'})`).join(', ')}`);
  note('for a person', `the pictures are in stills/: ${result.stills.join(', ')}. Nothing here says how any of it looks.`);
  const last = await st(page);
  judge('nothing was thrown, in the page or in Astra\'s frame', first.astra.errors.length === 0 && last.astra.errors.length === 0 && pageErrors.length === 0, `Astra's frame: ${[...first.astra.errors, ...last.astra.errors].join(' | ').slice(0, 300) || 'none'}; the page: ${pageErrors.join(' | ').slice(0, 300) || 'none'}`);
}

async function partProviders(context) {
  // the route a player gets: the sound on (a build asked for with ?noAudio has its sound seam closed, and Astra then
  // rightly says the sound is not there) and saving on, into this run's own profile
  const b = await boot(context, { audio: true, save: true }); const { page } = b;
  if (!requireFrame(b)) return;
  await page.keyboard.press('Shift'); await page.waitForTimeout(2500); // (a first key wakes the sound, as a player's does)
  const s = await st(page);
  const reg = await page.evaluate(() => { const k = window.__ARCADE.kernel, out = {}; for (const name of Object.keys(k.registry || {})) { const r = k.registry[name]; try { const list = r && typeof r.list === 'function' ? r.list() : null; out[name] = Array.isArray(list) ? list.map((x) => (x && (x.id || x.name || x.kind)) || typeof x).slice(0, 120) : r && typeof r.names === 'function' ? r.names() : null; } catch (e) { out[name] = `unreadable: ${String(e && e.message).slice(0, 60)}`; } } return out; }).catch((e) => ({ error: String(e.message || e) }));
  result.providers = { missing: s.astra.missing, blocks: s.blocks, registries: reg, moduleFilesServed: requests.modules };
  judge('Astra finds every system it reads', s.astra.missing.length === 0, s.astra.missing.length ? `MISSING: ${s.astra.missing.join(' | ')}` : 'its own list of what this build lacks is empty (01 the verb, 02 the current and its book, 18 flight, 08 the bay, 06 sound)');
  const lack = NEED.filter((n) => !s.blocks.includes(n));
  if (NEED.length) judge('every state block the candidate\'s manifest names is there', lack.length === 0, lack.length ? `NOT in this build: ${lack.join(', ')}` : `${NEED.join(', ')}: all present`);
  else note('no list of required state blocks was given (--need=)', 'only Astra\'s own list was judged');
  judge('the sound engine is there on this route', s.engine && s.host, `the arcade's sound engine ${s.engine ? `present, its context "${s.ctx}"` : 'ABSENT'}; the host's audio ${s.host ? `present ("${s.hostCtx}")` : 'absent'}`);
  note('state blocks in this build', s.blocks.join(', '));
  note('registries', Object.entries(reg).map(([k, v]) => `${k}: ${Array.isArray(v) ? v.join(', ') : v}`).join(' · ').slice(0, 1200));
  note('module files the page was given', requests.modules.length ? `${requests.modules.length}: ${requests.modules.map((m) => m.replace(/^200 \/src\/arcade\//, '')).join(', ').slice(0, 900)}` : 'none by name (a built game carries its modules inside its bundles)');
  thrown(s);
}

async function partExpire(context) {
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  await F(page).getByRole('radio', { name: /^Dip/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(500);
  let s = await st(page);
  const planned = s.prefs ? s.prefs.duration : null;
  const L = await launchOuting(page);
  judge('a Dip is launched by Today\'s own button', L.held && planned === 0, `the plan's length ${planned} (0 is the Dip, four minutes); "${L.label}": page "${L.s.astra.page}", card "${L.s.card}"; the current: ${JSON.stringify(L.s.current)}`);
  if (!L.held) return;
  // swum by the keyboard until the game itself ends it; nobody presses Finish
  const t0 = Date.now(), LIMIT = 9 * 60 * 1000; let ended = null, last = L.s, zeroAt = null, odd = null;
  while (Date.now() - t0 < LIMIT) {
    await page.keyboard.press('Space'); await page.waitForTimeout(1150);
    last = await st(page);
    if (last.remaining !== null && last.remaining <= 0 && zeroAt === null) zeroAt = (Date.now() - t0) / 1000;
    if (last.card === 'ending' || (!!last.astra.completed && !last.astra.active)) { ended = (Date.now() - t0) / 1000; break; }
    if (last.astra.page !== 'Play' && !odd) odd = `at ${((Date.now() - t0) / 1000).toFixed(0)} s the page was "${last.astra.page}" (card "${last.card}")`;
    if (zeroAt !== null && (Date.now() - t0) / 1000 - zeroAt > 150) break;
  }
  await still(page, ended === null ? 'not-ended' : 'ended-by-itself');
  const waited = ((Date.now() - t0) / 1000).toFixed(0);
  // WHAT IS JUDGED, AND WHAT IS NOT (2026-12-25). Whether an outing should end by itself when its planned time has run,
  // or wait for the player ("leave it and it waits", the original design), is Lekan's rule to choose: 02 changed it on
  // its branch on 2026-12-25 and asked him. The lab does not choose it. What a player must not be shown is a countdown
  // standing at zero while the outing goes on with nothing said: that is judged, and either rule can satisfy it (the
  // outing ends; or the countdown stops short of zero, in which case this part says it could not be judged).
  const name = 'the countdown and the outing agree when the planned time has run';
  if (ended !== null) judge(name, true, `the ending came ${ended.toFixed(0)} s after the launch with nobody pressing Finish (Astra's clock reached zero at ${zeroAt === null ? 'no look' : `${zeroAt.toFixed(0)} s`}); card "${last.card}", page "${last.astra.page}", ${last.kicks - L.s.kicks} kicks swum; the ended outing: ${JSON.stringify(last.astra.completed).slice(0, 140)}${odd ? ` · ${odd}` : ''}`);
  else if (zeroAt !== null) judge(name, false, `the countdown the player is shown reached zero ${zeroAt.toFixed(0)} s after the launch, and ${(Number(waited) - zeroAt).toFixed(0)} s later the outing was still under way with nothing said (a keyboard player who kicks and does not follow the current) (page "${last.astra.page}", card "${last.card}", the current ${JSON.stringify(last.current)})${odd ? ` · ${odd}` : ''}`);
  else cannot(name, `in ${waited} s neither the ending came nor did Astra's clock reach zero (remaining ${last.remaining}, the current ${JSON.stringify(last.current)}): a keyboard player who only kicks may not be what the director's plan runs out on; that is 02's to say${odd ? ` · ${odd}` : ''}`);
  if (ended === null) return;
  judge('its results are the ended outing\'s own, with nothing still under way', !last.astra.active && !!last.astra.completed, `active: ${JSON.stringify(last.astra.active)}; completed: ${JSON.stringify(last.astra.completed).slice(0, 160)}`);
  await press(page, 'Done', { wait: 1200 });
  const D = await until(page, (x) => x.astra.page === 'Today' && x.card === 'menu', 6000);
  judge('Done returns to Today', D.held, `page "${D.s.astra.page}", card "${D.s.card}"`);
  const L2 = await launchOuting(page);
  await page.waitForTimeout(1500); s = await st(page);
  judge('a new outing launches from zero after the one that ran out', L2.held && s.elapsed !== null && s.elapsed <= 6 && !!s.astra.active, `"${L2.label}": page "${L2.s.astra.page}"; Astra's clock ${s.elapsed} s; active ${JSON.stringify(s.astra.active).slice(0, 120)}`);
  thrown(s);
}

async function partInterrupt(context) {
  let b = await boot(context, { save: true }); let { page } = b;
  if (!requireFrame(b)) return;
  const L = await launchOuting(page);
  judge('the outing is launched by Today\'s own button', L.held, `"${L.label}": page "${L.s.astra.page}", card "${L.s.card}"`);
  if (!L.held) return;
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(800); }
  const a = await st(page);
  // (1) the window loses the focus and the tab is hidden for three seconds, with the dive key held when it goes.
  // First by bringing another tab to the front. A browser driven like this one keeps every page "in front" (focused
  // and visible whatever is done: the Mac's headless Chrome, and the box's with a window, alike), so where that does
  // not take the focus away the page is TOLD what a browser tells it: `blur` on the window and on the frame's window,
  // and `visibilitychange` with the document hidden. That is a script's doing and the record says so; what it cannot
  // show is a hidden tab's frames stopping (a real browser stops drawing a hidden tab).
  const other = await context.newPage(); await other.goto('about:blank');
  await page.bringToFront(); await page.keyboard.down('KeyC'); await page.waitForTimeout(500);
  const held = await st(page);
  await other.bringToFront(); await other.waitForTimeout(600);
  let away = await page.evaluate(() => ({ visibility: document.visibilityState, focus: document.hasFocus() })).catch(() => ({ visibility: '?', focus: null }));
  const real = away.focus === false;
  if (!real) {
    await page.evaluate(() => {
      Object.defineProperty(document, 'visibilityState', { get: () => 'hidden', configurable: true }); Object.defineProperty(document, 'hidden', { get: () => true, configurable: true });
      document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('blur'));
      const f = document.querySelector('.ba-astra iframe'); if (f && f.contentWindow) f.contentWindow.dispatchEvent(new Event('blur'));
    });
  }
  await page.waitForTimeout(3000);
  const gone = await st(page);
  if (!real) await page.evaluate(() => { delete document.visibilityState; delete document.hidden; document.dispatchEvent(new Event('visibilitychange')); window.dispatchEvent(new Event('focus')); });
  await page.bringToFront(); await page.waitForTimeout(300);
  const back = await st(page);
  await page.keyboard.up('KeyC').catch(() => {}); await page.waitForTimeout(1200);
  let z = await st(page);
  await other.close();
  const how = real ? 'another tab was brought to the front and the browser took the focus away' : 'the page was TOLD it had lost the focus and been hidden (blur and visibilitychange sent by script: this browser keeps every page in front)';
  note('how the interruption was made', `${how}; the dive was ${held.verb ? (held.verb.diving ? 'held' : 'NOT held') : 'not readable'} when it went`);
  judge('the outing survives losing the focus and being hidden', !!z.astra.active && JSON.stringify(z.astra.active) === JSON.stringify(a.astra.active) && ['Play', 'Paused'].includes(z.astra.page) && z.who === a.who, `before: page "${a.astra.page}", the play clock ${a.playSec} s; back: page "${z.astra.page}", card "${z.card}", the play clock ${z.playSec} s; the same outing ${JSON.stringify(z.astra.active).slice(0, 100)} (${real ? 'a real loss of focus' : 'said by script'})`);
  if (gone.verb && held.verb && held.verb.diving) judge('a key held when the focus went is let go by the game', gone.verb.diving === false, `the dive ${gone.verb.diving ? 'was STILL held three seconds after the focus went (the key had not come up: a player who clicks away would come back still diving)' : 'had been let go by the game when the focus went'} (${real ? 'a real loss of focus' : 'said by script'})`);
  else cannot('a key held when the focus went is let go by the game', held.verb ? 'the dive was not held when the focus went (the C key did not start one here), so there was nothing to let go' : 'this build has no `verb` state to read (01)');
  note('reported', `on coming back, before the key came up: diving ${back.verb ? back.verb.diving : '?'}; the session's play clock ran ${(gone.playSec - held.playSec).toFixed(1)} s while away`);
  if (z.astra.page === 'Paused') { await resume(page); z = await st(page); }
  // (2) the tab is closed in the middle of the outing, and the game opened again in the same profile
  await page.keyboard.press('Space'); await page.waitForTimeout(700);
  const mid = await st(page);
  await still(page, 'mid-outing');
  await page.close();
  b = await boot(context, { save: true }); page = b.page;
  let s = await st(page);
  judge('opened again after being closed mid-outing: the default interface, on Today, with no outing under way', b.iface.mode === 'astra' && s.astra.page === 'Today' && s.card === 'menu' && !s.astra.active && s.playSec !== null && s.playSec < 1, `it was closed ${mid.playSec} s into an outing (page "${mid.astra.page}"); now: page "${s.astra.page}", card "${s.card}", active ${JSON.stringify(s.astra.active)}, the play clock ${s.playSec} s`);
  judge('the saved document is readable after the interruption', !!s.saved && !s.saved.unreadable, s.saved ? `${s.saved.key}: sections ${Object.keys(s.saved.sections).join(', ') || 'none'}` : 'no saved document at all (the outing left nothing behind: reported, and judged as not readable)');
  await still(page, 'opened-again');
  const L2 = await launchOuting(page);
  await page.waitForTimeout(1500);
  const k0 = (await st(page)).kicks; await page.keyboard.press('Space'); await page.waitForTimeout(700); s = await st(page);
  judge('a new outing launches and takes a key', L2.held && s.kicks - k0 === 1 && s.elapsed !== null && s.elapsed <= 6, `"${L2.label}": page "${L2.s.astra.page}"; one Space: ${s.kicks - k0} kick(s); Astra's clock ${s.elapsed} s`);
  thrown(s);
}

async function partDenied(context) {
  // every request for the camera is counted (the harness's browser refuses each one with NotAllowedError, which is what
  // a person pressing Block gives): counted here so that "refused" is something that happened, not something assumed
  await context.addInitScript(() => { try { const md = navigator.mediaDevices; if (md && md.getUserMedia) { const g = md.getUserMedia.bind(md); md.getUserMedia = function (...a) { window.__LAB_GUM = (window.__LAB_GUM || 0) + 1; return g(...a); }; } } catch (e) { /* no media devices */ } });
  const b = await boot(context, { camera: true });
  const { page } = b;
  if (!requireFrame(b)) return;
  let s = await st(page);
  judge('at the plain address the game opens on Today by itself', s.astra.page === 'Today' && s.card === 'menu', `no flag asked for Today (${b.address.replace(/^https?:\/\/[^/]+/, '')}): Astra's page "${s.astra.page}", card "${s.card}"`);
  note('the body at the start', `${JSON.stringify(s.body)}; the camera asked for ${s.camAsked} time(s) so far; Astra's way of playing: ${s.prefs ? s.prefs.input : '?'} (0 full body, 1 seated, 2 keyboard)`);
  await still(page, 'today-plain-address');
  // ask for the body: "How you play", then the full-body choice
  await F(page).getByRole('button', { name: /How you play/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(900);
  result.howYouPlay = await controls(page);
  const full = F(page).getByRole('radio', { name: /^Full body/i }).first(), fullB = F(page).getByRole('button', { name: /^Full body/i }).first();
  const pick = (await full.count()) ? full : (await fullB.count()) ? fullB : null;
  if (!pick) cannot('the body is asked for, the camera refused, and the game knows it', `"How you play" shows no "Full body" choice by that name (it shows: ${result.howYouPlay.slice(0, 14).join(' · ').slice(0, 500)})`);
  else {
    await pick.click({ timeout: 8000 }); await page.waitForTimeout(5000);
    s = await st(page);
    const said = await words(page);
    await still(page, 'camera-refused');
    if (s.camAsked === 0) cannot('the body is asked for, the camera refused, and the game knows it', `choosing "Full body" did not ask the browser for the camera at all (0 requests): the refusal did not arise here; the body: ${JSON.stringify(s.body)}`);
    // (the body layer says source "camera", phase "denied" of a camera that was asked for and refused: that IS the game
    // knowing it was refused. The lab's first version asked for source "none" and failed a correct build for it.)
    else judge('the body is asked for, the camera refused, and the game knows it', !!s.body && (s.body.phase === 'denied' || s.body.source === 'none') && !['ready', 'live', 'calibrating', 'standing'].includes(String(s.body.phase)), `the browser was asked for the camera ${s.camAsked} time(s) and refused each; the body layer says source "${s.body ? s.body.source : '?'}", phase "${s.body ? s.body.phase : '?'}"`);
    const outside = await wordsOutside(page);
    const about = (text) => (text.match(/[^.!?/]*\b(camera|permission|allow|blocked|denied|keyboard)\b[^.!?/]*[.!?]?/gi) || []).map((x) => x.trim()).slice(0, 4);
    const told = about(said), toldOutside = about(outside);
    note('what the player is told after the refusal (reported: whether it is enough is a person\'s to say)', `in Astra's frame: ${told.length ? told.join(' / ').slice(0, 300) : `no sentence about the camera or the keyboard (it reads: ${said.slice(0, 200)})`} · outside the frame: ${toldOutside.length ? toldOutside.join(' / ').slice(0, 200) : 'nothing about the camera'}`);
    note('what the page shows outside the frame after the refusal (reported)', outside || 'nothing');
    note('Astra\'s way of playing after the refusal (reported: 0 full body, 1 seated, 2 keyboard)', `${s.prefs ? s.prefs.input : '?'}${s.prefs && s.prefs.input !== 2 ? ': the interface shows a way of playing that needs the camera it was refused' : ''}`);
  }
  // and the game is still played by the keyboard
  const backB = F(page).getByRole('button', { name: 'Back', exact: true }).first();
  if (await backB.count()) { await backB.click({ timeout: 8000 }); await page.waitForTimeout(700); }
  if ((await st(page)).astra.page !== 'Today') { await page.evaluate(() => window.__GLASS.today()).catch(() => {}); await page.waitForTimeout(600); }
  const L = await launchOuting(page).catch((e) => ({ held: false, label: '', s: null, why: String(e.message || e).split('\n')[0] }));
  if (!L.held) { judge('refused the camera, the game is still played by the keyboard', false, `the outing could not be launched from Today after the refusal${L.why ? ` (${L.why})` : L.s ? `: page "${L.s.astra.page}", card "${L.s.card}"` : ''}`); return; }
  await page.waitForTimeout(1500);
  const k0 = (await st(page)).kicks; await page.keyboard.press('Space'); await page.waitForTimeout(700); s = await st(page);
  judge('refused the camera, the game is still played by the keyboard', s.kicks - k0 === 1 && s.astra.page === 'Play', `"${L.label}" launched; one Space: ${s.kicks - k0} kick(s); page "${s.astra.page}"; the body: ${JSON.stringify(s.body)}`);
  thrown(s);
}

async function partReturning(context) {
  const OLD = { v: 1, weeks: {}, totals: { sessions: 3, playSec: 900, activeSec: 600, distanceM: {}, kicks: 240, strokes: 0, steps: 0, flaps: 0, breaches: 4 }, records: { breachM: 1.4, breachGameM: 1.4, topSpeed: {}, passages: {}, longestActiveSec: 300 }, places: {}, feelings: [],
    sections: { sound: { master: 0.4, music: 0.6, effects: 1, quieter: false, pteranodonVoice: false, voiceOn: false, voice: 0.8 }, ui: { theme: 'auto', size: 'standard', liquid: true, seenNotice: true, toldFraming: false, glass: 'original' } } };
  await context.addInitScript((doc) => { try { const k = 'bodyarcade.tidewater.progress.v1'; if (!localStorage.getItem(k) && !localStorage.getItem('bodyarcade.tidewater.progress.v2')) localStorage.setItem(k, JSON.stringify(doc)); } catch (e) { /* no storage */ } }, OLD);
  result.preload = 'an older save is in the browser\'s storage before the game loads: three sessions, fifteen minutes of play, 240 kicks, a best leap of 1.4 m, the Original glass style, the master at 0.4 and music at 0.6, narration off with its level at 0.8';
  const b = await boot(context, { audio: true, save: true }); const { page } = b;
  if (!requireFrame(b)) return;
  /** every value the older save held, still there and the same? (totals and records may only grow) */
  const kept = (now) => {
    const lost = [];
    if (!now || now.unreadable) return ['the saved document is unreadable or gone'];
    for (const [k, v] of Object.entries(OLD.sections.sound)) if (JSON.stringify((now.sections.sound || {})[k]) !== JSON.stringify(v)) lost.push(`sound.${k}: ${JSON.stringify(v)} → ${JSON.stringify((now.sections.sound || {})[k])}`);
    for (const [k, v] of Object.entries(OLD.sections.ui)) if (JSON.stringify((now.sections.ui || {})[k]) !== JSON.stringify(v)) lost.push(`ui.${k}: ${JSON.stringify(v)} → ${JSON.stringify((now.sections.ui || {})[k])}`);
    for (const k of ['sessions', 'playSec', 'activeSec', 'kicks', 'breaches']) if (!now.totals || !(now.totals[k] >= OLD.totals[k])) lost.push(`totals.${k}: ${OLD.totals[k]} → ${now.totals ? now.totals[k] : 'no totals'}`);
    for (const k of ['breachM', 'longestActiveSec']) if (!now.records || !(now.records[k] >= OLD.records[k])) lost.push(`records.${k}: ${OLD.records[k]} → ${now.records ? now.records[k] : 'no records'}`);
    return lost;
  };
  let s = await st(page);
  judge('their own glass style, levels and narration choice are what the game shows', s.glass === 'original' && !!s.prefs && s.prefs.glass === 0 && s.prefs.volume === 40 && s.prefs.music === 60 && s.prefs.narration === false, `the game's glass "${s.glass}", Astra's choice ${s.prefs ? s.prefs.glass : '?'} (0 is Original); Everything ${s.prefs ? s.prefs.volume : '?'}, Music ${s.prefs ? s.prefs.music : '?'}; narration ${s.prefs ? s.prefs.narration : '?'}`);
  let lost = kept(s.saved);
  judge('opening the game lost and rewrote nothing of the older save', lost.length === 0, lost.length ? `CHANGED: ${lost.join('; ').slice(0, 500)}` : `every value it held is there and the same (kept under ${s.saved.key})`);
  await still(page, 'returning-today');
  await F(page).getByRole('button', { name: 'Settings' }).first().click({ timeout: 8000 }); await page.waitForTimeout(700);
  for (const t of ['Look', 'Bay', 'Sound', 'Data']) await tab(page, t).catch(() => {});
  s = await st(page); lost = kept(s.saved);
  judge('opening Settings and each of its pages rewrote nothing', lost.length === 0, lost.length ? `CHANGED: ${lost.join('; ').slice(0, 500)}` : 'every value still the same');
  await press(page, 'Back');
  if ((await st(page)).astra.page !== 'Today') { await page.evaluate(() => window.__GLASS.today()).catch(() => {}); await page.waitForTimeout(600); }
  const L = await launchOuting(page);
  judge('an outing is launched', L.held, `"${L.label}": page "${L.s.astra.page}"`);
  if (!L.held) return;
  for (let i = 0; i < 8; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(1100); }
  await page.keyboard.press('Escape'); await until(page, (x) => x.astra.page === 'Paused', 5000);
  await F(page).getByRole('button', { name: /Finish session/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(600);
  await press(page, 'Finish', { wait: 1500 });
  await until(page, (x) => x.card === 'ending' || (!!x.astra.completed && !x.astra.active), 8000);
  await press(page, 'Done', { wait: 1500 });
  s = await st(page); lost = kept(s.saved);
  judge('an outing played and finished only adds to the save', lost.length === 0 && !!s.saved && !!s.saved.totals && s.saved.totals.playSec > OLD.totals.playSec, lost.length ? `LOST: ${lost.join('; ').slice(0, 500)}` : `totals now: ${s.saved.totals.sessions} sessions (3 before), ${Math.round(s.saved.totals.playSec)} s of play (900 before), ${s.saved.totals.kicks} kicks (240 before)`);
  judge('their narration Off was respected through the visit', !!s.voice && s.voice.on === false && s.voice.said === 0, s.voice ? `narration ${s.voice.on ? 'ON' : 'off'} by the engine's own word, ${s.voice.said} line(s) begun` : 'the engine\'s state has no voice part to read');
  thrown(s);
}

async function partSlow(context) {
  const RATE = 4;
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  const L = await launchOuting(page);
  judge('the outing is launched by Today\'s own button', L.held, `"${L.label}": page "${L.s.astra.page}", card "${L.s.card}"`);
  if (!L.held) return;
  await page.waitForTimeout(1500);
  const before = await fpsOf(page, 4000);
  let cdp = null;
  try { cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: RATE }); } catch (e) { cannot('the processor is slowed', `the browser's throttle could not be set (${String(e.message || e).slice(0, 120)})`); return; }
  await page.waitForTimeout(1500);
  const after = await fpsOf(page, 5000);
  result.slow = { rate: RATE, fpsBefore: before, fpsSlowed: after };
  note('frames a second (reported, never judged: this is a browser\'s throttle on a shared machine, not a slow machine)', `${before} before, ${after} with the processor ${RATE} times slower`);
  const a = await st(page), w0 = Date.now(); let got = 0;
  for (let i = 0; i < 5; i++) { const k = (await st(page)).kicks; await page.keyboard.press('Space'); await page.waitForTimeout(1300); got += (await st(page)).kicks - k === 1 ? 1 : 0; }
  const z = await st(page), wall = (Date.now() - w0) / 1000;
  judge('slowed, one key is still one kick, five times of five', got === 5 && z.kicks - a.kicks === 5, `five Space presses 1.3 s apart: ${z.kicks - a.kicks} kicks counted, ${got} of 5 presses counted exactly once`);
  note('the session\'s clock against the wall clock, slowed (reported)', `${(z.playSec - a.playSec).toFixed(1)} s of play in ${wall.toFixed(1)} s`);
  await page.keyboard.press('Escape');
  const P = await until(page, (x) => x.astra.page === 'Paused' && x.card === 'menu', 10000);
  const p0 = await st(page); await page.waitForTimeout(2500); const p1 = await st(page);
  judge('slowed, Escape still pauses and the bay is held', P.held && p1.pauses === true && p1.playSec - p0.playSec <= 0.1, `page "${P.s.astra.page}" ${P.took.toFixed(1)} s after the key; the play clock ${p0.playSec} → ${p1.playSec} s`);
  await still(page, 'slowed-paused');
  await resume(page);
  const R = await until(page, (x) => x.astra.page === 'Play' && x.card === 'none', 10000);
  await page.waitForTimeout(800);
  const k0 = (await st(page)).kicks; await page.keyboard.press('Space'); await page.waitForTimeout(1300);
  const k1 = (await st(page)).kicks;
  judge('slowed, Resume lets it go and the keys are the game\'s again', R.held && k1 - k0 === 1, `page "${R.s.astra.page}" ${R.took.toFixed(1)} s after the press; one Space: ${k1 - k0} kick(s)`);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 }).catch(() => {});
  thrown(await st(page));
}

// ---------------------------------------------------------------- run
let code = 6;
try {
  // is the game served the game that was meant? (the same check play.mjs makes, when the runner gives a manifest)
  if (process.env.PLAYTEST_SOURCE_MANIFEST && !process.argv.includes('--allow-unverified')) {
    const manifest = JSON.parse(readFileSync(process.env.PLAYTEST_SOURCE_MANIFEST, 'utf8'));
    const served = await verifyServed({ url, manifest }).catch((e) => ({ url, verified: false, checked: 0, asked: 0, different: [], differentCount: 0, unreadable: [String(e.message || e)], unreadableCount: 1 }));
    result.served = served;
    if (!served.verified) process.exit(finish({ class: 'environment', outcome: `not played: the served build is not the meant build (${servedLine(served)})` }));
  }
  const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, headless: !HEADED, label: `lab-frame ${part}${HEADED ? ' (a browser with a window)' : ''}` });
  try {
    try { await ({ today: partToday, keys: partKeys, glass: partGlass, sound: partSound, release: partRelease, lock: partLock, roster: partRoster, aloft: partAloft, look: partLook, providers: partProviders, expire: partExpire, interrupt: partInterrupt, denied: partDenied, returning: partReturning, slow: partSlow })[part](context); }
    catch (e) {
      // what the frame was showing when the part stopped, and a picture of it
      for (const p of context.pages()) { if (await p.locator('.ba-astra iframe').count().catch(() => 0)) { result.controlsWhenStopped = await controls(p); await still(p, 'stopped'); break; } }
      throw e;
    }
    code = finish();
  } finally { await browser.close().catch(() => {}); }
} catch (e) {
  const msg = String(e && e.stack ? e.stack : e).slice(0, 900);
  console.error(`lab-frame: ${msg}`);
  // a step that could not be taken (a control that was not there to press) is a failure of the part once checks of the
  // frame were being made; before that the script itself broke
  if (!existsSync(resolve(dir, 'result.json'))) {
    const made = checks.some((c) => c.judged && c.ok !== null);
    if (made) { judge('the part was played to its end', false, `it stopped at: ${msg.split('\n')[0]}`); code = finish({ stopped: msg }); }
    else code = finish({ class: 'harness', outcome: `the script broke before any check: ${msg.split('\n')[0]}`, stopped: msg });
  }
}
process.exit(code);
