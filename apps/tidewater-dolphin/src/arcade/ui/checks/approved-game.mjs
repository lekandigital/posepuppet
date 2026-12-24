// approved-game.mjs — the approved design in the real game, driven as a player would (07 Glass). Tidewater's engine
// is running behind every step.
//
//   node apps/tidewater-dolphin/src/arcade/ui/checks/approved-game.mjs --out=<new folder> [--url=http://127.0.0.1:5315]
//
// One line for each thing checked:
//   · Today opens before play; choosing a length or a character does not start anything
//   · Space with a menu open and nothing focused does not reach the game (the known fault), and does once playing
//   · the session example of the brief: a 4 minute dolphin swim, paused; the next outing planned with another
//     character and 18 minutes; Help and Settings browsed; a copy of the preferences saved, something changed, the
//     copy restored; the dolphin still paused at the same second; finish to switch, asked once; the dolphin's
//     result with both questions unanswered; Done; Today with the plan as it was left and no way "back"; the new
//     outing launched
//   · the order of Paused; the outing's clock holds while paused; "Help for" changes neither who the player is nor
//     the camera; no dolphin readings beside another character
//   · focus comes back to the control that opened a page; all four glass styles draw the same page in place
//   · with saving on, in a profile of its own: the plan and a saved copy survive a reload
//
// No camera is opened. The first part does not save; the last part saves only to its own profile.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { launch } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/browser.mjs'));
const { mirrorWanted, installMirror, mirrorFresh } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/mirror.mjs'));
const MIRROR = mirrorWanted();
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5315');
const out = arg('out', '');
if (!out) { console.error('approved-game.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`approved-game.mjs: ${out} exists: give a new folder (nothing is overwritten)`); process.exit(2); }
mkdirSync(out, { recursive: true });

const results = [];
const ok = (name, cond, detail = null) => { results.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null && detail !== undefined ? ' — ' + JSON.stringify(detail) : ''}`); };
const errors = [];

async function boot(context, query) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 300)); });
  await page.goto(`${url}/?noAudio&noCamera${query ? '&' + query : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!window.__GLASS && !!window.__GLASS.approved', null, { timeout: 60000 });
  if (MIRROR) { await page.evaluate(installMirror, { fps: 6 }).catch(() => null); await page.evaluate(mirrorFresh).catch(() => -1); }
  await page.waitForTimeout(1200);
  return page;
}
const st = (page) => page.evaluate(() => {
  const A = window.__ARCADE.state(), G = window.__GLASS, h = document.documentElement, a = document.activeElement;
  const d = window.__TIDEWATER_DOLPHIN && window.__TIDEWATER_DOLPHIN.state ? window.__TIDEWATER_DOLPHIN.state() : null;
  const text = (q) => { const e = document.querySelector(q); return e ? e.textContent.trim().replace(/\s+/g, ' ') : null; };
  return {
    ui: A.ui.approved, card: A.ui.card, glass: h.getAttribute('data-ba-glass'), drawn: h.getAttribute('data-ba-glass-draw'), regions: G.glass.regionCount,
    who: G.providers.who().id, cameraOn: G.providers.camera.on(), kicks: A.session.kicks, simKicks: d ? d.kickCount : null, playSec: A.session.playSec,
    h1: text('.ba-shell .apv h1'), primary: text('.ba-shell .apv [data-primary]'), paused: text('.ba-shell .apv .paused-plan'),
    hud: text('.apv-play .hud span'), hudShown: !!document.querySelector('.apv-play') && !document.querySelector('.apv-play').hidden,
    focus: a && a !== document.body ? (a.getAttribute('data-return') || a.getAttribute('aria-label') || a.textContent || a.tagName).trim().replace(/\s+/g, ' ').slice(0, 48) : null,
    size: G.prefs.size ?? 'standard',
  };
});
const shot = async (page, name) => { if (MIRROR) await page.evaluate(mirrorFresh).catch(() => -1); await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 86 }); };
const S = '.ba-shell .apv';
const button = (page, text) => page.locator(`${S} button`, { hasText: text }).first();
const press = async (page, text) => { await button(page, text).click(); await page.waitForTimeout(450); };
const radio = async (page, name) => { await page.locator(`${S} [role="radio"]`, { hasText: new RegExp(`^${name}`) }).first().click(); await page.waitForTimeout(700); };
const tab = async (page, name) => { await page.locator(S).getByRole('button', { name, exact: true }).first().click(); await page.waitForTimeout(700); };
const choose = async (page, name) => {
  await page.locator(`${S} .hit.audience`).first().click(); await page.waitForTimeout(350);
  await page.locator('.apv dialog .audience-option', { hasText: new RegExp(`^${name}$`) }).first().click(); await page.waitForTimeout(450);
};
const blurAll = (page) => page.evaluate(() => { const a = document.activeElement; if (a && a.blur) a.blur(); });

