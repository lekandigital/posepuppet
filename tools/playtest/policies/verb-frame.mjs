#!/usr/bin/env node
// verb-frame — 01's checks of the DEFAULT game from outside the page (2026-12-25), for Lekan's two
// decisions of that day and 07's request, in the shape of 02's cur-frame.mjs and 09's lab-frame.mjs:
// every press is a real pointer press hit-tested by the browser, every key a real key, and what is
// judged is read from the GAME (the dolphin's own state, the session, the bus, the camera).
//
//   node tools/playtest/policies/verb-frame.mjs <part> <new folder> <url> [--flags=<query>] [--before]
//
//   digest   any build: the swim simulation's replay digest as the PAGE computes it (the host's own
//            `runScript`, a fresh simulation over this world's real sea bed, with and without the
//            host's obstacles), for comparing two builds. Judges nothing but that it could be read.
//   hold     "A menu holds the dolphin". The default interface, by the keyboard. Before the first
//            start (Today), then on the water: fourteen kicks, Escape, six seconds under the menu
//            with keys pressed behind it, Escape. Where the dolphin is, its speed and heading, the
//            simulation's own clock, the session's distance, the verb's surge and kicks, before,
//            under and after. With `menuHold` in --flags it must hold; with --before it is the
//            build as it is without the hold, and the figures are recorded and not judged.
//            Then 07's request: a sea trial begun and called off.
//   views    The ending beat at each finishing place of this world that has a view (08's five, then
//            the director's own: the point, home at the float and the rest; --only=<ids> for some),
//            as 02's `view` part put the dolphin there (three metres short
//            of the place, on its heading, at an hour it suits; the interface off by address so the
//            bay can be seen): a still as the game shows it now, then the ending beat's lift, a still,
//            where the eye is against the water at the camera, what it faces; then back down.
//   outing   A whole Dip in the default interface, swum along the light by the keyboard to its end,
//            RECORDED at the run's own speed: the first thirty seconds, the last thirty, and the
//            ending beat (the eye's rise, the hold, the results). The ending's own figures.
//   keys     K010 at a KEYBOARD, in the default interface, with real keys: Space tapped to the second
//            tier, C held to dive and wind the coil, let go to burst; three leaps, RECORDED. For each:
//            the dive said, the burst, the height, the entry; the cut to the waterline shot, whether
//            the dolphin was on the screen and the lens above the water while it was in the air, how
//            soon after the entry the view was the chase camera's again; a sheet of frames of each
//            leap (the splash on re-entry is for a person to look at)
//   bundle   Several of the parts above in ONE browser and so one play slot, one after the other,
//            each with its own flags and its own record in a folder of its own under <new folder>:
//            --parts='<part>[!before]@<folder name>@<flags>;<part>@<folder name>@<flags>;…'
//
// The result is `<folder>/result.json` (never written over). Exit: 0 pass · 1 fail · 4 inconclusive
// · 5 not the meant build · 6 the script broke. Every "player" here is this script: nothing in it
// says whether any of it is pleasant to a person.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { hostname } from 'node:os';
import { spawnSync } from 'node:child_process';
import { launch } from '../lib/browser.mjs';
import { mirrorWanted, installMirror, mirrorFresh } from '../lib/mirror.mjs';
import { verifyServed, servedLine } from '../lib/served.mjs';
import { startCapture } from '../lib/capture.mjs';

const PARTS = ['digest', 'hold', 'views', 'outing', 'keys', 'bundle'];
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => process.argv.includes(`--${k}`);
let [part, dir, url] = pos;
if (!PARTS.includes(part) || !dir || !url) { console.error(`usage: verb-frame.mjs <${PARTS.join('|')}> <new folder> <url> [--flags=<query>] [--before]`); process.exit(2); }
if (existsSync(resolve(dir, 'result.json')) || (existsSync(dir) && readdirSync(dir).length)) { console.error(`verb-frame: ${dir} is not empty. A record is never written over: name a new folder.`); process.exit(2); }
mkdirSync(part === 'bundle' ? resolve(dir) : resolve(dir, 'stills'), { recursive: true });
let FLAGS = opt('flags', '');
let BEFORE = has('before');
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());
const MIRROR = mirrorWanted();
const MIN = { digest: 1, hold: 8, views: 4, outing: 5, keys: 5 };

