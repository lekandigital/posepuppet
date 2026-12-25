#!/usr/bin/env node
// cur-frame — 02 The Current in the DEFAULT game, through the default interface (2026-12-25).
//
// The default interface is Astra's own package in a frame over the bay (07 Glass). This script
// drives the browser from OUTSIDE, as 09's lab-frame.mjs does and with its helpers' shapes: every
// press is a real pointer press hit-tested by the browser, every key a real key. What it judges is
// read from the GAME: the director's own plan and clock, the book's plan rule, the bus, the saved
// document. It is the check that the things 02 restored on 2026-12-24 and 25 are true in the game a
// player gets, not only in Node.
//
//   node tools/playtest/policies/cur-frame.mjs <part> <new folder> <url> [--flags=<query>]
//
//   plan     a FRESH SAVING profile: Today and the director agree on the introductory Dip with
//            nothing chosen; How long pressed to Swim, Voyage and Dip, the current on offer is
//            composed again each time and Today says the same; the outing launched by Today's own
//            button begins as what was shown; Astra's countdown is the director's clock; Pause
//            holds it; Finish ends it once and the ending carries the four beats
//   welcome  a profile last swum six days before: the easy Dip by default, although a Voyage is
//            saved; what Today shows; what is launched; the older save not rewritten by looking
//   clock    a Dip swum to its end by the keyboard, steered along the light (a real key held to
//            turn): the countdown read every second (never rising, never nought before the end),
//            the outing ending once by itself, at home or by its clock; the ending's place, the hour,
//            the heading and the game's actual camera against the place's view; the water-query
//            points the current holds; the finishing places it has in this world
//   adrift   the same Dip by a player who only kicks and never steers (09's `expire`, read from
//            the director): the game ends it by itself at its planned time
//   pod      a real surge: kicks by the keyboard until 01's verb says the second tier, both of the
//            pod's companions called alongside by 08's bay and let go when the tier falls
//   escort   the humpback's escort asked for by name: how near a keyboard swimmer stays to her
//            at an ordinary pace, and whether they had to circle to do it
//   reflect  a FRESH SAVING profile, two short outings ended by Finish: Astra's results carry the
//            ending's four beats and its two optional questions, unanswered each time; an answer
//            pressed in Astra's own results is what the saved document then holds, on 02's scale
//            of one to five (Bad 1 .. Great 5; Easy 1 .. Max 5), on that outing and no other; and
//            the next current is eased by it as the composer's rule says (the middle answers ease
//            nothing; "Hard" eases a little)
//
// And two parts that are PICTURES, for a person to look at. They are not the default interface: the
// interface is switched off by address (?uiOff) and the hour is set by 08's ?bayMood, so that the
// bay can be seen; on the box the picture is the engine's finished frame, read back by the lab's
// mirror. They judge only what is read from the game:
//
//   view     each finishing place another owner authored, and the point, in this world: the
//            dolphin put where an ending leaves it (08's ?bayStart: three metres short of the place,
//            on the place's own heading) at an hour the place suits; where the game's own chase
//            camera then looks against the place's view, and how far under the surface it is; a
//            still from the chase camera and one from above the water (the engine's free camera)
//   podlook  the pod called alongside by a real second tier and let go, in daylight: stills
//
// The result is `<folder>/result.json` (never written over): `ok` and a `verdict` only when every
// check could be judged; a check that could not be made leaves it `inconclusive`, never a pass.
// Exit: 0 pass · 1 fail · 4 inconclusive · 5 not the meant build · 6 the script broke.
//
// What it cannot say: whether any of it is pleasant, clear or fair to a person. Every "player" here
// is this script.
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { resolve, join } from 'node:path';
import { hostname } from 'node:os';
import { launch } from '../lib/browser.mjs';
import { mirrorWanted, installMirror, mirrorFresh } from '../lib/mirror.mjs';
import { verifyServed, servedLine } from '../lib/served.mjs';

const PARTS = ['plan', 'welcome', 'clock', 'adrift', 'pod', 'escort', 'reflect', 'view', 'podlook'];
const pos = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const [part, dir, url] = pos;
if (!PARTS.includes(part) || !dir || !url) { console.error(`usage: cur-frame.mjs <${PARTS.join('|')}> <new folder> <url> [--flags=<query>]`); process.exit(2); }
if (existsSync(resolve(dir, 'result.json')) || (existsSync(dir) && readdirSync(dir).length)) { console.error(`cur-frame: ${dir} is not empty. A record is never written over: name a new folder.`); process.exit(2); }
mkdirSync(resolve(dir, 'stills'), { recursive: true });
const FLAGS = opt('flags', '');
const where = process.env.PLAYTEST_WHERE || (process.platform === 'darwin' ? 'mac' : hostname());
const MIRROR = mirrorWanted();
/** a picture part: the interface is off by address, and the bay alone is read */
const PLAIN = part === 'view' || part === 'podlook';
const MIN = { plan: 12, welcome: 5, clock: 8, adrift: 3, pod: 4, escort: 3, reflect: 8, view: 3, podlook: 2 };

// ---------------------------------------------------------------- the record
const checks = [], pageErrors = [], consoleLines = [];
const judge = (name, ok, text) => { checks.push({ name, judged: true, ok: !!ok, text: String(text ?? '') }); console.log(`  ${ok ? 'yes ' : 'NO  '} ${name}: ${text ?? ''}`); return !!ok; };
const note = (name, text) => { checks.push({ name, judged: false, ok: null, text: String(text ?? '') }); console.log(`  note ${name}: ${text ?? ''}`); };
const cannot = (name, text) => { checks.push({ name, judged: true, ok: null, text: String(text ?? '') }); console.log(`  ?    ${name}: ${text ?? ''}`); };
const result = { script: 'cur-frame', part, url, flags: FLAGS || null, at: new Date().toISOString(), where, evidence: 'synthetic: this script, by real presses and real keys in a headless browser; no person', interface: null, world: null, served: null, checks, stills: [], samples: null };
let stillN = 0;
function finish(extra = {}) {
  Object.assign(result, extra);
  result.pageErrors = pageErrors.slice(0, 12); result.console = consoleLines.slice(0, 40);
  if (!result.class) {
    const judged = checks.filter((c) => c.judged), failed = judged.filter((c) => c.ok === false), open = judged.filter((c) => c.ok === null);
    if (failed.length) { result.ok = false; result.verdict = `FAIL: ${failed.map((c) => c.name).join('; ')}`.slice(0, 700); }
    else if (open.length) { result.class = 'inconclusive'; result.outcome = `could not be judged here: ${open.map((c) => c.name).join('; ')}`.slice(0, 700); result.verdict = `INCONCLUSIVE: ${result.outcome}`; }
    else if (judged.length < (MIN[part] ?? 3)) { result.class = 'harness'; result.outcome = `only ${judged.length} checks were made (${MIN[part]} at the least are this part's): the script did not get through it`; }
    else { result.ok = true; result.verdict = `PASS: ${judged.length} of ${judged.length} checks`; }
  }
  writeFileSync(resolve(dir, 'result.json'), JSON.stringify(result, null, 1), { flag: 'wx' });
  console.log(`[cur-frame ${part}] ${result.verdict ?? `${result.class}: ${result.outcome}`}`);
  return result.ok === true ? 0 : result.ok === false ? 1 : result.class === 'harness' ? 6 : result.class === 'environment' ? 5 : 4;
}

