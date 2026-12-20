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
    held: !!(window.__app && window.__app.post && window.__app.post.outputTexture),
  };
});
const shot = (page, name) => page.screenshot({ path: join(out, name), type: 'jpeg', quality: 86 });
/** mean brightness (0..255) of a patch of the page as it is shown */
async function brightness(page, clip) {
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
  await shot(page, '07-astra-today-arms-held.jpg');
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
  await p.close();
  await own.close();

  ok('no page error in the whole run', errors.length === 0, errors.slice(0, 5));
} catch (e) {
  ok('the run finished', false, String(e).slice(0, 400));
} finally {
  await browser.close();
}
const failed = results.filter((r) => !r.ok);
writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ made: new Date().toISOString(), url, where: process.env.PLAYTEST_WHERE ?? process.platform, passed: results.length - failed.length, failed: failed.length, results, errors }, null, 1));
console.log(failed.length ? `\n${failed.length} failed, ${results.length - failed.length} passed · ${out}` : `\nall passed (${results.length}) · ${out}`);
process.exit(failed.length ? 1 : code);
