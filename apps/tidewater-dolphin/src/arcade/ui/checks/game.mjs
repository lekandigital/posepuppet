// game.mjs — the interface in the real game, driven as a player would (07 Glass). Not the gallery:
// Tidewater's engine is running behind every step.
//
//   node apps/tidewater-dolphin/src/arcade/ui/checks/game.mjs --out=<new folder> [--url=http://127.0.0.1:5207]
//
// What it does, each with a line of its own:
//   · boots with nothing chosen: Original Tidewater, no style written to the save, Tidewater's own
//     interface stood down, one place for a prompt
//   · opens the one menu with Esc, goes to Settings, and chooses a Glass Style by pointer and by
//     key: the style changes at once and the sheet, its scroll position, the focus and the game
//     behind it are as they were
//   · switches style many times quickly and looks for errors, a stale or black frame, a held texture
//   · light or dark and the style are independent
//   · both arms raised and held answers a card; lowering them part-way cancels; Esc closes
//   · ?noArcade is the game without any of this
//   · with saving on, in a browser profile of its own: ?glass= for a visit writes nothing; a choice
//     survives a reload; choosing Original again survives a reload
//
// No camera is opened. The first part does not save; the last part saves only to its own profile,
// which exists for this run alone. Pictures and RESULT.json go to --out (never an existing folder).
// (2026-12-22: the interface is now the approved design, checked by approved-game.mjs. This file checks the interface as
// it was before it, which is still in the build: every page it opens is opened with ui=legacy. No assertion was changed.)
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { launch } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/browser.mjs'));
// (on a machine whose headless browser presents no canvas, the harness's mirror paints the engine's picture under the interface)
const { mirrorWanted, installMirror, mirrorFresh } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/mirror.mjs'));
const MIRROR = mirrorWanted();
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5207');
const out = arg('out', '');
if (!out) { console.error('game.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`game.mjs: ${out} exists: give a new folder (nothing is overwritten)`); process.exit(2); }
mkdirSync(out, { recursive: true });

const results = [];
const ok = (name, cond, detail = null) => { results.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null && detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); };
const errors = [];
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot(context, query) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`${url}/?noAudio&noCamera${/noArcade/.test(query || '') ? '' : '&ui=legacy'}${query ? '&' + query : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(600);
  if (MIRROR && !/noArcade/.test(query || '')) { await page.evaluate(installMirror, { fps: 6 }).catch(() => null); await page.evaluate(mirrorFresh).catch(() => -1); }
  return page;
}
const ui = (page) => page.evaluate(() => {
  const h = document.documentElement, G = window.__GLASS;
  const a = document.activeElement;
  return {
    glass: h.getAttribute('data-ba-glass'), drawn: h.getAttribute('data-ba-glass-draw'), theme: h.getAttribute('data-ba-theme'),
    pref: G ? G.prefs.glass ?? null : undefined, prefTheme: G ? G.prefs.theme : undefined,
    card: window.__ARCADE ? window.__ARCADE.state().ui.card : null, page: window.__ARCADE ? window.__ARCADE.state().ui.page : null,
    regions: G ? G.glass.regionCount : 0,
    focus: a && a !== document.body ? (a.textContent || a.getAttribute('aria-label') || a.tagName).trim().slice(0, 30) : null,
    // (the engine's frame is going into a texture of the interface's own: not the harness's mirror, which is another owner's)
    held: !!(window.__app && window.__app.post && window.__app.post.outputTexture && !(window.__FLY_MIRROR && window.__FLY_MIRROR.out === window.__app.post.outputTexture)),
  };
});
const shot = async (page, name) => { if (MIRROR) await page.evaluate(mirrorFresh).catch(() => -1); return page.screenshot({ path: join(out, name), type: 'jpeg', quality: 86 }); };
/** mean brightness (0..255) of a patch of the page as it is shown */
async function brightness(page, clip) {
  if (MIRROR) await page.evaluate(mirrorFresh).catch(() => -1);
  const buf = await page.screenshot({ clip, type: 'png' });
  return page.evaluate(async (b64) => {
    const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode();
    const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0);
    const d = g.getImageData(0, 0, c.width, c.height).data; let s = 0; for (let i = 0; i < d.length; i += 4) s += (d[i] + d[i + 1] + d[i + 2]) / 3; return s / (d.length / 4);
  }, buf.toString('base64'));
}
const segButton = (page, label, name) => page.locator('.ba-side .ba-row, .ba-side .row, .ba-side section > div').filter({ hasText: label }).locator('.ba-seg button', { hasText: new RegExp(`^${name}`) }).first();

const { browser, context } = await launch({ viewport: { width: 1280, height: 720 }, label: 'ui check: the interface in the real game' });
let code = 0;
try {
  // ------------------------------------------------------------ nothing chosen
  const page = await boot(context, 'noSave');
  await page.waitForFunction('!!window.__GLASS', null, { timeout: 30000 });
  let s = await ui(page);
  ok('boots as Original Tidewater when nothing was chosen', s.glass === 'original' && s.drawn === 'css', s);
  ok('and no style is written to the preferences', s.pref === null);
  const vendor = await page.evaluate(() => ['.tw-rail', '.tw-stats', '.tw-brand', '.tw-panel', '.tw-help', '.tw-prompt'].filter((q) => { const e = document.querySelector(q); if (!e) return false; const c = getComputedStyle(e); return c.display !== 'none' && c.visibility !== 'hidden' && e.getBoundingClientRect().width > 0; }));
  ok('Tidewater\'s own interface is stood down (one interface, one place for a prompt)', vendor.length === 0, vendor);
  await shot(page, '01-original-play.jpg');

  // ------------------------------------------------------------ the one menu, Settings, Glass Style
  await page.keyboard.press('Escape');
  await page.waitForTimeout(500);
  s = await ui(page);
  ok('Esc opens the one menu', s.card === 'menu', s.card);
  await page.evaluate(() => window.__GLASS.menu('gear'));
  await page.waitForTimeout(500);
  const astra = segButton(page, 'Glass Style', 'Astra');
  ok('Settings has Appearance, Glass Style', await astra.count() === 1);
  await astra.scrollIntoViewIfNeeded();
  const scroller = () => page.evaluate(() => { const e = document.querySelector('.ba-side > div'); return e ? Math.round(e.scrollTop) : -1; });
  const top0 = await scroller();
  const t0 = await page.evaluate(() => window.__ARCADE.state().time ?? window.__app.time ?? performance.now());
  await astra.click();
  await page.waitForFunction(() => document.documentElement.getAttribute('data-ba-glass-draw') === 'gpu' && window.__GLASS.glass.regionCount > 0, null, { timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(500);
  s = await ui(page);
  ok('choosing Astra changes the glass at once, drawn by the ported material', s.glass === 'astra' && s.drawn === 'gpu' && s.regions > 0, s);
  ok('the sheet is still open on Settings', s.card === 'menu' && s.page === 'gear', { card: s.card, page: s.page });
  ok('the focus is where it was (on Astra)', s.focus === 'Astra', s.focus);
  ok('the sheet has not scrolled', Math.abs((await scroller()) - top0) <= 1, { before: top0, after: await scroller() });
  const t1 = await page.evaluate(() => window.__ARCADE.state().time ?? window.__app.time ?? performance.now());
  ok('the game went on behind it', t1 > t0, { t0, t1 });
  ok('the choice is in the interface\'s own preferences', s.pref === 'astra');
  await shot(page, '02-astra-settings.jpg');
  // by key: Tab to the next of the three, Space chooses it
  await page.keyboard.press('Tab');
  await page.keyboard.press('Space');
  await page.waitForTimeout(700);
  s = await ui(page);
  ok('by key: Tab to Enhanced, Space chooses it, focus stays on it', s.glass === 'enhanced' && s.focus === 'Enhanced' && s.drawn === 'gpu', s);
  await shot(page, '03-enhanced-settings.jpg');

  // ------------------------------------------------------------ many switches, quickly
  const before = errors.length;
  for (let i = 0; i < 14; i++) { await segButton(page, 'Glass Style', ['Original', 'Astra', 'Enhanced'][i % 3]).click(); await page.waitForTimeout(i % 2 ? 40 : 120); }
  await segButton(page, 'Glass Style', 'Astra').click();
  await page.waitForTimeout(900);
  s = await ui(page);
  ok('fourteen quick switches, then Astra: no error, Astra drawn', errors.length === before && s.glass === 'astra' && s.drawn === 'gpu' && s.regions > 0, { errors: errors.slice(before, before + 3), s });
  const bayA = await brightness(page, { x: 200, y: 260, width: 300, height: 200 });
  await segButton(page, 'Glass Style', 'Original').click();
  await page.waitForTimeout(900);
  s = await ui(page);
  const bayO = await brightness(page, { x: 200, y: 260, width: 300, height: 200 });
  ok('back on Original the engine draws straight to its canvas again (nothing held)', s.glass === 'original' && s.drawn === 'css' && !s.held, s);
  ok('the bay is on screen under both (not black, not a stale frame\'s worth apart)', bayA > 8 && bayO > 8 && Math.abs(bayA - bayO) < 25, { astra: Math.round(bayA), original: Math.round(bayO) });

  // ------------------------------------------------------------ light or dark is its own choice
  await segButton(page, 'Glass Style', 'Astra').click();
  const dark = segButton(page, 'Light or dark', 'Dark');
  await dark.scrollIntoViewIfNeeded(); await dark.click(); await page.waitForTimeout(500);
  s = await ui(page);
  ok('Dark with Astra: the theme changes, the style does not', s.theme === 'dark' && s.glass === 'astra', s);
  await shot(page, '04-astra-dark-theme.jpg');
  await segButton(page, 'Glass Style', 'Original').click(); await page.waitForTimeout(400);
  s = await ui(page);
  ok('Original with Dark: the style changes, the theme does not', s.theme === 'dark' && s.glass === 'original', s);
  await shot(page, '05-original-dark-theme.jpg');
  const light = segButton(page, 'Light or dark', 'Light'); await light.click(); await page.waitForTimeout(300);

  // ------------------------------------------------------------ Esc closes; a body answers a card
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  s = await ui(page);
  ok('Esc closes the sheet', s.card === 'none', s.card);
  await page.evaluate(() => {
    // a synthetic body: the body layer is told, in the page, that a tracked body is ready and where its arms are
    const b = window.__ARCADE.body; window.__armsWas = b.latestSignal.bind(b); window.__stateWas = b.state.bind(b); window.__arms = 0;
    b.state = () => ({ ...window.__stateWas(), source: 'inject', phase: 'ready' });
    b.latestSignal = () => ({ ...(window.__armsWas() || {}), axes: { ...((window.__armsWas() || {}).axes || {}), armsRaised: window.__arms }, confidence: 1 });
    window.__GLASS.style('astra'); window.__GLASS.today();
  });
  await page.waitForTimeout(1800);
  s = await ui(page);
  ok('Today opens over the bay', s.card === 'today', s.card);
  await shot(page, '06-astra-today.jpg');
  await page.evaluate(() => { window.__arms = 1; }); await page.waitForTimeout(380);
  const ring = await page.evaluate(() => !!document.querySelector('.ba-hold.is-on'));
  await page.screenshot({ path: join(out, '07-astra-today-arms-held.jpg'), type: 'jpeg', quality: 86 }); // (taken at once: waiting for a mirror frame here would outlast the hold)
  await page.evaluate(() => { window.__arms = 0; }); await page.waitForTimeout(700);
  s = await ui(page);
  ok('both arms raised shows the hold filling on the one action', ring);
  ok('lowering them before it fills cancels: the card is still there', s.card === 'today', s.card);
  await page.evaluate(() => { window.__arms = 1; }); await page.waitForTimeout(1500);
  s = await ui(page);
  ok('raised and held: the card is answered', s.card !== 'today', s.card);
  await page.evaluate(() => { window.__ARCADE.body.latestSignal = window.__armsWas; window.__ARCADE.body.state = window.__stateWas; window.__GLASS.style(null); });
  await shot(page, '08-after-answer.jpg');
  await page.close();

  // ------------------------------------------------------------ Astra Reference: the whole interface as one view
  const ref = await boot(context, 'noSave&glass=reference');
  await ref.waitForFunction('!!window.__GLASS', null, { timeout: 30000 });
  await ref.waitForFunction(() => document.documentElement.getAttribute('data-ba-glass-draw') === 'gpu', null, { timeout: 10000 }).catch(() => {});
  await ref.waitForTimeout(1200);
  const rs = () => ref.evaluate(() => { const u = window.__ARCADE.state().ui; const a = document.activeElement; return { glass: u.glass, drawn: u.glassDrawn, card: u.card, shell: u.shell, pauses: !!(window.__ARCADE.state().hud.card && window.__ARCADE.state().hud.card.pauses), title: document.querySelector('.rf-title span')?.textContent ?? null, action: document.querySelector('.rf-go .cap')?.textContent ?? null, focus: a && a !== document.body ? (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 40) : null, focusIn: !!(a && a.closest && a.closest('.rf')) }; });
  s = await rs();
  ok('Astra Reference: at play nothing is open (a run without a camera goes straight to the bay)', s.glass === 'reference' && s.drawn === 'gpu' && s.card === 'none', s);
  const showing = await ref.evaluate(() => Array.from(document.querySelectorAll('.ba-play > *')).filter((e) => { const c = getComputedStyle(e); const r = e.getBoundingClientRect(); return c.visibility !== 'hidden' && c.display !== 'none' && Number(c.opacity) > 0.05 && r.width > 0 && Array.from(e.querySelectorAll('*')).concat([e]).some((x) => x.matches('.ba-pill.is-on, .ba-round, .ba-number.is-on, .ba-ring.is-on')); }).map((e) => e.className.split(' ')[0]));
  ok('during play the interface is the corner alone', showing.length <= 1 && showing[0] === 'ba-corner', showing);
  await shot(ref, '20-reference-play.jpg');
  await ref.locator('.ba-menu-btn').click(); await ref.waitForTimeout(900);
  s = await rs();
  ok('the lens in the upper right opens Settings, and the bay is held still behind it', s.card === 'menu' && s.shell === 'settings' && s.title === 'Settings' && s.pauses, s);
  await shot(ref, '21-reference-settings.jpg');
  // nothing of the game can be done by accident behind it
  const assist0 = await ref.evaluate(() => { window.__sawDown = 0; window.addEventListener('mousedown', () => { window.__sawDown++; }); window.addEventListener('keydown', (e) => { if (e.key === '3') window.__sawKey = (window.__sawKey || 0) + 1; }); return window.__app.dolphin && window.__app.dolphin.sim ? window.__app.dolphin.sim.assist : null; });
  await ref.keyboard.press('3'); await ref.keyboard.down('w'); await ref.waitForTimeout(400); await ref.keyboard.up('w');
  await ref.mouse.move(12, 400); await ref.mouse.down(); await ref.mouse.move(60, 440); await ref.mouse.up();
  const behind = await ref.evaluate(() => ({ assist: window.__app.dolphin && window.__app.dolphin.sim ? window.__app.dolphin.sim.assist : null, key: window.__sawKey || 0, down: window.__sawDown }));
  ok('a game key and a drag on the open water behind it reach nothing of the game', behind.assist === assist0 && behind.key === 0 && behind.down === 0, { assist0, ...behind });
  for (const [label, title, page] of [['Today', 'Today', 'today'], ['Animals', 'Animals', 'animals'], ['Aircraft and boats', 'Aircraft and boats', 'craft'], ['Controls', 'Controls', 'controls'], ['The log', 'The log', 'log'], ['Help', 'Help', 'help']]) {
    await ref.locator('.rf-nav', { hasText: new RegExp(`^${label}$`) }).click(); await ref.waitForTimeout(450);
    s = await rs();
    ok(`Astra Reference: ${label}`, s.title === title && s.shell === page && s.focusIn && s.pauses, { title: s.title, shell: s.shell });
    if (page === 'today' || page === 'animals' || page === 'controls') await shot(ref, `22-reference-${page}.jpg`);
  }
  await ref.locator('.rf-nav', { hasText: /^Animals$/ }).click(); await ref.waitForTimeout(400);
  const me = ref.locator('.rf-feed [data-body="dolphin"]');
  ok('Animals lists the dolphin as who you are now', await me.count() === 1 && (await me.getAttribute('data-current')) === 'true');
  await ref.locator('.rf-hit[aria-label="Settings"]').click(); await ref.waitForTimeout(400);
  const darkR = ref.locator('.rf-feed [data-ctl="theme"] button', { hasText: /^Dark/ }); await darkR.scrollIntoViewIfNeeded(); await darkR.click(); await ref.waitForTimeout(500);
  const th = await ref.evaluate(() => ({ theme: document.documentElement.getAttribute('data-ba-theme'), pressed: document.querySelector('.rf-feed [data-ctl="theme"] [aria-pressed="true"]')?.textContent, focus: document.activeElement?.textContent }));
  ok('a setting changed here takes effect, stays shown as chosen and keeps the focus', th.theme === 'dark' && /^Dark/.test(th.pressed || '') && /^Dark/.test(th.focus || ''), th);
  await ref.locator('.rf-feed [data-ctl="theme"] button', { hasText: /^Light/ }).click(); await ref.waitForTimeout(300);
  await ref.keyboard.press('Escape'); await ref.waitForTimeout(500);
  s = await rs();
  ok('Esc goes back to the bay from anywhere in it', s.card === 'none');
  await ref.keyboard.press('Escape'); await ref.waitForTimeout(700);
  s = await rs();
  ok('and Esc from the bay opens it on Today as a pause: the one action, the composer\'s small button, says Resume and has the focus', s.shell === 'today' && s.action === 'Resume' && s.focus === 'Resume', s);
  const tA = await ref.evaluate(() => window.__ARCADE.state().time ?? performance.now());
  await ref.keyboard.press('Enter'); await ref.waitForTimeout(900);
  s = await rs();
  const tB = await ref.evaluate(() => window.__ARCADE.state().time ?? performance.now());
  ok('Enter on the one action goes on, and the bay runs on', s.card === 'none' && tB > tA, { card: s.card });
  // a body answers here too
  await ref.evaluate(() => {
    const b = window.__ARCADE.body; window.__armsWas = b.latestSignal.bind(b); window.__stateWas = b.state.bind(b); window.__arms = 0;
    b.state = () => ({ ...window.__stateWas(), source: 'inject', phase: 'ready' });
    b.latestSignal = () => ({ ...(window.__armsWas() || {}), axes: { ...((window.__armsWas() || {}).axes || {}), armsRaised: window.__arms }, confidence: 1 });
    window.__GLASS.today();
  });
  await ref.waitForTimeout(1900);
  await ref.evaluate(() => { window.__arms = 1; }); await ref.waitForTimeout(380);
  const ringR = await ref.evaluate(() => !!document.querySelector('.rf-go[data-primary] .ba-hold.is-on'));
  await ref.screenshot({ path: join(out, '23-reference-arms-held.jpg'), type: 'jpeg', quality: 86 }); // (taken at once, as above)
  await ref.evaluate(() => { window.__arms = 0; }); await ref.waitForTimeout(700);
  const stillR = (await rs()).card;
  await ref.evaluate(() => { window.__arms = 1; }); await ref.waitForTimeout(1500);
  s = await rs();
  ok('Astra Reference: both arms raised and held presses the one action (the ring is on the composer\'s small button); lowering them cancels', ringR && stillR === 'today' && s.card === 'none', { ring: ringR, still: stillR, after: s.card });
  await ref.evaluate(() => { window.__ARCADE.body.latestSignal = window.__armsWas; window.__ARCADE.body.state = window.__stateWas; });
  // ---- the composer's pair, its menu, and the travelling lens: in the game itself, the bay behind them
  const crop = async (clip) => { if (MIRROR) await ref.evaluate(mirrorFresh).catch(() => -1); return ref.screenshot({ type: 'png', clip }); };
  const differ = (a, b) => ref.evaluate(async ([x, y]) => { const load = async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }; const p = await load(x), q = await load(y); let n = 0, sum = 0; for (let i = 0; i < p.length; i += 4) { const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); if (d > 12) n++; sum += d; } return { over12: n, mean: +(sum / (p.length / 4)).toFixed(2), of: p.length / 4 }; }, [a.toString('base64'), b.toString('base64')]);
  await ref.evaluate(() => window.__GLASS.today()); await ref.waitForTimeout(1000);
  const pairG = await ref.evaluate(() => { const k = window.__GLASS.shell.unit(); const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.left / k, w: b.width / k, h: b.height / k, r: b.right / k }; }; const p = r(document.querySelector('.rf-pill')), g = r(document.querySelector('.rf-go')); return { pill: [Math.round(p.w), Math.round(p.h)], go: [Math.round(g.w), Math.round(g.h)], gap: Math.round(g.x - p.r), cap: document.querySelector('.rf-pill .cap').textContent, action: document.querySelector('.rf-go .cap').textContent, text: !!document.querySelector('.rf-lead .rf-composer h2'), primaries: Array.from(document.querySelectorAll('.rf [data-primary]')).filter((e) => e.getBoundingClientRect().width > 0).map((e) => (e.classList.contains('rf-go') ? 'rf-go' : e.className)), old: Array.from(document.querySelectorAll('.rf-act, .rf-chosen')).filter((e) => e.getBoundingClientRect().width > 0).length }; });
  ok('in the game, Today has the composer: its text area, the dropdown (135 x 42) naming what you are and the small action (87 x 42) 14 apart, the page\'s one action', pairG.text && pairG.pill.join('x') === '135x42' && pairG.go.join('x') === '87x42' && pairG.gap === 14 && pairG.cap === 'Dolphin' && pairG.action === 'Swim' && pairG.primaries.join() === 'rf-go' && pairG.old === 0, pairG);
  await shot(ref, '24-reference-today-composer.jpg');
  await ref.locator('.rf-pill').click(); await ref.waitForTimeout(500);
  const menuG = await ref.evaluate(() => { const m = document.querySelector('.rf-pop'); if (!m) return null; const heads = Array.from(m.querySelectorAll('h3')).map((h) => { let n = 0; for (let e = h.nextElementSibling; e && e.tagName === 'BUTTON'; e = e.nextElementSibling) n++; return `${h.textContent}:${n}`; }); return { heads, on: Array.from(m.querySelectorAll('.rf-opt[aria-pressed="true"]')).map((o) => o.textContent), focus: (document.activeElement?.textContent || '').trim(), bend: parseFloat(document.querySelector('.rf-pill .vis').dataset.bend ?? '0') }; });
  ok('its menu holds the game\'s animals and its aircraft and boats, the dolphin marked and under the focus; the pill\'s glass is deeper while it is open', !!menuG && menuG.heads.length === 2 && /^Animals:[1-9]/.test(menuG.heads[0]) && /^Aircraft and boats:[1-9]/.test(menuG.heads[1]) && menuG.on.join() === 'Dolphin' && menuG.focus === 'Dolphin' && menuG.bend > 1.2, menuG);
  await shot(ref, '24-reference-menu.jpg');
  await ref.locator('.rf-pop-body h3:nth-of-type(2) + .rf-opt').click(); await ref.waitForTimeout(1100);
  const craftG = await ref.evaluate(() => ({ cap: document.querySelector('.rf-pill .cap').textContent, action: document.querySelector('.rf-go .cap').textContent, menu: !!document.querySelector('.rf-pop'), card: window.__ARCADE.state().ui.card, focusOnPill: document.activeElement === document.querySelector('.rf-pill') }));
  ok('a craft chosen there: you are it, the action beside it says what it does, the menu is away and the focus is back on the pill', craftG.cap !== 'Dolphin' && /^(Fly|Row)$/.test(craftG.action) && !craftG.menu && craftG.card !== 'none' && craftG.focusOnPill, craftG);
  await ref.locator('.rf-pill').click(); await ref.waitForTimeout(400);
  await ref.locator('.rf-pop .rf-opt', { hasText: /^Dolphin$/ }).click(); await ref.waitForTimeout(1100);
  await ref.locator('.rf-pill').click(); await ref.waitForTimeout(300); await ref.keyboard.press('Escape'); await ref.waitForTimeout(300);
  const escG = await ref.evaluate(() => ({ cap: document.querySelector('.rf-pill .cap').textContent, menu: !!document.querySelector('.rf-pop'), card: window.__ARCADE.state().ui.card, focusOnPill: document.activeElement === document.querySelector('.rf-pill') }));
  ok('the dolphin again; Esc puts the open menu away, keeps the page and gives the focus back to the pill', escG.cap === 'Dolphin' && !escG.menu && escG.card !== 'none' && escG.focusOnPill, escG);
  // the lens under a hand: Settings, What you read while moving
  await ref.evaluate(() => window.__GLASS.menu('gear')); await ref.waitForTimeout(900);
  await ref.locator('.rf-feed [data-ctl="size"]').scrollIntoViewIfNeeded(); await ref.waitForTimeout(500);
  const geoG = () => ref.evaluate(() => { const g = document.querySelector('.rf-feed [data-ctl="size"]'); const l = g.querySelector('.rf-lens'), r = l.getBoundingClientRect(); const k = window.__GLASS.shell.unit(); const gr = g.getBoundingClientRect(); return { c: r.left + r.width / 2, y: r.top + r.height / 2, w: +(r.width / k).toFixed(2), h: +(r.height / k).toFixed(2), a: parseFloat(l.dataset.a), k: parseFloat(l.dataset.k), bs: Array.from(g.querySelectorAll('button')).map((e) => { const q = e.getBoundingClientRect(); return { c: q.left + q.width / 2, w: +(q.width / k).toFixed(2), on: e.getAttribute('aria-pressed') === 'true' }; }), group: [gr.left, gr.top, gr.width, gr.height], size: document.documentElement.getAttribute('data-ba-size') || 'standard', drawn: document.documentElement.getAttribute('data-ba-glass-draw'), bending: window.__GLASS.glass.compositor ? window.__GLASS.glass.compositor.bending : null, liquid: document.documentElement.getAttribute('data-ba-liquid') }; });
  const traceG = (ms) => ref.evaluate((ms) => new Promise((res) => { const rows = []; const t0 = performance.now(); const k = window.__GLASS.shell.unit(); let el0 = null, swaps = 0; const f = () => { const l = document.querySelector('.rf-feed [data-ctl="size"] .rf-lens'); if (l) { if (el0 && l !== el0) swaps++; el0 = l; const r = l.getBoundingClientRect(); rows.push({ t: Math.round(performance.now() - t0), c: +(r.left + r.width / 2).toFixed(1), w: +(r.width / k).toFixed(1), h: +(r.height / k).toFixed(1), a: parseFloat(l.dataset.a), k: parseFloat(l.dataset.k) }); } if (performance.now() - t0 < ms) requestAnimationFrame(f); else res({ rows, swaps }); }; requestAnimationFrame(f); }), ms);
  await ref.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Standard/ }).click(); await ref.mouse.move(40, 700); await ref.waitForTimeout(1200);
  let lg = await geoG();
  const clipG = { x: Math.round(lg.group[0]) - 14, y: Math.round(lg.group[1]) - 14, width: Math.round(lg.group[2]) + 28, height: Math.round(lg.group[3]) + 28 };
  ok('in the game the lens is the Hubs lens at rest: 46 high, its label\'s width plus 8, 0.020, drawn by the renderer, bending on', Math.abs(lg.h - 46) < 0.8 && Math.abs(lg.w - (lg.bs[0].w + 8)) < 1 && Math.abs(lg.c - lg.bs[0].c) < 1 && Math.abs(lg.k - 0.02) < 0.0006 && lg.a === 0 && lg.drawn === 'gpu' && lg.bending === true && lg.size === 'standard', lg);
  const restG = await crop(clipG);
  await ref.screenshot({ path: join(out, '25-lens-rest.png'), clip: clipG });
  await ref.evaluate(() => { window.__sizes = []; new MutationObserver(() => window.__sizes.push(document.documentElement.getAttribute('data-ba-size') || 'standard')).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ba-size'] }); });
  let trG = traceG(1400);
  await ref.mouse.move(lg.c, lg.y); await ref.mouse.down(); await ref.waitForTimeout(1500);
  let gotG = await trG;
  const heldG = await geoG();
  const heldPicG = await crop(clipG);
  await ref.screenshot({ path: join(out, '25-lens-held.png'), clip: clipG });
  const peakG = Math.max(...gotG.rows.map((r) => r.h));
  const dG = await differ(restG, heldPicG);
  ok('grabbed and held still: it swells on the bounce (past its held size, then 8 px a side larger), bends more (0.042), and the picture under it has changed', peakG > 46 + 16 * 1.15 && Math.abs(heldG.h - 62) < 1 && Math.abs(heldG.k - 0.042) < 0.002 && Math.abs(heldG.a - 1) < 0.03 && dG.over12 > 200, { peak: peakG, held: [heldG.w, heldG.h, heldG.k, heldG.a], picture: dG, frames: gotG.rows.length });
  const toG = lg.bs[1].c;
  trG = traceG(2600);
  for (let i = 1; i <= 8; i++) { await ref.mouse.move(lg.c + (toG - lg.c) * 0.5 * i / 8, lg.y); await ref.waitForTimeout(16); }
  const midG = await geoG();
  if (MIRROR) await ref.evaluate(mirrorFresh).catch(() => -1); // (the hand is still: the picture is the bay's newest frame, the lens where it now is)
  await ref.screenshot({ path: join(out, '25-lens-mid-drag.png'), clip: clipG });
  for (let i = 5; i <= 8; i++) { await ref.mouse.move(lg.c + (toG - lg.c) * i / 8 + 2, lg.y); await ref.waitForTimeout(16); }
  await ref.mouse.up(); await ref.waitForTimeout(1900);
  gotG = await trG;
  const endG = await geoG();
  let stepG = 0; for (let i = 1; i < gotG.rows.length; i++) stepG = Math.max(stepG, Math.abs(gotG.rows[i].c - gotG.rows[i - 1].c));
  const changesG = await ref.evaluate(() => window.__sizes.slice());
  // (the larger type moved the row: the picture is taken where the group is now, after a fresh frame of the bay)
  if (MIRROR) await ref.evaluate(mirrorFresh).catch(() => -1);
  await ref.screenshot({ path: join(out, '25-lens-settled.png'), clip: { x: Math.round(endG.group[0]) - 14, y: Math.round(endG.group[1]) - 14, width: Math.round(endG.group[2]) + 28, height: Math.round(endG.group[3]) + 28 } });
  ok('slid across and let go: it follows the hand, lands on Larger as one piece (the page is drawn again under it and it carries on), one change, and is the resting lens again', midG.c > lg.c + 4 && midG.c < toG - 4 && midG.size === 'standard' && endG.size === 'large' && endG.bs[1].on && Math.abs(endG.c - endG.bs[1].c) < 1 && Math.abs(endG.h - 46) < 0.8 && endG.a === 0 && Math.abs(endG.k - 0.02) < 0.0006 && changesG.join() === 'large' && stepG < 60, { mid: midG.c, end: [endG.w, endG.h, endG.a, endG.k], changes: changesG, biggestStep: stepG, rebuilt: gotG.swaps });
  await ref.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Standard/ }).click(); await ref.waitForTimeout(1300);
  // "Glass that bends the light": the preference reaches the renderer at once
  const liquidOff = ref.locator('.rf-feed [data-ctl="liquid"] button', { hasText: /^Off$/ }); await liquidOff.scrollIntoViewIfNeeded(); await liquidOff.click(); await ref.waitForTimeout(300);
  const offG = await geoG();
  await shot(ref, '26-reference-bending-off.jpg');
  await ref.locator('.rf-feed [data-ctl="liquid"] button', { hasText: /^On$/ }).click(); await ref.waitForTimeout(300);
  const onG = await geoG();
  ok('"Glass that bends the light" off and on again reaches the renderer at once, in the game', offG.bending === false && offG.liquid === 'off' && onG.bending === true && onG.liquid === 'on', { off: [offG.bending, offG.liquid], on: [onG.bending, onG.liquid] });
  // the gear squeezes, its place does not move
  const gearG = async () => ref.evaluate(() => { const e = document.querySelector('.rf-gear'), v = e.querySelector('.vis'); const r = e.getBoundingClientRect(), q = v.getBoundingClientRect(); return { hit: [r.left, r.top, r.width, r.height].map((n) => +n.toFixed(2)).join(), vis: +q.width.toFixed(2) }; });
  const gg0 = await gearG(); const gbb = await ref.locator('.rf-gear').boundingBox();
  await ref.mouse.move(gbb.x + gbb.width / 2, gbb.y + gbb.height / 2); await ref.mouse.down(); await ref.waitForTimeout(520);
  const gg1 = await gearG();
  await ref.mouse.move(40, 700); await ref.mouse.up(); await ref.waitForTimeout(520);
  const gg2 = await gearG();
  ok('the gear pressed draws in to 92 % with its glass, its place keeps still, and slid off it nothing happened', Math.abs(gg1.vis / gg0.vis - 0.92) < 0.008 && gg1.hit === gg0.hit && gg2.vis === gg0.vis && (await rs()).title === 'Settings', { rest: gg0.vis, pressed: gg1.vis });

  // approved buttons only, in the game's own pages: each button is one of the source's or the Hubs lens, at its own size
  const auditG = () => ref.evaluate(() => {
    const k = window.__GLASS.shell.unit();
    const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (!e.checkVisibility || e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })); };
    const bad = []; let n = 0, posts = 0;
    for (const e of Array.from(document.querySelectorAll('.rf button, .rf select, .rf [role="button"], .rf a')).filter(vis)) {
      n++;
      const r = e.getBoundingClientRect(), w = r.width / k, h = r.height / k, text = (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24);
      if (e.matches('.rf-post')) { posts++; if (Math.abs(w - 87) > 0.8 || Math.abs(h - 42) > 0.8) bad.push(`post "${text}" is ${w.toFixed(1)} x ${h.toFixed(1)}`); const c = e.querySelector('.cap'); if (c.scrollWidth > c.clientWidth + 1) bad.push(`post "${text}": its word does not fit`); }
      else if (e.matches('.rf-pill')) { if (Math.abs(w - 135) > 0.8 || Math.abs(h - 42) > 0.8) bad.push(`dropdown is ${w.toFixed(1)} x ${h.toFixed(1)}`); }
      else if (e.matches('.rf-seg:not(.col) > button')) { if (getComputedStyle(e).padding !== '10px 22px') bad.push(`Hubs label "${text}" padding ${getComputedStyle(e).padding}`); }
      else if (!e.matches('.rf-navlist > button, .rf-cap, .rf-gear, .rf-more, .rf-who, .rf-clear, .rf-pop-x, .rf-opt') && !(e.matches('.rf-hit') && e.querySelector('.rf-g, .rf-ico'))) bad.push(`not an approved button: ${e.className} "${text}"`);
      if (!e.matches('.rf-post') && getComputedStyle(e).backgroundImage.includes('gradient')) bad.push(`a gradient face on a button that is not the small Post button: ${e.className}`);
    }
    // (the navigation: plain rows, one marked by the line under its word where a destination is open, and nothing laid over any of them)
    const cur = Array.from(document.querySelectorAll('.rf-nav[aria-current="page"]'));
    const pills = Array.from(document.querySelectorAll('.rf-navlist .rf-lens, .rf-navlist [data-glass], .rf-chosen, .rf-act.twitter')).filter(vis).length;
    return { n, posts, bad, ready: Array.from(document.querySelectorAll('.rf .rf-post.ready')).filter(vis).length, current: cur.length, lined: cur.length ? /underline/.test(getComputedStyle(cur[0].querySelector('.lab')).textDecorationLine) : null, pills };
  });
  const audits = {};
  for (const [name, go] of [['today', () => window.__GLASS.today()], ['settings', () => window.__GLASS.menu('gear')], ['animals', () => window.__GLASS.menu('bodies')], ['controls', () => window.__GLASS.menu('keys')], ['the log', () => window.__GLASS.log()]]) {
    await ref.evaluate(go); await ref.waitForTimeout(700);
    audits[name] = await auditG();
  }
  ok('in the game every button of Today, Settings, Animals, Controls and the log is an approved one at its own size, with one ready (blue) button a page', Object.values(audits).every((a) => a.bad.length === 0 && a.ready === 1 && a.n > 6), Object.fromEntries(Object.entries(audits).map(([k, a]) => [k, { buttons: a.n, posts: a.posts, ready: a.ready, bad: a.bad.slice(0, 4) }])));
  ok('in the game the navigation is plain rows: one marked by the line under its word on each destination, none in Settings, and no lens or pill in the panel', Object.entries(audits).every(([k, a]) => a.pills === 0 && (k === 'settings' ? a.current === 0 : a.current === 1 && a.lined === true)), Object.fromEntries(Object.entries(audits).map(([k, a]) => [k, { current: a.current, underlined: a.lined, pills: a.pills }])));
  // a button's face is opaque in the game: with the bay moved on behind it, the inside of every face is the same picture and the panes are not
  {
    const facesG = () => ref.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (!e.checkVisibility || e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })); };
      const whole = (e) => { const sc = e.closest('.rf-feed, .rf-side'); if (!sc) return true; const r = e.getBoundingClientRect(), q = sc.getBoundingClientRect(); return r.top >= q.top + 2 && r.bottom <= q.bottom - 2; };
      const faces = [];
      const add = (sel, kind, n = 4) => { for (const e of Array.from(document.querySelectorAll(sel)).filter(vis).filter(whole)) { const r = e.getBoundingClientRect(); const round = Math.min(r.width, r.height) / 2; const nx = Math.max(n, round * (r.width > r.height * 1.3 ? 0.62 : 0.34) + 2), ny = Math.max(n, r.width > r.height * 1.3 ? n : round * 0.34 + 2); const f = { kind, x: Math.ceil(r.left + nx), y: Math.ceil(r.top + ny), w: Math.floor(r.width - 2 * nx), h: Math.floor(r.height - 2 * ny) }; if (f.w > 2 && f.h > 2) faces.push(f); } };
      add('.rf .rf-post .vis', 'post'); add('.rf .rf-pill .vis', 'dropdown'); add('.rf .rf-seg', 'Hubs control', 3); add('.rf .rf-gear .vis', 'gear', 6); add('.rf [data-glass="profile"]', 'account picture', 8);
      const nv = document.querySelector('.rf-pane[data-glass="nav"]').getBoundingClientRect(), fr = document.querySelector('.rf-pane[data-glass="frame"]').getBoundingClientRect();
      return { faces, panes: [{ kind: 'navigation panel', x: Math.round(nv.left + 30), y: Math.round(nv.top + nv.height * 0.6), w: Math.round(nv.width - 60), h: Math.round(nv.height * 0.3) }, { kind: 'frame', x: Math.round(fr.left + fr.width * 0.3), y: Math.round(fr.top + 6), w: Math.round(fr.width * 0.3), h: 8 }] };
    });
    const cmp = (a, b, list) => ref.evaluate(async ([x, y, list]) => { const load = async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width }; }; const p = await load(x), q = await load(y); return list.map((r) => { let worst = 0, sum = 0, n = 0; for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) { const o = (j * p.w + i) * 4; const d = Math.max(Math.abs(p.d[o] - q.d[o]), Math.abs(p.d[o + 1] - q.d[o + 1]), Math.abs(p.d[o + 2] - q.d[o + 2])); if (d > worst) worst = d; sum += d; n++; } return { kind: r.kind, worst, mean: +(sum / Math.max(1, n)).toFixed(1) }; }); }, [a.toString('base64'), b.toString('base64'), list]);
    const full = async () => { if (MIRROR) await ref.evaluate(mirrorFresh).catch(() => -1); return ref.screenshot({ type: 'png' }); };
    await ref.evaluate(() => window.__GLASS.today()); await ref.waitForTimeout(900);
    await ref.locator('.rf-nav').nth(5).focus(); await ref.mouse.move(8, 8); await ref.waitForTimeout(500);
    const rg = await facesG();
    const one = await full();
    // (let the bay run on for a few seconds, turning, then open the same page over what it has become)
    await ref.keyboard.press('Escape'); await ref.waitForTimeout(400);
    await ref.keyboard.down('d'); await ref.waitForTimeout(3200); await ref.keyboard.up('d'); await ref.waitForTimeout(300);
    await ref.evaluate(() => window.__GLASS.today()); await ref.waitForTimeout(900);
    await ref.locator('.rf-nav').nth(5).focus(); await ref.mouse.move(8, 8); await ref.waitForTimeout(500);
    const two = await full();
    const fg = await cmp(one, two, rg.faces), pg = await cmp(one, two, rg.panes);
    await shot(ref, '28-reference-today-after-turning.jpg');
    ok('in the game, with the bay turned to another view behind the same page, the inside of every button face is unchanged and the panes are not', fg.length >= 6 && fg.every((x) => x.worst <= 3) && pg.some((x) => x.mean > 3), { faces: fg.length, worstInsideAFace: Math.max(...fg.map((x) => x.worst)), showing: fg.filter((x) => x.worst > 3).slice(0, 4), panes: pg });
  }
  await shot(ref, '27-reference-the-log.jpg');

  // the same page in the other styles, and back
  await ref.evaluate(() => window.__GLASS.menu('gear')); await ref.waitForTimeout(600);
  const toAstra = ref.locator('.rf-feed [data-ctl="glass"] button', { hasText: /^Astra$/ }); await toAstra.scrollIntoViewIfNeeded(); await toAstra.click(); await ref.waitForTimeout(900);
  const sw = await ref.evaluate(() => ({ glass: document.documentElement.getAttribute('data-ba-glass'), side: !!document.querySelector('.ba-side.is-on'), shell: !!document.querySelector('.ba-shell.is-on'), focus: (document.activeElement?.textContent || '').trim(), card: window.__ARCADE.state().ui.card, page: window.__ARCADE.state().ui.page }));
  ok("choosing Astra from here: the same Settings page in Tidewater's own layout, focus on Astra", sw.glass === 'astra' && sw.side && !sw.shell && sw.focus === 'Astra' && sw.card === 'menu' && sw.page === 'gear', sw);
  await ref.locator('.ba-side .ba-seg button[data-v="reference"]').click(); await ref.waitForTimeout(900);
  s = await rs();
  ok('and Astra Reference again: Settings in the one view, focus on Astra Reference', s.glass === 'reference' && s.title === 'Settings' && s.focus === 'Astra Reference', s);
  await ref.close();

  // ------------------------------------------------------------ ?noArcade
  const plain = await boot(context, 'noSave&noArcade');
  const na = await plain.evaluate(() => ({ layer: !!document.querySelector('.ba-layer'), attr: document.documentElement.hasAttribute('data-ba-glass') || document.documentElement.hasAttribute('data-ba-theme'), glass: typeof window.__GLASS, rail: (() => { const e = document.querySelector('.tw-rail'); return !!e && getComputedStyle(e).display !== 'none'; })() }));
  ok('?noArcade: none of this is there, and Tidewater\'s own interface is', !na.layer && !na.attr && na.glass === 'undefined' && na.rail, na);
  await shot(plain, '09-noArcade.jpg');
  await plain.close();

  // ------------------------------------------------------------ saving, in a profile of its own
  const own = await browser.newContext({ viewport: { width: 1280, height: 720 }, deviceScaleFactor: 1 });
  await own.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
  const stored = (p) => p.evaluate(() => { const all = []; for (let i = 0; i < localStorage.length; i++) all.push(localStorage.getItem(localStorage.key(i)) || ''); const m = all.join('\n').match(/"glass"\s*:\s*"([a-z]+)"/); return m ? m[1] : null; });
  let p = await boot(own, 'glass=astra');
  await p.waitForFunction(() => document.documentElement.getAttribute('data-ba-glass-draw') === 'gpu', null, { timeout: 10000 }).catch(() => {});
  await p.waitForTimeout(2500);
  s = await ui(p);
  ok('?glass=astra shows Astra for the visit', s.glass === 'astra' && s.drawn === 'gpu', s);
  ok('and writes no preference (the comparison can start on Astra without rewriting anyone\'s choice)', s.pref === null && (await stored(p)) === null, { pref: s.pref, stored: await stored(p) });
  await p.close();
  p = await boot(own, '');
  s = await ui(p);
  ok('the same profile without the flag is still Original', s.glass === 'original' && s.pref === null, s);
  await p.evaluate(() => window.__GLASS.menu('gear')); await p.waitForTimeout(500);
  const enh = segButton(p, 'Glass Style', 'Enhanced'); await enh.scrollIntoViewIfNeeded(); await enh.click();
  await p.waitForFunction(() => { for (let i = 0; i < localStorage.length; i++) if (/"glass"\s*:\s*"enhanced"/.test(localStorage.getItem(localStorage.key(i)) || '')) return true; return false; }, null, { timeout: 15000 }).catch(() => {});
  ok('choosing Enhanced is saved', (await stored(p)) === 'enhanced', await stored(p));
  await p.close();
  p = await boot(own, '');
  await p.waitForTimeout(1200);
  s = await ui(p);
  ok('after a reload the game comes up in Enhanced', s.glass === 'enhanced' && s.pref === 'enhanced' && s.drawn === 'gpu', s);
  await shot(p, '10-reloaded-enhanced.jpg');
  await p.evaluate(() => window.__GLASS.menu('gear')); await p.waitForTimeout(500);
  const orig = segButton(p, 'Glass Style', 'Original'); await orig.scrollIntoViewIfNeeded(); await orig.click();
  await p.waitForFunction(() => { for (let i = 0; i < localStorage.length; i++) if (/"glass"\s*:\s*"original"/.test(localStorage.getItem(localStorage.key(i)) || '')) return true; return false; }, null, { timeout: 15000 }).catch(() => {});
  await p.close();
  p = await boot(own, '');
  await p.waitForTimeout(800);
  s = await ui(p);
  ok('choosing Original again survives a reload too (either original can always be returned to)', s.glass === 'original' && s.pref === 'original' && s.drawn === 'css', s);
  await p.evaluate(() => window.__GLASS.menu('gear')); await p.waitForTimeout(500);
  const toRef = segButton(p, 'Glass Style', 'Astra Reference'); await toRef.scrollIntoViewIfNeeded(); await toRef.click();
  await p.waitForFunction(() => { for (let i = 0; i < localStorage.length; i++) if (/"glass"\s*:\s*"reference"/.test(localStorage.getItem(localStorage.key(i)) || '')) return true; return false; }, null, { timeout: 15000 }).catch(() => {});
  await p.close();
  p = await boot(own, '');
  await p.waitForTimeout(1200);
  s = await ui(p);
  ok('Astra Reference, chosen, is what the game comes up in after a reload', s.glass === 'reference' && s.pref === 'reference' && s.drawn === 'gpu', s);
  await p.close();
  await own.close();

  ok('no page error in the whole run', errors.length === 0, errors.slice(0, 5));
} catch (e) {
  ok('the run finished', false, String(e).slice(0, 400));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ made: new Date().toISOString(), url, mirror: MIRROR, where: process.env.PLAYTEST_WHERE ?? process.platform, passed: results.length - failed.length, failed: failed.length, results, errors }, null, 1));
console.log(failed.length ? `\n${failed.length} failed, ${results.length - failed.length} passed · ${out}` : `\nall passed (${results.length}) · ${out}`);
process.exit(failed.length ? 1 : code);