// ---------------------------------------------------------------- the page
/** save: let it save (this run's own, empty profile). query: more of the address. */
async function boot(context, { save = true, query = '' } = {}) {
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { const t = m.text(); if (/arcade director|water-query|finishing places/.test(t) || (m.type() === 'error' && !/favicon|Failed to load resource/.test(t))) consoleLines.push(`${m.type()}: ${t.slice(0, 260)}`); });
  const q = ['noAudio', 'noCamera', save ? '' : 'noSave', 'today=1', query, FLAGS].filter(Boolean).join('&');
  const address = `${url.replace(/\/$/, '')}/${q ? `?${q}` : ''}`;
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__ARCADE)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  const up = '!!window.__GLASS && window.__GLASS.mode === "astra" && !!window.__GLASS.astra && window.__GLASS.astra.isShown';
  const cameUp = await page.waitForFunction(up, null, { timeout: 90000 }).then(() => true).catch(() => false);
  const iface = await page.evaluate(() => ({ layer: !!window.__GLASS, mode: window.__GLASS ? window.__GLASS.mode ?? null : null, shown: !!(window.__GLASS && window.__GLASS.astra && window.__GLASS.astra.isShown), frame: !!document.querySelector('.ba-astra iframe') }));
  await page.waitForTimeout(1500);
  await page.evaluate(() => {
    window.__CUR_BUS = [];
    const cut = (d) => { try { return JSON.parse(JSON.stringify(d, (k, v) => (typeof v === 'string' && v.length > 80 ? v.slice(0, 80) : v))); } catch (e) { return null; } };
    try { window.__ARCADE.kernel.bus.onAny((e) => { if (window.__CUR_BUS.length < 8000 && /^(outing:|event:|current:|welcome:|surge:|world:appearance|craft:|settings:change|tide:|chapter:|log:|mark:|postcard:|deep:touch)/.test(e.type)) window.__CUR_BUS.push({ type: e.type, ms: Math.round(e.ms), d: cut(e.data) }); }); } catch (e) { window.__CUR_BUS_ERROR = String(e && e.message); }
  }).catch(() => {});
  result.interface = iface; result.address = address;
  result.world = await page.evaluate(() => { try { const a = window.__app; return { terrainSize: a.terrainData ? a.terrainData.size ?? null : null, director: window.__ARCADE.state(['outing']).outing ? window.__ARCADE.state(['outing']).outing.world : null }; } catch (e) { return null; } }).catch(() => null);
  return { page, address, iface, cameUp };
}
/** everything 02 says of itself, and what the interface shows, in one look */
const st = (page) => page.evaluate(() => {
  const A = window.__ARCADE, S = A.state(['current', 'outing', 'today', 'ui', 'session', 'mode', 'ending', 'verb', 'bayLife', 'passage', 'card', 'tide', 'progress']);
  const G = window.__GLASS, d = window.__TIDEWATER_DOLPHIN.state();
  let snap = null; try { snap = G && G.astra && G.astra.api ? G.astra.api.read() : null; } catch (e) { /* not mounted */ }
  let clock = null, dir = null;
  try { dir = A.director || A.current || null; clock = dir && dir.clock ? dir.clock() : null; } catch (e) { clock = { error: String(e && e.message) }; }
  let pauses = null; try { pauses = !!A.kernel.hud.card.pauses; } catch (e) { /* no card */ }
  let saved = null; try { const v = localStorage.getItem('bodyarcade.tidewater.progress.v2'); saved = v ? { bytes: v.length, hash: (() => { let h = 0x811c9dc5; for (let i = 0; i < v.length; i++) { h ^= v.charCodeAt(i); h = Math.imul(h, 0x01000193); } return (h >>> 0).toString(16); })() } : null; } catch (e) { saved = null; }
  const ui = S.ui || {}, a = ui.astra || null, cur = S.current || {}, out = S.outing || {};
  const cam = (() => { try { const c = window.__app.camera, e = c.matrixWorldInverse.elements; return { x: +c.position.x.toFixed(1), y: +c.position.y.toFixed(2), z: +c.position.z.toFixed(1), yaw: +Math.atan2(-e[2], -e[10]).toFixed(2) }; } catch (e) { return null; } })();
  // (the water at the camera as the engine's own water query has it, and whether that reading is live)
  const water = (() => { try { const a = window.__app; return { atCamera: typeof a.cameraWaterHeight === 'number' ? +a.cameraWaterHeight.toFixed(2) : null, queryLive: !!(a.query && a.query.cpuValid) }; } catch (e) { return null; } })();
  return {
    mode: G ? G.mode ?? null : null, card: ui.card ?? null, pauses, page: a ? a.page : null, active: a ? a.active ?? null : null, completed: a ? a.completed ?? null : null, errors: a ? a.errors ?? [] : [],
    prefs: snap ? snap.preferences : null, remaining: snap ? snap.remaining ?? null : null, elapsed: snap && snap.session ? snap.session.elapsed ?? null : null,
    clock, hasClock: !!(dir && dir.clock), hasCompose: !!(dir && dir.compose), hasPod: !!(dir && Array.isArray(dir.pod)), podN: dir && Array.isArray(dir.pod) ? dir.pod.length : 0,
    today: S.today ? { plan: S.today.plan ?? null, suggested: S.today.suggested ?? null, running: S.today.running ?? null, first: S.today.first, welcomeBack: S.today.welcomeBack } : null,
    plan: out.plan ? { length: out.plan.length, mood: out.plan.mood, totalSec: out.plan.totalSec, first: out.plan.first, welcomeBack: out.plan.welcomeBack, explicit: out.plan.explicit ?? null, events: out.plan.events, nth: out.plan.nth } : null,
    planNow: out.planNow ?? null, last: out.last ?? null, finishes: out.finishes ?? null, rejected: out.rejected ?? null, moved: out.moved ?? null, keepOut: out.keepOut ?? null, hour: out.hour ?? null, anchors: out.anchors ?? null,
    cur: { phase: cur.phase ?? null, i: cur.i ?? null, kind: cur.kind ?? null, event: cur.event ?? null, t: cur.t ?? null, clock: cur.clock ?? null, remaining: cur.remaining ?? null, total: cur.total ?? null, homeward: cur.homeward ?? null, stood: cur.stood ?? null, aim: cur.aim ?? null, to: cur.to ?? null, length: cur.length ?? null, sea: cur.sea ?? null, pod: cur.pod ?? null, target: cur.target ?? null, run: cur.run ?? null, luma: cur.luma ?? null, off: cur.off ?? null, along: cur.along ?? null, legLength: cur.legLength ?? null, gate: cur.gate ?? null, cue: cur.cue ?? null, motes: cur.motes ?? null },
    ending: S.ending ? { title: S.ending.title, outing: S.ending.outing, moment: S.ending.moment, tide: S.ending.tide, log: S.ending.log, next: S.ending.next, events: S.ending.events, activeSec: S.ending.activeSec, playSec: S.ending.playSec } : null,
    verb: S.verb ? { tier: S.verb.tier ?? null, surge: S.verb.surge ?? null, kicks: S.verb.kicks ?? null } : null, bayLife: S.bayLife ? { pod: S.bayLife.pod ?? null, tier: S.bayLife.tier ?? null, whale: S.bayLife.whale ?? null } : null,
    playSec: S.session && typeof S.session.playSec === 'number' ? +S.session.playSec.toFixed(2) : null,
    x: +d.x.toFixed(1), z: +d.z.toFixed(1), y: +d.y.toFixed(2), yaw: +d.yaw.toFixed(3), speed: +(d.speed ?? 0).toFixed(2), kicks: d.kickCount, cam, water, saved, playerMode: S.mode ?? null, hudCue: (() => { try { const c = A.kernel.hud.cue.get(); return c ? c.text ?? null : null; } catch (e) { return null; } })(),
    // (an event's own line is not the cue: the director gives it with the event's big number, hud.number 'event')
    evLine: (() => { try { const n = A.kernel.hud.number.entries().find(([key]) => key === 'event'); return n && n[1] ? { label: n[1].label ?? null, cue: n[1].cue ?? '' } : null; } catch (e) { return null; } })(),
  };
});
const F = (page) => page.frameLocator('.ba-astra iframe');
const bus = (page, re) => page.evaluate((src) => (window.__CUR_BUS || []).filter((e) => new RegExp(src).test(e.type)), re.source);
let mirrored = false;
async function still(page, name) {
  const file = `${String(++stillN).padStart(2, '0')}-${name}.jpg`;
  // (on the box the game's canvas is never presented: the lab's mirror paints the engine's finished frame over it. Put in at the
  // first picture only, and the interface is left as it is: a picture is evidence for a person, never a check)
  try { if (MIRROR && !mirrored) { mirrored = true; result.mirror = await page.evaluate(installMirror, { fps: 8 }).catch((e) => ({ error: String(e.message || e) })); await page.waitForTimeout(900); }
    if (MIRROR) { await page.evaluate(mirrorFresh).catch(() => -1); await page.waitForTimeout(120); } await page.screenshot({ path: join(resolve(dir, 'stills'), file), type: 'jpeg', quality: 86 }); result.stills.push(file); } catch (e) { /* a picture is evidence, not a check */ }
}
async function until(page, test, ms) {
  const t0 = Date.now(); let s = await st(page);
  while (!test(s) && Date.now() - t0 < ms) { await page.waitForTimeout(120); s = await st(page); }
  return { s, took: (Date.now() - t0) / 1000, held: !!test(s) };
}
const press = async (page, name, { exact = true, wait = 600 } = {}) => { await F(page).getByRole('button', { name, exact }).first().click({ timeout: 8000 }); await page.waitForTimeout(wait); };
const controls = (page) => page.evaluate(() => { try { const d = document.querySelector('.ba-astra iframe').contentDocument; return [...d.querySelectorAll('button, [role=button], [role=radio], [role=tab], [role=switch]')].slice(0, 80).map((e) => `${e.getAttribute('role') || e.tagName.toLowerCase()}:${(e.getAttribute('aria-label') || e.textContent || '').trim().replace(/\s+/g, ' ').slice(0, 40)}${e.getAttribute('aria-checked') === 'true' ? '*' : ''}`); } catch (e) { return [String(e && e.message)]; } });
/** How long, as Today's own control shows it: the radio that is checked */
const shown = (page) => page.evaluate(() => { try { const d = document.querySelector('.ba-astra iframe').contentDocument; const r = [...d.querySelectorAll('[role=radio]')].filter((e) => /^(Dip|Swim|Voyage)/.test((e.getAttribute('aria-label') || e.textContent || '').trim())); const c = r.find((e) => e.getAttribute('aria-checked') === 'true'); return c ? (c.getAttribute('aria-label') || c.textContent || '').trim().replace(/\s+/g, ' ') : null; } catch (e) { return null; } });
const choose = async (page, name) => { await F(page).getByRole('radio', { name: new RegExp(`^${name}`) }).first().click({ timeout: 8000 }); await page.waitForTimeout(900); };
async function launchOuting(page) {
  const b = F(page).locator('section.daily .row.launch button', { hasText: /^(Swim|Row|Fly)$/ }).first();
  const label = (await b.innerText({ timeout: 8000 }).catch(() => '')).trim();
  await b.click({ timeout: 8000 });
  const r = await until(page, (s) => s.page === 'Play' && s.card === 'none', 15000);
  return { label, ...r };
}
const LEN = ['dip', 'swim', 'voyage'];
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const brief = (o) => JSON.stringify(o).slice(0, 420);

/** Swim by the keyboard: Space held to swim, A or D held to turn toward `aimOf(s)`. Looks ten times a
 *  second; calls each(s, t) once a second. Ends when `done(s)` or after `maxS`. Real keys throughout. */
