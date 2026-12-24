// frames.mjs — what each glass style costs in the real game (07 Glass). A measurement: it takes the
// machine alone (the kernel's measure lock), records nothing but frame intervals, and captures no
// picture while it measures.
//
//   node apps/tidewater-dolphin/src/arcade/ui/checks/frames.mjs --out=<new file.json> [--url=http://127.0.0.1:5207] [--seconds=8]
//
// For Original, Astra, Enhanced and Astra Reference, in three states (at play with only the corner showing; the
// settings sheet open; Today open), the time between animation frames: median, 95th and 99th
// percentile. The display's own rate caps what can be seen (60 a second here): a style that holds
// the cap shows the cap. Run it again with PLAYTEST_CHROME_ARGS="--disable-frame-rate-limit
// --disable-gpu-vsync" to see what is left under the cap. Also the script time of the glass pass
// (collecting panes and recording its passes) and how many passes it drew.
// (2026-12-22: the interface is now the approved design, checked by approved-game.mjs. This file checks the interface as
// it was before it, which is still in the build: every page it opens is opened with ui=legacy. No assertion was changed.)
import { existsSync, writeFileSync, mkdirSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const { launch } = await import(resolve(HERE, '../../../../../../tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5207');
const out = arg('out', '');
const seconds = Number(arg('seconds', '8'));
if (!out) { console.error('frames.mjs: --out=<new file.json> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`frames.mjs: ${out} exists: give a new name (nothing is overwritten)`); process.exit(2); }
mkdirSync(dirname(resolve(out)), { recursive: true });
const [vw, vh] = arg('viewport', '1280x720').split('x').map(Number);

const { browser, context, others } = await launch({ viewport: { width: vw, height: vh }, slot: 'measure', label: 'ui frames: each glass style' });
const rows = [];
try {
  const page = await context.newPage();
  await page.goto(`${url}/?noAudio&noCamera&noSave&ui=legacy`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__GLASS)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(4000); // the world settles
  const adapter = await page.evaluate(async () => { try { const a = await navigator.gpu.requestAdapter(); const i = a.info || {}; return `${i.vendor || ''} ${i.architecture || ''} ${i.description || ''}`.trim(); } catch { return 'unknown'; } });
  const states = [
    ['at play (the corner only)', () => {}],
    ['the settings sheet open', () => { window.__GLASS.menu('gear'); }],
    ['Today open', () => { window.__GLASS.today(); }],
  ];
  for (const [state, enter] of states) {
    for (const style of ['original', 'astra', 'enhanced', 'reference']) {
      if (await page.evaluate(() => window.__ARCADE.state().ui.card !== 'none')) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
      await page.evaluate(enter);
      await page.evaluate((s) => window.__GLASS.style(s), style);
      await page.waitForTimeout(1500);
      const r = await page.evaluate((secs) => new Promise((ok) => {
        const d = []; const ms = []; let last = performance.now(); const end = last + secs * 1000;
        const c = window.__GLASS.glass.compositor;
        const tick = (now) => { d.push(now - last); last = now; if (c && c.passes) ms.push(c.lastMs); if (now < end) requestAnimationFrame(tick); else {
          d.sort((a, b) => a - b); const q = (p) => d[Math.min(d.length - 1, Math.floor(p * d.length))];
          ok({ frames: d.length, fps: +(d.length / secs).toFixed(1), p50: +q(0.5).toFixed(2), p95: +q(0.95).toFixed(2), p99: +q(0.99).toFixed(2), worst: +d[d.length - 1].toFixed(1),
            glassScriptMs: ms.length ? +(ms.reduce((a, b) => a + b, 0) / ms.length).toFixed(3) : 0, passes: c ? c.passes : 0, regions: window.__GLASS.glass.regionCount, drawn: document.documentElement.getAttribute('data-ba-glass-draw') });
        } };
        requestAnimationFrame(tick);
      }), seconds);
      rows.push({ state, style, ...r });
      console.log(`${state.padEnd(28)} ${style.padEnd(9)} ${String(r.fps).padStart(6)} fps · p50 ${r.p50} ms · p95 ${r.p95} · p99 ${r.p99} · worst ${r.worst} · glass ${r.passes} passes, ${r.regions} panes, script ${r.glassScriptMs} ms · drawn ${r.drawn}`);
    }
  }
  await page.evaluate(() => { window.__GLASS.style(null); });
  writeFileSync(out, JSON.stringify({ made: new Date().toISOString(), url, where: process.env.PLAYTEST_WHERE ?? process.platform, adapter, viewport: [vw, vh], seconds, chromeArgs: process.env.PLAYTEST_CHROME_ARGS ?? '', othersOnTheMachine: others ? others() : null, rows }, null, 1));
  console.log(`adapter: ${adapter} · ${out}`);
} finally { await browser.close(); }
