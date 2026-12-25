// bird-bay.mjs — the monarch in the FINISHED BAY (05 Bird merged with 08 Bay), in a real page, in a mood of the day:
// off the lighthouse's rail, down to a flower of 08's headland, settled on it, off again, home to the rail. One
// continuous flight by ordinary controls: no R, no warp, no debug movement (the driver has no way to ask for one: it
// sends key presses and, for Mouse Aim, mouse counts through the page's stand-in for a locked pointer, and nothing else).
//
//   node tools/playtest/policies/bird-bay.mjs <plan> <out dir> [url] [--mood=<m>] [--flower=nearest|lee|auto] [--film] [--flags=<query>]
//
//   plan  route        by KEYS (A D W S Space Q): the player of bird-bay-player.mjs, which also flies
//                      apps/tidewater-dolphin/test/arcade/bird/bay.ts with no page
//         route-mouse  the same route by MOUSE AIM (the aim laid on a bearing and a slope; the left button the wings)
//         perches      08's flowering plants as perches: every one of them registered; the headland's flowers switched
//                      off (what the Play tab's switch calls) and on again, the perches and the plants' shelter following;
//                      a monarch at rest on a flower that is switched off lifts off it
//         leave-line   what the fleet's line says: nothing from lift-off on; Enter in the air, and for a few seconds it
//                      says why it cannot be left there; Backspace leaves from the air
//   mood  noon | haze | evening | overcast | moonlit   (08's ?bayMood; default: whatever the build's day gives)
//   --choose          the monarch is chosen through the game itself: the page opens as the dolphin (no ?animal), which
//                     swims by keys to the monarch's place off the float's west end and takes it with Enter
//   --knows=screen    (route, by keys) the NEWCOMER of bird-bay-player.mjs: it knows the keys and what the picture and
//                     the read-out show, nothing of the wind's direction or where shelter is
//   --clock=<YYYY-MM-DDTHH:MM>   the browser's own clock (the player's: 02's calendar gives a moonlit night only to a
//                     player who comes after dusk on a moon night, and ?date= starts the game's clock at noon)
//
// It writes result.json (checks and measurements), events.json (the bus), trace.json (every frame), track.json (what
// the player saw and did at each look), world.json (the lighthouse, the perches, the wind, the day), stills, and with
// --film route.mp4 (piped to ffmpeg as it is taken: no frames are written, nothing is deleted). It refuses to write
// into a folder that already has a result. Takes a play slot like every game run.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { launch, screencast } from '../lib/browser.mjs';
import { installMirror, mirrorFresh } from './fly-mirror.mjs';
import { bayPlayer } from './bird-bay-player.mjs';