async function swim(page, { maxS, done, each, aimOf, steer = true, throttle = null }) {
  // (the picture parts have no interface to read: they read the bay alone)
  const read = PLAIN ? look : st;
  const t0 = Date.now(); let s = await read(page), lastEach = -1, down = null, sign = 0, probe = null, turned = 0, lastYaw = s.yaw;
  await page.keyboard.down('Space');
  let swimming = true, glidedS = 0, lastT = 0;
  try {
    while ((Date.now() - t0) / 1000 < maxS) {
      s = await read(page);
      const t = (Date.now() - t0) / 1000;
      // (a glide: Space let go while `throttle` says so)
      const wantSwim = throttle ? !!throttle(s) : true;
      if (wantSwim !== swimming) { if (wantSwim) await page.keyboard.down('Space'); else await page.keyboard.up('Space'); swimming = wantSwim; }
      if (!swimming) glidedS += t - lastT;
      lastT = t;
      turned += Math.abs(wrap(s.yaw - lastYaw)); lastYaw = s.yaw;
      if (Math.floor(t) !== lastEach) { lastEach = Math.floor(t); if (each) await each(s, t, turned); }
      if (done && done(s)) break;
      if (s.page !== 'Play' || s.card !== 'none') { await page.waitForTimeout(150); continue; }
      const aim = steer ? (aimOf ? aimOf(s) : s.cur.aim) : null;
      if (aim) {
        const err = wrap(Math.atan2(aim.x - s.x, aim.z - s.z) - s.yaw);
        // which key turns which way is found once, by trying D for a moment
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
  } finally { if (down) await page.keyboard.up(down).catch(() => {}); await page.keyboard.up('Space').catch(() => {}); }
  return { s, seconds: (Date.now() - t0) / 1000, turned, sign, glidedS };
}

// ---------------------------------------------------------------- plan
async function partPlan(context) {
  const b = await boot(context); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame)', b.cameUp && b.iface.frame && b.iface.mode === 'astra', brief(b.iface))) return;
  let s = await st(page);
  judge('this build has what 02 restored: the director\'s clock, compose and the pod', s.hasClock && s.hasCompose && s.hasPod && s.podN === 2, `clock ${s.hasClock}, compose ${s.hasCompose}, pod ${s.hasPod} (${s.podN})`);
  const first = await shown(page);
  judge('a fresh saving profile, nothing chosen: Today, the book and the director all say the introductory Dip', !!s.today && s.today.plan && s.today.plan.length === 'dip' && s.today.plan.why === 'first' && !!s.plan && s.plan.length === 'dip' && s.plan.first === true && /^Dip/.test(first ?? '') && s.prefs && LEN[s.prefs.duration] === 'dip' && s.saved === null,
    `Today's control shows "${first}" (Astra's duration ${s.prefs ? s.prefs.duration : '?'}); the book's plan ${brief(s.today && s.today.plan)}; the director's plan ${brief(s.plan)}; saved document: ${s.saved ? 'there' : 'none yet'}`);
  await still(page, 'today-fresh');
  // each length chosen in turn: the current on offer is composed again, at once, before anything is launched
  const rows = [];
  for (const name of ['Swim', 'Voyage', 'Dip', 'Swim']) {
    await choose(page, name);
    s = await st(page);
    rows.push({ pressed: name, shows: await shown(page), plan: s.plan && s.plan.length, total: s.plan && s.plan.totalSec, explicit: s.plan && s.plan.explicit && s.plan.explicit.length, first: s.plan && s.plan.first, bookPlan: s.today && s.today.plan && s.today.plan.length, why: s.today && s.today.plan && s.today.plan.why, phase: s.cur.phase, nth: s.plan && s.plan.nth });
  }
  judge('How long pressed to Swim, Voyage, Dip and Swim again: each time Today, the book and the director\'s composed current say the length that was pressed, as the player\'s choice, and it is still the day\'s first current, not yet begun',
    rows.every((r) => new RegExp(`^${r.pressed}`).test(r.shows ?? '') && r.plan === r.pressed.toLowerCase() && r.bookPlan === r.plan && r.explicit === true && r.why === 'chosen' && r.first === true && r.phase === 'offered' && r.nth === 0), brief(rows));
  judge('the three lengths are composed at about 4, 10 and 18 minutes', rows[2].total >= 200 && rows[2].total <= 330 && rows[0].total >= 480 && rows[0].total <= 720 && rows[1].total >= 850 && rows[1].total <= 1260, `dip ${rows[2].total} s, swim ${rows[0].total} s, voyage ${rows[1].total} s`);
  const starts0 = (await bus(page, /^outing:start$/)).length;
  await still(page, 'today-swim-chosen');
  const L = await launchOuting(page);
  await page.waitForTimeout(1500);
  s = await st(page);
  const starts = await bus(page, /^outing:start$/);
  judge('launched by Today\'s own button, the outing that begins is the one that was shown: a Swim', L.held && starts.length === starts0 + 1 && starts[starts.length - 1].d.length === 'swim' && s.plan.length === 'swim' && s.plan.first === true && s.plan.nth === 0 && s.cur.phase !== 'offered',
    `"${L.label}" pressed; outing:start ${brief(starts.map((e) => e.d))}; the director's plan ${brief(s.plan)}; phase ${s.cur.phase}`);
  // Astra's countdown is the director's clock
  const looks = [];
  await page.keyboard.down('Space');
  for (let i = 0; i < 8; i++) { await page.waitForTimeout(1000); s = await st(page); looks.push({ astra: s.remaining, director: s.clock ? s.clock.remainingSec : null, total: s.clock ? s.clock.totalSec : null, state: s.clock ? s.clock.state : null, elapsed: s.elapsed }); }
  await page.keyboard.up('Space');
  judge('on the water Astra\'s countdown is the director\'s clock (to the second), counts down, and began at the composed plan\'s own time',
    looks.every((l) => l.astra !== null && l.director !== null && Math.abs(l.astra - l.director) <= 1.6 && l.total === rows[3].total) && looks[looks.length - 1].director < looks[0].director - 5 && looks.every((l, i) => i === 0 || l.director <= looks[i - 1].director + 0.01) && looks[0].director <= rows[3].total && looks[0].director >= rows[3].total - 15, brief(looks));
  // Pause holds it
  await F(page).getByRole('button', { name: 'Pause', exact: true }).first().click({ timeout: 8000 });
  const P = await until(page, (x) => x.page === 'Paused', 6000);
  const p0 = await st(page); await page.waitForTimeout(3000); const p1 = await st(page);
  judge('Pause holds the clock: three seconds on it reads the same, and says it is held', P.held && p0.clock && p1.clock && p1.clock.remainingSec === p0.clock.remainingSec && p1.clock.state === 'held' && p1.remaining === p0.remaining, `director ${p0.clock && p0.clock.remainingSec} → ${p1.clock && p1.clock.remainingSec} (${p1.clock && p1.clock.state}); Astra ${p0.remaining} → ${p1.remaining}`);
  // a plan made while this one is in hand is for the next
  note('what the Paused page offers', (await controls(page)).join(' | ').slice(0, 700));
  const made = await page.evaluate(() => { try { const A = window.__ARCADE; const dir = A.director; const before = { length: dir.plan.length, t: dir.outing.t, phase: dir.outing.phase }; const r = dir.again(); const pn = dir.compose({ length: 'voyage' }); const after = { length: dir.plan.length, t: dir.outing.t, phase: dir.outing.phase }; const t = A.state(['today']).today; return { before, againAnswered: r, planNow: pn, after, running: t.running, next: t.plan }; } catch (e) { return { error: String(e && e.message) }; } });
  judge('with the Swim in hand, "another current" is refused and a Voyage planned for next time changes nothing of it: the same outing, the same clock; Today says the Swim is running and the Voyage is next',
    !made.error && made.againAnswered === false && made.after.length === 'swim' && made.after.phase === made.before.phase && Math.abs(made.after.t - made.before.t) < 0.5 && made.running && made.running.length === 'swim' && made.next && made.next.length === 'voyage', brief(made));
  note('how the plan was changed while paused', 'through the director\'s own compose({ length }) from the page, which is what Today\'s control calls through the book (settings:change); the Paused page itself was not asked to show Today');
  // back on the water, then Finish
  await F(page).locator('section.pause button').filter({ hasText: /^\s*Resume\s*$/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(900);
  const r0 = await st(page); await page.keyboard.down('Space'); await page.waitForTimeout(2500); await page.keyboard.up('Space'); const r1 = await st(page);
  judge('Resume lets the clock go on from where it was held', r0.page === 'Play' && r1.clock.remainingSec < p1.clock.remainingSec - 1 && r1.clock.remainingSec > p1.clock.remainingSec - 8 && r1.plan.length === 'swim', `held at ${p1.clock.remainingSec}; now ${r1.clock.remainingSec} (${r1.clock.state})`);
  await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Paused', 6000);
  await F(page).getByRole('button', { name: /Finish session/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(700);
  await press(page, 'Finish', { wait: 1800 });
  const Z = await until(page, (x) => !!x.completed && !x.active, 10000);
  const ends = await bus(page, /^outing:end$/);
  s = Z.s;
  judge('Finish ends the outing once: one outing:end, the clock ended, nothing still under way', Z.held && ends.length === 1 && s.clock && s.clock.state === 'ended' && s.clock.remainingSec === 0 && s.clock.endedBy === 'finish', `outing:end ${ends.length}; clock ${brief(s.clock)}; Astra active ${brief(s.active)}`);
  const e = s.ending;
  judge('the ending is the Swim\'s own, cut short by Finish, with the four beats: what was done, a best moment or none, the tide, the log and its next line',
    !!e && e.outing && e.outing.length === 'swim' && e.outing.finished === false && e.outing.by === 'finish' && e.outing.plannedSec === rows[3].total && typeof e.activeSec === 'number' && !!e.tide && typeof e.tide.words === 'string' && e.tide.words.length > 0 && !!e.log && typeof e.log.nextLine === 'string' && e.log.nextLine.length > 0 && typeof e.next === 'string' && e.next.length > 0 && ('moment' in e),
    brief(e));
  judge('what the last outing was is kept for the record: its length, how it ended, its planned time and the time it ran', !!s.last && s.last.length === 'swim' && s.last.by === 'finish' && s.last.plannedSec === rows[3].total && s.last.ranSec > 5 && s.last.ranSec < 60, brief(s.last && { length: s.last.length, by: s.last.by, plannedSec: s.last.plannedSec, ranSec: s.last.ranSec, clockLeft: s.last.clockLeft, first: s.last.first, explicit: s.last.explicit }));
  await still(page, 'results');
  await press(page, 'Done', { wait: 1500 });
  const D = await until(page, (x) => x.page === 'Today' && x.card === 'menu', 8000);
  s = await st(page);
  const after = await shown(page);
  judge('Done returns to Today, which now offers what was planned while the Swim ran: a Voyage, no longer a first current; the director has composed the day\'s second current to match',
    D.held && /^Voyage/.test(after ?? '') && s.today.plan.length === 'voyage' && s.today.plan.first === false && s.today.running === null && (!s.plan || s.plan.length === 'voyage' || s.cur.phase === 'none' || s.cur.phase === null),
    `Today shows "${after}"; the book's plan ${brief(s.today.plan)}; the director's ${brief(s.plan)} (phase ${s.cur.phase})`);
  const L2 = await launchOuting(page);
  await page.waitForTimeout(1500); s = await st(page);
  const starts2 = await bus(page, /^outing:start$/);
  judge('the next launch is that Voyage, from zero', L2.held && starts2.length === starts.length + 1 && starts2[starts2.length - 1].d.length === 'voyage' && s.plan.length === 'voyage' && s.plan.nth === 1 && s.clock.elapsedSec < 8, `outing:start ${brief(starts2.map((x) => x.d.length))}; plan ${brief(s.plan)}; clock ${brief(s.clock)}`);
  judge('nothing was thrown, in the page or in Astra\'s frame', s.errors.length === 0 && pageErrors.length === 0, `frame: ${s.errors.join(' | ').slice(0, 200) || 'none'}; page: ${pageErrors.join(' | ').slice(0, 300) || 'none'}`);
}

// ---------------------------------------------------------------- welcome
async function partWelcome(context) {
  // a saved profile, version 2, last swum six days before today: three sessions, a week kept, a lively Voyage saved as the setting
  const today = new Date(); const ago = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 6, 12);
  const pad = (n) => String(n).padStart(2, '0'); const dk = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const wk = (d) => { const t = new Date(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate())); const dow = t.getUTCDay() || 7; t.setUTCDate(t.getUTCDate() + 4 - dow); const y0 = new Date(Date.UTC(t.getUTCFullYear(), 0, 1)); return `${t.getUTCFullYear()}-W${pad(Math.ceil(((t - y0) / 86400000 + 1) / 7))}`; };
  const doc = { v: 2, weeks: { [wk(ago)]: { activeSec: 640, days: [dk(ago)], sessions: 3 } }, totals: { sessions: 3, playSec: 1500, activeSec: 640, distanceM: { swim: 2100 }, kicks: 800, strokes: 0, steps: 0, flaps: 0, breaches: 4, outings: 3 },
    settings: { length: 'voyage', mood: 'lively' }, outings: [{ date: dk(ago), length: 'swim', mood: 'steady', finished: true, playSec: 600, activeSec: 400, events: [], declined: 0 }], log: { entries: { 'creature:luma': dk(ago) }, opened: { 1: dk(ago) } } };
  await context.addInitScript((d) => { try { const k = 'bodyarcade.tidewater.progress.v2'; if (!localStorage.getItem(k)) { localStorage.setItem(k, JSON.stringify(d)); window.__CUR_PRELOADED = JSON.stringify(d); } } catch (e) { /* no storage */ } }, doc);
  const b = await boot(context); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame)', b.cameUp && b.iface.frame, brief(b.iface))) return;
  let s = await st(page);
  const sh = await shown(page);
  const raw = await page.evaluate(() => ({ now: localStorage.getItem('bodyarcade.tidewater.progress.v2'), was: window.__CUR_PRELOADED ?? null }));
  judge('six days away, nothing chosen today: the book and the director say an easy Dip, calm, a welcome back, although a lively Voyage is the saved setting', !!s.today && s.today.plan.length === 'dip' && s.today.plan.mood === 'calm' && s.today.plan.why === 'welcome' && s.today.welcomeBack === true && s.plan.length === 'dip' && s.plan.welcomeBack === true,
    `the book's plan ${brief(s.today && s.today.plan)}; the director's ${brief(s.plan)}`);
  // what Today shows is 07's to draw: said as found (07's models.ts takes the saved setting before the book's plan)
  if (/^Dip/.test(sh ?? '')) judge('Today shows the same Dip', true, `"${sh}"`);
  else note('WHAT TODAY SHOWS on a welcome back with a saved length', `Today's control shows "${sh}" (Astra's duration ${s.prefs ? LEN[s.prefs.duration] : '?'}), not the Dip the book plans: 07's Today takes the saved setting before the book's plan (ui/logic/models.ts). Asked of 07 (docs/arcade/02-current/07-today-plan.patch). What is LAUNCHED is checked next: it must be what is shown`);
  judge('opening the game on an older save and looking at Today has not rewritten it: the document in storage is byte for byte what it was', raw.was !== null && raw.now === raw.was, `preloaded ${raw.was ? raw.was.length : 0} bytes; now ${raw.now ? raw.now.length : 0} bytes; ${raw.now === raw.was ? 'identical' : 'DIFFERENT'}`);
  await still(page, 'today-welcome-back');
  const welcomes = await bus(page, /^welcome:back$/);
  note('welcome:back on the bus', `${welcomes.length} (said at arrival, before this script was listening, when 0): ${brief(welcomes.map((e) => e.d))}`);
  const L = await launchOuting(page);
  await page.waitForTimeout(1500); s = await st(page);
  const starts = await bus(page, /^outing:start$/);
  const begun = starts.length ? starts[starts.length - 1].d.length : null;
  judge('what is launched is what Today showed (never one length shown and another begun)', L.held && !!begun && new RegExp(`^${begun}`, 'i').test(sh ?? '') && s.plan.length === begun, `Today showed "${sh}"; outing:start length "${begun}"; the director's plan ${brief(s.plan)}`);
  judge('it is the day\'s first current, begun once, and still a welcome back (eased)', starts.length === 1 && s.plan.nth === 0 && s.plan.welcomeBack === true, `starts ${starts.length}; plan ${brief(s.plan)}`);
  judge('nothing was thrown', s.errors.length === 0 && pageErrors.length === 0, `frame: ${s.errors.join(' | ').slice(0, 200) || 'none'}; page: ${pageErrors.join(' | ').slice(0, 300) || 'none'}`);
}

// ---------------------------------------------------------------- clock (and the ending's place and view)
async function swimADip(page, { steer, maxS }) {
  let s = await st(page);
  const sh = await shown(page);
  if (!/^Dip/.test(sh ?? '')) await choose(page, 'Dip');
  s = await st(page);
  const planned = s.plan ? s.plan.totalSec : null;
  const L = await launchOuting(page);
  const looks = [];
  let rose = 0, zeroWhileGoing = 0, last = null, endedAt = null;
  const R = await swim(page, {
    maxS, steer,
    done: (x) => x.card === 'ending' || (!!x.completed && !x.active) || (x.clock && x.clock.state === 'ended'),
    each: async (x, t, turned) => {
      const c = x.clock || {};
      looks.push({ t: Math.round(t), rem: c.remainingSec ?? null, astra: x.remaining, state: c.state ?? null, phase: x.cur.phase, kind: x.cur.kind, ev: x.cur.event, home: x.cur.homeward, off: x.cur.off, x: x.x, z: x.z, sp: x.speed, turned: +turned.toFixed(1) });
      if (last !== null && c.remainingSec !== null && c.remainingSec !== undefined && c.remainingSec > last + 0.6) rose++;
      if (c.remainingSec === 0 && c.state !== 'ended') zeroWhileGoing++;
      if (c.remainingSec !== null && c.remainingSec !== undefined) last = c.remainingSec;
    },
  });
  if (R.s.card === 'ending' || (R.s.clock && R.s.clock.state === 'ended')) endedAt = R.seconds;
  await page.waitForTimeout(1200);
  return { L, planned, looks, rose, zeroWhileGoing, endedAt, R, s: await st(page), sh };
}
async function partClock(context, { steer = true } = {}) {
  const b = await boot(context, { save: false }); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame)', b.cameUp && b.iface.frame, brief(b.iface))) return;
  let s = await st(page);
  if (steer) {
    // (read before the outing: what the director has to work with in this world)
    const sea = s.cur.sea;
    judge('the current holds water-query points in this build (it was refused all nine in a build with every lane)', !!sea && sea.slots >= 1, `points held: ${sea ? sea.slots : 'none said'}; console: ${consoleLines.filter((l) => /water-query/.test(l)).join(' | ').slice(0, 300) || 'nothing said'}`);
    const fin = s.finishes || [];
    const authored = fin.filter((f) => f.authored);
    judge('the director has finishing places authored on other owners\' places in this world, each validated or refused with a reason', authored.length >= 1 && (authored.length + (s.rejected || []).filter((r) => /^place:/.test(r.id)).length) >= 3,
      `in the bay: ${fin.map((f) => `${f.id}${f.authored ? '*' : ''}`).join(', ')}; refused: ${brief(s.rejected)}; moved clear of stone: ${brief(s.moved)}; keep-outs: ${brief(s.keepOut)}; world ${brief(result.world)}`);
  }
  const D = await swimADip(page, { steer, maxS: 9 * 60 });
  s = D.s;
  result.samples = D.looks;
  const name = steer ? 'a Dip swum along the light' : 'a Dip by a player who only kicks and never steers';
  judge(`${name}: launched by Today's own button, as a Dip`, D.L.held && s.last && s.last.length === 'dip', `"${D.L.label}"; planned ${D.planned} s; turn key found: ${D.R.sign === 0 ? 'NO (the script could not steer)' : D.R.sign > 0 ? 'D turns toward +yaw' : 'D turns toward -yaw'}`);
  if (D.endedAt === null) { judge('the game ends the outing itself', false, `after ${Math.round(D.R.seconds)} s it had not ended: clock ${brief(s.clock)}, the current ${brief({ phase: s.cur.phase, kind: s.cur.kind, homeward: s.cur.homeward })}; last looks ${brief(D.looks.slice(-4))}`); await still(page, 'not-ended'); return; }
  const ends = await bus(page, /^outing:end$/);
  judge('the game ends the outing itself, once, with nobody pressing Finish', ends.length === 1 && s.last && (s.last.by === 'arrived' || s.last.by === 'time') && s.last.finished === true, `ended ${Math.round(D.endedAt)} s after the launch, by "${s.last && s.last.by}"; outing:end ${ends.length}`);
  judge('it lasted its planned time: never more than twelve seconds past it on the outing\'s own clock', s.last && s.last.ranSec <= s.last.plannedSec + 12, `planned ${s.last && s.last.plannedSec} s, ran ${s.last && s.last.ranSec} s (${s.last ? Math.round((s.last.ranSec / s.last.plannedSec) * 100) : '?'} %), ${s.last && s.last.clockLeft} s left on the clock at the end; stretches laid ${brief(s.last && s.last.stretched)}; put down ${brief(s.last && s.last.dropped)}; way home trimmed ${s.last && s.last.homeTrim} s`);
  judge('the countdown never rose and was never nought while the outing was still going', D.rose === 0 && D.zeroWhileGoing === 0, `${D.looks.length} looks a second apart; rose ${D.rose}; nought while going ${D.zeroWhileGoing}; first ${brief(D.looks[0])}; last ${brief(D.looks[D.looks.length - 1])}`);
  const both = D.looks.filter((l) => l.astra !== null && l.rem !== null && l.state === 'running');
  judge('Astra\'s countdown was the director\'s clock throughout (within two seconds at every look)', both.length > 20 && both.every((l) => Math.abs(l.astra - l.rem) <= 2.1), `${both.length} looks; worst difference ${both.length ? Math.max(...both.map((l) => Math.abs(l.astra - l.rem))).toFixed(1) : '?'} s`);
  await still(page, steer ? 'the-ending' : 'the-ending-adrift');
  // the ending's four beats for an outing the game ended itself (K028): what was done, the best moment (and whether a picture was taken), the tide, the log and its next line
  { const e = s.ending;
    judge('the ending the game hands the interface carries the four beats: what was done, a best moment or none, the tide, the log and its next line', !!e && !!e.outing && typeof e.activeSec === 'number' && ('moment' in e) && !!e.tide && typeof e.tide.words === 'string' && e.tide.words.length > 0 && !!e.log && typeof e.log.nextLine === 'string' && e.log.nextLine.length > 0 && typeof e.next === 'string' && e.next.length > 0,
      brief(e && { title: e.title, outing: e.outing, moment: e.moment, tide: e.tide && e.tide.words, next: e.next }));
    note('the best moment of that outing, as the game has it', e && e.moment ? `${brief(e.moment)} (a picture was ${e.moment.image ? 'taken' : 'NOT taken'}; Astra's results have no place for it)` : 'none'); }
  if (steer) {
    const v = s.last ? s.last.view : null;
    // (a place named in the address, ?finish=, is taken whatever the hour: then the record must say truthfully whether the hour suits it, not that it does)
    const named = /(^|&)finish=/.test(FLAGS);
    const inHours = v && Array.isArray(v.hours) ? v.hours.some(([lo, hi]) => v.hour >= lo && v.hour <= hi) : null;
    if (named) judge('the ending records the place named in the address, says truthfully whether the hour the world was showing suits it, and the game\'s actual camera', !!v && v.place === decodeURIComponent((FLAGS.match(/(?:^|&)finish=([^&]*)/) || [])[1] || '') && typeof v.suitsHour === 'boolean' && v.suitsHour === inHours && !!v.camera && typeof v.cameraOffDeg === 'number', brief(v));
    else judge('the ending records the place chosen, that it suits the hour the world was showing, and the game\'s actual camera', !!v && !!v.place && v.suitsHour === true && !!v.camera && typeof v.cameraOffDeg === 'number', brief(v));
    if (v && v.arrived) judge('arrived at the finishing place, the player and the camera were facing its view (within 35 degrees)', v.headingOffDeg <= 35 && v.cameraOffDeg <= 35, `place ${v.place} (${v.authoredBy}), face ${v.face}; the player's heading ${v.headingOffDeg} degrees off it, the camera's ${v.cameraOffDeg}; ${v.fromPlaceM} m from the place`);
    else note('the view at the ending', `the outing ended by "${s.last && s.last.by}" ${v ? v.fromPlaceM : '?'} m from ${v ? v.place : '?'}: not an arrival, so the facing is not judged (${brief(v)})`);
    note('where the camera\'s eye was at the ending, measured in the page a second after it', `camera y ${s.cam ? s.cam.y : '?'}; the water at the camera as the engine's water query has it ${s.water ? s.water.atCamera : '?'} (live: ${s.water ? s.water.queryLive : '?'}); so ${s.cam && s.water && typeof s.water.atCamera === 'number' ? (s.water.atCamera - s.cam.y).toFixed(2) : '?'} m under the surface; the dolphin's y ${s.y}; the director's own record said ${v ? v.cameraUnderM : '?'} m`);
    // stone on the way home (06's report of 2026-12-22: the dolphin met the sea stack at 6.4 m/s, 2.7 s after outing:glide, in every outing)
    const glide = await bus(page, /^outing:glide$/), touches = await bus(page, /^deep:touch$/);
    const g0 = glide.length ? glide[glide.length - 1].ms : null;
    const afterGlide = g0 === null ? [] : touches.filter((e) => e.ms >= g0);
    if (g0 === null) note('stone on the way home', 'no outing:glide was said (the outing ended before its way home)');
    else judge('on the way home the dolphin met no stone', afterGlide.length === 0, `deep:touch after outing:glide: ${afterGlide.length} (${brief(afterGlide.slice(0, 3).map((e) => ({ s: +((e.ms - g0) / 1000).toFixed(1), d: e.d })))}); in the whole outing ${touches.length}`);
    const evs = (s.last && s.last.actual ? s.last.actual : []).filter((r) => r.kind === 'event');
    note('the events of that Dip', brief(evs.map((r) => `${r.event}:${r.outcome}`)));
    const off = D.looks.filter((l) => l.phase === 'easy' && typeof l.off === 'number');
    note('how well the keyboard followed the light', `off the way by ${off.length ? Math.max(...off.map((l) => l.off)) : '?'} m at worst over ${off.length} looks on easy stretches; turned ${D.R.turned.toFixed(1)} rad in all`);
  } else {
    judge('for a player who never followed the light it ended at its planned time (within three seconds), by the clock', s.last && s.last.by === 'time' && Math.abs(s.last.ranSec - s.last.plannedSec) <= 3, `planned ${s.last && s.last.plannedSec}, ran ${s.last && s.last.ranSec}, by ${s.last && s.last.by}`);
  }
  judge('its results are shown and nothing is still under way', (s.card === 'ending' || !!s.completed) && !s.active, `card "${s.card}", page "${s.page}", active ${brief(s.active)}`);
  judge('nothing was thrown', s.errors.length === 0 && pageErrors.length === 0, `frame: ${s.errors.join(' | ').slice(0, 200) || 'none'}; page: ${pageErrors.join(' | ').slice(0, 300) || 'none'}`);
}

// ---------------------------------------------------------------- pod
async function partPod(context) {
  const b = await boot(context, { save: false }); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame)', b.cameUp && b.iface.frame, brief(b.iface))) return;
  let s = await st(page);
  judge('the director offers the pod to the bay in this build: two companions, free', s.hasPod && s.podN === 2 && s.cur.pod && s.cur.pod.out === 0, `pod ${s.hasPod} (${s.podN}); ${brief(s.cur.pod)}; the bay's life ${brief(s.bayLife)}; the verb ${brief(s.verb)}`);
  await launchOuting(page);
  // (--pictures: on the box the bay behind Astra's frame is never presented; the lab's mirror reads the engine's finished frame back, and
  // Astra is given that picture as its scene through 07's own remount, as lab-frame's glass part does. Only for the stills.)
  if (process.argv.includes('--pictures') && MIRROR) {
    result.mirror = await page.evaluate(installMirror, { fps: 10 }).catch((e) => ({ error: String(e.message || e) })); mirrored = true;
    result.remount = await page.evaluate(async () => { try { await window.__GLASS.astra.remount(document.querySelector('#fly-mirror') ?? undefined); return 'remounted on the mirror'; } catch (e) { return String(e && e.message); } }).catch((e) => String(e));
    await page.waitForTimeout(2500);
    const back = await until(page, (x) => x.page === 'Play', 8000);
    note('pictures: Astra given the mirror\'s picture as its scene', `${result.remount}; the page is "${back.s.page}"`);
  }
  // a real surge: tail strokes at a steady rhythm (Space tapped), for up to ninety seconds, until 01's verb says the second tier
  const t0 = Date.now(); const rows = []; let reached = null, joined = null;
  while ((Date.now() - t0) / 1000 < 90) {
    await page.keyboard.press('Space'); await page.waitForTimeout(430);
    s = await st(page);
    const t = (Date.now() - t0) / 1000;
    if (rows.length === 0 || t - rows[rows.length - 1].t >= 2) rows.push({ t: +t.toFixed(0), tier: s.verb && s.verb.tier, bay: s.bayLife && s.bayLife.pod, out: s.cur.pod && s.cur.pod.out, holders: s.cur.pod && s.cur.pod.holders, sp: s.speed });
    if (reached === null && s.verb && s.verb.tier >= 2) reached = t;
    if (reached !== null && s.cur.pod && s.cur.pod.out === 2 && s.cur.pod.holders.every((h) => h === 'bay')) { joined = t; break; }
    if (reached !== null && t - reached > 12) break;
  }
  const tiers = await bus(page, /^surge:tier$/);
  result.samples = rows;
  if (reached === null) { cannot('a real second tier of the surge was earned by the keyboard', `ninety seconds of tail strokes every 0.43 s did not earn it: the verb says ${brief(s.verb)}; surge:tier on the bus ${brief(tiers.map((e) => e.d))}. Whether a keyboard can earn the tier is 01's to say; the pod could not be seen here`); return; }
  judge('a real second tier of the surge was earned by the keyboard (01\'s verb said it on the bus; nothing was emitted by hand)', tiers.some((e) => e.d.tier >= 2 && e.d.direction === 'up'), `after ${reached.toFixed(0)} s; surge:tier ${brief(tiers.map((e) => e.d))}`);
  judge('exactly two companions were called alongside by the bay, within eight seconds of the tier', joined !== null && joined - reached <= 8, `joined ${joined === null ? 'never' : `${(joined - reached).toFixed(1)} s after the tier`}; ${brief(s.cur.pod)}; the bay ${brief(s.bayLife)}`);
  if (joined === null) return;
  await still(page, 'pod-alongside');
  // where each companion is, to the side of the player's own line (forward is (sin yaw, cos yaw); positive: the side the heading turns toward as it increases)
  const sides = () => page.evaluate(() => { try { const d = window.__TIDEWATER_DOLPHIN.state(), pod = (window.__ARCADE.director || window.__ARCADE.current).pod; return pod.map((c) => { const q = c.pose(); return { lat: +((q.x - d.x) * Math.cos(d.yaw) - (q.z - d.z) * Math.sin(d.yaw)).toFixed(1), ahead: +((q.x - d.x) * Math.sin(d.yaw) + (q.z - d.z) * Math.cos(d.yaw)).toFixed(1), y: +(q.y ?? 0).toFixed(1) }; }); } catch (e) { return null; } });
  // (read at every look until they are let go: the LAST look before leaving is where each was alongside. As first written it
  // was read 0.9 s after they were called, while both were still coming up the player's wake, and the check failed a run
  // in which each left 4.7 m out on its own side and went to 24.5 m on it.)
  let beside = await sides();
  const app = await bus(page, /^world:appearance$/);
  judge('the bay said so once (world:appearance pod)', app.filter((e) => e.d.what === 'pod').length === 1, brief(app.map((e) => e.d.what)));
  // let the surge fall: stop, and watch them leave
  const t1 = Date.now(); let leaving = null, gone = null, shots = 0; const after = [], went = [];
  while ((Date.now() - t1) / 1000 < 40) {
    await page.waitForTimeout(leaving === null ? 500 : 250); s = await st(page);
    const t = (Date.now() - t1) / 1000;
    after.push({ t: +t.toFixed(1), tier: s.verb && s.verb.tier, out: s.cur.pod && s.cur.pod.out, leaving: s.cur.pod && s.cur.pod.leaving, holders: s.cur.pod && s.cur.pod.holders });
    if (leaving === null && s.cur.pod && s.cur.pod.leaving === 0 && s.cur.pod.out === 2) { const q = await sides(); if (q) beside = q; }
    if (leaving === null && s.cur.pod && s.cur.pod.leaving > 0) { leaving = t; await still(page, 'pod-leaving'); }
    if (leaving !== null && s.cur.pod && s.cur.pod.out === 2) { const q = await sides(); if (q) went.push({ t: +(t - leaving).toFixed(1), lat: q.map((c) => c.lat), y: q.map((c) => c.y) }); }
    if (leaving !== null && shots < 2 && t - leaving > 1.2 + shots * 1.3) { shots++; await still(page, `pod-leaving-${shots + 1}`); }
    if (leaving !== null && s.cur.pod && s.cur.pod.out === 0) { gone = t; break; }
  }
  judge('when the surge fell they were let go, swam away (seen leaving for some seconds, not vanishing), and were gone', leaving !== null && gone !== null && gone - leaving >= 2.5 && gone - leaving <= 7, `leaving from ${leaving} s after the kicks stopped, gone at ${gone} s; ${brief(after.filter((_, i) => i % 3 === 0))}`);
  // each to its own side: found crossing each other and the player's bow in the first daylight picture (2026-12-25, fixed in director/pod.ts)
  const lastW = went.length ? went[went.length - 1] : null;
  judge('each companion left to the side it was on: further out on that side at the last look than alongside, and at no look on the other side of the player\'s line',
    !!beside && beside.length === 2 && !!lastW && beside[0].lat * beside[1].lat < 0 && [0, 1].every((i) => Math.sign(lastW.lat[i]) === Math.sign(beside[i].lat) && Math.abs(lastW.lat[i]) > Math.abs(beside[i].lat) + 3 && went.every((w) => Math.sign(w.lat[i]) === Math.sign(beside[i].lat) || Math.abs(w.lat[i]) < 0.6)),
    `at the last look before they were let go, to the side of the player's line by ${brief(beside && beside.map((c) => c.lat))} m (ahead of the player by ${brief(beside && beside.map((c) => c.ahead))}); while leaving ${brief(went.map((w) => w.lat))}; depth ${brief(lastW && lastW.y)}`);
  const app2 = await bus(page, /^world:appearance$/);
  judge('the bay said they left, once', app2.filter((e) => e.d.what === 'pod-leaves').length === 1, brief(app2.map((e) => e.d.what)));
}

