// Stills of the running game for LOOKING (Level 3), several from one page load: the current's light,
// a gate, Luma, an hour of the day. Not a test and not a policy (the runner skips underscore files);
// it takes a play slot like every game run and is refused when the Mac is short of disk.
//
//   node test/arcade/current/_stills.mjs <out dir> <spec.json> [--url=http://127.0.0.1:5202] [--flags=events=pod-run,narrows]
//
// spec: [{ name, eval?, cam?: [x, y, z, yawDeg, pitchDeg] | null, wait?: seconds, state?: [blocks] }]
//   eval   JavaScript run in the page before the still (set the hour, aim the free camera, ...)
//   cam    a free-camera pose; null hands the camera back to the dolphin's chase camera
//   state  blocks of window.__ARCADE.state() to save beside the stills (states.json)
// Specs used so far are in fixtures/stills/. To move the dolphin for a look (never for evidence of
// play) a spec may use Tidewater's own test hook: window.__TIDEWATER_DOLPHIN.test.setIntent({ swim: 0.8 }).
// The free camera's yaw: 0 looks toward -z (the island), 180 out to sea; to look from C at T use
// yaw = atan2(-(T.x - C.x), -(T.z - C.z)).
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [outDir, specFile] = argv.filter((a) => !a.startsWith('--'));
if (!outDir || !specFile) { console.error('usage: _stills.mjs <out dir> <spec.json> [--url=...] [--flags=...]'); process.exit(2); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5202');
const flags = opt('flags', '');
const wt = resolve(dirname(fileURLToPath(import.meta.url)), '../../../../..');
const spec = JSON.parse(readFileSync(specFile, 'utf8'));
const { launch } = await import(resolve(wt, 'tools/playtest/lib/browser.mjs'));
mkdirSync(outDir, { recursive: true });
const { browser, context } = await launch({ label: 'stills (02-current)' });
try {
  const page = await context.newPage();
  const errs = [];
  page.on('pageerror', (e) => errs.push(String(e.stack || e).slice(0, 500)));
  await page.goto(`${base}/?noAudio&noCamera&noSave${flags ? '&' + flags : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(800);
  // On the box the headless browser presents nothing: 04's mirror paints the engine's finished frame
  // on a canvas over the game's (tools/playtest/policies/fly-mirror.mjs; FLY_MIRROR is set by fly-box.sh)
  let mirror = null;
  if (process.env.FLY_MIRROR) { mirror = await import(resolve(wt, 'tools/playtest/policies/fly-mirror.mjs')); console.log('mirror:', JSON.stringify(await page.evaluate(mirror.installMirror, { fps: 30 }))); }
  const states = {};
  for (const s of spec) {
    if (s.eval) await page.evaluate(s.eval);
    if (s.cam) {
      await page.evaluate(([x, y, z, yaw, pitch]) => { const a = window.__app; a.setFreeCam(true); a.fly.setPose(a.camera.position.clone().set(x, y, z), (yaw * Math.PI) / 180, (pitch * Math.PI) / 180); }, s.cam);
    } else if (s.cam === null) await page.evaluate(() => window.__app.setFreeCam(false));
    await page.waitForTimeout((s.wait ?? 2) * 1000);
    if (mirror) await page.evaluate(mirror.mirrorFresh);
    await page.screenshot({ path: resolve(outDir, `${s.name}.jpg`), type: 'jpeg', quality: 86 });
    if (s.state) states[s.name] = await page.evaluate((k) => window.__ARCADE.state(k), s.state);
    console.log('shot', s.name);
  }
  if (Object.keys(states).length) writeFileSync(resolve(outDir, 'states.json'), JSON.stringify(states, null, 1));
  if (errs.length) console.log('page errors', errs.slice(0, 5));
} finally {
  await browser.close().catch(() => {});
}
