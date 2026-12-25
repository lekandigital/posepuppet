#!/usr/bin/env node
// row-sea.mjs — 03 Oars in the DEFAULT game: what the sea is on a day, what it does to the boats,
// who holds the engine's water-query points, and how the director sees the rowing cards (2026-12-25).
//
// It drives a browser from OUTSIDE the page (as 02's cur-frame.mjs and 09's lab-frame.mjs do) and
// reads the game's own state. It is written for 09's runner on the box:
//
//   box.sh run 'node tools/playtest/policies/row-sea.mjs <part> <new folder> "$TIDEWATER_URL" [--flags=<query>]' --serve --from=<the build>
//
//   budget   the water query: every named holder and its points, before anything is boarded and with
//            each craft of the fleet in hand in turn (a boat rowed for a few seconds first); how many
//            points each holder MOVED per frame (the consumers that are really asking); what rowing's
//            two points are doing (whose turn, how old the answers); what the director got
//   cards    the day (02's calendar by ?date=, as 08 made the sea of it), what the world said on
//            `world:weather`, every rowing card as registered (seconds, conditions), and the current
//            the director composed (give --flags=open&length=swim&events=regatta,regatta:rowboat
//            to see which of two it takes on this day)
//   look     STAGED stills and a short film, for looking, in the sea of the day: a boat is put on the
//            regatta's course through the page's own handles and rowed by the KEYBOARD (W; A or D for
//            one side; S to hold water). The loaded hull in a trough, on a crest and beam-on to a
//            sea, each from the player's chase camera and from abeam; the catch, the extraction,
//            a port-only and a starboard-only stroke, holding water. With every still, what the boat
//            said of herself at that moment. --boat=scull|rowboat  --at=<x>,<z>  --film
//            --only=above: only the stills INTO the boat from above (dry inside in this sea, the seat
//            at the catch and at the finish, one blade and then the other) and abeam from clear of
//            the crests. A staged view is held on the boat frame by frame until the chase camera
//            is asked for again.
//
//   course   a boat rowed down a whole regatta lane by the KEYBOARD (W held; her heading kept on the
//            lane by the page's handle, as a cox would), in the sea of the day: every frame, how far
//            she is, the sea under her, the sea against her deck ends, how far the player's camera is
//            above its own sea; a still from the player's camera every two seconds, as contact sheets
//            (count the frames the boat cannot be seen in). --boat=scull|rowboat
//            --lane=director (the 250 m of 02's own line) | bay (the bay course: 500 m scull, 250 m rowboat)
//            --passes=3 (the lane rowed that many times in one visit: one row is a minute of one sea)
//
// `look` and `course` show how she LOOKS and what the sea does to her; nothing in them is evidence that a body can row her (the row-*.mjs
// policies and 02's cur-outing.mjs are for that). `budget` boards through the fleet's own board(),
// which is what the interface's chooser calls.
//
// The result is <folder>/result.json, never written over. Exit: 0 the part ran to its end · 5 the
// served build is not the meant one · 6 the script broke.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { hostname } from 'node:os';
import { launch } from '../lib/browser.mjs';

const PARTS = ['budget', 'cards', 'look', 'course'];
// (the arguments in force: the command line's, or, in a batch, the job's own)
let ARGV = process.argv.slice(2);
const pos = ARGV.filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = ARGV.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const has = (k) => ARGV.includes(`--${k}`);
let [part, dir] = pos;
const url = pos[2];
const BATCH = part === 'batch';
if ((!BATCH && !PARTS.includes(part)) || !dir || !url) { console.error(`usage: row-sea.mjs <${PARTS.join('|')}> <new folder> <url> [--flags=<query>] [--boat=scull] [--at=x,z] [--film]\n       row-sea.mjs batch <the runs folder> <url> --jobs=<a JSON file: [{ "name", "part", "args": [...] }, …]>   (several parts, one after another, in ONE browser and one play slot; each writes <runs folder>/<name>/)`); process.exit(2); }
const fresh = (d) => !(existsSync(resolve(d, 'result.json')) || (existsSync(d) && readdirSync(d).length));
if (!BATCH) {
  if (!fresh(dir)) { console.error(`row-sea: ${dir} is not empty. A record is never written over: name a new folder.`); process.exit(2); }
  mkdirSync(resolve(dir, 'stills'), { recursive: true });
}
let FLAGS = opt('flags', '');
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());

// the lab's harness has these; a tree that has not (this branch alone) runs without a picture
let mirror = null, served = null, capture = null;
try { mirror = await import('../lib/mirror.mjs'); } catch { /* no mirror in this tree */ }
try { served = await import('../lib/served.mjs'); } catch { /* no served-build check in this tree */ }
try { capture = await import('../lib/capture.mjs'); } catch { /* no capture in this tree */ }
import { seeTheBay } from './row-picture.mjs';
const MIRROR = !!(mirror && mirror.mirrorWanted && mirror.mirrorWanted());

