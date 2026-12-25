// fly-look.mjs — staged stills of the seaplanes, for LOOKING at things that do not need a played
// flight: each aircraft at her berth, down into her hull and floats (is there sea inside?), with
// her engine running (is there a shadow that belongs to nothing?), the chase and cockpit views, the
// pylons and the start line from the air. It uses the page's own handles to put an aircraft
// somewhere; nothing here is a playtest, and nothing it shows is evidence that a body can fly her.
// (04 Seaplanes. Takes a play slot like every game run.)
//
//   node tools/playtest/policies/fly-look.mjs <out dir> [url] [flags]
//   e.g. node tools/playtest/policies/fly-look.mjs .local/look http://127.0.0.1:5304
//        node tools/playtest/policies/fly-look.mjs .local/look-wet http://127.0.0.1:5304 flyWetHull   (the M.33 without her dry hull)
import { mkdirSync } from 'node:fs';
import { launch } from '../lib/browser.mjs';
import { installMirror, mirrorFresh, mirrorToAstra } from './fly-mirror.mjs';
const out = process.argv[2] ?? '.local/look';
const base = process.argv[3] ?? 'http://127.0.0.1:5304';
const flags = process.argv[4] ?? '';
// FLY_LOOK=short: a two-minute set for a machine that should not be kept busy (the Mac's compatibility pass): every
// aircraft at her berth, one with her engine running and cast off, one in the air, one over the beach and on the step
const SHORT = process.env.FLY_LOOK === 'short';
const ALL = ['m33', 's6b', 'mc72'], SEC2 = SHORT ? ['m33'] : ALL, SEC3 = SHORT ? ['s6b'] : ALL, SEC5 = SHORT ? ['mc72'] : ALL;
mkdirSync(out, { recursive: true });
// (FLY_SLOT_HELD: this script is one of several run one after another under ONE play slot that their caller holds,
// `node tools/arcade/lib/locks.mjs run -- <the caller>`: it then takes no second slot. Only one browser of the caller's is
// ever up at a time. Without it, it takes a slot of its own like every game run.)
const { browser, context } = await launch({ label: 'look (04 stills)', slot: process.env.FLY_SLOT_HELD ? 'none' : 'play' });
// (with the frame mirror, a still waits for a frame asked for after this moment: see fly-mirror.mjs)
let worstLag = 0;
const shot = async (page, name) => { const lag = await page.evaluate(mirrorFresh); worstLag = Math.max(worstLag, lag); await page.screenshot({ path: `${out}/${name}.jpg`, type: 'jpeg', quality: 86 }); console.log('  ', name, lag > 250 ? `(the picture was ${lag} ms late)` : ''); };
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' || m.type() === 'warning') errors.push('console: ' + m.text().slice(0, 200)); });
  await page.goto(`${base}/?noAudio&noCamera&noSave${flags ? '&' + flags : ''}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(1500);
  // where the browser presents nothing (the box), paint the engine's finished frame over the canvas: see fly-mirror.mjs
  if (process.env.FLY_MIRROR) {
    console.log('mirror:', JSON.stringify(await page.evaluate(installMirror, { fps: 30 })));
    // (under Astra's interface the bay's picture is drawn by Astra's own surface: it is told to take it from the mirror)
    await page.waitForTimeout(1200);
    console.log('mirror shown to the Astra surface:', await page.evaluate(mirrorToAstra).catch((e) => String(e)));
    await page.waitForTimeout(1200);
  }
  // the free camera at `from`, looking at `to` (the free camera's yaw 0 looks toward −z, and turns toward −x as it grows)
  const look = (from, to) => page.evaluate(([f, t]) => {
    const a = window.__app, dx = t[0] - f[0], dy = t[1] - f[1], dz = t[2] - f[2];
    a.setFreeCam(true);
    a.fly.setPose(a.camera.position.clone().set(f[0], f[1], f[2]), Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
  }, [from, to]);
  const wait = (ms) => page.waitForTimeout(ms);
  const berth = await page.evaluate(() => window.__ARCADE.state(['berths']).berths);
  // where each pilot's eyes are in the world when she lies at her berth, bows west (craft +z is the bow, +x is port)
  const eyes = await page.evaluate(() => Object.fromEntries(window.__ARCADE.fleet.crafts.filter((c) => c.kind === 'fly').map((c) => { const b = c.berth, e = c.seat.eye; return [c.id, [b.x - e[2], e[1], b.z + e[0]]]; })));
  // ---- 1. each aircraft at her berth: from the sea, down into her hull or cockpit, and along the waterline
  for (const id of ALL) {
    const b = berth[id], e = eyes[id];
    await look([b.x - 10, 3.4, b.z + 15], [b.x, 1.2, b.z]); await wait(1800); await shot(page, `${id}-moored`);
    await look([e[0] + 0.6, e[1] + 3.2, e[2] + 1.6], [e[0], e[1] - 0.6, e[2]]); await wait(1500); await shot(page, `${id}-hull-from-above`);
    if (id === 'm33') {
      // her dry volume must not show outside her: the sea beside the hull from the float's side, from astern and from ahead
      await look([e[0] - 0.4, e[1] + 2.2, e[2] - 2.6], [e[0], e[1] - 0.7, e[2]]); await wait(1300); await shot(page, 'm33-hull-from-the-float-side');
      await look([e[0] + 3.0, e[1] + 1.2, e[2] - 0.3], [e[0], e[1] - 0.6, e[2]]); await wait(1300); await shot(page, 'm33-hull-from-astern');
      await look([e[0] - 2.4, e[1] + 2.6, e[2] + 0.4], [e[0], e[1] - 0.7, e[2]]); await wait(1300); await shot(page, 'm33-hull-from-ahead');
    }
    await look([e[0] + 1.2, e[1] + 0.9, e[2] + 2.4], [e[0], e[1] - 0.5, e[2]]); await wait(1200); await shot(page, `${id}-cockpit-from-outside`);
    await look([b.x - 6, 0.9, b.z + 9], [b.x, 0.3, b.z]); await wait(1500); await shot(page, `${id}-waterline`);
  }
  // ---- 2. engine running at the berth (is there a shadow that belongs to nothing?), and the views from aboard.
  // The free camera pauses the craft in hand (her engine stops), so these are held by a system of the
  // page's own that places the camera after the fleet has, with her still running.
  await page.evaluate(() => {
    const a = window.__app; a.setFreeCam(false);
    window.__LOOK = null;
    window.__PIN = null;
    window.__ARCADE.kernel.registry.systems.add({ id: 'fly-look', order: 99, drive() {
      // a pinned aircraft: held where the still wants her, engine and all, by writing her state back every frame
      const P = window.__PIN, pc = P && window.__ARCADE.fleet.active;
      if (pc) { Object.assign(pc.s, P.s); pc.phase = 'free'; pc.aboardT = 5; pc.pilot.source = 'body'; pc.pilot.notch = P.notch; pc.pilot.lever = pc.notches[P.notch]; }
      const L = window.__LOOK; if (!L) return;
      if (L.local) {
        // a camera carried by the aircraft: both points are in her model's own frame (nose -x, y up) and follow her
        const m = window.__ARCADE.fleet.active && window.__ARCADE.fleet.active.model.root;
        if (!m) return;
        const c = a.camera, f = m.localToWorld(c.position.clone().set(L.from[0], L.from[1], L.from[2])), t = m.localToWorld(c.position.clone().set(L.to[0], L.to[1], L.to[2]));
        c.position.copy(f); c.up.set(0, 1, 0); c.lookAt(t); c.updateMatrixWorld(true);
        return;
      } const c = a.camera; c.position.set(L.from[0], L.from[1], L.from[2]); c.up.set(0, 1, 0); c.lookAt(c.position.clone().set(L.to[0], L.to[1], L.to[2])); c.updateMatrixWorld(true); } });
  });
  const hold = (from, to, local = false) => page.evaluate(([f, t, local]) => { window.__LOOK = f ? { from: f, to: t, local } : null; }, [from, to, local]);
  // where each needle stands, in degrees from its rest (read back from the parts themselves)
  const needles = () => page.evaluate(() => Object.fromEntries((window.__ARCADE.fleet.active.hands || []).map((x) => { const q = x.h.node && window.__ARCADE.fleet.active.model.nodes[x.h.node].quaternion; return [x.h.node.replace(/^cockpit_/, ''), Math.round(2 * Math.acos(Math.min(1, Math.abs(q.w))) * 57.2958)]; })));
  for (const id of SEC2) {
    await page.evaluate((id) => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id); const c = A.fleet.active; c.aboardT = 5; }, id);
    await wait(900); await shot(page, `${id}-aboard-engine-stopped`);
    const b = berth[id];
    await hold([b.x - 9, 7, b.z + 11], [b.x, 0.5, b.z]); await wait(900); await shot(page, `${id}-engine-off-from-above`);
    // start her and hold her at the berth with the engine running (the cast-off would begin otherwise)
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.s.engine = true; c.s.startT = 0; c.s.power = 0.2; c.pilot.source = 'body'; c.pilot.notch = 1; c.pilot.lever = c.notches[1]; c.phase = 'aboard'; });
    await wait(2600); await shot(page, `${id}-engine-on-from-above`);
    await hold([b.x - 13, 1.7, b.z + 1.5], [b.x, 1.2, b.z]); await wait(1200); await shot(page, `${id}-engine-on-from-ahead`);
    await hold(null, null);
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.view = 2; });
    await wait(700); await shot(page, `${id}-cockpit-at-berth`);
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.view = 0; });
    // the instrument panel close to, ticking over and then at full power (held at the berth): the needles should have moved
    {
      const P = { m33: [-0.202, -0.418, 0], s6b: [-0.117, 0.54, 0], mc72: [0.296, 0.703, 0] }[id];   // the panel's middle in the model's frame (nose -x)
      const eye = [P[0] + (id === 'm33' ? 0.36 : 0.42), P[1] + (id === 'm33' ? 0.17 : 0.07), 0];
      await hold(eye, P, true); await wait(1300); await shot(page, `${id}-panel-ticking-over`);
      console.log('   ', id, 'needles ticking over (degrees from rest):', JSON.stringify(await needles()));
      await page.evaluate(() => { const c = window.__ARCADE.fleet.active; window.__PIN = { notch: 3, s: { mode: 'water', engine: true, startT: 0, power: 1, x: c.s.x, z: c.s.z, chi: c.s.chi, v: 0, gamma: 0, phi: 0 } }; });
      await wait(3200); await shot(page, `${id}-panel-at-full-power`);
      console.log('   ', id, 'at full power:', JSON.stringify(await page.evaluate(() => { const t = window.__ARCADE.fleet.active.telemetry(); return { rpm: t.rpm, engineRpm: t.engineRpm, rev: +t.rev.toFixed(2), load: +t.load.toFixed(2) }; })), 'needles:', JSON.stringify(await needles()));
      await page.evaluate(() => { window.__PIN = null; const c = window.__ARCADE.fleet.active; c.phase = 'aboard'; c.s.power = 0.2; c.s.v = 0; c.pilot.notch = 1; c.pilot.lever = c.notches[1]; });
      await hold(null, null); await wait(600);
    }
    // let her be cast off, and look twice on the way
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.phase = 'casting'; c.core.castT = 0; });
    await wait(3600); await shot(page, `${id}-cast-off-half-way`);
    await wait(5600); await shot(page, `${id}-cast-off-done-chase`);
  }
  // ---- 3. in the air by the first pylon, banked to the left as on the course: chase, cockpit, and from outside the turn
  for (const id of SEC3) {
    await page.evaluate((id) => {
      const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id);
      const c = A.fleet.active; c.aboardT = 5; c.phase = 'free'; const s = c.s;
      s.mode = 'air'; s.engine = true; s.power = 1; s.x = 760; s.z = 860; s.y = 70; s.chi = Math.PI / 2 + 0.25; s.v = 2.4 * c.A.stall; s.gamma = 0; s.phi = -0.9; c.pilot.notch = 3; c.pilot.lever = 1; c.pilot.source = 'body'; c.view = 0;
    }, id);
    await wait(900); await shot(page, `${id}-air-chase`);
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.view = 2; });
    await wait(500); await shot(page, `${id}-air-cockpit`);
    console.log('   ', id, 'needles in the air at full power:', JSON.stringify(await needles()));
    await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.view = 0; });
  }
  // ---- 4. the course from the air and the pylon close to, and a lap ghost beside the aircraft
  if (!SHORT) {
  await page.evaluate(() => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board('m33'); const c = A.fleet.active; c.aboardT = 5; });
  await wait(500);
  // (the course is read from the game: the original island's, or the Moanara Isles' in a build of that world)
  const FC = await page.evaluate(() => window.__ARCADE.state(['flyCourse']).flyCourse);
  const P1 = FC.pylons[0], LN = FC.line, big = FC.lengthM > 10000;
  await look([P1[0] + 60, 9, P1[1] + 70], [P1[0], 12, P1[1]]); await wait(2000); await shot(page, 'pylon-1-close');
  await look([P1[0] + 350, 120, P1[1] + 480], [P1[0], 0, P1[1]]); await wait(2000); await shot(page, 'pylon-1-from-the-air-with-the-island-behind');
  await look([LN[0], 90, LN[1] + 1100], [LN[0], 0, LN[1]]); await wait(2000); await shot(page, 'start-line-looking-north-to-the-lighthouse');
  if (big) {
    // the larger world: the whole of it from high over the sea to the south, and each of the other pylons from the air
    await look([250, 1700, 4000], [0, 0, -900]); await wait(3500); await shot(page, 'the-isles-from-high-to-the-south');
    for (let k = 1; k < FC.pylons.length; k++) {
      const p = FC.pylons[k], dx = p[0] - FC.centre[0], dz = p[1] - FC.centre[1], d = Math.hypot(dx, dz);
      await look([p[0] + (dx / d) * 600, 140, p[1] + (dz / d) * 600], [p[0], 0, p[1]]); await wait(2500); await shot(page, `pylon-${k + 1}-from-the-air-looking-in`);
    }
  }
  await page.evaluate(() => {
    // the M.33 on a lap, with a ghost twenty metres off her port bow (the ghost is the lap's own path, shifted)
    const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board('m33');
    const c = A.fleet.active; c.aboardT = 5; c.phase = 'free'; const s = c.s;
    s.mode = 'air'; s.engine = true; s.power = 1; s.x = 200; s.z = 700; s.y = 60; s.chi = Math.PI / 2; s.v = 80; s.gamma = 0; s.phi = 0; c.pilot.notch = 3; c.pilot.lever = 1; c.pilot.source = 'body'; c.view = 0;
    const samples = []; for (let i = 0; i < 400; i++) { const t = i / 4; samples.push(t, 250 + 82 * t + 30, 62, 700 - 18, 1.57); }
    A.progress.section('fly', {}).data.laps[A.state(['flyCourse']).flyCourse.course + ':m33'] = { bestS: 99, ghost: samples, splits: [12, 40, 66, 90], date: '2026-12-08' };
  });
  await wait(2600); await shot(page, 'm33-on-a-lap-with-her-ghost');
  }
  // ---- 5. the new models under power and in other light (2026-12-09): each aircraft held in one place with her engine
  // at full power, low over the beach (her shadow on land), low over the shallows (her shadow on the water and the
  // sea bed) and on the step (spray, wake); then the float at three hours and in three kinds of weather
  const pin = (id, st, notch = 3) => page.evaluate(([id, st, notch]) => {
    const A = window.__ARCADE; if (!A.fleet.active || A.fleet.active.id !== id) { if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id); }
    const c = A.fleet.active; c.aboardT = 5; c.view = 0;
    const a = window.__app, ground = Math.max(0, a.terrainData.heightAt(st.x, st.z));
    window.__PIN = { notch, s: { mode: st.mode, engine: true, startT: 0, power: 1, x: st.x, z: st.z, y: st.mode === 'air' ? ground + st.h : c.s.y, chi: st.chi, v: st.k * c.A.stall, gamma: 0, phi: st.phi ?? 0, p: 0 } };
    return { ground, stall: c.A.stall };
  }, [id, st, notch]);
  const unpin = () => page.evaluate(() => { window.__PIN = null; window.__LOOK = null; });
  // (near midday, so that a shadow falls close under her and is in the picture: at the default hour the sun is low
  // and the shadow of an aircraft twelve metres up lies thirty metres off)
  await page.evaluate(() => { window.__app.settings.timeOfDay = 12.4; });
  await wait(1500);
  for (const id of SEC5) {
    // over the beach, heading west along it, 12 m up: seen from above and behind, so that her shadow on the sand is in the picture
    let g = await pin(id, { mode: 'air', x: 10, z: -52, h: 12, chi: -Math.PI / 2, k: 1.5 });
    await hold([10 + 20, g.ground + 12 + 20, -52 + 19], [10 - 2, g.ground + 2, -52 - 2]); await wait(1800); await shot(page, `${id}-low-over-the-beach-shadow-on-land`);
    // over the shallows off the float, 7 m up, heading east: from the sun's side, low
    await pin(id, { mode: 'air', x: 0, z: 62, h: 7, chi: Math.PI / 2, k: 1.5 });
    await hold([0 + 15, 13, 62 + 19], [0, 2, 62]); await wait(4500); await shot(page, `${id}-low-over-the-shallows-shadow-on-water`);
    await hold([0 + 13, 7.6, 62 - 1.5], [0, 7.2, 62]); await wait(1000); await shot(page, `${id}-propeller-at-full-power-from-ahead`);
    // on the step, heading down the bay: spray and wake, from the front quarter and from the side
    await pin(id, { mode: 'water', x: 20, z: 150, chi: 0, k: 0.86 });
    await hold([20 - 13, 3.2, 150 + 19], [20, 1.2, 150]); await wait(5000); await shot(page, `${id}-on-the-step-spray-from-ahead`);
    await hold([20 - 20, 2.4, 150 - 2], [20, 1.4, 150 + 1]); await wait(1000); await shot(page, `${id}-on-the-step-from-the-side`);
    await unpin();
  }
  await page.evaluate(() => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); });
  if (!SHORT) {
  const hours = { morning: 8.6, noon: 12.5, evening: 17.2 };
  for (const [name, h] of Object.entries(hours)) {
    await page.evaluate((h) => { window.__app.settings.timeOfDay = h; }, h);
    await look([4, 4.2, 26], [34, 1.2, 1]); await wait(3200); await shot(page, `float-at-${name}`);
    await look([21 - 7, 2.6, 2 + 8], [21, 1.4, 2]); await wait(1500); await shot(page, `s6b-close-at-${name}`);
  }
  await page.evaluate(() => { window.__app.settings.timeOfDay = 13; });
  // the sea's presets, pressed as a player presses them (Play tab, Conditions)
  const conditions = (name) => page.evaluate((name) => {
    const grid = [...document.querySelectorAll('.tw-presets')].find((g) => g.getAttribute('aria-label') === 'Conditions');
    const chip = grid && [...grid.querySelectorAll('button, [role="radio"]')].find((b) => (b.textContent || b.getAttribute('aria-label') || b.title || '').trim().startsWith(name));
    if (chip) chip.click();
    return !!chip;
  }, name);
  for (const name of ['Calm', 'Choppy', 'Storm']) {
    const found = await conditions(name);
    console.log('   conditions', name, found ? 'set' : 'NOT FOUND (the still is of the default sea)');
    await look([4, 4.2, 26], [34, 1.2, 1]); await wait(6000); await shot(page, `float-in-${name.toLowerCase()}`);
    const e = eyes.m33;
    await look([e[0] + 0.6, e[1] + 3.2, e[2] + 1.6], [e[0], e[1] - 0.6, e[2]]); await wait(1500); await shot(page, `m33-hull-from-above-in-${name.toLowerCase()}`);
    await look([32.5 - 6, 0.9, 1 + 9], [32.5, 0.3, 1]); await wait(1200); await shot(page, `mc72-waterline-in-${name.toLowerCase()}`);
  }
  await conditions('Breezy');
  }
  // is the sea kept out of the M.33's hull (the mask is registered late: see Seaplane.dryHull)?
  console.log('dry hull:', JSON.stringify(await page.evaluate(() => Object.fromEntries(window.__ARCADE.fleet.crafts.filter((c) => c.kind === 'fly').map((c) => [c.id, c.telemetry().dryHull])))));
  console.log(JSON.stringify(await page.evaluate(() => window.__ARCADE.state(['flyCourse', 'markers', 'fly']))).slice(0, 1500));
  if (process.env.FLY_MIRROR) console.log(`mirror: the latest a picture arrived was ${worstLag} ms after it was asked for`);
  if (errors.length) console.log('page errors:', [...new Set(errors)].slice(0, 8));
} finally { await browser.close().catch(() => {}); }