// ---------------------------------------------------------------- escort
/** where a swimmer is in the humpback's frame (as events/current/pace.ts besideWhale) */
const inHerFrame = (x, w) => { const fx = Math.sin(w.yaw), fz = Math.cos(w.yaw), dx = x.x - w.x, dz = x.z - w.z; return { ahead: dx * fx + dz * fz, side: dx * fz - dz * fx }; };
async function partEscort(context) {
  // `--style=circle`: as the synthetic swimmer of 2026-12-09 did it (never stops kicking, steers for a place beside her).
  // default: as her lane asks (run on ahead along her course, glide while she comes up, never turn back).
  const STYLE = opt('style', 'glide');
  const b = await boot(context, { save: false, query: 'events=escort,narrows' }); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame)', b.cameUp && b.iface.frame, brief(b.iface))) return;
  let s = await st(page);
  note('the humpback, as the bay has her now', `${brief(s.bayLife)}; the plan ${brief(s.plan && s.plan.events)}; the swimmer's style: ${STYLE}`);
  if (!s.plan || !(s.plan.events || []).includes('escort')) { cannot('the escort is in today\'s current', `the plan composed with events=escort,narrows has ${brief(s.plan && s.plan.events)}: she is not about in this build or this day`); return; }
  await launchOuting(page);
  const rows = []; let began = null, endedEv = null, turnAtStart = 0, glideAtStart = 0;
  const during = (x) => x.cur.phase === 'event' && x.cur.event === 'escort' && !!x.cur.target;
  const R = await swim(page, {
    maxS: 8 * 60,
    aimOf: (x) => {
      const w = x.cur.target;
      if (!(x.cur.phase === 'gate' || x.cur.phase === 'event') || !w) return x.cur.aim;
      const f = inHerFrame(x, w), ax = Math.cos(w.yaw), az = -Math.sin(w.yaw), side = f.side >= 0 ? 1 : -1;
      // circle: a place eight metres abeam of where she is now. glide: a place on a line eight metres off hers, forty metres ahead of the swimmer along her course
      if (STYLE === 'circle' || x.cur.phase === 'gate') return { x: w.x + ax * 8 * side + Math.sin(w.yaw) * 6, z: w.z + az * 8 * side + Math.cos(w.yaw) * 6 };
      const along = Math.max(f.ahead, 0) + 40;
      return { x: w.x + Math.sin(w.yaw) * along + ax * 8 * side, z: w.z + Math.cos(w.yaw) * along + az * 8 * side };
    },
    // glide: Space is let go while the swimmer is more than twenty metres ahead of her on her course
    throttle: STYLE === 'circle' ? null : (x) => !during(x) || inHerFrame(x, x.cur.target).ahead < 20,
    done: (x) => endedEv !== null || x.card === 'ending' || (x.clock && x.clock.state === 'ended'),
    each: async (x, t, turned) => {
      const w = x.cur.target;
      if (during(x)) {
        if (began === null) { began = t; turnAtStart = turned; await still(page, 'beside-her'); }
        const f = inHerFrame(x, w);
        rows.push({ t: Math.round(t - began), ahead: +f.ahead.toFixed(0), side: +f.side.toFixed(0), d: +Math.hypot(x.x - w.x, x.z - w.z).toFixed(1), sp: x.speed, her: w.speed, n: x.cur.run ? x.cur.run.number : null, turned: +(turned - turnAtStart).toFixed(1), cue: (x.evLine && x.evLine.cue) || x.hudCue || '' });
      } else if (began !== null && endedEv === null) endedEv = t;
    },
  });
  s = R.s; result.samples = rows;
  if (began === null) { cannot('the escort was taken (the swimmer came up beside her)', `in ${Math.round(R.seconds)} s the event did not begin: phase ${s.cur.phase}, event ${s.cur.event}, target ${brief(s.cur.target)}`); return; }
  const total = rows.length, counted = rows.length ? rows[rows.length - 1].n : 0, turned = rows.length ? rows[rows.length - 1].turned : 0;
  const slow = rows.filter((r) => r.sp < 2.5).length, inLane = rows.filter((r) => Math.abs(r.side) <= 19 && r.ahead >= -19 && r.ahead <= 60).length;
  judge('the escort was taken by coming up beside the humpback where she really is', total >= 10, `${total} s of the event looked at; her speed ${Math.min(...rows.map((r) => r.her))} to ${Math.max(...rows.map((r) => r.her))} m/s; the swimmer's ${Math.min(...rows.map((r) => r.sp))} to ${Math.max(...rows.map((r) => r.sp))} m/s (under 2.5 m/s, gliding, for ${slow} of them)`);
  judge('the swimmer was with her, beside her or on ahead on her course, for at least two-thirds of it, and the event counted it', inLane >= total * 0.66 && counted >= total * 0.6, `${inLane} of ${total} s in her lane by position; the event's own count ${counted} s; ahead of her by ${brief(rows.filter((_, i) => i % 5 === 0).map((r) => r.ahead))} m, to one side by ${brief(rows.filter((_, i) => i % 5 === 0).map((r) => r.side))} m`);
  // Circling HER is going round her: how far the bearing from her to the swimmer, in her own frame, wound in all. (As first
  // written this check added up every change of the swimmer's heading, which also counts a keyboard swimmer swinging its
  // head while it lies almost still in a glide: 19.5 rad in a run that never went round her. That figure is kept as a note.)
  let wound = 0; for (let i = 1; i < rows.length; i++) wound += wrap(Math.atan2(rows[i].side, rows[i].ahead) - Math.atan2(rows[i - 1].side, rows[i - 1].ahead));
  const circles = Math.abs(wound) / 6.283;
  if (STYLE === 'circle') note('circling (the old way)', `went round her ${circles.toFixed(1)} times; the swimmer's heading changed by ${turned.toFixed(1)} rad in all over ${total} s (a full circle is 6.3)`);
  else judge('without circling her: the swimmer never goes round her (less than one circle about her in all)', circles < 1, `went round her ${circles.toFixed(2)} of a circle over ${total} s; the event's own lines, as the game gave them to the hud with its number (whether the interface draws them is 07's): ${brief([...new Set(rows.map((r) => r.cue).filter(Boolean))])}`);
  note('how far the swimmer\'s own heading changed in all', `${turned.toFixed(1)} rad over ${total} s (a full circle is 6.3). A keyboard steers by holding a key, and holds it while lying almost still in a glide: this is the script's hand, not a measure of the escort`);
  const evEnd = await bus(page, /^event:end$/);
  note('the event\'s own number', brief(evEnd.filter((e) => e.d.event === 'escort').map((e) => e.d)));
}

