// bird-probe.mjs — what the air is where an animal lives, read from a real page: the wind at each
// height over its home and over the places near it (for the butterfly: the flowers within a few
// metres), how much of it the plants keep off, and the canopy the place stands in. Numbers only: no
// keys, no flight. (05 Bird. A tuning aid: the offline tests fly in a model of a garden, and this
// says what the bay's garden is. Takes a play slot like every game run.)
//
//   node tools/playtest/policies/bird-probe.mjs <pteranodon|butterfly> [out dir] [url]
import { mkdirSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { launch } from '../lib/browser.mjs';

const who = process.argv[2] ?? 'butterfly';
const out = process.argv[3] ?? `.local/bird-probe-${who}`;
const base = process.argv[4] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5305';
// (never over what an earlier run left: evidence is not written over)
if (existsSync(out) && readdirSync(out).length) { console.error(`${out} is not empty: not written over`); process.exit(2); }
mkdirSync(out, { recursive: true });

const { browser, context } = await launch({ label: `bird-probe ${who} (05)` });
try {
  const page = await context.newPage();
  await page.goto(`${base}/?noAudio&noCamera&noSave&birdDebug&animal=${who}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(2500);
  const res = await page.evaluate((who) => {
    const B = window.__BIRD, c = B.animals.find((a) => a.id === who), g = (x, z) => Math.max(window.__app.terrainData.heightAt(x, z), 0);
    const r2 = (v) => Math.round(v * 100) / 100;
    const heights = who === 'butterfly' ? [0.1, 0.3, 0.6, 1, 1.5, 2, 2.5, 3, 4, 5, 7, 10, 15] : [2, 5, 10, 20, 40, 80, 150, 300];
    const places = [{ name: 'home', x: c.home.x, z: c.home.z, y: c.home.y }];
    if (c.perches) {
      const near = c.perches.all.map((p) => ({ ...p, d: Math.hypot(p.x - c.home.x, p.z - c.home.z) })).filter((p) => p.d > 2.5 && p.d < 40).sort((a, b) => a.d - b.d);
      const seenPlant = new Set();
      for (const p of near) { const k = `${p.plant}:${p.plantIndex}`; if (seenPlant.has(k)) continue; seenPlant.add(k); places.push({ name: `${p.plant} ${r2(p.d)} m off`, x: p.x, z: p.z, y: p.y }); if (places.length >= 6) break; }
      // and the open ground between here and the water
      places.push({ name: 'open sand', x: 10, z: -54, y: g(10, -54) });
    }
    const a = { ...c.airNow }, t = performance.now() / 1000;
    const rows = places.map((P) => {
      const gy = g(P.x, P.z);
      const prof = heights.map((h) => {
        let sp = 0, sh = 0, up = 0; const n = 12;
        // (a mean over a few seconds of gusts)
        for (let i = 0; i < n; i++) { c.air.sample(P.x, gy + h, P.z, t + i * 0.7, a); sp += Math.hypot(a.x, a.z); sh += a.shelter; up += a.y; }
        return { h, wind: r2(sp / n), shelter: r2(sh / n), up: r2(up / n) };
      });
      const cover = c.plants ? c.plants.cover(P.x, P.z) : null;
      return { name: P.name, x: r2(P.x), z: r2(P.z), ground: r2(gy), perchAgl: r2(P.y - gy), cover: cover && { c: r2(cover.c), h: r2(cover.h) }, prof };
    });
    return { who, wind: window.__ARCADE.fleet.ctx.wind, plants: c.plants ? c.plants.count : null, perches: c.perches ? c.perches.all.length : null, rows };
  }, who);
  writeFileSync(`${out}/probe.json`, JSON.stringify(res, null, 1));
  console.log(`wind ${JSON.stringify(res.wind)} · plants ${res.plants} · perches ${res.perches}`);
  for (const r of res.rows) {
    console.log(`${r.name}  (${r.x}, ${r.z}) ground ${r.ground} perch ${r.perchAgl} m up  cover ${JSON.stringify(r.cover)}`);
    console.log('   ' + r.prof.map((p) => `${p.h}m ${p.wind}(${p.shelter})`).join('  '));
  }
} finally {
  await context.close(); await browser.close();
}