let pageErrors = [], consoleLines = [];
const record = () => ({ script: 'row-sea', part, url, flags: FLAGS || null, at: new Date().toISOString(), where, evidence: part === 'look' || part === 'course' ? 'staged: a boat put on the course by the page\'s handles and rowed by the keyboard; for looking and measuring' : 'synthetic: this script reading the game\'s own state in a headless browser; no person', served: null, world: null, stills: [] });
let result = record();
function finish(extra = {}) {
  Object.assign(result, extra);
  result.pageErrors = pageErrors.slice(0, 12); result.console = consoleLines.slice(0, 60);
  writeFileSync(resolve(dir, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
  console.log(`[row-sea ${part}] ${result.class ? `${result.class}: ${result.outcome}` : 'ran to its end'}`);
  return result.class === 'environment' ? 5 : result.class === 'harness' ? 6 : 0;
}

async function boot(context, query = '') {
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { const t = m.text(); if (/water-query|WaterQuery|arcade director|out of slots/.test(t) || (m.type() === 'error' && !/favicon|Failed to load resource/.test(t))) consoleLines.push(`${m.type()}: ${t.slice(0, 260)}`); });
  const q = ['noAudio', 'noCamera', 'noSave', query, FLAGS].filter(Boolean).join('&');
  const address = `${url.replace(/\/$/, '')}/?${q}`;
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__ARCADE)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  // the start overlay, where the build has one: pressing it is what a player does
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 60000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!(window.__app.query && window.__app.query.cpuValid)', null, { timeout: 120000, polling: 250 }).catch(() => {});
  await page.waitForTimeout(4000);
  result.address = address;
  result.world = await page.evaluate(() => {
    const a = window.__app, A = window.__ARCADE;
    let bay = null; try { bay = A.bay ? { world: A.bay.world(), mood: A.bay.mood() ? { name: A.bay.mood().name, sea: A.bay.mood().sea, swell: A.bay.mood().swell, swellScale: A.bay.mood().swellScale, hour: A.bay.mood().hour, words: A.bay.mood().words } : null } : null; } catch (e) { bay = { error: String(e && e.message) }; }
    let day = null; try { const o = A.state(['outing', 'today']); day = { conditions: o.outing ? o.outing.conditions : null, world: o.outing ? o.outing.world ?? null : null, date: o.today ? o.today.date : null }; } catch (e) { day = null; }
    const iface = { glass: window.__GLASS ? window.__GLASS.mode ?? null : null, astraFrame: !!document.querySelector('.ba-astra iframe') };
    return { selected: a.world ?? null, archipelago: !!a.archipelago, terrainSize: a.terrainData ? a.terrainData.size ?? null : null, bay, day, iface, director: !!A.director, crafts: A.fleet.crafts.map((c) => c.id), wind: a.settings ? { speed: a.settings.windSpeed ?? null, timeOfDay: a.settings.timeOfDay ?? null } : null };
  });
  return page;
}

const sleep = (page, ms) => page.waitForTimeout(ms);
/** a key sent from the page's body, so that it travels up to the window where the game listens and has an element for its target */
const key = (page, code, down) => page.evaluate(([code, down]) => { (document.body || window).dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, key: code.replace(/^Key/, '').toLowerCase(), bubbles: true, cancelable: true })); }, [code, down]);
const keys = async (page, down = [], up = []) => { for (const k of up) await key(page, k, false); for (const k of down) await key(page, k, true); };

// ------------------------------------------------------------------ budget

/** who holds what, and for `frames` frames how many points each holder moved */
const querySnap = (page, frames = 180) => page.evaluate((frames) => new Promise((done) => {
  const a = window.__app, A = window.__ARCADE, q = a.query;
  const slots = {}; for (const [name, v] of q.slots) slots[name] = { start: v.start, n: v.n };
  const names = Object.keys(slots);
  const moved = {}, movedMax = {}; for (const n of names) { moved[n] = 0; movedMax[n] = 0; }
  let cam = 0;
  let prev = Float32Array.from(q.inputs), k = 0, cMin = q.count, cMax = q.count;
  const tick = () => {
    const cur = q.inputs; cMin = Math.min(cMin, q.count); cMax = Math.max(cMax, q.count);
    if (Math.hypot(cur[0] - prev[0], cur[1] - prev[1]) > 1e-4) cam++;
    for (const n of names) {
      const s = slots[n]; let m = 0;
      for (let i = s.start; i < s.start + s.n; i++) if (Math.hypot(cur[i * 4] - prev[i * 4], cur[i * 4 + 1] - prev[i * 4 + 1]) > 1e-4) m++;
      moved[n] += m; movedMax[n] = Math.max(movedMax[n], m);
    }
    prev = Float32Array.from(cur);
    if (++k < frames) requestAnimationFrame(tick); else {
      const perFrame = {}; let consumers = 0, points = 0;
      for (const n of names) { perFrame[n] = { points: slots[n].n, movedMean: +(moved[n] / frames).toFixed(2), movedMost: movedMax[n] }; if (movedMax[n] > 0) { consumers++; points += movedMax[n]; } }
      const row = (() => { try { const c = A.fleet.crafts.find((x) => x.kind === 'row'); const w = c.water; return { slot: w.slot === undefined ? 'not asked for yet' : w.slot, turn: w.cur, version: w.version, jobs: w.jobs.map((j) => ({ want: !!j.want, asked: !!j.asked, age: w.version - j.at > 1e6 ? null : w.version - j.at })) }; } catch (e) { return { error: String(e && e.message) }; } })();
      const cur2 = (() => { try { const s = A.state(['current']).current; return s && s.sea ? s.sea : null; } catch (e) { return null; } })();
      const act = A.fleet.active;
      done({ count: q.count, of: 64, free: 64 - q.count, countRange: [cMin, cMax], slots, frames, cameraMovedFrames: cam, perFrame, consumersMoving: consumers + 1, pointsMovingAtMost: points + 1, row, directorSea: cur2, aboard: act ? act.id : null, mode: a.playerMode, queryLatencyMs: Math.round(q.latency * 1000), version: q.version });
    }
  };
  requestAnimationFrame(tick);
}), frames);

