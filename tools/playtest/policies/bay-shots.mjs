#!/usr/bin/env node
// bay-shots.mjs — the same pictures of the bay from the same cameras, on any build (Tidewater 08).
//
//   node tools/playtest/policies/bay-shots.mjs --out=<folder> [--url=http://127.0.0.1:5208]
//        [--set=route,wide,under,…|all]   which cameras (see SHOTS; default all)
//        [--hours=12.2,17.4]              the world's hour for each pass (default: the build's own)
//        [--moods=noon,evening,…]         with a build that has the bay's moods: each by name (?bayMood=)
//        [--flags=<url query>]            added to the game's URL
//        [--frames=90]                    frames stepped before each picture (1/60 s each)
//        [--viewport=1280x720]
//
// Deterministic: Tidewater's ?bench mode (seeded, no render loop of its own); the frames are stepped
// here and the card is waited for after each, so two builds photographed with the same command differ
// only by what was built differently. No camera, no save. One page, one play slot, for the whole set.
// On a machine whose browser presents nothing (the box) the harness's frame mirror supplies the
// picture, as it does for every still there.
//
// A camera is { eye: [x, y, z], at: [x, y, z] }: where it stands and what it looks at. The result is
// <out>/<set>-<name>[-<hour or mood>].jpg and <out>/shots.json (the cameras, the build's own account
// of itself, the page's errors).
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../lib/browser.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };

/** the cameras. Sets: wide (above water, long views), route (the first route's places), under (the old places under water), far;
 *  and two made in the page from its own account: endings (the finishing places) and life (the animals, where they are) */
