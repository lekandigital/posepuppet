#!/usr/bin/env node
// 06 Sound, for a TRIAL tree that has 08's bay: wildlife, the hour, the weather and going under, in the mixed game,
// compared at the SAME places under different days (Lekan's brief of 2026-12-24, G038).
//
// The arcade adds nothing of its own for wildlife or weather (driver.ts SILENT: `world:time`, `world:weather`). The
// gulls and terns, the island's songbirds and doves, the dawn chorus, the midday lull, the wind, the trees, the
// crickets, the reef under water and the humpback are Tidewater's own soundscape's
// (vendor/tidewater/src/audio/SoundScape.js, never edited), which the host feeds each frame with the camera's place,
// its distance from the coast, the wind, the daylight and whether it is under water. So what is asked here is what
// that soundscape is GIVEN at each place and hour of the combined game, what it then DRIVES, and what came out.
//
// One page, the game's sound on (one audio context, both soundscapes), no outing (`noCurrent`: a free swim, so that
// no event, line or offer moves between two readings). The dolphin is put at each station the way 08's own
// `?bayStart=` puts it; the day is set the way the game sets it, through 08's `arcade.bay.setDay(day)` (what
// `current:day` calls). Stations are found in the world the page built, never typed in:
//
//   float      where a player starts
//   flock      the water nearest the engine's own sea birds (the soundscape calls from a real bird near the listener)
//   stack      open water off the sea stack (08's colony), where the world has one
//   shore      the swimmable water nearest a coast (the songbirds and doves are on land; from the water they are
//              heard only within 90 m of it)
//   open       the swimmable water farthest from any coast within reach
//   under      the float again, seven metres down (the camera under the surface)
//   land       on land: the monarch on its perch (the one body in the fleet that starts ashore), where the fleet has it
//
// Days: the calendar's own (02's progress/calendar.ts HOURS: 8.6 haze, 10.8 clear, 13.0 clear, 15.2 haze, 16.4 gold,
// 17.4 gold, 12.2 overcast, and the moon night at 21.6), given by --days; and, marked as NOT a day the default game
// has, dawn hours (5.6, 7.0), to see what the soundscape's dawn chorus would do if an hour of the game ever reached it.
//
// For each station and day, after --settle seconds, over --seconds:
//   given     the soundscape's own surroundings (app.audio.env): on land or not, metres from the coast, wind, daylight,
//             under water; the hour it works from (its own _hour())
//   driven    its own bird activity (_birdActivity(): act, chorus, lull), the habitat factor and the rate of new
//             singers that follow from them (the same arithmetic as _birds(), restated here and said to be so), and
//             the gains its beds stand at: wind, trees, crickets, dawn chorus, far surf, reef, whale song
//   placed    every positioned call it started (its own _shotAt, observed, not changed): which recording, how far from
//             the listener, and for a bird of the island whether its perch is on land and how far inland by the
//             terrain of the world in play
//   out       Tidewater's own bus and the arcade's, second by second (the adapter's meter), and nothing over full scale
// With SOUND_RECORD_TO (make/tape-receiver.mjs) the whole visit's actual output is recorded; each reading's start and
// end on the audio clock are in the result, so that a stretch can be cut out for a person to hear.
//
// It JUDGES only what is certain: every reading was taken where and when it says, with one context and no fault; on
// land is told from at sea; under water is told from above; night from day. Everything else is reported for a person.
//
//   cd <trial tree> && node <this file> --url=http://127.0.0.1:<port> --out=<new folder> [--flags=world=legacy]
//        [--days=13.0:clear,21.6:moonlit,…] [--dawn=5.6,7.0] [--stations=float,flock,…] [--settle=3] [--seconds=9]
//
// Needs tools/playtest/games/tidewater-sound.mjs in the tree (a copy of the file beside this one).
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out'), extra = arg('flags');
const settle = Number(arg('settle', '3')), seconds = Number(arg('seconds', '9'));
const days = arg('days', '8.6:haze,13.0:clear,16.4:gold,12.2:overcast,21.6:moonlit').split(',').filter(Boolean).map((d) => { const [h, sky] = d.split(':'); return { hour: Number(h), sky, calendar: true }; });
const dawn = arg('dawn', '5.6,7.0').split(',').filter(Boolean).map((h) => ({ hour: Number(h), sky: 'clear', calendar: false }));
const only = arg('stations', '').split(',').filter(Boolean);
if (!url || !out) { console.error('usage: habitat-sound.mjs --url=http://127.0.0.1:<port> --out=<new folder> [--flags=world=legacy]'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
mkdirSync(out, { recursive: true });
const { launch } = await import(resolve(process.cwd(), 'tools/playtest/lib/browser.mjs'));
const adapter = (await import(resolve(process.cwd(), 'tools/playtest/games/tidewater-sound.mjs'))).default;
const A = await import(resolve(dirname(fileURLToPath(import.meta.url)), 'astra.mjs'));

const address = adapter.url(url, ['soundProbe', 'noCurrent', extra].filter(Boolean).join('&'));
const result = { when: new Date().toISOString(), url: address, settle, seconds, world: null, interface: null, stations: null, readings: [], checks: [], errors: [], recorded: !!process.env.SOUND_RECORD_TO };
const { browser, context } = await launch({ slot: 'play', label: 'wildlife, hour, weather and under water by place (06 habitat)' });
let code = 1;
const mean = (dbs) => { const v = dbs.filter((d) => d > -150); return v.length ? Math.round(100 * Math.log10(v.reduce((s, d) => s + 10 ** (d / 10), 0) / v.length)) / 10 : -200; };
try {
  const page = await context.newPage();
  page.on('pageerror', (e) => result.errors.push(String(e).slice(0, 300)));
  await page.goto(address);
  await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs });
  await adapter.begin(page);
  await page.waitForFunction(() => { const s = window.__TW_SOUND && window.__TW_SOUND.state(); return !!(s && s.phase === 'running' && window.__TW_SUM && window.__TW_SUM.now); }, null, { timeout: 120000 });
  result.interface = await A.interfaceOf(page).catch(() => null);
  result.world = await A.worldOf(page).catch(() => null);
  await page.waitForTimeout(6000);

  // ---- the observer (nothing of the soundscape is changed: its own positioned one-shot is called as it was) and the stations
  result.stations = await page.evaluate(() => {
    const app = window.__app, arcade = window.__ARCADE, T = app.terrainData, a = app.audio;
    const H = (window.__HAB = { shots: [], hold: null });
    const shotAt = a._shotAt.bind(a);
    a._shotAt = function (bank, cat, x, y, z, lufs, ...rest) {
      const v = shotAt(bank, cat, x, y, z, lufs, ...rest);
      try {
        const e = a.env, c = T.coastDistance(x, z);
        H.shots.push({ t: Math.round(a.ctx.currentTime * 1000) / 1000, bank, cat, played: !!v, lufsAt10m: Math.round(lufs * 10) / 10, x: Math.round(x * 10) / 10, y: Math.round(y * 10) / 10, z: Math.round(z * 10) / 10,
          fromListenerM: Math.round(Math.hypot(x - e.lx, y - e.ly, z - e.lz) * 10) / 10, inlandM: c && Number.isFinite(c.d) ? Math.round(-c.d * 10) / 10 : null, aboveGroundM: Math.round((y - T.heightAt(x, z)) * 10) / 10 });
        if (H.shots.length > 4000) H.shots.shift();
      } catch { /* an observer never stops the sound */ }
      return v;
    };
    const s = app.dolphin.sim.state;
    const depth = (x, z) => -T.heightAt(x, z);
    const coast = (x, z) => { const c = T.coastDistance(x, z); return c && Number.isFinite(c.d) ? c.d : NaN; };   // > 0 at sea, < 0 on land (the host's own reading)
    const r1 = (v) => Math.round(v * 10) / 10;
    const home = { x: s.x, z: s.z };
    const st = {};
    st.float = { x: r1(home.x), z: r1(home.z), why: 'where a player starts' };
    // every swimmable point on rings round the start, out to 900 m
    let open = null, shore = null;
    const pts = [];
    for (let r = 30; r <= 900; r += 30) for (let k = 0; k < 24; k++) {
      const ang = (k / 24) * Math.PI * 2, x = home.x + Math.cos(ang) * r, z = home.z + Math.sin(ang) * r, c = coast(x, z), d = depth(x, z);
      if (!Number.isFinite(c) || !Number.isFinite(d) || d < 2.6 || c <= 0) continue;
      pts.push({ x, z, c, d });
      if (!open || c > open.c) open = { x, z, c, d };
      if (c >= 12 && (!shore || c < shore.c)) shore = { x, z, c, d };
    }
    if (open) st.open = { x: r1(open.x), z: r1(open.z), coastM: r1(open.c), depthM: r1(open.d), why: 'the swimmable water farthest from any coast within 900 m of the start' };
    if (shore) st.shore = { x: r1(shore.x), z: r1(shore.z), coastM: r1(shore.c), depthM: r1(shore.d), why: 'the swimmable water nearest a coast within 900 m of the start' };
    // the engine's own sea birds: the swimmable ring point nearest the middle of those within 1,200 m
    const agents = app.wildlife && app.wildlife.birds && Array.isArray(app.wildlife.birds.agents) ? app.wildlife.birds.agents : [];
    const birds = agents.filter((b) => (b.kind === 'gull' || b.kind === 'tern') && b.visible !== false && b.f && b.f.P && b.f.P.pos).map((b) => ({ kind: b.kind, x: b.f.P.pos[0], y: b.f.P.pos[1], z: b.f.P.pos[2] })).filter((b) => Math.hypot(b.x - home.x, b.z - home.z) < 1200);
    if (birds.length && pts.length) {
      const cx = birds.reduce((t, b) => t + b.x, 0) / birds.length, cz = birds.reduce((t, b) => t + b.z, 0) / birds.length;
      let best = null; for (const p of pts) { const d = Math.hypot(p.x - cx, p.z - cz); if (!best || d < best.d) best = { ...p, d }; }
      st.flock = { x: r1(best.x), z: r1(best.z), coastM: r1(best.c), why: `the swimmable water nearest the middle of the engine's ${birds.length} gulls and terns within 1,200 m of the start (${r1(best.d)} m from that middle)`, birds: { gulls: birds.filter((b) => b.kind === 'gull').length, terns: birds.filter((b) => b.kind === 'tern').length } };
    }
    const starts = arcade.bay && arcade.bay.starts ? arcade.bay.starts : {};
    if (starts.stack) st.stack = { x: r1(starts.stack.x), z: r1(starts.stack.z), psi: starts.stack.psi, coastM: r1(coast(starts.stack.x, starts.stack.z)), why: '08\'s own start "stack": open water squarely off the sea stack' };
    st.under = { x: r1(home.x), z: r1(home.z), y: -7, why: 'the float again, seven metres down' };
    if (arcade.fleet && typeof arcade.fleet.board === 'function') st.land = { board: 'butterfly', why: 'on land: the monarch on its perch (the one body that starts ashore)' };
    return { home, agents: agents.length, birdsNear: birds.length, sites: arcade.bay && arcade.bay.sites ? Object.keys(arcade.bay.sites) : null, stations: st };
  });
  const stations = Object.entries(result.stations.stations).filter(([k]) => !only.length || only.includes(k));

  const setDay = (d) => page.evaluate((day) => {
    const bay = window.__ARCADE.bay;
    if (!bay || typeof bay.setDay !== 'function') return { set: false, why: 'no arcade.bay.setDay in this build' };
    bay.setDay({ hour: day.hour, sky: day.sky, swell: day.sky === 'overcast' ? 0.6 : 0.3, moonlit: day.sky === 'moonlit' });
    return { set: true };
  }, d);
  const goTo = (name, st) => page.evaluate(([n, at]) => {
    const app = window.__app, arcade = window.__ARCADE, H = window.__HAB;
    if (H.hold) { clearInterval(H.hold); H.hold = null; }
    if (at.board) {
      if (arcade.fleet.active) arcade.fleet.leave(true);
      return { boarded: !!arcade.fleet.board(at.board), id: arcade.fleet.active ? arcade.fleet.active.id : null };
    }
    if (arcade.fleet.active) arcade.fleet.leave(true);
    const s = app.dolphin.sim.state, y = typeof at.y === 'number' ? at.y : -1.2;
    const put = () => { s.x = at.x; s.z = at.z; s.y = y; s.yaw = at.psi ?? 0; s.pitch = 0; s.roll = 0; s.speed = 0; s.wvx = 0; s.wvy = 0; s.wvz = 0; };
    put(); if (app.dolphin.rig && app.dolphin.rig.snap) app.dolphin.rig.snap();
    // held where it was put for the length of the reading (a resting dolphin drifts, and one put under rises)
    H.hold = setInterval(put, 250);
    return { put: n };
  }, [name, st]);
  const read = () => page.evaluate(() => {
    const app = window.__app, a = app.audio, e = a.env, r = (v, n = 2) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10 ** n) / 10 ** n : v ?? null);
    const sm = (lo, hi, x) => { const t = Math.min(1, Math.max(0, (x - lo) / (hi - lo))); return t * t * (3 - 2 * t); };
    const act = a._birdActivity();
    // (the same arithmetic as SoundScape.js _birds(), restated: the habitat factor and the rate of new singers)
    const inland = e.onLand ? sm(0, 45, e.shoreDist) : 0;
    const hab = e.onLand ? 0.25 + 0.75 * inland : 0.25 * (1 - sm(20, 90, e.shoreDist));
    const rate = act.act * hab;
    const bed = (n) => { const b = a._beds.get(n); return b ? r(20 * Math.log10(Math.max(1e-6, b.gain.gain.value)), 1) : null; };
    const st = window.__ARCADE.state(['bay', 'audio']), au = st.audio || {};
    const cam = app.camera.position, each = window.__TW_SUM.now.second.each, of = (w) => Math.max(-200, ...each.filter((x) => x.who === w).map((x) => x.rmsDb));
    return { ctxTime: r(a.ctx.currentTime, 3), bay: st.bay ? { mood: st.bay.mood, hour: st.bay.hour, sky: st.bay.sky, night: st.bay.night, wind: st.bay.wind } : null,
      given: { onLand: !!e.onLand, coastM: r(e.shoreDist, 1), wind: r(e.wind, 1), daylight: r(e.day), underwater: r(e.u), depthM: r(e.depth, 1), hourWorkedFrom: r(a._hour(), 2), nearPier: !!e.nearPier, listener: [r(cam.x, 1), r(cam.y, 1), r(cam.z, 1)] },
      driven: { act: r(act.act, 3), chorus: r(act.chorus, 3), lull: r(act.lull, 3), habitat: r(hab, 3), newSingerRate: r(rate, 3), meanSecondsBetweenNewSingers: rate > 0.02 ? r(14 / rate, 0) : null, singersNow: a._singers.length,
        bedsDb: { wind: bed('wind'), trees: bed('palms'), crickets: bed('crickets'), dawnChorus: bed('birds_dawn'), surfFar: bed('surf_far'), reef: bed('under_reef'), whaleSong: bed('whale_song') } },
      sound: { phase: au.phase, faults: au.faults, craft: window.__ARCADE.fleet.active ? window.__ARCADE.fleet.active.id : 'dolphin' }, contexts: window.__TW_SUM.contexts, over: window.__TW_SUM.now.totalOver,
      busNow: { tidewater: of('tidewater'), arcade: of('arcade') }, shots: window.__HAB.shots.length };
  });

  for (const day of [...days, ...dawn]) {
    const set = await setDay(day);
    await page.waitForTimeout(2500);
    for (const [name, st] of stations) {
      const went = await goTo(name, st);
      await page.waitForTimeout(settle * 1000 + (st.board ? 2500 : 0));
      const first = await read();
      const series = [];
      for (let i = 0; i < seconds; i++) { await page.waitForTimeout(1000); const x = await read(); series.push([x.busNow.tidewater, x.busNow.arcade]); }
      const last = await read();
      const shots = await page.evaluate((n) => window.__HAB.shots.slice(n), first.shots);
      const tw = series.map((x) => x[0]), ar = series.map((x) => x[1]);
      const row = { day: { hour: day.hour, sky: day.sky, inTheGamesCalendar: day.calendar, set }, station: name, went, from: first.ctxTime, to: last.ctxTime, bay: last.bay, given: last.given, driven: last.driven, sound: last.sound, contexts: last.contexts, over: last.over,
        tidewaterDb: { mean: mean(tw), quietestSecond: Math.min(...tw), loudestSecond: Math.max(...tw) }, arcadeDb: { mean: mean(ar) }, series,
        calls: shots.map((s) => ({ at: s.t, bank: s.bank, kind: s.cat, played: s.played, fromListenerM: s.fromListenerM, inlandM: s.inlandM, aboveGroundM: s.aboveGroundM })) };
      result.readings.push(row);
      console.error(JSON.stringify({ ...row, series: undefined }));
      writeFileSync(join(out, 'partial.json'), JSON.stringify(result));
    }
  }
  await page.evaluate(() => { const H = window.__HAB; if (H.hold) { clearInterval(H.hold); H.hold = null; } if (window.__ARCADE.fleet.active) window.__ARCADE.fleet.leave(true); });
  await page.waitForTimeout(5000);   // the recorder's last piece

  const check = (name, ok, detail) => { result.checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${JSON.stringify(detail).slice(0, 900)}`); };
  const R = result.readings, at = (s) => R.filter((r) => r.station === s);
  check('every reading was taken with the sound running in one audio context, no fault of the sound\'s, nothing over full scale, no page error', R.length === stations.length * (days.length + dawn.length) && R.every((r) => r.contexts === 1 && r.sound.phase === 'running' && !r.sound.faults && r.over === 0) && result.errors.length === 0, { readings: R.length, errors: result.errors, bad: R.filter((r) => !(r.contexts === 1 && r.sound.phase === 'running' && !r.sound.faults && r.over === 0)).map((r) => [r.station, r.day.hour, r.contexts, r.sound, r.over]) });
  check('THE DAY REACHES THE SOUNDSCAPE: the hour it works from is the hour the bay was given, at every reading', R.every((r) => r.day.set.set && typeof r.given.hourWorkedFrom === 'number' && Math.abs(r.given.hourWorkedFrom - r.day.hour) < 0.11), R.filter((r) => !(typeof r.given.hourWorkedFrom === 'number' && Math.abs(r.given.hourWorkedFrom - r.day.hour) < 0.11)).map((r) => [r.station, r.day.hour, r.given.hourWorkedFrom, r.bay && r.bay.hour]));
  check('NIGHT IS TOLD FROM DAY: daylight under 0.3 on the moon night and over 0.7 at the calendar\'s daytime hours', R.every((r) => (r.day.sky === 'moonlit' ? r.given.daylight < 0.3 : !r.day.calendar || r.given.daylight > 0.7)), [...new Set(R.map((r) => `${r.day.hour} ${r.day.sky}: ${r.given.daylight}`))]);
  // (First written to ask that the listener be under water at the station put under and at no other swimming station.
  // It failed on its first run, 2026-12-25, and the failure was a fact about the game, not a fault of this check's: a
  // resting dolphin's chase camera rides 0.3 to 1.4 m UNDER the surface, so the soundscape is told "under water" at
  // every swimming station. What is certain is judged; where the swimmer's listener is, is reported.)
  if (at('under').length) check('UNDER WATER: the listener is under, more than two metres, at the station put under, the reef bed stands there, and it is above water on land', at('under').every((r) => r.given.underwater === 1 && r.given.depthM > 2 && r.driven.bedsDb.reef !== null && r.driven.bedsDb.reef > -60) && at('land').every((r) => r.given.underwater === 0), { under: at('under').map((r) => [r.day.hour, r.given.underwater, r.given.depthM, r.driven.bedsDb.reef]) });
  result.theSwimmersListener = { 'what': 'at each swimming station that was not put under: is the listener (the camera) under the surface, and how far', 'readings': R.filter((r) => !['under', 'land'].includes(r.station)).length, 'underTheSurfaceIn': R.filter((r) => !['under', 'land'].includes(r.station) && r.given.underwater === 1).length, 'depthUnderM': [...new Set(R.filter((r) => !['under', 'land'].includes(r.station)).map((r) => r.given.depthM))].sort((a, b) => a - b), 'cameraHeightM': [...new Set(R.filter((r) => !['under', 'land'].includes(r.station)).map((r) => r.given.listener[1]))] };
  if (at('land').length) check('LAND IS TOLD FROM SEA: the listener is on land where a body ashore was boarded, and at sea at every swimming station', at('land').every((r) => r.went.boarded && r.given.onLand) && R.filter((r) => r.station !== 'land').every((r) => !r.given.onLand), { land: at('land').map((r) => [r.day.hour, r.went, r.given.onLand, r.given.coastM]), sea: R.filter((r) => r.station !== 'land' && r.given.onLand).map((r) => [r.station, r.day.hour]) });
  const island = R.flatMap((r) => r.calls.filter((c) => c.kind === 'bird').map((c) => ({ ...c, station: r.station, hour: r.day.hour })));
  check('PLACEMENT OF THE ISLAND\'S BIRDS, where any sang: every perch is on land by the terrain of the world in play, at least 8 m inland, 3 to 12 m over the ground, 10 to 80 m from the listener when it was chosen (within 90 m when heard)', island.every((c) => c.inlandM >= 8 && c.aboveGroundM >= 2.9 && c.aboveGroundM <= 12.1 && c.fromListenerM <= 95), { sang: island.length, off: island.filter((c) => !(c.inlandM >= 8 && c.aboveGroundM >= 2.9 && c.aboveGroundM <= 12.1 && c.fromListenerM <= 95)) });
  const sea = R.flatMap((r) => r.calls.filter((c) => c.kind === 'gull' || c.kind === 'tern').map((c) => ({ ...c, station: r.station, hour: r.day.hour })));
  check('PLACEMENT OF THE SEA BIRDS, where any called: each call came from within the soundscape\'s own range of the listener (gulls 170 m, terns 190 m) and none at night', sea.every((c) => c.fromListenerM <= (c.kind === 'gull' ? 172 : 192)) && !R.some((r) => r.given.daylight < 0.35 && r.calls.some((c) => c.kind === 'gull' || c.kind === 'tern')), { called: sea.length, far: sea.filter((c) => c.fromListenerM > 192), atNight: R.filter((r) => r.given.daylight < 0.35 && r.calls.some((c) => c.kind === 'gull' || c.kind === 'tern')).map((r) => [r.station, r.day.hour]) });
  // reported, not judged: the comparisons a person reads
  const table = (pick) => Object.fromEntries(stations.map(([s]) => [s, Object.fromEntries(at(s).map((r) => [`${r.day.hour}${r.day.inTheGamesCalendar ? '' : '*'} ${r.day.sky}`, pick(r)]))]));
  const birdCalls = (set) => R.filter(set).reduce((n, r) => n + r.calls.filter((c) => ['bird', 'gull', 'tern'].includes(c.kind)).length, 0);
  result.birdCallsStarted = { 'with the listener under the surface (every swimming station)': birdCalls((r) => r.given.underwater === 1), 'with the listener above it (on land)': birdCalls((r) => r.given.underwater === 0), 'why': 'SoundScape.js starts no gull or tern call while its listener is under water (_life: e.u > 0.5 returns) and no new island singer (_birds: e.u < 0.5)' };
  result.reportedNotJudged = {
    'a * marks an hour the default game\'s calendar never has': true,
    'bird activity by hour (act / chorus / lull), the same at every station': Object.fromEntries([...days, ...dawn].map((d) => { const r = R.find((x) => x.day.hour === d.hour && x.station !== 'under'); return [`${d.hour}${d.calendar ? '' : '*'} ${d.sky}`, r ? [r.driven.act, r.driven.chorus, r.driven.lull] : null]; })),
    'habitat factor by station (first day)': Object.fromEntries(stations.map(([s]) => [s, at(s)[0] ? { onLand: at(s)[0].given.onLand, coastM: at(s)[0].given.coastM, habitat: at(s)[0].driven.habitat } : null])),
    'mean seconds between new island singers, by station and day (null: none)': table((r) => r.driven.meanSecondsBetweenNewSingers),
    'the dawn-chorus bed (dB), by station and day (null: not sounding)': table((r) => r.driven.bedsDb.dawnChorus),
    'the wind bed (dB) and the wind given (m/s)': table((r) => [r.driven.bedsDb.wind, r.given.wind]),
    'the trees bed (dB)': table((r) => r.driven.bedsDb.trees),
    'the crickets bed (dB)': table((r) => r.driven.bedsDb.crickets),
    'the reef bed (dB)': table((r) => r.driven.bedsDb.reef),
    'Tidewater\'s own output, energy mean (dB)': table((r) => r.tidewaterDb.mean),
    'the arcade\'s output, energy mean (dB)': table((r) => r.arcadeDb.mean),
    'positioned calls heard in the reading (kind: metres from the listener)': table((r) => r.calls.filter((c) => c.played).map((c) => `${c.bank}:${c.fromListenerM}`)),
  };
  result.ok = result.checks.every((c) => c.ok);
  code = result.ok ? 0 : 1;
} catch (e) { result.errors.push(String(e && e.stack ? e.stack : e).slice(0, 900)); result.ok = false; }
await browser.close().catch(() => {});
writeFileSync(join(out, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
console.log(JSON.stringify({ ok: result.ok, checks: result.checks.map((c) => `${c.ok ? 'ok' : 'FAIL'} ${c.name}`), errors: result.errors }, null, 1));
process.exit(code);
