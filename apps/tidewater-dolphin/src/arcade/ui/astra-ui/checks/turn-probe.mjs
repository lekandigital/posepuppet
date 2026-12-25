// turn-probe.mjs — does a turn key held for the player by the interface turn the dolphin? (07 Glass, 2026-12-25)
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/turn-probe.mjs --out=<new folder> [--url=...] [--flags=world=legacy]
//
// In the real game, an outing as the dolphin, set down in open water (placed) at 5 m/s. Four trials of four seconds
// each, the heading read every 200 ms with what the swim controls say they hold:
//   A  nothing held                              (how much she turns by herself)
//   B  D held by a real key press in the frame   (the player's own key)
//   C  D held by the interface's own key()       (what "Turn back" does)
//   D  "Turn back" itself: game.signal('homeward')
// It asserts nothing: it prints the turn in each.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { launch } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5248');
const out = arg('out', ''); const extra = arg('flags', '');
if (!out || existsSync(out)) { console.error('turn-probe.mjs: --out=<new folder>'); process.exit(2); }
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { browser, context } = await launch({ viewport: { width: 1280, height: 720 }, label: '07 astra-ui turn probe: a held turn key' });
const record = {};
try {
  const page = await context.newPage();
  await page.goto(`${url}/?noAudio&noCamera&today=1&noSave&open${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!window.__GLASS && !!window.__GLASS.astra && window.__GLASS.astra.isShown', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.frameLocator('.ba-astra iframe').locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first().click();
  await page.waitForFunction(() => window.__ARCADE.state().ui.astra.page === 'Play', null, { timeout: 15000 });
  await page.waitForTimeout(800);
  const read = () => page.evaluate(() => { const D = window.__TIDEWATER_DOLPHIN, d = D.state(); let t = null; try { t = D.transport(); } catch (e) { t = String(e); } return { yaw: +d.yaw.toFixed(3), roll: +d.roll.toFixed(2), speed: +d.speed.toFixed(1), turning: window.__GLASS.astra.game.edgeFacts().turning, transport: t, focus: document.activeElement ? document.activeElement.tagName : null, frameFocus: document.querySelector('.ba-astra iframe').contentDocument.hasFocus(), pageFocus: document.hasFocus() }; });
  const trial = async (name, begin, end) => {
    await page.evaluate(() => window.__TIDEWATER_DOLPHIN.test.placeAndFace(0, 300, -1.0, 0, 5));
    await page.waitForTimeout(500);
    const rows = [await read()];
    await begin();
    for (let i = 0; i < 20; i++) { await sleep(200); rows.push(await read()); }
    await end();
    const turned = rows[rows.length - 1].yaw - rows[0].yaw;
    record[name] = { turnedRad: +turned.toFixed(2), rows: rows.filter((_, i) => i % 5 === 0) };
    console.log(`${name}: turned ${turned.toFixed(2)} rad in four seconds · roll at 2 s ${rows[10].roll} · interface turning ${rows[10].turning} · focus page ${rows[10].pageFocus}, frame ${rows[10].frameFocus} · transport ${JSON.stringify(rows[10].transport).slice(0, 260)}`);
  };
  await trial('A nothing held', async () => {}, async () => {});
  await trial('B a real D held in the frame', async () => { await page.keyboard.down('KeyD'); }, async () => { await page.keyboard.up('KeyD'); });
  await trial('C D held by the interface’s key()', async () => { await page.evaluate(() => window.__GLASS.astra.game.key('KeyD', true)); }, async () => { await page.evaluate(() => window.__GLASS.astra.game.key('KeyD', false)); });
  await trial('D Turn back (signal homeward)', async () => { record.signalReturned = await page.evaluate(() => window.__GLASS.astra.game.signal('homeward')); }, async () => {});
  await sleep(6000);
  record.afterTenSeconds = await read();
  console.log(`after Turn back, ten seconds on: yaw ${record.afterTenSeconds.yaw}, interface turning ${record.afterTenSeconds.turning} (signal returned ${record.signalReturned})`);
  await page.close();
} catch (e) { console.log('ERROR', String(e && e.stack ? e.stack : e).slice(0, 600)); }
finally { writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, flags: extra || null, at: new Date().toISOString(), record }, null, 1)); await browser.close(); }