export const SHOTS = [
  { set: 'wide', name: 'bay-from-the-float', eye: [30, 3.2, 24], at: [70, 0, 200] },
  { set: 'wide', name: 'east-head-from-the-bay', eye: [60, 2.2, 120], at: [122, 5, 214] },
  { set: 'wide', name: 'lighthouse-from-its-water', eye: [128, 1.4, 160], at: [226, 34, 136] },
  { set: 'wide', name: 'east-head-from-seaward', eye: [92, 2.4, 262], at: [124, 6, 214] },
  { set: 'wide', name: 'bay-from-the-mouth', eye: [8, 2.6, 268], at: [30, 2, 40] },
  { set: 'wide', name: 'pier-and-village', eye: [20, 2.6, 70], at: [55, 3, -40] },
  { set: 'far', name: 'lighthouse-from-far-out', eye: [150, 3.2, 520], at: [226, 34, 136] },
  { set: 'far', name: 'island-from-far-out', eye: [20, 6, 640], at: [30, 20, 0] },
  { set: 'route', name: 'stack-from-below-the-lighthouse', eye: [128, 1.3, 160], at: [122, 7, 214] },
  { set: 'route', name: 'stack-under-water', eye: [106, -5, 226], at: [121, -4, 214] },
  { set: 'route', name: 'bridge-from-the-kelp', eye: [112, -5.5, 172], at: [88, -8, 170] },
  { set: 'route', name: 'bridge-through-the-arch', eye: [100.5, -8.6, 172.8], at: [80, -9.2, 167.3] },
  { set: 'route', name: 'bridge-from-above', eye: [104, -1.2, 150], at: [88, -7, 170] },
  { set: 'route', name: 'colonnade-going-down', eye: [4.5, -9.5, 112], at: [4.5, -15.5, 146] },
  { set: 'route', name: 'roof-from-the-aisle', eye: [4.5, -15.2, 131], at: [4.5, -15.6, 152] },
  { set: 'route', name: 'roof-from-under', eye: [3.5, -17.2, 141.5], at: [6, -13.6, 147.5] },
  { set: 'route', name: 'temple-and-roof', eye: [-14, -9.5, 136], at: [4.5, -16, 150] },
  { set: 'route', name: 'wreck-garden', eye: [109.5, -4.6, 137.5], at: [101.5, -8.4, 129] },
  { set: 'route', name: 'wreck-garden-low', eye: [95.5, -7.4, 133.5], at: [103.5, -7.6, 127.5] },
  // (with --flags=markers=demo: the kernel's one of each, off the float's west end)
  { set: 'markers', name: 'markers-above', eye: [6, 2.1, 48], at: [8, 1.4, 24] },
  { set: 'markers', name: 'markers-close', eye: [12, 1.6, 36], at: [6, 1.6, 24] },
  { set: 'markers', name: 'markers-from-below', eye: [7, -3.4, 41], at: [8, -0.6, 24] },
  // (with --flags=bayLights=harbour)
  { set: 'lights', name: 'pier-and-moorings', eye: [112, 2.4, 78], at: [70, 2, 30] },
  { set: 'lights', name: 'lamp-from-the-bay', eye: [60, 2.2, 120], at: [223, 36, 138] },
  { set: 'lights', name: 'lamp-from-its-water', eye: [137, 1.4, 174], at: [223, 36, 138] },
  { set: 'lights', name: 'lamp-from-the-far-buoy', eye: [138, 2.2, 536], at: [223, 36, 138] },
  { set: 'lights', name: 'far-buoy', eye: [128, 2.4, 512], at: [142, 2.6, 530] },
  { set: 'lights', name: 'mooring-field', eye: [118, 1.8, 60], at: [97, 0.8, 46] },
  { set: 'flowers', name: 'flowers-from-the-rail', eye: [223.55, 35.6, 134.4], at: [222.5, 24.2, 121] }, // just outside the rail the butterfly sleeps on (the first eye was inside the tower)
  { set: 'flowers', name: 'keeper-bed', eye: [232, 27, 128], at: [224, 24, 118] },
  { set: 'under', name: 'the-wreck', eye: [67, -8.5, 104], at: [56, -12, 114] },
  { set: 'under', name: 'kelp-wall', eye: [46, -6, 114], at: [66, -8, 118] },
  { set: 'under', name: 'stone-head', eye: [-2, -15.5, 142], at: [-9, -16.4, 147] },
  { set: 'under', name: 'reef', eye: [-58, -3, 46], at: [-78, -4.5, 58] },
  { set: 'under', name: 'looking-up-from-the-bowl', eye: [10, -19, 214], at: [14, -2, 200] },
  { set: 'under', name: 'shallows-by-the-spawn', eye: [10, -2.6, 60], at: [48, -5, 74] },
];

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const out = opt('out');
  if (!out) { console.error('usage: bay-shots.mjs --out=<folder> [--url=…] [--set=…] [--hours=…] [--moods=…] [--flags=…] [--frames=90]'); process.exit(2); }
  if (existsSync(resolve(out, 'shots.json'))) { console.error(`bay-shots: ${out} already holds a set: a set never writes over another (give a new folder)`); process.exit(3); }
  const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5208');
  const sets = opt('set', 'all').split(',');
  const shots = SHOTS.filter((s) => sets.includes('all') || sets.includes(s.set) || sets.includes(s.name));
  const hours = opt('hours') ? opt('hours').split(',').map(Number) : [null];
  const moods = opt('moods') ? opt('moods').split(',') : [null];
  const frames = Number(opt('frames', '90'));
  const [vw, vh] = opt('viewport', '1280x720').split('x').map(Number);
  mkdirSync(resolve(out), { recursive: true });
  // the harness's frame mirror, where this harness has one (the lab's; Keel's has none and needs none on the Mac)
  let mirror = null;
  try { mirror = await import(resolve(HERE, '..', 'lib', 'mirror.mjs')); } catch { mirror = null; }
  const mirrored = !!(mirror && mirror.mirrorWanted && mirror.mirrorWanted());
  const record = { url: base, frames, viewport: [vw, vh], mirrored, passes: [], errors: [], started: new Date().toISOString() };
  const { browser, context } = await launch({ viewport: { width: vw, height: vh }, label: `bay-shots ${out.split('/').pop()}` });
  let code = 0;
  try {
    for (const mood of moods) {
      const url = `${base}/?noAudio&noCamera&noSave&bench${mood ? `&bayMood=${mood}` : ''}${opt('flags') ? '&' + opt('flags') : ''}`;
      const page = await context.newPage();
      page.on('pageerror', (e) => record.errors.push(String(e).slice(0, 300)));
      await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
      await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 20 * 60 * 1000, polling: 500 });
      await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 120000 }).catch(() => {});
      await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
      await page.waitForTimeout(400);
      if (mirrored) await page.evaluate(mirror.installMirror, { fps: 30 });
      const about = await page.evaluate(() => {
        const a = window.__app, A = window.__ARCADE;
        const st = a.additions && a.additions.stats ? a.additions.stats() : null;
        return {
          hour: a.settings ? a.settings.timeOfDay : null,
          additions: st ? Object.fromEntries(Object.entries(st.categories).map(([k, v]) => [k, { on: v.enabled, n: v.instances }])) : null,
          places: A && A.state ? (A.state(['places']).places ?? null) : null,
          bay: A && A.state ? (A.state(['bay']).bay ?? null) : null,
        };
      });
      // the endings: what a player sees at each finishing place the build offers, from a boat's length behind and
      // a little above, looking the way the place says to face (--set=endings; a build without them has none)
      const here = shots.slice();
      if (sets.includes('endings') || sets.includes('all')) {
        const fins = await page.evaluate(() => { const A = window.__ARCADE; const m = A && A.state ? A.state(['bayMap']).bayMap : null; return (m && m.finishes) || []; });
        for (const f of fins) {
          const sx = Math.sin(f.face), sz = Math.cos(f.face);
          here.push({ set: 'endings', name: `ending-${f.id}`, eye: [f.x - sx * 9, 1.9, f.z - sz * 9], at: [f.x + sx * 60, 4.5, f.z + sz * 60], hours: f.hours, line: f.line });
          here.push({ set: 'endings', name: `ending-${f.id}-under`, eye: [f.x - sx * 7, -2.2, f.z - sz * 7], at: [f.x + sx * 30, -3.6, f.z + sz * 30], hours: f.hours, line: f.line });
        }
      }
      // the animals: where they are is the page's own account (--set=life): the terns over the shoal, the shoal from
      // under water, the frigatebirds in the nearest rising air (a build with 05), the boat far out (on a day that has
      // one: --flags=date=YYYY-MM-DD), the humpback where she is
      if (sets.includes('life') || sets.includes('all')) {
        // (the first seconds of the GAME, not of the clock: the day is heard, the frigatebirds are put in their plumes,
        // the boat's model comes in. The frames are stepped here because nothing else is stepping them)
        await page.waitForTimeout(1500);
        await page.evaluate(async () => { const a = window.__app; for (let i = 0; i < 420; i++) { a.frame(1 / 60); if (i % 4 === 0) await a.gpu.queue.onSubmittedWorkDone(); } });
        const L = await page.evaluate(() => {
          const A = window.__ARCADE, s = A && A.state ? A.state(['bayLife', 'bayMap']) : {};
          const whale = s.bayMap ? s.bayMap.places.find((p) => p.id === 'whale') : null;
          return { life: s.bayLife || null, shoal: s.bayMap && s.bayMap.sites ? s.bayMap.sites.shoal || null : null, buoy: s.bayMap && s.bayMap.sites ? s.bayMap.sites.buoy || null : null, whale: whale && whale.x !== null ? whale : null };
        });
        about.life = L.life;
        if (L.shoal) {
          here.push({ set: 'life', name: 'terns-over-the-shoal', eye: [L.shoal.x - 36, 3.2, L.shoal.z + 12], at: [L.shoal.x, 9.5, L.shoal.z] });
          here.push({ set: 'life', name: 'the-shoal-under-water', eye: [L.shoal.x - 13, -3.6, L.shoal.z + 7], at: [L.shoal.x, -4.2, L.shoal.z] });
        }
        const plume = L.life && L.life.plumes && L.life.plumes.length ? L.life.plumes.slice().sort((p, q) => Math.hypot(p.x - 100, p.z - 150) - Math.hypot(q.x - 100, q.z - 150))[0] : null;
        if (plume) here.push({ set: 'life', name: 'frigatebirds-in-rising-air', eye: [plume.x - 70, plume.y - 25, plume.z + 45], at: [plume.x, plume.y, plume.z] });
        if (plume) here.push({ set: 'life', name: 'frigatebirds-from-the-water', eye: [plume.x - 120, 3, plume.z + 80], at: [plume.x, plume.y, plume.z] });
        if (L.life && L.life.boat && L.buoy) here.push({ set: 'life', name: 'boat-from-the-far-buoy', eye: [L.buoy.x, 3.4, L.buoy.z + 14], at: [L.life.boat[0], 3, L.life.boat[1]] });
        if (L.life && L.life.boat) here.push({ set: 'life', name: 'boat-near', eye: [L.life.boat[0] - 34, 4, L.life.boat[1] - 44], at: [L.life.boat[0], 3, L.life.boat[1]] });
        if (L.whale) here.push({ set: 'life', name: 'humpback', eye: [L.whale.x - 26, Math.min(-3, L.whale.y + 4), L.whale.z - 18], at: [L.whale.x, L.whale.y, L.whale.z] });
      }
      for (const hour of hours) {
        const pass = { mood, hour: hour ?? about.hour, about, shots: [] };
        for (const s of here) {
          const dx = s.at[0] - s.eye[0], dy = s.at[1] - s.eye[1], dz = s.at[2] - s.eye[2];
          // the free camera's yaw 0 looks toward −z and turns toward −x: forward = (−sin yaw, ·, −cos yaw)
          const yaw = Math.atan2(-dx, -dz), pitch = Math.atan2(dy, Math.hypot(dx, dz));
          const info = await page.evaluate(async ([eye, yaw, pitch, hour, n]) => {
            const a = window.__app;
            if (hour !== null) { a.settings.timeSpeed = 0; a.settings.timeOfDay = hour; }
            a.setFreeCam(true);
            a.fly.setPose(a.camera.position.clone().set(eye[0], eye[1], eye[2]), yaw, pitch);
            const t0 = performance.now();
            for (let i = 0; i < n; i++) { a.frame(1 / 60); await a.gpu.queue.onSubmittedWorkDone(); await new Promise((r) => setTimeout(r, 0)); }
            return { ms: Math.round(performance.now() - t0), hour: a.settings.timeOfDay, cam: [a.camera.position.x, a.camera.position.y, a.camera.position.z].map((v) => Math.round(v * 100) / 100) };
          }, [s.eye, yaw, pitch, hour, frames]);
          let lagMs = -1;
          if (mirrored) { await page.evaluate(mirror.mirrorFresh).catch(() => -1); lagMs = await page.evaluate(mirror.mirrorFresh).catch(() => -1); }
          const tag = mood ?? (hour !== null ? String(hour).replace('.', 'h') : '');
          const file = `${s.set}-${s.name}${tag ? '-' + tag : ''}.jpg`;
          await page.screenshot({ path: resolve(out, file), type: 'jpeg', quality: 90 });
          pass.shots.push({ file, ...s, ...info, lagMs });
          console.log(`[bay-shots] ${file} · ${info.ms} ms for ${frames} frames${lagMs >= 0 ? ` · mirror ${lagMs} ms` : ''}`);
        }
        record.passes.push(pass);
      }
      await page.close();
    }
  } catch (e) {
    record.errors.push('bay-shots: ' + String(e && e.stack ? e.stack : e).slice(0, 600));
    code = 6;
  } finally {
    record.ended = new Date().toISOString();
    writeFileSync(resolve(out, 'shots.json'), JSON.stringify(record, null, 1));
    await browser.close().catch(() => {});
  }
  if (record.errors.length) console.log('[bay-shots] errors:', record.errors.slice(0, 5));
  process.exit(code);
}
