// live.mjs — Astra's interface over the real Tidewater world, photographed (07 Glass). No assertion is made about how
// it looks: the pictures are for a person. What is recorded beside each is what the game said at that moment.
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/live.mjs --out=<new folder> [--url=http://127.0.0.1:5247] [--only=themes,bodies,sizes]
//
//   themes   Light and Dark, each over daylight and over moonlight (08's ?bayMood=noon | moonlit): Today, Settings,
//            Controls, and the play display
//   bodies   one outing as each body and craft of the build: the play display as it opens, and after its own first
//            moves (a kick, strokes toward the float, the lever opened and a climb)
//   sizes    390 x 844, 844 x 390, 320 x 680, 320 x 640, and larger text: Today, Settings, Controls, play
//
// No camera, nothing saved.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { launch } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
// On a machine whose browser presents no WebGPU canvas (the box) the harness's mirror paints the game's frame on a 2D
// canvas: Astra's surface is put up again with that canvas as its picture, so that what is photographed is the bay.
const { mirrorWanted, installMirror, mirrorFresh } = await import(resolve(ROOT, 'tools/playtest/lib/mirror.mjs'));
const MIRROR = mirrorWanted();
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5247');
const out = arg('out', '');
const only = arg('only', 'themes,bodies,sizes').split(',');
if (!out) { console.error('live.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`live.mjs: ${out} exists: give a new folder (nothing is overwritten)`); process.exit(2); }
mkdirSync(out, { recursive: true });

const errors = [], record = [];
async function boot(context, query) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 300)));
  await page.goto(`${url}/?noAudio&noCamera&noSave&today=1${query ? '&' + query : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!window.__GLASS && window.__GLASS.mode === "astra" && !!window.__GLASS.astra && window.__GLASS.astra.isShown', null, { timeout: 90000 });
  if (MIRROR) { await page.evaluate(installMirror, { fps: 12 }).catch(() => null); await page.evaluate(() => window.__GLASS.astra.remount(document.querySelector('#fly-mirror'))); }
  await page.waitForTimeout(1500);
  return page;
}
const F = (page) => page.frameLocator('.ba-astra iframe');
const said = (page) => page.evaluate(() => {
  const A = window.__ARCADE.state(), G = window.__GLASS, s = G.astra.api.read();
  return {
    page: A.ui.astra.page, card: A.ui.card, who: G.providers.who().id, mode: A.mode, theme: s.preferences.theme, night: s.preferences.night, glass: s.preferences.glass,
    session: { speed: s.session.speed, elapsed: s.session.elapsed, kick: s.session.kick, altitude: s.session.altitude, course: s.session.course, landed: s.session.landed, dock: s.session.dock, notice: s.session.notice ?? null, turn: s.session.turn, pitch: s.session.pitch },
    limit: s.speedLimit, remaining: s.remaining, bay: A.bay ? { hour: A.bay.hour, sky: A.bay.sky, night: A.bay.night } : null,
    craft: A.craft ? { id: A.craft.id, status: A.craft.status, mode: A.craft.mode ?? null, height: A.craft.height ?? null, kmh: A.craft.kmh ?? null } : null,
    errors: A.ui.astra.errors,
  };
});
const shot = async (page, name) => { if (MIRROR) { await page.evaluate(mirrorFresh).catch(() => -1); await page.waitForTimeout(150); } await page.screenshot({ path: join(out, `${name}.png`) }); const s = await said(page); record.push({ name, ...s }); console.log(name, JSON.stringify({ page: s.page, who: s.who, theme: s.theme, night: s.night, session: s.session, craft: s.craft })); };
const press = async (page, name, ms = 600) => { await F(page).getByRole('button', { name, exact: true }).first().click(); await page.waitForTimeout(ms); };
const setTheme = async (page, name) => { await F(page).getByRole('button', { name: 'Settings' }).first().click(); await page.waitForTimeout(600); await F(page).getByRole('radio', { name, exact: true }).click(); await page.waitForTimeout(700); };
const choose = async (page, who) => {
  await F(page).getByRole('button', { name: /^Choose your character/ }).click(); await page.waitForTimeout(400);
  await F(page).locator('.audience-option', { hasText: who }).first().click(); await page.waitForTimeout(600);
};
const launchPlan = async (page) => { await F(page).locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first().click(); await page.waitForTimeout(3500); };

const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, label: '07 astra-ui pictures: the interface over the real bay' });
try {
  if (only.includes('themes')) {
    for (const water of ['noon', 'moonlit']) {
      for (const theme of ['Light', 'Dark']) {
        const page = await boot(context, `bayMood=${water}`);
        const tag = `theme-${theme.toLowerCase()}-over-${water}`;
        await setTheme(page, theme);
        await shot(page, `${tag}-settings`);
        await press(page, 'Sound'); await shot(page, `${tag}-sound`);
        await press(page, 'Back');
        await shot(page, `${tag}-today`);
        await F(page).getByRole('button', { name: 'Controls' }).first().click(); await page.waitForTimeout(900);
        await shot(page, `${tag}-controls`);
        await page.keyboard.press('Escape'); await page.waitForTimeout(600);
        await launchPlan(page);
        for (let i = 0; i < 4; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(350); }
        await shot(page, `${tag}-play`);
        await page.keyboard.press('Escape'); await page.waitForTimeout(800);
        await shot(page, `${tag}-paused`);
        await page.close();
      }
    }
    // With the bay: the interface follows the bay's own light
    for (const water of ['noon', 'moonlit']) {
      const page = await boot(context, `bayMood=${water}`);
      await shot(page, `theme-with-the-bay-over-${water}-today`);
      await page.close();
    }
  }
  if (only.includes('bodies')) {
    const page0 = await boot(context, 'bayMood=noon&open');
    await F(page0).getByRole('button', { name: /^Choose your character/ }).click(); await page0.waitForTimeout(400);
    const names = (await F(page0).locator('.audience-option').allInnerTexts()).map((x) => x.trim()).filter((x) => x && x !== 'Browse all');
    await page0.keyboard.press('Escape');
    await F(page0).getByRole('button', { name: /Browse all/ }).first().click(); await page0.waitForTimeout(900);
    await shot(page0, 'bodies-animals');
    await F(page0).getByRole('button', { name: 'Aircraft and boats', exact: true }).click(); await page0.waitForTimeout(800);
    await shot(page0, 'bodies-craft');
    await page0.close();
    console.log('the roster:', names.join(' | '));
    for (const who of names) {
      const page = await boot(context, 'bayMood=noon&open');
      const tag = `body-${who.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`;
      await choose(page, who);
      await shot(page, `${tag}-today`);
      await launchPlan(page);
      await shot(page, `${tag}-play-opens`);
      const s = await said(page);
      const kind = s.craft ? (s.craft.kmh !== null || /seaplane|macchi|supermarine/i.test(who) ? 'fly' : null) : null;
      if (/Rowboat|scull/i.test(who)) {
        // away from the float and back toward it
        await page.keyboard.down('KeyW'); await page.waitForTimeout(6000); await shot(page, `${tag}-play-rowing`);
        await page.keyboard.up('KeyW'); await page.waitForTimeout(5000); await shot(page, `${tag}-play-running-on`);
      } else if (kind === 'fly') {
        // the lever opened by the screen's own action, then whatever the hand of 18 does with it
        const lift = F(page).getByRole('button', { name: /^(Lift off|Climb)$/ }).first();
        if (await lift.count()) { await lift.click(); }
        await page.waitForTimeout(9000); await shot(page, `${tag}-play-takeoff`);
        await page.waitForTimeout(9000); await shot(page, `${tag}-play-airborne`);
        const act = F(page).getByRole('button', { name: /^(Skim|Level out|Climb)$/ }).first();
        if (await act.count()) { await act.click(); await page.waitForTimeout(7000); await shot(page, `${tag}-play-after-action`); }
      } else {
        for (let i = 0; i < 6; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(450); }
        await shot(page, `${tag}-play-moving`);
        await page.waitForTimeout(4000); await shot(page, `${tag}-play-later`);
      }
      await F(page).getByRole('button', { name: 'Controls' }).first().click().catch(() => {}); await page.waitForTimeout(900);
      await shot(page, `${tag}-controls`);
      await page.close();
    }
  }
  if (only.includes('sizes')) {
    for (const [w, h, name, large] of [[390, 844, 'phone', false], [844, 390, 'landscape', false], [320, 680, 'narrow', false], [320, 640, 'narrow-short', false], [1440, 900, 'large-text', true]]) {
      const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: 2, hasTouch: w < 900, isMobile: false });
      await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
      const page = await boot(ctx, 'bayMood=noon');
      if (large) { await F(page).getByRole('button', { name: 'Settings' }).first().click(); await page.waitForTimeout(600); await press(page, 'Larger text', 800); await shot(page, `size-${name}-settings`); await press(page, 'Back'); }
      else { await F(page).getByRole('button', { name: 'Settings' }).first().click(); await page.waitForTimeout(700); await shot(page, `size-${name}-settings`); await press(page, 'Back'); }
      await shot(page, `size-${name}-today`);
      await F(page).getByRole('button', { name: 'Controls' }).first().click(); await page.waitForTimeout(900);
      await shot(page, `size-${name}-controls`);
      await page.keyboard.press('Escape'); await page.waitForTimeout(600);
      await launchPlan(page);
      await F(page).getByRole('button', { name: 'Kick', exact: true }).click().catch(() => {}); await page.waitForTimeout(900);
      await shot(page, `size-${name}-play`);
      await page.close(); await ctx.close();
    }
  }
} catch (e) {
  errors.push('the run stopped: ' + String(e && e.stack ? e.stack : e).slice(0, 500));
  console.error(errors[errors.length - 1]);
} finally {
  writeFileSync(join(out, 'RECORD.json'), JSON.stringify({ url, at: new Date().toISOString(), record, errors }, null, 1));
  console.log(`${record.length} pictures; errors ${errors.length}`, errors.slice(0, 5));
  await browser.close();
}
