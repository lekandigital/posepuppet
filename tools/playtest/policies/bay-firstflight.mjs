#!/usr/bin/env node
// bay-firstflight.mjs — the butterfly's first flight: off the lighthouse rail, down to the nearest
// flowers, settle, and home to the rail (Tidewater 08, for a build that also has 05's animals).
//
//   node tools/playtest/policies/bay-firstflight.mjs --out=<file.json> [--url=http://127.0.0.1:5208] [--flags=<url query>]
//        [--flower=90] [--home=150] [--no-home] [--toward=<x>,<z>]
//
// 08 plants the flowers; 05 owns the butterfly, its air and its perches. This asks one question of
// the two together: can the flowers nearest the rail be reached from it, in the wind the page has,
// and can the rail be reached again? It flies by the rule 05's own route flies by (bird-route.mjs,
// `goTo`: turn toward the point, keep its height, keep low when the breeze is more than it can make
// way against, draw the wings in when the flower is within its aim), with the same pause after
// lift-off, and it picks its flower as that route does: the perch nearest home. It is shorter than
// that route and checks nothing else of 05's. Keys only; no camera, no save.
// --toward=x,z flies instead at the perch nearest that point (08's lee bed, which is not the nearest
// to home: it is where the breeze carries a butterfly that leaves the rail).
//
// Exit 0: reached, settled on the plant it flew at, and (unless --no-home) home on the rail.
// Exit 4: not. Exit 5: this build has no butterfly on a lighthouse (nothing to ask).
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { launch } from '../lib/browser.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = opt('out');
if (!out) { console.error('usage: bay-firstflight.mjs --out=<file.json> [--url=…] [--flags=…] [--flower=90] [--home=150] [--no-home]'); process.exit(2); }
if (existsSync(resolve(out))) { console.error(`bay-firstflight: ${out} exists: a record is never written over`); process.exit(3); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5208');
const flowerS = Number(opt('flower', '90')), homeS = Number(opt('home', '150')), goHome = !argv.includes('--no-home');
const toward = (opt('toward', '') || '').split(',').map(Number);
const url = `${base}/?noAudio&noCamera&noSave&birdDebug&animal=butterfly${opt('flags') ? '&' + opt('flags') : ''}`;
mkdirSync(dirname(resolve(out)), { recursive: true });
const r1 = (v) => Math.round(v * 10) / 10, r2 = (v) => Math.round(v * 100) / 100;
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

const { browser, context } = await launch({ label: `bay-firstflight ${out.split('/').pop()}` });
const rec = { url, started: new Date().toISOString(), legs: {}, track: [] };
let code = 4;
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 20 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(2500);
  const world = await page.evaluate(() => {
    const B = window.__BIRD, c = B && B.animals ? B.animals.find((a) => a.id === 'butterfly') : null;
    if (!c || !c.home) return null;
    const A = window.__ARCADE, bay = A.state(['bay']).bay;
    return {
      home: c.home, footY: c.footY,
      rail: (c.perches.extras || []).map((p) => ({ x: p.x, y: p.y, z: p.z, psi: p.psi, k: p.plantIndex })),
      perches: c.perches.all.map((p) => ({ x: p.x, y: p.y, z: p.z, plant: p.plant, plantIndex: p.plantIndex })),
      wind: A.fleet.ctx.wind ? { x: A.fleet.ctx.wind.x, z: A.fleet.ctx.wind.z } : null,
      bay: bay ? { mood: bay.mood, hour: bay.hour, sea: bay.sea, night: bay.night, wind: bay.wind } : null,
      bayFlowers: (window.__app.vegetation.records.heliconias || []).concat(window.__app.vegetation.records.strelitzias || []).filter((p) => p.bay).length,
    };
  });
  if (!world || world.home.on !== 'lighthouse') {
    rec.verdict = 'SKIPPED: this build has no butterfly living on a lighthouse (05\'s animals, and the headland)';
    console.log(`[bay-firstflight] ${rec.verdict}`);
    code = 5;
  } else {
    const H = world.home;
    const from = toward.length === 2 && toward.every(Number.isFinite) ? { x: toward[0], z: toward[1] } : H;
    const F0 = world.perches.filter((p) => p.plant !== 'lighthouse rail').map((p) => ({ ...p, k: Math.hypot(p.x - from.x, p.z - from.z) })).sort((a, b) => a.k - b.k)[0];
    const F = { ...F0, d: Math.hypot(F0.x - H.x, F0.z - H.z) };
    rec.target = from === H ? 'the perch nearest home (as 05\'s route picks it)' : `the perch nearest (${toward[0]}, ${toward[1]})`;
    rec.world = { home: { x: r2(H.x), y: r2(H.y), z: r2(H.z), side: (world.rail.find((p) => Math.hypot(p.x - H.x, p.z - H.z) < 0.01) || {}).k ?? null }, wind: world.wind && { x: r2(world.wind.x), z: r2(world.wind.z), speed: r2(Math.hypot(world.wind.x, world.wind.z)) }, bay: world.bay, perches: world.perches.length, bayFlowers: world.bayFlowers, flower: F && { plant: F.plant, x: r1(F.x), y: r1(F.y), z: r1(F.z), metres: r1(F.d), below: r1(H.y - F.y) } };
    console.log(`[bay-firstflight] flying at ${rec.target} · home side ${rec.world.home.side} · wind ${rec.world.wind ? rec.world.wind.speed : '?'} m/s · the flower: ${F.plant} ${r1(F.d)} m off, ${r1(H.y - F.y)} m below · ${world.bayFlowers} of 08's plants in the page`);
    // ---- the page as a player sees it; keys held
    const held = new Set();
    const hold = async (want) => {
      for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
      for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
    };
    const t0 = Date.now();
    const read = () => page.evaluate(() => { const s = window.__ARCADE.state(['bird']); return s.bird; });
    const fly = async (seconds, fn, label) => {
      const s0 = Date.now(); let b = await read();
      for (;;) {
        const t = (Date.now() - s0) / 1000, r = fn(b, t) || {};
        rec.track.push([label, r1((Date.now() - t0) / 1000), b.mode, r1(b.x), r1(b.y), r1(b.z), r1(b.agl), r1(b.wind), (r.keys || []).map((k) => k.replace(/^Key/, '')).join('')]);
        await hold(new Set(r.keys || []));
        if (r.done || t >= seconds) { await hold(new Set()); return { b, t, done: !!r.done }; }
        await page.waitForTimeout(90);
        b = await read();
      }
    };
    // ---- 05's own rule (tools/playtest/policies/bird-route.mjs, goTo by keys), kept the same by hand
    const aimed = (b, P) => { const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), dy = b.y - P.y, d3 = Math.hypot(d, dy); return d3 < 0.93 || (d < 0.64 && dy > 0 && dy < 1.8) || (d3 < 2.7 && (dx * Math.sin(b.psi) + dz * Math.cos(b.psi)) / Math.max(d3, 1e-3) > 0.866); };
    const goTo = (P, settle) => { const mem = {}; return (b) => {
      if (b.mode !== 'air') return { done: true };
      const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), dy = b.y - P.y;
      const fx = Math.sin(b.psi), fz = Math.cos(b.psi), e = wrap(Math.atan2(dx, dz) - b.psi), toward = d > 1e-3 ? (dx * fx + dz * fz) / d : 1;
      if (settle && aimed(b, P)) return { keys: ['KeyQ'] };
      if (b.agl < 0.12) return { keys: ['KeyW', 'Space'] };
      if (!mem.away && d < 2.5 && toward < 0.2) mem.away = true; else if (mem.away && (d > 4.5 || toward > 0.8)) mem.away = false;
      const low = !mem.away && d > 15 && b.wind > 2.2;
      const over = low ? b.agl - 2.2 : dy;
      const want = b.agl < 0.8 && d > 4 ? 1 : over > (low ? 0.8 : 0.35) ? -1 : over < (low ? -0.7 : -0.15) ? 1 : 0;
      const keys = mem.away ? [] : e < -0.15 ? ['KeyD'] : e > 0.15 ? ['KeyA'] : [];
      if (want > 0) keys.push('KeyW'); else if (want < 0) keys.push('KeyS');
      keys.push('Space');
      return { keys };
    }; };
    // ---- one beat, hands off for as long as 05's route is (its check of the launch, and a picture: about three seconds)
    await page.keyboard.down('Space'); await page.waitForTimeout(80); await page.keyboard.up('Space');
    let r = await fly(3, (b) => ({ done: b.mode === 'air' }), 'lift-off');
    r = await fly(3.2, () => ({}), 'hands-off');
    const drift = { x: r1(r.b.x), y: r1(r.b.y), z: r1(r.b.z), metresFromHome: r1(Math.hypot(r.b.x - H.x, r.b.z - H.z)) };
    // ---- down to the flowers
    let nearest = 1e9, at = null;
    const first = goTo(F, false);
    r = await fly(flowerS, (b, t) => {
      const d3 = Math.hypot(F.x - b.x, F.y - b.y, F.z - b.z);
      nearest = Math.min(nearest, d3);
      if (b.mode !== 'air') return { done: true };
      if (d3 < 2.6) { at = r1(t); return { done: true }; }
      return first(b);
    }, 'to-the-flowers');
    rec.legs.flowers = { reached: at !== null, seconds: at, nearestM: r2(nearest), allowedS: flowerS, whereItWasAfterTheLaunch: drift };
    console.log(`[bay-firstflight] to the flowers: ${at !== null ? `within reach in ${at} s` : `NOT reached in ${flowerS} s (nearest ${r2(nearest)} m)`} · after the launch it was ${drift.metresFromHome} m from home at (${drift.x}, ${drift.z})`);
    let settled = false, homed = !goHome;
    if (at !== null) {
      r = await fly(90, goTo(F, true), 'settling');
      r = await fly(4, (b) => ({ done: b.mode === 'perched' }), 'settled');
      const b = r.b, sat = world.perches.map((p) => ({ p, d: Math.hypot(p.x - b.x, p.y + world.footY - b.y, p.z - b.z) })).sort((x, y) => x.d - y.d)[0];
      settled = b.mode === 'perched' && b.on === 'flower' && sat.d < 0.05;
      rec.legs.settle = { settled, on: b.on, plant: sat.p.plant, samePlant: sat.p.plant === F.plant && sat.p.plantIndex === F.plantIndex, offM: r2(sat.d) };
      console.log(`[bay-firstflight] settling: ${settled ? `on a ${sat.p.plant}${rec.legs.settle.samePlant ? ' (the plant it flew at)' : ' (another plant of the bed)'}` : `NOT settled (${b.mode} on ${b.on})`}`);
      if (settled && goHome) {
        await page.waitForTimeout(1200);
        await page.keyboard.down('Space'); await page.waitForTimeout(80); await page.keyboard.up('Space');
        r = await fly(3, (bb) => ({ done: bb.mode === 'air' }), 'relaunch');
        r = await fly(1.6, () => ({ keys: ['Space'] }), 'relaunch-clear');
        const s0 = Date.now();
        r = await fly(homeS, goTo({ x: H.x, y: H.y, z: H.z }, true), 'home');
        const tHome = (Date.now() - s0) / 1000;
        r = await fly(4, (bb) => ({ done: bb.mode === 'perched' }), 'settled-home');
        const bb = r.b, onRail = world.rail.map((p) => ({ p, d: Math.hypot(p.x - bb.x, p.y + world.footY - bb.y, p.z - bb.z) })).sort((x, y) => x.d - y.d)[0];
        homed = bb.mode === 'perched' && bb.on === 'lighthouse' && onRail.d < 0.05;
        rec.legs.home = { home: homed, seconds: r1(tHome), allowedS: homeS, on: bb.on, side: onRail.p.k, offM: r2(onRail.d) };
        console.log(`[bay-firstflight] home: ${homed ? `on the rail (side ${onRail.p.k}) in ${r1(tHome)} s` : `NOT home in ${homeS} s (${bb.mode} on ${bb.on}, ${r2(onRail.d)} m from the rail)`}`);
      }
    }
    rec.errors = errors;
    const good = at !== null && settled && homed && !errors.length;
    rec.verdict = good ? `PASS: the flowers in ${at} s${goHome ? `, home in ${rec.legs.home.seconds} s` : ''}` : `FAIL: ${at === null ? 'the flowers were not reached' : !settled ? 'it did not settle on a flower' : !homed ? 'it did not get home' : 'page errors'}`;
    console.log(`[bay-firstflight] ${rec.verdict}`);
    code = good ? 0 : 4;
  }
} catch (e) {
  rec.error = String(e && e.stack ? e.stack : e).slice(0, 600);
  console.error('[bay-firstflight] failed:', rec.error);
  code = 6;
} finally {
  rec.ended = new Date().toISOString();
  writeFileSync(resolve(out), JSON.stringify(rec, null, 1));
  await browser.close().catch(() => {});
}
process.exit(code);