// ---------------------------------------------------------------- pictures: the bay with the interface off
async function bootPlain(context, query) {
  const page = await context.newPage();
  page.on('pageerror', (e) => pageErrors.push(String(e).slice(0, 300)));
  page.on('console', (m) => { const t = m.text(); if (/arcade director|water-query|finishing places/.test(t)) consoleLines.push(`${m.type()}: ${t.slice(0, 260)}`); });
  const q = ['noAudio', 'noCamera', 'noSave', 'uiOff', query, FLAGS].filter(Boolean).join('&');
  const address = `${url.replace(/\/$/, '')}/?${q}`;
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__ARCADE)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  // the engine's own start screen, when it is really on the screen
  await page.waitForFunction(() => { const x = document.querySelector('.tw-start'); return !!x && !x.hidden && x.classList.contains('is-on'); }, null, { timeout: 20000 }).catch(() => {});
  if (await page.locator('.tw-start').first().isVisible().catch(() => false)) await page.locator('.tw-start').click({ timeout: 8000 }).catch(() => {});
  else await page.evaluate(() => { const x = document.querySelector('.tw-start'); if (x) x.click(); }).catch(() => {});
  await page.waitForTimeout(2500);
  if (MIRROR && !mirrored) { /* (installed per page below) */ }
  if (MIRROR) { result.mirror = await page.evaluate(installMirror, { fps: 8 }).catch((e) => ({ error: String(e.message || e) })); mirrored = true; await page.waitForTimeout(1200); }
  await page.evaluate(() => { window.__CUR_BUS = []; try { window.__ARCADE.kernel.bus.onAny((e) => { if (window.__CUR_BUS.length < 4000 && /^(surge:|world:appearance|outing:|deep:touch)/.test(e.type)) window.__CUR_BUS.push({ type: e.type, ms: Math.round(e.ms), d: e.data }); }); } catch (e) { /* no bus */ } }).catch(() => {});
  result.address = result.address ?? address;
  return page;
}
/** what a picture part reads: where the dolphin and the camera are, the hour, the finishes, the pod */
const look = (page) => page.evaluate(() => {
  const A = window.__ARCADE, S = A.state(['current', 'outing', 'bay', 'bayLife', 'verb', 'mode']);
  const d = window.__TIDEWATER_DOLPHIN.state();
  const cam = (() => { try { const c = window.__app.camera, e = c.matrixWorldInverse.elements; return { x: +c.position.x.toFixed(1), y: +c.position.y.toFixed(2), z: +c.position.z.toFixed(1), yaw: +Math.atan2(-e[2], -e[10]).toFixed(3) }; } catch (e) { return null; } })();
  // (the water at the camera as the ENGINE has it, measured: its own water query's first slot; whether that reading is live; the free camera)
  const water = (() => { try { const a = window.__app; return { atCamera: typeof a.cameraWaterHeight === 'number' ? +a.cameraWaterHeight.toFixed(2) : null, queryLive: !!(a.query && a.query.cpuValid), freeCam: !!a.freeCam, underwaterFlag: a.sceneRenderer && a.sceneRenderer.G && a.sceneRenderer.G.cameraUnderwater ? a.sceneRenderer.G.cameraUnderwater.value : null }; } catch (e) { return { error: String(e && e.message) }; } })();
  const out = S.outing || {}, cur = S.current || {};
  return { x: +d.x.toFixed(1), z: +d.z.toFixed(1), y: +d.y.toFixed(2), yaw: +d.yaw.toFixed(3), speed: +(d.speed ?? 0).toFixed(2), cam, water, hour: out.hour ?? null, mood: S.bay ? S.bay.mood ?? null : null, night: S.bay ? S.bay.night ?? null : null,
    finishes: out.finishes ?? null, rejected: out.rejected ?? null, moved: out.moved ?? null, world: out.world ?? null,
    pod: cur.pod ?? null, verb: S.verb ? { tier: S.verb.tier ?? null } : null, bayPod: S.bayLife ? S.bayLife.pod ?? null : null, luma: cur.luma ?? null,
    // (for steering by the same loop as the default-interface parts)
    page: 'Play', card: 'none', cur: { aim: cur.aim ?? null } };
});
/** the mood of 08's whose hour a finishing place suits */
const moodFor = (hours) => { const fits = (h) => hours.some(([lo, hi]) => h >= lo && h <= hi); return fits(12.6) ? 'noon' : fits(17.4) ? 'evening' : fits(21.6) ? 'moonlit' : fits(12.2) ? 'overcast' : 'noon'; };

