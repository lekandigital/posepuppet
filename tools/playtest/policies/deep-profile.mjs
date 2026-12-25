#!/usr/bin/env node
// deep-profile.mjs — the dolphin IN PROFILE against the bed and against stone, frame by frame (Tidewater 19, K055,
// 2026-12-25). Not a policy: a picture tool, as 08's bay-views.mjs is. One browser, one play slot, no camera, no save.
//
//   node tools/playtest/policies/deep-profile.mjs --out=<new folder> [--url=http://127.0.0.1:5200]
//        [--worlds=default,legacy]      a page a world, in the one browser (default: both)
//        [--sets=step,nose,glance]      which pictures (default: all)
//
// What it photographs (the dolphin is put where the pass begins by the test hook ?deepTestPlace, then swum by REAL KEYS):
//   step    the low passes of test/arcade/underwater/_lowpass.ts whose lift was the largest in each world (the dive held
//           while there is more than a metre over the bed, on the burst and at the cruise), from a camera abeam of the
//           place: a still at every frame for eight metres round it, and the body's height, the bed under its nose,
//           chest and flukes and the layer's own figures at every frame of the pass (profile.json)
//   nose    straight at the long leg of the ruined wall at the cruise: stills abeam of the nose and from above at the
//           touch and after it; the water between the beak's tip and stone measured against the volumes themselves
//   glance  the same face met 65 degrees off its normal: from above and from behind, the water beside the head
//
// How: ?bench (seeded; the page has no render loop of its own and every frame is stepped here, a sixtieth of a second
// each). A still is taken with the free camera, which HOLDS the dolphin (DolphinApp: "with the free camera out it only
// animates"), so a still costs the pass nothing: the state before and after each still is in the record to show it.
// On a machine that presents no canvas (the box) the harness's frame mirror supplies the picture and the interface is
// taken off the page (under Astra the bay is the frame's own scene). Nothing of the game is changed or patched.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../lib/browser.mjs';

