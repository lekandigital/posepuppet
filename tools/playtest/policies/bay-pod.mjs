#!/usr/bin/env node
// bay-pod.mjs — the pod joins a surge at its second tier, and leaves after it (Tidewater 08).
//
//   node tools/playtest/policies/bay-pod.mjs --out=<dir> [--url=http://127.0.0.1:5208] [--flags=<url query>]
//
// The pod's dolphins are 02's (director/module.ts: two companions that are only out while something
// has stationed them). 08 asks them alongside when the surge reaches its second tier and lets them go
// when it has been gone a few seconds (world/bay/BayLife.js `_pod`). That needs 02 to offer them:
// `arcade.current.pod` and `podFree` (08's request of 2026-12-21). In a build without that this
// says so and exits 5.
//
// What it does: starts the dolphin in open water (?bayStart=bowl), swims straight (W held), says the
// surge's tier on the kernel's bus as 01 The Verb does (`surge:tier`), and reads where the pod is.
// It does not test the surge: the tier is said by hand, so that the pod can be checked in a build
// that has 02 and 08 but not 01. A picture is taken with the pod alongside.
//
// Exit 0: both came alongside within 12 m in ten seconds, `world:appearance { what: 'pod' }` was
// published once, and they were let go within eight seconds of the tier falling. Exit 4: not.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../lib/browser.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const out = opt('out');
if (!out) { console.error('usage: bay-pod.mjs --out=<dir> [--url=…] [--flags=…]'); process.exit(2); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5208');
const url = `${base}/?noAudio&noCamera&noSave&bayStart=bowl${opt('flags') ? '&' + opt('flags') : ''}`;
mkdirSync(resolve(out), { recursive: true });
const r1 = (v) => Math.round(v * 10) / 10;

const { browser, context } = await launch({ label: 'bay-pod' });
const rec = { url, started: new Date().toISOString(), samples: [] };
let code = 4;
try {
  let mirror = null;
  try { mirror = await import(resolve(HERE, '..', 'lib', 'mirror.mjs')); } catch { mirror = null; }
  const mirrored = !!(mirror && mirror.mirrorWanted && mirror.mirrorWanted());
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 20 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 120000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  if (mirrored) await page.evaluate(mirror.installMirror, { fps: 30 });
  await page.waitForTimeout(3000);
  const offered = await page.evaluate(() => { const c = window.__ARCADE.current; return !!(c && Array.isArray(c.pod) && c.pod.length); });
  if (!offered) {
    rec.verdict = 'SKIPPED: this build does not offer the pod (arcade.current.pod): 02 without 08\'s request of 2026-12-21, or no 02';
    console.log(`[bay-pod] ${rec.verdict}`);
    code = 5;
  } else {
    const read = () => page.evaluate(() => {
      const A = window.__ARCADE, a = window.__app, s = a.dolphin.sim.state, L = A.state(['bayLife']).bayLife;
      const pod = A.current.pod.map((c) => { const p = c.pose ? c.pose() : null; return p ? { x: p.x, y: p.y, z: p.z, d: Math.hypot(p.x - s.x, p.z - s.z) } : null; });
      const said = A.kernel.bus.recent(256).filter((e) => e.type === 'world:appearance' && (e.data.what === 'pod' || e.data.what === 'pod-leaves')).map((e) => e.data.what);
      return { on: !!(L && L.pod), tier: L ? L.tier : null, me: { x: s.x, y: s.y, z: s.z, speed: s.speed }, pod, said };
    });
    const say = (tier, direction) => page.evaluate(([t, d]) => window.__ARCADE.kernel.bus.emit('surge:tier', { tier: t, direction: d }), [tier, direction]);
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(2500);
    const before = await read();
    await say(2, 'up');
    let alongsideAt = null, nearest = [99, 99];
    const t0 = Date.now();
    for (let i = 0; i < 40; i++) {
      await page.waitForTimeout(250);
      const s = await read(), t = (Date.now() - t0) / 1000;
      rec.samples.push({ t: r1(t), on: s.on, me: [r1(s.me.x), r1(s.me.y), r1(s.me.z), r1(s.me.speed)], pod: s.pod.map((p) => (p ? [r1(p.x), r1(p.y), r1(p.z), r1(p.d)] : null)) });
      s.pod.forEach((p, k) => { if (p) nearest[k] = Math.min(nearest[k], p.d); });
      if (alongsideAt === null && s.on && s.pod.every((p) => p && p.d < 12)) alongsideAt = r1(t);
      if (alongsideAt !== null && t - alongsideAt > 2.5) break;
    }
    if (mirrored) { await page.evaluate(mirror.mirrorFresh).catch(() => -1); await page.evaluate(mirror.mirrorFresh).catch(() => -1); }
    await page.screenshot({ path: resolve(out, 'pod-alongside.jpg'), type: 'jpeg', quality: 90 });
    const during = await read();
    await say(0, 'down');
    let goneAt = null;
    const t1 = Date.now();
    for (let i = 0; i < 48; i++) {
      await page.waitForTimeout(250);
      const s = await read();
      if (!s.on) { goneAt = r1((Date.now() - t1) / 1000); break; }
    }
    await page.keyboard.up('KeyW');
    const after = await read();
    const pods = during.said.filter((w) => w === 'pod').length;
    Object.assign(rec, { before: { on: before.on, tier: before.tier }, alongsideAtS: alongsideAt, nearestM: nearest.map(r1), saidPodTimes: pods, letGoAfterS: goneAt, saidAfter: after.said, errors });
    const good = !before.on && alongsideAt !== null && pods === 1 && goneAt !== null && goneAt < 8 && !errors.length;
    rec.verdict = good ? `PASS: the pod alongside ${alongsideAt} s after the surge's second tier (nearest ${nearest.map(r1).join(' and ')} m), said once, let go ${goneAt} s after it fell`
      : `FAIL: ${before.on ? 'the pod was out before any surge' : alongsideAt === null ? `the pod did not come alongside in ten seconds (nearest ${nearest.map(r1).join(' and ')} m)` : pods !== 1 ? `'pod' was published ${pods} times` : goneAt === null ? 'the pod was not let go in twelve seconds' : goneAt >= 8 ? `let go only ${goneAt} s after the tier fell` : 'page errors'}`;
    console.log(`[bay-pod] ${rec.verdict}`);
    code = good ? 0 : 4;
  }
} catch (e) {
  rec.error = String(e && e.stack ? e.stack : e).slice(0, 600);
  console.error('[bay-pod] failed:', rec.error);
  code = 6;
} finally {
  rec.ended = new Date().toISOString();
  writeFileSync(resolve(out, 'pod.json'), JSON.stringify(rec, null, 1));
  await browser.close().catch(() => {});
}
process.exit(code);