async function partBudget(context) {
  const page = await boot(context);
  const out = { atRest: await querySnap(page), boarded: {} };
  console.log(`  at rest: ${out.atRest.count} of 64; ${JSON.stringify(Object.fromEntries(Object.entries(out.atRest.slots).map(([n, v]) => [n, v.n])))}`);
  for (const id of result.world.crafts) {
    const ok = await page.evaluate((id) => { const A = window.__ARCADE; try { if (A.fleet.active) A.fleet.leave(true); return !!A.fleet.board(id); } catch (e) { return String(e && e.message); } }, id);
    await sleep(page, 2500);
    const kind = await page.evaluate(() => { const c = window.__ARCADE.fleet.active; return c ? c.kind : null; });
    if (kind === 'row') { await page.evaluate(() => { const c = window.__ARCADE.fleet.active; c.pushOff = 0; c.s.x = 5; c.s.z = 44; c.s.psi = 0; c.s.u = 2; }); await keys(page, ['KeyW']); await sleep(page, 6000); }
    else await sleep(page, 2500);
    const snap = await querySnap(page);
    if (kind === 'row') await keys(page, [], ['KeyW']);
    out.boarded[id] = { boarded: ok, kind, ...snap };
    console.log(`  ${id} (${kind}) in hand: ${snap.count} of 64; moving per frame: ${JSON.stringify(Object.fromEntries(Object.entries(snap.perFrame).map(([n, v]) => [n, v.movedMost])))}; rowing's points: ${JSON.stringify(snap.row)}`);
    await page.evaluate(() => { const A = window.__ARCADE; try { if (A.fleet.active) A.fleet.leave(true); } catch (e) { /* stays */ } });
    await sleep(page, 1200);
  }
  out.afterAll = await querySnap(page, 120);
  result.budget = out;
}

// ------------------------------------------------------------------ cards

async function partCards(context) {
  const page = await boot(context);
  await sleep(page, 3000);
  result.cards = await page.evaluate(() => {
    const A = window.__ARCADE, k = A.kernel;
    const cards = k.registry.events.list().filter((c) => c.body === 'scull' || c.body === 'rowboat').map((c) => ({ id: c.id, body: c.body, name: c.name, effort: c.effort, seconds: c.seconds, conditions: c.conditions ?? null, needs: c.needs ?? null, course: (() => { try { return c.course ? c.course(c.seconds[0], 1) : null; } catch (e) { return null; } })() }));
    const weather = k.bus.recent(256).filter((e) => e.type === 'world:weather' || e.type === 'world:time' || e.type === 'current:day').map((e) => ({ type: e.type, t: +e.t.toFixed(1), data: e.data }));
    const S = A.state(['current', 'outing', 'today', 'rowEvents', 'flags', 'log']);
    let timeline = null, plan = null;
    try { const d = A.director || A.current; if (d && d.timeline) timeline = d.timeline(); if (d && d.plan) plan = typeof d.plan === 'function' ? d.plan() : d.plan; } catch (e) { timeline = { error: String(e && e.message) }; }
    const o = S.outing || {};
    return { cards, weather, plan: plan ? { length: plan.length, mood: plan.mood, totalSec: plan.totalSec, notes: plan.notes, segments: (plan.segments || []).map((s) => ({ kind: s.kind, seconds: s.seconds, event: s.event ? s.event.id : s.skill ? 'skill:' + s.skill : null, peak: !!s.peak, detour: s.detour ?? null })) } : null, timeline, outing: { phase: (S.current || {}).phase ?? null, plan: o.plan ?? null, timeline: o.timeline ?? null, conditions: o.conditions ?? null, notes: o.notes ?? null }, rowEvents: S.rowEvents ? { director: S.rowEvents.director, cards: S.rowEvents.cards } : null, chapter: S.log ? S.log.chapter : null };
  });
  const c = result.cards;
  console.log(`  the day: ${JSON.stringify(result.world.day && result.world.day.conditions)}; the sea 08 set: ${JSON.stringify(result.world.bay && result.world.bay.world)}`);
  console.log(`  world:weather said: ${JSON.stringify(c.weather.filter((e) => e.type === 'world:weather').map((e) => e.data))}`);
  for (const k of c.cards) console.log(`  card ${k.id}: ${k.seconds[0]} to ${k.seconds[1]} s, conditions ${k.conditions}, asks ${JSON.stringify(k.course)}`);
  console.log(`  composed: ${JSON.stringify(c.plan ? c.plan.segments.filter((s) => s.kind === 'event').map((s) => `${s.event} ${s.seconds} s${s.peak ? ' (peak)' : ''}`) : c.outing.plan ? c.outing.plan.events : null)}; ${c.plan ? c.plan.totalSec : '?'} s in all; notes ${JSON.stringify(c.plan ? c.plan.notes : c.outing.plan ? c.outing.plan.notes : null)}`);
}

// ------------------------------------------------------------------ look

