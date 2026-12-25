// touch-probe.mjs — does one touch on Astra's small switch switch it once? (07 Glass, 2026-12-25)
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/touch-probe.mjs --out=<new folder> [--url=http://127.0.0.1:5248]
//
// In the real game, at 390 x 844: Settings, then "Larger text" five times, two seconds apart, by each of: a quick
// touch, a touch held 90 ms, a mouse, and the keyboard (Space on the focused switch). After each the preference is
// read every 40 ms for a second, and every pointer, touch and click event the switch received is listed with its
// time and whether the browser or a script made it. The exit code is 0 only if every one of the twenty flipped the
// switch exactly once.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { launch } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5248');
const out = arg('out', '');
const extra = arg('flags', '');
if (!out || existsSync(out)) { console.error('touch-probe.mjs: --out=<new folder>'); process.exit(2); }
mkdirSync(out, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const { browser } = await launch({ viewport: { width: 390, height: 844 }, label: '07 astra-ui touch probe: the small switch' });
const record = [];
try {
  for (const mode of ['touch-quick', 'touch-90ms', 'mouse', 'keyboard']) {
    const touch = mode.startsWith('touch');
    const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: touch, isMobile: touch });
    await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
    const page = await ctx.newPage();
    await page.goto(`${url}/?noAudio&noCamera&today=1&noSave${extra ? '&' + extra : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
    await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
    await page.waitForFunction('!!window.__GLASS && !!window.__GLASS.astra && window.__GLASS.astra.isShown', null, { timeout: 120000 });
    await page.waitForTimeout(1500);
    const F = page.frameLocator('.ba-astra iframe');
    const gear = F.getByRole('button', { name: 'Settings', exact: true }).first();
    if (touch) await gear.tap(); else await gear.click();
    await page.waitForFunction(() => window.__ARCADE.state().ui.astra.page === 'Settings', null, { timeout: 8000 });
    await page.waitForTimeout(800);
    const sw = F.getByRole('button', { name: /^Larger text/ }).first();
    const found = await sw.count();
    const info = found ? await sw.evaluate((e) => { const b = e.getBoundingClientRect(); window.__ev = []; const t0 = performance.now(); for (const type of ['pointerdown', 'pointerup', 'pointercancel', 'touchstart', 'touchend', 'touchcancel', 'click']) e.ownerDocument.defaultView.addEventListener(type, (ev) => { if (e.contains(ev.target)) window.__ev.push([type, Math.round(performance.now() - t0), ev.pointerType ?? '', ev.detail ?? '', ev.isTrusted ? 'browser' : 'script']); }, true); return { tag: e.tagName, cls: e.className, label: e.getAttribute('aria-label'), pressed: e.getAttribute('aria-pressed'), box: [Math.round(b.left), Math.round(b.top), Math.round(b.width), Math.round(b.height)], inView: b.top >= 0 && b.bottom <= e.ownerDocument.defaultView.innerHeight }; }) : null;
    const large = () => page.evaluate(() => ({ pref: window.__GLASS.astra.api.read().preferences.large, cls: document.querySelector('.ba-astra iframe').contentDocument.documentElement.classList.contains('large'), saved: window.__GLASS.prefs.size }));
    const fps = await page.evaluate(() => new Promise((res) => { let n = 0; const t = performance.now(); const f = () => { n++; if (performance.now() - t < 1000) requestAnimationFrame(f); else res(n); }; requestAnimationFrame(f); }));
    const taps = [];
    for (let i = 0; found && i < 5; i++) {
      const before = await large();
      await sw.evaluate(() => { window.__ev.length = 0; });
      if (mode === 'touch-quick') await sw.tap();
      else if (mode === 'touch-90ms') { const b = await sw.boundingBox(); const pt = [{ x: Math.round(b.x + b.width / 2), y: Math.round(b.y + b.height / 2) }]; const cdp = await ctx.newCDPSession(page); await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: pt }); await sleep(90); await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] }); await cdp.detach(); }
      else if (mode === 'mouse') await sw.click();
      else { await sw.focus(); await page.keyboard.press('Space'); }
      const seq = [];
      for (let k = 0; k < 25; k++) { seq.push((await large()).pref ? 1 : 0); await sleep(40); }
      const after = await large();
      taps.push({ n: i + 1, before: before.pref, after: after.pref, flipped: after.pref !== before.pref, changes: seq.reduce((a, v, k) => a + (k && v !== seq[k - 1] ? 1 : 0), 0) + (seq[0] !== (before.pref ? 1 : 0) ? 1 : 0), seq: seq.join(''), events: await sw.evaluate(() => window.__ev.map((e) => e.join(':'))), htmlLarge: after.cls, saved: after.saved });
      await sleep(2000);
    }
    await page.screenshot({ path: join(out, `settings-${mode}.jpg`), type: 'jpeg', quality: 85 });
    const stopped = await page.evaluate(() => window.__ARCADE.state().ui.astra.doubledClicksStopped ?? null);
    record.push({ input: mode, fps, switch: info, taps, scriptClicksStoppedByTheHost: stopped });
    console.log(`${mode} · ${fps} fps · script-made clicks stopped by the host: ${stopped} · switch ${JSON.stringify(info)}`);
    for (const t of taps) console.log(`  tap ${t.n}: ${t.before} -> ${t.after} ${t.flipped ? 'FLIPPED ONCE' : 'NOT FLIPPED'} (changes seen ${t.changes}) seq ${t.seq} · ${t.events.join(' ')}`);
    await page.close(); await ctx.close();
  }
} catch (e) { console.log('ERROR', String(e && e.stack ? e.stack : e).slice(0, 700)); }
finally {
  const all = record.flatMap((r) => r.taps.map((t) => ({ input: r.input, ...t })));
  const once = all.filter((t) => t.flipped && t.changes === 1).length;
  writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, at: new Date().toISOString(), flippedExactlyOnce: once, of: all.length, record }, null, 1));
  console.log(`\n${once} of ${all.length} flipped the switch exactly once`);
  await browser.close();
  process.exit(all.length === 20 && once === 20 ? 0 : 1);
}