// ---------------------------------------------------------------- the record
let checks = [], pageErrors = [], consoleLines = [];
const judge = (name, ok, text) => { checks.push({ name, judged: true, ok: !!ok, text: String(text ?? '') }); console.log(`  ${ok ? 'yes ' : 'NO  '} ${name}: ${text ?? ''}`); return !!ok; };
const note = (name, text) => { checks.push({ name, judged: false, ok: null, text: String(text ?? '') }); console.log(`  note ${name}: ${text ?? ''}`); };
const fresh = () => ({ script: 'verb-frame', part, url, flags: FLAGS || null, before: BEFORE, at: new Date().toISOString(), where, evidence: 'synthetic: this script, by real presses and real keys in a headless browser; no person', served: null, checks, stills: [], samples: null });
let result = fresh();
let stillN = 0, mirrored = false;
/** a part of a bundle: its own flags, its own folder, its own record */
function begin(p, d, flags, before) {
  part = p; dir = d; FLAGS = flags; BEFORE = before;
  if (existsSync(resolve(dir, 'result.json')) || (existsSync(dir) && readdirSync(dir).length)) throw new Error(`${dir} is not empty: a record is never written over`);
  mkdirSync(resolve(dir, 'stills'), { recursive: true });
  checks = []; pageErrors = []; consoleLines = []; stillN = 0; mirrored = false;
  result = fresh();
}
function finish(extra = {}) {
  Object.assign(result, extra);
  result.pageErrors = pageErrors.slice(0, 12); result.console = consoleLines.slice(0, 40);
  if (!result.class) {
    const judged = checks.filter((c) => c.judged), failed = judged.filter((c) => c.ok === false);
    if (failed.length) { result.ok = false; result.verdict = `FAIL: ${failed.map((c) => c.name).join('; ')}`.slice(0, 900); }
    else if (judged.length < (MIN[part] ?? 3) && !(BEFORE && part === 'hold')) { result.class = 'harness'; result.outcome = `only ${judged.length} checks were made (${MIN[part]} at the least are this part's): the script did not get through it`; }
    else { result.ok = true; result.verdict = `PASS: ${judged.length} of ${judged.length} checks${BEFORE ? ' (a BEFORE run: the hold itself is recorded, not judged)' : ''}`; }
  }
  writeFileSync(resolve(dir, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
  console.log(`[verb-frame ${part}] ${result.verdict ?? `${result.class}: ${result.outcome}`}`);
  return result.ok === true ? 0 : result.ok === false ? 1 : result.class === 'harness' ? 6 : result.class === 'environment' ? 5 : 4;
}
const brief = (o, n = 520) => JSON.stringify(o).slice(0, n);
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const r2 = (v) => (typeof v === 'number' ? +v.toFixed(2) : v);

// ---------------------------------------------------------------- the page
const F = (page) => page.frameLocator('.ba-astra iframe');
async function open(context, query) {
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { const t = m.text(); if (m.type() === 'error' && !/favicon|Failed to load resource/.test(t)) consoleLines.push(`${m.type()}: ${t.slice(0, 260)}`); });
  const q = ['noAudio', 'noCamera', 'noSave', query, FLAGS].filter(Boolean).join('&');
  const address = `${url.replace(/\/$/, '')}/?${q}`;
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__ARCADE)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  result.address = result.address ?? address;
  await page.evaluate(() => {
    window.__VERB_BUS = [];
    try { window.__ARCADE.kernel.bus.onAny((e) => { if (window.__VERB_BUS.length < 9000 && /^(outing:|ending:|trial:|kick$|surge:|burst$|air:|entry$|dive:|jump$|event:|current:)/.test(e.type)) window.__VERB_BUS.push({ type: e.type, ms: Math.round(e.ms), d: (() => { try { return JSON.parse(JSON.stringify(e.data, (k, v) => (typeof v === 'string' && v.length > 60 ? v.slice(0, 60) : v))); } catch (x) { return null; } })() }); }); } catch (e) { window.__VERB_BUS_ERROR = String(e && e.message); }
  }).catch(() => {});
  return page;
}
/** the default interface: Astra's frame, on Today */
async function bootDefault(context, query = '') {
  const page = await open(context, ['today=1', query].filter(Boolean).join('&'));
  const up = '!!window.__GLASS && window.__GLASS.mode === "astra" && !!window.__GLASS.astra && window.__GLASS.astra.isShown';
  const cameUp = await page.waitForFunction(up, null, { timeout: 90000 }).then(() => true).catch(() => false);
  const iface = await page.evaluate(() => ({ layer: !!window.__GLASS, mode: window.__GLASS ? window.__GLASS.mode ?? null : null, frame: !!document.querySelector('.ba-astra iframe') }));
  await page.waitForTimeout(1500);
  result.interface = iface;
  return { page, cameUp, iface };
}
/** the bay alone (the interface off by address), started as a player's press on the engine's own start screen starts it */
async function bootPlain(context, query) {
  const page = await open(context, ['uiOff', query].filter(Boolean).join('&'));
  await page.waitForFunction(() => { const x = document.querySelector('.tw-start'); return !!x && !x.hidden && x.classList.contains('is-on'); }, null, { timeout: 20000 }).catch(() => {});
  if (await page.locator('.tw-start').first().isVisible().catch(() => false)) await page.locator('.tw-start').click({ timeout: 8000 }).catch(() => {});
  else await page.evaluate(() => { const x = document.querySelector('.tw-start'); if (x) x.click(); }).catch(() => {});
  await page.waitForTimeout(2500);
  if (MIRROR) { result.mirror = await page.evaluate(installMirror, { fps: 8 }).catch((e) => ({ error: String(e.message || e) })); mirrored = true; await page.waitForTimeout(1200); }
  return page;
}
async function still(page, name) {
  const file = `${String(++stillN).padStart(2, '0')}-${name}.jpg`;
  try {
    if (MIRROR && !mirrored) { mirrored = true; result.mirror = await page.evaluate(installMirror, { fps: 8 }).catch((e) => ({ error: String(e.message || e) })); await page.waitForTimeout(900); }
    if (MIRROR) { await page.evaluate(mirrorFresh).catch(() => -1); await page.waitForTimeout(120); }
    await page.screenshot({ path: join(resolve(dir, 'stills'), file), type: 'jpeg', quality: 88 }); result.stills.push(file);
  } catch (e) { /* a picture is evidence, not a check */ }
  return file;
}
/** everything this script reads, in one look */
const look = (page) => page.evaluate(() => {
  const safe = (f) => { try { return f(); } catch (e) { return null; } };
  const A = window.__ARCADE, app = window.__app, d = window.__TIDEWATER_DOLPHIN.state();
  const S = safe(() => A.state(['session', 'clock', 'current', 'outing', 'mode', 'card', 'ui', 'verb', 'endingBeat', 'ending', 'bay', 'hud'])) || {};
  const r3 = (v) => (typeof v === 'number' ? +v.toFixed(3) : v);
  const cam = safe(() => { const c = app.camera, e = c.matrixWorldInverse.elements; return { x: r3(c.position.x), y: r3(c.position.y), z: r3(c.position.z), yaw: r3(Math.atan2(-e[2], -e[10])), pitch: r3(Math.asin(Math.max(-1, Math.min(1, -e[6])))), fov: c.fov }; });
  const water = safe(() => ({ atCamera: typeof app.cameraWaterHeight === 'number' ? r3(app.cameraWaterHeight) : null, live: !!(app.query && app.query.cpuValid) }));
  const rigCam = safe(() => { const c = window.__TIDEWATER_DOLPHIN.camera(); return { state: c.state, style: c.style, x: r3(c.x), y: r3(c.y), z: r3(c.z), eyeAboveWaterM: r3(c.eyeAboveWaterM) }; });
  const ui = S.ui || {}, a = ui.astra || null, v = S.verb || null, cur = S.current || {}, out = S.outing || {};
  const dir = safe(() => A.director || A.current || null);
  return {
    wall: r3(performance.now() / 1000), x: r3(d.x), y: r3(d.y), z: r3(d.z), yaw: r3(d.yaw), speed: r3(d.speed), phase: d.phase, simT: r3(d.time), kicks: d.kickCount, source: d.source, depthHere: r3(d.depthHere),
    shotStats: v && v.shotStats ? v.shotStats.last : null, leap: v ? v.leap : null,
    playSec: r3(S.session && S.session.playSec), swimM: r3(S.session && S.session.distanceM && S.session.distanceM.swim), clockT: r3(S.clock && S.clock.t),
    card: S.card ?? null, pauses: safe(() => !!A.kernel.hud.card.pauses), page: a ? a.page : null, mode: S.mode ?? null,
    verb: v ? { tier: v.tier, surge: v.surge, kicks: v.kicks, hold: v.hold ?? null, trial: v.trial ?? null, trialDue: v.trialDue ?? null, cue: v.cue, cal: v.cal ?? null, shot: v.shot, leaps: v.leaps, launching: v.launching, inAir: v.inAir } : null,
    beat: S.endingBeat ?? null, cam, water, rigCam,
    clock: safe(() => (dir && dir.clock ? dir.clock() : null)), cur: { phase: cur.phase ?? null, kind: cur.kind ?? null, event: cur.event ?? null, run: cur.run ?? null, aim: cur.aim ?? null, to: cur.to ?? null, t: cur.t ?? null },
    evNumber: safe(() => { const n = A.kernel.hud.number.entries().find(([key]) => key === 'event'); return n && n[1] ? { label: n[1].label ?? null, value: n[1].value ?? null, unit: n[1].unit ?? null, cue: n[1].cue ?? '' } : null; }),
    finishes: out.finishes ?? null, world: out.world ?? null, hour: out.hour ?? null, last: out.last ? { by: out.last.by, finish: out.last.finish, plannedSec: out.last.plannedSec, ranSec: out.last.ranSec, view: out.last.view } : null,
    ending: S.ending ? { title: S.ending.title, outing: S.ending.outing } : null,
    has: { setHold: safe(() => typeof A.verb.setHold === 'function'), cancelTrial: safe(() => typeof A.verb.cancelTrial === 'function'), endingBeat: safe(() => typeof A.endingBeat.holdMs === 'function') },
    terrain: safe(() => app.terrainData.size ?? null),
  };
});
async function until(page, test, ms) {
  const t0 = Date.now(); let s = await look(page);
  while (!test(s) && Date.now() - t0 < ms) { await page.waitForTimeout(120); s = await look(page); }
  return { s, took: (Date.now() - t0) / 1000, held: !!test(s) };
}
const bus = (page, re) => page.evaluate((src) => (window.__VERB_BUS || []).filter((e) => new RegExp(src).test(e.type)), re.source);
const tap = async (page, key, ms = 100) => { await page.keyboard.down(key); await page.waitForTimeout(ms); await page.keyboard.up(key); };
async function launchOuting(page) {
  const b = F(page).locator('section.daily .row.launch button', { hasText: /^(Swim|Row|Fly)$/ }).first();
  const label = (await b.innerText({ timeout: 8000 }).catch(() => '')).trim();
  await b.click({ timeout: 8000 });
  const r = await until(page, (s) => s.page === 'Play' && s.card === 'none', 15000);
  return { label, ...r };
}
/** the page's own replay digest: a fresh simulation at the spawn, over this world's sea bed */
const digestOf = (page) => page.evaluate(() => {
  const script = [
    { steps: 240, intent: { swim: 1 } }, { steps: 1, intent: { kicks: 2, kickAmp: 0.9, kickRate: 1.4 } }, { steps: 240, intent: { swim: 0.6, roll: 0.7 } },
    { steps: 300, intent: { depthTrim: 1, swim: 1 } }, { steps: 240, intent: { burst: true, pitch: -1 } }, { steps: 360, intent: {} },
    { steps: 600, intent: { burst: true } }, { steps: 200, intent: { brake: true } }, { steps: 300, intent: { autopilot: true } },
    { steps: 300, intent: { depthTrim: -1, pitch: 0.5, swim: 1 } }, { steps: 900, intent: { swim: 1, roll: -0.4, kicks: 0 } },
  ];
  const fnv = (s) => { let h = 0x811c9dc5; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16).padStart(8, '0'); };
  const T = window.__TIDEWATER_DOLPHIN.test;
  const a = T.runScript(script, true), b = T.runScript(script, false);
  return { withObstacles: fnv(a), bare: fnv(b), last: a.split('|').pop(), segments: a.split('|').length, terrain: window.__app.terrainData.size ?? null };
});

// ---------------------------------------------------------------- digest
async function partDigest(context) {
  const page = await bootPlain(context, '');
  const d = await digestOf(page);
  result.samples = d;
  judge('the page computed the swim simulation\'s replay digest (a fresh simulation over this world\'s own sea bed, eleven segments)', d && d.segments === 11 && /^[0-9a-f]{8}$/.test(d.withObstacles), brief(d));
}