async function partLook(context) {
  const page = await boot(context);
  const id = opt('boat', 'scull');
  const at = opt('at', '5,330').split(',').map(Number);
  let n = 0;
  if (MIRROR) { console.log('  mirror:', JSON.stringify(await page.evaluate(mirror.installMirror, { fps: 30 }).catch((e) => String(e)))); result.picture = await page.evaluate(seeTheBay).catch((e) => ({ remounted: false, why: String(e) })); console.log('  the bay under the interface:', JSON.stringify(result.picture)); await sleep(page, 1200); }
  const facts = () => page.evaluate((id) => {
    const a = window.__app, c = window.__ARCADE.fleet.crafts.find((x) => x.id === id), t = c.telemetry(), r = (v, k = 100) => Math.round(v * k) / k;
    const cam = a.camera.position;
    return { x: r(c.s.x, 10), z: r(c.s.z, 10), psiDeg: r(c.s.psi * 57.2958, 10), u: t.u, seaAmidships: r(c.sea.h), keel: r(c.float.y), pitchDeg: r(c.float.pitch * 57.2958, 10), rollDeg: r(c.float.roll * 57.2958, 10), deckSea: t.deckSea, dry: t.dry, wet: t.wet, bladePort: r(c.rower.oars[0].depth), bladeStbd: r(c.rower.oars[1].depth), forcePort: Math.round(c.s.bladeForce[0]), forceStbd: Math.round(c.s.bladeForce[1]), rough: r(c.rough, 1000), camRise: r(c.camRise), cameraY: r(cam.y), seaAtCamera: r(c.seaAtCam), cameraAboveItsSea: r(cam.y - c.seaAtCam), bladesKnown: t.bladesKnown, strokes: t.strokes };
  }, id);
  const shot = async (name) => {
    const file = `${String(++n).padStart(2, '0')}-${id}-${name}.jpg`;
    let lag = -1;
    if (MIRROR) lag = await page.evaluate(mirror.mirrorFresh).catch(() => -1);
    await page.screenshot({ path: resolve(dir, 'stills', file), type: 'jpeg', quality: 88 });
    const f = await facts();
    result.stills.push({ file, lagMs: lag, ...f });
    console.log('  ', file, JSON.stringify(f));
  };
  // A staged view is HELD on the boat, frame by frame, in the page, until the chase camera is asked
  // for again. (Found by looking at the first stills of 2026-12-25: the free camera is the engine's
  // fly camera, and while W is held for the oars it flies on along its own line of sight; a view
  // aimed once from above had flown down into the sea, and one from abeam had been left behind,
  // by the time the picture was taken.)
  const view = (from, to) => page.evaluate(([id, f, t]) => {
    const a = window.__app, c = window.__ARCADE.fleet.crafts.find((x) => x.id === id);
    const aim = () => {
      const fx = Math.sin(c.s.psi), fz = Math.cos(c.s.psi), px = Math.cos(c.s.psi), pz = -Math.sin(c.s.psi);
      const at = (v) => [c.s.x + fx * v[0] + px * v[1], c.float.y + v[2], c.s.z + fz * v[0] + pz * v[1]];
      const F = at(f), T = at(t), dx = T[0] - F[0], dy = T[1] - F[1], dz = T[2] - F[2];
      a.fly.setPose(a.camera.position.clone().set(F[0], F[1], F[2]), Math.atan2(-dx, -dz), Math.atan2(dy, Math.hypot(dx, dz)));
    };
    a.setFreeCam(true); aim();
    const mine = (window.__rowAim = (window.__rowAim || 0) + 1);
    const hold = () => { if (window.__rowAim !== mine) return; try { aim(); } catch (e) { return; } requestAnimationFrame(hold); };
    requestAnimationFrame(hold);
  }, [id, from, to]);
  const chase = async () => { await page.evaluate(() => { window.__rowAim = (window.__rowAim || 0) + 1; window.__app.setFreeCam(false); }); await sleep(page, 900); };
  const ABEAM = [[0.4, 7.0, 1.0], [0.2, 0, 0.25]], QUARTER = [[-7.5, 3.6, 1.6], [1, 0, 0.3]], ABOVE = [[-0.6, 0, 8.5], [0.2, 0, 0]];
  const place = (x, z, psi, u) => page.evaluate(([id, x, z, psi, u]) => { const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id); c.pushOff = 0; c.s.x = x; c.s.z = z; c.s.psi = psi; c.s.u = u; c.s.v = 0; c.s.w = 0; }, [id, x, z, psi, u]);
  /** wait for a moment of the sea under her: her own sea at the top or bottom fifth of what the last seconds showed, or the most slope across her */
  const seaStats = (sec) => page.evaluate(([id, sec]) => new Promise((done) => {
    const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id); const h = [], roll = [], deck = [], camUp = []; const t0 = performance.now();
    const tick = () => { h.push(c.sea.h); roll.push(Math.abs(c.float.roll)); deck.push(c.deckSea === null ? -9 : c.deckSea); camUp.push(window.__app.camera.position.y - c.seaAtCam); if (performance.now() - t0 < sec * 1000) requestAnimationFrame(tick); else { const s = (a) => [...a].sort((p, q) => p - q), q = (a, f) => s(a)[Math.min(a.length - 1, Math.floor(a.length * f))]; done({ frames: h.length, seaLow: q(h, 0.12), seaHigh: q(h, 0.88), seaLeast: s(h)[0], seaMost: s(h)[h.length - 1], rollHighDeg: q(roll, 0.9) * 57.2958, deckWetShare: deck.filter((d) => d > 0).length / deck.length, deckMost: s(deck)[deck.length - 1], cameraLeastAboveItsSea: s(camUp)[0], cameraUnderShare: camUp.filter((v) => v < 0).length / camUp.length }); } };
    requestAnimationFrame(tick);
  }), [id, sec]);
  const waitSea = (what, v) => page.waitForFunction(([id, what, v]) => { const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id); return what === 'low' ? c.sea.h <= v : what === 'high' ? c.sea.h >= v : Math.abs(c.float.roll) >= v; }, [id, what, v], { timeout: 12000, polling: 16 }).then(() => true).catch(() => false);
  const blade = (inWater) => page.waitForFunction(([id, w]) => { const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id); const d = Math.max(c.rower.oars[0].depth, c.rower.oars[1].depth); return w ? d > 0.04 : d < 0.001; }, [id, inWater], { timeout: 6000, polling: 16 }).catch(() => {});

  await page.evaluate((id) => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id); A.fleet.active.pushOff = 0; }, id);
  await sleep(page, 2500);
  const fast = id === 'scull' ? 3.4 : 2.1;
  result.look = { boat: id, at, seas: {} };

  // ---- --only=above: into the boat from above (is she dry inside in this sea; the seat; one blade, then the other), and abeam from clear of the crests
  if (opt('only', '') === 'above') {
    result.look.only = 'above';
    const CLOSE = [[-0.4, 0, 3.4], [0.15, 0, 0.2]], SEAT = [[-0.1, 3.4, 1.5], [-0.1, 0, 0.4]], HIGH = [[0.4, 7.0, 2.6], [0.2, 0, 0.2]];
    const when = async (what, v, name) => { const got = await waitSea(what, v); await shot(`${name}${got ? '' : '-NOT-REACHED'}`); };
    await place(at[0], at[1], 0, fast); await keys(page, ['KeyW']); await sleep(page, 5000);
    const head = await seaStats(6); result.look.seas.headOn = head;
    console.log('  head-on, 6 s:', JSON.stringify(head));
    await view(ABOVE[0], ABOVE[1]); await sleep(page, 700);
    await when('low', head.seaLow, 'in-a-trough-from-above');
    await when('high', head.seaHigh, 'on-a-crest-from-above');
    await blade(false); await blade(true); await shot('catch-from-above');
    await blade(false); await shot('extraction-from-above');
    await view(CLOSE[0], CLOSE[1]); await sleep(page, 700);
    await blade(false); await blade(true); await shot('inside-at-the-catch-from-above-close');
    await blade(false); await shot('inside-at-the-finish-from-above-close');
    await view(SEAT[0], SEAT[1]); await sleep(page, 700);
    await blade(false); await blade(true); await shot('seat-at-the-catch-abeam-close');
    await blade(false); await shot('seat-at-the-finish-abeam-close');
    await view(HIGH[0], HIGH[1]); await sleep(page, 700);
    await when('low', head.seaLow, 'in-a-trough-abeam-high');
    await when('high', head.seaHigh, 'on-a-crest-abeam-high');
    await view(ABOVE[0], ABOVE[1]); await sleep(page, 400);
    for (const k of ['KeyA', 'KeyD']) {
      await keys(page, [k]); await sleep(page, 3500); await blade(false); await blade(true); await sleep(page, 150);
      await shot(`one-side-${k}-from-above`);
      await keys(page, [], [k]); await sleep(page, 1500);
    }
    await keys(page, ['KeyS'], ['KeyW']); await sleep(page, 1300); await shot('holding-water-from-above');
    await chase(); await keys(page, [], ['KeyS']);
    await place(at[0], at[1], Math.PI / 2, fast); await keys(page, ['KeyW']); await sleep(page, 5000);
    const beam = await seaStats(6); result.look.seas.beamOn = beam;
    console.log('  beam-on, 6 s:', JSON.stringify(beam));
    const roll = Math.max(0.0, (beam.rollHighDeg / 57.2958) * 0.95);
    await view(ABOVE[0], ABOVE[1]); await sleep(page, 700);
    await when('roll', roll, 'side-wave-from-above');
    await view(HIGH[0], HIGH[1]); await sleep(page, 700);
    await when('roll', roll, 'side-wave-abeam-high');
    await chase(); await keys(page, [], ['KeyW']);
    await page.evaluate(() => { const A = window.__ARCADE; try { if (A.fleet.active) A.fleet.leave(true); } catch (e) { /* stays */ } });
    return;
  }

  // ---- the film first (the player's own camera, at the speed it happens): rowing out, one side, the other, holding water
  let cap = null;
  if (has('film') && capture) {
    await place(at[0], at[1] - 60, 0, fast); await keys(page, ['KeyW']); await sleep(page, 2500);
    try { cap = await capture.startCapture({ context, page, outDir: resolve(dir), width: 1280, height: 720, t0Epoch: Date.now(), maxSeconds: 120, name: `video-${id}-strokes.mp4` }); } catch (e) { result.look.filmRefused = String(e && e.message); }
    const marks = []; const t0 = Date.now(); const mark = (what) => { marks.push({ at: +((Date.now() - t0) / 1000).toFixed(1), what }); };
    mark('both blades, straight on'); await sleep(page, 14000);
    mark('KeyA with W: one side'); await keys(page, ['KeyA']); await sleep(page, 9000); await keys(page, [], ['KeyA']);
    mark('both'); await sleep(page, 4000);
    mark('KeyD with W: the other side'); await keys(page, ['KeyD']); await sleep(page, 9000); await keys(page, [], ['KeyD']);
    mark('both'); await sleep(page, 5000);
    mark('KeyS: holding water'); await keys(page, ['KeyS'], ['KeyW']); await sleep(page, 6000); await keys(page, [], ['KeyS']);
    mark('at rest, blades laid on the water'); await sleep(page, 4000);
    if (cap) { await cap.stop(); result.look.film = { file: `video-${id}-strokes.mp4`, marks, stats: await cap.finish().catch((e) => ({ error: String(e && e.message) })) }; }
  }

  // ---- head to the sea, under way: trough and crest
  await place(at[0], at[1], 0, fast); await keys(page, ['KeyW']); await sleep(page, 5000);
  const head = await seaStats(8); result.look.seas.headOn = head;
  console.log('  head-on, 8 s:', JSON.stringify(head));
  for (const [what, v, name] of [['low', head.seaLow, 'in-a-trough'], ['high', head.seaHigh, 'on-a-crest']]) {
    await chase(); const got = await waitSea(what, v); await shot(`${name}-chase${got ? '' : '-NOT-REACHED'}`);
    await waitSea(what, v); await view(ABEAM[0], ABEAM[1]); await sleep(page, 120); await shot(`${name}-abeam`);
    await view(QUARTER[0], QUARTER[1]); await sleep(page, 120); await shot(`${name}-quarter`);
  }
  await chase();
  // ---- the catch and the extraction (the player's camera, then abeam at the blade)
  await blade(false); await blade(true); await shot('catch-chase');
  await blade(false); await shot('extraction-chase');
  await blade(true); await view([0.2, 5.6, 0.7], [0.1, 2.2, 0.05]); await sleep(page, 60); await shot('blades-in-abeam-close');
  await blade(false); await sleep(page, 60); await shot('blades-out-abeam-close');
  await chase();
  // ---- one side only: A, then D (a full turn of the keys lightens the inside blade altogether)
  for (const [k, name] of [['KeyA', 'KeyA'], ['KeyD', 'KeyD']]) {
    await keys(page, [k]); await sleep(page, 3500); await blade(false); await blade(true); await sleep(page, 150);
    await shot(`one-side-${name}-chase`);
    await view(ABOVE[0], ABOVE[1]); await sleep(page, 150); await blade(false); await blade(true); await sleep(page, 150); await shot(`one-side-${name}-from-above`);
    await chase(); await keys(page, [], [k]); await sleep(page, 1500);
  }
  // ---- holding water
  await keys(page, ['KeyS'], ['KeyW']); await sleep(page, 1300); await shot('holding-water-chase');
  await view(ABEAM[0], ABEAM[1]); await sleep(page, 150); await shot('holding-water-abeam');
  await chase(); await keys(page, [], ['KeyS']);
  // ---- beam-on to the sea (heading along the coast), under way
  await place(at[0], at[1], Math.PI / 2, fast); await keys(page, ['KeyW']); await sleep(page, 5000);
  const beam = await seaStats(8); result.look.seas.beamOn = beam;
  console.log('  beam-on, 8 s:', JSON.stringify(beam));
  const rollWant = Math.max(0.0, (beam.rollHighDeg / 57.2958) * 0.95);
  await chase(); await waitSea('roll', rollWant); await shot('side-wave-chase');
  await waitSea('roll', rollWant); await view([7.5, 0.3, 1.0], [0, 0, 0.3]); await sleep(page, 120); await shot('side-wave-from-ahead');
  await waitSea('roll', rollWant); await view(QUARTER[0], QUARTER[1]); await sleep(page, 120); await shot('side-wave-quarter');
  await chase(); await keys(page, [], ['KeyW']);
  await page.evaluate(() => { const A = window.__ARCADE; try { if (A.fleet.active) A.fleet.leave(true); } catch (e) { /* stays */ } });
}

