// approved.mjs — the approved design in the real game: its screens, pictured for the side-by-sides (07 Glass).
// Tidewater's engine is running behind every one.
//
//   node apps/tidewater-dolphin/src/arcade/ui/checks/approved.mjs --out=<new folder> [--url=http://127.0.0.1:5315]
//        [--only=today,pause,...] [--glass=reference|astra|enhanced|original] [--scale=2] [--size=1535x1024]
//
// One picture for each of the design's 29 comparison screens (tidewater-design evidence/organization/after/<name>.png),
// taken at that picture's own viewport: 1535 x 1024 at a device scale of 2 for the desktop ones, and the design's own
// sizes for the narrow, phone, short-landscape and larger-text ones. Each scene is reached the way a player reaches
// it (the page's own buttons and keys), from a fresh page. What each picture shows is written beside it (state.json).
//
// No camera is opened and nothing is saved (?noCamera&noSave). Pictures go to --out (never an existing folder).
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
const only = arg('only', '').split(',').filter(Boolean);
const glass = arg('glass', 'reference');
const scale = Number(arg('scale', '2'));
const [W, H] = arg('size', '1535x1024').split('x').map(Number);
if (!out) { console.error('approved.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`approved.mjs: ${out} exists: give a new folder (nothing is overwritten)`); process.exit(2); }
mkdirSync(out, { recursive: true });

const errors = [];
const record = {};
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function boot(context, query = '') {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 400)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push(m.text().slice(0, 400)); });
  await page.goto(`${url}/?noAudio&noCamera&noSave&today=1&glass=${glass}${query ? '&' + query : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!window.__GLASS && !!window.__GLASS.approved', null, { timeout: 60000 });
  await page.waitForFunction('window.__GLASS.approved.isOpen', null, { timeout: 60000 }).catch(() => {});
  if (MIRROR) { await page.evaluate(installMirror, { fps: 6 }).catch(() => null); await page.evaluate(mirrorFresh).catch(() => -1); }
  await page.waitForTimeout(900);
  return page;
}
const state = (page) => page.evaluate(() => {
  const h = document.documentElement, A = window.__ARCADE ? window.__ARCADE.state() : null;
  const a = document.activeElement;
  const rect = (e) => { const r = e.getBoundingClientRect(); return [Math.round(r.x * 10) / 10, Math.round(r.y * 10) / 10, Math.round(r.width * 10) / 10, Math.round(r.height * 10) / 10]; };
  return {
    glass: h.getAttribute('data-ba-glass'), drawn: h.getAttribute('data-ba-glass-draw'), theme: h.getAttribute('data-ba-theme'),
    ui: A ? A.ui : null,
    focus: a && a !== document.body ? (a.getAttribute('aria-label') || a.textContent || a.tagName).trim().slice(0, 40) : null,
    surfaces: Array.from(document.querySelectorAll('.apv [data-surface]')).map((e) => ({ name: e.getAttribute('data-surface'), rect: rect(e) })),
    title: (document.querySelector('.apv h1') || {}).textContent || null,
    viewport: [innerWidth, innerHeight, devicePixelRatio],
  };
});
/** a scene pictured at another size is saved under that size's name (it never replaces the desktop picture) */
let saveAs = null;
const shot = async (page, scene) => {
  const name = saveAs ?? scene;
  if (MIRROR) await page.evaluate(mirrorFresh).catch(() => -1);
  await page.waitForTimeout(350);
  await page.screenshot({ path: join(out, `${name}.png`), type: 'png' });
  record[name] = await state(page);
  console.log(`shot ${name} — ${record[name].title ?? ''} ${JSON.stringify(record[name].surfaces.map((s) => s.rect))}`);
};
const G = (page, fn, a) => page.evaluate(fn, a);
const click = async (page, text, scope = '.apv') => { await page.locator(`${scope} button`, { hasText: text }).first().click(); await page.waitForTimeout(350); };
const go = async (page, to, view) => { await G(page, ([t, v]) => window.__GLASS.approved.go(t, v || {}), [to, view]); await page.waitForTimeout(450); };
const launchOuting = async (page) => { await page.locator('.apv [data-primary]').first().click(); await page.waitForTimeout(1200); };
const pause = async (page) => { await page.keyboard.press('Escape'); await page.waitForTimeout(600); };
const plan = (page, id) => G(page, (b) => { const A = window.__GLASS.approved; A.planBody(b); A.refresh(); }, id);
const bodies = (page) => G(page, () => window.__GLASS.providers.bodies().map((b) => [b.id, b.name, b.kind]));

/** swim and leap once, by the keys the build in hand has (01's verb: hold C and let go; Tidewater's own dolphin: W then S) */
const leapOnce = async (p) => {
  const verb = await G(p, () => window.__GLASS.providers.verb());
  await p.keyboard.down('Space');
  for (let tries = 0; tries < 4; tries++) {
    await p.waitForTimeout(1600);
    if (verb) { await p.keyboard.down('KeyC'); await p.waitForTimeout(1100); await p.keyboard.up('KeyC'); await p.waitForTimeout(2600); }
    else { await p.keyboard.down('KeyW'); await p.waitForTimeout(1400); await p.keyboard.up('KeyW'); await p.keyboard.down('KeyS'); await p.waitForTimeout(2800); await p.keyboard.up('KeyS'); await p.waitForTimeout(1500); }
    if (await G(p, () => window.__GLASS.recorder.leaps > 0)) break;
  }
  await p.keyboard.up('Space');
  await p.waitForTimeout(500);
};

// each scene: a fresh page, then what a player does to get there
const SCENES = {
  today: async (p) => { await shot(p, 'today'); },
  picker: async (p) => { await p.locator('.apv .hit.audience').first().click(); await p.waitForTimeout(500); await shot(p, 'picker'); await p.keyboard.press('Escape'); },
  settings: async (p) => { await p.locator('.apv button[aria-label="Settings"]').first().click(); await p.waitForTimeout(600); await shot(p, 'settings'); },
  bay: async (p) => { await go(p, 'Settings', { tab: 1 }); await shot(p, 'bay'); },
  sound: async (p) => { await go(p, 'Settings', { tab: 2 }); await shot(p, 'sound'); },
  data: async (p) => { await go(p, 'Settings', { tab: 3 }); await shot(p, 'data'); },
  setup: async (p) => { await click(p, 'How you play'); await shot(p, 'setup'); },
  flight: async (p) => { await go(p, 'Flight'); await shot(p, 'flight'); },
  help: async (p) => { await go(p, 'Help'); await shot(p, 'help'); },
  breach: async (p) => { await go(p, 'Breach'); await shot(p, 'breach'); },
  roster: async (p) => { await click(p, 'Browse all'); await shot(p, 'roster'); },
  craft: async (p) => { await go(p, 'Bodies & craft', { tab: 1 }); await shot(p, 'craft'); },
  log: async (p) => { await click(p, 'View log'); await shot(p, 'log'); },
  places: async (p) => { await go(p, 'The log', { tab: 1 }); await shot(p, 'places'); },
  play: async (p) => { await launchOuting(p); await p.waitForTimeout(1500); await shot(p, 'play'); },
  pause: async (p) => { await launchOuting(p); await p.waitForTimeout(1500); await pause(p); await shot(p, 'pause'); },
  planning: async (p) => { await launchOuting(p); await p.waitForTimeout(800); await pause(p); await click(p, 'Plan next outing'); await shot(p, 'planning'); },
  switch: async (p) => {
    await launchOuting(p); await p.waitForTimeout(800); await pause(p); await click(p, 'Plan next outing');
    const all = await bodies(p); const other = all.find((b) => b[0] !== 'dolphin');
    if (other) await plan(p, other[0]);
    await p.waitForTimeout(400); await shot(p, 'switch');
  },
  finish: async (p) => { await launchOuting(p); await p.waitForTimeout(1500); await pause(p); await click(p, 'Finish session'); await shot(p, 'finish'); },
  summary: async (p) => {
    await launchOuting(p);
    // a little real swimming first, by the keys the game itself listens to
    await leapOnce(p);
    await pause(p); await click(p, 'Finish session'); await p.locator('.apv [data-tone="finish"]').click(); await p.waitForTimeout(900);
    await shot(p, 'summary');
  },
  controls: async (p) => {
    await launchOuting(p);
    await leapOnce(p);
    await pause(p); await click(p, 'Controls'); await shot(p, 'controls');
  },
  trial: async (p) => { await go(p, 'Sea trial'); await shot(p, 'trial'); },
  dark: async (p) => { await G(p, () => { const g = window.__GLASS; g.prefs.theme = 'dark'; g.theme.refresh(); g.approved.refresh(); }); await p.waitForTimeout(600); await shot(p, 'dark'); },
  'night-today': async (p) => {
    await G(p, () => { const a = window.__app; if (a && a.settings) a.settings.timeOfDay = 22.5; const g = window.__GLASS; g.prefs.theme = 'auto'; });
    await p.waitForTimeout(2500); await G(p, () => { const g = window.__GLASS; g.theme.refresh(); g.approved.refresh(); }); await p.waitForTimeout(700); await shot(p, 'night-today');
  },
  large: async (p) => { await G(p, () => { const g = window.__GLASS; g.prefs.size = 'large'; g.approved.refresh(); }); await go(p, 'Settings'); await p.waitForTimeout(600); await shot(p, 'large'); },
};
// the design's own sizes for the pictures that are not the desktop one
// the design's pictures that are not the desktop one, at their own sizes (device pixels at a scale of 2):
// narrow 780 x 1688 is Controls, phone 780 x 1688 is Today, phone-log 780 x 1688 is The log, landscape 1688 x 780 is
// Controls on a short page, large 720 x 1600 is Settings with larger text
const SIZES = { narrow: [390, 844, 'controls'], phone: [390, 844, 'today'], 'phone-log': [390, 844, 'log'], landscape: [844, 390, 'controls'], large: [360, 800, 'large'] };

const { browser, context } = await launch({ viewport: { width: W, height: H }, label: 'ui pictures: the approved design in the real game' });
let code = 0;
try {
  const names = only.length ? only : [...Object.keys(SCENES).filter((n) => !(n in SIZES)), ...Object.keys(SIZES)];
  const make = async (w, h) => {
    const ctx = await browser.newContext({ viewport: { width: w, height: h }, deviceScaleFactor: scale });
    await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
    return ctx;
  };
  const desktop = await make(W, H);
  for (const name of names) {
    const sized = SIZES[name];
    const ctx = sized ? await make(sized[0], sized[1]) : desktop;
    const scene = sized ? SCENES[sized[2]] : SCENES[name];
    if (!scene) { console.log(`no scene called ${name}`); continue; }
    const page = await boot(ctx);
    try {
      saveAs = sized ? name : null;
      await scene(page);
    } catch (e) { console.log(`FAIL ${name}: ${String(e).slice(0, 300)}`); errors.push(`${name}: ${String(e).slice(0, 300)}`); code = 1; await page.screenshot({ path: join(out, `${name}-failed.png`) }).catch(() => {}); }
    await page.close();
    if (sized) await ctx.close();
  }
} finally {
  writeFileSync(join(out, 'state.json'), JSON.stringify({ url, glass, scale, size: [W, H], errors, record }, null, 1));
  console.log(`${Object.keys(record).length} pictures in ${out}; ${errors.length} errors`);
  for (const e of errors.slice(0, 12)) console.log(`  error: ${e}`);
  await browser.close();
}
process.exit(code);