// ---------------------------------------------------------------- hold
async function partHold(context) {
  const armed = /(^|&)menuHold(&|$)/.test(FLAGS);
  const b = await bootDefault(context); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame), on Today', b.cameUp && b.iface.frame && b.iface.mode === 'astra', brief(b.iface))) return;
  let s = await look(page);
  note('this build', `world terrain ${s.terrain}; verb.setHold ${s.has.setHold}, cancelTrial ${s.has.cancelTrial}, endingBeat ${s.has.endingBeat}; the hold is "${s.verb ? s.verb.hold : 'not said'}" (${armed ? 'armed by ?menuHold' : 'not armed: the build as it is'})`);
  const P = result.samples = { armed, today: {}, menu: {} };
  const d0 = await digestOf(page);
  P.digestBefore = d0;

  // ---- Today, before the first start: the bay is held by the same card
  const t0 = await look(page); await page.waitForTimeout(4000); const t1 = await look(page);
  P.today = { card: t0.card, pauses: t0.pauses, page: t0.page, from: { x: t0.x, z: t0.z, speed: t0.speed, simT: t0.simT }, to: { x: t1.x, z: t1.z, speed: t1.speed, simT: t1.simT }, movedM: r2(Math.hypot(t1.x - t0.x, t1.z - t0.z)), simRanS: r2(t1.simT - t0.simT) };
  if (armed && !BEFORE) judge('on Today before the first start the dolphin is held: four seconds on it is where it was, with the speed it had, and its simulation has not been stepped', t0.pauses === true && P.today.movedM < 0.02 && t1.speed === t0.speed && P.today.simRanS === 0, brief(P.today));
  else note('on Today before the first start (not held in this build)', brief(P.today));

  // ---- on the water
  const L = await launchOuting(page);
  judge('Today\'s own button launches the outing', L.held, `"${L.label}" → page ${L.s.page}, card ${L.s.card}`);
  await page.waitForTimeout(1500);
  for (let i = 0; i < 14; i++) { await tap(page, 'Space', 110); await page.waitForTimeout(330); }
  const before = await look(page);
  await page.waitForTimeout(500);
  const half = await look(page); // what half a second of ordinary play moves, for scale
  await tap(page, 'Escape');
  const O = await until(page, (x) => x.pauses === true, 4000);
  const opened = O.s, under = [];
  for (let i = 0; i < 12; i++) { await page.waitForTimeout(500); under.push(await look(page)); }
  // keys a player might press behind the menu: a kick, a dive held and let go (the keyboard's burst), a turn
  await tap(page, 'Space', 110); await page.waitForTimeout(250); await tap(page, 'KeyC', 500); await page.waitForTimeout(250); await tap(page, 'KeyD', 300); await page.waitForTimeout(350);
  const afterKeys = await look(page);
  await tap(page, 'Escape');
  const C = await until(page, (x) => x.pauses !== true && x.page === 'Play', 4000);
  const closed = C.s;
  await page.waitForTimeout(500); const plusHalf = await look(page);
  await page.waitForTimeout(2500); const plus3 = await look(page);
  const pick = (x) => ({ x: x.x, z: x.z, y: x.y, yaw: x.yaw, speed: x.speed, simT: x.simT, kicks: x.kicks, swimM: x.swimM, playSec: x.playSec, page: x.page, pauses: x.pauses, surge: x.verb ? x.verb.surge : null, tier: x.verb ? x.verb.tier : null, verbKicks: x.verb ? x.verb.kicks : null, hold: x.verb ? x.verb.hold : null, phase: x.phase, launching: x.verb ? x.verb.launching : null });
  const last = under[under.length - 1];
  const M = P.menu = {
    before: pick(before), halfSecondOfPlayM: r2(Math.hypot(half.x - before.x, half.z - before.z)), opened: pick(opened), underLast: pick(last), afterKeys: pick(afterKeys), closed: pick(closed), plusHalf: pick(plusHalf), plus3: pick(plus3),
    underS: r2(afterKeys.wall - opened.wall),
    movedUnderM: r2(Math.hypot(afterKeys.x - opened.x, afterKeys.z - opened.z)), turnedUnderRad: r2(Math.abs(wrap(afterKeys.yaw - opened.yaw))), speedOpened: opened.speed, speedAtClose: closed.speed,
    simRanUnderS: r2(afterKeys.simT - opened.simT), swimCreditedM: r2(closed.swimM - opened.swimM), swimHeldM: r2(afterKeys.swimM - opened.swimM), movedSinceCloseM: r2(Math.hypot(closed.x - afterKeys.x, closed.z - afterKeys.z)), kicksUnder: afterKeys.kicks - opened.kicks, verbKicksUnder: afterKeys.verb && opened.verb ? afterKeys.verb.kicks - opened.verb.kicks : null,
    surgeOpened: opened.verb ? opened.verb.surge : null, surgeAtClose: closed.verb ? closed.verb.surge : null,
    movedInHalfSecondAfterM: r2(Math.hypot(plusHalf.x - closed.x, plusHalf.z - closed.z)),
  };
  judge('Escape opens the menu and it holds the bay (the kernel\'s card pauses)', O.held && opened.page !== 'Play', `page "${opened.page}", card ${opened.card}, after ${O.took} s`);
  if (armed && !BEFORE) {
    judge('under the menu the dolphin is where it was when the menu opened: it has not moved or turned in six seconds, whatever was pressed', M.movedUnderM < 0.02 && M.turnedUnderRad < 0.002, `${M.underS} s under the menu: moved ${M.movedUnderM} m, turned ${M.turnedUnderRad} rad (half a second of play before it moved ${M.halfSecondOfPlayM} m)`);
    judge('its simulation was not stepped (its own clock stood still) and every figure of it is the same', M.simRanUnderS === 0 && afterKeys.speed === opened.speed && afterKeys.y === opened.y && afterKeys.kicks === opened.kicks, `sim time ${opened.simT} → ${afterKeys.simT}; speed ${opened.speed} → ${afterKeys.speed}; depth ${opened.y} → ${afterKeys.y}; kicks ${opened.kicks} → ${afterKeys.kicks}`);
    // (the first look after the close is some tenths of a second after it, and the dolphin is moving again: what may be credited is what it has moved SINCE)
    judge('no distance was credited for the time under the menu: at the first look after the close the session has gained what the dolphin has moved since the close, and no more', M.swimHeldM === 0 && Math.abs(M.swimCreditedM - M.movedSinceCloseM) < 0.3, `swum ${opened.swimM} m at the opening and ${afterKeys.swimM} m at the last look under the menu; ${closed.swimM} m at the first look after the close, by when it had moved ${M.movedSinceCloseM} m from where it was held (credited ${M.swimCreditedM} m). Candidate A: 49.8 → 68.4, 17.6 m of it travelled under the menu`);
    judge('the verb took nothing behind the menu: no kick counted, the surge as it was, no dive begun and nothing launched by the C that was held and let go', M.verbKicksUnder === 0 && M.surgeOpened === afterKeys.verb.surge && afterKeys.verb.launching === false && afterKeys.phase === 'swim' && afterKeys.verb.hold === 'held', `verb kicks ${opened.verb.kicks} → ${afterKeys.verb.kicks}; surge ${M.surgeOpened} → ${afterKeys.verb.surge}; hold "${afterKeys.verb.hold}"`);
    judge('on closing it carries on with the speed it had: the same speed at the first look, and moving again at once', Math.abs(closed.speed - opened.speed) < 0.6 && M.movedInHalfSecondAfterM > 0.25 * Math.max(0.5, opened.speed) * 0.5 && plusHalf.verb.hold === 'armed', `speed ${opened.speed} m/s at the opening, ${closed.speed} at the first look after the close (${r2(closed.wall - afterKeys.wall)} s after the last look under it), ${plusHalf.speed} half a second on having moved ${M.movedInHalfSecondAfterM} m`);
    const bursts = await bus(page, /^(burst|air:start|dive:start)$/);
    judge('nothing of the verb was published from behind the menu (no dive, burst or leap), and none follows the close', bursts.filter((e) => e.ms >= opened.wall * 1000 - 50).length === 0 && plus3.phase === 'swim', `events since the opening: ${brief(bursts.filter((e) => e.ms >= opened.wall * 1000 - 50).map((e) => e.type))}`);
  } else {
    note('under the menu, in this build as it is (recorded, not judged)', `${M.underS} s under the menu: moved ${M.movedUnderM} m, turned ${M.turnedUnderRad} rad; speed ${opened.speed} → ${afterKeys.speed} m/s; sim time ran ${M.simRanUnderS} s; distance credited at the close ${M.swimCreditedM} m; verb kicks ${M.verbKicksUnder}; surge ${M.surgeOpened} → ${afterKeys.verb ? afterKeys.verb.surge : '?'}; phase ${afterKeys.phase}`);
  }
  judge('the session\'s play clock stood still under the menu (as before: the kernel\'s own hold)', Math.abs(afterKeys.playSec - opened.playSec) < 0.05, `${opened.playSec} → ${afterKeys.playSec}`);

  // ---- the replay digest is what it was before any of it (the page's own, a fresh simulation)
  const d1 = await digestOf(page);
  P.digestAfter = d1;
  judge('the swim simulation\'s replay digest, computed by the page, is the same after all of that as before it', d1.withObstacles === d0.withObstacles && d1.bare === d0.bare, `${d0.withObstacles} / ${d0.bare} before; ${d1.withObstacles} / ${d1.bare} after (compare with the digest part on candidate A in the same world)`);

  // ---- 07's request: a sea trial that can be called off
  if (s.has.cancelTrial) {
    const T = await page.evaluate(async () => {
      const V = window.__ARCADE.verb, st = () => window.__ARCADE.state(['verb']).verb;
      const cal0 = JSON.stringify(V.calibration()), due0 = V.trialDue();
      const none = V.cancelTrial();
      V.recalibrate();
      await new Promise((r) => setTimeout(r, 600));
      const during = { active: V.trialActive(), trial: st().trial, cue: st().cue };
      const n0 = window.__VERB_BUS.length;
      const ok = V.cancelTrial();
      await new Promise((r) => setTimeout(r, 600));
      const after = { active: V.trialActive(), trial: st().trial, cue: st().cue, due: V.trialDue() };
      return { none, during, ok, after, said: window.__VERB_BUS.slice(n0).filter((e) => /^trial:/.test(e.type)).map((e) => ({ type: e.type, d: e.d })), calSame: JSON.stringify(V.calibration()) === cal0, source: V.calibration().source, due0 };
    });
    P.trial = T;
    judge('a sea trial that is running can be called off: `cancelTrial()` answers true, the trial is gone, `trial:cancel` is said once, the calibration is what it was, and with none running it answers false', T.none === false && T.during.active === true && T.ok === true && T.after.active === false && T.after.trial === null && T.said.length === 1 && T.said[0].type === 'trial:cancel' && T.calSame, brief(T, 700));
    note('after a trial is called off', `calibration source "${T.source}"; trialDue before ${T.due0}, after ${T.after.due} (a trial the player called off is not sprung on them again in this visit; recalibrate() starts one when asked)`);
  } else note('cancelTrial', 'not in this build');
  await still(page, 'after');
  judge('nothing was thrown in the page', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 300) || 'none');
}