// ------------------------------------------------------------------ course

async function partCourse(context) {
  const page = await boot(context);
  const id = opt('boat', 'scull');
  const which = opt('lane', 'director');
  // (the lanes as events/row/course.ts has them: the bay course from (5, 60) due north; the director's line from mid (2, 78) to the offing (12, 336))
  const L = which === 'bay' ? { sx: 5, sz: 60, fx: 5, fz: id === 'scull' ? 560 : 310 } : { sx: 2, sz: 78, fx: 2 + (10 / 258.19) * 250, fz: 78 + (258 / 258.19) * 250 };
  const len = Math.hypot(L.fx - L.sx, L.fz - L.sz), ux = (L.fx - L.sx) / len, uz = (L.fz - L.sz) / len, psi = Math.atan2(ux, uz);
  const { spawnSync } = await import('node:child_process');
  mkdirSync(resolve(dir, 'sheet-frames'), { recursive: true });
  if (MIRROR) { console.log('  mirror:', JSON.stringify(await page.evaluate(mirror.installMirror, { fps: 15 }).catch((e) => String(e)))); result.picture = await page.evaluate(seeTheBay).catch((e) => ({ remounted: false, why: String(e) })); console.log('  the bay under the interface:', JSON.stringify(result.picture)); await sleep(page, 1200); }
  await page.evaluate((id) => { const A = window.__ARCADE; if (A.fleet.active) A.fleet.leave(true); A.fleet.board(id); A.fleet.active.pushOff = 0; }, id);
  await sleep(page, 2500);
  const fast = id === 'scull' ? 3.4 : 2.1;
  const passes = Math.max(1, Math.min(6, Number(opt('passes', '1')) || 1));
  const every = [];
  let n = 0; const shots = [];
  await page.evaluate(() => window.__app.setFreeCam(false));
  for (let pass = 1; pass <= passes; pass++) {
  await keys(page, [], ['KeyW']);
  await page.evaluate(([id, x, z, psi, u]) => { const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id); c.pushOff = 0; c.s.x = x; c.s.z = z; c.s.psi = psi; c.s.u = u; c.s.v = 0; c.s.w = 0; }, [id, L.sx - ux * 25, L.sz - uz * 25, psi, fast]);
  await keys(page, ['KeyW']);
  // the watch: every frame until she is past the line; the cox keeps her on the lane
  await page.evaluate(([id, L, ux, uz, psi, len]) => {
    const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id), a = window.__app;
    const bins = []; for (let i = 0; i < Math.ceil(len / 50); i++) bins.push({ from: i * 50, frames: 0, deckWet: 0, deckMost: -9, camUnder: 0, camLow: 0, camLeast: 9, seaLow: 9, seaHigh: -9, rough: 0, speed: 0, rollMost: 0, pitchMost: 0, t0: null, t1: null });
    const W = window.__ROW_COURSE = { done: false, d: -25, frames: 0, bins, t0: performance.now(), startT: null, endT: null, strokes0: c.strokes, dry: true };
    const tick = () => {
      const dx = c.s.x - L.sx, dz = c.s.z - L.sz, d = dx * ux + dz * uz, off = -dx * uz + dz * ux;
      // the cox: back onto the lane's middle, gently
      c.s.psi += (psi + Math.max(-0.12, Math.min(0.12, off * 0.02)) - c.s.psi) * 0.05; // (off is metres to the right of the lane, as along() in course.ts has it; a larger heading turns her to the left)
      W.d = d; W.frames++;
      if (d >= 0 && W.startT === null) W.startT = performance.now();
      if (d >= 0 && d < len) {
        const b = bins[Math.min(bins.length - 1, Math.floor(d / 50))]; const now = performance.now();
        if (b.t0 === null) b.t0 = now; b.t1 = now;
        b.frames++;
        if (c.deckSea !== null && c.deckSea !== undefined) { if (c.deckSea > 0) b.deckWet++; if (c.deckSea > b.deckMost) b.deckMost = c.deckSea; }
        const up = a.camera.position.y - c.seaAtCam; if (up < 0) b.camUnder++; if (up < 0.25) b.camLow++; if (up < b.camLeast) b.camLeast = up;
        if (c.sea.h < b.seaLow) b.seaLow = c.sea.h; if (c.sea.h > b.seaHigh) b.seaHigh = c.sea.h;
        b.rough += c.rough; b.speed += c.speed; b.rollMost = Math.max(b.rollMost, Math.abs(c.float.roll)); b.pitchMost = Math.max(b.pitchMost, Math.abs(c.float.pitch));
        if (!c.dry) W.dry = false;
      }
      if (d >= len + 4 || performance.now() - W.t0 > 420000) { W.done = true; W.endT = performance.now(); W.strokes = c.strokes - W.strokes0; return; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
  }, [id, L, ux, uz, psi, len]);
  for (;;) {
    const st = await page.evaluate(() => ({ done: window.__ROW_COURSE.done, d: window.__ROW_COURSE.d }));
    if (st.done) break;
    if (st.d >= 0) {
      const file = `${String(++n).padStart(3, '0')}.jpg`;
      let lag = -1; if (MIRROR) lag = await page.evaluate(mirror.mirrorFresh).catch(() => -1);
      const f = await page.evaluate((id) => { const c = window.__ARCADE.fleet.crafts.find((k) => k.id === id), a = window.__app; return { d: Math.round(window.__ROW_COURSE.d), up: +(a.camera.position.y - c.seaAtCam).toFixed(2), deck: c.deckSea === null ? null : +c.deckSea.toFixed(2), rise: +c.camRise.toFixed(2) }; }, id);
      await page.screenshot({ path: resolve(dir, 'sheet-frames', file), type: 'jpeg', quality: 70 });
      shots.push({ file, pass, lagMs: lag, ...f });
    }
    await sleep(page, 1700);
  }
  every.push(await page.evaluate(() => { const w = window.__ROW_COURSE; return { frames: w.frames, seconds: w.startT !== null && w.endT !== null ? (w.endT - w.startT) / 1000 : null, strokes: w.strokes, dry: w.dry, bins: w.bins }; }));
  { const w = every[every.length - 1]; const fr = w.bins.reduce((a, b) => a + b.frames, 0), wet = w.bins.reduce((a, b) => a + b.deckWet, 0), most = Math.max(...w.bins.map((b) => b.deckMost)), lo = Math.min(...w.bins.map((b) => b.seaLow)), hi = Math.max(...w.bins.map((b) => b.seaHigh)); console.log(`  pass ${pass} of ${passes}: ${w.seconds === null ? '?' : w.seconds.toFixed(1)} s, deck wet ${fr ? ((100 * wet) / fr).toFixed(1) : '?'} % (most ${most < -8 ? 'n/a' : most.toFixed(2)}), sea ${lo.toFixed(2)} to ${hi.toFixed(2)}`); }
  }
  await keys(page, [], ['KeyW']);
  // every pass added together, stretch by stretch
  const W = every.reduce((a, w) => { if (!a) return JSON.parse(JSON.stringify(w)); a.frames += w.frames; a.seconds = a.seconds !== null && w.seconds !== null ? a.seconds + w.seconds : null; a.strokes += w.strokes; a.dry = a.dry && w.dry; w.bins.forEach((b, i) => { const t = a.bins[i]; const dur = (t.t1 - t.t0) + (b.t1 - b.t0); t.frames += b.frames; t.deckWet += b.deckWet; t.deckMost = Math.max(t.deckMost, b.deckMost); t.camUnder += b.camUnder; t.camLow += b.camLow; t.camLeast = Math.min(t.camLeast, b.camLeast); t.seaLow = Math.min(t.seaLow, b.seaLow); t.seaHigh = Math.max(t.seaHigh, b.seaHigh); t.rough += b.rough; t.speed += b.speed; t.rollMost = Math.max(t.rollMost, b.rollMost); t.pitchMost = Math.max(t.pitchMost, b.pitchMost); t.t0 = 0; t.t1 = dur; }); return a; }, null);
  const r = (v, k = 100) => Math.round(v * k) / k;
  const perPass = every.map((w, i) => { const fr = w.bins.reduce((a, b) => a + b.frames, 0), wet = w.bins.reduce((a, b) => a + b.deckWet, 0); return { pass: i + 1, seconds: w.seconds === null ? null : r(w.seconds, 10), strokes: w.strokes, deckWetPct: fr ? r((100 * wet) / fr, 10) : null, deckMost: (() => { const m = Math.max(...w.bins.map((b) => b.deckMost)); return m < -8 ? null : r(m); })(), seaLow: r(Math.min(...w.bins.map((b) => b.seaLow))), seaHigh: r(Math.max(...w.bins.map((b) => b.seaHigh))), cameraUnderPct: fr ? r((100 * w.bins.reduce((a, b) => a + b.camUnder, 0)) / fr, 10) : null }; });
  const rows = W.bins.filter((b) => b.frames).map((b) => ({ from: b.from, to: b.from + 50, frames: b.frames, seconds: r((b.t1 - b.t0) / 1000, 10), speed: r(b.speed / b.frames), seaLow: r(b.seaLow), seaHigh: r(b.seaHigh), range: r(b.seaHigh - b.seaLow), rough: r(b.rough / b.frames, 1000), deckWetPct: r((100 * b.deckWet) / b.frames, 10), deckMost: b.deckMost < -8 ? null : r(b.deckMost), cameraUnderPct: r((100 * b.camUnder) / b.frames, 10), cameraWithin25cmPct: r((100 * b.camLow) / b.frames, 10), cameraLeast: r(b.camLeast), rollMostDeg: r(b.rollMost * 57.2958, 10), pitchMostDeg: r(b.pitchMost * 57.2958, 10) }));
  const tot = rows.reduce((a, b) => ({ frames: a.frames + b.frames, wet: a.wet + (b.deckWetPct * b.frames) / 100, under: a.under + (b.cameraUnderPct * b.frames) / 100 }), { frames: 0, wet: 0, under: 0 });
  result.course = { boat: id, lane: which, from: [L.sx, L.sz], to: [r(L.fx, 10), r(L.fz, 10)], lengthM: Math.round(len), passes, perPass, seconds: W.seconds === null ? null : r(W.seconds, 10), strokes: W.strokes, dryInside: W.dry, deckWetPctOverall: tot.frames ? r((100 * tot.wet) / tot.frames, 10) : null, cameraUnderPctOverall: tot.frames ? r((100 * tot.under) / tot.frames, 10) : null, per50m: rows, stills: shots };
  for (const b of rows) console.log(`  ${String(b.from).padStart(3)}-${String(b.to).padEnd(3)} m: sea ${b.seaLow} to ${b.seaHigh} (range ${b.range}), rough ${b.rough}, deck wet ${b.deckWetPct} % (most ${b.deckMost}), camera under ${b.cameraUnderPct} % (least ${b.cameraLeast} above), roll ${b.rollMostDeg}, pitch ${b.pitchMostDeg}, ${b.speed} m/s`);
  console.log(`  overall (${passes} pass${passes > 1 ? 'es' : ''}): ${result.course.seconds} s, ${W.strokes} strokes, deck wet ${result.course.deckWetPctOverall} %, camera under ${result.course.cameraUnderPctOverall} %, dry inside ${W.dry}; ${shots.length} stills`);
  // the stills as contact sheets, 24 to a sheet (the frames themselves stay on the box)
  for (let i = 0, k = 1; i < shots.length; i += 24, k++) {
    const ff = spawnSync('ffmpeg', ['-hide_banner', '-loglevel', 'error', '-nostdin', '-n', '-start_number', String(i + 1), '-i', resolve(dir, 'sheet-frames', '%03d.jpg'), '-frames:v', '1', '-vf', `select='lte(n\\,23)',scale=480:-2,tile=6x4:padding=4:color=white`, '-q:v', '4', resolve(dir, `sheet-${String(k).padStart(2, '0')}.jpg`)], { encoding: 'utf8' });
    if (ff.status !== 0) { result.course.sheetError = String(ff.stderr || ff.error || '').slice(0, 300); break; }
  }
  await page.evaluate(() => { const A = window.__ARCADE; try { if (A.fleet.active) A.fleet.leave(true); } catch (e) { /* stays */ } });
}

