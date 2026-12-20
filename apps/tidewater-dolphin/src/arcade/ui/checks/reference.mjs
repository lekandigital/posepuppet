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
    title: (window.__GALLERY.shell.composition && window.__GALLERY.shell.composition.solo ? (q('.rf-solo h2') || {}).textContent : (q('.rf-title span') || {}).textContent) || '', comp: window.__GALLERY.shell.composition, chosen: cur ? cur.querySelector('.lab').textContent : null,
    lensOver: cr && lr ? Math.abs((cr.top + cr.height / 2) - (lr.top + lr.height / 2)) < 1.5 : lr === null && cr === null,
    action: (q('.rf-act .lab') || {}).textContent || '', who: (window.__GALLERY.shell.composition && window.__GALLERY.shell.composition.account ? (q('.rf-who .n') || {}).textContent : (q('.rf-tile-text b') || {}).textContent) || '',
    focusIn: !!(a && a.closest && a.closest('.rf')), focus: a && a !== document.body ? (a.getAttribute('aria-label') || a.textContent || '').trim().slice(0, 40) : null,
    style: document.documentElement.getAttribute('data-ba-glass'), drawn: document.documentElement.getAttribute('data-ba-glass-draw'),
    compact: !!q('.rf.compact'), regions: window.__GALLERY.glass.regionCount,
  };
});
/** Lekan's test for stacked glass, as a check: take away what is set into a pane, and does the pane still hold
 *  something of its own? Every visible piece of content (words, a picture, a control) is given to the deepest
 *  pane it lies in; a pane left with nothing is only a border round other panes. */
const ownContent = (page) => page.evaluate(() => {
  const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (!e.checkVisibility || e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })); };
  const panes = Array.from(document.querySelectorAll('.rf [data-glass]')).filter(vis).map((e) => { const r = e.getBoundingClientRect(); return { kind: e.dataset.glass, r, area: r.width * r.height, n: 0 }; });
  const give = (r) => { const x = r.left + r.width / 2, y = r.top + r.height / 2; let best = null; for (const p of panes) if (x >= p.r.left && x <= p.r.right && y >= p.r.top && y <= p.r.bottom && (!best || p.area < best.area)) best = p; if (best) best.n++; };
  const walk = document.createTreeWalker(document.querySelector('.rf'), NodeFilter.SHOW_TEXT);
  for (let n = walk.nextNode(); n; n = walk.nextNode()) { if (!n.textContent.trim() || !n.parentElement || !vis(n.parentElement)) continue; const rg = document.createRange(); rg.selectNodeContents(n); const r = rg.getBoundingClientRect(); if (r.width > 1) give(r); }
  for (const e of Array.from(document.querySelectorAll('.rf svg, .rf img, .rf input, .rf .rf-g'))) if (vis(e) && !e.closest('.ba-hold')) give(e.getBoundingClientRect());
  const holds = new Set(['frame', 'nav', 'account', 'panel0', 'panel1', 'panel2', 'panel3', 'tile', 'square']);
  return { panes: panes.map((p) => p.kind).sort().join(','), empty: panes.filter((p) => holds.has(p.kind) && p.n === 0).map((p) => p.kind), depth: (() => { let d = 0; for (const p of panes) { let k = 0; for (const o of panes) if (o !== p && holds.has(o.kind) && o.r.left <= p.r.left + 1 && o.r.top <= p.r.top + 1 && o.r.right >= p.r.right - 1 && o.r.bottom >= p.r.bottom - 1) k++; d = Math.max(d, k + 1); } return d; })() };
});
const nav = (page, label) => page.locator('.rf-nav', { hasText: new RegExp(`^${label}$`) });
const ctl = (page, id, text) => page.locator(`.rf-feed [data-ctl="${id}"] button`, { hasText: new RegExp(`^${text}`) }).first();

