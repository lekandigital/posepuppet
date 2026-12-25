#!/usr/bin/env node
// bay-dump.mjs — what a running build says of its own bay, as JSON (Tidewater 08): the flowering
// plants the vegetation scattered, where 05's butterfly lives and what it can settle on (in a build
// that has 05), the bay layer's map, the scenery's own account. For laying things out against the
// real page and for comparing two builds' facts. One page, one play slot, no camera, no save.
//   node tools/playtest/policies/bay-dump.mjs --out=<file.json> [--url=…] [--flags=<url query>] [--plantsNear=<x>,<z>,<metres>] [--wait=<seconds>] [--toggle=<category>]
// --toggle: after the account is taken, the category is switched off as the Play tab switches it (additions.setCategory), the
//   game runs four seconds, and what the butterfly can settle on and what shelters it are read; then on again, and read again
//   (K045: 05 looks again every couple of seconds; a build without 05 has no butterfly and says so).
// --plantsNear: every plant of every kind the vegetation scattered within that distance of a point (what keeps the wind off there).
// --wait: let the game run that long before it is asked (the terns' plunges, the boat's model, the frigatebirds are things of the first minute).
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { launch } from '../lib/browser.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = opt('out');
if (!out) { console.error('usage: bay-dump.mjs --out=<file.json> [--url=…] [--flags=…]'); process.exit(2); }
if (existsSync(resolve(out))) { console.error(`bay-dump: ${out} exists: a record is never written over`); process.exit(3); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5208');
mkdirSync(dirname(resolve(out)), { recursive: true });
// one account (the options above), and any number more in the same browser and the same play slot:
//   --more='name|flags|wait|toggle;…'   each written beside --out as <name>.json (a slot on a shared machine is waited for once)
const jobs = [{ out: resolve(out), flags: opt('flags', ''), wait: opt('wait', '0'), toggle: opt('toggle', '') }];
for (const m of (opt('more', '') || '').split(';').filter(Boolean)) { const [name, flags, wait, toggle] = m.split('|'); jobs.push({ out: resolve(dirname(resolve(out)), `${name}.json`), flags: flags || '', wait: wait || '0', toggle: toggle || '' }); }
const { browser, context } = await launch({ label: `bay-dump ${out.split('/').pop()}` });
let code = 0;
for (const job of jobs) {
if (existsSync(job.out)) { console.error(`bay-dump: ${job.out} exists: a record is never written over`); code = Math.max(code, 3); continue; }
const url = `${base}/?noAudio&noCamera&noSave${job.flags ? '&' + job.flags : ''}`;
let page = null;
try {
  page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  // (what the page warned of: scenery that fails to build says so there and the game goes on)
  const warnings = [];
  page.on('console', (m) => { if ((m.type() === 'warning' || m.type() === 'error') && /\[bay\]|SceneryAdditions|\[arcade/.test(m.text())) warnings.push(m.text().slice(0, 400)); });
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 20 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(2500 + 1000 * Math.max(0, Number(job.wait) || 0));
  const near = (opt('plantsNear', '') || '').split(',').map(Number);
  const data = await page.evaluate((near) => {
    const a = window.__app, A = window.__ARCADE;
    const r3 = (v) => Math.round(v * 1000) / 1000;
    const rec = (a.vegetation && a.vegetation.records) || {};
    const plants = (list) => (list || []).map((p) => ({ x: r3(p.x), y: r3(p.y), z: r3(p.z), s: r3(p.s), yaw: r3(p.yaw), bay: !!p.bay }));
    const st = A && A.state ? A.state(['bay', 'bayLife', 'bayMap', 'places', 'flags', 'bird', 'current', 'clock']) : {};
    const craft = (a.arcadeWorld && a.arcadeWorld.crafts) || [];
    const fly = craft.find((c) => c && c.id === 'butterfly');
    const ptero = craft.find((c) => c && c.id === 'pteranodon');
    const B = window.__BIRD;
    return {
      url: location.href,
      settings: a.settings,
      terrainSize: a.terrainData ? a.terrainData.size : null,
      counts: Object.fromEntries(Object.entries(rec).map(([k, v]) => [k, Array.isArray(v) ? v.length : v])),
      heliconias: plants(rec.heliconias), strelitzias: plants(rec.strelitzias),
      additions: a.additions && a.additions.stats ? a.additions.stats() : null,
      placed: a.additions ? Object.fromEntries(Object.entries(a.additions.placed).map(([k, v]) => [k, Object.fromEntries(Object.entries(v).filter(([kk]) => !['models', 'scan', 'swimmers', 'fish'].includes(kk)))])) : null,
      state: st,
      butterfly: fly ? { home: fly.home ?? null, perches: fly.perches ? fly.perches.all.length : null, extras: fly.perches ? fly.perches.extras.map((p) => ({ x: r3(p.x), y: r3(p.y), z: r3(p.z), psi: r3(p.psi), side: p.plantIndex })) : null, lighthouse: fly.lighthouse ?? null, pos: fly.pos ? { x: r3(fly.pos.x), y: r3(fly.pos.y), z: r3(fly.pos.z) } : null, psi: fly.psi ?? null } : null,
      pteranodon: ptero ? { home: ptero.home ?? null, thermals: (ptero.thermals || []).map((t) => ({ x: r3(t.x), z: r3(t.z), r: r3(t.r ?? 0), w: r3(t.w ?? t.strength ?? 0), top: r3(t.top ?? 0) })) } : null,
      birdDebug: B && B.thermals ? B.thermals() : null,
      // what has come into the world, as 08 published it (world:appearance), in order
      appearances: A && A.kernel ? A.kernel.bus.recent(256).filter((e) => e.type === 'world:appearance' || e.type === 'world:time' || e.type === 'world:weather' || e.type === 'current:day').map((e) => ({ t: Math.round(e.t * 10) / 10, type: e.type, ...e.data })) : null,
      wind: fly && fly.wind ? { x: fly.wind.x, z: fly.wind.z } : null,
      plantsNear: near.length === 3 && near.every(Number.isFinite) ? Object.fromEntries(Object.entries(rec).filter(([, v]) => Array.isArray(v)).map(([k, v]) => [k, v.filter((p) => p && Math.hypot(p.x - near[0], p.z - near[1]) <= near[2]).map((p) => ({ x: r3(p.x), y: r3(p.y), z: r3(p.z), s: typeof p.s === 'number' ? r3(p.s) : p.s, bay: !!p.bay }))])) : null,
    };
  }, near);
  const toggle = job.toggle;
  if (toggle) {
    const read = () => page.evaluate((id) => {
      const a = window.__app;
      const fly = ((a.arcadeWorld && a.arcadeWorld.crafts) || []).find((c) => c && c.id === 'butterfly');
      const f = a.additions && typeof a.additions.flowers === 'function' ? a.additions.flowers() : null;
      const st = a.additions && a.additions.stats ? a.additions.stats().categories[id] : null;
      const r3 = (v) => Math.round(v * 1000) / 1000;
      return {
        category: st ? { on: st.enabled, instances: st.instances, drawCalls: st.drawCalls } : null,
        flowersSaid: f ? { heliconias: f.heliconias.length, strelitzias: f.strelitzias.length } : null,
        perches: fly && fly.perches ? fly.perches.all.length : null,
        // what keeps the wind off the monarch: the plants its own model of the air holds (05's Plants)
        shelter: fly && fly.plants && fly.plants.grid ? [...fly.plants.grid.values()].reduce((n, l) => n + l.length, 0) : null,
        home: fly && fly.home ? { x: r3(fly.home.x), y: r3(fly.home.y), z: r3(fly.home.z), psi: r3(fly.home.psi), on: fly.home.on } : null,
      };
    }, toggle);
    const set = (on) => page.evaluate(([id, on]) => { window.__app.additions.setCategory(id, on); }, [toggle, on]);
    const t = { category: toggle, before: await read() };
    await set(false); await page.waitForTimeout(4000); t.off = await read();
    await set(true); await page.waitForTimeout(4000); t.onAgain = await read();
    data.toggle = t;
    console.log(`[bay-dump] ${toggle}: perches ${t.before.perches} -> off ${t.off.perches} -> on again ${t.onAgain.perches}; shelter ${t.before.shelter} -> ${t.off.shelter} -> ${t.onAgain.shelter}`);
  }
  data.errors = errors;
  data.warnings = warnings;
  writeFileSync(job.out, JSON.stringify(data, null, 1));
  console.log(`[bay-dump] ${job.out} · ${data.state && data.state.bay ? `${data.state.bay.mood ?? 'no mood'} ${data.state.bay.hour} h ${data.state.bay.sky ?? ''} ${data.state.bay.sea ?? ''}, whale ${data.state.bayLife ? data.state.bayLife.whale : '?'}, boat ${data.state.bayLife && data.state.bayLife.boat ? 'out' : 'none'} · ` : ''} heliconias ${data.heliconias.length}, strelitzias ${data.strelitzias.length}${data.butterfly ? ' · butterfly at home ' + JSON.stringify(data.butterfly.home) : ''}${errors.length ? ' · page errors: ' + errors.length : ''}`);
} catch (e) {
  console.error('[bay-dump] failed:', String(e && e.stack ? e.stack : e).slice(0, 500));
  code = 6;
} finally {
  if (page) await page.close().catch(() => {});
}
}
await browser.close().catch(() => {});
process.exit(code);