const args = process.argv.slice(2), opt = (n, d = null) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const pos = args.filter((a) => !a.startsWith('--'));
const plan = pos[0] ?? 'route';
const out = pos[1] ?? `.local/bird-bay-${plan}`;
const base = pos[2] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5405';
const film = args.includes('--film'), extra = opt('flags', ''), mood = opt('mood', ''), flower = opt('flower', 'nearest');
const choose = args.includes('--choose'), knows = opt('knows', 'route'), clockAt = opt('clock', '');
if (!['route', 'route-mouse', 'perches', 'leave-line'].includes(plan)) { console.error(`no such plan: ${plan}`); process.exit(2); }
if (existsSync(`${out}/result.json`)) { console.error(`${out} already holds a result: not written over`); process.exit(2); }
mkdirSync(out, { recursive: true });

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100, r3 = (x) => Math.round(x * 1000) / 1000;
const checks = [], events = [], track = [], notes = {}, pressed = new Set();
const ok = (name, cond, detail = null) => { checks.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`); return !!cond; };
const quant = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };

/** where the animal was in its own picture, frame by frame, while flying (bird-route.mjs's measure) */
function pictureOf(T, fovDeg) {
  const C = Object.fromEntries(T.columns.map((c, i) => [c, i])), AIR = T.modes.indexOf('air'), TAKE = T.modes.indexOf('takeoff');
  const tv = Math.tan(fovDeg * Math.PI / 360), th = tv * 16 / 9, ys = [];
  let n = 0, outN = 0, cur = 0, longest = 0, across = 0;
  for (const r of T.rows) {
    if (r[C.mode] !== AIR && r[C.mode] !== TAKE) { cur = 0; continue; }
    const fx = r[C.lookX] - r[C.camX], fy = r[C.lookY] - r[C.camY], fz = r[C.lookZ] - r[C.camZ], L = Math.hypot(fx, fy, fz), H = Math.hypot(fx, fz);
    if (!(L > 1e-6) || !(H > 1e-6)) continue;
    const px = r[C.x] - r[C.camX], py = r[C.drawY] - r[C.camY], pz = r[C.z] - r[C.camZ];
    const depth = (px * fx + py * fy + pz * fz) / L, up = (py * H - (px * fx + pz * fz) / H * fy) / L, right = (px * -fz + pz * fx) / H;
    const yn = depth > 1e-4 ? up / (depth * tv) : 9, xn = depth > 1e-4 ? right / (depth * th) : 9;
    n++; ys.push(yn); across = Math.max(across, Math.abs(xn));
    if (Math.abs(yn) > 1 || Math.abs(xn) > 1) { outN++; cur += r[C.dt]; longest = Math.max(longest, cur); } else cur = 0;
  }
  return { frames: n, outShare: n ? r3(outN / n) : 0, longestOutS: r2(longest), low: r2(quant(ys, 0.02) ?? 0), middle: r2(quant(ys, 0.5) ?? 0), high: r2(quant(ys, 0.98) ?? 0), furthestAcross: r2(across) };
}

const query = `noAudio&noCamera&noSave&birdDebug${choose ? '' : '&animal=butterfly'}${mood ? `&bayMood=${mood}` : ''}${extra ? '&' + extra : ''}`;
const { browser, context } = await launch({ label: `bird-bay ${plan}${mood ? ' ' + mood : ''} (05)` });
let failed = false, ff = null, stopCast = null, build = null, env = null;
try {
  // (the player's own clock, when asked: only what `new Date()` and Date.now() give; frame times are left alone)
  if (clockAt) {
    const target = new Date(clockAt).getTime();
    if (Number.isNaN(target)) throw new Error(`--clock=${clockAt} is not a date and time`);
    await context.addInitScript((to) => { const Real = Date, off = to - Real.now(); class Shifted extends Real { constructor(...a) { if (a.length === 0) super(Real.now() + off); else super(...a); } static now() { return Real.now() + off; } } window.Date = Shifted; }, target);
  }
  const page = await context.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  await page.goto(`${base}/?${query}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  build = await page.evaluate(async () => { try { return await (await fetch('/bird-build.json')).json(); } catch { return null; } });
  env = await page.evaluate(async () => { const a = navigator.gpu ? await navigator.gpu.requestAdapter() : null; return { gpu: a && a.info ? `${a.info.vendor} ${a.info.architecture}` : null, size: [innerWidth, innerHeight] }; });
  console.log(`   build ${build ? build.id + ' (' + build.made + ')' : 'unknown'} · ${env.gpu} · ?${query}`);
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
  const t0 = Date.now(), now = () => (Date.now() - t0) / 1000;
  const read = async () => {
    const st = await page.evaluate((since) => {
      const A = window.__ARCADE, s = A.state(['bird', 'craft', 'mode', 'hud', 'prompt']);
      const ev = A.kernel.bus.recent(64).filter((e) => e.seq > since && (/^bird:|^craft:|^event:/.test(e.type) || e.type === 'mode:change'));
      return { bird: s.bird, craft: s.craft, mode: s.mode, prompt: s.prompt || null, cue: s.hud && s.hud.cue, number: s.hud && s.hud.number, ev };
    }, lastSeq);
    for (const e of st.ev) { lastSeq = Math.max(lastSeq, e.seq); events.push({ t: r2(e.t), at: r2(now()), type: e.type, ...e.data }); }
    return st;
  };
  const held = new Set();
  const down = async (k) => { if (!held.has(k)) { await page.keyboard.down(k); held.add(k); pressed.add(k); } };
  const up = async (k) => { if (held.has(k)) { await page.keyboard.up(k); held.delete(k); } };
  const mouse = async (dx, dy, button) => page.evaluate(([dx, dy, button]) => { const m = window.__BIRD && window.__BIRD.mouse; if (m) { m.locked = true; m.dx += dx; m.dy += dy; if (button && !m.down[0]) m.hit[0] = true; m.down[0] = !!button; } }, [dx, dy, button]);

  // ---- the world as this build has it
  const worldOf = () => page.evaluate(() => {
    const B = window.__BIRD, A = window.__ARCADE, app = window.__app, c = B.animals.find((a) => a.id === 'butterfly'), L = B.lighthouse ? B.lighthouse() : null;
    const fl = app.additions && app.additions.flowers ? app.additions.flowers() : null;
    const P = (a) => (a || []).map((p) => ({ x: p.x, y: p.y, z: p.z }));
    const bay = A.state(['bay']).bay || null;
    return {
      lighthouse: L, home: c.home, footY: c.footY, size: app.terrainData.size,
      rail: (c.perches.extras || []).map((p) => ({ x: p.x, y: p.y, z: p.z, psi: p.psi, k: p.plantIndex })),
      perches: c.perches.all.map((p) => ({ x: p.x, y: p.y, z: p.z, plant: p.plant, plantIndex: p.plantIndex })),
      plantsCounted: c.plants ? c.plants.count : null,
      bayFlowers: fl ? { heliconias: P(fl.heliconias), strelitzias: P(fl.strelitzias) } : null,
      ownFlowers: { heliconias: (app.vegetation.records.heliconias || []).filter((r) => !r.bay).length, strelitzias: (app.vegetation.records.strelitzias || []).filter((r) => !r.bay).length },
      wind: { x: A.fleet.ctx.wind.x, z: A.fleet.ctx.wind.z }, bay,
      house: B.house && L ? { corners: B.house(0), top: L.y + 8.5 * (L.s || 1) } : null,
      settings: { ...B.settings }, hasMouse: !!B.mouse,
    };
  });
  // ---- chosen through the game itself (--choose): the dolphin, by keys, to the monarch's place by the float; Enter
  if (choose) {
    const dol = () => page.evaluate(() => { const d = window.__TIDEWATER_DOLPHIN.state(), A = window.__ARCADE, q = A.state(['near', 'prompt', 'mode', 'birds']); const me = (q.birds || []).find((b) => b.id === 'butterfly'); return { x: d.x, y: d.y, z: d.z, yaw: d.yaw, speed: d.speed, near: q.near || null, prompt: q.prompt || null, mode: q.mode, spot: me ? me.choose : null, steer: typeof A.steerSign === 'number' ? A.steerSign : 1 }; });
    let d = await dol(); const tC = now(), offers = [], swim = []; let offered = null, kickT = 0, swimT = -9;
    ok('the game opens as the dolphin (no ?animal in the address): the monarch is still to be chosen', d.mode !== 'arcade' && !!d.spot, { mode: d.mode, place: d.spot, metresOff: d.spot ? Math.round(Math.hypot(d.spot.x - d.x, d.spot.z - d.z)) : null });
    await shot('as-the-dolphin');
    while (d.spot && now() - tC < 150) {
      d = await dol();
      const nearId = d.near && typeof d.near === 'object' ? d.near.id : d.near;
      if (nearId && offers.at(-1) !== nearId) offers.push(nearId);
      if (nearId === 'butterfly' && d.prompt && /Enter/.test(d.prompt.text || '')) { offered = { seconds: r1(now() - tC), text: d.prompt.text }; break; }
      const dist = Math.hypot(d.spot.x - d.x, d.spot.z - d.z), e = wrap(Math.atan2(d.spot.x - d.x, d.spot.z - d.z) - d.yaw);
      const want = new Set();
      // (the game turns the dolphin in SCREEN terms, `steerSign` -1: D is right on the screen, which LOWERS the swim's
      // heading. The first flight of this, 2026-12-22, took D for "heading up" and swam out to sea for 150 s)
      const turn = e * d.steer;
      if (turn > 0.12) want.add('KeyD'); else if (turn < -0.12) want.add('KeyA');
      if (now() - swimT >= 1) { swimT = now(); swim.push([r1(now() - tC), r1(d.x), r1(d.z), r1(dist), r2(e), r1(d.speed)]); }
      if (-d.y > 1.2) want.add('KeyS');                                    // (near the surface: S climbs)
      if (dist > 9 || d.speed < 0.6) want.add('Space');                      // (swim; from nine metres off it glides in)
      for (const k of [...held]) if (!want.has(k)) await up(k);
      for (const k of want) await down(k);
      // (a build whose swimming is by kicks: Shift, one and a half a second, when Space alone is not moving it)
      if (d.speed < 0.3 && dist > 4 && now() - tC > 4 && now() - kickT > 0.65) { kickT = now(); await page.keyboard.down('ShiftLeft'); await page.waitForTimeout(60); await page.keyboard.up('ShiftLeft'); pressed.add('ShiftLeft'); }
      await page.waitForTimeout(100);
    }
    for (const k of [...held]) await up(k);
    ok('swum to its place off the float\'s west end, the game offers it ("… · Enter")', !!offered, offered ?? { offers, seconds: r1(now() - tC) });
    await shot('offered-the-butterfly');
    await page.keyboard.down('Enter'); await page.waitForTimeout(80); await page.keyboard.up('Enter');
    for (let i = 0; i < 40; i++) { const q = await page.evaluate(() => window.__ARCADE.state(['mode']).mode); if (q === 'arcade') break; await page.waitForTimeout(100); }
    await page.waitForTimeout(900);
    notes.chosen = { by: 'the dolphin swum to its place and Enter', offered, offersSeen: offers, swimKeys: [...pressed].map((k) => k.replace(/^Key/, '')).join(' '), steerSign: d.steer, swim: { columns: ['t', 'x', 'z', 'metresOff', 'headingError', 'speed'], rows: swim } };
    pressed.clear();                                                         // (the dolphin's keys are not the monarch's)
  }
  let world = await worldOf();
  const H = world.home;
  if (!world.lighthouse || !world.rail.length) throw new Error('this build has no lighthouse with a rail: not the bay');
  const AX = { x: world.rail.reduce((s, p) => s + p.x, 0) / world.rail.length, z: world.rail.reduce((s, p) => s + p.z, 0) / world.rail.length };
  // the ground round the headland, a metre apart (what the player sees of it), read once
  const G = { x0: Math.floor(AX.x) - 90, z0: Math.floor(AX.z) - 90, n: 181 };
  G.h = await page.evaluate(([x0, z0, n]) => { const t = window.__app.terrainData, a = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a.push(Math.round(t.heightAt(x0 + i, z0 + j) * 100) / 100); return a; }, [G.x0, G.z0, G.n]);
  const ground = (x, z) => {
    const fx = Math.max(0, Math.min(G.n - 1.001, x - G.x0)), fz = Math.max(0, Math.min(G.n - 1.001, z - G.z0)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, at = (a, b) => G.h[b * G.n + a];
    return at(i, j) * (1 - u) * (1 - v) + at(i + 1, j) * u * (1 - v) + at(i, j + 1) * (1 - u) * v + at(i + 1, j + 1) * u * v;
  };
  writeFileSync(`${out}/world.json`, JSON.stringify({ ...world, axis: AX }));
  const W10 = Math.hypot(world.wind.x, world.wind.z);
  console.log(`   lighthouse ${r1(world.lighthouse.x)}, ${r1(world.lighthouse.y)}, ${r1(world.lighthouse.z)} · home ${r1(H.x)}, ${r1(H.y)}, ${r1(H.z)} on ${H.on} · wind ${r2(world.wind.x)}, ${r2(world.wind.z)} (${r1(W10)} m/s) · day ${JSON.stringify(world.bay && { mood: world.bay.mood, hour: world.bay.hour, sky: world.bay.sky, night: world.bay.night })}`);
  notes.day = world.bay; notes.wind10m = { x: r2(world.wind.x), z: r2(world.wind.z), speed: r2(W10) };

  let st = await read();
  ok(choose ? 'Enter: the player is the monarch, at rest on the lighthouse\'s rail where it lives, wings closed' : 'chosen (?animal=butterfly): the player is the monarch at once, at rest on the lighthouse\'s rail, wings closed', st.mode === 'arcade' && st.bird && st.bird.species === 'butterfly' && st.bird.mode === 'perched' && st.bird.on === 'lighthouse' && Math.abs(st.bird.y - (H.y + world.footY)) < 0.01 && st.craft.wingsOpen < 0.2, st.bird && { mode: st.bird.mode, on: st.bird.on });
  if (mood) ok(`the day is the one asked for (?bayMood=${mood})`, !!world.bay && world.bay.mood === mood, world.bay && { mood: world.bay.mood, hour: world.bay.hour });

  // ---- 08's flowering plants as perches: every plant the scenery has now is one the monarch can settle on
  const registered = (w) => {
    const plants = w.bayFlowers ? [...w.bayFlowers.heliconias.map((p) => ({ ...p, kind: 'heliconia' })), ...w.bayFlowers.strelitzias.map((p) => ({ ...p, kind: 'strelitzia' }))] : [];
    const missing = plants.filter((p) => !w.perches.some((q) => Math.hypot(q.x - p.x, q.z - p.z) < 1.6 && q.y > p.y - 0.2 && q.y < p.y + 4));
    return { plants: plants.length, withAPerch: plants.length - missing.length, missing: missing.map((p) => [r1(p.x), r1(p.z), p.kind]), perches: w.perches.length, ownPlants: w.ownFlowers.heliconias + w.ownFlowers.strelitzias };
  };
  // (the scenery's flowers come into the page a moment after the game starts; the monarch looks again every two seconds)
  let reg = registered(world);
  for (let i = 0; i < 16 && !(reg.plants > 0 && reg.withAPerch === reg.plants); i++) { await page.waitForTimeout(500); world = await worldOf(); reg = registered(world); }
  writeFileSync(`${out}/world.json`, JSON.stringify({ ...world, axis: AX }));
  const bayPlants = world.bayFlowers ? [...world.bayFlowers.heliconias, ...world.bayFlowers.strelitzias] : [];
  const ownPerches = world.perches.filter((q) => !bayPlants.some((p) => Math.hypot(q.x - p.x, q.z - p.z) < 1.6)).length;
  ok('08\'s headland flowers are in this build, and every one of them has a perch the monarch can settle on', reg.plants > 0 && reg.withAPerch === reg.plants, { ...reg, perchesOnTidewatersOwnPlants: ownPerches });
  notes.perches = reg;
  const nearRail = world.perches.map((p) => ({ ...p, d: Math.hypot(p.x - H.x, p.z - H.z) })).sort((a, b) => a.d - b.d)[0];
  ok('there are flowers near the lighthouse: the nearest perch is within 30 m of the rail', !!nearRail && nearRail.d < 30, nearRail && { metres: r1(nearRail.d), below: r1(H.y - nearRail.y), plant: nearRail.plant });

  await page.evaluate(() => window.__BIRD.trace.start());
  await page.waitForTimeout(1500); await shot('at-rest-on-the-rail');
  st = await read();
  ok('left alone on the rail for a second and a half it has not moved (no drop, no drift)', st.bird.mode === 'perched' && Math.abs(st.bird.y - (H.y + world.footY)) < 0.01 && Math.hypot(st.bird.x - H.x, st.bird.z - H.z) < 0.01, { windAtTheRail: st.bird.wind, shelter: st.bird.shelter });
  notes.atTheRail = { wind: st.bird.wind, shelter: st.bird.shelter, sun: st.bird.sun, rising: st.bird.rising };

  // ---- one flight by the player: every look, what it saw and what it did
  const byMouse = plan === 'route-mouse';
  if (byMouse) ok('this build has Mouse Aim, and it is on', world.hasMouse && world.settings.mouseAim !== false, world.settings);
  // (what a player has: where it is and how it heads, and what the read-out's rows say: the Breeze figure, "(sheltered)",
  // "stronger than you", and the Flower or Rail row when something is within reach. Butterfly.ts readout())
  const seenOf = (s) => { const b = s.bird, fl = s.craft && s.craft.flower, sheltered = b.shelter > 0.3; return { x: b.x, y: b.y, z: b.z, psi: b.psi, vx: b.vx, vz: b.vz, vy: b.vy, agl: b.agl, airspeed: b.mode === 'air' ? b.airspeed : 0, mode: b.mode, on: b.on, aim: b.aim || null, breeze: b.wind, sheltered, strong: !sheltered && b.wind > 4.6, reach: b.mode === 'air' && fl && fl.aim ? (/rail/.test(fl.plant || '') ? 'rail' : 'flower') : null }; };
  const said = [];   // every change of the fleet's line, with what the monarch was doing
  const hear = (s, t) => { const text = s.prompt && s.prompt.text ? s.prompt.text : ''; if (!said.length || said.at(-1).text !== text) said.push({ t: r2(t), mode: s.bird ? s.bird.mode : null, text }); };
  /** fly the player until it says it is done (or `until` says so), a look about ten times a second */
  const flyPlayer = async (player, seconds, until = null, shotsAt = {}) => {
    const s0 = now(); let last = null, buttonHeld = false; const took = new Set();
    for (;;) {
      st = await read();
      const t = now(), b = seenOf(st), a = player.step(b, t);
      hear(st, t);
      track.push([a.phase, r2(t), b.mode, b.x, b.y, b.z, b.agl, st.bird.airspeed, st.bird.groundspeed, b.vy, b.psi, st.bird.pitch, st.bird.bank, st.bird.wind, st.bird.rising, st.bird.shelter, st.bird.open, st.bird.beating ? 1 : 0, [...a.keys, a.turn ? a.turn.key : '', a.nose ? a.nose.key : ''].map((k) => k.replace(/^Key/, '')).join(''), a.button ? 1 : 0]);
      if (shotsAt[a.phase] && !took.has(a.phase)) { took.add(a.phase); await shot(shotsAt[a.phase]); }
      last = a;
      const stop = a.done || (until && until(st, a)) || t - s0 > seconds;
      // the keys held until the next look; a turn or a nose key for only as long as the player said (a tap)
      const want = new Set(stop ? [] : a.keys), taps = [];
      if (!stop && a.turn) { want.add(a.turn.key); taps.push(a.turn); }
      if (!stop && a.nose) { want.add(a.nose.key); taps.push(a.nose); }
      for (const k of [...held]) if (!want.has(k)) await up(k);
      for (const k of want) await down(k);
      if (byMouse) { if (!stop && (a.mouse || a.button)) { await mouse(a.mouse ? a.mouse[0] : 0, a.mouse ? a.mouse[1] : 0, a.button); buttonHeld = a.button; } else if (buttonHeld) { await mouse(0, 0, false); buttonHeld = false; } }
      if (stop) return { a: last, t: t - s0, timedOut: !a.done && !(until && until(st, a)) };
      // (a look lasts about a tenth of a second; within it, each tapped key is let go when its time is up)
      let spent = 0;
      for (const tap of taps.sort((p, q) => p.for - q.for)) { const ms = Math.min(90, Math.round(tap.for * 1000)); if (ms < 90) { if (ms > spent) { await page.waitForTimeout(ms - spent); spent = ms; } await up(tap.key); } }
      if (spent < 90) await page.waitForTimeout(90 - spent);
    }
  };
  const playerWorld = { home: H, rail: world.rail, axis: AX, flowers: world.perches, wind: world.wind, ground, house: world.house };

  if (plan === 'route' || plan === 'route-mouse') {
    const player = bayPlayer(playerWorld, { mouse: byMouse, flower, knows: byMouse ? 'route' : knows, sensitivity: world.settings.aimSensitivity ?? 1 });
    const F = player.F;
    console.log(`   flying at the ${player.which} flower: ${F.plant} ${F.plantIndex}, ${r1(Math.hypot(F.x - H.x, F.z - H.z))} m from the rail, ${r1(H.y - F.y)} m below it; home to the rail's side ${player.railAt.k}`);
    const r = await flyPlayer(player, 480, null, { down: 'away-from-the-lighthouse', 'on-flower': 'on-the-flower', 'to-lee': 'off-again', seek: 'off-again', up: 'under-the-rail', climb: 'under-the-rail' });
    await page.waitForTimeout(600); await shot('home-on-the-rail');
    st = await read();
    const m = player.marks;
    const takeoffs = events.filter((e) => e.type === 'bird:takeoff'), lands = events.filter((e) => e.type === 'bird:land');
    ok('one beat (Space): it lifts off the rail', takeoffs.length >= 1 && takeoffs[0].from === 'lighthouse', takeoffs[0] || null);
    const firstLand = lands[0] || null;
    ok('it flies down to a flower of the headland and settles on it', !!m.landed && !!firstLand && firstLand.on === 'flower', { seconds: m.landed ? r1(m.landed.t - m.lift) : null, landedOffTheOneAimedAtM: m.landed ? m.landed.off : null });
    ok('  on the plant it flew at (or the one beside it, within 2.5 m)', !!m.landed && m.landed.off < 2.5, m.landed || null);
    ok('  without settling anywhere it did not mean to on the way', !Object.keys(m).some((k) => k.startsWith('stray') && m[k].phase !== 'to-lee' && m[k].phase !== 'up'), Object.fromEntries(Object.entries(m).filter(([k]) => k.startsWith('stray'))));
    ok('a beat: it flies again from the flower', m.lift2 !== undefined && takeoffs.length >= 2, { takeoffs: takeoffs.length });
    ok('home: back up to the lighthouse, and it settles on the rail', r.a.done && !r.a.fail && st.bird.mode === 'perched' && st.bird.on === 'lighthouse', { fail: r.a.fail || null, on: st.bird.on, seconds: m.home && m.lift2 !== undefined ? r1(m.home.t - m.lift2) : null, roundsOfTheTower: player.rounds });
    const onRail = world.rail.map((p) => ({ p, d: Math.hypot(p.x - st.bird.x, p.y + world.footY - st.bird.y, p.z - st.bird.z) })).sort((a, b) => a.d - b.d)[0];
    ok('  with its feet on the rail\'s top', onRail.d < 0.05, { side: onRail.p.k, off: r2(onRail.d) });
    ok('only ordinary controls were used: A D W S Space Q' + (byMouse ? ' and the mouse' : '') + ' (no R, nothing else)', [...pressed].every((k) => ['KeyA', 'KeyD', 'KeyW', 'KeyS', 'Space', 'KeyQ'].includes(k)), [...pressed].map((k) => k.replace(/^Key/, '')).join(' '));
    // what was on the fleet's line along the way, from lift-off to settling: only the animal's own line (how to settle
    // on what is within its aim, the wind, the slack air: butterfly/guide.ts, from 2026-12-25); nothing of the fleet's
    // and nothing asked. (Until that day the animal said nothing in flight, and this check held that the line was empty)
    const OWN = /^(?:\S+ to settle on |Arms down to settle on |Wind from |Headwind|Slack air here: )/;
    const inAir = said.filter((q) => (q.mode === 'air' || q.mode === 'takeoff') && q.text), notOwn = inAir.filter((q) => !OWN.test(q.text));
    ok('from lift-off to settling the only line on the screen is the animal\'s own (how to settle, the wind, slack air): the fleet says nothing that was not asked for', notOwn.length === 0, { notItsOwn: notOwn.slice(0, 4), itsOwn: [...new Set(inAir.filter((q) => OWN.test(q.text)).map((q) => q.text))] });
    notes.said = said;

    // ---- what the looks say: where it went, what it flew in
    const air = track.filter((x) => x[2] === 'air');
    const far = Math.max(...air.map((x) => Math.hypot(x[3] - AX.x, x[5] - AX.z))), top = Math.max(...air.map((x) => x[4] - H.y));
    const limit = player.which === 'lee' ? 90 : 60;
    ok(`it was never carried away: within ${limit} m of the tower and under 8 m above the rail throughout`, far < limit && top < 8, { furthestFromTheTowerM: r1(far), highestOverTheRailM: r1(top) });
    const legs = {};
    for (const [name, phases] of Object.entries({ down: ['lift', 'down'], toTheFlower: ['flower'], home: ['lift2', 'to-lee', 'seek', 'orbit', 'best'], upTheTower: ['up', 'climb'] })) {
      const rows = air.filter((x) => phases.includes(x[0]));
      if (!rows.length) continue;
      let secs = 0; for (let i = 1; i < air.length; i++) if (phases.includes(air[i][0]) && phases.includes(air[i - 1][0])) secs += air[i][1] - air[i - 1][1];
      legs[name] = { seconds: r1(secs), windAtIt: { middle: r1(quant(rows.map((x) => x[13]), 0.5)), most: r1(Math.max(...rows.map((x) => x[13]))) }, airspeed: { middle: r1(quant(rows.map((x) => x[7]), 0.5)), most: r1(Math.max(...rows.map((x) => x[7]))) }, overTheGround: { middle: r1(quant(rows.map((x) => x[8]), 0.5)) }, heightOverGround: { middle: r1(quant(rows.map((x) => x[6]), 0.5)), most: r1(Math.max(...rows.map((x) => x[6]))) }, risingAir: { middle: r2(quant(rows.map((x) => x[14]), 0.5)), most: r2(Math.max(...rows.map((x) => x[14]))) }, sheltered: r2(quant(rows.map((x) => x[15]), 0.5)) };
    }
    notes.route = { player: byMouse ? 'the route by Mouse Aim' : knows === 'screen' ? 'a newcomer: the keys, the picture and the read-out only' : 'the route by keys', flownAt: player.which, flower: { plant: F.plant, plantIndex: F.plantIndex, x: r1(F.x), y: r1(F.y), z: r1(F.z), fromTheRailM: r1(Math.hypot(F.x - H.x, F.z - H.z)), belowTheRailM: r1(H.y - F.y) }, toTheFlowerS: m.landed ? r1(m.landed.t - m.lift) : null, homeS: m.home && m.lift2 !== undefined ? r1(m.home.t - m.lift2) : null, homeSide: onRail.p.k, furthestFromTheTowerM: r1(far), highestOverTheRailM: r1(top), roundsOfTheTower: player.rounds, strays: player.strays, marks: m, legs };
  } else if (plan === 'leave-line') {
    // ================================================================ what the fleet's line says
    const line = async () => { st = await read(); hear(st, now()); return { text: st.prompt && st.prompt.text ? st.prompt.text : '', mode: st.bird ? st.bird.mode : null, off: st.bird ? r2(Math.hypot(st.bird.x - H.x, st.bird.z - H.z)) : null }; };
    const rest = await line();
    ok('at rest on the rail the line says how to begin and how to leave', /fly/i.test(rest.text) && /Enter/.test(rest.text), rest);
    await down('Space'); await page.waitForTimeout(80); await up('Space');
    const aloft = [];
    for (let i = 0; i < 7; i++) { await page.waitForTimeout(100); aloft.push(await line()); }
    ok('one beat: it is in the air, and for the first seven tenths of a second the line says nothing', aloft.at(-1).mode === 'air' && aloft.every((q) => (q.mode !== 'air' && q.mode !== 'takeoff') || !q.text), aloft.filter((q) => q.text).slice(0, 3));
    await shot('just-off-the-rail');
    await page.keyboard.down('Enter'); await page.waitForTimeout(80); await page.keyboard.up('Enter');
    const asked = [];
    for (let i = 0; i < 5; i++) { await page.waitForTimeout(100); asked.push(await line()); }
    ok('Enter in the air, still within reach of home: now the line says why it cannot be left here, and how it can', asked.some((q) => /settle first/i.test(q.text) && /Backspace/.test(q.text)), asked.slice(-1)[0]);
    await shot('asked-to-leave-in-the-air');
    await down('Space');
    const later = [];
    for (let i = 0; i < 12; i++) { await page.waitForTimeout(500); later.push(await line()); }
    await up('Space');
    ok('five seconds on the line is empty again', later.at(-1).mode === 'air' && !later.at(-1).text && !later.slice(-3).some((q) => q.text), { last: later.at(-1), saidForS: r1(later.filter((q) => q.text).length * 0.5) });
    await page.keyboard.down('Backspace'); await page.waitForTimeout(80); await page.keyboard.up('Backspace'); await page.waitForTimeout(800);
    const gone = await page.evaluate(() => window.__ARCADE.state(['mode']).mode);
    ok('Backspace: left from the air (the player is the dolphin again)', gone !== 'arcade', gone);
    notes.said = said;
  } else {
    // ================================================================ perches: registration, and the scenery changing
    const count = async () => page.evaluate(() => { const c = window.__BIRD.animals.find((a) => a.id === 'butterfly'), fl = window.__app.additions.flowers ? window.__app.additions.flowers() : null; return { perches: c.perches.all.length, plants: c.plants ? c.plants.count : null, flowers: fl ? fl.heliconias.length + fl.strelitzias.length : null, home: c.home.on }; });
    const sw = async (on) => page.evaluate((on) => { const a = window.__app.additions; if (!a.setCategory) return 'no setCategory'; try { return String(a.setCategory('headlandFlowers', on)); } catch (e) { return 'threw: ' + e; } }, on);
    const before = await count();
    // (1) fly to the nearest flower and settle (ordinary controls), so that there is a monarch on one of 08's plants
    const player = bayPlayer(playerWorld, { flower: 'nearest' });
    const r = await flyPlayer(player, 200, (s, a) => a.phase === 'on-flower');
    st = await read();
    const onBay = st.bird.mode === 'perched' && st.bird.on === 'flower';
    ok('the monarch is at rest on one of the headland\'s flowers (flown there by keys)', onBay, { on: st.bird.on, seconds: r1(r.t) });
    await shot('on-a-headland-flower');
    // (2) the headland's flowers switched off, as the Play tab's switch does it
    const offSaid = await sw(false);
    let after = before, lifted = false, tOff = now();
    for (let i = 0; i < 60; i++) { await page.waitForTimeout(150); st = await read(); after = await count(); if (st.bird.mode !== 'perched') lifted = true; if (after.perches < before.perches && (lifted || !onBay)) break; }
    ok('the headland\'s flowers switched off (the Play tab\'s switch): within a few seconds their perches are gone, and the plants\' shelter with them', after.flowers === 0 && after.perches === ownPerches && after.plants < before.plants, { said: offSaid, before, after, perchesOnTidewatersOwnPlants: ownPerches, seconds: r1(now() - tOff) });
    ok('  the monarch that was sitting on one of them is in the air (it lifted off: its flower went)', lifted, { mode: st.bird.mode });
    ok('  and the lighthouse is still where it lives', after.home === 'lighthouse', after.home);
    await shot('flowers-off');
    // keep it flying level by keys for a moment (nothing to settle on here now)
    await down('Space'); await page.waitForTimeout(2500); await up('Space');
    const w2 = await worldOf();
    const still = w2.perches.filter((q) => Math.hypot(q.x - AX.x, q.z - AX.z) < 60).length;
    ok('  with them off there is no perch left on the headland within 60 m of the tower', still === 0, { left: still });
    // (3) and on again
    const onSaid = await sw(true), tOn = now();
    let back = after;
    for (let i = 0; i < 60; i++) { await page.waitForTimeout(150); back = await count(); if (back.perches === before.perches) break; }
    const w3 = await worldOf(), reg3 = registered(w3);
    ok('switched on again: every flower has its perch back, where it was', back.perches === before.perches && reg3.withAPerch === reg3.plants && reg3.plants === reg.plants && w3.perches.every((q, i) => Math.hypot(q.x - world.perches[i].x, q.y - world.perches[i].y, q.z - world.perches[i].z) < 0.02), { said: onSaid, back, seconds: r1(now() - tOn) });
    await shot('flowers-on-again');
    notes.switching = { before, off: after, onAgain: back };
    for (const k of [...held]) await up(k);
  }

  // ---- what the frames say (every frame of the flight, from the game)
  const T = await page.evaluate(() => { window.__BIRD.trace.stop(); return window.__BIRD.trace.take(); });
  writeFileSync(`${out}/trace.json`, JSON.stringify(T));
  const C = Object.fromEntries(T.columns.map((c, i) => [c, i])), rows = T.rows, AIR = T.modes.indexOf('air'), TAKE = T.modes.indexOf('takeoff');
  const inside = await page.evaluate((pts) => pts.map(([x, y, z]) => window.__BIRD.insideTower(x, y, z)), rows.filter((_, i) => i % 3 === 0).flatMap((x) => [[x[C.x], x[C.y], x[C.z]], [x[C.camX], x[C.camY], x[C.camZ]]]));
  ok('neither the monarch nor the camera was ever inside the lighthouse\'s walls or the keeper\'s house (by a millimetre or more)', Math.max(0, ...inside) < 0.001, { deepestMm: Math.round(Math.max(0, ...inside) * 1e6) / 1e3, samples: inside.length });
  let stepA = 0, stepC = 0, dtMax = 0, n = 0, fpsDt = 0, under = 0;
  const flying = (mo) => mo === AIR || mo === TAKE;
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i], dt = b[C.dt];
    if (dt <= 0 || dt > 0.25) continue;
    fpsDt += dt; n++; dtMax = Math.max(dtMax, dt);
    if (!flying(a[C.mode]) || !flying(b[C.mode])) continue;
    stepA = Math.max(stepA, Math.hypot(b[C.x] - a[C.x], b[C.y] - a[C.y], b[C.z] - a[C.z]) / dt - Math.hypot(b[C.vx], b[C.vy], b[C.vz]));
    stepC = Math.max(stepC, Math.hypot(b[C.camX] - a[C.camX], b[C.camY] - a[C.camY], b[C.camZ] - a[C.camZ]) / dt);
    under = Math.max(under, Math.max(ground(b[C.x], b[C.z]), 0) - b[C.y]);
  }
  ok('in flight the monarch never moves between two frames by more than its own speed explains (no teleport, no warp), and the camera never jumps (under 20 m/s)', stepA < 2.5 && stepC < 20, { beyondItsSpeed: r2(stepA), cameraMax: r1(stepC), fps: r1(n / fpsDt), slowestFrameMs: Math.round(dtMax * 1000) });
  ok('it was never under the ground (by more than a hand\'s width: the ground is read a metre apart here)', under < 0.25, { deepestM: r2(under) });
  const pic = pictureOf(T, 58);
  ok('in flight the monarch is in its own picture: out of it in under one frame in a hundred, never for a third of a second', pic.outShare < 0.01 && pic.longestOutS < 0.34, pic);
  const airRows = rows.filter((x) => x[C.mode] === AIR), aimOn = airRows.filter((x) => x[C.aimOn] === 1).length / Math.max(1, airRows.length);
  if (byMouse) ok('Mouse Aim steered it: the aim was on for nearly all of its time in the air, and what it asked of the wings never left −1..1', aimOn > 0.9 && airRows.every((x) => Math.abs(x[C.turn]) <= 1 && Math.abs(x[C.pitch]) <= 1), { aimOn: r2(aimOn) });
  else ok('by keys alone: the aim never steered', aimOn === 0);
  // how it flew, for the record (not checks): its speeds through the air, how it held itself, how much of the time its
  // wings were working, gliding, or half drawn in (the stoop), how fast it came down and turned
  if (airRows.length > 10) {
    const v = airRows.map((x) => x[C.airspeed]), vy = airRows.map((x) => x[C.vy]), th = airRows.map((x) => x[C.theta] * 57.3), bk = airRows.map((x) => Math.abs(x[C.bank]) * 57.3);
    let turn = [], secs = 0, beat = 0, glide = 0, stoop = 0;
    for (let i = 1; i < airRows.length; i++) { const dt = airRows[i][C.dt]; if (dt > 0 && dt < 0.1) turn.push(Math.abs(wrap(airRows[i][C.psi] - airRows[i - 1][C.psi])) / dt * 57.3); }
    for (const x of airRows) { const dt = x[C.dt]; secs += dt; if (x[C.beating]) beat += dt; else if (x[C.open] < 0.8) stoop += dt; else glide += dt; }
    notes.manner = {
      secondsInTheAir: r1(secs), airspeed: { low: r1(quant(v, 0.05)), middle: r1(quant(v, 0.5)), high: r1(quant(v, 0.95)), most: r1(Math.max(...v)) },
      climb: { fastestDown: r1(Math.min(...vy)), fastestUp: r1(Math.max(...vy)) },
      bodyPitchDeg: { low: Math.round(quant(th, 0.02)), middle: Math.round(quant(th, 0.5)), high: Math.round(quant(th, 0.98)) }, bankDegMost: Math.round(Math.max(...bk)),
      turnDegPerS: { middle: Math.round(quant(turn, 0.5)), high: Math.round(quant(turn, 0.95)) },
      shareOfTheTime: { wingsWorking: r2(beat / secs), gliding: r2(glide / secs), wingsHalfIn: r2(stoop / secs) },
    };
  }
  notes.frames = { count: rows.length, fps: r1(n / fpsDt), aimOn: r2(aimOn), settings: world.settings };
  st = await read();
  ok('in all of it nothing was asked of the player: no event, no card, no cue, no number', !events.some((e) => /^event:|^craft:refuse/.test(e.type)) && !(st.cue && st.cue.text) && !(st.number && Object.keys(st.number).length));
  ok('no page error', errors.length === 0, errors.slice(0, 3));
} catch (e) {
  failed = true; console.log('STOPPED:', String(e && e.stack ? e.stack : e).slice(0, 900));
} finally {
  if (stopCast) await stopCast().catch(() => {});
  if (ff) { ff.stdin.end(); await new Promise((res) => ff.on('close', res)); }
  await browser.close().catch(() => {});
}
const bad = checks.filter((c) => !c.ok);
const verdict = failed ? 'STOPPED by an error' : bad.length ? `FAIL: ${bad.map((c) => c.name).join('; ')}` : `PASS: ${checks.length} checks`;
writeFileSync(`${out}/result.json`, JSON.stringify({ plan, mood: mood || null, flower, knows, chosenThroughTheGame: choose, clock: clockAt || null, query, build, env, verdict, checks, notes }, null, 1));
writeFileSync(`${out}/events.json`, JSON.stringify(events));
writeFileSync(`${out}/track.json`, JSON.stringify({ columns: ['phase', 't', 'mode', 'x', 'y', 'z', 'agl', 'airspeed', 'groundspeed', 'vy', 'psi', 'pitch', 'bank', 'wind', 'rising', 'shelter', 'open', 'beating', 'keys', 'button'], rows: track }));
console.log(`\n${verdict}\n${out}`);
process.exit(failed || bad.length ? 1 : 0);
