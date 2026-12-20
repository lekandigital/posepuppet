// bird-route.mjs — one continuous flight in a real page, written down frame by frame and (with
// --film) filmed: the proof Lekan asked for on 2026-12-20.
//
//   node tools/playtest/policies/bird-route.mjs <plan> <out dir> [url] [--film] [--flags=<query>] [--cpu=<n>]
//
//   plan  monarch        by KEYS: choose the monarch; at rest on the lighthouse's rail; one beat and away into open air;
//                        down to the nearest flowers; a first approach flown past on purpose (the missed approach), round
//                        again, settled; wings opened to the sun; off again; home to the rail; R from the air; leave.
//         monarch-mouse  the same route steered by MOUSE AIM (the page's stand-in for a locked pointer), beats by key.
//         pteranodon-mouse  the Pteranodon from the same start by Mouse Aim: the aim moved a quarter turn (the view goes with
//                        the hand, the heading follows within its bank), lowered and raised, the left button's beats, free look, V.
//         glide          the Pteranodon put in the air at a fixed place, height, heading and speed and left alone: its
//                        unpowered glide to the surface, by the game's own state (works on any build: no debug handle).
//
// It writes result.json (checks), events.json (the bus), trace.json (every frame: the animal, what was asked, the
// air, the camera; the monarch plans), track.json (ten samples a second of the public state), stills, and with
// --film route.mp4. The film is piped to ffmpeg as it is taken: no frames are written and nothing is deleted.
// It refuses to write into a folder that already has a result. Takes a play slot like every game run.
// --cpu=<n> slows the page's processor n times (a different frame cadence for the same route).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { launch, screencast } from '../lib/browser.mjs';
import { installMirror, mirrorFresh } from './fly-mirror.mjs';

const args = process.argv.slice(2), opt = (n, d = null) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const pos = args.filter((a) => !a.startsWith('--'));
const plan = pos[0] ?? 'monarch';
const out = pos[1] ?? `.local/bird-route-${plan}`;
const base = pos[2] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5405';
const film = args.includes('--film'), extra = opt('flags', ''), cpu = Number(opt('cpu', 1));
if (existsSync(`${out}/result.json`)) { console.error(`${out} already holds a result: not written over`); process.exit(2); }
mkdirSync(out, { recursive: true });

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
/** Where the animal was in its own picture, frame by frame of a trace, while flying: the share of frames it was out of
 *  it, the longest it was out for, and the middle and the ends of where it sat (−1 the bottom edge, +1 the top).
 *  (Added 2026-12-20, after a film showed the monarch out of the bottom of its picture through a dive: for 43 % of a
 *  flight by keys, which no check had asked about.) */