async function partView(context) {
  const first = await bootPlain(context, '');
  let s = await look(first);
  const all = (s.finishes || []);
  const authored = all.filter((f) => f.authored);
  judge('this world has finishing places authored on other owners\' places, validated by the director', authored.length >= 1, `world ${s.world}; in the bay: ${all.map((f) => `${f.id}${f.authored ? '*' : ''}`).join(', ')}; refused: ${brief(s.rejected)}; moved: ${brief(s.moved)}`);
  await first.close().catch(() => {});
  const rows = [];
  // every authored one, and the director's own point (its view was turned to the lighthouse on 2026-12-25)
  for (const f of [...authored, ...all.filter((x) => x.id === 'point')]) {
    const mood = moodFor(f.hours), deg = +((f.face * 180) / Math.PI).toFixed(1);
    // where an outing that ends there leaves the dolphin: three metres short of the place, on its heading (Outing.ts HOME_REACHED_M)
    const bx = +(f.x - Math.sin(f.face) * 3).toFixed(1), bz = +(f.z - Math.cos(f.face) * 3).toFixed(1);
    const page = await bootPlain(context, `bayMood=${mood}&bayStart=${bx},${bz},${deg}`);
    await page.waitForTimeout(2500);
    s = await look(page);
    const tag = f.id.replace(/[^a-z0-9]+/gi, '-');
    const row = { id: f.id, authored: !!f.authored, at: [f.x, f.z], face: f.face, hours: f.hours, mood, hour: s.hour, fromPlaceM: +Math.hypot(s.x - f.x, s.z - f.z).toFixed(1), yawOffDeg: Math.round(Math.abs(wrap(s.yaw - f.face)) * 57.3), camOffDeg: s.cam ? Math.round(Math.abs(wrap(s.cam.yaw - f.face)) * 57.3) : null, cam: s.cam, dolphinY: s.y, water: s.water, camUnderM: s.cam && s.water && typeof s.water.atCamera === 'number' ? +(s.water.atCamera - s.cam.y).toFixed(2) : null };
    rows.push(row);
    await still(page, `view-${tag}-as-the-game-shows-it`);
    // and the same place and heading from two metres above the water (the free camera), for a person to compare: is the view the place's author meant above the surface?
    const above = await page.evaluate(([x, z, face]) => { try { const a = window.__app; a.setFreeCam(true); a.fly.setPose(a.camera.position.clone().set(x - Math.sin(face) * 9, 2.2, z - Math.cos(face) * 9), Math.atan2(-Math.sin(face), -Math.cos(face)), -0.02); return true; } catch (e) { return String(e && e.message); } }, [f.x, f.z, f.face]);
    await page.waitForTimeout(1500);
    row.freeCamera = above;
    if (above === true) await still(page, `view-${tag}-from-above-the-water`);
    await page.close().catch(() => {});
  }
  result.samples = rows;
  judge('put where an outing that ends there leaves the dolphin (three metres short, on the place\'s heading), the game\'s own chase camera looks along the place\'s view (within 12 degrees), at an hour the place suits', rows.every((r) => r.fromPlaceM <= 8 && r.camOffDeg !== null && r.camOffDeg <= 12 && r.hours.some(([lo, hi]) => r.hour >= lo && r.hour <= hi)), brief(rows.map((r) => ({ id: r.id, mood: r.mood, hour: r.hour, fromPlaceM: r.fromPlaceM, camOffDeg: r.camOffDeg }))));
  const under = rows.filter((r) => typeof r.camUnderM === 'number' && r.camUnderM > 0.15);
  note('WHERE THE CAMERA IS at each of them, measured', `the camera's eye against the water at the camera as the engine's own water query has it: more than 0.15 m under at ${under.length} of ${rows.length}: ${brief(rows.map((r) => ({ id: r.id, camY: r.cam ? r.cam.y : null, waterAtCamera: r.water ? r.water.atCamera : null, underM: r.camUnderM, queryLive: r.water ? r.water.queryLive : null, dolphinY: r.dolphinY })))}. The first picture of each is what the game shows; the second is the same heading from above the water (the free camera), for a person to compare`);
  judge('two pictures of each were taken (for a person: whether the view is worth arriving at, and whether it is the one the place\'s author meant, is theirs)', result.stills.length >= rows.length, `${result.stills.length} stills`);
  note('what this part is not', 'the director choosing these places at their hours and leading to them is tested in Node (finishes.ts) and played in the default game by the clock part; here the dolphin is PUT at the end of the way (08\'s ?bayStart), with the interface off (?uiOff) and the hour set (?bayMood)');
}

