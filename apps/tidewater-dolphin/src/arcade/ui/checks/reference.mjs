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
  const curs = Array.from(document.querySelectorAll('.rf-nav[aria-current="page"]')), cur = curs[0] || null;
  // (anything in the navigation that is a pill: a lens, a piece of glass, or a row with a face or a border of its own)
  const pills = Array.from(document.querySelectorAll('.rf-navlist .rf-lens, .rf-navlist [data-glass], .rf-chosen, .rf-act.twitter')).filter((e) => e.getBoundingClientRect().width > 0).length
    + Array.from(document.querySelectorAll('.rf-navlist > button')).filter((b) => { const c = getComputedStyle(b), d = getComputedStyle(b, '::before'); return c.backgroundImage !== 'none' || c.backgroundColor !== 'rgba(0, 0, 0, 0)' || parseFloat(c.borderTopWidth) > 0 || c.boxShadow !== 'none' || (d.content !== 'none' && d.content !== 'normal' && parseFloat(d.opacity) > 0); }).length;
  const prim = Array.from(document.querySelectorAll('.rf [data-primary]')).filter((e) => e.getBoundingClientRect().width > 0);
  const lined = cur ? /underline/.test(getComputedStyle(cur.querySelector('.lab')).textDecorationLine) : false;
  const others = Array.from(document.querySelectorAll('.rf-nav:not([aria-current])')).filter((b) => !b.matches(':hover')).some((b) => /underline/.test(getComputedStyle(b.querySelector('.lab')).textDecorationLine));
  return {
    open: !!q('.ba-shell.is-on .rf'), card: window.__GALLERY.hud.card.open, page: window.__GALLERY.shell.current,
    title: (window.__GALLERY.shell.composition && window.__GALLERY.shell.composition.solo ? (q('.rf-solo h2') || {}).textContent : (q('.rf-title span') || {}).textContent) || '', comp: window.__GALLERY.shell.composition, chosen: cur ? cur.querySelector('.lab').textContent : null,
    // one row at most says it is the present page, by the line under its word; no other row is underlined; no pill anywhere in the panel
    marked: curs.length <= 1 && (cur ? lined : true) && !others && pills === 0, currents: curs.length, pills,
    action: prim[0] ? ((prim[0].querySelector('.cap, .lab, span:not(.rf-ico):not(.vis)') || prim[0]).textContent || '').trim() : '', primaries: prim.length, who: (window.__GALLERY.shell.composition && window.__GALLERY.shell.composition.account ? (q('.rf-who .n') || {}).textContent : (q('.rf-tile-text b') || {}).textContent) || '',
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
  const panes = Array.from(document.querySelectorAll('.rf [data-glass]:not([data-glass="well"])')).filter(vis).map((e) => { const r = e.getBoundingClientRect(); return { kind: e.dataset.glass, r, area: r.width * r.height, n: 0 }; });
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
  ok('the chosen destination is Today: its own row says so with a line under its word, and nothing is laid over it (no lens, no pill); the one action says Swim', s.chosen === 'Today' && s.currents === 1 && s.marked && s.action === 'Swim' && s.primaries === 1, s);
  // ---- the Astra composer's pair, together: the dropdown and the small action beside it
  const pair = await page.evaluate(() => { const k = window.__GALLERY.shell.unit(); const r = (e) => { const b = e.getBoundingClientRect(); return { x: b.left / k, w: b.width / k, h: b.height / k, r: b.right / k }; }; const p = r(document.querySelector('.rf-pill')), g = r(document.querySelector('.rf-go')); const pill = document.querySelector('.rf-pill'); return { pill: [Math.round(p.w), Math.round(p.h)], go: [Math.round(g.w), Math.round(g.h)], gap: Math.round(g.x - p.r), tag: pill.tagName, popup: pill.getAttribute('aria-haspopup'), expanded: pill.getAttribute('aria-expanded'), caret: !!pill.querySelector('.chev svg'), cap: document.querySelector('.rf-pill .cap').textContent, text: !!document.querySelector('.rf-lead .rf-composer h2'), old: Array.from(document.querySelectorAll('.rf-act, .rf-chosen')).filter((e) => e.getBoundingClientRect().width > 0).length }; });
  ok('Today has the composer: its text area, the dropdown (135 x 42) and the small action (87 x 42) 14 apart', pair.text && pair.pill.join('x') === '135x42' && pair.go.join('x') === '87x42' && pair.gap === 14, pair);
  ok('the source\'s blue lens on the left and its large blue action are not in the layout', pair.old === 0, pair.old);
  // the dropdown: the source's own menu, opened by the pill with its caret
  const paneRect = () => page.evaluate(() => { const r = document.querySelector('.rf-pane[data-glass="panel0"]').getBoundingClientRect(), f = document.querySelector('.rf-pane[data-glass="panel1"]').getBoundingClientRect(); return [r.left, r.top, r.width, r.height, f.left, f.top, f.width, f.height].map((v) => +v.toFixed(2)).join(); });
  const panes0 = await paneRect();
  const menuState = () => page.evaluate(() => { const m = document.querySelector('.rf-pop'); const pill = document.querySelector('.rf-pill'); if (!m) return { open: false, expanded: pill.getAttribute('aria-expanded'), focusOnPill: document.activeElement === pill, card: window.__GALLERY.hud.card.open }; const opts = Array.from(m.querySelectorAll('.rf-opt')); const mr = m.getBoundingClientRect(); const heads = Array.from(m.querySelectorAll('h3')).map((h) => { let n = 0; for (let e = h.nextElementSibling; e && e.tagName === 'BUTTON'; e = e.nextElementSibling) n++; return `${h.textContent}:${n}`; }); return { open: true, heads, on: opts.filter((o) => o.getAttribute('aria-pressed') === 'true').map((o) => o.textContent), focus: (document.activeElement?.textContent || '').trim(), focusIn: m.contains(document.activeElement), expanded: pill.getAttribute('aria-expanded'), role: m.getAttribute('role'), inside: mr.left >= 0 && mr.top >= 0 && mr.right <= innerWidth && mr.bottom <= innerHeight, opacity: +getComputedStyle(m).opacity, anim: getComputedStyle(m).animationName, card: window.__GALLERY.hud.card.open }; });
  await page.locator('.rf-pill').click();
  const early = await menuState();
  await page.waitForTimeout(450);
  let menu = await menuState();
  ok('the dropdown is a real control with its caret: it opens the source\'s own menu, holding the animals and the craft, the one you are marked and under the focus', pair.tag === 'BUTTON' && pair.caret && pair.popup === 'dialog' && menu.open && menu.role === 'dialog' && menu.heads.length === 2 && /^Animals:[1-9]/.test(menu.heads[0]) && /^Aircraft and boats:[1-9]/.test(menu.heads[1]) && menu.on.join() === 'Dolphin' && menu.focus === 'Dolphin' && menu.expanded === 'true' && menu.inside && pair.cap === 'Dolphin', { ...pair, ...menu });
  ok('it opens on a fade (not yet whole at once, whole 450 ms on) and the panes under it keep their place', early.open && early.anim === 'rf-appear' && early.opacity < 1 && menu.opacity === 1 && (await paneRect()) === panes0, { early: early.opacity, after: menu.opacity });
  await page.screenshot({ path: join(out, '01b-menu.jpg'), type: 'jpeg', quality: 88 });
  await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowDown'); await page.keyboard.press('ArrowUp');
  const walked = await menuState();
  await page.keyboard.press('Escape'); await page.waitForTimeout(150);
  menu = await menuState();
  ok('its keys: the arrows walk its choices; Esc puts it away, gives the focus back to the pill and leaves the page open', walked.open && walked.focusIn && walked.focus !== 'Dolphin' && !menu.open && menu.focusOnPill && menu.expanded === 'false' && menu.card === 'today', { walked: walked.focus, ...menu });
  await page.locator('.rf-pill').click(); await page.waitForTimeout(200);
  await page.mouse.click(700, 600); await page.waitForTimeout(150);
  ok('a press anywhere else puts it away too', !(await menuState()).open);
  await page.locator('.rf-pill').click(); await page.waitForTimeout(250);
  await page.locator('.rf-pop-body h3:nth-of-type(2) + .rf-opt').click(); await page.waitForTimeout(700);
  s = await st(page);
  const cap2 = await page.evaluate(() => ({ cap: document.querySelector('.rf-pill .cap').textContent, menu: !!document.querySelector('.rf-pop'), focusOnPill: document.activeElement === document.querySelector('.rf-pill') }));
  ok('choosing a craft there makes you it, and the action beside it says what it does; the menu is away and the focus back on the pill', cap2.cap !== 'Dolphin' && /^(Fly|Row)$/.test(s.action) && s.primaries === 1 && !cap2.menu && cap2.focusOnPill, { ...cap2, action: s.action });
  await page.locator('.rf-pill').click(); await page.waitForTimeout(250);
  await page.locator('.rf-pop .rf-opt[data-v="dolphin"]').click(); await page.waitForTimeout(500);
  await page.screenshot({ path: join(out, '01-today.jpg'), type: 'jpeg', quality: 88 });

  // ---- every destination by pointer
  for (const [label, title, pg] of [['Animals', 'Animals', 'animals'], ['Aircraft and boats', 'Aircraft and boats', 'craft'], ['Controls', 'Controls', 'controls'], ['The log', 'The log', 'log'], ['Help', 'Help', 'help'], ['Today', 'Today', 'today']]) {
    await nav(page, label).click(); await page.waitForTimeout(900);
    s = await st(page);
    ok(`pointer: ${label} goes there, its row is the one marked, the focus stays in the view`, s.title === title && s.page === pg && s.chosen === label && s.currents === 1 && s.marked && s.focusIn && s.open, { title: s.title, page: s.page, chosen: s.chosen, lens: s.lensOver });
    if (pg !== 'today') await page.screenshot({ path: join(out, `02-${pg}.jpg`), type: 'jpeg', quality: 88 });
    own = await ownContent(page);
    ok(`${label}: no pane is only a border round other panes`, own.empty.length === 0, own);
    if (pg !== 'today') ok(`${label}: the navigation and the frame, without the account frame it has no use for`, s.comp.nav && !s.comp.account && !s.comp.solo, s.comp);
  }
  // ---- settings, from the lens in the upper right, and back the same way
  await nav(page, 'Animals').click(); await page.waitForTimeout(200);
  await page.locator('.rf-hit[aria-label="Settings"]').click(); await page.waitForTimeout(250);
  s = await st(page);
  ok('the gear in the upper right opens Settings (no destination is marked while it is open, and still no pill)', s.title === 'Settings' && s.chosen === null && s.currents === 0 && s.marked && s.open, s);
  own = await ownContent(page);
  ok('Settings: the large pane and the pane beside it each carry settings of their own', own.empty.length === 0 && s.comp.side && (await page.locator('.rf-side [data-ctl]').count()) > 0 && (await page.locator('.rf-feed [data-ctl]').count()) > 0, own);
  await page.screenshot({ path: join(out, '03-settings.jpg'), type: 'jpeg', quality: 88 });
  const four = await page.locator('.rf-feed [data-ctl="glass"] button').allTextContents();
  ok('Glass Style offers the four, with Astra Reference chosen', four.join('|') === 'Original|Astra|Enhanced|Astra Reference' && await ctl(page, 'glass', 'Astra Reference').getAttribute('aria-pressed') === 'true', four);
  // a choice, a switch and a range each do what they say, and say so
  const size = ctl(page, 'size', 'Larger'); await size.scrollIntoViewIfNeeded(); await size.click(); await page.waitForTimeout(250);
  const k = await page.evaluate(() => ({ pressed: document.querySelector('.rf-feed [data-ctl="size"] [aria-pressed="true"]')?.textContent, focus: document.activeElement?.textContent }));
  ok('a choice: the pressed one is shown and keeps the focus', /^Larger/.test(k.pressed || '') && /^Larger/.test(k.focus || ''), k);
  const swOff = page.locator('.rf-feed [data-ctl="sound"] button', { hasText: /^Off$/ }); await swOff.scrollIntoViewIfNeeded(); await swOff.click(); await page.waitForTimeout(300);
  const swNow = await page.evaluate(() => document.querySelector('.rf-feed [data-ctl="sound"] [aria-pressed="true"]')?.textContent);
  ok('a switch is the same lens over Off and On', swNow === 'Off', swNow);
  await page.locator('.rf-feed [data-ctl="sound"] button', { hasText: /^On$/ }).click(); await page.waitForTimeout(200);
  const range = page.locator('.rf-feed input[type="range"]').first(); await range.scrollIntoViewIfNeeded();
  const v0 = await range.inputValue(); await range.focus(); await page.keyboard.press('ArrowLeft'); await page.keyboard.press('ArrowLeft');
  ok('a range moves by key and the view stays open (the key did not leave the control)', (await range.inputValue()) !== v0 && (await st(page)).open, { v0, v1: await range.inputValue() });
  await page.locator('.rf-hit[aria-label="Settings"]').click(); await page.waitForTimeout(250);
  s = await st(page);
  ok('the lens again goes back to where you were', s.title === 'Animals' && s.chosen === 'Animals', s.title);

  // ---- choosing what to be
  await page.locator('.rf-feed [data-be]').first().click(); await page.waitForTimeout(300);
  s = await st(page);
  const chosenRow = await page.evaluate(() => document.querySelector('.rf-feed [data-body][data-current="true"]')?.dataset.body);
  ok('Animals: one press and you are it; the row and the feature beside the list say so', s.who !== 'Dolphin' && !!chosenRow && s.open, { who: s.who, row: chosenRow });
  await nav(page, 'Aircraft and boats').click(); await page.waitForTimeout(250);
  s = await st(page);
  const craft = await page.locator('.rf-feed [data-body]').count();
  ok('Aircraft and boats is its own destination, one press from anywhere', s.page === 'craft' && s.chosen === 'Aircraft and boats' && craft > 0, { craft });
  await page.locator('.rf-feed [data-be]').first().click(); await page.waitForTimeout(300);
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
  await nav(page, 'Controls').click(); await page.waitForTimeout(300);
  const backIs = await page.evaluate(() => { const b = document.querySelector('.rf-back'); return { primary: b.hasAttribute('data-primary'), ready: b.classList.contains('ready'), word: b.textContent.trim(), name: b.getAttribute('aria-label') }; });
  await page.locator('.rf-back').click(); await page.waitForTimeout(250);
  ok('the way back is the source\'s small button beside the gear ("Back", named "Back to the bay"); where a page has no composer it is the page\'s one action, and it does the same as Esc', backIs.primary && backIs.ready && backIs.word === 'Back' && backIs.name === 'Back to the bay' && (await st(page)).card === 'none', backIs);
  await page.evaluate(() => window.__GALLERY.hud.card.show({ kind: 'menu', data: { page: 'gear' }, plain: { title: 'Menu' } })); await page.waitForTimeout(250);
  await page.keyboard.press('Enter'); await page.waitForTimeout(250);
  ok('Enter, away from Today, is the way back (its one action)', (await st(page)).card === 'none');

  // ---- the Hubs lens under a hand: Settings, What you read while moving
  await page.evaluate(() => window.__GALLERY.hud.card.show({ kind: 'menu', data: { page: 'gear' }, plain: { title: 'Menu' } })); await page.waitForTimeout(900);
  // (a grid behind it, so that bending can be told from blur, shade or brightness)
  await page.evaluate(() => { const c = document.createElement('canvas'); c.width = 1535; c.height = 1024; const g = c.getContext('2d'); g.fillStyle = '#d9e8f5'; g.fillRect(0, 0, 1535, 1024); g.fillStyle = '#0b3d78'; for (let x = 0; x < 1535; x += 7) g.fillRect(x, 0, 2, 1024); return window.__GALLERY.backdrop(c.toDataURL()); });
  await page.waitForTimeout(500);
  const sizeGroup = page.locator('.rf-feed [data-ctl="size"]');
  await sizeGroup.scrollIntoViewIfNeeded();
  await page.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Standard/ }).click(); await page.waitForTimeout(1100);
  const geo = () => page.evaluate(() => { const g = document.querySelector('.rf-feed [data-ctl="size"]'); const l = g.querySelector('.rf-lens').getBoundingClientRect(); const b = Array.from(g.querySelectorAll('button')).map((e) => { const r = e.getBoundingClientRect(); return { c: r.left + r.width / 2, w: r.width, t: e.textContent, on: e.getAttribute('aria-pressed') === 'true' }; }); return { lens: { c: l.left + l.width / 2, w: l.width, h: l.height, x: l.left, y: l.top }, b, k: parseFloat(g.querySelector('.rf-lens').dataset.k), size: document.documentElement.getAttribute('data-ba-size') || 'standard' }; });
  let g0 = await geo();
  ok('the lens is the source\'s: 46 high, the chosen label\'s width plus 8, centred on it, 0.020 at rest', Math.abs(g0.lens.h - 46) < 0.6 && Math.abs(g0.lens.w - (g0.b[0].w + 8)) < 0.8 && Math.abs(g0.lens.c - g0.b[0].c) < 0.8 && Math.abs(g0.k - 0.02) < 0.0006 && g0.b[0].on, g0);
  // Where the grid's lines are seen in a strip of the page. A button's face is opaque, so none shows inside the lens, at rest or
  // held; the frame is glass, so they show at its rim, bent while "Glass that bends the light" is on and straight when it is off.
  const linesAt = async (clip) => { const png = await page.screenshot({ clip, type: 'png' }); return page.evaluate(async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const x = c.getContext('2d'); x.drawImage(im, 0, 0); const d = x.getImageData(0, 0, c.width, c.height).data; const col = []; for (let i = 0; i < c.width; i++) { let s = 0; for (let j = 0; j < c.height; j++) { const o = (j * c.width + i) * 4; s += d[o] + d[o + 1] + d[o + 2]; } col.push(s / (c.height * 3)); } const mins = []; for (let i = 1; i < col.length - 1; i++) if (col[i] < col[i - 1] && col[i] <= col[i + 1]) { const a = col[i - 1], b = col[i], cc = col[i + 1]; mins.push(+(i + 0.5 * (a - cc) / (a - 2 * b + cc)).toFixed(2)); } return { mins, mean: +(col.reduce((p, q) => p + q, 0) / col.length).toFixed(1), range: +(Math.max(...col) - Math.min(...col)).toFixed(1) }; }, png.toString('base64')); };
  const inLens = async () => { const g = await geo(); return linesAt({ x: Math.round(g.lens.x) + 7, y: Math.round(g.lens.y + g.lens.h / 2) - 3, width: 15, height: 6 }); };
  const rimClip = await page.evaluate(() => { const b = document.querySelector('.rf-pane[data-glass="frame"]').getBoundingClientRect(); return { x: Math.round(b.left) - 3, y: Math.round(b.top + b.height * 0.42), width: 22, height: 6 }; });
  const lineAt = () => linesAt(rimClip);
  const restIn = await inLens();
  const rest = await lineAt();
  await page.screenshot({ path: join(out, '12-lens-rest.png'), clip: { x: g0.lens.x - 40, y: g0.lens.y - 20, width: 320, height: g0.lens.h + 40 } });
  await page.mouse.move(g0.lens.c, g0.lens.y + g0.lens.h / 2); await page.mouse.down(); await page.waitForTimeout(700);
  const heldK = (await geo()).k;
  const held = await lineAt();
  const heldIn = await inLens();
  await page.screenshot({ path: join(out, '12-lens-held.png'), clip: { x: g0.lens.x - 40, y: g0.lens.y - 20, width: 320, height: g0.lens.h + 40 } });
  ok('held, its strength eases up to 0.042', Math.abs(heldK - 0.042) < 0.002, heldK);
  const shift = (a, b) => { const n = Math.min(a.mins.length, b.mins.length); let m = 0; for (let i = 0; i < n; i++) m = Math.max(m, Math.abs(a.mins[i] - b.mins[i])); return +m.toFixed(2); };
  ok('the lens\'s face is opaque: nothing of the grid behind it shows inside it, at rest or held (the glass of the frame beside it still shows the grid)', restIn.range < 9 && heldIn.range < 9 && rest.range > 25 && rest.mins.length >= 1, { insideAtRest: restIn.range, insideHeld: heldIn.range, atTheFramesRim: rest.range, lines: rest.mins });
  // slide it across, look half way, and let go
  const sizes = await page.evaluate(() => { window.__sizes = []; new MutationObserver(() => window.__sizes.push(document.documentElement.getAttribute('data-ba-size') || 'standard')).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ba-size'] }); return true; });
  const to = g0.b[1].c;
  for (let i = 1; i <= 8; i++) { await page.mouse.move(g0.lens.c + (to - g0.lens.c) * i / 8 * 0.5, g0.lens.y + g0.lens.h / 2); await page.waitForTimeout(16); }
  const mid = await geo();
  await page.screenshot({ path: join(out, '12-lens-mid-drag.png'), clip: { x: g0.lens.x - 40, y: g0.lens.y - 20, width: 320, height: g0.lens.h + 40 } });
  for (let i = 5; i <= 8; i++) { await page.mouse.move(g0.lens.c + (to - g0.lens.c) * i / 8 + 3, g0.lens.y + g0.lens.h / 2); await page.waitForTimeout(16); }
  await page.mouse.up(); await page.waitForTimeout(1100);
  const g1 = await geo();
  // (the larger type moved the row: the picture is taken where the group is now)
  await page.screenshot({ path: join(out, '12-lens-settled.png'), clip: { x: g1.b[0].c - g1.b[0].w / 2 - 44, y: g1.lens.y - 20, width: 320, height: g1.lens.h + 40 } });
  const changes = await page.evaluate(() => window.__sizes);
  ok('grabbed and slid, it follows the hand (half way at half way) and is still held', mid.lens.c > g0.lens.c + 8 && mid.lens.c < to - 8 && mid.k > 0.035 && mid.size === 'standard', { c: mid.lens.c, k: mid.k });
  ok('let go, it settles over the nearest label, which is chosen once, and eases back to rest', g1.b[1].on && Math.abs(g1.lens.c - g1.b[1].c) < 1 && Math.abs(g1.k - 0.02) < 0.001 && g1.size === 'large' && changes.length === 1, { c: g1.lens.c, want: g1.b[1].c, k: g1.k, changes });
  // back by a click on the label; a drag that is cancelled changes nothing; quick reversals end on the last
  await page.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Standard/ }).click(); await page.waitForTimeout(1000);
  const g2 = await geo();
  ok('a click on a label sends the lens there on its spring', g2.b[0].on && Math.abs(g2.lens.c - g2.b[0].c) < 1 && g2.size === 'standard', { c: g2.lens.c });
  await page.mouse.move(g2.lens.c, g2.lens.y + g2.lens.h / 2); await page.mouse.down(); await page.mouse.move(g2.b[1].c, g2.lens.y + g2.lens.h / 2, { steps: 6 });
  await page.evaluate(() => document.querySelector('.rf-feed [data-ctl="size"]').dispatchEvent(new PointerEvent('pointercancel', { bubbles: true })));
  await page.mouse.up(); await page.waitForTimeout(900);
  const g3 = await geo();
  ok('a drag that is cancelled goes back and chooses nothing', g3.b[0].on && g3.size === 'standard' && Math.abs(g3.lens.c - g3.b[0].c) < 1.5, { size: g3.size, c: g3.lens.c });
  for (const t of ['Larger', 'Standard', 'Larger', 'Standard', 'Larger']) { await page.locator('.rf-feed [data-ctl="size"] button', { hasText: new RegExp('^' + t) }).click(); await page.waitForTimeout(60); }
  await page.waitForTimeout(1100);
  const g4 = await geo();
  ok('five quick reversals end on the last one, the lens over it', g4.b[1].on && g4.size === 'large' && Math.abs(g4.lens.c - g4.b[1].c) < 1.5, { c: g4.lens.c, want: g4.b[1].c });
  await page.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Standard/ }).click(); await page.waitForTimeout(900);
  // "Glass that bends the light": off is the same glass, flat, at once
  g0 = await geo();
  const on = await lineAt();
  await page.locator('.rf-feed [data-ctl="liquid"] button', { hasText: /^Off$/ }).click(); await page.waitForTimeout(700);
  g0 = await geo();
  const off = await lineAt();
  await page.screenshot({ path: join(out, '12-lens-bending-off.png'), clip: { x: g0.lens.x - 40, y: g0.lens.y - 20, width: 320, height: g0.lens.h + 40 } });
  ok('"Glass that bends the light" off reaches the renderer at once: the same lines are straight again', shift(on, off) >= 0.4 && (await page.evaluate(() => document.documentElement.getAttribute('data-ba-liquid'))) === 'off', { on: on.mins, off: off.mins, moved: shift(on, off) });
  await page.locator('.rf-feed [data-ctl="liquid"] button', { hasText: /^On$/ }).click(); await page.waitForTimeout(500);
  const on2 = await lineAt();
  ok('and on again bends them again', shift(on2, off) >= 0.4, { moved: shift(on2, off) });

  // ---- the liquid shape of the same lens (the liquid toggle's press, stretch and recovery; one piece of glass throughout)
  const lensSel = '.rf-feed [data-ctl="size"] .rf-lens';
  const trace = (ms) => page.evaluate(({ ms, lensSel }) => new Promise((res) => { const rows = []; const t0 = performance.now(); let el0 = null, swaps = 0; const f = () => { const l = document.querySelector(lensSel); if (l) { if (el0 && l !== el0) swaps++; el0 = l; const r = l.getBoundingClientRect(); rows.push({ t: Math.round(performance.now() - t0), c: +(r.left + r.width / 2).toFixed(1), w: +r.width.toFixed(1), h: +r.height.toFixed(1), a: parseFloat(l.dataset.a), k: parseFloat(l.dataset.k) }); } if (performance.now() - t0 < ms) requestAnimationFrame(f); else res({ rows, swaps }); }; requestAnimationFrame(f); }), { ms, lensSel });
  const span = (rows, key) => ({ min: Math.min(...rows.map((r) => r[key])), max: Math.max(...rows.map((r) => r[key])) });
  const cropRest = async () => { const g = await geo(); return page.screenshot({ type: 'png', clip: { x: Math.round(g.b[0].c - g.b[0].w / 2) - 30, y: Math.round(g.lens.y) - 24, width: Math.round(g.b[1].c + g.b[1].w / 2 - (g.b[0].c - g.b[0].w / 2)) + 60, height: Math.round(g.lens.h) + 48 } }); };
  const differing = (a, b) => page.evaluate(async ([x, y]) => { const load = async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }; const p = await load(x), q = await load(y); let n = 0, worst = 0; for (let i = 0; i < p.length; i += 4) { const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); if (d > 0) n++; if (d > worst) worst = d; } return { n, worst, of: p.length / 4 }; }, [a.toString('base64'), b.toString('base64')]);
  await page.mouse.move(700, 900); await page.waitForTimeout(900);
  g0 = await geo();
  const restPic = await cropRest();
  const restPic2 = await cropRest();
  // press and hold still: it swells on the demo's bounce (past its held size, then back to it), clears and lights; held still it is not as it rests
  let tr = trace(1500);
  await page.mouse.move(g0.lens.c, g0.lens.y + g0.lens.h / 2); await page.mouse.down(); await page.waitForTimeout(950);
  const heldPic = await cropRest();
  const heldGeo = await geo();
  await page.waitForTimeout(700);
  let got = await tr;
  const pk = span(got.rows, 'h'), pa = span(got.rows, 'a');
  const lateHeld = got.rows.filter((r) => r.t > 1000);
  ok('pressed, it swells on the liquid toggle\'s bounce: past its held size (1.4 of the way), then back to 8 px a side larger, and stays so while held', pk.max > 46 + 16 * 1.2 && pk.max < 46 + 16 * 1.5 && Math.abs(lateHeld[lateHeld.length - 1].h - 62) < 0.8 && Math.abs(lateHeld[lateHeld.length - 1].w - (g0.lens.w + 16)) < 0.8 && pa.max > 1.2 && Math.abs(lateHeld[lateHeld.length - 1].a - 1) < 0.02, { peakH: pk.max, heldH: lateHeld[lateHeld.length - 1].h, heldW: lateHeld[lateHeld.length - 1].w, peakA: pa.max });
  const restVsHeld = await differing(restPic, heldPic);
  ok('held still it visibly differs from resting (larger, clearer, lit at the edge, bending more)', restVsHeld.n > 1500 && restVsHeld.worst > 40 && Math.abs(heldGeo.k - 0.042) < 0.002, restVsHeld);
  await page.screenshot({ path: join(out, '13-press-held-still.png'), clip: { x: g0.lens.x - 60, y: g0.lens.y - 30, width: 340, height: g0.lens.h + 60 } });
  // let go without moving: back through one small overshoot (smaller than rest once) to exactly the resting lens
  tr = trace(1300);
  await page.mouse.up(); await page.waitForTimeout(1350);
  got = await tr;
  const rel = span(got.rows, 'h');
  const endRow = got.rows[got.rows.length - 1];
  let dips = 0; for (let i = 1; i < got.rows.length; i++) if (got.rows[i - 1].h >= 46 && got.rows[i].h < 46 - 0.05) dips++;
  ok('let go, its outline recovers with one restrained overshoot (once a little smaller than rest, never by more than 3 px) and ends at 46 exactly', rel.min < 46 - 0.3 && rel.min > 46 - 3 && dips === 1 && endRow.h === 46 && endRow.a === 0 && Math.abs(endRow.k - 0.02) < 0.0001 && Math.abs(endRow.w - g0.lens.w) < 0.05, { min: rel.min, dips, end: endRow });
  const afterPic = await cropRest();
  const same = await differing(restPic, afterPic), noise = await differing(restPic, restPic2);
  ok('and at rest again it is the picture it was before, pixel for pixel', same.n <= noise.n && same.worst <= noise.worst, { after: same, twoPicturesOfRest: noise });
  // tap the other label: the one lens gathers (swells at contact), stretches toward it, lands and settles on its width; one change
  await page.evaluate(() => { window.__sizes = []; });
  tr = trace(1700);
  await page.mouse.move(g0.b[1].c, g0.lens.y + g0.lens.h / 2); await page.mouse.down(); await page.waitForTimeout(40);
  const contact = await geo();
  await page.mouse.up(); await page.waitForTimeout(1700);
  got = await tr;
  let g5 = await geo();
  const flight = got.rows.filter((r) => r.a > 0.5);
  // (held still and swollen it is (w + 16) by 62; on its way it is longer and thinner than that)
  const stretched = Math.max(...flight.map((r) => r.w / Math.max(1, r.h))), restAspect = (g0.lens.w + 16) / 62;
  let jump = 0; for (let i = 1; i < got.rows.length; i++) jump = Math.max(jump, Math.abs(got.rows[i].c - got.rows[i - 1].c));
  const tapChanges = await page.evaluate(() => window.__sizes.slice());
  ok('a tap on the other label: it answers at contact, travels as one piece (no jump, no second lens), longer along its way than at rest, and settles on the new label\'s width; one change', contact.lens.h > 46.5 && flight.length > 5 && jump < 45 && (await page.locator('.rf-feed [data-ctl="size"] .rf-lens').count()) === 1 && stretched > restAspect * 1.08 && g5.b[1].on && Math.abs(g5.lens.c - g5.b[1].c) < 1 && Math.abs(g5.lens.w - (g5.b[1].w + 8)) < 0.8 && g5.lens.h === 46 && tapChanges.length === 1, { atContact: contact.lens.h, flightFrames: flight.length, biggestStep: jump, aspect: [+restAspect.toFixed(2), +stretched.toFixed(2)], changes: tapChanges, redrawnGroups: got.swaps });
  ok('the lens lived through the page being drawn again by that change (the group was rebuilt under it and it carried on)', got.swaps >= 1 && jump < 45, { rebuilt: got.swaps });
  // a fast drag is longer and thinner than a slow one; a reversal answers from the shape it has; let go, it snaps to the nearest
  g0 = await geo();
  const y0 = g0.lens.y + g0.lens.h / 2, from = g0.lens.c, toward = g0.b[0].c;
  await page.evaluate(() => { window.__sizes = []; });
  await page.mouse.move(from, y0); await page.mouse.down(); await page.waitForTimeout(700);
  tr = trace(900);
  for (let i = 1; i <= 40; i++) { await page.mouse.move(from + (toward - from) * 0.45 * i / 40, y0); await page.waitForTimeout(18); }
  got = await tr;
  const slow = { w: span(got.rows.filter((r) => r.t > 200), 'w'), h: span(got.rows.filter((r) => r.t > 200), 'h') };
  await page.waitForTimeout(400);
  const stillGeo = await geo();
  tr = trace(420);
  for (let i = 1; i <= 5; i++) { await page.mouse.move(from + (toward - from) * (0.45 + 0.5 * i / 5), y0); await page.waitForTimeout(16); }
  for (let i = 1; i <= 5; i++) { await page.mouse.move(from + (toward - from) * (0.95 - 0.6 * i / 5), y0); await page.waitForTimeout(16); }
  await page.screenshot({ path: join(out, '13-fast-drag.png'), clip: { x: g0.b[0].c - g0.b[0].w / 2 - 60, y: g0.lens.y - 30, width: 340, height: g0.lens.h + 60 } });
  got = await tr;
  const fast = { w: span(got.rows, 'w'), h: span(got.rows, 'h') };
  ok('a slow drag hardly changes its shape; a fast one makes it longer along its way and thinner across it', slow.w.max < stillGeo.lens.w * 1.05 && slow.h.min > stillGeo.lens.h * 0.95 && fast.w.max > stillGeo.lens.w * 1.07 && fast.h.min < stillGeo.lens.h * 0.94, { held: [stillGeo.lens.w, stillGeo.lens.h], slow, fast });
  let rev = 0; for (let i = 1; i < got.rows.length; i++) rev = Math.max(rev, Math.abs(got.rows[i].w - got.rows[i - 1].w));
  ok('reversed half way, the same piece answers from the shape it has (its length never jumps)', rev < 14 && got.swaps === 0, { biggestStepInLength: rev });
  tr = trace(1500);
  await page.mouse.up(); await page.waitForTimeout(1500);
  got = await tr;
  g5 = await geo();
  const dragChanges = await page.evaluate(() => window.__sizes.slice());
  const nearest = Math.abs((from + (toward - from) * 0.35) - g0.b[0].c) < Math.abs((from + (toward - from) * 0.35) - g0.b[1].c) ? 0 : 1;
  ok('let go, it snaps to the nearest choice and ends as the resting lens; never more than one change', g5.b[nearest].on && Math.abs(g5.lens.c - g5.b[nearest].c) < 1 && g5.lens.h === 46 && Math.abs(g5.k - 0.02) < 0.0001 && dragChanges.length <= 1, { nearest: g5.b[nearest].t, changes: dragChanges, end: [g5.lens.w, g5.lens.h] });
  // repeated presses: each is answered at once, none is lost, and it ends at rest
  await page.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Standard/ }).click(); await page.waitForTimeout(1100);
  g0 = await geo();
  await page.evaluate(() => { window.__sizes = []; });
  tr = trace(1900);
  for (let i = 0; i < 4; i++) { await page.mouse.move(g0.lens.c, g0.lens.y + g0.lens.h / 2); await page.mouse.down(); await page.waitForTimeout(70); await page.mouse.up(); await page.waitForTimeout(90); }
  await page.waitForTimeout(1300);
  got = await tr; g5 = await geo();
  ok('four quick presses on the glass: it answers each, chooses nothing new, and ends exactly at rest', span(got.rows, 'h').max > 50 && g5.lens.h === 46 && g5.b[0].on && (await page.evaluate(() => window.__sizes.length)) === 0 && Math.abs(g5.k - 0.02) < 0.0001, { peak: span(got.rows, 'h').max, end: g5.lens.h });
  // by key: the focus on a label, Enter chooses it, the lens goes there, one change
  await page.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Larger/ }).focus();
  await page.keyboard.press('Enter'); await page.waitForTimeout(1300);
  g5 = await geo();
  ok('by key: Enter on a label chooses it once and the lens settles over it; the focus stays on that label', g5.b[1].on && Math.abs(g5.lens.c - g5.b[1].c) < 1 && (await page.evaluate(() => window.__sizes.length)) === 1 && (await page.evaluate(() => (document.activeElement?.textContent || '').trim())) === 'Larger', { changes: await page.evaluate(() => window.__sizes) });
  await page.locator('.rf-feed [data-ctl="size"] button', { hasText: /^Standard/ }).click(); await page.waitForTimeout(1100);
  // the composer's action (Knoll's tip) and the gear (Mario's squeeze): what is seen moves, what is pressed keeps still
  const boxes = (sel) => page.evaluate((sel) => { const e = document.querySelector(sel), v = e.querySelector('.vis'); const r = e.getBoundingClientRect(), q = v.getBoundingClientRect(); return { hit: [r.left, r.top, r.width, r.height].map((n) => +n.toFixed(2)), vis: [q.width, q.height].map((n) => +n.toFixed(2)), transform: getComputedStyle(v).transform }; }, sel);
  const gear0 = await boxes('.rf-gear');
  const gb = await page.locator('.rf-gear').boundingBox();
  await page.mouse.move(gb.x + gb.width / 2, gb.y + gb.height / 2); await page.mouse.down(); await page.waitForTimeout(520);
  const gear1 = await boxes('.rf-gear');
  await page.screenshot({ path: join(out, '14-gear-pressed.png'), clip: { x: gb.x - 30, y: gb.y - 30, width: gb.width + 60, height: gb.height + 60 } });
  await page.mouse.move(gb.x - 200, gb.y + 300); await page.mouse.up(); await page.waitForTimeout(520);
  const gear2 = await boxes('.rf-gear');
  ok('the gear pressed: its glass and picture draw in to 92 % together, its hit area does not move; slid off and let go it comes back and nothing happened', Math.abs(gear1.vis[0] / gear0.vis[0] - 0.92) < 0.006 && gear1.hit.join() === gear0.hit.join() && gear2.vis.join() === gear0.vis.join() && (await st(page)).title === 'Settings', { rest: gear0.vis, pressed: gear1.vis, after: gear2.vis });
  await page.evaluate(() => window.__GALLERY.hud.card.close(true)); await page.waitForTimeout(200);
  await page.evaluate(() => window.__GALLERY.hud.card.show({ kind: 'menu', data: { page: 'menu' }, plain: { title: 'Menu' } })); await page.waitForTimeout(600);
  const go0 = await boxes('.rf-go');
  const ob = await page.locator('.rf-go').boundingBox();
  await page.mouse.move(ob.x + ob.width / 2, ob.y + ob.height / 2); await page.waitForTimeout(450);
  const goHover = await boxes('.rf-go');
  await page.mouse.down(); await page.waitForTimeout(520);
  const go1 = await boxes('.rf-go');
  await page.screenshot({ path: join(out, '14-action-pressed.png'), clip: { x: ob.x - 40, y: ob.y - 30, width: ob.width + 80, height: ob.height + 60 } });
  await page.mouse.move(ob.x - 300, ob.y + 400); await page.mouse.up(); await page.waitForTimeout(520);
  const go2 = await boxes('.rf-go');
  const stillOpen = (await st(page)).open;
  // (tipped 25 degrees about its width at 0.975: its seen height is 0.975 x cos 25 = 0.884 of rest, a little more with the perspective)
  ok('the composer\'s action: 0.975 under the pointer; pressed it tips about its width (25 degrees) with its glass, its hit area still; slid off and let go, nothing started', Math.abs(goHover.vis[0] / go0.vis[0] - 0.975) < 0.006 && /matrix3d/.test(go1.transform) && go1.vis[1] / go0.vis[1] < 0.93 && go1.vis[1] / go0.vis[1] > 0.84 && go1.hit.join() === go0.hit.join() && go2.vis.join() === go0.vis.join() && stillOpen, { rest: go0.vis, hover: goHover.vis, pressed: go1.vis, transform: go1.transform.slice(0, 60) });
  // the dropdown's glass deepens when it is pointed at and again when it is in use; left alone it is as it was
  const bendOf = (sel) => page.evaluate((sel) => parseFloat(document.querySelector(sel)?.dataset.bend ?? '0') || 0, sel);
  const pb = await page.locator('.rf-pill').boundingBox();
  await page.waitForTimeout(400); // (the pointer crossed the pill on its way off the action: its glass is given its third of a second to be at rest)
  const pill0 = await bendOf('.rf-pill .vis');
  await page.mouse.move(pb.x + pb.width / 2, pb.y + pb.height / 2); await page.waitForTimeout(500);
  const pillHover = await bendOf('.rf-pill .vis');
  await page.mouse.down(); await page.waitForTimeout(450);
  const pillDown = await boxes('.rf-pill');
  await page.mouse.up(); await page.waitForTimeout(550);
  const pillOpen = await bendOf('.rf-pill .vis');
  await page.screenshot({ path: join(out, '14-dropdown-open.jpg'), type: 'jpeg', quality: 88 });
  await page.keyboard.press('Escape'); await page.mouse.move(700, 900); await page.locator('.rf-nav').first().focus(); await page.waitForTimeout(700);
  const pillAfter = await page.evaluate(() => document.querySelector('.rf-pill .vis').hasAttribute('data-bend'));
  ok('the dropdown: deeper glass under the pointer (+0.75), deeper again in use (+1.33), squeezed to 92 % when pressed; left alone, exactly as before', pill0 === 0 && Math.abs(pillHover - 0.75) < 0.03 && Math.abs(pillOpen - 1.33) < 0.03 && Math.abs(pillDown.vis[0] / pb.width - 0.92) < 0.01 && !pillAfter, { rest: pill0, hover: pillHover, open: pillOpen, pressed: pillDown.vis });
  await page.evaluate(() => window.__GALLERY.hud.card.close(true)); await page.waitForTimeout(200);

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
  const ring = await page.evaluate(() => !!document.querySelector('.rf-go[data-primary] .ba-hold.is-on'));
  await page.screenshot({ path: join(out, '06-arms-held.jpg'), type: 'jpeg', quality: 88 });
  await page.evaluate(() => window.__GALLERY.arms(0)); await page.waitForTimeout(600);
  const still = (await st(page)).card;
  await page.evaluate(() => window.__GALLERY.arms(1)); await page.waitForTimeout(1400);
  ok('both arms raised fills a ring round the composer\'s small action; lowering them cancels; held, it starts', ring && still === 'today' && (await st(page)).card === 'none', { ring, still });
  await page.close();
  for (const [board, title, action, want] of [['ending', 'Today\'s swim', 'Done', 'frame'], ['notice', 'Make a little room', 'Ready', 'solo'], ['plain', 'Welcome back', null, 'solo'], ['credits', 'Credits', 'Back', 'nav'], ['log', 'The log', 'Back', 'nav']]) {
    page = await open(ctx, board);
    s = await st(page);
    ok(`${board}: drawn in the same view, with its own one action`, s.open && s.title === title && (action === null || s.action === action), { title: s.title, action: s.action });
    own = await ownContent(page);
    const made = want === 'solo' ? s.comp.solo && own.panes.split(',').filter((k) => k !== 'avatar' && k !== 'primary').join() === 'panel0' : want === 'frame' ? !s.comp.nav && !s.comp.solo && !s.comp.account : s.comp.nav;
    ok(`${board}: ${want === 'solo' ? 'one standalone pane, nothing round it' : want === 'frame' ? 'one frame with its panes and the action in its own foot, no navigation' : 'the navigation and the frame'}; every pane with something of its own`, made && own.empty.length === 0, { comp: s.comp, ...own });
    await page.screenshot({ path: join(out, `07-${board}.jpg`), type: 'jpeg', quality: 88 });
    if (board === 'ending') {
      await page.keyboard.press('4'); await page.keyboard.press('2'); await page.waitForTimeout(150);
      const picks = await page.evaluate(() => Array.from(document.querySelectorAll('.rf-feed [aria-pressed="true"]')).map((b) => b.textContent));
      ok('the ending: 1 to 5 answers how it felt, then how hard it was', picks.join('|') === 'Good|Light', picks);
      await page.locator('.rf [data-primary]').click(); await page.waitForTimeout(250);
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
  ok('touch: a tap goes there', s.title === 'Help' && s.chosen === 'Help', { title: s.title });
  await nav(page, 'Today').tap(); await page.waitForTimeout(500);
  await page.locator('.rf-go').tap(); await page.waitForTimeout(300);
  ok('touch: a tap on the one action starts', (await st(page)).card === 'none');
  await page.screenshot({ path: join(out, '08-touch-1180x820.jpg'), type: 'jpeg', quality: 88 });
  await touch.close();

  // ---- smaller windows, larger type, less motion
  let allControls = null;
  for (const [w, h, name] of [[1280, 720, 'a 720p screen'], [1024, 600, 'a small laptop'], [1000, 900, 'a window nearly square'], [820, 1180, 'a tablet held upright'], [3840, 2160, 'a 4K screen']]) {
    const c = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 1 });
    page = await open(c, 'gear');
    const fit = await page.evaluate(() => {
      const inWin = (e) => { const r = e.getBoundingClientRect(); return r.width === 0 || (r.left >= -0.5 && r.top >= -0.5 && r.right <= innerWidth + 0.5 && r.bottom <= innerHeight + 0.5); };
      const all = Array.from(document.querySelectorAll('.rf [data-glass], .rf-nav, .rf-go, .rf-back, .rf-hit[aria-label="Settings"]')).filter((e) => e.getBoundingClientRect().width > 0 && !e.closest('.rf-feed, .rf-side'));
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
  // less motion: the lens still says it is pressed (it clears and lights) and still says what is chosen, with no swell and no travel
  {
    const lensNow = () => page.evaluate(() => { const g = document.querySelector('.rf-feed [data-ctl="size"]'); const l = g.querySelector('.rf-lens'), r = l.getBoundingClientRect(); const bs = Array.from(g.querySelectorAll('button')).map((e) => { const q = e.getBoundingClientRect(); return { c: q.left + q.width / 2, on: e.getAttribute('aria-pressed') === 'true' }; }); return { c: r.left + r.width / 2, y: r.top + r.height / 2, w: r.width, h: r.height, a: parseFloat(l.dataset.a), k: parseFloat(l.dataset.k), bs }; });
    await page.locator('.rf-feed [data-ctl="size"]').scrollIntoViewIfNeeded(); await page.waitForTimeout(500);
    const r0 = await lensNow();
    const onI = r0.bs.findIndex((b) => b.on), offI = onI === 0 ? 1 : 0;
    await page.evaluate(() => { window.__sizes = []; new MutationObserver(() => window.__sizes.push(document.documentElement.getAttribute('data-ba-size') || 'standard')).observe(document.documentElement, { attributes: true, attributeFilter: ['data-ba-size'] }); });
    await page.mouse.move(r0.c, r0.y); await page.mouse.down(); await page.waitForTimeout(500);
    const r1 = await lensNow();
    await page.mouse.up(); await page.waitForTimeout(500);
    const r2 = await lensNow();
    await page.mouse.move(r0.bs[offI].c, r0.y); await page.mouse.down(); await page.mouse.up(); await page.waitForTimeout(120);
    const r3 = await lensNow();
    await page.waitForTimeout(600);
    const r4 = await lensNow();
    const n = await page.evaluate(() => window.__sizes.length);
    ok('less motion asked for: pressed, the lens keeps its size and still answers (clearer, lit, bending more); a tap puts it over the new label at once, no travel, one change', Math.abs(r1.h - r0.h) < 0.2 && Math.abs(r1.w - r0.w) < 0.2 && r1.a > 0.9 && r1.k > 0.04 && r2.a < 0.02 && r3.bs[offI].on && Math.abs(r3.c - r3.bs[offI].c) < 1.5 && Math.abs(r4.h - r0.h) < 0.2 && r4.a === 0 && n === 1, { rest: [r0.w, r0.h], pressed: [r1.w, r1.h, r1.a, r1.k], after: r2.a, tapped: [r3.c, r3.bs[offI].c], changes: n });
  }
  await page.screenshot({ path: join(out, '10-large-text.jpg'), type: 'jpeg', quality: 88 });
  await big.close();

  // ---- no device to draw the glass: the source's CSS coating, marked as a stand-in
  const none = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1 });
  await none.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true }); } catch { /* it stays */ } });
  page = await none.newPage();
  await page.goto(`${url}/src/arcade/ui/gallery/index.html?board=today&bare=1&glass=reference&bg=dark&motion=0`, { waitUntil: 'load' });
  await page.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready(), null, { timeout: 30000 });
  await page.waitForTimeout(800);
  const fb = await page.evaluate(() => ({ drawn: document.documentElement.getAttribute('data-ba-glass-draw'), pane: getComputedStyle(document.querySelector('.rf-pane:not(.clear)')).backgroundImage !== 'none', open: !!document.querySelector('.ba-shell.is-on .rf'), act: getComputedStyle(document.querySelector('.rf-lens')).backgroundColor !== 'rgba(0, 0, 0, 0)', said: Array.from(document.querySelectorAll('.ba-layer, .ba-layer *')).some((e) => /stand-in/.test(getComputedStyle(e, '::after').content + getComputedStyle(e, '::before').content)) }));
  ok('with no WebGPU the view still works, on the source\'s CSS coating, and says it is a stand-in', fb.drawn === 'fallback' && fb.pane && fb.open && fb.act && fb.said, fb);
  await nav(page, 'Animals').click(); await page.waitForTimeout(250);
  ok('and its navigation works there too', (await st(page)).title === 'Animals');
  await page.screenshot({ path: join(out, '11-css-fallback.jpg'), type: 'jpeg', quality: 88 });
  await none.close();
  const late = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1 });
  // ---- approved buttons only: every button of every page is one of the source's own or the Hubs lens, at its own size and type
  {
    const audit = (pg) => pg.evaluate(() => {
      const k = window.__GALLERY.shell.unit(), kt = document.documentElement.getAttribute('data-ba-size') === 'large' ? 1.2 : 1;
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (!e.checkVisibility || e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })); };
      const near = (a, b, t = 0.7) => Math.abs(a - b) <= t;
      const counts = {}, bad = [];
      for (const e of Array.from(document.querySelectorAll('.rf button, .rf select, .rf [role="button"], .rf a')).filter(vis)) {
        const r = e.getBoundingClientRect(), w = r.width / k, h = r.height / k, cs = getComputedStyle(e);
        const text = (e.textContent || e.getAttribute('aria-label') || '').trim().slice(0, 24);
        let kind = null, fault = '';
        if (e.matches('.rf-post')) {
          kind = e.matches('.ready') ? 'post, ready' : 'post';
          const cap = e.querySelector('.cap'), cc = getComputedStyle(cap);
          if (!near(w, 87) || !near(h, 42)) fault = `size ${w.toFixed(1)} x ${h.toFixed(1)}`;
          else if (!near(parseFloat(cc.fontSize), 14 * kt, 0.05) || cc.fontWeight !== '600') fault = `caption ${cc.fontSize}/${cc.fontWeight}`;
          else if (!e.querySelector('.vis[data-glass="primary"]')) fault = 'no lens';
          else if (cap.scrollWidth > cap.clientWidth + 1) fault = 'its word does not fit';
        } else if (e.matches('.rf-pill')) {
          kind = 'dropdown';
          const cc = getComputedStyle(e.querySelector('.cap'));
          if (!near(w, 135) || !near(h, 42)) fault = `size ${w.toFixed(1)} x ${h.toFixed(1)}`;
          else if (!near(parseFloat(cc.fontSize), 12 * kt, 0.05) || cc.fontWeight !== '600' || !e.querySelector('.chev svg')) fault = `caption ${cc.fontSize}/${cc.fontWeight}`;
        } else if (e.matches('.rf-navlist > button')) kind = 'navigation row';
        else if (e.matches('.rf-seg > button')) {
          kind = 'Hubs label';
          if (cs.padding !== '10px 22px' || !near(parseFloat(cs.fontSize), 14 * kt, 0.05) || cs.fontWeight !== '400') fault = `padding ${cs.padding}, type ${cs.fontSize}/${cs.fontWeight}`;
        } else if (e.matches('.rf-cap')) {
          kind = 'Hubs capsule';
          if (!near(h, 46) || cs.padding !== '0px 26px' || !near(parseFloat(cs.fontSize), 14 * kt, 0.05) || cs.fontWeight !== '400') fault = `height ${h.toFixed(1)}, padding ${cs.padding}, type ${cs.fontSize}/${cs.fontWeight}`;
        } else if (e.matches('.rf-gear')) { kind = 'gear'; if (!near(w, 46, 1) || !near(h, 45, 1)) fault = `size ${w.toFixed(1)} x ${h.toFixed(1)}`; }
        else if (e.matches('.rf-more')) kind = 'round "more" lens';
        else if (e.matches('.rf-who')) kind = 'account';
        else if (e.matches('.rf-clear, .rf-pop-x')) { kind = 'round close'; if (!near(w, 28) || !near(h, 28)) fault = `size ${w.toFixed(1)} x ${h.toFixed(1)}`; }
        else if (e.matches('.rf-opt')) kind = 'menu option';
        else if (e.matches('.rf-hit') && e.querySelector('.rf-g, .rf-ico')) kind = 'the source\'s picture button';
        if (!kind) bad.push(`not an approved button: <${e.tagName.toLowerCase()} class="${e.className}"> "${text}"`);
        else { counts[kind] = (counts[kind] || 0) + 1; if (fault) bad.push(`${kind} "${text}": ${fault}`); }
      }
      // (the source's long blue buttons, the form button included, are not to be seen in any dress: a gradient face on anything but the small Post button is one)
      const wideBlue = Array.from(document.querySelectorAll('.rf button')).filter(vis).filter((b) => !b.matches('.rf-post') && getComputedStyle(b).backgroundImage.includes('gradient')).map((b) => b.className);
      return { counts, bad: bad.concat(wideBlue.map((c) => `a gradient face on a button that is not the small Post button: ${c}`)), ready: Array.from(document.querySelectorAll('.rf .rf-post.ready')).filter(vis).length, primaries: Array.from(document.querySelectorAll('.rf [data-primary]')).filter(vis).length };
    });
    const totals = {}, faults = [], blues = {};
    for (const [board, extra] of [['today', ''], ['today-body', ''], ['bodies', ''], ['keys', ''], ['help', ''], ['gear', ''], ['log', ''], ['log-keel', ''], ['ending', ''], ['ending-keel', ''], ['notice', ''], ['plain', ''], ['credits', ''], ['gear', '&size=large'], ['today', '&size=large']]) {
      const pg = await open(late, board, extra);
      await pg.waitForTimeout(500);
      const a = await audit(pg);
      for (const [kind, n] of Object.entries(a.counts)) totals[kind] = (totals[kind] || 0) + n;
      for (const b of a.bad) faults.push(`${board}${extra}: ${b}`);
      blues[`${board}${extra}`] = `${a.primaries} action, ${a.ready} ready`;
      if (board === 'today' && !extra) { await pg.locator('.rf-pill').click(); await pg.waitForTimeout(350); const m = await audit(pg); for (const b of m.bad) faults.push(`today, menu open: ${b}`); totals['menu option'] = (totals['menu option'] || 0) + (m.counts['menu option'] || 0); }
      await pg.close();
    }
    ok('every button on every page is one of the approved ones (the source\'s small Post button, its dropdown, the Hubs lens and capsule, the gear and the source\'s other controls), at its own size, padding and type; none wears the left panel\'s long blue', faults.length === 0 && (totals.post || 0) > 10 && (totals.dropdown || 0) >= 4 && (totals['Hubs label'] || 0) > 30 && !totals['form button'], { faults: faults.slice(0, 8), totals });
    ok('each page has one action, and never more than one button in its ready (blue) state', Object.values(blues).every((v) => /^1 action, [01] ready$/.test(v)), blues);
  }
  // ---- a button's face is opaque: over two very different pictures the inside of every button is the same picture, while the
  // panes round them change. With the ported glass and with the CSS stand-in; at rest and with the lens held.
  {
    const rects = (pg) => pg.evaluate(() => {
      const vis = (e) => { const r = e.getBoundingClientRect(); return r.width > 1 && r.height > 1 && (!e.checkVisibility || e.checkVisibility({ checkOpacity: true, checkVisibilityCSS: true })); };
      const whole = (e) => { const sc = e.closest('.rf-feed, .rf-side'); if (!sc) return true; const r = e.getBoundingClientRect(), q = sc.getBoundingClientRect(); return r.top >= q.top + 2 && r.bottom <= q.bottom - 2; };
      const faces = [];
      // (the inside of each face: a rectangle that lies wholly within its rounded shape, clear of its antialiased edge)
      const add = (sel, kind, n = 5) => { for (const e of Array.from(document.querySelectorAll(sel)).filter(vis).filter(whole)) { const r = e.getBoundingClientRect(); const round = Math.min(r.width, r.height) / 2; const nx = Math.max(n, round * (r.width > r.height * 1.3 ? 0.62 : 0.34) + 2), ny = Math.max(n, r.width > r.height * 1.3 ? n : round * 0.34 + 2); const f = { kind, x: Math.ceil(r.left + nx), y: Math.ceil(r.top + ny), w: Math.floor(r.width - 2 * nx), h: Math.floor(r.height - 2 * ny) }; if (f.w > 3 && f.h > 3) faces.push(f); } };
      add('.rf .rf-post .vis', 'the small Post button'); add('.rf .rf-pill .vis', 'the dropdown'); add('.rf .rf-seg', 'a Hubs control (track, lens and labels)', 3); add('.rf .rf-cap', 'a Hubs capsule'); add('.rf .rf-gear .vis', 'the gear', 9); add('.rf [data-glass="lens"]', 'the round lens', 9); add('.rf [data-glass="profile"]', 'the account picture', 12);
      const at = (sel, f) => { const e = document.querySelector(sel); if (!e || !vis(e)) return null; return f(e.getBoundingClientRect()); };
      const panes = [
        at('.rf-pane[data-glass="frame"]', (r) => ({ kind: 'the frame, above its panes', x: Math.round(r.left + 300), y: Math.round(r.top + 10), w: 320, h: 12 })),
        at('.rf-pane[data-glass="nav"]', (r) => ({ kind: 'the navigation panel, under its rows', x: Math.round(r.left + 40), y: Math.round(r.top + 470), w: 220, h: 160 })),
        at('.rf-pane[data-glass="panel2"]', (r) => ({ kind: 'the side pane, at its foot', x: Math.round(r.left + 14), y: Math.round(r.bottom - 26), w: 200, h: 12 })),
      ].filter(Boolean);
      return { faces, panes };
    });
    const compare = (pg, a, b, list) => pg.evaluate(async ([x, y, list]) => { const load = async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return { d: g.getImageData(0, 0, c.width, c.height).data, w: c.width }; }; const p = await load(x), q = await load(y); return list.map((r) => { let worst = 0, sum = 0, n = 0; for (let j = r.y; j < r.y + r.h; j++) for (let i = r.x; i < r.x + r.w; i++) { const o = (j * p.w + i) * 4; const d = Math.max(Math.abs(p.d[o] - q.d[o]), Math.abs(p.d[o + 1] - q.d[o + 1]), Math.abs(p.d[o + 2] - q.d[o + 2])); if (d > worst) worst = d; sum += d; n++; } return { kind: r.kind, worst, mean: +(sum / Math.max(1, n)).toFixed(1) }; }); }, [a.toString('base64'), b.toString('base64'), list]);
    const noGpu = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1 });
    await noGpu.addInitScript(() => { try { Object.defineProperty(Navigator.prototype, 'gpu', { get: () => undefined, configurable: true }); } catch { /* it stays */ } });
    for (const [how, cx] of [['the ported glass', late], ['the CSS stand-in', noGpu]]) {
      for (const board of ['today', 'gear']) {
        const pages = [];
        for (const bg of ['dark', 'sun']) {
          const pg = await cx.newPage();
          pg.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
          await pg.goto(`${url}/src/arcade/ui/gallery/index.html?board=${board}&bare=1&glass=reference&bg=${bg}&motion=0`, { waitUntil: 'load' });
          await pg.waitForFunction(() => window.__GALLERY && window.__GALLERY.ready(), null, { timeout: 30000 });
          await pg.locator('.rf-nav').nth(5).focus(); await pg.mouse.move(700, 1010); await pg.waitForTimeout(1300);
          pages.push(pg);
        }
        const r = await rects(pages[0]);
        const shots = [await pages[0].screenshot({ type: 'png' }), await pages[1].screenshot({ type: 'png' })];
        if (how === 'the ported glass' || board === 'today') { await pages[0].screenshot({ path: join(out, `16-opaque-${how === 'the ported glass' ? 'glass' : 'css'}-${board}-dark.jpg`), type: 'jpeg', quality: 86 }); await pages[1].screenshot({ path: join(out, `16-opaque-${how === 'the ported glass' ? 'glass' : 'css'}-${board}-sun.jpg`), type: 'jpeg', quality: 86 }); }
        const f = await compare(pages[0], shots[0], shots[1], r.faces), p = await compare(pages[0], shots[0], shots[1], r.panes);
        const leaks = f.filter((x) => x.worst > 2);
        ok(`${how}, ${board === 'gear' ? 'Settings' : 'Today'}: a dark picture behind it and a bright one, and the inside of all ${f.length} button faces is the same picture, while the panes have changed`, f.length >= 9 && leaks.length === 0 && p.length >= 2 && p.every((x) => x.mean > 6), { faces: f.length, showingTheScene: leaks.slice(0, 5), panes: p });
        if (board === 'gear') {
          // the same with the lens held under a finger, in both
          const pos = await pages[0].evaluate(() => { const l = document.querySelector('.rf-feed [data-ctl="size"] .rf-lens').getBoundingClientRect(); return { x: l.left + l.width / 2, y: l.top + l.height / 2 }; });
          for (const pg of pages) { await pg.mouse.move(pos.x, pos.y); await pg.mouse.down(); }
          await pages[1].waitForTimeout(1100);
          const r2 = await rects(pages[0]);
          const held = [await pages[0].screenshot({ type: 'png' }), await pages[1].screenshot({ type: 'png' })];
          const f2 = await compare(pages[0], held[0], held[1], r2.faces.filter((x) => /Hubs control/.test(x.kind)));
          const lens = await pages[0].evaluate(() => { const l = document.querySelector('.rf-feed [data-ctl="size"] .rf-lens'); return { a: parseFloat(l.dataset.a || '0'), h: l.getBoundingClientRect().height }; });
          ok(`${how}: held under a finger the lens is still opaque (and still swollen: its shape moves, its face does not let the scene in)`, f2.length >= 5 && f2.every((x) => x.worst <= 2) && (how === 'the CSS stand-in' || lens.a > 0.9) && lens.h > 55, { controls: f2.length, worst: Math.max(...f2.map((x) => x.worst)), lens });
          for (const pg of pages) await pg.mouse.up();
        }
        for (const pg of pages) await pg.close();
      }
    }
    await noGpu.close();
  }
  // ---- a standalone card: the small Post button with a concise verb where the action's meaning allows one, the Hubs capsule with
  // the whole words where it does not; never the long blue button; a held pose presses it, and two presses at once are one
  {
    const pg = await open(late, 'plain');
    const act = () => pg.evaluate(() => { const b = document.querySelector('.rf [data-primary]'); if (!b) return null; const r = b.getBoundingClientRect(), k = window.__GALLERY.shell.unit(); return { post: b.matches('.rf-post.ready'), capsule: b.matches('.rf-cap'), word: (b.querySelector('.cap, span') || b).textContent.trim(), name: b.getAttribute('aria-label') || b.textContent.trim(), w: +(r.width / k).toFixed(1), h: +(r.height / k).toFixed(1), gradients: Array.from(document.querySelectorAll('.rf button')).filter((e) => !e.matches('.rf-post') && getComputedStyle(e).backgroundImage.includes('gradient')).length, ring: !!b.querySelector('.ba-hold'), focus: document.activeElement === b }; });
    await pg.waitForTimeout(300);
    const a1 = await act();
    ok('"Into the water": the small Post button, 87 x 42, with a concise verb for what its id says it does ("Go on"); its full words are its name; no long blue button anywhere', !!a1 && a1.post && Math.abs(a1.w - 87) < 0.7 && Math.abs(a1.h - 42) < 0.7 && a1.word === 'Go on' && a1.name === 'Into the water' && a1.gradients === 0 && a1.focus, a1);
    await pg.screenshot({ path: join(out, '17-standalone-card.jpg'), type: 'jpeg', quality: 88 });
    await pg.close();
    const pb = await open(late, 'today-body');
    const show = () => pb.evaluate(() => { window.__acted = []; window.__GALLERY.hud.card.show({ kind: 'welcome', plain: { title: 'The harbour bar', sub: 'A card of another owner\'s', lines: ['The tide is right for it, and the bar is quiet.'] }, actions: [{ id: 'cross-the-bar', label: 'Row out past the harbour bar', primary: true }], onAction: (id) => { window.__acted.push(id); } }); });
    const actB = () => pb.evaluate(() => { const b = document.querySelector('.rf [data-primary]'); if (!b) return null; const r = b.getBoundingClientRect(), k = window.__GALLERY.shell.unit(); return { post: b.matches('.rf-post'), capsule: b.matches('.rf-cap') && b.dataset.glass === 'hubs', text: b.textContent.trim(), h: +(r.height / k).toFixed(1), pad: getComputedStyle(b).padding, gradients: Array.from(document.querySelectorAll('.rf button')).filter((e) => !e.matches('.rf-post') && getComputedStyle(e).backgroundImage.includes('gradient')).length, ring: !!b.querySelector('.ba-hold.is-on'), focus: document.activeElement === b, acted: window.__acted.slice(), card: window.__GALLERY.hud.card.open }; });
    await show(); await pb.waitForTimeout(500);
    const l1 = await actB();
    ok('words that cannot be shortened without hiding the action ("Row out past the harbour bar"): the Hubs capsule with the whole label, 46 high, the page\'s one action and under the focus; no long blue button', !!l1 && l1.capsule && !l1.post && l1.text === 'Row out past the harbour bar' && Math.abs(l1.h - 46) < 0.7 && l1.pad === '0px 26px' && l1.gradients === 0 && l1.focus, l1);
    await pb.screenshot({ path: join(out, '17-standalone-card-long-label.jpg'), type: 'jpeg', quality: 88 });
    await pb.evaluate(() => { const b = document.querySelector('.rf [data-primary]'); b.click(); b.click(); }); await pb.keyboard.press('Enter'); await pb.waitForTimeout(400);
    const l2 = await pb.evaluate(() => window.__acted.slice());
    ok('two presses and a key at once are one action', l2.length === 1 && l2[0] === 'cross-the-bar', l2);
    await show(); await pb.evaluate(() => window.__GALLERY.arms(0)); await pb.waitForTimeout(1800);
    await pb.evaluate(() => window.__GALLERY.arms(1)); await pb.waitForTimeout(380);
    const mid = await actB();
    await pb.evaluate(() => window.__GALLERY.arms(0)); await pb.waitForTimeout(600);
    const dropped = await actB();
    await pb.evaluate(() => window.__GALLERY.arms(1)); await pb.waitForTimeout(1500);
    const l3 = await pb.evaluate(() => window.__acted.slice());
    ok('both arms raised fills the ring round it; lowered, nothing happens; held, it is pressed once', !!mid && mid.ring && mid.acted.length === 0 && !!dropped && dropped.acted.length === 0 && l3.length === 1, { ringWhileHeld: mid && mid.ring, afterLowering: dropped && dropped.acted, afterHolding: l3 });
    await pb.evaluate(() => window.__GALLERY.arms(null));
    await pb.close();
  }
  // ---- the composer's text field: a real one that narrows the list; its well deepens when pointed at and when typed in
  {
    const pg = await open(late, 'log');
    // (the same resting state before and after: the pointer away, the focus on the navigation, not on the page's action)
    await pg.locator('.rf-nav').nth(4).focus(); await pg.mouse.move(700, 900); await pg.waitForTimeout(700);
    const lead = async () => { const b = await pg.locator('.rf-pane[data-glass="panel0"]').boundingBox(); return pg.screenshot({ type: 'png', clip: { x: Math.round(b.x), y: Math.round(b.y), width: Math.round(b.width), height: Math.round(b.height) } }); };
    const same = (a, b) => pg.evaluate(async ([x, y]) => { const load = async (b64) => { const im = new Image(); im.src = 'data:image/png;base64,' + b64; await im.decode(); const c = document.createElement('canvas'); c.width = im.width; c.height = im.height; const g = c.getContext('2d'); g.drawImage(im, 0, 0); return g.getImageData(0, 0, c.width, c.height).data; }; const p = await load(x), q = await load(y); let n = 0, worst = 0; for (let i = 0; i < p.length; i += 4) { const d = Math.max(Math.abs(p[i] - q[i]), Math.abs(p[i + 1] - q[i + 1]), Math.abs(p[i + 2] - q[i + 2])); if (d > 0) n++; if (d > worst) worst = d; } return { n, worst }; }, [a.toString('base64'), b.toString('base64')]);
    const now = () => pg.evaluate(() => { const box = document.querySelector('.rf-composer.typing'); const inp = box.querySelector('input'); return { shown: Array.from(document.querySelectorAll('.rf-feed > .rf-row')).filter((r) => !r.hidden && !r.classList.contains('rf-none')).length, none: (document.querySelector('.rf-feed .rf-none')?.textContent || '').trim(), clear: !!document.querySelector('.rf-clear') && !document.querySelector('.rf-clear').hidden, card: window.__GALLERY.hud.card.open, bend: parseFloat(box.dataset.bend ?? '0') || 0, has: box.hasAttribute('data-bend'), value: inp.value, real: inp.tagName === 'INPUT' && !inp.readOnly && !inp.disabled, focus: document.activeElement === inp, heard: window.__heard || 0 }; });
    await pg.evaluate(() => { window.__heard = 0; window.addEventListener('keydown', () => { window.__heard++; }); });
    const rest1 = await lead(), rest2 = await lead();
    const f0 = await now();
    const fb = await pg.locator('.rf-composer.typing').boundingBox();
    await pg.mouse.move(fb.x + 60, fb.y + fb.height / 2); await pg.waitForTimeout(500);
    const hov = await now();
    await pg.mouse.down(); await pg.mouse.up(); await pg.waitForTimeout(500);
    const foc = await now();
    await pg.screenshot({ path: join(out, '15-field-focused.png'), clip: { x: fb.x - 20, y: fb.y - 20, width: fb.width + 40, height: fb.height + 40 } });
    ok('the text field is a real one; its well is nothing at rest, deeper when pointed at (0.45) and deeper again with the caret in it (1)', f0.real && !f0.has && Math.abs(hov.bend - 0.45) < 0.03 && Math.abs(foc.bend - 1) < 0.03 && foc.focus, { rest: f0.bend, hover: hov.bend, focus: foc.bend });
    const word = await pg.evaluate(() => { const r = Array.from(document.querySelectorAll('.rf-feed > .rf-row')).filter((e) => !e.hidden); const t = (r[Math.min(2, r.length - 1)].textContent || '').match(/[A-Za-z]{5,}/); return t ? t[0] : ''; });
    await pg.keyboard.type(word, { delay: 20 }); await pg.waitForTimeout(200);
    const typed = await now();
    ok('typing narrows the list to the rows that hold the words, and a way to clear it appears', !!word && typed.value === word && typed.shown >= 1 && typed.shown < f0.shown && typed.clear && typed.card === 'log', { word, before: f0.shown, after: typed.shown });
    await pg.keyboard.type(' m p n', { delay: 20 }); await pg.waitForTimeout(150);
    const keys = await now();
    ok('the game\'s own keys are only letters while typing: they go into the field, the page stays, nothing behind it hears them', keys.value === `${word} m p n` && keys.card === 'log' && keys.heard === 0, { value: keys.value, heard: keys.heard });
    await pg.keyboard.press('Meta+A'); await pg.keyboard.type('zzqqxx', { delay: 15 }); await pg.waitForTimeout(200);
    const none = await now();
    ok('words that nothing holds: the list says so plainly', none.shown === 0 && /Nothing here holds/.test(none.none), none.none);
    await pg.keyboard.press('Escape'); await pg.waitForTimeout(200);
    const esc1 = await now();
    ok('Esc clears what was typed first, and the page stays open', esc1.value === '' && esc1.shown === f0.shown && esc1.card === 'log' && !esc1.clear, { value: esc1.value, shown: esc1.shown, card: esc1.card });
    await pg.keyboard.type(word.slice(0, 4), { delay: 15 }); await pg.locator('.rf-clear').click(); await pg.waitForTimeout(200);
    const cleared = await now();
    ok('the clear button empties it and leaves the caret in the field', cleared.value === '' && cleared.focus && cleared.shown === f0.shown, cleared);
    await pg.locator('.rf-nav').nth(4).focus(); await pg.mouse.move(700, 900); await pg.waitForTimeout(900);
    const left = await now();
    const after = await lead();
    const d = await same(rest1, after), noise = await same(rest1, rest2);
    ok('left alone, the field and the pane it lies on are exactly as they were: no depth left over, the same picture pixel for pixel', !left.has && d.n <= noise.n && d.worst <= noise.worst, { after: d, twoPicturesOfRest: noise });
    await pg.close();
  }
  // ---- at play: a piece of the display that moves gives a little at its rim, and is itself again when it stops
  {
    const pg = await open(late, 'play');
    await pg.waitForTimeout(900);
    const deep = () => pg.evaluate(() => window.__GALLERY.glass.compositor.deepest);
    const d0 = await deep();
    const moved = await pg.evaluate(() => new Promise((res) => { const m = Array.from(document.querySelectorAll('.ba-mark')).find((e) => { const sp = e.querySelector('span'); return sp && sp.getBoundingClientRect().width > 6; }); if (!m) { res(null); return; } const base = m.style.transform; const t0 = performance.now(); let peak = 0; const f = () => { const t = performance.now() - t0; if (t < 520) { m.style.transform = `${base} translate(${Math.round(t * 0.5)}px, 0px)`; peak = Math.max(peak, window.__GALLERY.glass.compositor.deepest); requestAnimationFrame(f); } else { res({ peak, kept: m.style.transform !== base }); } }; requestAnimationFrame(f); }));
    await pg.waitForTimeout(1500);
    const d1 = await deep();
    ok('at play, a marker carried across the bay bends more at its rim while it moves (up to 0.8) and not at all once it is still', d0 === 0 && !!moved && moved.peak > 0.5 && moved.peak <= 0.81 && d1 === 0, { before: d0, moving: moved, after: d1 });
    await pg.close();
  }
  ok('no page error in the whole run', errors.length === 0, errors.slice(0, 5));
} catch (e) { ok('the run finished', false, String(e).slice(0, 500)); }
await browser.close();
const failed = results.filter((r) => !r.ok);
writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ made: new Date().toISOString(), url, passed: results.length - failed.length, failed: failed.length, results, errors }, null, 1));
console.log(failed.length ? `\n${failed.length} failed, ${results.length - failed.length} passed · ${out}` : `\nall passed (${results.length}) · ${out}`);
process.exit(failed.length ? 1 : 0);