function pictureOf(T, fovDeg) {
  const C = Object.fromEntries(T.columns.map((c, i) => [c, i])), AIR = T.modes.indexOf('air'), TAKE = T.modes.indexOf('takeoff');
  const tv = Math.tan(fovDeg * Math.PI / 360), th = tv * 16 / 9, ys = [];
  let n = 0, out = 0, cur = 0, longest = 0, across = 0;
  for (const r of T.rows) {
    if (r[C.mode] !== AIR && r[C.mode] !== TAKE) { cur = 0; continue; }
    const fx = r[C.lookX] - r[C.camX], fy = r[C.lookY] - r[C.camY], fz = r[C.lookZ] - r[C.camZ], L = Math.hypot(fx, fy, fz), H = Math.hypot(fx, fz);
    if (!(L > 1e-6) || !(H > 1e-6)) continue;
    const px = r[C.x] - r[C.camX], py = r[C.drawY] - r[C.camY], pz = r[C.z] - r[C.camZ];
    const depth = (px * fx + py * fy + pz * fz) / L, up = (py * H - (px * fx + pz * fz) / H * fy) / L, right = (px * -fz + pz * fx) / H;
    const yn = depth > 1e-4 ? up / (depth * tv) : 9, xn = depth > 1e-4 ? right / (depth * th) : 9;
    n++; ys.push(yn); across = Math.max(across, Math.abs(xn));
    if (Math.abs(yn) > 1 || Math.abs(xn) > 1) { out++; cur += r[C.dt]; longest = Math.max(longest, cur); } else cur = 0;
  }
  ys.sort((a, b) => a - b);
  const q = (p) => (ys.length ? r2(ys[Math.min(ys.length - 1, Math.floor(p * ys.length))]) : null);
  return { frames: n, outShare: n ? r3(out / n) : 0, longestOutS: r2(longest), low: q(0.02), middle: q(0.5), high: q(0.98), furthestAcross: r2(across) };
}
const checks = [], events = [], track = [], notes = [];
const ok = (name, cond, detail = null) => { checks.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`); return !!cond; };

const who = plan === 'glide' || plan === 'pteranodon-mouse' ? 'pteranodon' : 'butterfly';
// the glide: from 120 m over the bay mouth, heading up the bay, at its cruising speed
const GLIDE = { x: 150, y: 120, z: 330, hdg: 215, v: 11.5 };
const query = `noAudio&noCamera&noSave&birdDebug&animal=${who}${who === 'pteranodon' ? `&birdAt=${GLIDE.x},${GLIDE.y},${GLIDE.z},${GLIDE.hdg},${GLIDE.v}` : ''}${extra ? '&' + extra : ''}`;

const { browser, context } = await launch({ label: `bird-route ${plan} (05)` });
let failed = false, ff = null, stopCast = null, build = null, env = null;
try {
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${base}/?${query}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  build = await page.evaluate(async () => { try { return await (await fetch('/bird-build.json')).json(); } catch { return null; } });
  env = await page.evaluate(async () => { const a = navigator.gpu ? await navigator.gpu.requestAdapter() : null; return { gpu: a && a.info ? `${a.info.vendor} ${a.info.architecture}` : null, size: [innerWidth, innerHeight], world: new URLSearchParams(location.search).get('world') }; });
  console.log(`   build ${build ? build.id + ' (' + build.made + ')' : 'unknown'} · ${env.gpu}`);
  if (cpu > 1) { const cdp = await context.newCDPSession(page); await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu }); }
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(1200);
  if (process.env.FLY_MIRROR) await page.evaluate(installMirror, { fps: 30 });
  let shots = 0;
  const shot = async (name) => { if (process.env.FLY_MIRROR) await page.evaluate(mirrorFresh); await page.screenshot({ path: `${out}/${String(shots++).padStart(2, '0')}-${name}.jpg`, type: 'jpeg', quality: 86 }); };
  if (film) {
    ff = spawn('ffmpeg', ['-n', '-loglevel', 'error', '-f', 'image2pipe', '-use_wallclock_as_timestamps', '1', '-i', '-', '-vf', 'fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}/route.mp4`], { stdio: ['pipe', 'ignore', 'inherit'] });
    ff.stdin.on('error', () => {});
    stopCast = await screencast(context, page, (jpeg) => { if (ff && ff.stdin.writable) ff.stdin.write(jpeg); }, { maxWidth: 1280, maxHeight: 720, quality: 82 });
  }

  // ---- the game's state as a player could see it, and the bus since last asked
  let lastSeq = 0;
  const t0 = Date.now();
  const read = async () => {
    const st = await page.evaluate((since) => {
      const A = window.__ARCADE, s = A.state(['bird', 'craft', 'mode', 'prompt', 'hud']);
      const ev = A.kernel.bus.recent(64).filter((e) => e.seq > since && (/^bird:|^craft:|^event:/.test(e.type) || e.type === 'glide' || e.type === 'flap' || e.type === 'mode:change'));
      return { bird: s.bird, craft: s.craft, mode: s.mode, prompt: s.prompt, cue: s.hud && s.hud.cue, number: s.hud && s.hud.number, card: s.hud && s.hud.card, ev };
    }, lastSeq);
    for (const e of st.ev) { lastSeq = Math.max(lastSeq, e.seq); events.push({ t: r2(e.t), type: e.type, ...e.data }); }
    return st;
  };
  const seen = (type, pred = () => true) => events.some((e) => e.type === type && pred(e));
  const held = new Set();
  const hold = async (want) => {
    for (const k of [...held]) if (!want.has(k)) { await page.keyboard.up(k); held.delete(k); }
    for (const k of want) if (!held.has(k)) { await page.keyboard.down(k); held.add(k); }
  };
  const tap = async (k, ms = 70) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
  /** the mouse, as the page's stand-in for a locked pointer takes it (counts; right and down positive) */
  const mouse = async (dx, dy, button = false) => page.evaluate(([dx, dy, button]) => { const m = window.__BIRD && window.__BIRD.mouse; if (m) { m.locked = true; m.dx += dx; m.dy += dy; if (button && !m.down[0]) m.hit[0] = true; m.down[0] = !!button; } }, [dx, dy, button]);
  let buttonHeld = false;
  const fly = async (seconds, fn, label = '') => {
    const s0 = Date.now(); let st = await read();
    for (;;) {
      const t = (Date.now() - s0) / 1000;
      const r = (await fn(st, t)) || {};
      if (st.bird) track.push([label, r2((Date.now() - t0) / 1000), st.bird.mode, st.bird.x, st.bird.y, st.bird.z, st.bird.agl, st.bird.airspeed, st.bird.climb, st.bird.psi, st.bird.bank, st.bird.wind, st.bird.rising, (r.keys || []).map((k) => k.replace(/^Key/, '')).join('')]);
      await hold(new Set(r.keys || []));
      if (r.mouse) { await mouse(r.mouse[0], r.mouse[1], !!r.button); buttonHeld = !!r.button; }
      else if (buttonHeld) { await mouse(0, 0, false); buttonHeld = false; } // (a step that asks nothing of the mouse lets its button go)
      if (r.done || t >= seconds) { await hold(new Set()); return { st, t, done: !!r.done }; }
      await page.waitForTimeout(90);
      st = await read();
    }
  };

  let st = await read();
  ok(`chosen (?animal=${who}): the player is the animal at once`, st.mode === 'arcade' && st.bird && st.bird.species === who, st.bird && { mode: st.bird.mode, on: st.bird.on });

  if (plan === 'glide') {
    // ================================================================ the Pteranodon, left alone
    await shot('in-the-air');
    const a0 = st.bird;
    await page.evaluate(() => window.__BIRD.trace && window.__BIRD.trace.start());
    const r = await fly(400, (s) => ({ done: s.bird.mode !== 'air' }), 'glide');
    const T = await page.evaluate(() => { if (!window.__BIRD.trace) return null; window.__BIRD.trace.stop(); return window.__BIRD.trace.take(); });
    if (T) writeFileSync(`${out}/trace.json`, JSON.stringify(T));
    const rows = track.filter((x) => x[0] === 'glide' && x[2] === 'air');
    const first = rows[0], last = rows.at(-1), secs = last[1] - first[1];
    const dist = rows.slice(1).reduce((d, x, i) => d + Math.hypot(x[3] - rows[i][3], x[5] - rows[i][5]), 0);
    // the steady middle of it: from ten seconds in until it is 25 m above the surface
    const mid = rows.filter((x) => x[1] - first[1] > 10 && x[6] > 25);
    const sink = mid.length > 4 ? (mid[0][4] - mid.at(-1)[4]) / (mid.at(-1)[1] - mid[0][1]) : NaN, v = mid.reduce((s, x) => s + x[7], 0) / Math.max(1, mid.length);
    const dm = mid.slice(1).reduce((d, x, i) => d + Math.hypot(x[3] - mid[i][3], x[5] - mid[i][5]), 0);
    ok('left alone from 120 m it glides to the surface without a wingbeat', r.done && !seen('bird:beat'), { seconds: r1(secs), endedOn: r.st.bird.on });
    ok('in the steady part: 10 to 13.5 m/s through the air, sinking under 2 m/s', v > 10 && v < 13.5 && sink > 0 && sink < 2, { airspeed: r2(v), sink: r2(sink), overGround: r2(dm / (mid.at(-1)[1] - mid[0][1])) });
    notes.push({ glide: { from: { x: a0.x, y: a0.y, z: a0.z }, seconds: r1(secs), distanceM: Math.round(dist), heightLostM: r1(first[4] - last[4]), groundRatio: r2(dist / Math.max(first[4] - last[4], 1e-3)), steady: { airspeed: r2(v), sink: r2(sink), seconds: r1(mid.length ? mid.at(-1)[1] - mid[0][1] : 0), ratioOverGround: r2(dm / Math.max(mid.length ? mid[0][4] - mid.at(-1)[4] : 1, 1e-3)) }, wind: r.st.bird.wind } });
    if (T) { const pic = pictureOf(T, 60); ok('gliding, the Pteranodon is in its own picture throughout', pic.outShare < 0.01 && pic.longestOutS < 0.34, pic); }
    await page.waitForTimeout(600); await shot('down');
  } else if (plan === 'pteranodon-mouse') {
    // ================================================================ the Pteranodon by Mouse Aim (from the same start as the glide)
    await page.evaluate(() => window.__BIRD.trace.start());
    const K = 0.0022, camBearing = () => page.evaluate(() => { const c = window.__app.camera.position, b = window.__ARCADE.state(['bird']).bird; return Math.atan2(b.x - c.x, b.z - c.z); });
    let r = await fly(4, () => ({ mouse: [0, 0] }), 'aim-on');
    ok('the pointer locked (the test\'s stand-in): Mouse Aim has it, and with a still hand it glides on as it was', !!r.st.bird.aim && r.st.bird.source === 'mouse' && r.st.bird.mode === 'air', r.st.bird.aim);
    const psi0 = r.st.bird.psi; let bankMax = 0, viewAt = null, hdgAt = null;
    // (a movement of the hand is so many counts over so long, however many times the driver is asked in that time:
    // until 2026-12-20 it was a sixth of the whole at each asking, and on a loaded box with five askings in the time
    // the aim went 75 degrees and three checks failed on the missing fifteen)
    const sweep = (total, secs) => { let sent = 0; return (t) => { const want = total * Math.min(1, t / secs), d = want - sent; sent = want; return d; }; };
    const left = sweep(-(Math.PI / 2) / K, 0.6), down = sweep(0.2 / K, 0.5), back = sweep(-0.2 / K, 0.5);
    // the hand moves the aim 90 degrees to the left in six tenths of a second, then holds still
    r = await fly(16, async (s, t) => {
      bankMax = Math.max(bankMax, Math.abs(s.bird.bank));
      if (t > 1 && viewAt === null) { viewAt = await camBearing(); hdgAt = s.bird.psi; }
      return { mouse: [left(t), 0] };
    }, 'aim-left-90');
    const want = wrap(psi0 + Math.PI / 2);
    ok('the hand moves the aim 90° to the left: a second later the VIEW has gone with it (within 12°) while its HEADING has hardly begun (under 35°)', Math.abs(wrap(viewAt - want)) < 0.21 && Math.abs(wrap(hdgAt - psi0)) < 0.61, { viewOffAimDeg: Math.round(wrap(viewAt - want) * 57.3), headingTurnedDeg: Math.round(wrap(hdgAt - psi0) * 57.3) });
    ok('it banks round to the aim, never past its 35°, and lies on it sixteen seconds on (within 8°)', bankMax <= 0.62 && Math.abs(wrap(r.st.bird.psi - want)) < 0.14 && r.st.bird.mode === 'air', { bankMaxDeg: Math.round(bankMax * 57.3), offDeg: Math.round(wrap(r.st.bird.psi - want) * 57.3) });
    await shot('on-the-aim');
    const v0 = r.st.bird.airspeed;
    r = await fly(7, (s, t) => ({ mouse: [0, down(t)] }), 'aim-down');
    ok('the aim lowered 11°: it dives after it and flies faster', r.st.bird.airspeed > v0 + 1 && !r.st.bird.stalled, { from: v0, to: r.st.bird.airspeed });
    r = await fly(9, (s, t) => ({ mouse: [0, back(t)] }), 'aim-back');
    ok('the aim raised again: it slows again, and is not stalled', r.st.bird.airspeed < v0 + 1.2 && !r.st.bird.stalled, r.st.bird.airspeed);
    const res0 = r.st.bird.reserve, beats0 = events.filter((e) => e.type === 'bird:beat').length;
    r = await fly(3, () => ({ mouse: [0, 0], button: true }), 'button-beats');
    ok('the left button held: it beats its wings (its strength is spent, as by Space)', events.filter((e) => e.type === 'bird:beat').length > beats0 && r.st.bird.reserve < res0, { beats: events.filter((e) => e.type === 'bird:beat').length - beats0, reserve: r.st.bird.reserve });
    const psiL = r.st.bird.psi;
    await page.keyboard.down('KeyC');
    for (let i = 0; i < 8; i++) { await page.evaluate(() => { window.__BIRD.mouse.dx += 90; }); await page.waitForTimeout(70); }
    st = await read();
    ok('C held and the mouse moved: the view looks round it, the aim and the heading stay where they were', !!st.bird.look && st.bird.look.held && Math.abs(st.bird.look.yaw) > 1 && Math.abs(wrap(st.bird.psi - psiL)) < 0.2, { lookDeg: st.bird.look && Math.round(st.bird.look.yaw * 57.3), headingMovedDeg: Math.round(wrap(st.bird.psi - psiL) * 57.3) });
    await shot('free-look');
    await page.keyboard.up('KeyC');
    r = await fly(1.6, () => ({ mouse: [0, 0] }), 'look-returns');
    ok('C let go: the view is back behind it', !r.st.bird.look || Math.abs(r.st.bird.look.yaw) < 0.02, r.st.bird.look);
    await tap('KeyV', 70); await page.waitForTimeout(900); st = await read();
    ok('V: the far view', st.bird.view === 1, st.bird.view);
    await tap('KeyV', 70);
    const T = await page.evaluate(() => { window.__BIRD.trace.stop(); return window.__BIRD.trace.take(); });
    writeFileSync(`${out}/trace.json`, JSON.stringify(T));
    const C = Object.fromEntries(T.columns.map((c, i) => [c, i]));
    ok('what the aim asked of its wings never left −1..1', T.rows.every((x) => Math.abs(x[C.turn]) <= 1 && Math.abs(x[C.pitch]) <= 1));
    const pic = pictureOf(T, 60);
    ok('the Pteranodon is in its own picture throughout (out of it in under one frame in a hundred)', pic.outShare < 0.01 && pic.longestOutS < 0.34, pic);
  } else {
    // ================================================================ the monarch
    const byMouse = plan === 'monarch-mouse';
    const world = await page.evaluate(() => {
      const B = window.__BIRD, c = B.animals.find((a) => a.id === 'butterfly'), L = B.lighthouse ? B.lighthouse() : null;
      const g = (x, z) => window.__app.terrainData.heightAt(x, z);
      return {
        lighthouse: L, home: c.home, rail: (c.perches.extras || []).map((p) => ({ x: p.x, y: p.y, z: p.z, psi: p.psi, k: p.plantIndex })),
        perches: c.perches.all.map((p) => ({ x: p.x, y: p.y, z: p.z, plant: p.plant, plantIndex: p.plantIndex })),
        groundAtHome: g(c.home.x, c.home.z), wind: window.__ARCADE.fleet.ctx.wind, size: window.__app.terrainData.size, footY: c.footY,
        settings: { ...B.settings }, hasMouse: !!B.mouse,
      };
    });
    writeFileSync(`${out}/world.json`, JSON.stringify(world));
    const H = world.home;
    console.log(`   world ${world.size} m · lighthouse ${world.lighthouse ? `${r1(world.lighthouse.x)}, ${r1(world.lighthouse.y)}, ${r1(world.lighthouse.z)} yaw ${r2(world.lighthouse.yaw)}` : 'none'} · home ${r1(H.x)}, ${r1(H.y)}, ${r1(H.z)} on ${H.on} · wind ${r1(world.wind.x)}, ${r1(world.wind.z)}`);
    ok('there is a lighthouse in this world, and the monarch lives on its rail', !!world.lighthouse && H.on === 'lighthouse' && world.rail.length === 8, { on: H.on });
    ok('fresh from being chosen it is at rest on the rail: feet on the rail\'s top, wings closed', st.bird.mode === 'perched' && st.bird.on === 'lighthouse' && Math.abs(st.bird.y - (H.y + world.footY)) < 0.01 && st.craft.wingsOpen < 0.2, { on: st.bird.on, feetAboveRail: r3(st.bird.y - world.footY - H.y) });
    if (byMouse) ok('this build has Mouse Aim, and it is on', world.hasMouse && world.settings.mouseAim !== false, world.settings);
    await page.evaluate(() => window.__BIRD.trace.start());
    await page.waitForTimeout(1500); await shot('at-rest-on-the-rail');
    st = await read();
    ok('left alone on the rail for a second and a half it has not moved (no drop)', st.bird.mode === 'perched' && Math.abs(st.bird.y - (H.y + world.footY)) < 0.01);

    // ---- the flowers it will fly down to: the nearest plant's
    const F = world.perches.map((p) => ({ ...p, d: Math.hypot(p.x - H.x, p.z - H.z) })).sort((a, b) => a.d - b.d)[0];
    ok('there are flowers to fly down to', !!F, F && { plant: F.plant, metres: Math.round(F.d), below: r1(H.y - F.y) });

    // ---- steering to a point: the keys' rule (test/arcade/bird/_keys.ts), or the mouse's
    const aimed = (b, P) => { const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), dy = b.y - P.y, d3 = Math.hypot(d, dy); return d3 < 0.93 || (d < 0.64 && dy > 0 && dy < 1.8) || (d3 < 2.7 && (dx * Math.sin(b.psi) + dz * Math.cos(b.psi)) / Math.max(d3, 1e-3) > 0.866); };
    const goTo = (P, settle) => { const mem = {}; return (s) => {
      const b = s.bird;
      if (b.mode !== 'air') return { done: true };
      const dx = P.x - b.x, dz = P.z - b.z, d = Math.hypot(dx, dz), dy = b.y - P.y;
      const fx = Math.sin(b.psi), fz = Math.cos(b.psi), e = wrap(Math.atan2(dx, dz) - b.psi), toward = d > 1e-3 ? (dx * fx + dz * fz) / d : 1;
      if (settle && aimed(b, P)) return { keys: ['KeyQ'] };
      if (b.agl < 0.12) return byMouse ? { button: true, mouse: [0, -30] } : { keys: ['KeyW', 'Space'] };
      if (!mem.away && d < 2.5 && toward < 0.2) mem.away = true; else if (mem.away && (d > 4.5 || toward > 0.8)) mem.away = false;
      // A breeze it cannot make way against is flown UNDER: among the trees, a couple of metres up, where the canopy
      // keeps most of it off (the first traced flight held the flower's height across the valley, in 5 to 6 m/s of
      // head wind, and took 108 s over 160 m). Within fifteen metres of where it is going it comes up to it.
      const low = !mem.away && d > 15 && b.wind > 2.2;
      mem.low = low;
      // the height wanted: a couple of metres over the ground when keeping low, else the height of where it is going
      const over = low ? b.agl - 2.2 : dy;                       // + = too high
      // (and never into rising ground on the way: under a metre above it and still far off, up)
      const want = b.agl < 0.8 && d > 4 ? 1 : over > (low ? 0.8 : 0.35) ? -1 : over < (low ? -0.7 : -0.15) ? 1 : 0;
      if (byMouse) {
        // the mouse: lay the aim on the point (its bearing; the slope down or up to it, or to the height being kept),
        // most of the way each look, as a hand does. The left button held: wings beating
        const A = s.craft.aim || { yaw: b.psi, pitch: 0 };
        const wantYaw = mem.away ? b.psi : Math.atan2(dx, dz);
        const slope = low || (b.agl < 0.8 && d > 4) ? Math.max(-0.6, Math.min(0.6, -over * 0.25)) : Math.max(-0.9, Math.min(0.9, Math.atan2(-dy + 0.05, Math.max(d, 1.2))));
        const k = 0.0022, ey = wrap(wantYaw - A.yaw), ep = slope - A.pitch;
        return { button: true, mouse: [Math.max(-80, Math.min(80, (-ey * 0.5) / k)), Math.max(-50, Math.min(50, (-ep * 0.5) / k))] };
      }
      // the keys: Space held flies level; W and S only when it is out of the band it is keeping
      const keys = mem.away ? [] : e < -0.15 ? ['KeyD'] : e > 0.15 ? ['KeyA'] : [];
      if (want > 0) keys.push('KeyW'); else if (want < 0) keys.push('KeyS');
      keys.push('Space');
      return { keys };
    }; };

    // ---- one beat, and away
    await tap('Space', 80);
    let r = await fly(3, (s) => ({ done: s.bird.mode === 'air' }), 'lift-off');
    ok('one beat (Space): it lifts off the rail', r.done && seen('bird:takeoff', (e) => e.from === 'lighthouse'), r.st.bird.mode);
    r = await fly(2.2, () => ({}), 'first-moment');
    st = r.st;
    const outM = (st.bird.x - H.x) * Math.sin(H.psi) + (st.bird.z - H.z) * Math.cos(H.psi);
    ok('with nothing more asked it is away: in the air two seconds on, out from the rail, not back on it', st.bird.mode === 'air' && outM > 1 && !seen('bird:land'), { outM: r2(outM), below: r2(H.y - st.bird.y) });
    await shot('away-from-the-lighthouse');

    // ---- down to the flowers; the first approach is flown past on purpose
    let nearest = 1e9, missedAt = null;
    const first = goTo(F, false);
    r = await fly(240, (s) => {
      const b = s.bird, d3 = Math.hypot(F.x - b.x, F.y - b.y, F.z - b.z);
      nearest = Math.min(nearest, d3);
      if (b.mode !== 'air') return { done: true };
      if (d3 < 2.6) { missedAt = { d3: r2(d3) }; return { done: true }; }
      return first(s);
    }, 'to-the-flowers');
    ok('it flies down to the flowers', !!missedAt && r.st.bird.mode === 'air', { seconds: r1(r.t), nearest: r2(nearest), from: Math.round(F.d) });
    await shot('at-the-flowers');
    // past it: straight on, wings working, nothing drawn in
    r = await fly(1.6, () => (byMouse ? { button: true, mouse: [0, 0] } : { keys: ['Space'] }), 'missed-approach');
    const pastD = Math.hypot(F.x - r.st.bird.x, F.z - r.st.bird.z);
    ok('the missed approach: flown at the flower and past it without the wings drawn in, it does not land', r.st.bird.mode === 'air' && !seen('bird:land'), { passedWithin: r2(nearest), nowPast: r2(pastD) });
    r = await fly(90, goTo(F, true), 'round-again');
    r = await fly(4, (s) => ({ done: s.bird.mode === 'perched' }), 'settling');
    const land = events.filter((e) => e.type === 'bird:land').at(-1);
    ok('round again, wings drawn in when the flower is within its aim: it settles on it, feet first', r.done && !!land && land.on === 'flower', land);
    st = await read();
    const sat = world.perches.map((p) => ({ p, d: Math.hypot(p.x - st.bird.x, p.y + world.footY - st.bird.y, p.z - st.bird.z) })).sort((a, b) => a.d - b.d)[0];
    ok('it sits on the plant it flew at', st.bird.on === 'flower' && sat.d < 0.05 && sat.p.plant === F.plant && sat.p.plantIndex === F.plantIndex, { plant: st.bird.plant, off: r2(sat.d) });
    await page.waitForTimeout(500); await shot('on-the-flower');
    r = await fly(2.5, () => ({ keys: ['ShiftLeft'] }), 'basking');
    ok('Shift at rest: wings open to the sun', r.st.craft.wingsOpen > 0.8, r.st.craft.wingsOpen);
    await fly(1.2, () => ({}), 'resting');

    // ---- off again, and home
    const landsBefore = events.filter((e) => e.type === 'bird:land').length;
    await tap('Space', 80);
    r = await fly(3, (s) => ({ done: s.bird.mode === 'air' }), 'relaunch');
    ok('a beat: it flies again', r.done && events.filter((e) => e.type === 'bird:takeoff').length >= 2, r.st.bird.mode);
    r = await fly(1.6, () => (byMouse ? { button: true, mouse: [0, 0] } : { keys: ['Space'] }), 'relaunch-clear');
    ok('  and does not come straight back down on the flower it left', r.st.bird.mode === 'air' && events.filter((e) => e.type === 'bird:land').length === landsBefore);
    const homeP = { x: H.x, y: H.y, z: H.z };
    r = await fly(300, goTo(homeP, true), 'home');
    r = await fly(4, (s) => ({ done: s.bird.mode === 'perched' }), 'settling-home');
    st = await read();
    const onRail = world.rail.map((p) => ({ p, d: Math.hypot(p.x - st.bird.x, p.y + world.footY - st.bird.y, p.z - st.bird.z) })).sort((a, b) => a.d - b.d)[0];
    ok('home: back up to the lighthouse, and it settles on the rail', st.bird.mode === 'perched' && st.bird.on === 'lighthouse' && onRail.d < 0.05, { on: st.bird.on, side: onRail.p.k, off: r2(onRail.d) });
    await page.waitForTimeout(500); await shot('home-on-the-rail');

    // ---- R from the air
    await tap('Space', 80);
    r = await fly(3, (s) => ({ done: s.bird.mode === 'air' }), 'off-for-R');
    r = await fly(2.5, () => (byMouse ? { button: true, mouse: [0, 0] } : { keys: ['Space'] }), 'out-for-R');
    await tap('KeyR', 80); await page.waitForTimeout(400);
    st = await read();
    ok('R from the air: at rest on the rail where it lives (not on a village flower)', st.bird.mode === 'perched' && st.bird.on === 'lighthouse' && Math.hypot(st.bird.x - H.x, st.bird.z - H.z) < 0.01, { on: st.bird.on });
    await shot('after-R');

    // ---- V: the other view. C held: look round, and back (from the rail, then in the air)
    const camOf = () => page.evaluate(() => { const c = window.__app.camera.position, b = window.__ARCADE.state(['bird']).bird; return { d: Math.hypot(c.x - b.x, c.y - b.y, c.z - b.z), view: b.view, look: b.look, bearing: Math.atan2(b.x - c.x, b.z - c.z) }; });
    await page.waitForTimeout(900);
    const v0 = await camOf();
    // (the monarch's view changes as a spring of 0.4 s: 97 % there in 2.2 s)
    await tap('KeyV', 70); await page.waitForTimeout(2200);
    const v1 = await camOf();
    await tap('KeyC', 70); await page.waitForTimeout(500);
    const v1c = await camOf();
    ok('V: the far view (once: one press, one step), and a tap of C changes no view', v0.view === 0 && v1.view === 1 && v1.d > v0.d * 1.5 && v1c.view === 1, { near: r2(v0.d), far: r2(v1.d) });
    await shot('the-far-view');
    await tap('KeyV', 70); await page.waitForTimeout(2200);
    const v2 = await camOf();
    ok('V again: the near view', v2.view === 0 && Math.abs(v2.d - v0.d) < 0.05, { d: r2(v2.d) });
    // free look in the air: off the rail, C held, the mouse moved a quarter turn's worth, let go
    await tap('Space', 80);
    r = await fly(3, (s) => ({ done: s.bird.mode === 'air' }), 'off-for-look');
    r = await fly(1.8, () => ({ keys: ['Space'] }), 'out-for-look');
    const psiBefore = r.st.bird.psi, b0 = await camOf();
    await page.keyboard.down('KeyC');
    for (let i = 0; i < 8; i++) { await page.mouse.move(400 + i * 12, 300); await page.evaluate(() => { const m = window.__BIRD.mouse; m.dx += 90; }); await page.waitForTimeout(60); await hold(new Set(['Space'])); }
    const b1 = await camOf(); st = await read();
    await shot('free-look-held');
    ok('C held and the mouse moved: the view goes round the animal (over 60°) and the animal keeps its heading', !!b1.look && b1.look.held && Math.abs(b1.look.yaw) > 1.05 && Math.abs(wrap(st.bird.psi - psiBefore)) < 0.5, { lookDeg: b1.look && Math.round(b1.look.yaw * 57.3), headingMovedDeg: Math.round(wrap(st.bird.psi - psiBefore) * 57.3) });
    await page.keyboard.up('KeyC');
    r = await fly(1.6, () => ({ keys: ['Space'] }), 'look-returns');
    const b2 = await camOf();
    ok('C let go: the view comes back behind it (under a degree of look left a second and a half later)', !b2.look || (!b2.look.held && Math.abs(b2.look.yaw) < 0.02 && Math.abs(b2.look.pitch) < 0.02), b2.look);
    void b0;
    await tap('KeyR', 80); await page.waitForTimeout(500);

    // ---- what the frames say
    const T = await page.evaluate(() => { window.__BIRD.trace.stop(); return window.__BIRD.trace.take(); });
    writeFileSync(`${out}/trace.json`, JSON.stringify(T));
    const C = Object.fromEntries(T.columns.map((c, i) => [c, i])), rows = T.rows, AIR = T.modes.indexOf('air'), TAKE = T.modes.indexOf('takeoff');
    const inside = await page.evaluate((pts) => pts.map(([x, y, z]) => window.__BIRD.insideTower(x, y, z)), rows.filter((_, i) => i % 3 === 0).flatMap((x) => [[x[C.x], x[C.y], x[C.z]], [x[C.camX], x[C.camY], x[C.camZ]]]));
    // (held AT a wall it is within a hair of it: in the Moanara world, on the way home, it slid along the lantern for a
    // quarter of a second and was "inside" by five thousandths of a millimetre, which a check for exactly nothing failed)
    ok('neither the monarch nor the camera was ever inside the lighthouse\'s walls (by a millimetre or more)', Math.max(...inside) < 0.001, { deepestMm: Math.round(Math.max(...inside) * 1e6) / 1e3, touchedIn: inside.filter((v) => v > 0).length, samples: inside.length });
    // steps of the animal and of the camera from one frame to the next, outside R and outside a settling
    let stepA = 0, stepC = 0, yawC = 0, dtMax = 0, n = 0, fpsDt = 0;
    for (let i = 1; i < rows.length; i++) {
      const a = rows[i - 1], b = rows[i], dt = b[C.dt];
      if (dt <= 0 || dt > 0.25) continue;
      fpsDt += dt; n++; dtMax = Math.max(dtMax, dt);
      const flying = (m) => m === AIR || m === TAKE;
      if (!flying(a[C.mode]) || !flying(b[C.mode])) continue; // (in flight: R, and settling onto a perch, are moves by request)
      // (how much faster it moved between two frames than its own speed over the ground says: a teleport is a move its velocity does not explain)
      stepA = Math.max(stepA, Math.hypot(b[C.x] - a[C.x], b[C.y] - a[C.y], b[C.z] - a[C.z]) / dt - Math.hypot(b[C.vx], b[C.vy], b[C.vz]));
      stepC = Math.max(stepC, Math.hypot(b[C.camX] - a[C.camX], b[C.camY] - a[C.camY], b[C.camZ] - a[C.camZ]) / dt);
      yawC = Math.max(yawC, Math.abs(wrap(b[C.camYaw] - a[C.camYaw])) / dt);
    }
    const pic = pictureOf(T, 58);
    ok('in flight the monarch is in its own picture: out of it in under one frame in a hundred, never for a third of a second (a dive, a climb, a gust)', pic.outShare < 0.01 && pic.longestOutS < 0.34, pic);
    ok('in flight the monarch never moves between two frames by more than its own speed explains (no teleport), and the camera never jumps (under 20 m/s: the wind carries both at up to 12)', stepA < 2.5 && stepC < 20, { beyondItsSpeed: r2(stepA), cameraMax: r1(stepC), cameraTurnMax: r1(yawC), fps: r1(n / fpsDt), slowestFrameMs: Math.round(dtMax * 1000) });
    const air = rows.filter((x) => x[C.mode] === AIR), aimOn = air.filter((x) => x[C.aimOn] === 1).length / Math.max(1, air.length);
    if (byMouse) ok('Mouse Aim steered it: the aim was on for nearly all of its time in the air, and what it asked of the wings never left −1..1', aimOn > 0.9 && air.every((x) => Math.abs(x[C.turn]) <= 1 && Math.abs(x[C.pitch]) <= 1), { aimOn: r2(aimOn) });
    else ok('by keys alone: the aim never steered', aimOn === 0);
    notes.push({ frames: rows.length, fps: r1(n / fpsDt), settings: world.settings, flowers: { plant: F.plant, metres: Math.round(F.d), below: r1(H.y - F.y) }, aimOn: r2(aimOn) });
    ok('in all of it nothing was asked of the player: no event, no card, no cue, no number', !events.some((e) => /^event:|^craft:refuse/.test(e.type)) && !(st.cue && st.cue.text) && !(st.number && Object.keys(st.number).length));
  }

  await tap('Backspace', 80); await page.waitForTimeout(700);
  st = await read();
  ok('Backspace: the player is the dolphin again', st.mode === 'dolphin' && !st.bird, st.mode);
  ok('no page error', errors.length === 0, errors.slice(0, 3));
} catch (e) {
  failed = true; console.log('STOPPED:', String(e && e.stack ? e.stack : e).slice(0, 700));
} finally {
  if (stopCast) await stopCast().catch(() => {});
  if (ff) { ff.stdin.end(); await new Promise((res) => ff.on('close', res)); }
  await browser.close().catch(() => {});
}
const bad = checks.filter((c) => !c.ok);
const verdict = failed ? 'STOPPED by an error' : bad.length ? `FAIL: ${bad.map((c) => c.name).join('; ')}` : `PASS: ${checks.length} checks`;
writeFileSync(`${out}/result.json`, JSON.stringify({ plan, query, build, env, cpu, verdict, checks, notes }, null, 1));
writeFileSync(`${out}/events.json`, JSON.stringify(events));
writeFileSync(`${out}/track.json`, JSON.stringify({ columns: ['phase', 't', 'mode', 'x', 'y', 'z', 'agl', 'airspeed', 'climb', 'psi', 'bank', 'wind', 'rising', 'keys'], rows: track }));
console.log(`\n${verdict}\n${out}`);
process.exit(failed || bad.length ? 1 : 0);