// ---------------------------------------------------------------- views
const moodFor = (hours) => { const fits = (h) => hours.some(([lo, hi]) => h >= lo && h <= hi); return fits(12.6) ? 'noon' : fits(17.4) ? 'evening' : fits(21.6) ? 'moonlit' : fits(12.2) ? 'overcast' : 'noon'; };
async function partViews(context) {
  const first = await bootPlain(context, '');
  let s = await look(first);
  const all = s.finishes || [];
  // every place an outing may end at in this world that has a view to face: 08's five first, then the director's own (the point, home at the float, the others)
  const only = opt('only', '');
  const want = [...all.filter((f) => f.authored), ...all.filter((f) => !f.authored)].filter((f) => typeof f.face === 'number' && (!only || only.split(',').includes(f.id)));
  judge('this build has the ending beat, and the director has finishing places with a view in this world', s.has.endingBeat === true && want.length >= 1, `world ${s.world}; the ending beat ${brief(s.beat, 200)}; places: ${all.map((f) => `${f.id}${f.authored ? '*' : ''}`).join(', ')}`);
  await first.close().catch(() => {});
  if (!want.length || !s.has.endingBeat) return;
  const rows = [];
  for (const f of want) {
    const mood = moodFor(f.hours), deg = +((f.face * 180) / Math.PI).toFixed(1);
    // where an outing that ends there leaves the dolphin: three metres short of the place, on its heading (02: Outing.ts HOME_REACHED_M)
    const bx = +(f.x - Math.sin(f.face) * 3).toFixed(1), bz = +(f.z - Math.cos(f.face) * 3).toFixed(1);
    const page = await bootPlain(context, `bayMood=${mood}&bayStart=${bx},${bz},${deg}`);
    await page.waitForTimeout(2500);
    const tag = f.id.replace(/[^a-z0-9]+/gi, '-');
    const a = await look(page);
    // (a build from before `viewFor` has `eyeFor`, which says above or under and nothing of height or tilt)
    const view = await page.evaluate((id) => { try { const B = window.__ARCADE.endingBeat; return B.viewFor ? B.viewFor(id) : { from: B.eyeFor(id), eyeM: null, upDeg: null, said: 'a build from before finish.look was read' }; } catch (e) { return null; } }, f.id);
    const eye = view ? view.from : null;
    const row = { id: f.id, eye, view, at: [f.x, f.z], face: f.face, mood, hour: a.hour, before: { cam: a.cam, waterAtCamera: a.water ? a.water.atCamera : null, underM: a.cam && a.water ? r2(a.water.atCamera - a.cam.y) : null, offViewDeg: a.cam ? Math.round(Math.abs(wrap(a.cam.yaw - f.face)) * 57.3) : null, dolphin: { x: a.x, y: a.y, z: a.z, yaw: a.yaw } } };
    row.before.still = await still(page, `${tag}-before-as-the-game-shows-it-now`);
    // THE BEAT ITSELF, as an outing that ended here just now makes it (no card is put up, so it ends by itself)
    const r0 = await page.evaluate((id) => { const t = performance.now(); let ok; try { ok = window.__ARCADE.endingBeat.rehearse(id); } catch (e) { ok = String(e && e.message); } return { ok, t, holdMs: (() => { try { return window.__ARCADE.endingBeat.holdMs(); } catch (e) { return null; } })() }; }, f.id);
    row.begun = r0.ok; row.holdMsAtStart = r0.holdMs;
    const samples = []; let u = null, shotAfter = false, gone = null;
    const t0 = Date.now();
    while ((Date.now() - t0) / 1000 < 10.5) {
      const x = await look(page), t = r2((Date.now() - t0) / 1000);
      samples.push({ t, y: x.cam ? x.cam.y : null, above: x.cam && x.water ? r2(x.cam.y - x.water.atCamera) : null, w: x.beat && x.beat.lift ? x.beat.lift.w : null, lift: x.beat && x.beat.lift ? x.beat.lift.active : null, phase: x.beat ? x.beat.phase : null, holdLeftS: x.beat ? x.beat.holdLeftS : null });
      // the picture of the held view: once the rise is over (3.3 s in; an `under` view is held from the first moment)
      if (!shotAfter && t >= (eye === 'under' ? 1.2 : 3.3)) { shotAfter = true; u = x; row.afterStill = await still(page, eye === 'under' ? `${tag}-the-ending-beat-holds-this-view-under-the-water` : `${tag}-after-the-ending-beat`); }
      if (shotAfter && x.beat && x.beat.phase === 'idle' && x.beat.lift && !x.beat.lift.active) { gone = t; break; }
      await page.waitForTimeout(200);
    }
    const said = await page.evaluate((t) => (window.__VERB_BUS || []).filter((e) => /^ending:/.test(e.type) && e.ms >= t - 5).map((e) => ({ type: e.type, afterS: +((e.ms - t) / 1000).toFixed(2), d: e.d })), r0.t);
    row.said = said; row.goneAtS = gone;
    u = u ?? await look(page);
    row.after = { cam: u.cam, waterAtCamera: u.water ? u.water.atCamera : null, aboveM: u.cam && u.water ? r2(u.cam.y - u.water.atCamera) : null, offViewDeg: u.cam ? Math.round(Math.abs(wrap(u.cam.yaw - f.face)) * 57.3 * 10) / 10 : null, pitchDeg: u.cam ? Math.round(u.cam.pitch * 573) / 10 : null, lift: u.beat ? u.beat.lift : null, beat: u.beat ? { phase: u.beat.phase, lifted: u.beat.lifted, holdLeftS: u.beat.holdLeftS } : null, rise: samples, chase: u.rigCam, sameAsChase: u.cam && u.rigCam ? Math.hypot(u.cam.x - u.rigCam.x, u.cam.y - u.rigCam.y, u.cam.z - u.rigCam.z) < 0.02 : null };
    row.heldLeastAboveM = (() => { const h = samples.filter((p) => p.w === 1 && typeof p.above === 'number').map((p) => p.above); return h.length ? Math.min(...h) : null; })();
    // and afterwards: the chase camera again, for the ending beat only
    await page.waitForTimeout(600);
    const z = await look(page);
    row.back = { cam: z.cam, lift: z.beat ? z.beat.lift : null, chase: z.rigCam, sameAsChase: z.cam && z.rigCam ? Math.hypot(z.cam.x - z.rigCam.x, z.cam.y - z.rigCam.y, z.cam.z - z.rigCam.z) < 0.02 : null, underM: z.cam && z.water ? r2(z.water.atCamera - z.cam.y) : null };
    if (eye !== 'under') row.back.still = await still(page, `${tag}-back-down`);
    else {
      // for a person to compare: what the same place would show if the eye rose here too (it does not: the place's view is under the water)
      await page.evaluate((face) => { try { return window.__ARCADE.endingBeat.look(face); } catch (e) { return false; } }, f.face);
      await page.waitForTimeout(3300);
      row.ifLifted = { still: await still(page, `${tag}-if-the-eye-rose-here-instead-NOT-what-the-game-does`) };
      await page.evaluate(() => { try { window.__ARCADE.endingBeat.end(); } catch (e) { /* not there */ } });
      await page.waitForTimeout(1800);
    }
    rows.push(row);
    await page.close().catch(() => {});
  }
  // ---- a player who has asked their system for less motion: the rise with no turn, and slower (the first place again, arriving 25 degrees off its view)
  { const f = (rows.find((r) => r.eye !== 'under') ? want.find((w) => w.id === rows.find((r) => r.eye !== 'under').id) : want[0]), mood = moodFor(f.hours), off = 25, deg = +((f.face * 180) / Math.PI + off).toFixed(1);
    const bx = +(f.x - Math.sin(f.face) * 3).toFixed(1), bz = +(f.z - Math.cos(f.face) * 3).toFixed(1);
    const turned = async (reduced) => {
      const page = await bootPlain(context, `bayMood=${mood}&bayStart=${bx},${bz},${deg}`);
      if (reduced) await page.emulateMedia({ reducedMotion: 'reduce' });
      await page.waitForTimeout(2500);
      await page.evaluate((face) => { try { return window.__ARCADE.endingBeat.look(face); } catch (e) { return false; } }, f.face);
      await page.waitForTimeout(1400); const mid = await look(page);
      await page.waitForTimeout(2600); const x = await look(page);
      if (reduced) await still(page, `${f.id.replace(/[^a-z0-9]+/gi, '-')}-less-motion-no-turn`);
      await page.close().catch(() => {});
      return { gentle: x.beat ? x.beat.gentle : null, turnedDeg: x.beat && x.beat.lift ? x.beat.lift.turnedDeg : null, wAt1p4s: mid.beat && mid.beat.lift ? mid.beat.lift.w : null, aboveM: x.cam && x.water ? r2(x.cam.y - x.water.atCamera) : null, offViewDeg: x.cam ? Math.round(Math.abs(wrap(x.cam.yaw - f.face)) * 57.3) : null };
    };
    const plain = await turned(false), less = await turned(true);
    result.lessMotion = { place: f.id, arrivedOffDeg: off, plain, less };
    judge('arriving 25 degrees off the view, the beat turns the camera to it; for a player whose system asks for less motion it does not turn, rises more slowly, and still ends above the water', plain.gentle === false && Math.abs(plain.turnedDeg) >= 15 && plain.offViewDeg <= 4 && less.gentle === true && Math.abs(less.turnedDeg) < 1 && less.aboveM >= 1.0 && less.wAt1p4s < plain.wAt1p4s, brief(result.lessMotion, 600)); }
  result.samples = rows;
  const up = rows.filter((r) => r.eye !== 'under'), down = rows.filter((r) => r.eye === 'under');
  const saidOf = (r, type) => (r.said || []).find((e) => e.type === type);
  judge('before the beat the eye is under the water at every one of them (what 02 measured: a view above the surface is faced and not seen)', rows.every((r) => typeof r.before.underM === 'number' && r.before.underM > 0.15), brief(rows.map((r) => ({ id: r.id, underM: r.before.underM })), 700));
  note('from where each view is seen, and who said so (`place`: its owner\'s `finish.look`; `stand-in`: 01\'s list, for a place that does not say; `default`: above)', brief(rows.map((r) => ({ id: r.id, ...(r.view || {}) })), 1100));
  judge('the beat knows which views are above the water and which under it, and says so when it begins: `ending:view` with the place, its eye, whether the eye is lifted and how long the results are asked to wait', rows.every((r) => r.begun === true && saidOf(r, 'ending:view') && saidOf(r, 'ending:view').d.place === r.id && saidOf(r, 'ending:view').d.eye === r.eye && saidOf(r, 'ending:view').d.lifted === (r.eye !== 'under') && r.holdMsAtStart > 2000 && r.holdMsAtStart <= 4400), brief(rows.map((r) => ({ id: r.id, eye: r.eye, holdMs: r.holdMsAtStart, said: saidOf(r, 'ending:view') ? saidOf(r, 'ending:view').d : null })), 1100));
  if (up.length) {
    judge('at a place whose view is above the water the eye is lifted above the water at the camera (a metre and a half or more once it is up) and is never nearer than 0.8 m to it while the view is held', up.every((r) => r.after.aboveM >= 1.5 && r.heldLeastAboveM !== null && r.heldLeastAboveM >= 0.8), brief(up.map((r) => ({ id: r.id, aboveM: r.after.aboveM, leastWhileHeldM: r.heldLeastAboveM })), 700));
    judge('lifted, the camera looks along the place\'s view (within 4 degrees), tilted as the place asks where it says (within 2 degrees of its `finish.look.upDeg`) and a little above level where it does not', up.every((r) => r.after.offViewDeg !== null && r.after.offViewDeg <= 4 && (r.view && typeof r.view.upDeg === 'number' ? Math.abs(r.after.pitchDeg - r.view.upDeg) <= 2 : r.after.pitchDeg > 0 && r.after.pitchDeg <= 6)), brief(up.map((r) => ({ id: r.id, offViewDeg: r.after.offViewDeg, pitchDeg: r.after.pitchDeg, asked: r.view ? { said: r.view.said, eyeM: r.view.eyeM, upDeg: r.view.upDeg } : null })), 1100));
    judge('the rise is a rise: on the way up the eye\'s height does not fall back (a fifth of a metre is the swell under it), and nothing jumps (no more than 1.1 m between looks a quarter of a second apart)', up.every((r) => { const a = r.after.rise.filter((p) => p.t <= 2.4 && typeof p.y === 'number'); return a.every((p, i) => i === 0 || (p.y >= a[i - 1].y - 0.2 && Math.abs(p.y - a[i - 1].y) <= 1.1 * Math.max(1, (p.t - a[i - 1].t) / 0.25))); }), brief(up.map((r) => ({ id: r.id, y: r.after.rise.filter((p) => p.t <= 2.6).map((p) => p.y) })), 900));
    judge('the results are let through when the view has been held (`ending:ready`, 3.6 to 4.8 s after the ending: the rise, then the hold), and with no card on the screen the eye then comes back down to the chase camera exactly, under the water again', up.every((r) => saidOf(r, 'ending:ready') && saidOf(r, 'ending:ready').afterS >= 3.6 && saidOf(r, 'ending:ready').afterS <= 4.8 && r.goneAtS !== null && r.back.lift && r.back.lift.active === false && r.back.sameAsChase === true && r.back.underM > 0.1), brief(up.map((r) => ({ id: r.id, readyAfterS: saidOf(r, 'ending:ready') ? saidOf(r, 'ending:ready').afterS : null, goneAtS: r.goneAtS, sameAsChase: r.back.sameAsChase, underM: r.back.underM })), 900));
  }
  if (down.length) judge('at a place whose view is under the water nothing is lifted: the camera is the chase camera throughout, under the water, and the results are let through after the hold alone (2.2 to 2.9 s)', down.every((r) => r.after.sameAsChase === true && r.after.rise.every((p) => p.lift === false && (p.above === null || p.above < 0)) && saidOf(r, 'ending:ready') && saidOf(r, 'ending:ready').afterS >= 2.2 && saidOf(r, 'ending:ready').afterS <= 2.9), brief(down.map((r) => ({ id: r.id, sameAsChase: r.after.sameAsChase, readyAfterS: saidOf(r, 'ending:ready') ? saidOf(r, 'ending:ready').afterS : null, highestEyeOverWaterM: Math.max(...r.after.rise.map((p) => (typeof p.above === 'number' ? p.above : -9))) })), 700));
  judge('pictures of each were taken (for a person: whether the view is the one the place\'s author meant is theirs to say)', result.stills.length >= rows.length * 3, `${result.stills.length} stills of ${rows.length} places (${up.length} with a view above the water, ${down.length} under it)`);
  note('what this part is not', 'the dolphin is PUT where an ending leaves it (08\'s ?bayStart), with the interface off (?uiOff) and the hour set (?bayMood), and the beat is begun by its own `rehearse(place)`, which is what `outing:end` calls; a whole outing ending by itself is the outing part');
  judge('nothing was thrown in the page', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 300) || 'none');
}