const HERE = dirname(fileURLToPath(import.meta.url));
const argv = process.argv.slice(2);
const opt = (k, d) => { const a = argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const outRoot = opt('out');
if (!outRoot) { console.error('usage: deep-profile.mjs --out=<new folder> [--url=…] [--worlds=default,legacy] [--sets=step,nose,glance]'); process.exit(2); }
const base = opt('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5200');
const worlds = opt('worlds', 'default,legacy').split(',').filter(Boolean);
const sets = opt('sets', 'step,nose,glance').split(',');
let mirror = null;
try { mirror = await import(resolve(HERE, '..', 'lib', 'mirror.mjs')); } catch { mirror = null; }
const mirrored = !!(mirror && mirror.mirrorWanted && mirror.mirrorWanted());
const r3 = (v) => Math.round(v * 1000) / 1000;

const { browser, context } = await launch({ viewport: { width: 1280, height: 720 }, label: `deep-profile ${outRoot.split('/').pop()} (19)` });
let worst = 0;
for (const w of worlds) { const c = await runWorld(w); if (c > worst) worst = c; }
await browser.close().catch(() => {});
process.exit(worst);

async function runWorld(world) {
  const out = resolve(outRoot, world);
  if (existsSync(resolve(out, 'profile.json'))) { console.error(`deep-profile: ${out} already holds a set: not written over`); return 3; }
  mkdirSync(out, { recursive: true });
  const rec = { world, url: '', mirrored, started: new Date().toISOString(), about: null, passes: [], errors: [] };
  const save = (name = 'profile.partial.json') => writeFileSync(resolve(out, name), JSON.stringify(rec, null, 1));
  let page = null, code = 0;
  const held = new Set();
  const keys = async (want) => {
    for (const k of [...held]) if (!want.includes(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
  };
  try {
    const url = `${base}/?noAudio&noCamera&noSave&bench&deepTestPlace${world === 'legacy' ? '&world=legacy' : ''}`;
    rec.url = url;
    page = await context.newPage();
    page.on('pageerror', (e) => rec.errors.push(String(e).slice(0, 300)));
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 180000 });
    await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 20 * 60 * 1000, polling: 500 });
    await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 120000 }).catch(() => {});
    await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
    await page.waitForTimeout(400);
    if (mirrored) await page.evaluate(mirror.installMirror, { fps: 30 });

    // ---- the helpers that live in the page
    rec.about = await page.evaluate(async () => {
      const a = window.__app, A = window.__ARCADE, D = window.__TIDEWATER_DOLPHIN;
      const n = { x: 0, y: 0, z: 0 };
      const U = A && A.underwater && A.underwater.world;
      const P = {
        async step(k, dt) { for (let i = 0; i < k; i++) { a.frame(dt || 1 / 60); await a.gpu.queue.onSubmittedWorkDone(); await new Promise((r) => setTimeout(r, 0)); } },
        bed: (x, z) => a.terrainData.heightAt(x, z),
        solid: (x, y, z) => (U ? U.solid(x, y, z, n) : 99),
        st() {
          const s = D.state(), d = (A.state(['deep']).deep) || {};
          const sy = Math.sin(s.yaw), cy = Math.cos(s.yaw), sp = Math.sin(s.pitch), cp = Math.cos(s.pitch);
          const f = [sy * cp, -sp, cy * cp];
          const at = (m) => [s.x + f[0] * m, s.y + f[1] * m, s.z + f[2] * m];
          const beak = at(1.2), nose = at(0.8);
          return {
            x: s.x, y: s.y, z: s.z, yaw: s.yaw, pitch: s.pitch, roll: s.roll || 0, speed: s.speed, phase: s.phase,
            bedNose: P.bed(s.x + sy * 0.8, s.z + cy * 0.8), bedChest: P.bed(s.x, s.z), bedFlukes: P.bed(s.x - sy * 1.25, s.z - cy * 1.25),
            // the layer's own figures, and the volumes asked from outside: at the beak's tip (the model's, 1.20 m ahead)
            // and round the front sphere (0.40 m, 0.80 m ahead)
            deepOn: !!d.on, ready: !!d.ready, bodyBed: d.bodyBed, stone: d.stone, touches: d.touches, pushes: d.pushes, touching: !!d.touching,
            beakToStone: P.solid(beak[0], beak[1], beak[2]), frontSphereToStone: P.solid(nose[0], nose[1], nose[2]) - 0.40,
          };
        },
        cam(eye, at) {
          const dx = at[0] - eye[0], dy = at[1] - eye[1], dz = at[2] - eye[2];
          if (!a.freeCam) a.setFreeCam(true);
          a.fly.velocity.set(0, 0, 0);
          a.fly.setPose(a.camera.position.clone().set(eye[0], eye[1], eye[2]), Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
        },
        uncam() { if (a.freeCam) a.setFreeCam(false); },
      };
      window.__P19 = P;
      // the interface off the page (the engine's finished frame is what is photographed)
      let hidden = 0;
      for (const sel of ['.ba-astra', '.ba-layer', '.tw-root']) for (const e of document.querySelectorAll(sel)) { e.style.visibility = 'hidden'; hidden++; }
      const st = A.state(['ruins', 'deep', 'flags']);
      return { ruins: st.ruins || null, hasSolid: !!U, hook: typeof window.__deepTestPlace === 'function', hidden, astra: !!document.querySelector('.ba-astra'), mode: a.playerMode, flags: st.flags || null };
    });
    const R = rec.about.ruins;
    if (!rec.about.hook || !rec.about.hasSolid || !R || !R.temple) throw new Error(`this page has no test hook, no volumes or no ruins: ${JSON.stringify({ hook: rec.about.hook, solid: rec.about.hasSolid, ruins: !!R })}`);
    const ev = (fn, arg) => page.evaluate(fn, arg);
    const st = () => ev(() => window.__P19.st());
    const step = (n, dt) => ev(([n, dt]) => window.__P19.step(n, dt), [n, dt ?? null]);
    const place = (p) => ev((p) => window.__deepTestPlace(p), p);
    const bed = (x, z) => ev(([x, z]) => window.__P19.bed(x, z), [x, z]);
    let shots = 0;
    /** a still from a free camera; the dolphin is held while the camera is out, and its state on both sides is recorded */
    const still = async (name, eye, at, note) => {
      const before = await st();
      // three short frames with the camera there (the keys stay down, so it is put back before each: it may not drift)
      for (let j = 0; j < 3; j++) { await ev(([eye, at]) => window.__P19.cam(eye, at), [eye, at]); await step(1, 1 / 120); }
      let lagMs = -1;
      if (mirrored) { await ev(mirror.mirrorFresh).catch(() => -1); lagMs = await ev(mirror.mirrorFresh).catch(() => -1); }
      const file = `${name}.jpg`;
      await page.screenshot({ path: resolve(out, file), type: 'jpeg', quality: 92 });
      await ev(() => window.__P19.uncam());
      const after = await st();
      shots++;
      return { file, eye: eye.map(r3), at: at.map(r3), lagMs, heldStill: Math.hypot(after.x - before.x, after.y - before.y, after.z - before.z) < 1e-3, ...(note ? { note } : {}) };
    };
    // the volumes are built a little each frame, nearest first: wait beside the ruins until every one is whole
    await place({ x: R.temple.x - 30, y: -6, z: R.temple.z - 20, yaw: 0, speed: 0 });
    let waited = 0;
    for (; waited < 3600; waited += 60) { await step(60); if ((await st()).ready) break; }
    rec.about.framesUntilReady = waited + 60; rec.about.ready = (await st()).ready;
    console.log(`[deep-profile] ${world}: ready ${rec.about.ready} after ${waited + 60} frames`);

    // ================================================================ step: the low passes with the largest lifts
    if (sets.includes('step')) {
      const T = R.temple;
      // (the lines of _lowpass.ts: across the ruins' field, 8 m apart, begun 70 m south or 60 m west of the temple, 1.2 m
      // over the bed; the largest lifts of evidence/lowpass/AS-IT-IS-* in the run folder of 2026-12-25)
      const lines = world === 'legacy'
        ? [{ name: 'cruise-south-to-north', x: T.x - 16, z: T.z - 70, yaw: 0, v: 5, burst: false, along: 32.5, said: 'offline: 0.53 m in one step at z 118.46' },
           { name: 'burst-south-to-north', x: T.x - 8, z: T.z - 70, yaw: 0, v: 9, burst: true, along: 25.2, said: 'offline: 0.35 m in one step at z 111.21' }]
        : [{ name: 'burst-west-to-east', x: T.x - 60, z: T.z - 12, yaw: Math.PI / 2, v: 9, burst: true, along: 14.5, said: 'offline: 0.55 m in one step at x -40.96' },
           { name: 'cruise-south-to-north', x: T.x - 40, z: T.z - 70, yaw: 0, v: 5, burst: false, along: 71.0, said: 'offline: 0.32 m in one step at z 157.03' }];
      for (const L of lines) {
        const pass = { set: 'step', name: L.name, line: L, frames: [], stills: [], moved: null };
        rec.passes.push(pass);
        const hx = Math.sin(L.yaw), hz = Math.cos(L.yaw);
        const y0 = (await bed(L.x, L.z)) + 1.2;
        await keys([]);
        await place({ x: L.x, y: y0, z: L.z, yaw: L.yaw, pitch: 0, roll: 0, speed: L.v });
        // the place the camera stands abeam of: where the offline survey had its largest lift on this line
        const cx = L.x + hx * L.along, cz = L.z + hz * L.along, cb = await bed(cx, cz);
        const sideA = await bed(cx + hz * 4.2, cz - hx * 4.2), sideB = await bed(cx - hz * 4.2, cz + hx * 4.2);
        const sg = sideA <= sideB ? 1 : -1, eb = Math.min(sideA, sideB);
        const eye = [cx + sg * hz * 4.2, Math.max(eb + 0.45, cb + 0.75), cz - sg * hx * 4.2], at = [cx, cb + 0.55, cz];
        pass.camera = { eye: eye.map(r3), at: at.map(r3), bedAtPlace: r3(cb), bedAtEye: r3(eb) };
        const total = Math.ceil(((L.along + 6) / L.v) * 60);
        let prev = await st(), n = 0;
        for (let i = 0; i < total; i++) {
          const over = prev.y - prev.bedChest;
          await keys([...(over > 1.0 ? ['KeyW'] : []), 'Space', ...(L.burst ? ['ShiftLeft'] : [])]);
          await step(1);
          const s = await st();
          const al = (s.x - L.x) * hx + (s.z - L.z) * hz;
          const row = { i, t: r3((i + 1) / 60), along: r3(al), x: r3(s.x), y: r3(s.y), z: r3(s.z), up: r3(s.y - prev.y), pitch: r3(s.pitch), speed: r3(s.speed), bedNose: r3(s.bedNose), bedChest: r3(s.bedChest), bedFlukes: r3(s.bedFlukes), bodyBed: s.bodyBed, stone: s.stone, deepOn: s.deepOn, phase: s.phase };
          pass.frames.push(row);
          // a still at every frame within five metres before and three after the place (every second frame at the cruise)
          if (al > L.along - 5 && al < L.along + 3 && (L.burst || i % 2 === 0)) { n++; const sh = await still(`step-${L.name}-${String(n).padStart(3, '0')}`, eye, at); pass.stills.push({ ...sh, i, along: row.along, y: row.y, up: row.up, bedNose: row.bedNose }); }
          prev = s;
          if (i === 30) { pass.moved = r3(al); if (!(al > L.v * 0.25)) { pass.note = `the dolphin had moved ${r3(al)} m along the line in half a second: the keys or the stepped frames did not swim it; this pass says nothing`; break; } }
        }
        await keys([]);
        const ups = pass.frames.map((f) => f.up), big = Math.max(...ups), at2 = pass.frames[ups.indexOf(big)];
        pass.largestRiseInOneFrameM = r3(big); pass.largestRiseAt = at2 ? { i: at2.i, along: at2.along, x: at2.x, y: at2.y, z: at2.z, speed: at2.speed, bedNose: at2.bedNose, bedChest: at2.bedChest } : null;
        pass.framesOver10cm = ups.filter((u) => u > 0.1).length; pass.framesOver20cm = ups.filter((u) => u > 0.2).length;
        console.log(`[deep-profile] ${world} step ${L.name}: ${pass.frames.length} frames, ${pass.stills.length} stills, largest rise in one frame ${pass.largestRiseInOneFrameM} m at along ${at2 && at2.along} (${L.said})${pass.note ? ' · ' + pass.note : ''}`);
        save();
      }
    }

    // ================================================================ nose, glance: the head beside stone
    if (R.ruin && (sets.includes('nose') || sets.includes('glance'))) {
      // the ruined wall's long whole leg (B: along z from -3.5 to 1.0 at x 5.15 in the wall's own frame; deep-personas.mjs),
      // met on its east face from outside the corner. Wall frame to the world: dx = mx c + mz s, dz = -mx s + mz c.
      const c = Math.cos(R.ruin.yaw), sn = Math.sin(R.ruin.yaw);
      const W = (mx, mz) => [R.ruin.x + mx * c + mz * sn, R.ruin.z - mx * sn + mz * c];
      const y = (typeof R.ruin.base === 'number' ? R.ruin.base : await bed(R.ruin.x, R.ruin.z)) + 2.0;
      const cases = [];
      if (sets.includes('nose')) cases.push({ name: 'nose-on', from: W(10.0, -1.3), to: W(5.3, -1.3), v: 3.0, burst: false, frames: 170 });
      if (sets.includes('glance')) cases.push({ name: 'glance-65', from: W(7.6, -7.2), to: W(5.3, -2.3), v: 5.0, burst: false, frames: 150 });
      for (const C of cases) {
        const pass = { set: C.name, name: C.name, frames: [], stills: [], case: C };
        rec.passes.push(pass);
        const dx = C.to[0] - C.from[0], dz = C.to[1] - C.from[1], l = Math.hypot(dx, dz), hx = dx / l, hz = dz / l, yaw = Math.atan2(hx, hz);
        await keys([]);
        await place({ x: C.from[0], y, z: C.from[1], yaw, pitch: 0, roll: 0, speed: C.v });
        let prev = await st(), t0 = prev.touches || 0, touchAt = -1, n = 0;
        pass.start = { x: r3(prev.x), y: r3(prev.y), z: r3(prev.z), yaw: r3(yaw), stoneAtStart: prev.stone, beakToStoneAtStart: r3(prev.beakToStone) };
        for (let i = 0; i < C.frames; i++) {
          await keys(['Space']);
          await step(1);
          const s = await st();
          if (touchAt < 0 && (s.touches || 0) > t0) touchAt = i;
          const row = { i, x: r3(s.x), y: r3(s.y), z: r3(s.z), yaw: r3(s.yaw), pitch: r3(s.pitch), speed: r3(s.speed), stone: s.stone, touching: s.touching, touches: (s.touches || 0) - t0, beakToStone: r3(s.beakToStone), frontSphereToStone: r3(s.frontSphereToStone) };
          pass.frames.push(row);
          const since = touchAt < 0 ? -1 : i - touchAt;
          // before the touch: one still a third of a second out (the beak within 1.2 m); after it: at once and at intervals
          const want = (touchAt < 0 && s.beakToStone < 1.0 && !pass.stills.length) || [0, 1, 2, 4, 8, 16, 32, 60].includes(since);
          if (want) {
            n++;
            const fx = Math.sin(s.yaw) * Math.cos(s.pitch), fy = -Math.sin(s.pitch), fz = Math.cos(s.yaw) * Math.cos(s.pitch);
            const tip = [s.x + fx * 1.2, s.y + fy * 1.2, s.z + fz * 1.2], px = fz, pz = -fx; // (px, pz): level, square to the heading
            const tag = `${C.name}-${String(n).padStart(2, '0')}${since < 0 ? '-before' : `-touch+${since}`}`;
            const a1 = await still(`${tag}-abeam`, [tip[0] + px * 1.7, tip[1] + 0.05, tip[2] + pz * 1.7], [tip[0] - fx * 0.25, tip[1], tip[2] - fz * 0.25]);
            const a2 = await still(`${tag}-above`, [tip[0] - fx * 0.35, tip[1] + 2.3, tip[2] - fz * 0.35 + 0.02], [tip[0] - fx * 0.3, tip[1], tip[2] - fz * 0.3]);
            pass.stills.push({ ...a1, i, since, beakToStone: row.beakToStone, frontSphereToStone: row.frontSphereToStone, stone: s.stone, speed: row.speed }, { ...a2, i, since });
          }
          prev = s;
          if (since > 62) break;
        }
        await keys([]);
        const after = pass.frames.filter((f) => f.touches > 0);
        pass.touchAtFrame = touchAt;
        pass.leastBeakToStoneM = pass.frames.length ? r3(Math.min(...pass.frames.map((f) => f.beakToStone))) : null;
        pass.leastFrontSphereToStoneM = pass.frames.length ? r3(Math.min(...pass.frames.map((f) => f.frontSphereToStone))) : null;
        pass.leastStoneByTheLayerM = after.length ? Math.min(...pass.frames.map((f) => (typeof f.stone === 'number' ? f.stone : 99))) : null;
        if (touchAt < 0) pass.note = 'the line never touched the wall: nothing about the head beside stone is shown by this pass';
        console.log(`[deep-profile] ${world} ${C.name}: touch at frame ${touchAt}, ${pass.stills.length} stills, beak to stone at the least ${pass.leastBeakToStoneM} m, front sphere ${pass.leastFrontSphereToStoneM} m${pass.note ? ' · ' + pass.note : ''}`);
        save();
      }
    }
    rec.shots = shots;
  } catch (e) {
    rec.errors.push('deep-profile: ' + String(e && e.stack ? e.stack : e).slice(0, 900));
    code = 6;
  } finally {
    try { for (const k of [...held]) await page.keyboard.up(k); } catch { /* the page is gone */ }
    rec.ended = new Date().toISOString();
    save('profile.json');
    if (page) await page.close().catch(() => {});
  }
  if (rec.errors.length) console.log('[deep-profile] errors:', rec.errors.slice(0, 4));
  console.log(`[deep-profile] ${world}: ${rec.shots ?? 0} pictures in ${out}`);
  return code;
}
