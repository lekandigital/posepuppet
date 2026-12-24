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
//
//   today      the opening a player with a camera gets (?today=1): the start screen pressed, Astra's Today up with the
//              bay held; the outing launched by its own button; one real Space is one kick; Pause holds the clock and
//              Resume lets it go; Finish, the results, Done, Today again
//   keys       no key pressed in a menu reaches the game: Space, D, C and W held for two seconds on Today, on Paused
//              and on Settings (kicks, the dolphin's bank, the session's clock); and the game has its keys back after
//   glass      the four glass styles through Settings · Look, each by its own radio: the radio checked, Astra's own
//              choice, the game's state, the saved document, `ui:glass` on the bus, and the picture really changing
//              (two pictures of the glass AWAY from the style's own radio compared, against the same style compared
//              with itself); then a style that is NOT the default is left chosen, the page loaded again, and the style
//              must come back
//   sound      the game's sound really on: the play display's Sound control pressed (not M) silences the arcade
//              engine's master and gives it back; M does the same; Pause holds the world bus and not the master;
//              Settings · Sound's own switch. Narration is saved Off for this run and must stay silent
//   release    a seaplane chosen from Astra's roster and launched; a press on the open water takes the pointer; the
//              first Escape gives it back without pausing; the second pauses
//   roster     the Pteranodon and the butterfly offered by name in Astra's roster; the Pteranodon chosen and launched:
//              who the player then is, which model files the page was given, and that no passage clock is put on it
//   providers  which owners' systems are really in this build: Astra's own list of what it could not find, the state
//              blocks, the registries, and the module files the page was given. A required provider that is missing
//              is a FAILURE, never a note
//   expire     a session left to run out: a Dip launched and swum by the keyboard (a kick every second or so) with
//              nobody pressing Finish; the game must end the outing itself, show its results, and after Done a new
//              outing must launch from zero
//   interrupt  a session interrupted: the window loses the focus for three seconds with a key held (another tab is
//              brought to the front); then the tab is closed in the middle of the outing and the game opened again in
//              the same profile: Today, no outing under way, the save readable, and a new outing launches and takes a key
//
// The result is `<folder>/result.json`: `ok` true or false and a `verdict` only when every check could be judged; a
// check that could not be judged on this machine leaves the result `inconclusive` (never a pass); a build whose
// default interface is not Astra's frame FAILS every part (the default interface is what is being accepted: `?ui=port`
// or a legacy interface never makes this pass). Pictures taken on the way are in `<folder>/stills/`.
// Exit status: 0 pass · 1 fail · 4 inconclusive or not in this build · 5 not the meant build · 6 the script broke.
//
// What it cannot say: whether the glass looks right, whether the sound is pleasant, whether any of it is comfortable.
// Those are a person's; the stills are for that person.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { hostname } from 'node:os';
import { launch } from '../lib/browser.mjs';
import { mirrorWanted, installMirror, mirrorFresh } from '../lib/mirror.mjs';
import { verifyServed, servedLine } from '../lib/served.mjs';

const PARTS = ['today', 'keys', 'glass', 'sound', 'release', 'roster', 'providers', 'expire', 'interrupt'];
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [part, dir, url] = pos;
if (!PARTS.includes(part) || !dir || !url) { console.error(`usage: lab-frame.mjs <${PARTS.join('|')}> <new folder> <url> [--flags=<query>] [--need=<state blocks>]`); process.exit(2); }
if (existsSync(resolve(dir, 'result.json')) || (existsSync(dir) && readdirSync(dir).length)) { console.error(`lab-frame: ${dir} is not empty. A record is never written over: name a new folder.`); process.exit(2); }
mkdirSync(resolve(dir, 'stills'), { recursive: true });
const FLAGS = opt('flags', '');
const NEED = opt('need', '').split(',').filter(Boolean);
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());
const MIRROR = mirrorWanted();
/** the fewest judged checks a part can honestly end with */
const MIN = { today: 9, keys: 7, glass: 10, sound: 9, release: 4, roster: 4, providers: 2, expire: 5, interrupt: 6 };

