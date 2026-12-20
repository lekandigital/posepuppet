// reference.mjs — Astra Reference, every flow, without the engine (07 Glass). The gallery draws the
// real view on fixtures; this drives it as a player would, by pointer, by key, by touch and by a
// held pose, and looks at what each press did.
//
//   node src/arcade/ui/checks/reference.mjs --out=<new folder> [--url=http://127.0.0.1:5207]
//
// Pictures and RESULT.json go to --out (never an existing folder). The same flows with the engine
// running behind them are in checks/game.mjs.
import { chromium } from 'playwright';
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', 'http://127.0.0.1:5207');
const out = arg('out', '');
if (!out) { console.error('reference.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`reference.mjs: ${out} exists: give a new folder`); process.exit(2); }
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const ok = (name, cond, detail = null) => { results.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null && detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); };

const browser = await chromium.launch({ headless: true, channel: process.env.PLAYTEST_CHANNEL ?? (process.platform === 'darwin' ? 'chrome' : undefined), args: ['--ignore-gpu-blocklist', '--enable-unsafe-webgpu', '--disable-gpu-watchdog', ...(process.platform === 'darwin' ? ['--use-angle=metal'] : [])] });
const open = async (ctx, board, extra = '') => {
  const page = await ctx.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${url}/src/arcade/ui/gallery/index.html?board=${board}&bare=1&glass=reference&bg=dark&motion=0${extra}`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready() && window.__GALLERY.glass.drawn !== 'css', null, { timeout: 30000 });
  await page.waitForTimeout(500);
  return page;
};
const st = (page) => page.evaluate(() => {
  const q = (s) => document.querySelector(s);
  const a = document.activeElement;
  const cur = q('.rf-nav[aria-current="page"]'), lens = q('.rf-chosen');
  const cr = cur ? cur.getBoundingClientRect() : null, lr = lens && !lens.hidden ? lens.getBoundingClientRect() : null;
  return {
    open: !!q('.ba-shell.is-on .rf'), card: window.__GALLERY.hud.card.open, page: window.__GALLERY.shell.current,
    title: (q('.rf-title span') || {}).textContent || '', chosen: cur ? cur.querySelector('.lab').textContent : null,
    lensOver: cr && lr ? Math.abs((cr.top + cr.height / 2) - (lr.top + lr.height / 2)) < 1.5 : lr === null && cr === null,
    action: (q('.rf-act .lab') || {}).textContent || '', who: (q('.rf-who .n') || {}).textContent || '',
    focusIn: !!(a && a.closest && a.closest('.rf')), focus: a && a !== document.body ? (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 40) : null,
    style: document.documentElement.getAttribute('data-ba-glass'), drawn: document.documentElement.getAttribute('data-ba-glass-draw'),
    compact: !!q('.rf.compact'), regions: window.__GALLERY.glass.regionCount,
  };
});
const nav = (page, label) => page.locator('.rf-nav', { hasText: new RegExp(`^${label}$`) });
const ctl = (page, id, text) => page.locator(`.rf-feed [data-ctl="${id}"] button`, { hasText: new RegExp(`^${text}`) }).first();

try {
  const ctx = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1 });
  let page = await open(ctx, 'today');
  let s = await st(page);
  ok('Today opens in the one view, drawn by the ported material', s.open && s.card === 'today' && s.drawn === 'gpu', s);
  const shape = await page.evaluate(() => ({
    panes: Array.from(document.querySelectorAll('.rf [data-glass]')).map((e) => e.dataset.glass).sort().join(','),
    nested: Array.from(document.querySelectorAll('.rf-feed [data-glass]')).filter((e) => e.dataset.glass !== 'avatar').length + document.querySelectorAll('.rf .ba-seg, .rf .ba-tile, .rf .ba-panel, .rf .ba-sheet, .rf .ba-btn, .rf .stat').length,
    nav: Array.from(document.querySelectorAll('.rf-nav .lab')).map((e) => e.textContent),
    art: (() => { const r = document.querySelector('.rf-art').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
    frame: (() => { const r = document.querySelector('[data-glass="frame"]').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 100) / 100); })(),
  }));
  ok('the six destinations, in order', shape.nav.join('|') === 'Today|Animals|Aircraft and boats|Controls|The log|Help', shape.nav);
  ok('at 1535 x 1024 the artboard is the source\'s, one to one, and its main frame is where the source\'s is', shape.art.join('x') === '1535x1024' && [383.02, 24.94, 1485.21, 1001.62].every((v, i) => Math.abs(shape.frame[i] - v) < 0.03), shape);
  ok('nothing set into a pane has glass of its own (the row pictures\' lenses apart, as the source\'s avatars)', shape.nested === 0, shape.panes);
  ok('the chosen destination is Today, under the blue lens; the one action says Swim', s.chosen === 'Today' && s.lensOver && s.action === 'Swim', s);
  await page.screenshot({ path: join(out, '01-today.jpg'), type: 'jpeg', quality: 88 });

  // ---- every destination by pointer
  for (const [label, title, pg] of [['Animals', 'Animals', 'animals'], ['Aircraft and boats', 'Aircraft and boats', 'craft'], ['Controls', 'Controls', 'controls'], ['The log', 'The log', 'log'], ['Help', 'Help', 'help'], ['Today', 'Today', 'today']]) {
    await nav(page, label).click(); await page.waitForTimeout(250);
    s = await st(page);
    ok(`pointer: ${label} goes there, the lens follows, the focus stays in the view`, s.title === title && s.page === pg && s.chosen === label && s.lensOver && s.focusIn && s.open, { title: s.title, page: s.page, chosen: s.chosen, lens: s.lensOver });
    if (pg !== 'today') await page.screenshot({ path: join(out, `02-${pg}.jpg`), type: 'jpeg', quality: 88 });
  }
  // ---- settings, from the lens in the upper right, and back the same way
  await nav(page, 'Animals').click(); await page.waitForTimeout(200);
  await page.locator('.rf-hit[aria-label="Settings"]').click(); await page.waitForTimeout(250);
  s = await st(page);
  ok('the lens in the upper right opens Settings (no destination is chosen while it is open)', s.title === 'Settings' && s.chosen === null && s.open, s);
  await page.screenshot({ path: join(out, '03-settings.jpg'), type: 'jpeg', quality: 88 });
  const four = await page.locator('.rf-feed [data-ctl="glass"] button').allTextContents();
  ok('Glass Style offers the four, with Astra Reference chosen', four.join('|') === 'Original|Astra|Enhanced|Astra Reference' && await ctl(page, 'glass', 'Astra Reference').getAttribute('aria-pressed') === 'true', four);
  // a choice, a switch and a range each do what they say, and say so
  const size = ctl(page, 'size', 'Larger'); await size.scrollIntoViewIfNeeded(); await size.click(); await page.waitForTimeout(250);
  const k = await page.evaluate(() => ({ pressed: document.querySelector('.rf-feed [data-ctl="size"] [aria-pressed="true"]')?.textContent, focus: document.activeElement?.textContent }));
  ok('a choice: the pressed one is shown and keeps the focus', /^Larger/.test(k.pressed || '') && /^Larger/.test(k.focus || ''), k);
  const sw = page.locator('.rf-feed [role="switch"]').first(); await sw.scrollIntoViewIfNeeded();
  const before = await sw.getAttribute('aria-checked'); await sw.click(); await page.waitForTimeout(200);
  const sw2 = page.locator('.rf-feed [role="switch"]').first();
  ok('a switch flips and says On or Off', (await sw2.getAttribute('aria-checked')) !== before && /^(On|Off)$/.test((await sw2.textContent()) || ''), { before, after: await sw2.getAttribute('aria-checked') });
  const range = page.locator('.rf-feed input[type="range"]').first(); await range.scrollIntoViewIfNeeded();
  const v0 = await range.inputValue(); await range.focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  ok('a range moves by key and the view stays open (the key did not leave the control)', (await range.inputValue()) !== v0 && (await st(page)).open, { v0, v1: await range.inputValue() });
  await page.locator('.rf-hit[aria-label="Settings"]').click(); await page.waitForTimeout(250);
  s = await st(page);
  ok('the lens again goes back to where you were', s.title === 'Animals' && s.chosen === 'Animals', s.title);

  // ---- choosing what to be
  await page.locator('.rf-feed [data-body]').nth(1).click(); await page.waitForTimeout(300);
  s = await st(page);
  const chosenRow = await page.evaluate(() => document.querySelector('.rf-feed [data-body][aria-pressed="true"]')?.dataset.body);
  ok('Animals: one press and you are it; the row and the account frame say so', s.who !== 'Dolphin' && !!chosenRow && s.open, { who: s.who, row: chosenRow });
  await page.locator('.rf-tools .rf-hit', { hasText: 'Aircraft and boats' }).click(); await page.waitForTimeout(250);
  s = await st(page);
  const craft = await page.locator('.rf-feed [data-body]').count();
  ok('Aircraft and boats is its own destination, one press from Animals', s.page === 'craft' && s.chosen === 'Aircraft and boats' && craft > 0, { craft });
  await page.locator('.rf-feed [data-body]').first().click(); await page.waitForTimeout(300);
  const who2 = (await st(page)).who;
  ok('an aircraft or a boat is chosen the same way', who2 !== s.who, { was: s.who, now: who2 });
  await page.screenshot({ path: join(out, '04-craft-chosen.jpg'), type: 'jpeg', quality: 88 });

  // ---- by key
  await nav(page, 'Today').focus();
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  s = await st(page);
  ok('keys: arrows move down the navigation, Enter goes there', s.page === 'craft' || s.page === 'animals', s.page);
  let inside = true;
  for (let i = 0; i < 45; i++) { await page.keyboard.press('Tab'); if (!(await page.evaluate(() => !!document.activeElement?.closest('.rf')))) { inside = false; break; } }
  ok('keys: Tab goes round inside the view and never out of it', inside);
  for (const from of ['Controls', 'The log', 'Help']) {
    await nav(page, from).click(); await page.waitForTimeout(150);
    await page.keyboard.press('Escape'); await page.waitForTimeout(250);
    const closed = (await st(page)).card === 'none';
    ok(`Esc from ${from} goes back to the bay`, closed);
    await page.evaluate(() => window.__GALLERY.hud.card.show({ kind: 'menu', data: { page: 'menu' }, plain: { title: 'Menu' } })); await page.waitForTimeout(200);
  }
  await page.locator('.rf-back').click(); await page.waitForTimeout(250);
  ok('"Back to the bay" does the same as Esc', (await st(page)).card === 'none');
  await page.evaluate(() => window.__GALLERY.hud.card.show({ kind: 'menu', data: { page: 'gear' }, plain: { title: 'Menu' } })); await page.waitForTimeout(250);
  await page.locator('.rf-act').click(); await page.waitForTimeout(250);
  ok('the one action, away from Today, is the way back too', (await st(page)).card === 'none');

  // ---- a change of style with a page open keeps the page and the focus
  await page.evaluate(() => window.__GALLERY.hud.card.show({ kind: 'menu', data: { page: 'gear' }, plain: { title: 'Menu' } })); await page.waitForTimeout(250);
  const astra = ctl(page, 'glass', 'Astra'); await astra.scrollIntoViewIfNeeded(); await astra.click(); await page.waitForTimeout(700);
  const a2 = await page.evaluate(() => ({ style: document.documentElement.getAttribute('data-ba-glass'), card: window.__GALLERY.hud.card.open, side: !!document.querySelector('.ba-side.is-on'), shell: !!document.querySelector('.ba-shell.is-on'), focus: (document.activeElement?.textContent || '').trim() }));
  ok('Settings, Glass Style, Astra: the same page in Tidewater\'s own layout, focus on Astra', a2.style === 'astra' && a2.card === 'menu' && a2.side && !a2.shell && a2.focus === 'Astra', a2);
  await page.screenshot({ path: join(out, '05-same-page-astra.jpg'), type: 'jpeg', quality: 88 });
  await page.locator('.ba-side .ba-seg button[data-v="reference"]').click(); await page.waitForTimeout(700);
  const a3 = await page.evaluate(() => ({ style: document.documentElement.getAttribute('data-ba-glass'), shell: !!document.querySelector('.ba-shell.is-on .rf'), title: document.querySelector('.rf-title span')?.textContent, focus: (document.activeElement?.textContent || '').trim() }));
  ok('and back to Astra Reference: Settings again, focus on Astra Reference', a3.style === 'reference' && a3.shell && a3.title === 'Settings' && a3.focus === 'Astra Reference', a3);
  await page.close();

  // ---- a held pose answers; the ending, the notice, another owner's card
  page = await open(ctx, 'today-body');
  await page.evaluate(() => window.__GALLERY.arms(0)); await page.waitForTimeout(1700);
  await page.evaluate(() => window.__GALLERY.arms(1)); await page.waitForTimeout(350);
  const ring = await page.evaluate(() => !!document.querySelector('.rf-act .ba-hold.is-on'));
  await page.screenshot({ path: join(out, '06-arms-held.jpg'), type: 'jpeg', quality: 88 });
  await page.evaluate(() => window.__GALLERY.arms(0)); await page.waitForTimeout(600);
  const still = (await st(page)).card;
  await page.evaluate(() => window.__GALLERY.arms(1)); await page.waitForTimeout(1400);
  ok('both arms raised fills a ring round the one action; lowering them cancels; held, it starts', ring && still === 'today' && (await st(page)).card === 'none', { ring, still });
  await page.close();
  for (const [board, title, action] of [['ending', 'Today\'s swim', 'Done for now'], ['notice', 'Before you move', 'Ready'], ['plain', 'Welcome back', null], ['credits', 'Credits', 'Back to the bay'], ['log', 'The log', 'Back to the bay']]) {
    page = await open(ctx, board);
    s = await st(page);
    ok(`${board}: drawn in the same view, with its own one action`, s.open && s.title === title && (action === null || s.action === action), { title: s.title, action: s.action });
    await page.screenshot({ path: join(out, `07-${board}.jpg`), type: 'jpeg', quality: 88 });
    if (board === 'ending') {
      await page.keyboard.press('4'); await page.keyboard.press('2'); await page.waitForTimeout(150);
      const picks = await page.evaluate(() => Array.from(document.querySelectorAll('.rf-feed [aria-pressed="true"]')).map((b) => b.textContent));
      ok('the ending: 1 to 5 answers how it felt, then how hard it was', picks.join('|') === 'Good|Light', picks);
      await page.locator('.rf-act').click(); await page.waitForTimeout(250);
      ok('the ending: its one action closes it', (await st(page)).card === 'none');
    }
    await page.close();
  }
  await ctx.close();

  // ---- touch
  const touch = await browser.newContext({ viewport: { width: 1180, height: 820 }, deviceScaleFactor: 2, hasTouch: true, isMobile: false });
  page = await open(touch, 'today');
  await nav(page, 'Help').tap(); await page.waitForTimeout(300);
  s = await st(page);
  const hov = await page.evaluate(() => getComputedStyle(document.querySelector('.rf-nav'), '::before').opacity);
  ok('touch: a tap goes there, and nothing is left looking hovered', s.title === 'Help' && s.chosen === 'Help' && hov === '0', { title: s.title, hov });
  await page.locator('.rf-act').tap(); await page.waitForTimeout(300);
  ok('touch: a tap on the one action goes back to the bay', (await st(page)).card === 'none');
  await page.screenshot({ path: join(out, '08-touch-1180x820.jpg'), type: 'jpeg', quality: 88 });
  await touch.close();

  // ---- smaller windows, larger type, less motion
  for (const [w, h, name] of [[1280, 720, 'a 720p screen'], [1024, 600, 'a small laptop'], [1000, 900, 'a window nearly square'], [820, 1180, 'a tablet held upright'], [3840, 2160, 'a 4K screen']]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page = await open(c, 'gear');
    const fit = await page.evaluate(() => {
      const inWin = (e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5); };
      const all = Array.from(document.querySelectorAll('.rf [data-glass], .rf-nav, .rf-act, .rf-back, .rf-hit[aria-label="Settings"]')).filter((e) => e.offsetParent !== null);
      const row = document.querySelector('.rf-row h3');
      return { inside: all.every(inWin), compact: !!document.querySelector('.rf.compact'), right: !!document.querySelector('aside.rf-right') && getComputedStyle(document.querySelector('aside.rf-right')).display !== 'none', scale: +window.__GALLERY.shell.unit().toFixed(3), rowPx: row ? +(parseFloat(getComputedStyle(row).fontSize) * window.__GALLERY.shell.unit()).toFixed(1) : 0 };
    });
    ok(`${name} (${w} x ${h}): everything is inside the window${w / h < 1.25 ? ', the right column put away' : ''}`, fit.inside && fit.compact === (w / h < 1.25) && fit.right === !(w / h < 1.25), fit);
    await page.screenshot({ path: join(out, `09-${w}x${h}.jpg`), type: 'jpeg', quality: 84 });
    await page.close(); await c.close();
  }
  const big = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1, reducedMotion: 'reduce' });
  page = await open(big, 'gear', '&size=large');
  const lg = await page.evaluate(() => ({ k: getComputedStyle(document.querySelector('.rf-art')).getPropertyValue('--rf-k').trim(), row: parseFloat(getComputedStyle(document.querySelector('.rf-row h3')).fontSize), motion: getComputedStyle(document.querySelector('.rf')).transitionDuration, coat: getComputedStyle(document.querySelector('.rf-hit'), '::before').transitionDuration }));
  ok('the larger reading size makes a pane\'s words a fifth larger', lg.k === '1.2' && lg.row > 20, lg);
  ok('less motion asked for: nothing in the view eases or fades', /^0s/.test(lg.motion) && /^0s/.test(lg.coat), { motion: lg.motion, coat: lg.coat });
  await page.screenshot({ path: join(out, '10-large-text.jpg'), type: 'jpeg', quality: 88 });
  await big.close();

  // ---- no device to draw the glass: the source's CSS coating, marked as a stand-in
  const none = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1 });
  await none.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true }); } catch { /* it stays */ } });
  page = await none.newPage();
  await page.goto(`${url}/src/arcade/ui/gallery/index.html?board=today&bare=1&glass=reference&bg=dark&motion=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready(), null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const fb = await page.evaluate(() => ({ drawn: document.documentElement.getAttribute('data-ba-glass-draw'), pane: getComputedStyle(document.querySelector('.rf-pane:not(.clear)')).backgroundImage !== 'none', open: !!document.querySelector('.ba-shell.is-on .rf'), act: getComputedStyle(document.querySelector('.rf-act')).backgroundImage !== 'none', said: Array.from(document.querySelectorAll('.ba-layer, .ba-layer *')).some((e) => /stand-in/.test(getComputedStyle(e, '::after').content + getComputedStyle(e, '::before').content)) }));
  ok('with no WebGPU the view still works, on the source\'s CSS coating, and says it is a stand-in', fb.drawn === 'fallback' && fb.pane && fb.open && fb.act && fb.said, fb);
  await nav(page, 'Animals').click(); await page.waitForTimeout(250);
  ok('and its navigation works there too', (await st(page)).title === 'Animals');
  await page.screenshot({ path: join(out, '11-css-fallback.jpg'), type: 'jpeg', quality: 88 });
  await none.close();
  ok('no page error in the whole run', errors.length === 0, errors.slice(0, 5));
} catch (e) { ok('the run finished', false, String(e).slice(0, 500)); }
await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ made: new Date().toISOString(), url, passed: results.length - failed.length, failed: failed.length, results, errors }, null, 1));
console.log(failed.length ? `\n${failed.length} failed, ${results.length - failed.length} passed · ${out}` : `\nall passed (${results.length}) · ${out}`);
process.exit(failed.length ? 1 : 0);
