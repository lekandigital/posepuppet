// End to end, pixels to dolphin, without a camera: a recorded clip is played as the camera through
// Tidewater's own body layer (PosePuppet runtime in the page: MediaPipe in a worker, continuity,
// body-input, the standing start), while the world renders. Reports when the game took "upright",
// the tracker's rate, the game's frame pacing with tracking on, and whether the dolphin answered.
//
//   node tools/playtest/tests/tidewater-e2e-video.mjs <clip.mp4> [--seconds=40] [--out=<dir>]
//
// The clip is private footage: it is served to the page from disk by the test (never copied into
// the repository or the dev server), and nothing but numbers is written out.
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { resolve, basename } from 'node:path';
import { launch, injectAgent, environment } from '../lib/browser.mjs';
import { bundle, REPO } from '../lib/bundle.mjs';
import { frameStats } from '../lib/analyze.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const clip = argv.find((a) => !a.startsWith('--'));
if (!clip) { console.error('usage: tidewater-e2e-video.mjs <clip.mp4>'); process.exit(2); }
const seconds = Number(opt('seconds', '40'));
const base = process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5199';
const out = resolve(opt('out', resolve(REPO, '.local', 'playtest', 'runs', `e2e-video-${basename(clip).replace(/\W+/g, '_')}`)));
mkdirSync(out, { recursive: true });

const { browser, context } = await launch({});
const errors = [];
try {
  await injectAgent(context, await bundle('inject'));
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 240)));
  await page.route('**/__fixture/clip.mp4', (r) => r.fulfill({ body: readFileSync(clip), contentType: 'video/mp4' }));
  await page.goto(`${base}/?noAudio&noCamera&bodyVideo=${encodeURIComponent('/__fixture/clip.mp4')}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__ARCADE)', null, { timeout: 300000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  const env = await environment(page);
  await page.evaluate(() => window.__PLAYTEST.sampleOnly(`() => { const d = window.__TIDEWATER_DOLPHIN.state(); const b = window.__ARCADE.state().body; return { yaw: d.yaw, roll: d.roll, speed: d.speed, src: d.source, tracking: d.tracking, phase: b.phase, cal: b.calibrated, conf: b.confidence, poseFps: b.poseFps, n: b.calibrations, err: b.error }; }`));
  await page.waitForTimeout(seconds * 1000);
  const dump = await page.evaluate(() => window.__PLAYTEST.dump());
  const S = dump.samples.filter((x) => x.s);
  const firstReady = S.find((x) => x.s.cal);
  const phases = {}; for (const x of S) phases[x.s.phase] = (phases[x.s.phase] ?? 0) + 1;
  const after = firstReady ? S.filter((x) => x.t >= firstReady.t) : [];
  const fs = frameStats(dump.frames, firstReady ? firstReady.t : 0);
  const pose = after.map((x) => x.s.poseFps).filter((v) => v > 0);
  let yawTravel = 0; for (let i = 1; i < after.length; i++) yawTravel += Math.abs(after[i].s.yaw - after[i - 1].s.yaw);
  const res = {
    clip: basename(clip), machine: env.ua.includes('Mac') ? 'mac' : 'other', webgpu: env.webgpu,
    tookUprightAfterS: firstReady ? +(firstReady.t / 1000).toFixed(1) : null,
    phasesShareOfFrames: Object.fromEntries(Object.entries(phases).map(([k, v]) => [k, `${((100 * v) / S.length).toFixed(0)}%`])),
    trackerHz: pose.length ? +(pose.reduce((a, b) => a + b, 0) / pose.length).toFixed(1) : 0,
    gameFrames: fs,
    inputSourceWhileReady: [...new Set(after.map((x) => x.s.src))],
    dolphinTurnedDegrees: +((yawTravel * 180) / Math.PI).toFixed(0),
    maxRollDeg: after.length ? +(Math.max(...after.map((x) => Math.abs(x.s.roll))) * 180 / Math.PI).toFixed(0) : 0,
    error: S.at(-1)?.s.err ?? null, pageErrors: errors.slice(0, 5),
  };
  writeFileSync(resolve(out, 'result.json'), JSON.stringify(res, null, 1));
  await page.screenshot({ path: resolve(out, 'end.jpg'), type: 'jpeg', quality: 80 });
  console.log(JSON.stringify(res, null, 1));
} finally {
  await browser.close();
}