// ---------------------------------------------------------------- outing
async function partOuting(context) {
  const b = await bootDefault(context); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame), on Today', b.cameUp && b.iface.frame && b.iface.mode === 'astra', brief(b.iface))) return;
  let s = await look(page);
  note('this build', `world terrain ${s.terrain}; endingBeat ${s.has.endingBeat}; the hold "${s.verb ? s.verb.hold : '?'}"; finishing places ${brief((s.finishes || []).map((f) => f.id), 300)}`);
  // the picture: on the box the bay is never presented; the lab's mirror reads the engine's finished frame back and Astra is given it as its scene (07's own remount)
  if (MIRROR) {
    result.mirror = await page.evaluate(installMirror, { fps: 30 }).catch((e) => ({ error: String(e.message || e) })); mirrored = true;
    result.remount = await page.evaluate(async () => { try { await window.__GLASS.astra.remount(document.querySelector('#fly-mirror') ?? undefined); return 'remounted on the mirror'; } catch (e) { return String(e && e.message); } }).catch((e) => String(e));
    await page.waitForTimeout(2500);
  }
  const t0Epoch = Date.now();
  let cap = null;
  try { cap = await startCapture({ context, page, outDir: resolve(dir), width: 1440, height: 900, t0Epoch, maxSeconds: 840 }); } catch (e) { note('the recording', `could not be started: ${String(e.message || e).slice(0, 200)}`); }
  await page.waitForTimeout(1500);
  const L = await launchOuting(page);
  const launchedAt = (Date.now() - t0Epoch) / 1000;
  judge('Today\'s own button launches the outing', L.held, `"${L.label}" → page ${L.s.page}`);
  // swim along the light by the keyboard: Space held, A or D toward the director's aim
  const looks = []; let down = null, sign = 0, probe = null, endedAt = null, lastEach = -1, firstLift = null, lastLook = null, cardAt = null, resultsAt = null;
  // the verb's own events, when the director runs one: played with the keys a desk has (C held is the squat, letting go the burst)
  const evSeen = {}; let cDown = false, cAt = 0, spaceDown = true, evWas = null;
  const setC = async (on) => { if (on !== cDown) { if (on) await page.keyboard.down('KeyC'); else await page.keyboard.up('KeyC'); cDown = on; cAt = Date.now(); } };
  const setSpace = async (on) => { if (on !== spaceDown) { if (on) await page.keyboard.down('Space'); else await page.keyboard.up('Space'); spaceDown = on; } };
  const t0 = Date.now();
  await page.keyboard.down('Space');
  try {
    // (thirteen minutes: a Dip's plan is not always the 490 s of the first one played. `verb-b56b6afa-outings-01`'s
    // outing to the meadow was given up by this script at nine minutes with 78 s still on the outing's own clock)
    while ((Date.now() - t0) / 1000 < 13 * 60) {
      s = await look(page);
      const t = (Date.now() - t0) / 1000;
      if (s.beat && s.beat.lift && s.beat.lift.active && firstLift === null) firstLift = { t: r2(t), phase: s.beat.phase, place: s.beat.place, x: s.x, z: s.z };
      if (s.card === 'ending' && cardAt === null) cardAt = r2(t);
      if (Math.floor(t) !== lastEach) { lastEach = Math.floor(t); looks.push({ t: Math.round(t), x: s.x, z: s.z, sp: s.speed, phase: s.cur.phase, kind: s.cur.kind, to: s.cur.to, rem: s.clock ? s.clock.remainingSec : null, beat: s.beat ? s.beat.phase : null, w: s.beat && s.beat.lift ? s.beat.lift.w : null, camY: s.cam ? s.cam.y : null, page: s.page, card: s.card }); }
      if (s.card === 'ending' || (s.clock && s.clock.state === 'ended')) { endedAt = t; break; }
      if (s.page !== 'Play' || s.card !== 'none') { await page.waitForTimeout(150); continue; }
      // ---- an event of the verb's under the real director
      const ev = s.cur.run ? s.cur.run.id : null;
      if (ev !== evWas) { if (evWas && evSeen[evWas]) evSeen[evWas].endedAt = r2(t); evWas = ev; await setC(false); await setSpace(true); }
      if (ev && /^(breach-line|deep-hold|porpoise-sprint)$/.test(ev)) {
        const E = evSeen[ev] = evSeen[ev] ?? { beganAt: r2(t), numbers: [], said: null, still: null };
        const held = (Date.now() - cAt) / 1000;
        if (ev === 'deep-hold') { if (!cDown && held > 1.5) await setC(true); else if (cDown && held > 9) await setC(false); }
        else if (ev === 'breach-line') {
          // kicks to build the surge (Space tapped), then C held a moment and let go: a leap; again
          await setSpace(Math.floor(t * 2.5) % 2 === 0);
          if (!cDown && held > 5.5 && s.phase === 'swim') await setC(true); else if (cDown && held > 1.8) await setC(false);
        }
        if (s.cur.run && (E.numbers.length === 0 || E.numbers[E.numbers.length - 1] !== s.cur.run.number)) E.numbers.push(s.cur.run.number);
        if (s.evNumber) E.said = s.evNumber;
        if (!E.still && s.cur.run && s.cur.run.t > 6) E.still = await still(page, `event-${ev}`);
      }
      const aim = s.cur.aim;
      if (aim) {
        const err = wrap(Math.atan2(aim.x - s.x, aim.z - s.z) - s.yaw);
        if (sign === 0) {
          if (!probe) { probe = { yaw: s.yaw, at: Date.now() }; await page.keyboard.down('KeyD'); down = 'KeyD'; }
          else if (Date.now() - probe.at > 700) { const dy = wrap(s.yaw - probe.yaw); if (Math.abs(dy) > 0.02) sign = dy > 0 ? 1 : -1; else probe = { yaw: s.yaw, at: Date.now() }; }
        } else {
          const want = Math.abs(err) < 0.14 ? null : (err > 0) === (sign > 0) ? 'KeyD' : 'KeyA';
          if (want !== down) { if (down) await page.keyboard.up(down); if (want) await page.keyboard.down(want); down = want; }
        }
      } else if (down) { await page.keyboard.up(down); down = null; }
      await page.waitForTimeout(90);
    }
  } finally { if (down) await page.keyboard.up(down).catch(() => {}); await page.keyboard.up('Space').catch(() => {}); await page.keyboard.up('KeyC').catch(() => {}); }
  // ---- the ending beat: looked at ten times a second for nine seconds from the ending
  const beat = [];
  const e0 = Date.now();
  while ((Date.now() - e0) / 1000 < 9) {
    const x = await look(page);
    const t = r2((Date.now() - e0) / 1000);
    if (x.page && x.page !== 'Play' && resultsAt === null) resultsAt = t;
    beat.push({ t, page: x.page, card: x.card, pauses: x.pauses, phase: x.beat ? x.beat.phase : null, holdLeftS: x.beat ? x.beat.holdLeftS : null, w: x.beat && x.beat.lift ? x.beat.lift.w : null, above: x.cam && x.water ? r2(x.cam.y - x.water.atCamera) : null, camYaw: x.cam ? x.cam.yaw : null, x: x.x, z: x.z, sp: x.speed });
    lastLook = x;
    await page.waitForTimeout(100);
  }
  await still(page, 'nine-seconds-after-the-ending');
  // ---- the results put away: the eye comes back down, for the ending beat only (Today then holds the bay again)
  let after = null;
  if (lastLook && lastLook.page !== 'Play' && lastLook.card === 'ending') {
    try {
      await F(page).getByRole('button', { name: 'Done', exact: true }).first().click({ timeout: 8000 });
      const put = Date.now(); const down = [];
      while ((Date.now() - put) / 1000 < 4.5) { const x = await look(page); down.push({ t: r2((Date.now() - put) / 1000), page: x.page, card: x.card, pauses: x.pauses, phase: x.beat ? x.beat.phase : null, lift: x.beat && x.beat.lift ? x.beat.lift.active : null, w: x.beat && x.beat.lift ? x.beat.lift.w : null, above: x.cam && x.water ? r2(x.cam.y - x.water.atCamera) : null, sameAsChase: x.cam && x.rigCam ? Math.hypot(x.cam.x - x.rigCam.x, x.cam.y - x.rigCam.y, x.cam.z - x.rigCam.z) < 0.02 : null, x: x.x, z: x.z }); await page.waitForTimeout(150); }
      after = { down, last: down[down.length - 1] };
      await still(page, 'after-the-results-were-put-away');
    } catch (e) { after = { error: String(e && e.message).slice(0, 200) }; }
  }
  let video = null;
  if (cap) { try { await cap.stop(); video = await cap.finish(); result.capture = { ...cap.stats(), firstT: video.firstT, errors: video.errors }; } catch (e) { note('the recording', `could not be closed: ${String(e.message || e).slice(0, 200)}`); } }
  s = await look(page);
  const ends = await bus(page, /^outing:end$/), views = await bus(page, /^ending:(view|ready)$/), glide = await bus(page, /^outing:glide$/);
  const evEnds = await bus(page, /^event:(offer|accept|decline|end)$/);
  const O = result.samples = { afterResults: after, events: evSeen, eventBus: evEnds.map((e) => ({ type: e.type, d: e.d })), launchedAt: r2(launchedAt), endedAfterS: endedAt === null ? null : r2(endedAt), turnKey: sign, firstLift, cardAtS: cardAt, resultsAfterEndS: resultsAt, last: s.last, ending: s.ending, glide: glide.map((e) => e.d), endingEvents: views.map((e) => ({ type: e.type, d: e.d })), looks, beat };
  if (endedAt === null) { judge('the game ends the outing itself', false, `after ${Math.round((Date.now() - t0) / 1000)} s it had not ended: ${brief(looks.slice(-3))}`); return; }
  judge('the game ended the outing itself, once, with nobody pressing Finish', ends.length === 1 && s.last && (s.last.by === 'arrived' || s.last.by === 'time'), `ended ${Math.round(endedAt)} s after the launch, by "${s.last && s.last.by}" at ${s.last && s.last.finish}; planned ${s.last && s.last.plannedSec} s, ran ${s.last && s.last.ranSec} s`);
  // ---- K013: the verb's events through the real director
  { const mine = evEnds.filter((e) => e.type === 'event:end' && /^(breach-line|deep-hold|porpoise-sprint)$/.test(e.d && e.d.event));
    if (/(^|&)events=/.test(FLAGS)) judge('the director offered and ran the verb\'s own events in this outing, each to its end with its own number and unit', mine.length >= 1 && mine.every((e) => typeof e.d.number === 'number' && typeof e.d.unit === 'string'), `${brief(evEnds.map((e) => `${e.type} ${e.d && e.d.event}${e.type === 'event:end' ? ` ${e.d.number} ${e.d.unit} mark ${e.d.mark}` : ''}`), 500)}; what the interface was told while each ran: ${brief(Object.fromEntries(Object.entries(evSeen).map(([k2, v2]) => [k2, v2.said])), 400)}`);
    else note('events in this outing', brief(evEnds.map((e) => `${e.type} ${e.d && e.d.event}${e.type === 'event:end' ? ` ${e.d.number} ${e.d.unit} mark ${e.d.mark}` : ''}`), 500)); }
  const v = s.last ? s.last.view : null;
  note('the ending as the director recorded it (its camera figures are read at the ending\'s own frame)', brief(v, 700));
  if (s.has.endingBeat && !/(^|&)endCam=off(&|$)/.test(FLAGS)) {
    const up = beat.filter((p) => typeof p.above === 'number');
    const peak = up.length ? Math.max(...up.map((p) => p.above)) : null;
    judge('at the ending the ending beat ran: `ending:view` was said, and the eye came up above the water at the camera (a metre or more)', views.some((e) => e.type === 'ending:view') && peak !== null && peak >= 1.0, `events ${brief(views.map((e) => `${e.type} ${brief(e.d, 90)}`), 300)}; the eye's greatest height over the water in the nine seconds after: ${peak} m; first lift ${brief(firstLift)}`);
    const heldFor = beat.filter((p) => p.phase === 'hold').length / 10;
    note('the hold and the results', `the beat held for about ${heldFor} s after the ending; the interface left Play ${resultsAt === null ? 'not at all in nine seconds' : `${resultsAt} s after the ending`} (07's results come at once unless 07 waits for arcade.endingBeat.holdMs(): see the handoff); the card pauses the bay: ${beat.length ? beat[Math.min(5, beat.length - 1)].pauses : '?'}`);
    if (after && after.last) judge('when the results are put away the eye comes back down to the chase camera exactly (the lift gone within three seconds), while Today holds the bay again and the dolphin stays where it was', after.last.lift === false && after.last.sameAsChase === true && after.last.phase === 'idle' && after.down.some((p) => p.t <= 3.2 && p.lift === false), brief({ last: after.last, liftGoneAtS: (after.down.find((p) => p.lift === false) || {}).t ?? null, movedM: beat.length ? r2(Math.hypot(after.last.x - beat[beat.length - 1].x, after.last.z - beat[beat.length - 1].z)) : null }, 500));
    else note('the results put away', `not played: ${after && after.error ? after.error : 'the results were not on the screen nine seconds after the ending'}`);
    if (v && v.arrived && typeof v.face === 'number') {
      const facing = up.filter((p) => p.w !== null && p.w >= 0.99 && typeof p.camYaw === 'number').map((p) => Math.abs(wrap(p.camYaw - v.face)) * 57.3);
      judge('arrived at the finishing place, the lifted camera faces its view (within 6 degrees once it has settled)', facing.length > 0 && Math.min(...facing) <= 6, `place ${v.place}, face ${v.face}; least ${facing.length ? Math.min(...facing).toFixed(1) : '?'} degrees off it; the player arrived ${v.headingOffDeg} degrees off`);
    } else note('the view', `not an arrival at a place with a view (by "${s.last && s.last.by}"): the eye rises where it is`);
  } else note('the ending beat', 'not in this build, or switched off by address: the ending is as it was');
  // ---- the pieces of the recording a person looks at: the first thirty seconds, the last thirty, the ending
  if (video && video.video && endedAt !== null) {
    const firstS = (video.firstT || 0) / 1000; // (the run-clock time of the video's first frame, kept in milliseconds by the capture)
    const endOnVideo = launchedAt + endedAt - firstS;
    const cut = (name, from, len) => { const out = resolve(dir, name); const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-ss', String(Math.max(0, from).toFixed(2)), '-i', video.video, '-t', String(len), '-vf', 'scale=960:-2', '-c:v', 'libx264', '-crf', '30', '-preset', 'veryfast', '-an', out]); return r.status === 0 ? name : `failed: ${String(r.stderr).slice(0, 160)}`; };
    const sheet = (name, from, len, n) => { const out = resolve(dir, name); const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-ss', String(Math.max(0, from).toFixed(2)), '-i', video.video, '-t', String(len), '-vf', `fps=${(n / len).toFixed(4)},scale=480:-2,tile=4x${Math.ceil(n / 4)}`, '-frames:v', '1', '-q:v', '4', out]); return r.status === 0 ? name : `failed: ${String(r.stderr).slice(0, 160)}`; };
    result.clips = {
      first30: cut('clip-first-30s.mp4', launchedAt - firstS - 1, 31), last30: cut('clip-last-30s.mp4', endOnVideo - 24, 33), ending: cut('clip-ending-beat.mp4', endOnVideo - 7, 15),
      sheetFirst: sheet('sheet-first-30s.jpg', launchedAt - firstS, 30, 12), sheetLast: sheet('sheet-last-30s.jpg', endOnVideo - 26, 30, 12), sheetEnding: sheet('sheet-ending-beat.jpg', endOnVideo - 6, 12, 12),
      endOnVideoS: r2(endOnVideo),
    };
    judge('the recording was made and cut: the first thirty seconds, the last thirty and the ending beat, at the run\'s own speed', Object.values(result.clips).every((x) => typeof x !== 'string' || !/^failed/.test(x)), brief(result.clips, 500));
  } else note('the recording', 'none was made on this machine');
  judge('nothing was thrown in the page', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 300) || 'none');
}

