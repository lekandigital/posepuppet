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
  await page.goto(`${url}/?noAudio&noCamera${query ? '&' + query : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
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
  const rs = () => ref.evaluate(() => { const u = window.__ARCADE.state().ui; const a = document.activeElement; return { glass: u.glass, drawn: u.glassDrawn, card: u.card, shell: u.shell, pauses: !!(window.__ARCADE.state().hud.card && window.__ARCADE.state().hud.card.pauses), title: document.querySelector('.rf-title span')?.textContent ?? null, action: document.querySelector('.rf-act .lab')?.textContent ?? null, focus: a && a !== document.body ? (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 40) : null, focusIn: !!(a && a.closest && a.closest('.rf')) }; });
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
  ok('Animals lists the dolphin as who you are now', await me.count() === 1 && (await me.getAttribute('aria-pressed')) === 'true');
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
  ok('and Esc from the bay opens it on Today, where the one action says Swim', s.shell === 'today' && s.action === 'Swim' && s.focus === 'Swim', s);
  const tA = await ref.evaluate(() => window.__ARCADE.state().time ?? performance.now());
  await ref.keyboard.press('Enter'); await ref.waitForTimeout(900);
  s = await rs();
  const tB = await ref.evaluate(() => window.__ARCADE.state().time ?? performance.now());
  ok('Enter on the one action starts, and the bay runs on', s.card === 'none' && tB > tA, { card: s.card });
  // a body answers here too
  await ref.evaluate(() => {
    const b = window.__ARCADE.body; window.__armsWas = b.latestSignal.bind(b); window.__stateWas = b.state.bind(b); window.__arms = 0;
    b.state = () => ({ ...window.__stateWas(), source: 'inject', phase: 'ready' });
    b.latestSignal = () => ({ ...(window.__armsWas() || {}), axes: { ...((window.__armsWas() || {}).axes || {}), armsRaised: window.__arms }, confidence: 1 });
    window.__GLASS.today();
  });
  await ref.waitForTimeout(1900);
  await ref.evaluate(() => { window.__arms = 1; }); await ref.waitForTimeout(380);
  const ringR = await ref.evaluate(() => !!document.querySelector('.rf-act .ba-hold.is-on'));
  await ref.screenshot({ path: join(out, '23-reference-arms-held.jpg'), type: 'jpeg', quality: 86 }); // (taken at once, as above)
  await ref.evaluate(() => { window.__arms = 0; }); await ref.waitForTimeout(700);
  const stillR = (await rs()).card;
  await ref.evaluate(() => { window.__arms = 1; }); await ref.waitForTimeout(1500);
  s = await rs();
  ok('Astra Reference: both arms raised and held presses the one action; lowering them cancels', ringR && stillR === 'today' && s.card === 'none', { ring: ringR, still: stillR, after: s.card });
  await ref.evaluate(() => { window.__ARCADE.body.latestSignal = window.__armsWas; window.__ARCADE.body.state = window.__stateWas; });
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
