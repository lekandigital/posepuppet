#!/usr/bin/env node
// 06 Sound, for a TRIAL tree that has 08's bay: does the sound follow the weather and the hour?
//
// The arcade adds nothing of its own for weather (driver.ts SILENT: `world:time`, `world:weather`): the hour, the
// wind and the surf are Tidewater's own soundscape's, which reads them from the game each frame (daylight, the hour,
// the wind's speed, the surf). So the question is whether what 08's moods set REACHES that soundscape, and whether
// its output then differs. For each mood of the bay (?bayMood=...), in the real game with its sound on, at the
// place a player starts, at the surface, nothing pressed after the first click:
//
//   what 08 says of the mood       its state block: the hour, the sky, the swell, night, the wind
//   what the soundscape was given  Tidewater's own record of its surroundings (app.audio.env): wind, daylight, the
//                                  hour, surf, the distance to the shore
//   what it then put out           Tidewater's own bus and the arcade's, each second for --seconds (default 24): the
//                                  level as an energy mean, and its quietest and loudest second (the wind comes in
//                                  gusts, so one second says little)
//
// It judges only that every mood ran and that the soundscape was given the mood's daylight and wind. Whether two moods
// SOUND different enough is for a person; the figures are reported for that.
//
//   cd <trial tree> && node <this file> --url=http://127.0.0.1:<port> --out=<new result.json> [--moods=noon,evening,haze,overcast,moonlit] [--seconds=24]
//        [--flags=world=legacy]   added to every address (2026-12-25: the original island; without it the build's default world)
//
// Needs tools/playtest/games/tidewater-sound.mjs in the tree (a copy of the file beside this one).
import { existsSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const arg = (k, d = '') => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url'), out = arg('out'), extra = arg('flags'), moods = arg('moods', 'noon,evening,haze,overcast,moonlit').split(',').filter(Boolean), seconds = Number(arg('seconds', '24'));
if (!url || !out) { console.error('usage: weather-sound.mjs --url=http://127.0.0.1:<port> --out=<result.json>'); process.exit(2); }
if (existsSync(out)) { console.error(`REFUSED: ${out} exists (nothing is overwritten)`); process.exit(1); }
const { launch } = await import(resolve(process.cwd(), 'tools/playtest/lib/browser.mjs'));
const adapter = (await import(resolve(process.cwd(), 'tools/playtest/games/tidewater-sound.mjs'))).default;

const result = { when: new Date().toISOString(), base: url, flags: extra, world: null, seconds, moods: [], checks: [], errors: [] };
const { browser, context } = await launch({ slot: 'play', label: 'weather and hour in the sound, by mood (06)' });
let code = 1;
const mean = (dbs) => { const v = dbs.filter((d) => d > -150); return v.length ? Math.round(100 * Math.log10(v.reduce((s, d) => s + 10 ** (d / 10), 0) / v.length)) / 10 : -200; };
try {
  for (const mood of moods) {
    const page = await context.newPage();
    const errs = [];
    page.on('pageerror', (e) => errs.push(String(e).slice(0, 300)));
    const address = adapter.url(url, [`soundProbe&bayMood=${mood}`, extra].filter(Boolean).join('&'));
    await page.goto(address);
    await page.waitForFunction(adapter.readyExpr, null, { timeout: adapter.readyTimeoutMs });
    await adapter.begin(page);
    await page.waitForFunction(() => { const s = window.__TW_SOUND && window.__TW_SOUND.state(); return !!(s && s.phase === 'running' && window.__TW_SUM && window.__TW_SUM.now); }, null, { timeout: 90000 });
    // (which world the page built, read from the page: the app's own word)
    if (!result.world) result.world = await page.evaluate(() => (window.__app && typeof window.__app.world === 'string' ? window.__app.world : null)).catch(() => null);
    await page.waitForTimeout(8000); // the mood, the swell and the first gusts settle
    const series = [];
    for (let i = 0; i < seconds; i++) {
      await page.waitForTimeout(1000);
      series.push(await page.evaluate(() => { const each = window.__TW_SUM.now.second.each, of = (w) => Math.max(-200, ...each.filter((e) => e.who === w).map((e) => e.rmsDb)); return [of('tidewater'), of('arcade')]; }));
    }
    const read = await page.evaluate(() => {
      const r = (v, n = 2) => (typeof v === 'number' && Number.isFinite(v) ? Math.round(v * 10 ** n) / 10 ** n : v ?? null);
      const e = window.__app.audio.env || {}, st = window.__ARCADE.state(['bay', 'audio']), a = st.audio || {};
      return { bay: st.bay ?? null, env: { wind: r(e.wind), day: r(e.day), hour: r(e.hour), surf: r(e.surf), shoreDist: r(e.shoreDist, 0), underwater: r(e.u), onLand: !!e.onLand }, listener: { y: r(window.__app.camera.position.y, 1) },
        sound: { phase: a.phase, faults: a.faults, unknown: a.unknown ?? null, music: a.music ? a.music.phase : null }, contexts: window.__TW_SUM.contexts, peakDb: window.__TW_SUM.now.totalPeakDb, over: window.__TW_SUM.now.totalOver };
    });
    const tw = series.map((s) => s[0]), ar = series.map((s) => s[1]);
    const row = { mood, url: address, ...read, tidewater: { meanDb: mean(tw), quietestSecondDb: Math.min(...tw), loudestSecondDb: Math.max(...tw) }, arcade: { meanDb: mean(ar), quietestSecondDb: Math.min(...ar), loudestSecondDb: Math.max(...ar) }, series, errors: errs };
    result.moods.push(row);
    console.error(JSON.stringify({ ...row, series: undefined }));
    await page.close();
  }
  const check = (name, ok, detail) => { result.checks.push({ name, ok: !!ok, detail }); console.error(`${ok ? 'ok  ' : 'FAIL'} ${name} — ${JSON.stringify(detail)}`); };
  const M = result.moods;
  check('every mood ran with the sound on: one audio context, no fault in the sound, nothing over full scale, no page error', M.length === moods.length && M.every((m) => m.contexts === 1 && m.sound.phase === 'running' && !m.sound.faults && m.over === 0 && m.errors.length === 0), M.map((m) => ({ mood: m.mood, contexts: m.contexts, phase: m.sound.phase, faults: m.sound.faults, over: m.over, errors: m.errors })));
  check('the bay says which mood it is showing, and it is the one asked for', M.every((m) => m.bay && m.bay.mood === m.mood), M.map((m) => m.bay && m.bay.mood));
  // (Tidewater's own App hands its soundscape `daylight`, never the hour: `env.hour` is null in the game as shipped,
  // and the soundscape then works the hour out from the daylight. So daylight is what is judged; the hour is reported.
  // The first version of this check asked for the hour and failed on every mood for that reason alone, 2026-12-22.)
  check('DAY AND NIGHT REACH THE SOUNDSCAPE: its daylight is one minus the bay\'s night in every mood, low only in the night mood', M.every((m) => m.bay && typeof m.env.day === 'number' && Math.abs(m.env.day - (1 - m.bay.night)) < 0.15) && M.every((m) => (m.mood === 'moonlit') === (m.env.day < 0.3)), M.map((m) => ({ mood: m.mood, bayNight: m.bay && m.bay.night, bayHour: m.bay && m.bay.hour, daylightGiven: m.env.day, hourGiven: m.env.hour })));
  check('THE WIND REACHES THE SOUNDSCAPE: it is given the wind the bay reports, in every mood', M.every((m) => m.bay && typeof m.env.wind === 'number' && Math.abs(m.env.wind - m.bay.wind) < 0.6), M.map((m) => ({ mood: m.mood, bayWind: m.bay && m.bay.wind, heardWind: m.env.wind })));
  const winds = [...new Set(M.map((m) => m.env.wind))], surfs = [...new Set(M.map((m) => m.env.surf))];
  result.reportedNotJudged = {
    'the wind the soundscape was given, by mood (m/s)': Object.fromEntries(M.map((m) => [m.mood, m.env.wind])),
    'the surf it was given, by mood': Object.fromEntries(M.map((m) => [m.mood, m.env.surf])),
    'do the moods differ in wind': winds.length > 1, 'do they differ in surf': surfs.length > 1,
    'Tidewater\'s own output at the start place, energy mean over the listening (dB)': Object.fromEntries(M.map((m) => [m.mood, m.tidewater.meanDb])),
    'the spread of that between moods (dB)': Math.round(10 * (Math.max(...M.map((m) => m.tidewater.meanDb)) - Math.min(...M.map((m) => m.tidewater.meanDb)))) / 10,
    'the spread within one mood between its quietest and loudest second (dB), for scale': Object.fromEntries(M.map((m) => [m.mood, Math.round(10 * (m.tidewater.loudestSecondDb - m.tidewater.quietestSecondDb)) / 10])),
  };
  result.ok = result.checks.every((c) => c.ok);
  code = result.ok ? 0 : 1;
} catch (e) { result.errors.push(String(e).slice(0, 500)); result.ok = false; }
await browser.close().catch(() => {});
writeFileSync(out, JSON.stringify(result, null, 1), { flag: 'wx' });
console.log(JSON.stringify({ ok: result.ok, checks: result.checks.map((c) => `${c.ok ? 'ok' : 'FAIL'} ${c.name}`), reportedNotJudged: result.reportedNotJudged, errors: result.errors }, null, 1));
process.exit(code);