async function partPodLook(context) {
  const page = await bootPlain(context, 'bayMood=noon');
  let s = await look(page);
  judge('the pod is offered to the bay and is not out', !!s.pod && s.pod.out === 0, `${brief(s.pod)}; verb ${brief(s.verb)}; hour ${s.hour}`);
  const t0 = Date.now(); let reached = null, joined = null;
  while ((Date.now() - t0) / 1000 < 90) {
    await page.keyboard.press('Space'); await page.waitForTimeout(430);
    s = await look(page);
    const t = (Date.now() - t0) / 1000;
    if (reached === null && s.verb && s.verb.tier >= 2) reached = t;
    if (reached !== null && s.pod && s.pod.out === 2 && joined === null) { joined = t; }
    if (joined !== null && t - joined > 3.5) break;     // (a few seconds for them to come up into the picture)
    if (reached !== null && joined === null && t - reached > 12) break;
  }
  if (reached === null) { cannot('a real second tier was earned', `the verb says ${brief(s.verb)} after ninety seconds of strokes`); return; }
  judge('a real second tier was earned and both companions were called alongside', joined !== null, `tier two after ${reached.toFixed(0)} s; joined ${joined === null ? 'never' : `${(joined - reached).toFixed(1)} s later`}; ${brief(s.pod)}`);
  if (joined === null) return;
  await still(page, 'pod-alongside-daylight');
  await page.keyboard.press('Space'); await page.waitForTimeout(430); await page.keyboard.press('Space'); await page.waitForTimeout(430);
  await still(page, 'pod-alongside-daylight-2');
  const t1 = Date.now(); let leaving = null, n = 0;
  while ((Date.now() - t1) / 1000 < 30) {
    await page.waitForTimeout(450); s = await look(page);
    if (leaving === null && s.pod && s.pod.leaving > 0) leaving = (Date.now() - t1) / 1000;
    if (leaving !== null && n < 3) { n++; await still(page, `pod-leaving-${n}`); await page.waitForTimeout(900); }
    if (leaving !== null && s.pod && s.pod.out === 0) break;
  }
  judge('when the surge fell they were let go and swam away', leaving !== null && s.pod && s.pod.out === 0, `leaving from ${leaving} s after the strokes stopped; ${brief(s.pod)}`);
  judge('pictures were taken of them alongside and leaving (for a person)', result.stills.length >= 3, result.stills.join(', '));
}