try {
  const ctx = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1 });
  let page = await open(ctx, 'today');
  let s = await st(page);
  ok('Today opens in the one view, drawn by the ported material', s.open && s.card === 'today' && s.drawn === 'gpu', s);
  const shape = await page.evaluate(() => ({
    nav: Array.from(document.querySelectorAll('.rf-nav .lab')).map((e) => e.textContent),
    art: (() => { const r = document.querySelector('.rf-art').getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; })(),
    frame: (() => { const r = document.querySelector('[data-glass="frame"]').getBoundingClientRect(); return [r.left, r.top, r.right, r.bottom].map((v) => Math.round(v * 100) / 100); })(),
  }));
  ok('the six destinations, in order', shape.nav.join('|') === 'Today|Animals|Aircraft and boats|Controls|The log|Help', shape.nav);
  ok('Today is the whole of the source\'s arrangement: at 1535 x 1024 its artboard one to one, its main frame where the source\'s is', s.comp.nav && s.comp.account && s.comp.lead && s.comp.side && s.comp.foot && shape.art.join('x') === '1535x1024' && [383.02, 24.94, 1485.21, 1001.62].every((v, i) => Math.abs(shape.frame[i] - v) < 0.03), { comp: s.comp, ...shape });
  let own = await ownContent(page);
  ok('Today: every pane carries something of its own, four deep (frame, side pane, feature tile, picture)', own.empty.length === 0 && own.depth >= 4, own);
  ok('the chosen destination is Today, under the blue lens; the one action says Swim', s.chosen === 'Today' && s.lensOver && s.action === 'Swim', s);
  await page.screenshot({ path: join(out, '01-today.jpg'), type: 'jpeg', quality: 88 });

  // ---- every destination by pointer
  for (const [label, title, pg] of [['Animals', 'Animals', 'animals'], ['Aircraft and boats', 'Aircraft and boats', 'craft'], ['Controls', 'Controls', 'controls'], ['The log', 'The log', 'log'], ['Help', 'Help', 'help'], ['Today', 'Today', 'today']]) {
    await nav(page, label).click(); await page.waitForTimeout(250);
    s = await st(page);
    ok(`pointer: ${label} goes there, the lens follows, the focus stays in the view`, s.title === title && s.page === pg && s.chosen === label && s.lensOver && s.focusIn && s.open, { title: s.title, page: s.page, chosen: s.chosen, lens: s.lensOver });
    if (pg !== 'today') await page.screenshot({ path: join(out, `02-${pg}.jpg`), type: 'jpeg', quality: 88 });
    own = await ownContent(page);
    ok(`${label}: no pane is only a border round other panes`, own.empty.length === 0, own);
    if (pg !== 'today') ok(`${label}: the navigation and the frame, without the account frame it has no use for`, s.comp.nav && !s.comp.account && !s.comp.solo, s.comp);
  }
  // ---- settings, from the lens in the upper right, and back the same way
  await nav(page, 'Animals').click(); await page.waitForTimeout(200);
  await page.locator('.rf-hit[aria-label="Settings"]').click(); await page.waitForTimeout(250);
  s = await st(page);
  ok('the lens in the upper right opens Settings (no destination is chosen while it is open)', s.title === 'Settings' && s.chosen === null && s.open, s);
  own = await ownContent(page);
  ok('Settings: the large pane and the pane beside it each carry settings of their own', own.empty.length === 0 && s.comp.side && (await page.locator('.rf-side [data-ctl]').count()) > 0 && (await page.locator('.rf-feed [data-ctl]').count()) > 0, own);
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
  ok('Animals: one press and you are it; the row and the feature beside the list say so', s.who !== 'Dolphin' && !!chosenRow && s.open, { who: s.who, row: chosenRow });
  await nav(page, 'Aircraft and boats').click(); await page.waitForTimeout(250);
  s = await st(page);
  const craft = await page.locator('.rf-feed [data-body]').count();
  ok('Aircraft and boats is its own destination, one press from anywhere', s.page === 'craft' && s.chosen === 'Aircraft and boats' && craft > 0, { craft });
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
  for (const [board, title, action, want] of [['ending', 'Today\'s swim', 'Done for now', 'frame'], ['notice', 'Make a little room', 'Ready', 'solo'], ['plain', 'Welcome back', null, 'solo'], ['credits', 'Credits', 'Back to the bay', 'nav'], ['log', 'The log', 'Back to the bay', 'nav']]) {
    page = await open(ctx, board);
    s = await st(page);
    ok(`${board}: drawn in the same view, with its own one action`, s.open && s.title === title && (action === null || s.action === action), { title: s.title, action: s.action });
    own = await ownContent(page);
    const made = want === 'solo' ? s.comp.solo && own.panes.split(',').filter((k) => k !== 'avatar').join() === 'panel0' : want === 'frame' ? !s.comp.nav && !s.comp.solo && !s.comp.account : s.comp.nav;
    ok(`${board}: ${want === 'solo' ? 'one standalone pane, nothing round it' : want === 'frame' ? 'one frame with its panes and the action in its own foot, no navigation' : 'the navigation and the frame'}; every pane with something of its own`, made && own.empty.length === 0, { comp: s.comp, ...own });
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
  let allControls = null;
  for (const [w, h, name] of [[1280, 720, 'a 720p screen'], [1024, 600, 'a small laptop'], [1000, 900, 'a window nearly square'], [820, 1180, 'a tablet held upright'], [3840, 2160, 'a 4K screen']]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page = await open(c, 'gear');
    const fit = await page.evaluate(() => {
      const inWin = (e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5); };
      const all = Array.from(document.querySelectorAll('.rf [data-glass], .rf-nav, .rf-act, .rf-back, .rf-hit[aria-label="Settings"]')).filter((e) => e.getBoundingClientRect().width > 0);
      const row = document.querySelector('.rf-row h3');
      const shown = (e) => e.getBoundingClientRect().width > 0;
      return { inside: all.every(inWin), compact: !!document.querySelector('.rf.compact'), right: window.__GALLERY.shell.composition.side, controls: Array.from(document.querySelectorAll('.rf [data-ctl]')).filter(shown).length, scale: +window.__GALLERY.shell.unit().toFixed(3), rowPx: row ? +(parseFloat(getComputedStyle(row).fontSize) * window.__GALLERY.shell.unit()).toFixed(1) : 0 };
    });
    if (allControls === null) allControls = fit.controls;
    ok(`${name} (${w} x ${h}): everything is inside the window${w / h < 1.25 ? ', the side column put away and every setting it carried now in the large pane' : ''}`, fit.inside && fit.compact === (w / h < 1.25) && fit.right === !(w / h < 1.25) && fit.controls === allControls && allControls > 8, fit);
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
