// edge-drive.mjs — what happens to a dolphin swum straight at the world's edge? (07 Glass, 2026-12-25)
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/edge-drive.mjs --out=<new folder> [--url=...] [--flags=world=legacy]
//
// In the real game, through the default interface: an outing as the dolphin; she is set down 120 m inside the north
// limit facing out (placed) and kicked on by Space for 40 seconds, with nobody steering and no button pressed. Every
// half second: where she is, her heading and speed, the simulation's own distance to the shore, its contact state,
// 19's underwater state where the build has it, what the current is doing, and Astra's cue. It asserts nothing.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { launch } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5248');
const out = arg('out', ''); const extra = arg('flags', '');
if (!out || existsSync(out)) { console.error('edge-drive.mjs: --out=<new folder>'); process.exit(2); }
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { browser, context } = await launch({ viewport: { width: 1280, height: 720 }, label: '07 astra-ui edge drive: a dolphin swum at the edge' });
const rows = [];
try {
  const page = await context.newPage();
  await page.goto(`${url}/?noAudio&noCamera&today=1&noSave&open${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!window.__GLASS && !!window.__GLASS.astra && window.__GLASS.astra.isShown', null, { timeout: 120000 });
  await page.waitForTimeout(1200);
  await page.frameLocator('.ba-astra iframe').locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first().click();
  await page.waitForFunction(() => window.__ARCADE.state().ui.astra.page === 'Play', null, { timeout: 15000 });
  const limit = await page.evaluate(() => window.__app.terrainData.size / 2 - window.__TIDEWATER_DOLPHIN.WORLD_PARAMS.EDGE_MARGIN);
  await page.evaluate((z) => window.__TIDEWATER_DOLPHIN.test.placeAndFace(0, z, -1.0, 0, 5), limit - 120);
  const t0 = Date.now(); let kickAt = 0;
  while (Date.now() - t0 < 40000) {
    if (Date.now() - kickAt > 480) { await page.keyboard.press('Space'); kickAt = Date.now(); }
    rows.push(await page.evaluate((limit) => {
      const D = window.__TIDEWATER_DOLPHIN, d = D.state(), A = window.__ARCADE.state(), g = window.__GLASS.astra;
      let contact = null; try { contact = D.test.contactState(); } catch (e) { /* none */ }
      const deep = A.deep ? { phase: A.deep.phase ?? null, backing: A.deep.sim ? A.deep.sim.backing ?? null : A.deep.backing ?? null, backOffs: A.deep.sim ? A.deep.sim.backOffs ?? null : A.deep.backOffs ?? null, touching: A.deep.touching ?? null } : null;
      const c = A.current, o = A.outing;
      const snap = g.api.read();
      return { z: +d.z.toFixed(1), x: +d.x.toFixed(1), toLimit: +(limit - d.z).toFixed(1), yaw: +d.yaw.toFixed(2), speed: +d.speed.toFixed(2), phase: d.phase, shoreDist: d.shoreDist === undefined ? null : +(+d.shoreDist).toFixed(1), inWater: d.inWater, contact, deep, current: c ? { phase: c.phase ?? null } : null, outing: o ? { phase: o.phase ?? null, t: o.t ?? null } : null, notice: snap.session.notice ?? null, edge: g.game.edgeFacts(), held: A.ui.astra.passed };
    }, limit));
    await sleep(420);
  }
  await page.close();
} catch (e) { console.log('ERROR', String(e && e.stack ? e.stack : e).slice(0, 600)); }
finally {
  writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, flags: extra || null, at: new Date().toISOString(), rows }, null, 1));
  for (const [i, r] of rows.entries()) if (i % 4 === 0 || (i && Math.abs(r.yaw - rows[i - 1].yaw) > 0.4)) console.log(`${String(i).padStart(3)} z ${r.z} (to limit ${r.toLimit}) x ${r.x} yaw ${r.yaw} speed ${r.speed} ${r.phase} shore ${r.shoreDist} contact ${JSON.stringify(r.contact)} deep ${JSON.stringify(r.deep)} outing ${JSON.stringify(r.outing)} notice ${r.notice} edge ${JSON.stringify(r.edge)}`);
  await browser.close();
}