// ---------------------------------------------------------------- reflect (the ending's two questions, and what they do)
const FEEL = ['Bad', 'Meh', 'Fine', 'Good', 'Great'], HARD = ['Easy', 'Light', 'Some', 'Hard', 'Max'];
/** the saved document's outings and feelings, as storage holds them (not the page's memory) */
const savedDoc = (page) => page.evaluate(() => { try { const v = localStorage.getItem('bodyarcade.tidewater.progress.v2'); if (!v) return { none: true }; const d = JSON.parse(v); const o = Array.isArray(d.outings) ? d.outings : []; return { outings: o.map((x) => ({ date: x.date, length: x.length, finished: x.finished, felt: x.felt ?? null, effort: x.effort ?? null })), feelings: Array.isArray(d.feelings) ? d.feelings.slice(-4) : [] }; } catch (e) { return { error: String(e && e.message) }; } });
/** Astra's two questions as its results show them: answered or not, and which option is checked */
const questions = (page) => page.evaluate(() => { try { const d = document.querySelector('.ba-astra iframe').contentDocument; return [...d.querySelectorAll('.question')].map((q) => { const h = q.querySelector('h3'); const b = [...q.querySelectorAll('button')].map((x) => (x.textContent || '').trim()); const r = [...q.querySelectorAll('[role=radio]')]; const c = r.find((x) => x.getAttribute('aria-checked') === 'true'); return { label: h ? (h.textContent || '').trim() : null, open: r.length > 0, asks: b.includes('Answer'), checked: c ? (c.getAttribute('aria-label') || c.textContent || '').trim() : null }; }); } catch (e) { return [{ error: String(e && e.message) }]; } });
async function answer(page, label, option) {
  const q = F(page).locator('.question', { hasText: label }).first();
  await q.locator('button', { hasText: /^\s*Answer\s*$/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(500);
  await q.getByRole('radio', { name: new RegExp(`^${option}`) }).first().click({ timeout: 8000 }); await page.waitForTimeout(500);
}
/** a short outing: launched by Today's own button, swum for `sec` seconds, ended by the player's Finish */
async function shortOuting(page, sec) {
  const L = await launchOuting(page);
  await page.waitForTimeout(800);
  const begun = await st(page);
  await page.keyboard.down('Space'); await page.waitForTimeout(sec * 1000); await page.keyboard.up('Space');
  await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Paused', 6000);
  await F(page).getByRole('button', { name: /Finish session/ }).first().click({ timeout: 8000 }); await page.waitForTimeout(700);
  await press(page, 'Finish', { wait: 1800 });
  const Z = await until(page, (x) => !!x.completed && !x.active, 10000);
  return { L, begun, Z, s: Z.s };
}
const planSaid = (page) => page.evaluate(() => { try { const p = window.__ARCADE.state(['outing']).outing.plan; return p ? { nth: p.nth, length: p.length, mood: p.mood, totalSec: p.totalSec, eased: p.eased, first: p.first, notes: p.notes } : null; } catch (e) { return { error: String(e && e.message) }; } });
const beatsOk = (e) => !!e && !!e.outing && typeof e.activeSec === 'number' && !!e.tide && typeof e.tide.words === 'string' && e.tide.words.length > 0 && !!e.log && typeof e.log.nextLine === 'string' && e.log.nextLine.length > 0 && typeof e.next === 'string' && e.next.length > 0 && ('moment' in e);
async function partReflect(context) {
  const b = await boot(context); const { page } = b;
  if (!judge('the default interface came up by itself (Astra\'s frame)', b.cameUp && b.iface.frame, brief(b.iface))) return;
  // ---- the first outing of a fresh profile, ended by Finish
  const A = await shortOuting(page, 12);
  const p1 = A.begun.plan;
  judge('the first outing ended once by Finish and its ending carries the four beats', A.Z.held && beatsOk(A.s.ending) && A.s.ending.outing.by === 'finish', brief(A.s.ending));
  let q = await questions(page);
  judge('Astra\'s results ask the two optional questions, and neither is answered', q.length === 2 && q[0].label === 'How did that feel?' && q[1].label === 'How hard was it?' && q.every((x) => x.asks && !x.open && x.checked === null), brief(q));
  let d0 = await savedDoc(page);
  judge('before anything is answered the outing is in the saved document with no rating', !!d0.outings && d0.outings.length === 1 && d0.outings[0].felt === null && d0.outings[0].effort === null && d0.feelings.length === 0, brief(d0));
  // the middle answer of each: 3 and 3 on 02's scale, which eases nothing
  await answer(page, 'How did that feel?', 'Fine'); await answer(page, 'How hard was it?', 'Some');
  q = await questions(page);
  judge('"Fine" and "Some" pressed in Astra\'s results are shown as chosen', q.length === 2 && /^Fine/.test(q[0].checked ?? '') && /^Some/.test(q[1].checked ?? ''), brief(q));
  await still(page, 'results-fine-some');
  await press(page, 'Done', { wait: 1500 });
  await until(page, (x) => x.page === 'Today' && x.card === 'menu', 8000);
  const d1 = await savedDoc(page);
  const want1 = { felt: FEEL.indexOf('Fine') + 1, effort: HARD.indexOf('Some') + 1 };
  judge(`with Done the answers are in the saved document, on that outing, as 02's scale of one to five has them: "Fine" is ${want1.felt} and "Some" is ${want1.effort}`,
    !!d1.outings && d1.outings.length === 1 && d1.outings[0].felt === want1.felt && d1.outings[0].effort === want1.effort && d1.feelings.length === 1 && d1.feelings[0].felt === want1.felt && d1.feelings[0].effort === want1.effort,
    `saved: ${brief(d1)}; wanted felt ${want1.felt}, effort ${want1.effort}`);
  // ---- the second outing: what the middle answers did to it; new questions; "Good" and "Hard"
  const B = await shortOuting(page, 12);
  const p2 = await planSaid(page);
  judge('the next current is not eased by the middle answers ("Fine", "Some"): the composer\'s rule eases for Bad or Meh, Hard or Max', !!p2 && p2.nth === 1 && p2.eased === 0 && !(p2.notes || []).some((n) => /rated/.test(n)), `the first plan ${brief(p1)}; the second ${brief(p2)}`);
  q = await questions(page);
  judge('the second ending asks both questions anew: neither carries the first outing\'s answers', B.Z.held && beatsOk(B.s.ending) && q.length === 2 && q.every((x) => x.asks && !x.open && x.checked === null), brief(q));
  await answer(page, 'How did that feel?', 'Good'); await answer(page, 'How hard was it?', 'Hard');
  await still(page, 'results-good-hard');
  await press(page, 'Done', { wait: 1500 });
  await until(page, (x) => x.page === 'Today' && x.card === 'menu', 8000);
  const d2 = await savedDoc(page);
  const want2 = { felt: FEEL.indexOf('Good') + 1, effort: HARD.indexOf('Hard') + 1 };
  judge(`"Good" and "Hard" are saved on the second outing as ${want2.felt} and ${want2.effort}, and the first outing's answers are as they were`,
    !!d2.outings && d2.outings.length === 2 && d2.outings[1].felt === want2.felt && d2.outings[1].effort === want2.effort && d2.outings[0].felt === d1.outings[0].felt && d2.outings[0].effort === d1.outings[0].effort && d2.feelings.length === 2,
    `saved: ${brief(d2)}; wanted felt ${want2.felt}, effort ${want2.effort}`);
  // ---- the third: eased a little by "Hard"; and an ending left unanswered saves no rating
  const C = await shortOuting(page, 8);
  const p3 = await planSaid(page);
  judge('the current after "Hard" is eased a little, and says why', !!p3 && p3.nth === 2 && p3.eased === 1 && (p3.notes || []).some((n) => /a little hard/.test(n)), brief(p3));
  await press(page, 'Done', { wait: 1500 });
  await until(page, (x) => x.page === 'Today' && x.card === 'menu', 8000);
  const d3 = await savedDoc(page);
  judge('an ending left unanswered saves no rating and changes none', C.Z.held && !!d3.outings && d3.outings.length === 3 && d3.outings[2].felt === null && d3.outings[2].effort === null && d3.feelings.length === 2 && d3.outings[1].felt === d2.outings[1].felt, brief(d3));
  const s = await st(page);
  judge('nothing was thrown, in the page or in Astra\'s frame', s.errors.length === 0 && pageErrors.length === 0, `frame: ${s.errors.join(' | ').slice(0, 200) || 'none'}; page: ${pageErrors.join(' | ').slice(0, 300) || 'none'}`);
}

// ---------------------------------------------------------------- run
let code = 6;
try {
  if (process.env.PLAYTEST_SOURCE_MANIFEST && !process.argv.includes('--allow-unverified')) {
    const manifest = JSON.parse(readFileSync(process.env.PLAYTEST_SOURCE_MANIFEST, 'utf8'));
    const served = await verifyServed({ url, manifest }).catch((e) => ({ url, verified: false, checked: 0, asked: 0, different: [], differentCount: 0, unreadable: [String(e.message || e)], unreadableCount: 1 }));
    result.served = served;
    if (!served.verified) process.exit(finish({ class: 'environment', outcome: `not played: the served build is not the meant build (${servedLine(served)})` }));
  }
  const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, headless: true, label: `cur-frame ${part}` });
  try {
    try {
      const run = { plan: partPlan, welcome: partWelcome, clock: (c) => partClock(c, { steer: true }), adrift: (c) => partClock(c, { steer: false }), pod: partPod, escort: partEscort, reflect: partReflect, view: partView, podlook: partPodLook }[part];
      await run(context);
    } catch (e) {
      for (const p of context.pages()) { if (await p.locator('.ba-astra iframe').count().catch(() => 0)) { result.controlsWhenStopped = await controls(p); await still(p, 'stopped'); break; } }
      throw e;
    }
    code = finish();
  } finally { await browser.close().catch(() => {}); }
} catch (e) {
  const msg = String(e && e.stack ? e.stack : e).slice(0, 900);
  console.error(`cur-frame: ${msg}`);
  if (!existsSync(resolve(dir, 'result.json'))) {
    const made = checks.some((c) => c.judged && c.ok !== null);
    if (made) { judge('the part was played to its end', false, `it stopped at: ${msg.split('\n')[0]}`); code = finish({ stopped: msg }); }
    else code = finish({ class: 'harness', outcome: `the script broke before any check: ${msg.split('\n')[0]}`, stopped: msg });
  }
}
process.exit(code);