// ---------------------------------------------------------------- keys (K010: the breach at a keyboard)
async function partKeys(context) {
  const b = await bootDefault(context); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame), on Today', b.cameUp && b.iface.frame && b.iface.mode === 'astra', brief(b.iface))) return;
  if (MIRROR) {
    result.mirror = await page.evaluate(installMirror, { fps: 30 }).catch((e) => ({ error: String(e.message || e) })); mirrored = true;
    result.remount = await page.evaluate(async () => { try { await window.__GLASS.astra.remount(document.querySelector('#fly-mirror') ?? undefined); return 'remounted on the mirror'; } catch (e) { return String(e && e.message); } }).catch((e) => String(e));
    await page.waitForTimeout(2500);
  }
  const t0Epoch = Date.now();
  let cap = null;
  try { cap = await startCapture({ context, page, outDir: resolve(dir), width: 1440, height: 900, t0Epoch, maxSeconds: 300 }); } catch (e) { note('the recording', `could not be started: ${String(e.message || e).slice(0, 200)}`); }
  const L = await launchOuting(page);
  judge('Today\'s own button launches the outing', L.held, `"${L.label}" → page ${L.s.page}`);
  const now = () => (Date.now() - t0Epoch) / 1000;
  const leaps = []; let sign = 0, down = null;
  const turnTo = async (s, aim) => {
    // which key turns which way is found once (D held a moment); then A or D toward the aim
    const err = wrap(Math.atan2(aim.x - s.x, aim.z - s.z) - s.yaw);
    if (sign === 0) { const y0 = s.yaw; await page.keyboard.down('KeyD'); await page.waitForTimeout(700); await page.keyboard.up('KeyD'); const y1 = (await look(page)).yaw; const dy = wrap(y1 - y0); if (Math.abs(dy) > 0.02) sign = dy > 0 ? 1 : -1; return err; }
    const want = Math.abs(err) < 0.2 ? null : (err > 0) === (sign > 0) ? 'KeyD' : 'KeyA';
    if (want !== down) { if (down) await page.keyboard.up(down); if (want) await page.keyboard.down(want); down = want; }
    return err;
  };
  try {
    // open water: the spawn heads for the island; a point far to seaward is steered for throughout
    const start = await look(page);
    const sea = { x: start.x, z: start.z + 400 };
    for (let n = 0; n < 3; n++) {
      const E = { n: n + 1 };
      // ---- Space tapped (a kick each), steering for open water, until the surge is at the second tier over deep water
      const k0 = Date.now(); let s = await look(page), err = 9;
      while ((Date.now() - k0) / 1000 < 45) {
        await page.keyboard.down('Space'); await page.waitForTimeout(110); await page.keyboard.up('Space');
        s = await look(page);
        err = await turnTo(s, sea);
        if (s.verb && s.verb.tier >= 2 && Math.abs(err) < 0.35 && (s.depthHere ?? 0) > 6 && s.phase === 'swim' && (Date.now() - k0) / 1000 > 3) break;
        await page.waitForTimeout(240);
      }
      if (down) { await page.keyboard.up(down); down = null; }
      E.kickedS = r2((Date.now() - k0) / 1000); E.tierAtDive = s.verb ? s.verb.tier : null; E.depthHere = s.depthHere; E.source = s.source; E.shots0 = s.verb && s.verb.shot ? s.verb.shot.n : 0;
      const bus0 = await page.evaluate(() => window.__VERB_BUS.length);
      // ---- C held: the dive, the coil; let go: the burst
      E.cDownAt = r2(now());
      await page.keyboard.down('KeyC'); await page.waitForTimeout(1800);
      const held = await look(page);
      E.heldDepthY = held.y; E.cueWhileHeld = held.verb ? held.verb.cue : null;
      await page.keyboard.up('KeyC');
      E.cUpAt = r2(now()); const upWall = held.wall + 0; const upMs = await page.evaluate(() => performance.now());
      // ---- the leap: looked at twelve times a second until two and a half seconds after the entry
      const track = []; let entryAt = null, backAt = null, airAt = null;
      const a0 = Date.now();
      while ((Date.now() - a0) / 1000 < 12) {
        const x = await look(page), t = r2((Date.now() - a0) / 1000);
        const shotOn = !!(x.verb && x.verb.shot && x.verb.shot.on);
        track.push({ t, phase: x.phase, y: x.y, shot: shotOn, camY: x.cam ? x.cam.y : null, above: x.cam && x.water ? r2(x.cam.y - x.water.atCamera) : null, sameAsChase: x.cam && x.rigCam ? Math.hypot(x.cam.x - x.rigCam.x, x.cam.y - x.rigCam.y, x.cam.z - x.rigCam.z) < 0.02 : null });
        if (x.phase === 'air' && airAt === null) airAt = t;
        if (airAt !== null && x.phase === 'swim' && entryAt === null) entryAt = t;
        if (entryAt !== null && backAt === null && !shotOn) backAt = t;
        if (entryAt !== null && t - entryAt > 2.5) { E.after = { shots: x.verb && x.verb.shot ? x.verb.shot.n : null, ended: x.verb && x.verb.shot ? x.verb.shot.ended : null, stats: x.shotStats, leap: x.leap, sameAsChase: track[track.length - 1].sameAsChase }; break; }
        await page.waitForTimeout(70);
      }
      const ev = (await page.evaluate((i) => window.__VERB_BUS.slice(i), bus0)).filter((e) => /^(dive:start|coil:full|burst|air:start|air:apex|entry)$/.test(e.type));
      const of = (type) => ev.find((e) => e.type === type);
      E.said = ev.map((e) => e.type);
      E.diveSaidMs = of('dive:start') ? Math.round(of('dive:start').ms - (upMs - (E.cUpAt - E.cDownAt) * 1000)) : null;
      E.burst = of('burst') ? of('burst').d : null;
      E.letGoToSurfaceS = of('air:start') ? r2((of('air:start').ms - upMs) / 1000) : null;
      E.vy = of('air:start') ? of('air:start').d.vy : null;
      E.apexM = of('air:apex') ? of('air:apex').d.metres : null;
      E.entry = of('entry') ? of('entry').d.kind : null;
      E.cutMade = !!(E.after && E.after.shots !== null && E.after.shots > E.shots0);
      E.viewBackS = entryAt !== null && backAt !== null ? r2(backAt - entryAt) : null;
      E.lensInAir = (() => { const a = track.filter((p) => p.phase === 'air' && p.shot); return { looks: a.length, above: a.filter((p) => typeof p.above === 'number' && p.above > 0).length }; })();
      E.onVideo = { from: r2(E.cUpAt - 0.6), to: r2(E.cUpAt + (entryAt ?? 4) + 2.2) };
      void upWall;
      leaps.push(E);
      console.log(`  leap ${E.n}: tier ${E.tierAtDive} · ${E.apexM} m · ${E.entry} · C let go to the surface ${E.letGoToSurfaceS} s · cut ${E.cutMade} · view back ${E.viewBackS} s`);
    }
  } finally { if (down) await page.keyboard.up(down).catch(() => {}); await page.keyboard.up('Space').catch(() => {}); await page.keyboard.up('KeyC').catch(() => {}); }
  let video = null;
  if (cap) { try { await cap.stop(); video = await cap.finish(); result.capture = { ...cap.stats(), firstT: video.firstT, errors: video.errors }; } catch (e) { note('the recording', `could not be closed: ${String(e.message || e).slice(0, 200)}`); } }
  result.samples = leaps;
  judge('three leaps at the keyboard, each of 1.2 m or more', leaps.length === 3 && leaps.every((l) => typeof l.apexM === 'number' && l.apexM >= 1.2), brief(leaps.map((l) => ({ tier: l.tierAtDive, apexM: l.apexM, vy: l.vy, entry: l.entry, depthHere: l.depthHere })), 500));
  judge('each was the keyboard\'s own: the dive said while C was held, a burst when it was let go, the dolphin out of the water within a second and a half, an entry judged', leaps.every((l) => l.source === 'keyboard' && l.said.includes('dive:start') && l.burst && l.burst.power > 0 && l.letGoToSurfaceS !== null && l.letGoToSurfaceS <= 1.5 && (l.entry === 'clean' || l.entry === 'flat')), brief(leaps.map((l) => ({ source: l.source, said: l.said, burst: l.burst, letGoToSurfaceS: l.letGoToSurfaceS, entry: l.entry })), 900));
  judge('the cut to the waterline shot was made for each, and while the dolphin was in the air the lens was above the water at the camera at 85 % or more of this script\'s looks (it floats at the waterline on purpose: a swell may lap it)', leaps.every((l) => l.cutMade && l.lensInAir.looks > 0 && l.lensInAir.above / l.lensInAir.looks >= 0.85), brief(leaps.map((l) => ({ cut: l.cutMade, lensInAir: l.lensInAir, game: l.after ? l.after.stats : null })), 600));
  judge('by the game\'s own count the dolphin was on the screen with the lens above the water for 85 % or more of each leap\'s airborne frames', leaps.every((l) => l.after && l.after.stats && l.after.stats.air > 0 && l.after.stats.on / l.after.stats.air >= 0.85), brief(leaps.map((l) => (l.after ? l.after.stats : null)), 400));
  judge('the view recovers: the chase camera again within 1.6 s of each entry, and exactly the chase rig\'s own pose two and a half seconds after it', leaps.every((l) => l.viewBackS !== null && l.viewBackS <= 1.6 && l.after && l.after.sameAsChase === true), brief(leaps.map((l) => ({ viewBackS: l.viewBackS, ended: l.after ? l.after.ended : null, sameAsChase: l.after ? l.after.sameAsChase : null })), 400));
  if (video && video.video) {
    const firstS = (video.firstT || 0) / 1000;
    const sheet = (name, from, len, n) => { const out = resolve(dir, name); const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-ss', String(Math.max(0, from - firstS).toFixed(2)), '-i', video.video, '-t', String(len), '-vf', `fps=${(n / len).toFixed(4)},scale=480:-2,tile=4x${Math.ceil(n / 4)}`, '-frames:v', '1', '-q:v', '4', out]); return r.status === 0 ? name : `failed: ${String(r.stderr).slice(0, 160)}`; };
    const cut = (name, from, len) => { const out = resolve(dir, name); const r = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-ss', String(Math.max(0, from - firstS).toFixed(2)), '-i', video.video, '-t', String(len), '-c:v', 'libx264', '-crf', '30', '-preset', 'veryfast', '-an', out]); return r.status === 0 ? name : `failed: ${String(r.stderr).slice(0, 160)}`; };
    result.clips = { sheets: leaps.map((l) => sheet(`sheet-leap-${l.n}.jpg`, l.onVideo.from, Math.max(3, l.onVideo.to - l.onVideo.from), 16)), clip: leaps[1] ? cut('clip-leap-2.mp4', leaps[1].onVideo.from - 1, Math.max(4, leaps[1].onVideo.to - leaps[1].onVideo.from) + 2) : null };
    judge('the recording was made and a sheet of sixteen frames cut for each leap (the splash on re-entry is for a person to look at)', result.clips.sheets.every((x) => !/^failed/.test(x)), brief(result.clips, 400));
  } else note('the recording', 'none was made on this machine');
  judge('nothing was thrown in the page', pageErrors.length === 0, pageErrors.join(' | ').slice(0, 300) || 'none');
}

// ---------------------------------------------------------------- run
let code = 6;
try {
  if (process.env.PLAYTEST_SOURCE_MANIFEST && !has('allow-unverified')) {
    const manifest = JSON.parse(readFileSync(process.env.PLAYTEST_SOURCE_MANIFEST, 'utf8'));
    const served = await verifyServed({ url, manifest }).catch((e) => ({ url, verified: false, checked: 0, asked: 0, different: [], differentCount: 0, unreadable: [String(e.message || e)], unreadableCount: 1 }));
    result.served = served;
    if (!served.verified) process.exit(finish({ class: 'environment', outcome: `not played: the served build is not the meant build (${servedLine(served)})` }));
  }
  const RUN = { digest: partDigest, hold: partHold, views: partViews, outing: partOuting, keys: partKeys };
  const servedOnce = result.served;
  const items = part === 'bundle' ? opt('parts', '').split(';').filter(Boolean).map((x) => { const [p, name, ...fl] = x.split('@'); return { p: p.replace(/!before$/, ''), before: /!before$/.test(p), name, flags: fl.join('@') }; }) : null;
  if (items && (!items.length || items.some((it) => !RUN[it.p] || !/^[A-Za-z0-9][A-Za-z0-9._+-]*$/.test(it.name || '')))) { console.error('verb-frame bundle: --parts=<part>[!before]@<folder name>@<flags>;…'); process.exit(2); }
  const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, headless: true, label: items ? `verb-frame bundle of ${items.length}: ${items.map((it) => it.name).join(', ')} (one slot)` : `verb-frame ${part}` });
  try {
    if (!items) { await RUN[part](context); code = finish(); }
    else {
      // one browser, one play slot: each part in turn, each with its own record; the worst result is the bundle's
      const root = dir, codes = [];
      for (const it of items) {
        begin(it.p, join(root, it.name), it.flags, it.before);
        result.served = servedOnce; result.bundle = { of: items.length, root };
        console.log(`--- ${it.name}: ${it.p}${it.before ? ' (before)' : ''} ${it.flags || '(no flags)'}`);
        let c;
        try { await RUN[it.p](context); c = finish(); }
        catch (e) {
          const msg = String(e && e.stack ? e.stack : e).slice(0, 900);
          console.error(`verb-frame ${it.name}: ${msg}`);
          const made = checks.some((k2) => k2.judged && k2.ok !== null);
          if (made) { judge('the part was played to its end', false, `it stopped at: ${msg.split('\n')[0]}`); c = finish({ stopped: msg }); }
          else c = finish({ class: 'harness', outcome: `the script broke before any check: ${msg.split('\n')[0]}`, stopped: msg });
        }
        codes.push(c);
        for (const pg of context.pages()) await pg.close().catch(() => {});
      }
      console.log(`[verb-frame bundle] ${items.map((it, i) => `${it.name}: ${codes[i]}`).join(' · ')}`);
      code = codes.includes(1) ? 1 : codes.includes(6) ? 6 : codes.includes(5) ? 5 : codes.includes(4) ? 4 : 0;
    }
  } finally { await browser.close().catch(() => {}); }
} catch (e) {
  const msg = String(e && e.stack ? e.stack : e).slice(0, 900);
  console.error(`verb-frame: ${msg}`);
  if (part !== 'bundle' && !existsSync(resolve(dir, 'result.json'))) {
    const made = checks.some((c) => c.judged && c.ok !== null);
    if (made) { judge('the part was played to its end', false, `it stopped at: ${msg.split('\n')[0]}`); code = finish({ stopped: msg }); }
    else code = finish({ class: 'harness', outcome: `the script broke before any check: ${msg.split('\n')[0]}`, stopped: msg });
  }
}
process.exit(code);
