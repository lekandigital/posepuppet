#!/usr/bin/env node
// shot.mjs — one still of the game, for looking at something that does not need a played session:
// the float, a marker, a model, a card. Takes a play slot like every game run.
//
//   node tools/arcade/shot.mjs --out=<file.jpg> [--url=http://127.0.0.1:5200] [--flags=<url query>]
//        [--cam=x,y,z,yawDeg,pitchDeg]   free camera at a pose (yaw 0 looks toward −z, 180 out to sea; pitch + looks up)
//        [--bench]                        deterministic: Tidewater's ?bench mode (seeded, no render loop); the
//                                         frames are stepped here, so two builds can be compared pixel for pixel
//        [--frames=120]                   frames to step before the shot (--bench), at 1/60 s each
//        [--wait=4]                       seconds to wait before the shot (without --bench)
//        [--eval=<js>]                    run in the page before the frames (e.g. to open a card)
//        [--state=a,b]                    print these blocks of window.__ARCADE.state()
//        [--viewport=1280x720]
//
// Never opens a camera; never saves progress. For anything a player does, use a policy (play.mjs).
import { mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { launch } from '../playtest/lib/browser.mjs';

const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const flag = (k) => argv.includes(`--${k}`);
const out = opt('out');
if (!out) { console.error('usage: shot.mjs --out=<file.jpg> [--url=…] [--flags=…] [--cam=x,y,z,yaw,pitch] [--bench] [--frames=120] [--wait=4] [--eval=js] [--state=a,b]'); process.exit(2); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5200');
const bench = flag('bench');
const [vw, vh] = opt('viewport', '1280x720').split('x').map(Number);
const url = `${base}/?noAudio&noCamera&noSave${bench ? '&bench' : ''}${opt('flags') ? '&' + opt('flags') : ''}`;
mkdirSync(dirname(resolve(out)), { recursive: true });

const { browser, context } = await launch({ viewport: { width: vw, height: vh }, label: `shot ${out.split('/').pop()}` });
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(400);
  const cam = opt('cam');
  if (cam) {
    const [x, y, z, yaw = 0, pitch = 0] = cam.split(',').map(Number);
    await page.evaluate(([x, y, z, yaw, pitch]) => {
      const a = window.__app;
      a.setFreeCam(true);
      a.fly.setPose(a.camera.position.clone().set(x, y, z), (yaw * Math.PI) / 180, (pitch * Math.PI) / 180);
    }, [x, y, z, yaw, pitch]);
  }
  if (opt('eval')) await page.evaluate(opt('eval'));
  if (bench) {
    await page.evaluate(async (n) => {
      const a = window.__app;
      // wait for the GPU after every frame: read-backs (the water under each hull) then arrive on the same
      // frame in every run, which is what makes two builds comparable pixel for pixel
      for (let i = 0; i < n; i++) { a.frame(1 / 60); await a.gpu.queue.onSubmittedWorkDone(); await new Promise((r) => setTimeout(r, 0)); }
    }, Number(opt('frames', '120')));
  } else await page.waitForTimeout(Number(opt('wait', '4')) * 1000);
  await page.screenshot({ path: resolve(out), type: out.endsWith('.png') ? 'png' : 'jpeg', ...(out.endsWith('.png') ? {} : { quality: 88 }) });
  console.log(`[shot] ${resolve(out)} · ${url}`);
  if (opt('state')) console.log(JSON.stringify(await page.evaluate((keys) => (window.__ARCADE ? window.__ARCADE.state(keys) : null), opt('state').split(',')), null, 1));
  if (errors.length) console.log('[shot] page errors:', errors.slice(0, 5));
} finally {
  await browser.close().catch(() => {});
}
