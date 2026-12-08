// fly-look.mjs — staged stills of the seaplanes, for LOOKING at things that do not need a played
// flight: each aircraft at her berth, down into her hull and floats (is there sea inside?), with
// her engine running (is there a shadow that belongs to nothing?), the chase and cockpit views, the
// pylons and the start line from the air. It uses the page's own handles to put an aircraft
// somewhere; nothing here is a playtest, and nothing it shows is evidence that a body can fly her.
// (04 Seaplanes. Takes a play slot like every game run.)
//
//   node tools/playtest/policies/fly-look.mjs <out dir> [url] [flags]
//   e.g. node tools/playtest/policies/fly-look.mjs .local/look http://127.0.0.1:5304
//        node tools/playtest/policies/fly-look.mjs .local/look-wet http://127.0.0.1:5304 flyWetHull   (the M.33 without her dry hull)
import { mkdirSync } from 'node:fs';
import { launch } from '../lib/browser.mjs';
const out = process.argv[2] ?? '.local/look';
const base = process.argv[3] ?? 'http://127.0.0.1:5304';
const flags = process.argv[4] ?? '';
mkdirSync(out, { recursive: true });
const { browser, context } = await launch({ label: 'look (04 stills)' });
const shot = async (page, name) => { await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86 }); console.log('  ', name); };
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console: ' + m.text().slice(0, 200)); });
  await page.goto(`${base}/?noAudio&noCamera&noSave${flags ? '&' + flags : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(1500);
  const free = (x, y, z, yaw, pitch) => page.evaluate(([x, y, z, yaw, pitch]) => { const a = window.__app; a.setFreeCam(true); a.fly.setPose(a.camera.position.clone().set(x, y, z), (yaw * Math.PI) / 180, (pitch * Math.PI) / 180); }, [x, y, z, yaw, pitch]);
  const wait = (ms) => page.waitForTimeout(ms);
  const berth = await page.evaluate(() => window.__ARCADE.state(['berths']).berths);
  // ---- 1. each aircraft at her berth: from the sea, and looking down into the hull and floats
  for (const id of ['m33', 's6b', 'mc72']) {
    const b = berth[id];
    await free(b.x - 9, 3.2, b.z + 13, 215, -10); await wait(1800); await shot(page, `${id}-moored`);
    await free(b.x + 0.5, 5.5, b.z + 2.5, 180, -68); await wait(1500); await shot(page, `${id}-hull-from-above`);
    await free(b.x - 3.5, 1.0, b.z + 6.5, 205, -4); await wait(1500); await shot(page, `${id}-waterline`);
  }
  // ---- 2. engine running at the berth (the shadow under and beside her)
  await page.evaluate(() => { const a = window.__app; a.setFreeCam(false); });
  for (const id of ['m33', 's6b', 'mc72']) {
    await page.evaluate((id) => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id); const c = A.fleet.active; c.aboardT = 5; c.pilot.notch = 1; c.pilot.source = 'body'; }, id);
    await wait(700);
    // hold her at the berth with the engine running: stay in the 'aboard' phase
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.s.engine = true; c.s.startT = 0; c.s.power = 0.2; c.phase = 'aboard'; c.pilot.lever = 0.14; });
    const b = berth[id];
    await free(b.x - 8, 6, b.z + 10, 218, -24); await wait(2500); await shot(page, `${id}-engine-on-shadow`);
    await free(b.x - 12, 1.6, b.z - 0.5, 268, -2); await wait(1500); await shot(page, `${id}-engine-on-along-float`);
    await page.evaluate(() => window.__app.setFreeCam(false));
    await wait(300); await shot(page, `${id}-chase-at-berth`);
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.view = 2; });
    await wait(600); await shot(page, `${id}-cockpit-at-berth`);
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.view = 0; });
  }
  // ---- 3. in the air by the first pylon: chase, cockpit, and the pylon from outside
  for (const id of ['m33', 's6b']) {
    await page.evaluate((id) => {
      const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id);
      const c = A.fleet.active; c.aboardT = 5; c.phase = 'free'; const s = c.s;
      s.mode = 'air'; s.engine = true; s.power = 1; s.x = 700; s.z = 820; s.y = 70; s.chi = Math.PI / 2 + 0.25; s.v = 2.4 * c.A.stall; s.gamma = 0; s.phi = -0.9; c.pilot.notch = 3; c.pilot.lever = 1; c.pilot.source = 'body'; c.view = 0;
    }, id);
    await wait(900); await shot(page, `${id}-air-chase`);
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.view = 2; });
    await wait(500); await shot(page, `${id}-air-cockpit`);
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.view = 0; });
  }
  await free(1010, 14, 700, 300, -6); await wait(2000); await shot(page, 'pylon-1-from-outside');
  await free(250, 60, 300, 180, -14); await wait(2000); await shot(page, 'start-line-from-the-lighthouse');
  console.log(JSON.stringify(await page.evaluate(() => window.__ARCADE.state(['flyCourse', 'markers', 'fly']))).slice(0, 1500));
  if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 8));
} finally { await browser.close().catch(() => {}); }