// ------------------------------------------------------------------ run
const RUN = { budget: partBudget, cards: partCards, look: partLook, course: partCourse };
let code = 6;
let servedNote = null;
try {
  if (served && process.env.PLAYTEST_SOURCE_MANIFEST && !has('allow-unverified')) {
    const manifest = JSON.parse(readFileSync(process.env.PLAYTEST_SOURCE_MANIFEST, 'utf8'));
    const sv = await served.verifyServed({ url, manifest }).catch((e) => ({ url, verified: false, unreadable: [String(e.message || e)] }));
    servedNote = { verified: !!sv.verified, checked: sv.checked ?? null, asked: sv.asked ?? null, differentCount: sv.differentCount ?? null, source: process.env.PLAYTEST_SOURCE_LABEL ?? null, tree: process.env.PLAYTEST_SOURCE_TREE ?? null };
    result.served = servedNote;
    if (!sv.verified) { if (BATCH) { console.error(`row-sea batch: not played: the served build is not the meant build (${served.servedLine ? served.servedLine(sv) : 'unverified'})`); process.exit(5); } process.exit(finish({ class: 'environment', outcome: `not played: the served build is not the meant build (${served.servedLine ? served.servedLine(sv) : 'unverified'})` })); }
  }
  if (BATCH) {
    // several parts in one browser, under one play slot: each job is a new page (its own flags), its own folder and its own record
    const jobs = JSON.parse(readFileSync(resolve(opt('jobs', '')), 'utf8'));
    const root = resolve(dir);
    const { browser, context } = await launch({ viewport: { width: 1280, height: 720 }, headless: true, label: `row-sea batch of ${jobs.length} (03 Oars)` });
    let ran = 0, broke = 0, skipped = 0;
    try {
      for (const job of jobs) {
        const d = resolve(root, job.name);
        if (!PARTS.includes(job.part) || !fresh(d)) { console.log(`=== ${job.name}: ${PARTS.includes(job.part) ? 'its folder is not empty: not played again' : `no such part "${job.part}"`}`); skipped++; continue; }
        console.log(`=== ${job.name} (${job.part} ${(job.args || []).join(' ')}) at ${new Date().toISOString().slice(11, 19)} UTC`);
        ARGV = [job.part, d, url, ...(job.args || [])];
        part = job.part; dir = d; FLAGS = opt('flags', '');
        mkdirSync(resolve(dir, 'stills'), { recursive: true });
        pageErrors = []; consoleLines = [];
        result = record(); result.served = servedNote; result.batch = { of: jobs.length, name: job.name };
        try { await RUN[part](context); finish(); ran++; }
        catch (e) { const msg = String(e && e.stack ? e.stack : e).slice(0, 900); console.error(`row-sea: ${job.name}: ${msg}`); if (!existsSync(resolve(dir, 'result.json'))) finish({ class: 'harness', outcome: `the script broke: ${msg.split('\n')[0]}`, stopped: msg }); broke++; }
        for (const p of context.pages()) await p.close().catch(() => {});
      }
    } finally { await browser.close().catch(() => {}); }
    console.log(`[row-sea batch] ${ran} ran to their end, ${broke} broke, ${skipped} not played`);
    process.exit(broke ? 6 : 0);
  }
  const { browser, context } = await launch({ viewport: { width: 1280, height: 720 }, headless: true, label: `row-sea ${part}` });
  try {
    await RUN[part](context);
    code = finish();
  } finally { await browser.close().catch(() => {}); }
} catch (e) {
  const msg = String(e && e.stack ? e.stack : e).slice(0, 900);
  console.error(`row-sea: ${msg}`);
  if (!BATCH && !existsSync(resolve(dir, 'result.json'))) code = finish({ class: 'harness', outcome: `the script broke: ${msg.split('\n')[0]}`, stopped: msg });
}
process.exit(code);