const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, label: 'ui check: the approved design in the real game' });
let code = 0;
try {
  // ------------------------------------------------------------ Today, before play
  const page = await boot(context, 'noSave&today=1&glass=reference');
  await page.waitForFunction('window.__GLASS.approved.isOpen', null, { timeout: 30000 }).catch(() => {});
  let s = await st(page);
  ok('Today opens before play', s.ui && s.ui.page === 'Today' && s.card === 'today' && s.h1 === 'Today', { page: s.ui && s.ui.page, card: s.card });
  ok('nothing is under way yet, and its one action is to swim', s.ui.active === null && s.primary === 'Swim' && !s.hudShown, { primary: s.primary });
  const bodies = await page.evaluate(() => window.__GLASS.providers.bodies().map((b) => [b.id, b.name, b.kind]));
  const other = bodies.find((b) => b[0] !== 'dolphin') ?? null;
  await shot(page, '01-today');

  await radio(page, 'Dip');
  s = await st(page);
  ok('choosing a length changes the plan and starts nothing', s.ui.plan.length === 'dip' && s.ui.active === null && s.card === 'today' && s.ui.page === 'Today', s.ui.plan);
  if (other) {
    await choose(page, other[1]);
    s = await st(page);
    ok(`choosing a character (${other[1]}) changes the plan and starts nothing: the player is still the dolphin`, s.ui.plan.body === other[0] && s.who === 'dolphin' && s.ui.active === null && s.card === 'today', { plan: s.ui.plan, who: s.who });
    await choose(page, 'Dolphin');
  } else ok('choosing a character: only the dolphin is in this build (nothing else to choose)', true, bodies);

  // Space, a menu open, nothing focused: the known fault
  await blurAll(page);
  const before = await st(page);
  for (let i = 0; i < 4; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(160); }
  await page.waitForTimeout(500);
  s = await st(page);
  ok('Space with a menu open and nothing focused does not reach the game', s.simKicks === before.simKicks && s.kicks === before.kicks && s.card === 'today' && s.ui.active === null, { before: before.simKicks, after: s.simKicks });
  await page.mouse.click(8, 8);
  for (let i = 0; i < 3; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(160); }
  s = await st(page);
  ok('nor after a click on the open water beside the panels', s.simKicks === before.simKicks && s.card === 'today', { after: s.simKicks });

  // ------------------------------------------------------------ the outing
  await page.locator(`${S} [data-primary]`).first().click();
  await page.waitForTimeout(1500);
  s = await st(page);
  ok('Swim begins the outing: the page is gone, the bay is being played, the display says who and how long', s.card === 'none' && s.ui.active && s.ui.active.body === 'dolphin' && s.ui.active.length === 'dip' && s.ui.active.minutes === 4 && s.hudShown && /^Dolphin · 0:0\d$/.test(s.hud ?? ''), { active: s.ui.active, hud: s.hud });
  const k0 = s.simKicks;
  for (let i = 0; i < 5; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(240); }
  await page.waitForTimeout(600);
  s = await st(page);
  ok('once playing, Space is the game\'s again', (s.simKicks ?? 0) > (k0 ?? 0), { before: k0, after: s.simKicks });
  await shot(page, '02-play');

  // a real leap, by the keys this build has (01's verb: hold C and let go; Tidewater's own dolphin: dive with W, climb with S)
  const verb = await page.evaluate(() => window.__GLASS.providers.verb());
  await page.keyboard.down('Space');
  for (let tries = 0; tries < 4; tries++) {
    await page.waitForTimeout(1600);
    if (verb) { await page.keyboard.down('KeyC'); await page.waitForTimeout(1100); await page.keyboard.up('KeyC'); await page.waitForTimeout(2600); }
    else { await page.keyboard.down('KeyW'); await page.waitForTimeout(1400); await page.keyboard.up('KeyW'); await page.keyboard.down('KeyS'); await page.waitForTimeout(2800); await page.keyboard.up('KeyS'); await page.waitForTimeout(1500); }
    if ((await st(page)).ui.leaps > 0) break;
  }
  await page.keyboard.up('Space');
  await page.waitForTimeout(600);
  s = await st(page);
  const leap = s.ui.leap;
  ok('a leap in the bay leaves the game\'s own measured trace: fourteen heights, below the waterline and then above it', s.ui.leaps >= 1 && !!leap && Array.isArray(leap.samples) && leap.samples.length === 14 && Math.min(...leap.samples) < 0 && Math.max(...leap.samples) > 0.2 && leap.samples[13] === Math.max(...leap.samples), { verb, leaps: s.ui.leaps, leap });
  ok('its three readings are measurements of that leap (none is the design\'s pictured 79, 55 or 86 per cent)', !!leap && leap.meters.length === 3 && leap.meters.every((m) => m >= 0 && m <= 1) && !(Math.abs(leap.meters[0] - 0.79) < 1e-6 && Math.abs(leap.meters[1] - 0.55) < 1e-6 && Math.abs(leap.meters[2] - 0.86) < 1e-6), leap && leap.meters);

  await page.keyboard.press('Escape'); await page.waitForTimeout(700);
  s = await st(page);
  const pausedAt = s.ui.active ? s.ui.active.elapsed : -1;
  const order = await page.evaluate(() => Array.from(document.querySelectorAll('.ba-shell .apv section.pause button')).map((b) => (b.getAttribute('aria-label') || b.textContent).trim().replace(/\s+/g, ' ')));
  ok('Esc pauses: Paused, in the design\'s order', s.ui.page === 'Paused' && order.join(' | ') === 'Resume play | Controls | The log | Help | Settings | Plan next outing | Finish session', order);
  await page.waitForTimeout(1600);
  s = await st(page);
  ok('the outing\'s clock holds while paused', s.ui.active.elapsed === pausedAt, { pausedAt, later: s.ui.active.elapsed });
  await shot(page, '03-paused');

  // ---- plan the next outing: another character, 18 minutes
  await press(page, 'Plan next outing');
  await radio(page, 'Voyage');
  if (other) await choose(page, other[1]);
  s = await st(page);
  const want = other ? other[0] : 'dolphin';
  ok('Plan next outing is Today, saying the dolphin is paused, with the next outing planned beside it', s.ui.page === 'Today' && /^Dolphin paused · \d:\d\d of 4 min$/.test(s.paused ?? '') && s.ui.plan.length === 'voyage' && s.ui.plan.body === want, { paused: s.paused, plan: s.ui.plan });
  ok('the outing under way is untouched by the plan', s.ui.active.body === 'dolphin' && s.ui.active.length === 'dip' && s.ui.active.minutes === 4 && s.who === 'dolphin' && s.ui.active.elapsed === pausedAt, s.ui.active);
  ok('its action now finishes the swim to switch', s.primary === 'Finish swim to switch', { primary: s.primary });
  await shot(page, '04-planned');

  // ---- browse Help and Settings; save a copy, change something, restore it
  await press(page, 'Controls');
  s = await st(page);
  ok('Controls from Today reads the planned character\'s controls', s.ui.page === 'Controls' && s.ui.topic === want, { topic: s.ui.topic });
  if (other) {
    const meters = await page.locator(`${S} [role="meter"]`).count();
    ok('no dolphin readings beside another character', meters === 0, { meters });
    await choose(page, 'Dolphin');
    s = await st(page);
    ok('"Help for" changes whose controls are read, and neither who the player is nor the camera', s.ui.topic === 'dolphin' && s.who === 'dolphin' && s.cameraOn === false && s.ui.plan.body === want && s.ui.active.body === 'dolphin', { topic: s.ui.topic, who: s.who, plan: s.ui.plan.body });
  }
  {
    const panel = await page.evaluate(() => ({ title: (document.querySelector('.ba-shell .apv .leap h2') || {}).textContent || null, meters: Array.from(document.querySelectorAll('.ba-shell .apv [role="meter"]')).map((m) => Number(m.getAttribute('aria-valuenow'))), solid: !!document.querySelector('.ba-shell .apv .leap path[stroke="#20eeff"]'), dashed: !!document.querySelector('.ba-shell .apv .leap path[stroke-dasharray]') }));
    ok(leap ? 'the dolphin\'s Controls show that leap: "Last leap", its solid trace, the dashed guide, and the three readings' : 'with no leap recorded the panel is the guide alone, and says so', leap ? panel.title === 'Last leap' && panel.solid && panel.dashed && panel.meters.length === 3 && panel.meters.every((m, i) => m === Math.round(100 * Math.min(1, Math.max(0, leap.meters[i])))) : panel.title === 'Leap guide' && !panel.solid && panel.dashed && panel.meters.length === 0, panel);
  }
  await shot(page, '05-controls');
  await page.keyboard.press('Escape'); await page.waitForTimeout(500);
  s = await st(page);
  ok('Esc goes back to Today, with the focus on the link that was used', s.ui.page === 'Today' && /^Controls/.test(s.focus ?? ''), { focus: s.focus });
  await page.locator(`${S} button[aria-label="Settings"]`).first().click(); await page.waitForTimeout(500);
  await tab(page, 'Data');
  await press(page, 'Save a copy');
  const said1 = await page.locator(`${S} [role="status"]`).textContent();
  await tab(page, 'Look');
  await page.locator(`${S} .row`, { hasText: 'Larger text' }).locator('button').first().click(); await page.waitForTimeout(900);
  s = await st(page);
  const wasLarge = s.size === 'large';
  await tab(page, 'Data');
  const replace = await button(page, 'Replace copy').count();
  await press(page, 'Restore copy');
  s = await st(page);
  ok('a copy of the preferences is saved, a change makes its button "Replace copy", and restoring puts the change back', /saved/.test(said1 ?? '') && wasLarge && replace === 1 && s.size === 'standard', { said1, wasLarge, replace, size: s.size });
  ok('restoring leaves the outing in progress alone: the dolphin, paused at the same second, and the plan as it was', s.ui.active.body === 'dolphin' && s.ui.active.elapsed === pausedAt && s.ui.plan.body === want && s.ui.plan.length === 'voyage' && s.who === 'dolphin', { active: s.ui.active, plan: s.ui.plan });
  await shot(page, '06-data');
  await press(page, 'Back');
  s = await st(page);
  ok('Back from Settings is Today again', s.ui.page === 'Today', { page: s.ui.page, focus: s.focus });

  // ---- finish to switch: asked once
  await page.locator(`${S} [data-primary]`).first().click(); await page.waitForTimeout(500);
  s = await st(page);
  const body = await page.locator(`${S} section`).first().innerText();
  ok('finishing early asks once', s.ui.page === 'Finish' && s.h1 === 'Finish swim?' && (!other || body.includes(`${other[1]} will be ready on Today after the results.`)), { h1: s.h1 });
  await shot(page, '07-finish');
  await page.locator(`${S} [data-tone="finish"]`).click(); await page.waitForTimeout(1200);
  s = await st(page);
  ok('and then shows the dolphin\'s result, with the game\'s own ending behind it', s.ui.page === 'Summary' && s.card === 'ending' && s.h1 === 'Today’s swim' && s.ui.completed && s.ui.completed.body === 'dolphin' && s.ui.active === null, { page: s.ui.page, card: s.card, completed: s.ui.completed });
  const answers = await page.locator(`${S} .question [role="radio"]`).count();
  ok('both questions are unanswered and closed', s.ui.reflection.feeling === -1 && s.ui.reflection.effort === -1 && answers === 0, s.ui.reflection);
  await shot(page, '08-result');
  await press(page, 'Done'); await page.waitForTimeout(700);
  s = await st(page);
  ok('Done is Today, with the plan as it was left, nothing paused and nowhere to go "back" to', s.ui.page === 'Today' && s.card === 'today' && s.ui.plan.body === want && s.ui.plan.length === 'voyage' && s.paused === null && s.ui.from === null && s.ui.active === null && s.ui.completed === null, { plan: s.ui.plan, from: s.ui.from });
  await shot(page, '09-today-again');
  await page.locator(`${S} [data-primary]`).first().click(); await page.waitForTimeout(2200);
  s = await st(page);
  ok(`launching it starts the new outing${other ? ` as the ${other[1].toLowerCase()}` : ''}, 18 minutes, with nothing answered`, s.card === 'none' && s.ui.active && s.ui.active.body === want && s.ui.active.minutes === 18 && s.who === want && s.ui.reflection.feeling === -1 && s.ui.reflection.effort === -1, { active: s.ui.active, who: s.who });
  await shot(page, '10-second-outing');

  // ------------------------------------------------------------ the four glass styles, in place
  await page.keyboard.press('Escape'); await page.waitForTimeout(600);
  await press(page, 'Settings');
  const styles = [];
  for (const [name, id] of [['Original', 'original'], ['Astra', 'astra'], ['Enhanced', 'enhanced'], ['Reference', 'reference']]) {
    await radio(page, name); await page.waitForTimeout(500);
    s = await st(page);
    styles.push({ id, glass: s.glass, drawn: s.drawn, regions: s.regions, page: s.ui.page, focus: s.focus });
    await shot(page, `11-style-${id}`);
  }
  ok('each glass style is chosen in place: the page, and the focus, stay where they were', styles.every((x) => x.glass === x.id && x.page === 'Settings' && new RegExp(x.id === 'reference' ? 'Reference' : `^${x.id[0].toUpperCase() + x.id.slice(1)}`).test(x.focus ?? '')), styles);
  ok('Original is its own CSS glass; the other three are drawn on the engine\'s device, with the panel and its controls as regions', styles[0].drawn === 'css' && styles.slice(1).every((x) => x.drawn === 'gpu' && x.regions >= 2), styles.map((x) => [x.id, x.drawn, x.regions]));
  const sound = await page.evaluate(() => window.__GLASS.providers.gear().find((x) => x.id === 'sound')?.controls.map((c) => c.id) ?? null);
  ok('without 06 in the build there is no Narrator row, and the page still works', !sound || !sound.includes('narrator'), sound);
  await page.close();

  // ------------------------------------------------------------ saved, in a profile of its own
  const saved = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await saved.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
  let p2 = await boot(saved, 'today=1&glass=reference');
  await p2.waitForFunction('window.__GLASS.approved.isOpen', null, { timeout: 30000 }).catch(() => {});
  await radio(p2, 'Voyage');
  if (other) await choose(p2, other[1]);
  await p2.locator(`${S} button[aria-label="Settings"]`).first().click(); await p2.waitForTimeout(500);
  await tab(p2, 'Data'); await press(p2, 'Save a copy');
  await p2.waitForTimeout(600);
  await p2.close();
  p2 = await boot(saved, 'today=1');
  await p2.waitForFunction('window.__GLASS.approved.isOpen', null, { timeout: 30000 }).catch(() => {});
  s = await st(p2);
  const copy = await p2.evaluate(() => { const c = window.__GLASS.prefs.copy; return c ? { body: c.body, length: c.values['plan:length'] } : null; });
  ok('after a reload the plan and the saved copy are still there', s.ui.plan.length === 'voyage' && s.ui.plan.body === (other ? other[0] : 'dolphin') && !!copy && copy.length === 'voyage', { plan: s.ui.plan, copy });
  ok('and the style named for the first visit was not written by it', s.glass === 'original', { glass: s.glass });
  await p2.close();

  ok('no errors on the page', errors.length === 0, errors.slice(0, 6));
} catch (e) {
  ok('the check ran to its end', false, String(e).slice(0, 400));
} finally {
  const failed = results.filter((r) => !r.ok).length;
  writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, passed: results.length - failed, failed, results, errors }, null, 1));
  console.log(failed ? `\n${failed} failed, ${results.length - failed} passed` : `\nall passed (${results.length})`);
  code = failed ? 1 : 0;
  await browser.close();
}
process.exit(code);
