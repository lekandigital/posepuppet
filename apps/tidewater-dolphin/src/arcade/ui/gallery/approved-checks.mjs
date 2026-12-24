// approved-checks.mjs — the approved interface on fixtures (gallery/approved.html), measured and driven (07 Glass).
//
//   node apps/tidewater-dolphin/src/arcade/ui/gallery/approved-checks.mjs --out=<new folder> [--url=http://127.0.0.1:5407]
//
// The sizes the design gives its optics, read off the page as laid out; where the glass is drawn against where the
// element is; keys, a held pointer, a touch, reduced motion; looking at a character against choosing it; Find.
// No game is run and no camera is opened.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { launch } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', 'http://127.0.0.1:5407'), out = arg('out', '');
if (!out) { console.error('approved-checks.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`approved-checks.mjs: ${out} exists: give a new folder`); process.exit(2); }
mkdirSync(out, { recursive: true });
const results = [], errors = [];
const ok = (name, cond, detail = null) => { results.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null && detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); };
const near = (a, b, e = 0.6) => Math.abs(a - b) <= e;
const S = '.ba-shell .apv';

const { browser } = await launch({ slot: 'none', label: 'checks of the approved interface on fixtures (no game)' });
const open = async (context, query) => {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${url}/src/arcade/ui/gallery/approved.html?${query}&bg=surf`, { waitUntil: 'load' });
  await page.waitForFunction('!!window.__APPROVED', null, { timeout: 60000 });
  await page.waitForTimeout(1300);
  return page;
};
const rect = (page, sel, nth = 0) => page.evaluate(([s, n]) => { const e = document.querySelectorAll(s)[n]; if (!e) return null; const r = e.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width, h: r.height, r: r.right, b: r.bottom }; }, [sel, nth]);
const state = (page) => page.evaluate(() => window.__APPROVED.state());
try {
  const context = await browser.newContext({ viewport: { width: 1535, height: 1024 }, deviceScaleFactor: 1 });

  // ------------------------------------------------------------ sizes of the optics
  let page = await open(context, 'page=settings&glass=reference');
  const lens = await rect(page, `${S} .choices .rail-lens`), groove = await rect(page, `${S} .choices .rail-groove`), track = await rect(page, `${S} .choices .liquid-toggle`);
  ok('the stops selector: a 76 x 41 lens over a 27 px groove on a 44 px track', near(lens.w, 76) && near(lens.h, 41) && near(groove.h, 27) && near(track.h, 44), { lens: [lens.w, lens.h], groove: groove.h, track: track.h });
  ok('the lens stands 7 px above and below its groove', near(groove.y - lens.y, 7) && near(lens.b - groove.b, 7), [groove.y - lens.y, lens.b - groove.b]);
  const sw = await rect(page, `${S} .binary .rail-lens`), swt = await rect(page, `${S} .binary`);
  ok('the small switch: a 34 x 28 lens on a 60 px track', near(sw.w, 34) && near(sw.h, 28) && near(swt.w, 60), { lens: [sw.w, sw.h], track: swt.w });
  // (hubs.css: the track is the 36 px matte the tabs sit on, drawn as the group's ::before; the lens is the 46 px glass over it)
  const hub = await page.evaluate(() => {
    const g = document.querySelector('.ba-shell .apv .toggle'), r = g.getBoundingClientRect();
    const matte = parseFloat(getComputedStyle(g, '::before').height);
    const lensEl = Array.from(document.querySelectorAll('.ba-shell .apv [data-liquid-glass] *')).map((e) => e.getBoundingClientRect()).filter((b) => Math.abs(b.height - 46) < 0.6 && b.width > 40 && b.width < 200)[0];
    const mid = r.y + r.height / 2;
    return { track: matte, lens: lensEl ? [lensEl.width, lensEl.height, (mid - matte / 2) - lensEl.y, lensEl.bottom - (mid + matte / 2)] : null };
  });
  ok('the tabs: a 46 px lens over the 36 px track, 5 px above and below', near(hub.track, 36) && !!hub.lens && near(hub.lens[1], 46) && near(hub.lens[2], 5) && near(hub.lens[3], 5), hub);
  const surface = await rect(page, `${S} [data-surface]`);
  const region = await page.evaluate(() => window.__APPROVED.glass.regionCount);
  ok('the panel the compositor draws is the element the page lays out (530 wide, corners of 22)', near(surface.w, 530) && region >= 2, { surface: [surface.x, surface.y, surface.w, surface.h], regions: region });

  // ---- the level: three quarters of the lens over the fill; at the end the groove is full and 9 px project
  await page.evaluate(() => window.__APPROVED.app.go('Settings', { tab: 2 })); await page.locator(S).getByRole('button', { name: 'Sound', exact: true }).first().click(); await page.waitForTimeout(900);
  const level = async (i) => { const l = await rect(page, `${S} .range-track .rail-lens`, i), g = await rect(page, `${S} .range-track .rail-groove`, i), f = await rect(page, `${S} .range-track .rail-fill`, i); return { lens: [l.w, l.h], overFill: (f.r - l.x) / l.w, beyond: l.r - g.r, fillToEnd: g.r - f.r }; };
  const full = await level(0), part = await level(1);
  ok('the level: a round 36 px lens', near(full.lens[0], 36) && near(full.lens[1], 36), full.lens);
  ok('at its end the groove is completely filled and 9 px of the lens project beyond it', near(full.fillToEnd, 0, 0.8) && near(full.beyond, 9, 0.8), full);
  ok('part way (80%) three quarters of the lens lie over the filled part', near(part.overFill, 0.75, 0.03), part);
  // by the keyboard: the native input's own steps
  await page.locator(`${S} .range-track input`).nth(1).focus();
  const v0 = await page.locator(`${S} .range-track input`).nth(1).inputValue();
  await page.keyboard.press('ArrowLeft'); await page.waitForTimeout(250);
  const v1 = await page.locator(`${S} .range-track input`).nth(1).inputValue();
  const after = await level(1);
  ok('an arrow key steps the level, and the lens follows with the same three quarters', Number(v1) === Number(v0) - 5 && near(after.overFill, 0.75, 0.03), { v0, v1, overFill: after.overFill });
  const narration = page.locator(S).getByRole('button', { name: 'Narration', exact: true });
  const readSound = () => page.evaluate(() => window.__APPROVED.providers.gear()
    .find((s) => s.id === 'sound').controls.filter((c) => ['voiceOn', 'narrator', 'voice'].includes(c.id))
    .map((c) => [c.id, c.get()]));
  const voiced = await readSound();
  await narration.click({ timeout: 6000 }); await page.waitForTimeout(700);
  const silent = await readSound();
  ok('only the Narration switch, enabled initially and disabled by a tap',
    JSON.stringify(voiced) === JSON.stringify([['voiceOn', true]]) && JSON.stringify(silent) === JSON.stringify([['voiceOn', false]]),
    { voiced, silent });
  await page.close();

  // ------------------------------------------------------------ the picker by keys; looking against choosing; Find
  page = await open(context, 'page=today&glass=reference');
  await page.locator(`${S} .hit.audience`).first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
  const first = await page.evaluate(() => (document.activeElement.textContent || '').trim());
  const at = () => page.evaluate(() => (document.activeElement.textContent || '').trim());
  await page.keyboard.press('ArrowDown'); const next = await at();
  await page.keyboard.press('End'); const last = await at();
  await page.keyboard.press('Home'); const home = await at();
  await page.keyboard.press('ArrowUp'); const wrapped = await at();
  const second = `${next} | ${last} | ${home} | ${wrapped}`;
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  let s = await state(page);
  const back = await page.evaluate(() => document.activeElement && document.activeElement.classList.contains('audience'));
  ok('the character menu opens on the chosen one, moves by the arrows, Home and End, and Esc closes it onto its button with nothing chosen or started', first === 'Dolphin' && next === 'Pteranodon' && last === 'Rowboat' && /^Browse all/.test(home) && wrapped === 'Rowboat' && back && s.plan.body === 'dolphin' && s.active === null && s.page === 'Today', { first, second });
  await page.locator(`${S} button`, { hasText: 'Browse all' }).first().click(); await page.waitForTimeout(500);
  const findOpen = await page.locator(`${S} .find input`).count();
  await page.locator(`${S} .item`, { hasText: 'Butterfly' }).click(); await page.waitForTimeout(400);
  s = await state(page);
  const looked = await page.locator(`${S} .detail h2`).textContent();
  ok('Bodies & craft: Find is closed until asked for; looking at a character does not choose it', findOpen === 0 && looked === 'Butterfly' && s.plan.body === 'dolphin', { looked, plan: s.plan.body });
  await page.locator(`${S} .finder .link`).click(); await page.waitForTimeout(300);
  await page.keyboard.type('pter'); await page.waitForTimeout(400);
  const filtered = await page.locator(`${S} .item`).allTextContents();
  await page.keyboard.press('Escape'); await page.waitForTimeout(300);
  const kept = await page.locator(`${S} .filter span`).textContent().catch(() => null);
  ok('Find filters as it is typed in (the field keeps its caret), Esc puts it away and the filter stays, said', filtered.length === 1 && /Pteranodon/.test(filtered[0]) && /pter/.test(kept ?? ''), { filtered, kept });
  await page.locator(`${S} .detail button`, { hasText: 'Choose' }).click(); await page.waitForTimeout(500);
  s = await state(page);
  ok('Choose sets who the next outing is with and goes back to Today; nobody has become anything', s.page === 'Today' && s.plan.body === 'pteranodon' && s.active === null && (await page.evaluate(() => window.__APPROVED.providers.who().id)) === 'dolphin', s.plan);
  await page.close();

  // ------------------------------------------------------------ the play display: Dive is held by the pointer
  page = await open(context, 'page=play&glass=reference');
  const keys = await page.evaluate(() => { const log = []; const p = window.__APPROVED.providers, was = p.key; p.key = (code, down) => { log.push([code, down]); was(code, down); }; window.__keys = log; return true; });
  const dive = await rect(page, '.apv-play .player .hit[data-tone="sky"]');
  await page.mouse.move(dive.x + dive.w / 2, dive.y + dive.h / 2); await page.mouse.down(); await page.waitForTimeout(350);
  const held = await page.evaluate(() => ({ keys: window.__keys.slice(), label: document.querySelector('.apv-play .player .hit[data-tone="sky"] .composer-caption').textContent }));
  await page.mouse.move(dive.x + dive.w / 2 + 160, dive.y - 120); await page.waitForTimeout(150);
  const dragged = await page.evaluate(() => window.__keys.length);
  await page.mouse.up(); await page.waitForTimeout(250);
  const let_go = await page.evaluate(() => ({ keys: window.__keys.slice(), label: document.querySelector('.apv-play .player .hit[data-tone="sky"] .composer-caption').textContent, focus: document.activeElement === document.body }));
  ok('Dive holds its key while the pointer is down, keeps it when the pointer leaves the button (it is captured), and lets go on release', keys && held.keys.length === 1 && held.keys[0][0] === 'KeyC' && held.keys[0][1] === true && held.label === 'Burst' && dragged === 1 && let_go.keys.length === 2 && let_go.keys[1][1] === false && let_go.label === 'Dive' && let_go.focus, { held, let_go });
  const sizes = await page.evaluate(() => Array.from(document.querySelectorAll('.apv-play .hit')).map((b) => { const r = b.getBoundingClientRect(); return [b.getAttribute('aria-label') || b.textContent.trim(), b.dataset.tone, Math.round(r.width), Math.round(r.height)]; }));
  ok('the play display\'s buttons: Pause and the gear 46 x 45 lenses over open water, Controls a 99 px lens, Kick pearl, Dive the light blue', JSON.stringify(sizes) === JSON.stringify([['Pause', 'glass', 46, 45], ['Settings', 'glass', 46, 45], ['Controls', 'glass', 99, 45], ['Kick', 'pearl', 135, 42], ['Hold to dive and release to burst', 'sky', 87, 42]]), sizes);
  await page.close();
  await context.close();

  // ------------------------------------------------------------ reduced motion; touch
  const calm = await browser.newContext({ viewport: { width: 1535, height: 1024 }, reducedMotion: 'reduce' });
  page = await open(calm, 'page=today&glass=reference');
  const restBefore = await rect(page, `${S} .choices .rail-lens`);
  await page.locator(`${S} [role="radio"]`, { hasText: /^Voyage/ }).first().click();
  const during = await page.evaluate(() => Array.from(document.querySelectorAll('.ba-shell .apv .liquid-toggle')).map((t) => t.dataset.active));
  await page.waitForTimeout(120);
  const restAfter = await rect(page, `${S} .choices .rail-lens`);
  s = await state(page);
  ok('reduced motion: the lens is at its stop at once, nothing is held or bounced, and it rests at the same size', during.every((a) => a !== 'true') && s.plan.length === 'voyage' && near(restAfter.w, 76) && near(restAfter.h, 41) && restAfter.x > restBefore.x + 100 && s.active === null, { during, moved: restAfter.x - restBefore.x });
  await page.close(); await calm.close();
  const touch = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, hasTouch: true, isMobile: true });
  page = await open(touch, 'page=today&glass=reference');
  const dip = await rect(page, `${S} [role="radio"]`);
  await page.touchscreen.tap(dip.x + dip.w / 2, dip.y + dip.h / 2); await page.waitForTimeout(700);
  s = await state(page);
  const order = await page.evaluate(() => Array.from(document.querySelectorAll('.ba-shell .apv [data-surface]')).map((e) => [e.getAttribute('data-surface'), Math.round(e.getBoundingClientRect().top)]));
  ok('on a phone the plan comes first and This week after it; a touch on a stop chooses it and starts nothing', order[0][0] === 'today' && order[1][0] === 'week' && order[1][1] > order[0][1] && s.plan.length === 'dip' && s.active === null && !(await page.evaluate(() => document.querySelector('.ba-shell .apv .apv-body').classList.contains('pointing'))), { order, plan: s.plan });
  await page.close(); await touch.close();
  ok('no errors on any page', errors.length === 0, errors.slice(0, 5));
} catch (e) {
  ok('the checks ran to their end', false, String(e).slice(0, 400));
} finally {
  const failed = results.filter((x) => !x.ok).length;
  writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, passed: results.length - failed, failed, results, errors }, null, 1));
  console.log(failed ? `\n${failed} failed, ${results.length - failed} passed` : `\nall passed (${results.length})`);
  await browser.close();
  process.exit(failed ? 1 : 0);
}
