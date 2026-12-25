// edge-probe.mjs — where does the water end, as the swim simulation has it? (07 Glass, 2026-12-25)
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/edge-probe.mjs --out=<new folder> [--url=...] [--flags=world=legacy]
//
// In the real game: along the four rays from the world's middle and along the ray from the float, the game's own
// answers to "is this water", "how deep", "how far to the shore", every 8 m over the last 240 m before the terrain's
// border. It asserts nothing: it prints where water stops being swimmable on each ray, beside where the terrain's
// border (less the simulation's own margin) is.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { launch } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5248');
const out = arg('out', ''); const extra = arg('flags', '');
if (!out || existsSync(out)) { console.error('edge-probe.mjs: --out=<new folder>'); process.exit(2); }
mkdirSync(out, { recursive: true });
const { browser, context } = await launch({ viewport: { width: 1280, height: 720 }, label: '07 astra-ui edge probe: where the water ends' });
try {
  const page = await context.newPage();
  await page.goto(`${url}/?noAudio&noCamera&today=0&noSave${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForTimeout(1500);
  const r = await page.evaluate(() => {
    const D = window.__TIDEWATER_DOLPHIN, W = D.world, size = window.__app.terrainData.size, margin = D.WORLD_PARAMS.EDGE_MARGIN, half = size / 2, limit = half - margin;
    const berths = Object.values(window.__ARCADE.state().berths || {}).filter((b) => b.tie !== 'none');
    const home = berths.length ? { x: berths.reduce((a, b) => a + b.x, 0) / berths.length, z: Math.max(...berths.map((b) => b.z)) + 5 } : { x: 0, z: 0 };
    const rays = [['north (+z)', 0, 1], ['south (-z)', 0, -1], ['east (+x)', 1, 0], ['west (-x)', -1, 0]];
    const out = { size, margin, limit, home, spawn: (() => { const s = D.state(); return [Math.round(s.x), Math.round(s.z)]; })(), rays: [] };
    for (const [name, dx, dz] of rays) {
      for (const [from, ox, oz] of [['the middle', 0, 0], ['the float', home.x, home.z]]) {
        const pts = [];
        let lastWater = null;
        for (let d = limit - 400; d <= half; d += 8) {
          const x = dx ? dx * d : ox, z = dz ? dz * d : oz;
          const p = { d, water: W.inWater(x, z), depth: +W.depthAt(x, z).toFixed(1), shore: +W.shoreDistance(x, z).toFixed(1) };
          if (p.water) lastWater = d;
          pts.push(p);
        }
        out.rays.push({ ray: name, through: from, lastWaterAt: lastWater, shortOfLimitBy: lastWater === null ? null : +(limit - lastWater).toFixed(0), sample: pts.filter((_, i) => i % 6 === 0 || i > pts.length - 8) });
      }
    }
    return out;
  });
  writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, flags: extra || null, at: new Date().toISOString(), ...r }, null, 1));
  console.log(`world ${r.size} m across; the simulation's margin ${r.margin} m; so the border's limit is ${r.limit} m from the middle; the float at ${Math.round(r.home.x)}, ${Math.round(r.home.z)}; spawn ${r.spawn}`);
  for (const x of r.rays) console.log(`  ${x.ray} through ${x.through}: last swimmable water at ${x.lastWaterAt} m (${x.shortOfLimitBy} m short of the border's limit) · depth and shore distance near the end: ${x.sample.slice(-6).map((p) => `${p.d}:${p.water ? 'w' : 'X'}/${p.depth}/${p.shore}`).join(' ')}`);
  await page.close();
} catch (e) { console.log('ERROR', String(e && e.stack ? e.stack : e).slice(0, 600)); }
finally { await browser.close(); }
