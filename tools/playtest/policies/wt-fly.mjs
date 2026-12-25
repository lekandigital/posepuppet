// wt-fly.mjs — a seaplane flown in the browser by mouse and keys, as a War Thunder player would
// (18 Flight). Real key events; the mouse through the page's own harness hook (?flyHarness: counts,
// exactly as a locked pointer would give them). It flies a set piece, takes stills at named
// moments, samples the aircraft ten times a second, and with --video keeps a film of it.
// Takes a play slot like every game run. On the box: tools/playtest/policies/fly-box.sh run …
//
//   node tools/playtest/policies/wt-fly.mjs <out dir> [url] [m33|s6b|mc72] [arcade|realistic] [smoke|sortie|classic|stall|dive|lock|opensea|sheet] [--video] [--profile=direct|mouseJoystick]
//
//   smoke    off the water, a ninety degree turn, back onto it
//   sortie   that, and the camera (free look, look back, zoom, close, cockpit), a reversal, a loop, a held roll key
//   classic  04's own keys and chase camera (?flyControls=classic), for stills to set beside the others
//   stall    Realistic or Arcade: up by Mouse Aim, slowed to near her stalling speed in level flight, then the stick held
//            right back by hand with the guards off (a stall: in Realistic a wing drops, in Arcade it does not), then the
//            Instructor given her back to recover
//   lock     no harness hook at all: a real click on the picture takes the pointer (Pointer Lock), real mouse movement
//            moves the aim, and unlocking gives it back
//   sheet    at the berth: K opens the flight controls sheet, stills of it, K closes it
//   opensea  no flying: a slow taxi a kilometre out to sea, then 24 stills (the chase camera and a high sea)
//   dive     up by Mouse Aim, ground assistance off, then straight down at full power: past her never-exceed speed
//            (in Realistic she flutters and breaks up, falls, and is towed home; in Arcade she does not)
//
// What it is evidence of: that the controls, the Instructor, the camera and the marks work in the
// real page, drawn by the real engine. What it is not: a measurement against War Thunder (none was
// made), or a person's judgement of the feel.
import { mkdirSync, writeFileSync, rmSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { launch, environment } from '../lib/browser.mjs';
import { installMirror } from './fly-mirror.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
// (everything after the FIRST equals sign is the value: --flags=m33Livery=porco-rosso was cut at the second, the page
// was given "m33Livery" with no value, and every flight asked for in the red M.33 before 2026-12-20 08:30 flew the blue one)
const opt = (name) => { const a = process.argv.find((x) => x === '--' + name || x.startsWith('--' + name + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : null; };
const out = args[0] ?? '.local/wt';
const base = args[1] ?? 'http://127.0.0.1:5318';
const plane = args[2] ?? 'm33';
const preset = args[3] ?? 'arcade';
const piece = args[4] ?? 'smoke';
const video = !!opt('video');
const profile = opt('profile') || 'mouseAim';
const DEG = Math.PI / 180, COUNT = 0.0022; // radians of aim per mouse count at sensitivity 1
mkdirSync(out, { recursive: true });

// (--headed: a real window, for the one thing a headless browser refuses: Pointer Lock. On the box, under xvfb-run)
const { browser, context } = await launch({ label: `wt-fly ${plane} ${preset} ${piece}`, headless: !opt('headed') });
const page = await context.newPage();
const errors = [], notes = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
const missing = [], models = [];
page.on('response', (r) => { const u = r.url().replace(/^https?:\/\/[^/]+/, ''); if (r.status() >= 400) missing.push(`${r.status()} ${u}`); else if (/\/models\/arcade\/[^/]+\.glb/.test(u)) models.push(u.replace(/^.*\/models\/arcade\//, '')); });
const t0 = Date.now();
const note = (s) => { const t = ((Date.now() - t0) / 1000).toFixed(1); notes.push({ t: Number(t), note: s }); console.log(`  [${t}s] ${s}`); };
const wait = (ms) => page.waitForTimeout(ms);
let shots = 0;
const shot = async (name) => { await page.screenshot({ path: `${out}/${String(++shots).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 84 }); note('still: ' + name); };
const st = () => page.evaluate(() => { const s = window.__ARCADE.state(['flight', 'craft']); return { f: s.flight, c: s.craft }; });
const mouse = (dx, dy) => page.evaluate(([x, y]) => window.__FLIGHT.mouse(x, y), [dx, dy]);
/** move the mouse so the aim travels (right, up) degrees over `seconds`, in steps a hand would make */
const drag = async (right, up, seconds = 0.4) => { const n = Math.max(1, Math.round(seconds * 30)); for (let i = 0; i < n; i++) { await mouse((right * DEG) / COUNT / n, (-up * DEG) / COUNT / n); await wait((seconds * 1000) / n); } };
const key = { down: (c) => page.keyboard.down(c), up: (c) => page.keyboard.up(c), tap: async (c) => { await page.keyboard.down(c); await wait(60); await page.keyboard.up(c); } };
const until = async (fn, seconds, what) => { const end = Date.now() + seconds * 1000; while (Date.now() < end) { const s = await st(); if (fn(s)) return s; await wait(100); } note(`timed out waiting for: ${what}`); return null; };

// ---- film: stills ten times a second, made into a video on the way out, the stills deleted
let filming = null;
const frames = `${out}/frames`;
if (video) {
  mkdirSync(frames, { recursive: true });
  let n = 0, busy = false;
  filming = setInterval(async () => { if (busy) return; busy = true; try { await page.screenshot({ path: `${frames}/f${String(n++).padStart(5, '0')}.jpg`, type: 'jpeg', quality: 72 }); } catch { /* the page is closing */ } busy = false; }, 100);
}

let result = { plane, preset, piece, profile, ok: false };
try {
  const address = `${base}/?noAudio&noCamera&noSave${piece === 'lock' ? '' : '&flyHarness'}${opt('nodebug') ? '' : '&flyDebug'}&flyMode=${preset}&flyProfile=${profile}${piece === 'classic' ? '&flyControls=classic' : ''}${opt('flags') ? '&' + opt('flags') : ''}`;
  result.url = address;
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__ARCADE && window.__FLIGHT)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await wait(1500);
  result.env = await environment(page);
  if (process.env.FLY_MIRROR) note('mirror: ' + JSON.stringify(await page.evaluate(installMirror, { fps: 30 })));
  // the sampler: the aircraft ten times a second, kept in the page until the end
  await page.evaluate(() => { window.__WT = []; const t0 = performance.now(); setInterval(() => { const s = window.__ARCADE.state(['flight', 'craft']); const c = s.craft || {}, f = s.flight || {}; window.__WT.push({ t: Math.round(performance.now() - t0) / 1000, mode: c.mode, phase: c.phase, kmh: Math.round(c.kmh || 0), h: Math.round((c.height || 0) * 10) / 10, vs: Math.round((c.vs || 0) * 10) / 10, on: f.on, rigid: f.rigid, off: f.off, g: f.g, alpha: f.alpha, beta: f.beta, phi: f.nose && f.nose.phi, theta: f.nose && f.nose.theta, psi: f.nose && f.nose.psi, aimPsi: f.aim && f.aim.psi, aimElev: f.aim && f.aim.elev, thr: f.throttle, lim: f.limiter, sur: f.surfaces, view: f.view, fov: f.fov, cam: f.camera }); }, 100); });

  // ---- aboard, engine, cast off
  await page.evaluate((id) => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id); }, plane);
  await wait(1200);
  await shot('aboard');
  let s = await st();
  note(`aboard ${plane}: controls on=${s.f.on} scheme=${s.f.scheme} profile=${s.f.profile} preset=${s.f.preset}`);
  if (piece === 'sheet') {
    // the flight controls sheet: K opens it at the berth, a choice made in it is kept, K closes it
    const open = () => page.evaluate(() => { const e = document.querySelector('.fly-sheet'); return !!e && e.classList.contains('open'); });
    const before = await open();
    await key.tap('KeyK'); await wait(500);
    const opened = await open();
    await shot('sheet-top');
    // (it follows the system's colour scheme: the same thing in the dark)
    await page.emulateMedia({ colorScheme: 'dark' }); await wait(300); await shot('sheet-top-dark');
    await page.emulateMedia({ colorScheme: 'light' }); await wait(200);
    const rows = await page.evaluate(() => { const e = document.querySelector('.fly-sheet'); const body = e && e.querySelector('.body'); return e ? { buttons: e.querySelectorAll('button').length, inputs: e.querySelectorAll('input, select').length, keyRows: e.querySelectorAll('tr').length, tall: body ? body.scrollHeight : 0, shown: body ? body.clientHeight : 0, hasCameraDistance: !![...e.querySelectorAll('label')].find((l) => /Camera distance/.test(l.textContent || '')) } : null; });
    await page.evaluate(() => window.__FLIGHT.set({ preset: 'realistic', profile: 'direct' })); await wait(300);
    await shot('sheet-realistic-direct');
    // (the sheet's own body is what scrolls: half way down is the Instructor and the camera, the bottom is the keys)
    await page.evaluate(() => { const e = document.querySelector('.fly-sheet .body'); if (e) e.scrollTop = (e.scrollHeight - e.clientHeight) * 0.5; }); await wait(300);
    await shot('sheet-instructor-and-camera');
    await page.evaluate(() => { const e = document.querySelector('.fly-sheet .body'); if (e) e.scrollTop = e.scrollHeight; }); await wait(300);
    await shot('sheet-keys');
    await key.tap('KeyK'); await wait(400);
    const closed = !(await open());
    s = await st();
    note(`sheet: open before K=${before}, after K=${opened}, after K again closed=${closed}; ${JSON.stringify(rows)}; now preset=${s.f.preset} profile=${s.f.profile}`);
    await shot('sheet-closed');
    result = { ...result, ok: errors.length === 0 && !before && opened && closed && s.f.preset === 'realistic' && s.f.profile === 'direct', sheet: { opened, closed, ...rows }, errors, missing, notes };
    throw Object.assign(new Error('done'), { done: true });
  }
  if (piece === 'classic') {
    // 04's keys: E opens the throttle (and starts her), Shift is full power, W is stick back, A and D bank
    await key.down('KeyE'); await wait(900); await key.up('KeyE');
    s = await until((x) => x.c.phase === 'free', 60, 'cast off');
    if (!s) throw new Error('never cast off');
    await wait(800); await shot('classic-cast-off');
    await key.down('ShiftLeft');
    const stall0 = s.c.stallKmh;
    await until((x) => x.c.kmh > stall0 * 1.12, 90, 'flying speed');
    await key.down('KeyW');
    s = await until((x) => x.c.mode === 'air' && x.c.height > 60, 60, 'off the water and up');
    await key.up('KeyW'); await key.up('ShiftLeft');
    await wait(2500); await shot('classic-level');
    await key.down('KeyD'); await wait(2200); await shot('classic-banked-right'); await wait(2500); await key.up('KeyD');
    await wait(2500); await shot('classic-rolled-out');
    s = await st();
    const log0 = await page.evaluate(() => window.__WT);
    result = { ...result, ok: errors.length === 0, end: { mode: s.c.mode, kmh: s.c.kmh, height: s.c.height }, samples: log0.length, errors, notes };
    throw Object.assign(new Error('done'), { done: true });
  }
  await key.down('KeyW'); await wait(1700); await key.up('KeyW');
  s = await until((x) => x.c.phase === 'free', 60, 'cast off');
  if (!s) throw new Error('never cast off');
  if (piece === 'lock') {
    // the real thing: a click on the picture, then the mouse itself
    await key.down('KeyS'); await wait(1800); await key.up('KeyS');
    const before = await st();
    await page.mouse.move(640, 300); await page.mouse.down(); await wait(80); await page.mouse.up(); await wait(600);
    const lockedEl = await page.evaluate(() => !!document.pointerLockElement && document.pointerLockElement.tagName);
    let x = 640; for (let i = 0; i < 20; i++) { x += 6; await page.mouse.move(x, 300); await wait(30); }
    await wait(300);
    const after = await st();
    await page.evaluate(() => document.exitPointerLock()); await wait(400);
    const released = await page.evaluate(() => !document.pointerLockElement);
    const moved = (before.f.aim.psi - after.f.aim.psi) / DEG;
    note(`pointer lock: before click locked=${before.f.locked}; after click element=${lockedEl}, state locked=${after.f.locked}; 120 px of mouse moved the aim ${moved.toFixed(1)} degrees to the right; released=${released}`);
    await shot('pointer-locked');
    result = { ...result, ok: errors.length === 0 && !before.f.locked && !!lockedEl && after.f.locked && moved > 5 && released, lock: { lockedBeforeClick: before.f.locked, element: lockedEl, lockedAfterClick: after.f.locked, aimMovedDeg: Math.round(moved * 10) / 10, released }, errors, missing, notes };
    throw Object.assign(new Error('done'), { done: true });
  }
  note(`cast off: throttle ${s.f.throttle}, camera mine=${s.f.camera}`);
  if (piece === 'opensea') {
    // the lever at three tenths and straight out to sea for two and a half minutes, then a still every second and a
    // half while she taxies on: is she in the picture, and is the camera above the sea? (where the sea stands high, a
    // chase camera kept a fixed clearance above a height it learns late goes under: 03's finding, and ours off Moanara)
    const x0 = s.c.x, z0 = s.c.z;
    if (s.f.throttle > 0.32) { await key.down('KeyS'); await until((x) => x.f.throttle <= 0.32, 6, 'the lever back to three tenths'); await key.up('KeyS'); }
    else if (s.f.throttle < 0.28) { await key.down('KeyW'); await until((x) => x.f.throttle >= 0.28, 6, 'the lever up to three tenths'); await key.up('KeyW'); }
    await wait(150000);
    for (let i = 1; i <= 24; i++) { await wait(1500); await shot(`open-sea-${String(i).padStart(2, '0')}`); }
    s = await st();
    const outM = Math.round(Math.hypot((s.c.x ?? 0) - (x0 ?? 0), (s.c.z ?? 0) - (z0 ?? 0)));
    note(`open sea: ${outM} m from where she was cast off, ${Math.round(s.c.kmh)} km/h, lever ${s.f.throttle}`);
    result = { ...result, ok: errors.length === 0, openSea: { metresOut: outM, kmh: Math.round(s.c.kmh), stills: 24 }, errors, missing, notes };
    throw Object.assign(new Error('done'), { done: true });
  }
  // (the lever is held open until it is open, as a hand does: a fixed time on the key is short when the page is busy
  // loading a large world, and she then taxies at part throttle for ever. Found on the Moanara trial tree, 2026-12-09)
  if (s.f.throttle < 0.98) { await key.down('KeyW'); s = await until((x) => x.f.throttle >= 0.98, 8, 'the lever fully open'); await key.up('KeyW'); if (s) note(`lever opened fully after cast off`); }
  await wait(800);
  await shot('cast-off-chase');

  // ---- the take-off run and lift-off
  const stall = s.c.stallKmh;
  s = await until((x) => x.c.kmh > stall * 0.6, 60, 'speed on the water');
  await shot('take-off-run');
  s = await until((x) => x.c.kmh > stall * 1.12, 90, 'flying speed');
  if (profile === 'mouseAim') await drag(0, 9, 0.5); else if (profile === 'mouseJoystick') await mouse(0, 130); else await key.down('ArrowDown');
  s = await until((x) => x.c.mode === 'air' && x.c.height > 3, 40, 'off the water');
  if (!s) throw new Error('never left the water');
  note(`airborne at ${s.c.kmh} km/h (stall ${Math.round(stall)}), rigid=${s.f.rigid}`);
  await shot('lift-off');
  s = await until((x) => x.c.height > (piece === 'smoke' ? 60 : 140), 60, 'climb');
  if (profile === 'direct') await key.up('ArrowDown');
  await shot('climb');

  if (piece === 'stall' || piece === 'dive') {
    // (a dive needs room: to reach her never-exceed speed, and to come out again when nothing breaks)
    await key.down('KeyW'); await wait(400); await key.up('KeyW');
    if (piece === 'dive') await drag(0, 12, 0.4);
    // (Realistic, where she can break: higher, and held longer, so that she passes her never-exceed speed with room to spare)
    const diveFrom = plane === 'm33' ? (preset === 'realistic' ? 2200 : 1700) : (preset === 'realistic' ? 3600 : 2800);
    const diveOut = plane === 'm33' ? (preset === 'realistic' ? 500 : 800) : (preset === 'realistic' ? 700 : 1300);
    s = await until((x) => x.c.height > (piece === 'dive' ? diveFrom : preset === 'realistic' && plane !== 'm33' ? 1500 : 700), 300, 'height for the piece');
    if (piece === 'dive') await drag(0, -12, 0.4);
    await drag(0, -9, 0.4); await wait(2500);
    if (piece === 'stall') {
      // A stall from slow, level flight, as a stall is flown. (The first version of this piece took the stick at cruising
      // speed and hauled it back: that is a loop at nine g, and "178 degrees of bank" was the top of the loop, not a wing
      // dropping. Found on 2026-12-09 by reading the samples of an Arcade run that said a wing had dropped.)
      // Throttle closed, the ring lifted so that she climbs her speed away under the Instructor, then level again:
      await key.down('KeyS'); await until((x) => x.f.throttle <= 0.02, 8, 'the throttle closed'); await key.up('KeyS');
      await drag(0, 22, 0.5);
      await until((x) => x.c.kmh < 1.35 * stall, 120, 'slowed to a third over her stalling speed');
      await drag(0, -22, 0.5);
      await until((x) => x.c.kmh < 1.2 * stall || x.f.limiter === 'alpha', 60, 'slow, at the Instructor\'s limit');
      await wait(1500);
      s = await st();
      note(`slow and level under the Instructor: ${Math.round(s.c.kmh)} km/h (stall ${Math.round(stall)}), pitch ${Math.round(s.f.nose.theta / DEG)}, bank ${Math.round(s.f.nose.phi / DEG)}, height ${Math.round(s.c.height)} m`);
      await shot('before-the-stall');
      // now by hand, with the guards off: the stick eased right back and held
      await page.evaluate(() => window.__FLIGHT.set({ profile: 'direct', directGuard: false, spinGuard: false }));
      await key.down('ArrowDown');
      // (a wing drop is a roll with the nose near the horizon: 45 degrees of bank or more while she is pitched less than
      // 50 degrees either way, within ten seconds of the stick coming back. Going over the top of a loop is not one)
      let dropped = false, alphaMax = 0, bankLevel = 0, slowest = 9e9;
      for (let i = 0; i < 24; i++) {
        await wait(500); const x = await st();
        alphaMax = Math.max(alphaMax, x.f.alpha || 0); slowest = Math.min(slowest, x.c.kmh);
        if (Math.abs(x.f.nose.theta) < 50 * DEG) { const b = Math.abs(x.f.nose.phi); if (i < 20) bankLevel = Math.max(bankLevel, b); if (i < 20 && b > 45 * DEG) dropped = true; }
        if (i === 4) await shot('stick-held-back'); if (i === 10) await shot('stalled'); if (i === 18) await shot('stalled-later');
      }
      s = await st();
      note(`stick held back 12 s, guard off: angle of attack reached ${(alphaMax / DEG).toFixed(1)} degrees, slowest ${Math.round(slowest)} km/h, wing dropped=${dropped} (most bank with the nose near the horizon: ${Math.round(bankLevel / DEG)} degrees), height ${Math.round(s.c.height)} m, ${Math.round(s.c.kmh)} km/h`);
      result.stall = { alphaMaxDeg: Math.round((alphaMax / DEG) * 10) / 10, slowestKmh: Math.round(slowest), stallKmh: Math.round(stall), wingDropped: dropped, mostBankNoseNearHorizonDeg: Math.round(bankLevel / DEG) };
      await key.up('ArrowDown');
      // the Instructor is given her back, with its guards: it recovers her onto the aim
      await page.evaluate(() => window.__FLIGHT.set({ profile: 'mouseAim', directGuard: true, spinGuard: true }));
      await key.down('KeyW'); await wait(1700); await key.up('KeyW');
      s = await until((x) => x.f.off < 0.06 && Math.abs(x.f.nose.phi) < 0.15, 40, 'recovered onto the aim');
      note(s ? `recovered: height ${Math.round(s.c.height)} m, ${Math.round(s.c.kmh)} km/h` : 'not recovered in 40 s');
      result.stall.recovered = !!s;
      // (what is expected: in Realistic the wing lets go; in Arcade it does not)
      result.stall.asExpected = result.stall.recovered && (preset === 'realistic' ? dropped : !dropped && bankLevel < 25 * DEG) && slowest < 1.12 * stall;
      await shot('recovered');
    } else {
      await page.evaluate(() => window.__FLIGHT.set({ groundAssist: false }));
      await shot('before-the-dive');
      await drag(0, -78, 0.6);
      let fluttered = false, top = 0, failed = false;
      for (let i = 0; i < 120; i++) {
        await wait(250); const x = await st(); top = Math.max(top, x.c.kmh || 0);
        if (!fluttered && x.f.damage && x.f.damage.flutter > 0.3) { fluttered = true; await shot('fluttering'); }
        if (!failed && x.f.damage && x.f.damage.failed) { failed = true; await shot('broke-up'); }
        if (i === 6) await shot('diving');
        if (x.c.wreck || x.c.mode === 'water' || x.c.phase !== 'free') break;
        // (in Arcade nothing breaks: pull out before the sea)
        if (!failed && x.c.height < diveOut) { await key.down('KeyS'); await drag(0, 85, 0.3); await page.evaluate(() => window.__FLIGHT.set({ groundAssist: true })); await wait(1500); await key.up('KeyS'); break; }
      }
      note(`dive from ${diveFrom} m: top ${Math.round(top)} km/h, fluttered=${fluttered}, broke up=${failed}`);
      result.dive = { topKmh: Math.round(top), fluttered, brokeUp: failed };
      if (failed) { await until((x) => x.c.wreck || x.c.phase !== 'free', 60, 'met the sea'); await shot('in-the-sea'); s = await until((x) => x.c.phase === 'aboard' && !x.c.wreck, 20, 'towed home'); await wait(2500); await shot('towed-home'); result.dive.towedHome = !!s; const h = await st(); result.dive.leverAfterTow = h.f.throttle; result.dive.statusAfterTow = h.c.status; note(`towed home: lever ${h.f.throttle}, ${h.c.status}`); }
      else { await wait(6000); await shot('pulled-out'); s = await st(); result.dive.afterPullOut = { heightM: Math.round(s.c.height), mode: s.c.mode, phase: s.c.phase }; }
    }
    s = await st();
    const logP = await page.evaluate(() => window.__WT);
    const busP = await page.evaluate(() => (window.__ARCADE.state(['bus']).bus || []).map((e) => e.type));
    result = { ...result, ok: errors.length === 0 && !(result.dive && result.dive.towedHome && result.dive.leverAfterTow > 0) && !(result.stall && !result.stall.asExpected), end: { mode: s.c.mode, kmh: s.c.kmh, height: s.c.height, phase: s.c.phase }, samples: logP.length, said: [...new Set(busP.filter((t) => t.startsWith('flight:') || t.startsWith('craft:mishap')))], errors, missing, notes };
    writeFileSync(`${out}/samples.json`, JSON.stringify(logP));
    throw Object.assign(new Error('done'), { done: true });
  }

  if (profile === 'mouseAim') {
    // ---- level off, then a ninety degree turn to the right
    await drag(0, -9, 0.4);
    await wait(2500);
    await shot('level');
    s = await st(); const psi0 = s.f.nose.psi;
    await drag(90, 0, 0.5);
    await wait(700); await shot('turn-aim-ahead-of-nose');
    await wait(1200); await shot('turn-banked');
    s = await until((x) => x.f.off < 0.04, 30, 'nose on the aim after the turn');
    await wait(1200);
    s = await st();
    note(`turned ${Math.round(((psi0 - s.f.nose.psi + 3 * Math.PI) % (2 * Math.PI) - Math.PI) / DEG)} degrees; bank now ${Math.round(s.f.nose.phi / DEG)}; off aim ${(s.f.off / DEG).toFixed(1)}`);
    await shot('rolled-out');

    if (piece !== 'smoke') {
      // ---- the camera: free look, look back, zoom, cockpit
      await key.down('KeyC'); await drag(110, 10, 0.5); await wait(400); await shot('free-look-right'); await key.up('KeyC'); await wait(700); await shot('free-look-released');
      await key.down('KeyX'); await wait(700); await shot('look-back'); await key.up('KeyX'); await wait(700);
      await key.down('KeyZ'); await wait(600); await shot('zoom'); await key.up('KeyZ'); await wait(500);
      await key.tap('KeyV'); await wait(700); await shot('view-close');
      await key.tap('KeyV'); await wait(900); await shot('view-cockpit');
      await drag(-40, 0, 0.4); await wait(1500); await shot('cockpit-turning');
      await until((x) => x.f.off < 0.05, 20, 'cockpit turn done');
      await key.tap('KeyV'); await wait(900);

      // ---- a reversal: aim well left, then well right
      await drag(-70, 0, 0.3); await wait(2200); await shot('reversal-left');
      await drag(140, 0, 0.3); await wait(900); await shot('reversal-rolling-through'); await wait(2500); await shot('reversal-right');
      await until((x) => x.f.off < 0.05, 30, 'after the reversal');

      // ---- up and over: the mouse drawn steadily toward the player's far side (a loop)
      await key.down('KeyW'); await wait(1700); await key.up('KeyW');
      await wait(4000);
      for (let i = 0; i < 12; i++) { await drag(0, 30, 1); if (i === 1) await shot('loop-pulling-up'); if (i === 3) await shot('loop-vertical'); if (i === 5) await shot('loop-over-the-top'); if (i === 8) await shot('loop-coming-down'); }
      await until((x) => x.f.off < 0.06, 20, 'after the loop');
      await shot('loop-out');
      s = await st(); note(`after the loop: bank ${Math.round(s.f.nose.phi / DEG)}, height ${s.c.height} m, ${s.c.kmh} km/h`);

      // ---- a key over the Instructor: a held roll
      await key.down('KeyD'); await wait(1500); await shot('roll-key-held'); await key.up('KeyD');
      await until((x) => Math.abs(x.f.nose.phi) < 0.1 && x.f.off < 0.05, 20, 'level after the roll key');
      await shot('roll-key-released');
    }

    // ---- home: throttle closed, the aim a little under the horizon, down onto the water
    await key.down('KeyS'); await wait(1800); await key.up('KeyS');
    await drag(0, -16, 0.4);
    await wait(2500); await shot('descending');
    s = await until((x) => x.c.height < 150, 180, 'down to a hundred and fifty metres');
    await drag(0, 12, 0.4);
    s = await until((x) => x.c.height < 12, 240, 'down to twelve metres');
    await shot('over-the-water');
    s = await until((x) => x.c.mode === 'water', 120, 'on the water');
    await wait(600);
    await shot('alighted');
  } else {
    // direct controls (keys), or the mouse as a stick: a bank each way, then level
    if (profile === 'mouseJoystick') {
      await mouse(0, -130); await wait(1500);
      await mouse(90, 0); await wait(1200); await mouse(-90, 0); await wait(2000); await shot('stick-banked-right');
      await mouse(-110, 0); await wait(2000); await mouse(110, 0); await wait(2000); await shot('stick-banked-left');
    } else {
      await key.down('KeyD'); await wait(700); await key.up('KeyD'); await wait(2500); await shot('direct-banked-right');
      await key.down('KeyA'); await wait(1300); await key.up('KeyA'); await wait(2500); await shot('direct-banked-left');
      await key.down('KeyD'); await wait(650); await key.up('KeyD'); await wait(1500); await shot('direct-level');
    }
  }

  s = await st();
  const log = await page.evaluate(() => window.__WT);
  const busEv = await page.evaluate(() => (window.__ARCADE.state(['bus']).bus || []).map((e) => ({ type: e.type, data: e.data || null })));
  const bus = busEv.map((e) => `${e.type}${e.data && e.data.what ? ':' + e.data.what : ''}`);
  const air = log.filter((x) => x.mode === 'air');
  // the arrival (the pieces that come back onto the water): how fast she was sinking in her last tenth of a second in
  // the air, and whether it was hard. 04 judges the touchdown: its `craft:alight` event says `hard`, and it counts a
  // firm one. Either of those, or anything on her damage account, makes the arrival hard here (until 2026-12-20 only
  // the damage account was read: 09's lab pointed that out, and Arcade's damage rules need not charge a firm arrival).
  const alit = s.c.mode === 'water' && air.length > 0 && profile === 'mouseAim';
  const alights = busEv.filter((e) => e.type === 'craft:alight'), lastAlight = alights.length ? alights[alights.length - 1].data : null;
  const firm = s.c.stats ? s.c.stats.firm : null, damaged = !!(s.f.damage && (s.f.damage.airframe > 0 || s.f.damage.engine > 0));
  const arrival = alit ? { sinkMs: Math.round(-air[air.length - 1].vs * 10) / 10, kmh: air[air.length - 1].kmh, hard: !!(lastAlight && lastAlight.hard) || (firm || 0) > 0 || damaged, hardBy: { alightEvent: lastAlight ? !!lastAlight.hard : null, firmCountedBy04: firm, damage: damaged }, firmCountedBy04: firm } : null;
  if (arrival) note(`arrival: sinking ${arrival.sinkMs} m/s at ${arrival.kmh} km/h, hard=${arrival.hard}`);
  // a landing pass (the sortie): a take-off witnessed in the samples (on the water, then in the air), a flight that
  // lasted, a return that 04 announced, an arrival on record, and that arrival not hard
  const firstAir = log.findIndex((x) => x.mode === 'air');
  const landing = piece === 'sortie' ? { takeoffWitnessed: firstAir > 0 && log.slice(0, firstAir).some((x) => x.mode === 'water'), takeoffOnBus: bus.some((e) => e.startsWith('craft:takeoff')), secondsInAir: Math.round(air.length / 10), alightOnBus: alights.length > 0, arrivalOnRecord: !!arrival, hard: arrival ? arrival.hard : null } : null;
  const landed = !landing || (landing.takeoffWitnessed && landing.secondsInAir >= 30 && landing.alightOnBus && landing.arrivalOnRecord && landing.hard === false);
  if (landing) note(`landing pass: ${JSON.stringify(landing)} -> ${landed}`);
  result = { ...result, arrival, landing, ok: errors.length === 0 && !(arrival && arrival.hard) && landed, end: { mode: s.c.mode, kmh: s.c.kmh, height: s.c.height, phase: s.c.phase }, samples: log.length, seconds: log.length ? log[log.length - 1].t : 0,
    flown: { secondsInAir: Math.round(air.length / 10), topKmh: Math.max(0, ...air.map((x) => x.kmh)), topM: Math.max(0, ...air.map((x) => x.h)), gMax: Math.max(0, ...air.map((x) => x.g || 0)), gMin: Math.min(9, ...air.map((x) => (x.g === undefined ? 9 : x.g))), bankMaxDeg: Math.round(Math.max(0, ...air.map((x) => Math.abs(x.phi || 0))) / DEG), alphaMaxDeg: Math.round((Math.max(0, ...air.map((x) => x.alpha || 0)) / DEG) * 10) / 10 },
    mishaps: bus.filter((e) => e.includes('mishap')).length, busTail: bus.slice(-12), errors, missing, notes };
  writeFileSync(`${out}/samples.json`, JSON.stringify(log));
} catch (e) {
  if (!(e && e.done)) {
    result.error = String(e && e.message ? e.message : e);
    result.errors = errors; result.notes = notes;
    try { await shot('failed'); } catch { /* no page */ }
  }
} finally {
  if (filming) clearInterval(filming);
  await wait(300).catch(() => {});
  await browser.close();
}
if (video && existsSync(frames)) {
  try { execFileSync('ffmpeg', ['-y', '-loglevel', 'error', '-framerate', '10', '-i', `${frames}/f%05d.jpg`, '-vf', 'scale=960:-2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '30', '-pix_fmt', 'yuv420p', `${out}/flight.mp4`]); result.video = `${out}/flight.mp4`; }
  catch (e) { result.videoError = String(e.message || e).slice(0, 200); }
  rmSync(frames, { recursive: true, force: true });
}
// which aircraft file the page really asked for, and whether a finish that was asked for is the one that was loaded
{
  // (since 2026-12-25 the M.33 is the red one unless the address asks for the blue by name: craft/seaplane/livery.ts)
  const want = plane === 'm33' ? (/[?&]m33Livery=blue(&|$)/i.test(result.url || '') ? 'm33.glb' : 'm33-porco-rosso.glb') : `${plane}.glb`;
  result.models = [...new Set(models)].filter((m) => m.startsWith(plane));
  result.livery = { wanted: want, loaded: result.models.includes(want) };
  if (!result.livery.loaded && result.models.length) { result.ok = false; result.liveryError = `asked for ${want}; the page loaded ${result.models.join(', ')}`; }
  try { result.build = JSON.parse(await (await fetch(`${base}/wt-build.json`)).text()); } catch { /* a worktree served as it stands has none */ }
}
writeFileSync(`${out}/result.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify({ ...result, notes: undefined }, null, 1));
process.exit(result.ok ? 0 : 1);