// ---------------------------------------------------------------- the record
const checks = [], pageErrors = [], consoleErrors = [], requests = { audio: [], models: [], modules: [], failed: [] };
const judge = (name, ok, text) => { checks.push({ name, judged: true, ok: !!ok, text: String(text ?? '') }); console.log(`  ${ok ? 'yes ' : 'NO  '} ${name}: ${text ?? ''}`); return !!ok; };
const note = (name, text) => { checks.push({ name, judged: false, ok: null, text: String(text ?? '') }); console.log(`  note ${name}: ${text ?? ''}`); };
/** a check that could not be made here: the result is then inconclusive, never a pass */
const cannot = (name, text) => { checks.push({ name, judged: true, ok: null, text: String(text ?? '') }); console.log(`  ?    ${name}: ${text ?? ''}`); };
const result = { lab: 'lab-frame', part, url, flags: FLAGS || null, at: new Date().toISOString(), where, route: null, interface: null, served: null, checks, stills: [] };
let stillN = 0;
function finish(extra = {}) {
  Object.assign(result, extra);
  result.pageErrors = pageErrors.slice(0, 12); result.consoleErrors = consoleErrors.slice(0, 12);
  result.requests = { audio: requests.audio.slice(0, 400), models: requests.models.slice(0, 200), modules: requests.modules.slice(0, 200), failed: requests.failed.slice(0, 60) };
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
async function boot(context, { audio = false, save = false, today = true, query = '' } = {}) {
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) consoleErrors.push(m.text().slice(0, 300)); });
  page.on('response', (res) => {
    const u = res.url().replace(/^https?:\/\/[^/]+/, '').split('?')[0], s = res.status();
    if (/^\/audio\//.test(u)) requests.audio.push(`${s} ${u}`);
    else if (/^\/models\//.test(u)) requests.models.push(`${s} ${u}`);
    else if (/\/src\/arcade\/.*module\.ts$/.test(u)) requests.modules.push(`${s} ${u}`);
    if (s >= 400 && !/favicon/.test(u) && requests.failed.length < 60) requests.failed.push(`${s} ${u}`);
  });
  const q = [audio ? '' : 'noAudio', 'noCamera', save ? '' : 'noSave', today ? 'today=1' : '', query, FLAGS].filter(Boolean).join('&');
  const address = `${url.replace(/\/$/, '')}/?${q}`;
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  // the engine's own start screen, pressed as a player presses it
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  let startBy = 'no start screen was shown';
  if (await page.locator('.tw-start').count()) {
    try { await page.locator('.tw-start').click({ timeout: 8000 }); startBy = 'a real press on the start screen'; }
    catch (e) {
      // (why the browser did not take a real press is kept: an element lying over the start screen is a finding)
      const why = String(e && e.message ? e.message : e).split('\n').map((l) => l.trim()).filter((l) => /intercepts|not visible|not stable|outside of the viewport|detached|disabled/.test(l)).slice(0, 3).join(' · ').slice(0, 300);
      await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
      startBy = `a SCRIPTED click on the start screen (the real press was not taken${why ? `: ${why}` : ''})`;
    }
  }
  // which interface came up by itself
  await page.waitForFunction('!!window.__GLASS && window.__GLASS.mode === "astra" && !!window.__GLASS.astra && window.__GLASS.astra.isShown', null, { timeout: 60000 }).catch(() => {});
  const iface = await page.evaluate(() => ({ layer: !!window.__GLASS, mode: window.__GLASS ? window.__GLASS.mode ?? null : null, shown: !!(window.__GLASS && window.__GLASS.astra && window.__GLASS.astra.isShown), frame: !!document.querySelector('.ba-astra iframe') }));
  await page.waitForTimeout(1200);
  // everything on the bus from here on, kept in the page (small: type, time, and the data cut short)
  await page.evaluate(() => {
    window.__LAB_BUS = [];
    const cut = (d) => { try { return JSON.parse(JSON.stringify(d, (k, v) => (typeof v === 'string' && v.length > 60 ? v.slice(0, 60) : v))); } catch (e) { return null; } };
    try { window.__ARCADE.kernel.bus.onAny((e) => { if (window.__LAB_BUS.length < 6000) window.__LAB_BUS.push({ type: e.type, ms: Math.round(e.ms), d: cut(e.data) }); }); } catch (e) { window.__LAB_BUS_ERROR = String(e && e.message); }
  }).catch(() => {});
  return { page, address, startBy, iface };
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
  for (const k of ['bodyarcade.tidewater.progress.v2', 'bodyarcade.tidewater.progress.v1']) { const v = localStorage.getItem(k); if (v) { try { saved = { key: k, sections: JSON.parse(v).sections || {} }; } catch (e) { saved = { key: k, unreadable: true, sections: {} }; } break; } }
  let who = null; try { who = G.providers.who().id; } catch (e) { /* no interface layer */ }
  const ui = A.ui || {}, a = ui.astra || null;
  return { mode: G ? G.mode ?? null : null, card: ui.card ?? null, glass: ui.glass ?? null,
    astra: a ? { page: a.page, active: a.active ?? null, completed: a.completed ?? null, missing: a.missing ?? [], errors: a.errors ?? [], mounted: a.mounted, shown: a.shown, remounts: a.remounts, notice: a.notice ?? null } : { page: null, active: null, completed: null, missing: [], errors: [], notice: null },
    playSec: A.session && typeof A.session.playSec === 'number' ? +A.session.playSec.toFixed(3) : null, pauses,
    kicks: d.kickCount, rollDeg: +(Math.abs(d.roll || 0) * 180 / Math.PI).toFixed(1), x: d.x, z: d.z, yaw: d.yaw, sea: d.time, phase: d.phase, who, playerMode: A.mode ?? null,
    craft: A.craft ? { id: A.craft.id, status: A.craft.status ?? null } : null,
    host: !!host, muted: host ? !!host.muted : null, hostCtx: host && host.ctx ? host.ctx.state : null, engine: !!drv, ctx: core && core.ctx ? core.ctx.state : null,
    master: core ? g(core.master) : null, world: core && core.bus ? g(core.bus.world) : null, music: core && core.bus ? g(core.bus.music) : null,
    voice: as && as.voice ? { on: as.voice.on, said: as.voice.said, missed: as.voice.missed, speaking: !!as.voice.speaking } : null,
    prefs: snap ? snap.preferences : null, remaining: snap ? snap.remaining ?? null : null, elapsed: snap && snap.session ? snap.session.elapsed ?? null : null, verb: A.verb ? { diving: !!A.verb.diving, kicks: A.verb.kicks ?? null, leaps: A.verb.leaps ?? null } : null, saved, lock: !!document.pointerLockElement, lockOn: document.pointerLockElement ? document.pointerLockElement.tagName.toLowerCase() : null,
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
/** is the interface the default one? Every part begins here; a build that needs another interface to pass has not passed */
function requireFrame(b) {
  result.route = `${b.address.replace(/^https?:\/\/[^/]+/, '')} · ${b.startBy}`;
  result.interface = b.iface;
  if (!b.iface.layer) { result.class = 'unavailable'; result.outcome = 'this build has no interface layer (07 Glass): there is no frame to reach'; return false; }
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
const thrown = (s) => judge('nothing was thrown, in the page or in Astra\'s frame', s.astra.errors.length === 0 && pageErrors.length === 0, `Astra's frame: ${s.astra.errors.join(' | ').slice(0, 300) || 'none'}; the page: ${pageErrors.join(' | ').slice(0, 300) || 'none'}`);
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
  await F(page).getByRole('button', { name: 'Pause', exact: true }).first().click({ timeout: 8000 });
  const P = await until(page, (x) => x.astra.page === 'Paused' && x.card === 'menu', 5000);
  const p0 = await st(page); await page.waitForTimeout(2000); const p1 = await st(page);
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
  note('what Astra says this build lacks', s.astra.missing.length ? s.astra.missing.join(' | ') : 'nothing');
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
  if ((await st(page)).astra.page !== 'Today') { note('Today', 'the keys moved Astra off Today: the rest is played from where it is'); }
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
  if (MIRROR) { result.mirror = await page.evaluate(installMirror, { fps: 12 }).catch((e) => ({ error: String(e.message || e) })); await page.evaluate(() => window.__GLASS.astra.remount(document.querySelector('#fly-mirror'))).catch(() => {}); await page.waitForTimeout(1500); }
  await F(page).getByRole('button', { name: 'Settings' }).first().click({ timeout: 8000 }); await page.waitForTimeout(700);
  await tab(page, 'Look');
  const group = F(page).getByRole('radiogroup', { name: 'Glass style' });
  const radios = (await group.getByRole('radio').count().catch(() => 0));
  judge('Settings · Look has the four styles, each a radio of its own', await group.count() === 1 && radios === 4, `${radios} radios: ${(await group.getByRole('radio').allInnerTexts().catch(() => [])).map((x) => x.trim()).join(', ')}`);
  if (radios !== 4) return;
  // where the glass is looked at: the strip of the page ABOVE the style's own controls (its heading, the tabs), and what
  // is below them. Never the radios themselves, whose own mark moves with the choice whatever is drawn
  const gb = await group.boundingBox(), ob = await F(page).locator('.options').first().boundingBox().catch(() => null), vp = page.viewportSize();
  const clips = [];
  if (ob && gb) {
    const above = { x: Math.max(0, Math.floor(ob.x)), y: Math.max(0, Math.floor(ob.y - 150)), width: Math.floor(ob.width), height: Math.min(146, Math.floor(ob.y) - 2) };
    const below = { x: Math.max(0, Math.floor(ob.x)), y: Math.ceil(gb.y + gb.height + 12), width: Math.floor(ob.width), height: Math.floor(Math.min(vp.height, ob.y + ob.height) - (gb.y + gb.height + 12)) };
    for (const c of [above, below]) if (c.width > 40 && c.height > 30 && c.y + c.height <= vp.height) clips.push(c);
  }
  result.lookedAt = clips.length ? clips : 'the whole picture (the page\'s parts could not be measured): the radios\' own mark is in it';
  const shot = async () => { if (MIRROR) { await page.evaluate(mirrorFresh).catch(() => -1); await page.waitForTimeout(150); } return clips.length ? Promise.all(clips.map((clip) => page.screenshot({ type: 'png', clip }))) : [await page.screenshot({ type: 'png' })]; };
  const most = async (A, B) => { let out = { diff: 0, light: 0 }; for (let i = 0; i < A.length; i++) { const d = await differ(context, A[i], B[i]); if (d.diff >= out.diff) out = d; } return out; };
  const marker = () => page.evaluate(() => {
    const d = document.querySelector('.ba-astra iframe').contentDocument, pick = (e) => (e ? Object.fromEntries([...e.attributes].filter((a) => /^data-|^class$/.test(a.name)).map((a) => [a.name, a.value.slice(0, 80)])) : null);
    const cv = [...d.querySelectorAll('canvas')].map((c) => { let lost = null, kind = null; for (const k of ['webgl2', 'webgl', '2d']) { try { const g = c.getContext(k); if (g) { kind = k; lost = typeof g.isContextLost === 'function' ? g.isContextLost() : false; break; } } catch (e) { /* another kind of context */ } } return { w: c.width, h: c.height, kind, lost }; });
    const h = document.documentElement;
    return { html: pick(d.documentElement), body: pick(d.body), root: pick(d.body.firstElementChild), canvases: cv, page: { glass: h.getAttribute('data-ba-glass'), draw: h.getAttribute('data-ba-glass-draw'), ui: h.getAttribute('data-ba-ui') } };
  });
  const ORDER = [1, 2, 0, 3, 2]; // astra, enhanced, original, Astra Reference, and Enhanced to end on (NOT the default: the reload below must bring it back)
  const seen = []; let prev = await shot();
  for (const i of ORDER) {
    const n0 = (await bus(page, /^ui:glass$/)).length;
    await group.getByRole('radio', { name: RADIO[i], exact: true }).click({ timeout: 8000 });
    await page.waitForTimeout(1400);
    const pic = await shot(); await page.waitForTimeout(500); const again = await shot();
    s = await st(page);
    const checked = await group.getByRole('radio', { name: RADIO[i], exact: true }).getAttribute('aria-checked');
    const ev = (await bus(page, /^ui:glass$/)).slice(n0), mk = await marker();
    const change = await most(prev, pic), noise = await most(pic, again);
    seen.push({ style: NAMES[i], checked, prefs: s.prefs ? s.prefs.glass : null, state: s.glass, saved: s.saved && s.saved.sections.ui ? s.saved.sections.ui.glass ?? null : null, bus: ev.map((e) => (e.d ? e.d.style : null)), change: change.diff, noise: noise.diff, light: change.light, marker: mk });
    const whole = await page.screenshot({ type: 'jpeg', quality: 88 }); const file = `${String(++stillN).padStart(2, '0')}-glass-${NAMES[i]}.jpg`;
    writeFileSync(join(resolve(dir, 'stills'), file), whole); result.stills.push(file);
    prev = again;
  }
  result.styles = seen;
  for (const [n, x] of seen.entries()) {
    const tag = `${x.style}${seen.findIndex((y) => y.style === x.style) !== n ? ' (again)' : ''}`;
    judge(`${tag}: chosen by its own radio, and the game and the save agree`, x.checked === 'true' && x.prefs === NAMES.indexOf(x.style) && x.state === x.style && x.saved === x.style && x.bus.includes(x.style),
      `radio checked: ${x.checked}; Astra's choice ${x.prefs}; the game's state "${x.state}"; saved "${x.saved}"; ui:glass on the bus: ${x.bus.join(', ') || 'none'}`);
    const alive = x.marker.canvases.length > 0 && x.marker.canvases.every((c) => c.lost !== true);
    const drawn = `${tag}: really drawn (the picture of the glass changed)`;
    // the picture: against the style before it, and against itself half a second later (the water moves under the glass)
    if (!clips.length) cannot(drawn, 'the parts of the page could not be measured, so the glass could not be looked at apart from the radios\' own mark');
    else if (x.light < 2) cannot(drawn, `the picture of the frame is black on this machine (mean light ${x.light} of 255): a change of style cannot be seen here`);
    else if (x.change > 2 * x.noise + 0.4) judge(drawn, alive, `away from the style's own controls the picture differs from the style before it by ${x.change} of 255 a colour, and from itself half a second later by ${x.noise}; Astra's ${x.marker.canvases.length} canvases ${alive ? 'alive' : 'NOT all alive'} (${x.marker.canvases.map((c) => `${c.kind ?? '?'}${c.lost ? ' LOST' : ''}`).join(', ')})`);
    else if (x.noise > 1.5) cannot(drawn, `the picture differs from the style before it by ${x.change} and from itself by ${x.noise}: the water under the glass moves too much on this machine to tell a change of style from it`);
    else judge(drawn, false, `away from the style's own controls the picture differs from the style before it by only ${x.change} of 255 a colour (from itself half a second later: ${x.noise}): choosing the style changed the state and NOT what is drawn`);
  }
  judge('all four styles were reached', NAMES.every((k) => seen.some((x) => x.style === k && x.state === k)), `reached: ${[...new Set(seen.map((x) => x.state))].join(', ')}`);
  note('the page\'s and the frame\'s own marks under each style (reported)', seen.map((x) => `${x.style}: page ${JSON.stringify(x.marker.page)}, frame root ${JSON.stringify(x.marker.root)}`).join(' · ').slice(0, 900));
  // change and reload: Enhanced is chosen and is not the default; the same profile loads the game again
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
  // the play display's own Sound control, pressed
  const tap = async (want, act) => { await act(); return until(page, (x) => x.muted === want && (want ? x.master <= 0.01 : Math.abs(x.master - base.master) <= 0.05), 1500); };
  const ctl = () => F(page).getByRole('button', { name: /^Sound (on|off)$/ }).first();
  const label0 = (await ctl().innerText().catch(() => '')).trim();
  let T = await tap(true, () => ctl().click({ timeout: 8000 }));
  const label1 = (await ctl().innerText().catch(() => '')).trim();
  judge('the Sound control mutes (a press, not the M key)', T.held, `it read "${label0}", was pressed, and reads "${label1}": host ${T.s.muted ? 'MUTED' : 'not muted'}, the arcade engine's master ${base.master} → ${T.s.master} in ${T.took.toFixed(1)} s`);
  await still(page, 'muted');
  T = await tap(false, () => ctl().click({ timeout: 8000 }));
  judge('pressed again it gives the sound back', T.held, `host ${T.s.muted ? 'MUTED' : 'not muted'}, master back to ${T.s.master} (it was ${base.master}); it reads "${(await ctl().innerText().catch(() => '')).trim()}"`);
  // the M key
  T = await tap(true, () => page.keyboard.press('m'));
  judge('M mutes, once', T.held, `host ${T.s.muted ? 'MUTED' : 'not muted'} (a key heard twice would leave it unmuted), master ${T.s.master}`);
  T = await tap(false, () => page.keyboard.press('m'));
  judge('M again gives it back', T.held, `host ${T.s.muted ? 'MUTED' : 'not muted'}, master ${T.s.master}`);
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
    judge('Settings · Sound\'s switch mutes', T.held, `host ${T.s.muted ? 'MUTED' : 'not muted'}, master ${T.s.master}`);
    T = await tap(false, () => sw.click({ timeout: 8000 }));
    judge('and gives it back', T.held, `host ${T.s.muted ? 'MUTED' : 'not muted'}, master ${T.s.master}`);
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

async function partRelease(context) {
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  const C = await choose(page, /M\.?\s?33/);
  judge('a seaplane is offered in Astra\'s roster', !!C.want, `offered: ${C.options.join(' | ')}`);
  if (!C.want) return;
  const L = await launchOuting(page);
  judge('launched as the seaplane', L.held && L.s.who !== 'dolphin', `"${L.label}": page "${L.s.astra.page}"; the player is "${L.s.who}", the craft ${JSON.stringify(L.s.craft)}`);
  if (!L.held) return;
  await page.waitForTimeout(2500);
  let s = await st(page);
  note('mouse aim', `Astra's preference: ${s.prefs ? s.prefs.aim : '?'}`);
  await still(page, 'aboard');
  const box = page.viewportSize();
  await page.mouse.click(Math.round(box.width * 0.5), Math.round(box.height * 0.36));
  const K = await until(page, (x) => x.lock, 2500);
  if (!K.held) { cannot('a press on the open water takes the pointer', `no pointer lock two and a half seconds after a real press at the middle of the water (Astra's notice "${K.s.astra.notice}"): either this browser grants no pointer lock here, or the press was not taken; the two cannot be told apart on this machine`); return; }
  judge('a press on the open water takes the pointer', K.s.lockOn === 'canvas' && K.s.astra.page === 'Play', `the pointer is locked to the ${K.s.lockOn} ${K.took.toFixed(1)} s after the press; page "${K.s.astra.page}"`);
  await page.keyboard.press('Escape');
  const E1 = await until(page, (x) => !x.lock, 2500);
  await page.waitForTimeout(600); s = await st(page);
  judge('the first Escape gives the pointer back and does not pause', E1.held && s.astra.page === 'Play' && s.card === 'none', `pointer ${s.lock ? 'STILL LOCKED' : 'free'}; page "${s.astra.page}", card "${s.card}", notice "${s.astra.notice}"`);
  await still(page, 'released');
  await page.keyboard.press('Escape');
  const E2 = await until(page, (x) => x.astra.page === 'Paused' && x.card === 'menu', 3000);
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
  const t0 = Date.now(); let running = 0, lines = 0, last = L.s;
  while (Date.now() - t0 < 20000) { await page.waitForTimeout(500); last = await st(page); if (last.passage) running++; if (last.voice) lines = Math.max(lines, last.voice.said); }
  await still(page, 'as-the-pteranodon');
  const pb = await bus(page, /^passage:/), ob = await bus(page, /^(outing|event):/);
  const models = requests.models.filter((m) => /ptera/i.test(m)), bad = requests.models.filter((m) => /^[45]/.test(m));
  judge('its model is the one the page was given', models.some((m) => m.startsWith('200')) && !bad.length, `asked for: ${models.join(', ') || 'no file with its name'}${bad.length ? ` · refused: ${bad.join(', ')}` : ''}`);
  judge('no passage clock is put on a flying animal', pb.length === 0 && running === 0, `passage messages on the bus in twenty seconds: ${pb.map((e) => e.type).join(', ') || 'none'}; a passage was running at ${running} of 40 looks`);
  note('what the director did with a launch as an animal (reported, not judged: what a launch from Today begins is 02\'s and 07\'s to say)', `outing and event messages: ${[...new Set(ob.map((e) => e.type))].join(', ') || 'none'}; the current: ${JSON.stringify(last.current)}; lines of narration begun: ${lines}`);
  thrown(last);
}

async function partProviders(context) {
  const b = await boot(context); const { page } = b;
  if (!requireFrame(b)) return;
  const s = await st(page);
  const reg = await page.evaluate(() => { const k = window.__ARCADE.kernel, out = {}; for (const name of Object.keys(k.registry || {})) { const r = k.registry[name]; try { const list = r && typeof r.list === 'function' ? r.list() : null; out[name] = Array.isArray(list) ? list.map((x) => (x && (x.id || x.name || x.kind)) || typeof x).slice(0, 120) : r && typeof r.names === 'function' ? r.names() : null; } catch (e) { out[name] = `unreadable: ${String(e && e.message).slice(0, 60)}`; } } return out; }).catch((e) => ({ error: String(e.message || e) }));
  result.providers = { missing: s.astra.missing, blocks: s.blocks, registries: reg, moduleFilesServed: requests.modules };
  judge('Astra finds every system it reads', s.astra.missing.length === 0, s.astra.missing.length ? `MISSING: ${s.astra.missing.join(' | ')}` : 'its own list of what this build lacks is empty (01 the verb, 02 the current and its book, 18 flight, 08 the bay, 06 sound)');
  const lack = NEED.filter((n) => !s.blocks.includes(n));
  if (NEED.length) judge('every state block the candidate\'s manifest names is there', lack.length === 0, lack.length ? `NOT in this build: ${lack.join(', ')}` : `${NEED.join(', ')}: all present`);
  else note('no list of required state blocks was given (--need=)', 'only Astra\'s own list was judged');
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
  if (ended !== null) judge('the game ends the outing itself when its time has run', true, `the ending came ${ended.toFixed(0)} s after the launch with nobody pressing Finish (Astra's clock reached zero at ${zeroAt === null ? 'no look' : `${zeroAt.toFixed(0)} s`}); card "${last.card}", page "${last.astra.page}", ${last.kicks - L.s.kicks} kicks swum; the ended outing: ${JSON.stringify(last.astra.completed).slice(0, 140)}${odd ? ` · ${odd}` : ''}`);
  else if (zeroAt !== null) judge('the game ends the outing itself when its time has run', false, `Astra's clock reached zero ${zeroAt.toFixed(0)} s after the launch and ${(Number(waited) - zeroAt).toFixed(0)} s later the outing had still not ended (page "${last.astra.page}", card "${last.card}", the current ${JSON.stringify(last.current)})${odd ? ` · ${odd}` : ''}`);
  else cannot('the game ends the outing itself when its time has run', `in ${waited} s neither the ending came nor did Astra's clock reach zero (remaining ${last.remaining}, the current ${JSON.stringify(last.current)}): a keyboard player who only kicks may not be what the director's plan runs out on; that is 02's to say${odd ? ` · ${odd}` : ''}`);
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
  // (1) the window loses the focus for three seconds, with the dive key held when it goes
  const other = await context.newPage(); await other.goto('about:blank');
  await page.bringToFront(); await page.keyboard.down('KeyC'); await page.waitForTimeout(500);
  const held = await st(page);
  await other.bringToFront(); await other.waitForTimeout(3000);
  const away = await page.evaluate(() => ({ visibility: document.visibilityState, focus: document.hasFocus() })).catch(() => ({ visibility: '?', focus: null }));
  await page.bringToFront(); await page.waitForTimeout(300);
  const back = await st(page);
  await page.keyboard.up('KeyC').catch(() => {}); await page.waitForTimeout(1200);
  let z = await st(page);
  await other.close();
  note('what "away" was on this machine', `with another tab in front the game's page was "${away.visibility}" and ${away.focus ? 'still had' : 'did not have'} the focus; the dive was ${held.verb ? (held.verb.diving ? 'held' : 'NOT held') : 'not readable'} when it went`);
  if (away.focus !== false) cannot('the outing survives the window losing the focus', `bringing another tab to the front did not take the focus from the game's page in this browser (focus ${away.focus}, visibility "${away.visibility}"): the case did not arise here`);
  else {
    judge('the outing survives the window losing the focus', !!z.astra.active && JSON.stringify(z.astra.active) === JSON.stringify(a.astra.active) && ['Play', 'Paused'].includes(z.astra.page) && z.who === a.who, `before: page "${a.astra.page}", the play clock ${a.playSec} s; back: page "${z.astra.page}", card "${z.card}", the play clock ${z.playSec} s (${(z.playSec - a.playSec).toFixed(1)} s over about five and a half); the same outing ${JSON.stringify(z.astra.active).slice(0, 100)}`);
    if (back.verb) judge('a key held when the focus went is not left held', back.verb.diving === false, `the dive ${back.verb.diving ? 'was STILL held on coming back, before the key was let go' : 'had been let go by the game when the focus went'}`);
    else cannot('a key held when the focus went is not left held', 'this build has no `verb` state to read (01)');
  }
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
  const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, label: `lab-frame ${part}` });
  try {
    try { await ({ today: partToday, keys: partKeys, glass: partGlass, sound: partSound, release: partRelease, roster: partRoster, providers: partProviders, expire: partExpire, interrupt: partInterrupt })[part](context); }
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
