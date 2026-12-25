// contracts.mjs — the older interaction contracts, in the real game (07 Glass, 2026-12-24).
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/contracts.mjs --out=<new folder>
//        [--url=http://127.0.0.1:5248] [--only=start,today,week,...] [--mirror] [--flags=world=legacy]
//        (--flags: added to every address the check opens, e.g. the other world)
//
// The game's engine runs behind every step, in the default interface (Astra's frame). What is asserted is read from
// the game (who the player is, the craft in hand and its speed, the progress document, the kernel's slots), and what
// the player is shown is read from the frame's own document. Where a step is put in place by a test hook and not
// played to (a boat set down off the float, a dolphin set down near the edge) the line says "(placed)".
//
//   start     the interface comes up with nothing pressed on the engine's hidden start screen; the first real
//             press wakes the game                                                              (the default frame)
//   today     Today first: the bay's own conditions, three lengths, the game's roster, the right action for each
//             kind; every way out of Today comes back to Today with the plan as it was           (G007, P05)
//   week      a saving profile with a week's history: measured, recorded and estimated days; the total, the
//             streak, the marks and the dots on Today; the log's chart; a mark not shown early   (G009)
//   library   Animals / Aircraft and boats, Stories / Places; Find, a filter, a detail and the way back, by mouse,
//             keyboard and touch                                                                  (G013)
//   float     a rowing boat at the float: past it, too fast, alongside, tied, rowed away, stepped off, boarded
//             again, left again; the craft and the player's mode at each step                     (G026)
//   board     a new swimmer: the line and the mark for the float, a swim there by the keys, the craft chosen by
//             name, aboard, and back                                                              (H10)
//   edge      a swimmer heading out: told in time, a turn back, no telling on the way in, never stuck, one cue at
//             a time, the same words to a screen reader; a rower; an aircraft's own cue (forced)  (H11, G027)
//   controls  Controls and the leap graph: a first visit (a guide, no reading), a completed Dolphin leap (the game's
//             own trace, tier and three meters), a new outing (nothing carried over), other bodies (no leap, no
//             meters)                                                                             (G016, P06)
//   calibrate Stand tall and Sea trial with a recorded body (the harness's standing performer, handed to the game's
//             own body layer as landmark frames: no camera): reached, run to "All set", cancelled, and the body
//             lost mid-way                                                                        (G014)
//   ending    how the results say an outing ended: "Finished early" for the player's own Finish, "Time’s up" for an
//             outing the game ended itself (a Dip left to run out: five minutes)            (02's finding, G011)
//   routes    every route of the interface opened and left again, by key and by press, with the focus back where
//             it was                                                                              (P05, G014)
//   sizes     320 to 844 wide, both ways up, larger text, less motion                             (G024)
//   lenses    the sizes of the moving lenses, measured; a drag, a reverse and a release, filmed   (G004)
//   fallback  no WebGL 2: which interface comes up, and that it plays                             (G024)
//
// Nothing here opens a camera. `week` saves to a profile of its own, made for the run; every other part saves nothing.
import { mkdirSync, existsSync, writeFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { launch } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
const { mirrorWanted, installMirror, mirrorFresh } = await import(resolve(ROOT, 'tools/playtest/lib/mirror.mjs'));
const MIRROR = mirrorWanted() && process.argv.includes('--mirror');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5248');
const out = arg('out', '');
const only = arg('only', '');
const extra = arg('flags', '');
if (!out) { console.error('contracts.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`contracts.mjs: ${out} exists: give a new folder (nothing is overwritten)`); process.exit(2); }
mkdirSync(out, { recursive: true });

const results = [];
const T0 = Date.now();
const stamp = () => new Date().toISOString().slice(11, 19);
let part = '';
const ok = (name, cond, detail = null) => { results.push({ part, name, ok: !!cond, detail, at: new Date().toISOString() }); console.log(`${stamp()} ${cond ? 'ok  ' : 'FAIL'} [${part}] ${name}${detail !== null && detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 320) : ''}`); return !!cond; };
const skip = (name, why) => { results.push({ part, name, ok: true, skipped: true, detail: why, at: new Date().toISOString() }); console.log(`${stamp()} skip [${part}] ${name} — ${String(why).slice(0, 320)}`); };
const note = (name, detail) => { results.push({ part, name, ok: true, note: true, detail, at: new Date().toISOString() }); console.log(`${stamp()} note [${part}] ${name} — ${JSON.stringify(detail).slice(0, 420)}`); };
const errors = [];
const said = []; // what the fallback itself reports on the console
const want = (p) => !only || only.split(',').includes(p);
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ------------------------------------------------------------------ the page

async function boot(context, query, { press = true, audio = false, waitUp = 90000 } = {}) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(`[${part}] pageerror: ${String(e).slice(0, 300)}`));
  page.on('console', (m) => {
    if (m.type() !== 'error' || /favicon|Failed to load resource/.test(m.text())) return;
    // (the port says so itself when it has no WebGL 2 for its painted button faces: that is the fallback at work, and it is listed as a difference)
    if (part === 'fallback' && /painted button faces are unavailable: no WebGL2/.test(m.text())) { said.push(m.text().slice(0, 200)); return; }
    errors.push(`[${part}] console: ${m.text().slice(0, 300)}`);
  });
  const address = `${url}/?${audio ? '' : 'noAudio&'}noCamera&today=1${query ? '&' + query : ''}${extra ? '&' + extra : ''}`;
  await page.goto(address, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  // (the engine's start screen is hidden under this interface: a player cannot press it. `press: false` leaves it alone.)
  if (press) await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  const up = await page.waitForFunction('!!window.__GLASS && (window.__GLASS.mode !== "astra" || (!!window.__GLASS.astra && window.__GLASS.astra.isShown))', null, { timeout: waitUp }).then(() => true).catch(() => false);
  if (up && MIRROR && await page.evaluate(() => window.__GLASS.mode === 'astra')) { await page.evaluate(installMirror, { fps: 12 }).catch(() => null); await page.evaluate(() => window.__GLASS.astra.remount(document.querySelector('#fly-mirror'))); }
  await page.waitForTimeout(1200);
  page.__address = address.replace(/^https?:\/\/[^/]+/, '');
  page.__up = up;
  return page;
}
const F = (page) => page.frameLocator('.ba-astra iframe');
const st = (page) => page.evaluate(() => {
  const A = window.__ARCADE.state(), G = window.__GLASS, app = window.__app;
  const d = window.__TIDEWATER_DOLPHIN.state();
  const a = G.astra, snap = a && a.api ? a.api.read() : null;
  const doc = document.querySelector('.ba-astra iframe')?.contentDocument ?? null;
  const cueEl = doc ? doc.querySelector('.cue-region') : null;
  const txt = (el) => (el ? el.innerText.replace(/\s+/g, ' ').trim() : '');
  const c = app.playerMode === 'arcade' ? app.arcade.fleet.active : null;
  // (every craft says where it is the same way, pose(): a boat's own state and an aircraft's are differently named)
  const cs = c && typeof c.pose === 'function' ? c.pose() : null;
  const g = a && a.game ? a.game : null;
  return {
    mode: G.mode, card: A.ui.card, page: A.ui.astra ? A.ui.astra.page : null, active: A.ui.astra ? A.ui.astra.active : null, completed: A.ui.astra ? A.ui.astra.completed : null,
    notice: A.ui.astra ? A.ui.astra.notice : null, subject: A.ui.astra ? A.ui.astra.subject : null, embarked: A.ui.astra ? A.ui.astra.embarked : null, errors: A.ui.astra ? A.ui.astra.errors : [],
    passed: A.ui.astra ? A.ui.astra.passed : null,
    who: G.providers.who().id, playerMode: app.playerMode, playSec: +A.session.playSec.toFixed(2), activeSec: +A.session.activeSec.toFixed(2),
    kicks: d.kickCount, pos: [+d.x.toFixed(1), +d.y.toFixed(1), +d.z.toFixed(1)], yaw: +d.yaw.toFixed(3), speed: +d.speed.toFixed(2),
    craft: c ? { id: c.id, kind: c.kind, speed: +(c.speed ?? 0).toFixed(2), x: cs && Number.isFinite(cs.x) ? +cs.x.toFixed(1) : null, z: cs && Number.isFinite(cs.z) ? +cs.z.toFixed(1) : null, psi: cs && Number.isFinite(cs.psi) ? +cs.psi.toFixed(3) : null } : null,
    prompt: A.prompt ?? null, near: A.near ?? null, hudCue: window.__ARCADE.kernel.hud.cue.get(),
    dock: snap ? snap.session.dock : null, boarded: snap ? !!snap.session.boarded : null, hint: snap ? snap.session.hint ?? null : null, limit: snap ? snap.speedLimit : null,
    elapsed: snap ? snap.session.elapsed : null, tally: snap ? snap.session.kick : null, remaining: snap ? snap.remaining : null, prefs: snap ? snap.preferences : null, week: snap ? snap.week : null,
    cue: txt(cueEl), cues: cueEl ? cueEl.querySelectorAll('.water-cue, .flight-tip, .leap-feedback').length : 0, live: cueEl ? cueEl.getAttribute('aria-live') : null,
    edge: g && g.edgeFacts ? g.edgeFacts() : null,
    marks: [...document.querySelectorAll('.ba-marks > *')].filter((e) => getComputedStyle(e).display !== 'none' && e.textContent.trim()).map((e) => e.textContent.trim()),
  };
});
const shot = async (page, name) => { if (MIRROR) { await page.evaluate(mirrorFresh).catch(() => -1); await page.waitForTimeout(120); } await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 86 }).catch(() => {}); };
const until = async (page, test, ms = 6000, every = 150) => { const t0 = Date.now(); let s = await st(page); while (!test(s) && Date.now() - t0 < ms) { await sleep(every); s = await st(page); } return { s, held: test(s), took: (Date.now() - t0) / 1000 }; };
const h1 = (page) => F(page).locator('h1').first().innerText().then((x) => x.replace(/\s+/g, ' ').trim()).catch(() => null);
const btn = (page, name, exact = true) => F(page).getByRole('button', { name, exact });
const names = (loc) => loc.evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
const focusName = (page) => page.evaluate(() => { const d = document.querySelector('.ba-astra iframe')?.contentDocument; const a = d ? d.activeElement : null; return a && a !== d.body ? `${a.tagName.toLowerCase()}:${(a.getAttribute('data-return') || a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 60)}` : 'body'; });
/** launch the planned outing from Today by its own button (a real press) */
const launchOuting = async (page) => { await F(page).locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first().click(); return until(page, (s) => s.page === 'Play' && s.card === 'none', 12000); };
const choose = async (page, re) => {
  await F(page).getByRole('button', { name: /^Choose your character/ }).click(); await page.waitForTimeout(450);
  const options = (await F(page).locator('.audience-option').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
  const pick = options.find((o) => re.test(o));
  if (pick) await F(page).locator('.audience-option', { hasText: pick }).first().click(); else await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
  return { options, pick: pick ?? null };
};
const game = (page, fn, a) => page.evaluate(fn, a);

const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, label: '07 astra-ui contracts: the older interaction contracts in the game' });
try {
  // ================================================================ start
  if (want('start')) {
    part = 'start';
    const page = await boot(context, 'noSave', { press: false, waitUp: 60000 });
    let s = page.__up ? await st(page) : null;
    const hidden = await page.evaluate(() => { const e = document.querySelector('.tw-start'); return e ? getComputedStyle(e).display === 'none' : null; });
    ok('the interface comes up by itself, on Today, with nothing pressed on the engine’s start screen (which a player cannot see)', page.__up && s.mode === 'astra' && s.page === 'Today' && s.card === 'menu' && hidden === true, { up: page.__up, page: s && s.page, startScreenHidden: hidden, route: page.__address });
    if (page.__up) {
      const waiting = await page.evaluate(() => !!(window.__app.ui && window.__app.ui.ui && window.__app.ui.ui._start));
      await F(page).locator('section.daily h1').click(); await page.waitForTimeout(700);
      const after = await page.evaluate(() => !!(window.__app.ui && window.__app.ui.ui && window.__app.ui.ui._start));
      ok('the first real press in the interface is the press the engine was waiting for', waiting === true && after === false, { waitingBefore: waiting, waitingAfter: after });
      s = await st(page);
      ok('and that press started nothing', s.page === 'Today' && s.playSec < 0.5 && s.kicks === 0, { page: s.page, playSec: s.playSec });
      const L = await launchOuting(page);
      const k0 = (await st(page)).kicks;
      await page.keyboard.press('Space'); await page.waitForTimeout(500);
      s = await st(page);
      ok('the outing launches and takes a key', L.held && s.kicks - k0 === 1, { page: L.s.page, kicks: s.kicks - k0 });
      await shot(page, 'start-play');
    }
    await page.close();
  }

  // ================================================================ today
  if (want('today')) {
    part = 'today';
    const page = await boot(context, 'noSave');
    let s = await st(page);
    ok('Today is first: before play, the bay held, no clock running', s.page === 'Today' && s.card === 'menu' && s.playSec < 0.5 && !s.active, { page: s.page, card: s.card, playSec: s.playSec });
    const shown = await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; const w = d.querySelector('.weather'); return w ? { title: w.querySelector('h2').textContent.trim(), detail: w.querySelector('span').textContent.trim() } : null; });
    const bay = await game(page, () => { const b = window.__app.arcade.bay; const m = b && b.mood ? b.mood() : null; return m ? m.words : null; });
    if (bay) ok('the conditions are the bay’s own words for the day it is showing, and no phrase is said twice', !!shown && bay.toLowerCase().startsWith(shown.title.toLowerCase()) && shown.detail.toLowerCase().replace(/\.$/, '') !== shown.title.toLowerCase().replace(/\.$/, '') && (!bay.includes(', ') || bay.toLowerCase().includes(shown.detail.toLowerCase().replace(/\.$/, ''))), { shown, bay });
    else note('08’s bay is not in this build: the conditions shown are the hour’s', shown);
    const lengths = (await F(page).getByRole('radiogroup').first().getByRole('radio').evaluateAll((els) => els.map((e) => (e.getAttribute('aria-label') || e.textContent).replace(/\s+/g, ' ').trim())));
    ok('three lengths: Dip 4, Swim 10, Voyage 18 minutes', lengths.length === 3 && /Dip/.test(lengths[0]) && /4/.test(lengths[0]) && /Swim/.test(lengths[1]) && /10/.test(lengths[1]) && /Voyage/.test(lengths[2]) && /18/.test(lengths[2]), lengths);
    const roster = await game(page, () => window.__GLASS.providers.bodies().map((b) => ({ name: b.name, kind: b.kind })));
    const C = await choose(page, /^$/);
    const menu = C.options.filter((o) => !/Browse all/.test(o));
    ok('the character menu is the game’s own roster, name for name', JSON.stringify(menu) === JSON.stringify(roster.map((r) => r.name)), { menu, roster: roster.map((r) => r.name) });
    // the action is the kind's: Swim, Fly or Row. Choosing changes nobody.
    const typeOf = (k) => (k === 'swim' ? 'Swim' : k === 'row' || k === 'paddle' ? 'Row' : 'Fly');
    const seen = [];
    for (const kind of ['fly', 'row', 'bird', 'swim']) {
      const r = roster.find((x) => x.kind === kind);
      if (!r) { skip(`the action for a body of kind ${kind}`, 'no such body in this build'); continue; }
      await choose(page, new RegExp('^' + r.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&') + '$'));
      const action = await F(page).locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first();
      const word = (await action.innerText()).trim(), label = await action.getAttribute('aria-label');
      s = await st(page);
      seen.push({ name: r.name, kind, word, label, who: s.who });
      ok(`${r.name}: the action is “${typeOf(kind)}”, and choosing it made nobody anything`, word === typeOf(kind) && new RegExp(`^${typeOf(kind)} as ${r.name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')} for \\d+ minutes$`).test(label ?? '') && s.who === 'dolphin' && s.playSec < 0.5 && s.prefs.animal === r.name, { word, label, who: s.who });
    }
    await shot(page, 'today');
    // every way out of Today comes back to Today, the plan as it was, the focus where it was
    await F(page).getByRole('radio', { name: /^Voyage/ }).click(); await page.waitForTimeout(400);
    const plan0 = (await st(page)).prefs;
    const ways = [
      { open: () => F(page).getByRole('button', { name: 'Settings', exact: true }).first(), page: 'Settings' },
      { open: () => F(page).getByRole('button', { name: /^View log/ }).first(), page: 'The log' },
      { open: () => F(page).getByRole('button', { name: /^Browse all/ }).first(), page: 'Bodies & craft' },
      { open: () => F(page).getByRole('button', { name: /^Places \d+\/\d+/ }).first(), page: 'The log' },
      { open: () => F(page).getByRole('button', { name: /^Breach/ }).first(), page: 'Breach' },
      { open: () => F(page).getByRole('button', { name: /^How you play/ }).first(), page: 'Input' },
      { open: () => F(page).getByRole('button', { name: /^Help/ }).first(), page: 'Help' },
      { open: () => F(page).getByRole('button', { name: /^Controls/ }).first(), page: 'Controls' },
    ];
    for (const [i, w] of ways.entries()) {
      const opener = w.open();
      if (!(await opener.count())) { ok(`Today → ${w.page}: its way in is on Today`, false, 'no such control'); continue; }
      const byKey = i % 2 === 0;
      await opener.focus();
      const from = await focusName(page);
      if (byKey) await page.keyboard.press('Enter'); else await opener.click();
      const O = await until(page, (x) => x.page === w.page, 4000);
      const title = await h1(page);
      // back: Escape for the odd ones, the page's own Back for the even
      const back = F(page).getByRole('button', { name: /^(Back|Return to play|Back to .+)$/ }).first();
      if (byKey || !(await back.count())) await page.keyboard.press('Escape'); else await back.click();
      const B = await until(page, (x) => x.page === 'Today', 4000);
      await page.waitForTimeout(250);
      const to = await focusName(page);
      s = await st(page);
      ok(`Today → ${w.page} (${byKey ? 'Enter' : 'a press'}) and back (${byKey ? 'Escape' : 'its own Back'}): Today again, the plan as it was, the focus where it was, nothing begun`, O.held && B.held && s.card === 'menu' && s.playSec < 0.5 && s.prefs.animal === plan0.animal && s.prefs.duration === plan0.duration && s.prefs.energy === plan0.energy && to === from, { opened: O.s.page, title, back: B.s.page, focus: [from, to] });
    }
    ok('nothing was thrown in Astra’s frame', (await st(page)).errors.length === 0, (await st(page)).errors);
    await page.close();
  }

  // ================================================================ week
  if (want('week')) {
    part = 'week';
    const DATE = '2026-12-24'; // a Thursday: Monday 21st, Tuesday 22nd, Wednesday 23rd
    const doc = (weekSec, extra = {}) => ({
      v: 2,
      weeks: { '2026-W50': { activeSec: 1500, days: ['2026-12-08', '2026-12-10'], sessions: 2 }, '2026-W51': { activeSec: 2400, days: ['2026-12-15', '2026-12-17', '2026-12-19'], sessions: 3 }, '2026-W52': { activeSec: weekSec, days: ['2026-12-21', '2026-12-22', '2026-12-23'], sessions: 3, byDay: { '2026-12-23': 600 }, legacySec: weekSec - 600, legacyDays: ['2026-12-21', '2026-12-22'] } },
      totals: { sessions: 8, playSec: 9000, activeSec: 3900 + weekSec, distanceM: {}, kicks: 900, strokes: 0, steps: 0, flaps: 0, breaches: 4, outings: 8 },
      records: { breachM: 1.2, breachGameM: 1.2, topSpeed: {}, passages: {}, longestActiveSec: 1300, events: {} },
      places: { pier: { first: '2026-12-08', visits: 5 }, wreck: { first: '2026-12-15', visits: 2 } }, feelings: [], calibration: null, marks: {}, par: {}, log: { entries: {}, opened: {} }, rivals: { beaten: {} },
      sealegs: { level: 0, bonusSec: 0, choices: {} }, cosmetics: {}, settings: {}, tide: { best: 2 },
      // Tuesday's outing is in 02's record; Monday's was counted by the interface; Wednesday's 600 s are in 02's own
      // day-by-day record (a build of 02 from before 2026-12-24 does not read that record: for it Wednesday is in neither)
      outings: [{ date: '2026-12-22', length: 'swim', mood: 'steady', finished: true, playSec: 1320, activeSec: 1200, events: [], declined: 0 }],
      monthly: {}, ghosts: {},
      sections: { ui: { theme: 'light', size: 'standard', liquid: true, seenNotice: true, toldFraming: false, days: { '2026-12-21': 900 } } },
      ...extra,
    });
    const profile = async (weekSec, label) => {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      await ctx.addInitScript((text) => {
        if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); };
        if (!localStorage.getItem('bodyarcade.tidewater.progress.v2')) localStorage.setItem('bodyarcade.tidewater.progress.v2', text);
      }, JSON.stringify(doc(weekSec)));
      const page = await boot(ctx, `date=${DATE}`);
      const facts = await game(page, () => ({ facts: window.__GLASS.astra.game.weekFacts(), thisWeek: window.__app.arcade.progress.thisWeek(), tide: window.__app.arcade.progress.tideWeeks(), day: window.__ARCADE.kernel.clock.dayKey() }));
      const dom = await page.evaluate(() => {
        const d = document.querySelector('.ba-astra iframe').contentDocument, w = d.querySelector('section.week');
        const t = (q) => (w.querySelector(q) ? w.querySelector(q).textContent.replace(/\s+/g, ' ').trim() : null);
        const bar = w.querySelector('.milestones');
        return { total: t('h2.number'), running: t('.beacon small'), bar: bar.getAttribute('aria-label'), fill: bar.querySelector('i').style.width, dots: [...w.querySelectorAll('.days span')].map((e) => e.classList.contains('achieved')), daysLabel: w.querySelector('.days').getAttribute('aria-label'), next: t(':scope > p') };
      });
      return { ctx, page, label, ...facts, dom };
    };
    // ---- 76 minutes. Where the days come from depends on the build, and the check says which it met:
    //   02's own record (`progress.weekDays()`, 02's f1872f0b and later): Wednesday measured (10); Monday and
    //     Tuesday are from before 02 kept days: estimates, never under what is certain of them (15 and 20)
    //   the interface's own (an earlier 02): Monday measured (15), Tuesday recorded (20), Wednesday an estimate (41)
    let WK = null;
    {
      const P = await profile(4560, '76 minutes');
      const f = P.facts, d = P.dom;
      const want = f.from === '02'
        ? { source: ['estimated', 'estimated', 'measured', 'none', 'none', 'none', 'none'], days: [31, 35, 10, 0, 0, 0, 0], says: 'Wednesday measured by 02; Monday and Tuesday estimates above their floors of 15 and 20' }
        : { source: ['measured', 'recorded', 'estimated', 'none', 'none', 'none', 'none'], days: [15, 20, 41, 0, 0, 0, 0], says: 'Monday measured, Tuesday recorded, Wednesday an estimate' };
      WK = { ...want, estimated: want.source.map((x) => x === 'estimated') };
      note(`the days are read from ${f.from === '02' ? '02’s own day-by-day record (progress.weekDays)' : 'the interface’s own count and 02’s record of outings (this build’s 02 keeps no days)'}`, f.days.map((x) => `${x.date.slice(8)} ${x.minutes} ${x.source}`));
      ok('the game’s date is the one asked for, and the saved week was read', P.day === DATE && P.thisWeek.activeSec === 4560 && P.thisWeek.days.length === 3, { day: P.day, thisWeek: { activeSec: P.thisWeek.activeSec, days: P.thisWeek.days } });
      ok(`each day’s figure has its source: ${want.says}; the rest none`, JSON.stringify(f.days.map((x) => x.source)) === JSON.stringify(want.source), f.days.map((x) => `${x.date.slice(8)} ${x.minutes} ${x.source}`));
      ok('the minutes add up to the game’s own 76, and no day is under what is certain of it (Monday 15, Tuesday 20)', JSON.stringify(f.days.map((x) => x.minutes)) === JSON.stringify(want.days) && f.days[0].minutes >= 15 && f.days[1].minutes >= 20 && f.totalMin === 76 && f.totalMin === Math.floor(P.thisWeek.activeSec / 60), { days: f.days.map((x) => x.minutes), totalMin: f.totalMin });
      const s = await st(P.page);
      ok('Astra was given those minutes, with the estimates marked', JSON.stringify(s.week.days) === JSON.stringify(want.days) && JSON.stringify(s.week.estimated) === JSON.stringify(WK.estimated) && s.week.streak === P.tide, s.week);
      ok('Today, This week: the total is the game’s, the streak is the game’s weeks', d.total === '76' && d.running === `${P.tide} ${P.tide === 1 ? 'week' : 'weeks'} running`, { total: d.total, running: d.running, tideWeeks: P.tide });
      ok('the marks: the bar is 76 of 150 (filled just past the lighthouse’s mark), the next mark is the harbour', d.bar === '76 of 150 minutes, next milestone at 150' && Math.abs(parseFloat(d.fill) - 76 / 1.5) < 0.02 && /Another 74 minutes lights the harbour\./.test(d.next ?? ''), { bar: d.bar, fill: d.fill, next: d.next });
      ok('the dots: Monday, Tuesday and Wednesday, as the game counts its active days', JSON.stringify(d.dots) === '[true,true,true,false,false,false,false]' && d.daysLabel === 'Active on Monday, Tuesday, Wednesday', { dots: d.dots, label: d.daysLabel });
      await shot(P.page, 'week-76-today');
      // the log's chart
      await F(P.page).getByRole('button', { name: /^View log/ }).first().click(); await until(P.page, (x) => x.page === 'The log', 4000);
      const chart = await P.page.evaluate(() => {
        const d = document.querySelector('.ba-astra iframe').contentDocument, r = d.querySelector('.weekly-activity'), svg = r.querySelector('svg.log-chart');
        return { line: r.querySelector('small').innerText.replace(/\s+/g, ' ').trim(), lines: r.querySelector('small').getClientRects().length, label: svg.getAttribute('aria-label'), bars: [...svg.querySelectorAll('rect')].map((e) => ({ dashed: !!e.getAttribute('stroke-dasharray'), fill: e.getAttribute('fill'), h: +e.getAttribute('height') })) };
      });
      const spoken = 'Activity this week in minutes. ' + WK.days.map((n, i) => (n && WK.estimated[i] ? `about ${n} (estimated)` : n)).join(', ');
      ok('the log’s chart: the same total, one short line saying what a dashed bar is, and the spoken label says which days are estimates', /^76 active minutes Dashed: estimated$/.test(chart.line) && chart.label === spoken, { line: chart.line, label: chart.label });
      ok('in the chart every estimated day is a dashed outline and every measured or recorded day a filled bar', JSON.stringify(chart.bars.map((b) => b.dashed)) === JSON.stringify(WK.estimated) && chart.bars.every((b, i) => (WK.estimated[i] ? b.fill === 'none' : WK.days[i] > 0 ? b.fill === '#00aace' : b.fill === '#7293ae')), chart.bars);
      await shot(P.page, 'week-76-log');
      ok('nothing was thrown in Astra’s frame', (await st(P.page)).errors.length === 0, (await st(P.page)).errors);
      await P.page.close(); await P.ctx.close();
    }
    // ---- a mark is not shown before it is reached: 74 min 59 s, then 75 min
    for (const [sec, total, next] of [[4499, '74', /Another 1 minutes lights the lighthouse\./], [4500, '75', /Another 75 minutes lights the harbour\./]]) {
      const P = await profile(sec, `${sec} s`);
      ok(`${sec} active seconds show as ${total} minutes: ${total === '74' ? 'the lighthouse is not lit thirty seconds early' : 'the lighthouse is lit'}`, P.dom.total === total && next.test(P.dom.next ?? '') && P.facts.totalMin === +total && P.facts.days.reduce((a, x) => a + x.minutes, 0) === +total, { total: P.dom.total, next: P.dom.next, bar: P.dom.bar });
      if (total === '74') { note('“Another 1 minutes” is Astra’s own wording for a remainder of one (Today.tsx): a package limitation, not changed', P.dom.next); await shot(P.page, 'week-74-today'); }
      await P.page.close(); await P.ctx.close();
    }
    // ---- a profile with nothing: nothing is invented
    {
      const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
      await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
      const page = await boot(ctx, `date=${DATE}`);
      const s = await st(page);
      const dom = await page.evaluate(() => { const w = document.querySelector('.ba-astra iframe').contentDocument.querySelector('section.week'); return { total: w.querySelector('h2.number').textContent.trim(), running: w.querySelector('.beacon small').textContent.trim(), dots: w.querySelectorAll('.days span.achieved').length, label: w.querySelector('.days').getAttribute('aria-label'), next: w.querySelector(':scope > p').textContent.replace(/\s+/g, ' ').trim() }; });
      ok('a new profile: no minutes, no weeks, no days, nothing estimated; five minutes light the tide', dom.total === '0' && dom.running === '0 weeks running' && dom.dots === 0 && dom.label === 'No active days yet' && /Another 5 minutes lights the tide\./.test(dom.next) && !s.week.estimated && s.week.days.every((x) => x === 0), { dom, week: s.week });
      // play: what the session counts today is what this interface keeps for today, second for second
      await launchOuting(page);
      for (let i = 0; i < 40; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(420); }
      const live = await game(page, () => ({ session: window.__app.arcade.session.activeSec, kept: (window.__GLASS.prefs.days || {})[window.__ARCADE.kernel.clock.dayKey()] ?? 0, facts: window.__GLASS.astra.game.weekFacts(), week: window.__app.arcade.progress.thisWeek() }));
      if (live.session > 1) ok('seventeen seconds of kicking: the seconds the session counts as active are the seconds kept for today, and today’s source is “measured”', Math.abs(live.kept - live.session) < 0.6 && live.facts.days[3].source === (live.week.days.includes(DATE) ? 'measured' : 'none'), { sessionActiveSec: +live.session.toFixed(1), keptForToday: +live.kept.toFixed(1), today: live.facts.days[3], weekSec: live.week.activeSec });
      else note('the keyboard’s kicks are not counted as active time by the game (active minutes are a body’s): nothing to keep for today', { sessionActiveSec: live.session, kept: live.kept });
      await page.close(); await ctx.close();
    }
  }

  // ================================================================ library
  if (want('library')) {
    part = 'library';
    const page = await boot(context, 'noSave');
    const roster = await game(page, () => window.__GLASS.providers.bodies().map((b) => ({ name: b.name, kind: b.kind })));
    const animals = roster.filter((r) => r.kind === 'swim' || r.kind === 'bird').map((r) => r.name), craft = roster.filter((r) => r.kind !== 'swim' && r.kind !== 'bird').map((r) => r.name);
    await F(page).getByRole('button', { name: /^Browse all/ }).first().click(); await until(page, (x) => x.page === 'Bodies & craft', 4000);
    const lib = () => page.evaluate(() => {
      const d = document.querySelector('.ba-astra iframe').contentDocument;
      const t = (e) => (e ? e.textContent.replace(/\s+/g, ' ').trim() : null);
      const a = d.activeElement;
      return {
        h1: t(d.querySelector('h1')), tabs: [...d.querySelectorAll('.catalogue .toggle button')].map((e) => ({ name: t(e), on: e.getAttribute('aria-pressed') === 'true' || e.getAttribute('aria-checked') === 'true' })),
        items: [...d.querySelectorAll('.items .item')].map((e) => ({ name: t(e.querySelector('span')), on: e.getAttribute('aria-pressed') === 'true', chosen: !!e.querySelector('[aria-label=Chosen]') })),
        detail: t(d.querySelector('.detail h2')), detailLine: t(d.querySelector('.detail small')), search: !!d.querySelector('form.find input'), query: d.querySelector('form.find input') ? d.querySelector('form.find input').value : null,
        filter: t(d.querySelector('.filter span')), status: t(d.querySelector('.items [role=status]')), finder: t(d.querySelector('.finder .muted')),
        focus: a && a !== d.body ? `${a.tagName.toLowerCase()}:${(a.getAttribute('aria-label') || a.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 40)}` : 'body', scroll: Math.round(d.defaultView.scrollY),
      };
    });
    let L = await lib();
    const tabNames = L.tabs.map((x) => x.name);
    ok('Bodies & craft has two groups, Animals and Aircraft and boats', L.h1 === 'Bodies & craft' && JSON.stringify(tabNames) === JSON.stringify(['Animals', 'Aircraft and boats']), { h1: L.h1, tabs: L.tabs });
    const tab = async (name) => { await F(page).locator('.catalogue .toggle').getByRole('button', { name, exact: true }).first().click(); await page.waitForTimeout(500); };
    await tab('Animals'); L = await lib();
    ok('Animals holds the game’s animals and nothing else', JSON.stringify(L.items.map((i) => i.name)) === JSON.stringify(animals), { shown: L.items.map((i) => i.name), game: animals });
    await tab('Aircraft and boats'); L = await lib();
    ok('Aircraft and boats holds the game’s craft and nothing else', JSON.stringify(L.items.map((i) => i.name)) === JSON.stringify(craft), { shown: L.items.map((i) => i.name), game: craft });
    await shot(page, 'library-craft');
    // ---- Find: the field takes the focus; a filter; dismissed, the focus is back on Find
    const find = F(page).getByRole('button', { name: /Find$/ }).first();
    await find.click(); await page.waitForTimeout(350);
    L = await lib();
    ok('Find opens a field and puts the caret in it', L.search && /^input:Find in Aircraft and boats/.test(L.focus), { focus: L.focus });
    const needle = (craft.find((n) => /mac/i.test(n)) ? 'mac' : craft[0].slice(0, 3)).toLowerCase(), expect = craft.filter((n) => n.toLowerCase().includes(needle));
    await page.keyboard.type(needle, { delay: 60 }); await page.waitForTimeout(350);
    L = await lib();
    ok(`typing “${needle}” leaves the craft whose names hold it`, JSON.stringify(L.items.map((i) => i.name)) === JSON.stringify(expect) && L.query === needle, { shown: L.items.map((i) => i.name), expect });
    const gameKicks = (await st(page)).kicks;
    await page.keyboard.press('Enter'); await page.waitForTimeout(350);
    L = await lib();
    ok('Enter puts the field away, keeps the filter and says so, and the focus is back on Find', !L.search && L.filter === `Showing “${needle}”` && /^button:.*Find/.test(L.focus) && JSON.stringify(L.items.map((i) => i.name)) === JSON.stringify(expect), { filter: L.filter, focus: L.focus });
    // ---- a detail by the keyboard, and the way back from a page opened out of it
    const target = expect[expect.length - 1];
    await F(page).locator('.items .item', { hasText: target }).first().focus(); await page.keyboard.press('Enter'); await page.waitForTimeout(400);
    L = await lib();
    ok(`Enter on a row opens its detail: ${target}`, L.detail === target && L.items.find((i) => i.name === target)?.on === true, { detail: L.detail, line: L.detailLine });
    const setup = F(page).locator('.detail').getByRole('button', { name: /^(Flight setup|How you play)/ }).first();
    const setupName = (await setup.innerText()).replace(/\s+/g, ' ').trim();
    await setup.focus(); await page.keyboard.press('Enter');
    const O = await until(page, (x) => x.page === 'Flight' || x.page === 'Input', 4000);
    await shot(page, 'library-setup');
    await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Bodies & craft', 4000); await page.waitForTimeout(300);
    L = await lib();
    ok(`“${setupName}” opens ${O.s.page}; back, the library is as it was left: the same group, the same filter, the same row, the focus on the link that was pressed`, O.held && L.h1 === 'Bodies & craft' && L.tabs.find((t) => t.on)?.name === 'Aircraft and boats' && L.filter === `Showing “${needle}”` && L.detail === target && new RegExp('^button:' + setupName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(L.focus), { page: O.s.page, tab: L.tabs.find((t) => t.on)?.name, filter: L.filter, detail: L.detail, focus: L.focus });
    // ---- Clear; a search with no match; Escape
    await F(page).getByRole('button', { name: 'Clear', exact: true }).click(); await page.waitForTimeout(350);
    L = await lib();
    ok('Clear brings every craft back and leaves the focus on Find', JSON.stringify(L.items.map((i) => i.name)) === JSON.stringify(craft) && !L.filter && /^button:.*Find/.test(L.focus), { shown: L.items.length, focus: L.focus });
    await find.click(); await page.keyboard.type('zzzz'); await page.waitForTimeout(300);
    L = await lib();
    ok('a search that matches nothing says so', L.items.length === 0 && /No matches/.test(L.status ?? ''), { status: L.status });
    await page.keyboard.press('Escape'); await page.waitForTimeout(300);
    L = await lib();
    const sAfter = await st(page);
    ok('Escape in the field puts it away and stays on the page; nothing typed reached the game', !L.search && L.h1 === 'Bodies & craft' && sAfter.page === 'Bodies & craft' && sAfter.kicks === gameKicks && sAfter.passed === 0, { page: sAfter.page, passed: sAfter.passed });
    await F(page).getByRole('button', { name: 'Clear', exact: true }).click().catch(() => {}); await page.waitForTimeout(300);
    // ---- choosing: the next outing's character, and back on Today
    const pick = craft.find((n) => /scull|Rowboat/i.test(n)) ?? craft[0];
    await F(page).locator('.items .item', { hasText: pick }).first().click(); await page.waitForTimeout(350);
    await F(page).getByRole('button', { name: `Choose ${pick}`, exact: true }).click();
    const B = await until(page, (x) => x.page === 'Today', 4000);
    ok(`“Choose ${pick}” plans the next outing and goes back to Today; nobody has become anything`, B.held && B.s.prefs.animal === pick && B.s.who === 'dolphin' && B.s.playSec < 0.5, { plan: B.s.prefs.animal, who: B.s.who });
    // ---- the log: Stories and Places apart; Find is there and closed
    await F(page).getByRole('button', { name: /^View log/ }).first().click(); await until(page, (x) => x.page === 'The log', 4000);
    L = await lib();
    const log = await game(page, () => { const m = window.__GLASS.providers.log(), p = window.__GLASS.providers.places(); return { found: m ? m.found : null, total: m ? m.total : null, places: p.filter((x) => x.found).map((x) => x.name), placesTotal: p.length }; });
    ok('The log has Stories and Places apart, and Find closed until it is asked for', L.h1 === 'The log' && JSON.stringify(L.tabs.map((x) => x.name)) === JSON.stringify(['Stories', 'Places']) && !L.search, { tabs: L.tabs });
    ok('Stories counts what the game’s log counts', L.finder === `${log.found} of ${log.total} found`, { shown: L.finder, game: [log.found, log.total] });
    await tab('Places'); L = await lib();
    ok('Places lists the places this player has found, and counts them against all there are', L.finder === `${log.places.length} of ${log.placesTotal} explored` && JSON.stringify(L.items.map((i) => i.name)) === JSON.stringify(log.places) && (log.places.length > 0 || /No entries yet/.test(L.status ?? '')), { shown: L.finder, items: L.items.length, status: L.status });
    await shot(page, 'log-places');
    ok('nothing was thrown in Astra’s frame', (await st(page)).errors.length === 0, (await st(page)).errors);
    await page.close();
    // ---- touch, on a phone's screen: a row opens its detail alone; Back returns to the list, on that row
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
      await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
      const p2 = await boot(ctx, 'noSave');
      // (on a phone's width Today may not show the "Browse all" link beside the menu: the menu's own "Browse all" is the way)
      const seenOnToday = await names(F(p2).locator('section.daily button'));
      const direct = F(p2).locator('section.daily').getByRole('button', { name: /^Browse all/ }).first();
      if (await direct.isVisible().catch(() => false)) await direct.tap();
      else { await F(p2).getByRole('button', { name: /^Choose your character/ }).tap(); await p2.waitForTimeout(450); await F(p2).locator('.audience-option, [role=menuitem], [role=option]', { hasText: 'Browse all' }).first().tap(); note('390 wide: the library is reached through the character menu’s own “Browse all”', seenOnToday); }
      await until(p2, (x) => x.page === 'Bodies & craft', 4000);
      await F(p2).locator('.catalogue .toggle').getByRole('button', { name: 'Aircraft and boats', exact: true }).first().tap(); await p2.waitForTimeout(500);
      const row = F(p2).locator('.items .item').last();
      const name = (await row.locator('span').first().innerText()).trim();
      await row.scrollIntoViewIfNeeded(); const y0 = await p2.evaluate(() => Math.round(document.querySelector('.ba-astra iframe').contentWindow.scrollY));
      await row.tap(); await p2.waitForTimeout(500);
      const d1 = await p2.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; return { list: !!d.querySelector('.catalogue'), detail: d.querySelector('.detail h2')?.textContent.trim() ?? null, head: d.querySelector('.detail-head h1')?.textContent.trim() ?? null }; });
      ok(`touch, 390 wide: a tap on “${name}” shows its detail alone, under its group’s name`, !d1.list && d1.detail === name && d1.head === 'Aircraft and boats', d1);
      await shot(p2, 'library-touch-detail');
      await F(p2).locator('.detail-head').getByRole('button', { name: 'Back', exact: true }).tap(); await p2.waitForTimeout(500);
      const d2 = await p2.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument, a = d.activeElement; return { list: !!d.querySelector('.catalogue'), on: d.querySelector('.item[aria-pressed=true] span')?.textContent.trim() ?? null, focus: a && a.classList.contains('item') ? a.querySelector('span').textContent.trim() : a ? a.tagName : null, scroll: Math.round(d.defaultView.scrollY), page: window.__ARCADE.state().ui.astra.page }; });
      ok('Back returns to the list, still in the library: that row chosen, the focus on it, the page scrolled where it was', d2.list && d2.page === 'Bodies & craft' && d2.on === name && d2.focus === name && Math.abs(d2.scroll - y0) <= 4, { ...d2, scrollBefore: y0 });
      await p2.close(); await ctx.close();
    }
  }

  // ================================================================ float
  if (want('float')) {
    part = 'float';
    const page = await boot(context, 'noSave&open');
    const C = await choose(page, /^Rowboat$/);
    if (!C.pick) skip('a rowing boat at the float', `no Rowboat in this build’s roster (${C.options.join(', ')})`);
    else {
      const L = await launchOuting(page);
      let s = L.s;
      const berth = await game(page, () => window.__ARCADE.state().berths.rowboat);
      ok('launched as the Rowboat: the player is the boat, at her berth, on open water as Astra counts it', L.held && s.who === 'rowboat' && s.playerMode === 'arcade' && s.dock === 'open' && s.active.animal === 'Rowboat', { who: s.who, mode: s.playerMode, dock: s.dock, craft: s.craft });
      const actions = () => names(F(page).locator('main.play .actions button, main.play .controls button, main.play footer button'));
      const playButtons = () => page.evaluate(() => [...document.querySelector('.ba-astra iframe').contentDocument.querySelectorAll('main.play button')].map((e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
      /** set the boat down (placed): x, z, heading, speed through the water */
      const place = (x, z, psi, u) => game(page, ([x, z, psi, u]) => { const c = window.__app.arcade.fleet.active, st = c.s; st.x = x; st.z = z; st.psi = psi; st.u = u; st.v = 0; if ('w' in st) st.w = 0; }, [x, z, psi, u]);
      /** keep her at a speed for a while (placed): a body rowing is not available to this check */
      const hold = async (u, ms) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { await game(page, (u) => { const c = window.__app.arcade.fleet.active; if (c) c.s.u = u; }, u); await sleep(80); } };
      const toBerth = (x, z) => Math.atan2(berth.x - x, berth.z - z);
      // ---- out past 45 m, then in too fast and on past the float
      await place(berth.x - 14, berth.z + 70, 0, 0.5); await page.waitForTimeout(900);
      s = await st(page);
      ok('70 m off (placed): open water', s.dock === 'open' && s.who === 'rowboat', { dock: s.dock, craft: s.craft });
      await place(berth.x, berth.z + 40, toBerth(berth.x, berth.z + 40), 3.2);
      const A = await (async () => { const t0 = Date.now(); let seen = null, at = null; while (Date.now() - t0 < 9000) { await game(page, () => { const c = window.__app.arcade.fleet.active; if (c) c.s.u = 3.2; }); const x = await st(page); if (x.dock === 'approach' && !seen) { seen = x; at = (Date.now() - t0) / 1000; } if (x.craft && Math.hypot(x.craft.x - berth.x, x.craft.z - berth.z) < 10) break; await sleep(80); } return { seen, at, last: await st(page) }; })();
      ok('coming in at 3.2 m/s (placed): “Ease off” on the way in', !!A.seen && A.seen.cue === 'Ease off', { at: A.at, cue: A.seen && A.seen.cue, speed: A.seen && A.seen.craft.speed });
      s = A.last;
      const can = await game(page, () => { const f = window.__app.arcade.fleet, c = f.active; return c.canLeave(f.ctx); });
      ok('at the float and too fast: no tie is offered, and the game refuses a step off (“Slow down”)', s.dock !== 'alongside' && s.dock !== 'tied' && can.ok === false && !(await playButtons()).includes('Tie up'), { dock: s.dock, speed: s.craft.speed, canLeave: can, buttons: await playButtons() });
      await page.keyboard.press('Enter'); await page.waitForTimeout(500);
      s = await st(page);
      ok('Enter there (the game’s own way off) leaves her aboard', s.who === 'rowboat' && s.playerMode === 'arcade', { who: s.who });
      await shot(page, 'float-too-fast');
      // on past: away on the other side
      await place(berth.x - 30, berth.z + 6, -Math.PI / 2, 3.2); await hold(3.2, 1500);
      const P = await until(page, (x) => x.notice === 'passed' || /Past the float/.test(x.cue), 4000);
      ok('rowed on past without tying (placed): “Past the float”, and still aboard on open water', P.held && P.s.who === 'rowboat' && P.s.dock === 'open', { cue: P.s.cue, dock: P.s.dock });
      await shot(page, 'float-past');
      // ---- out again, in slowly: alongside, Tie up
      await place(berth.x - 14, berth.z + 70, 0, 0.4); await page.waitForTimeout(700);
      await place(berth.x + 1, berth.z + 9, toBerth(berth.x + 1, berth.z + 9), 0.4);
      const G = await until(page, (x) => x.dock === 'alongside', 5000);
      const gb = await playButtons();
      ok('in slowly (placed, 0.4 m/s): “At the float”, with Tie up beside Row past', G.held && G.s.cue === 'At the float' && gb.includes('Tie up') && gb.some((b) => /^Row past/.test(b)), { cue: G.s.cue, buttons: gb, speed: G.s.craft.speed });
      await shot(page, 'float-alongside');
      await btn(page, 'Tie up').click();
      const Tt = await until(page, (x) => x.dock === 'tied', 3000);
      const tb = await playButtons();
      ok('Tie up: tied, still aboard and at rest; Step off and Cast off are offered', Tt.held && Tt.s.who === 'rowboat' && Tt.s.playerMode === 'arcade' && Tt.s.cue === 'Tied up' && tb.includes('Step off') && tb.includes('Cast off') && Tt.s.craft.speed < 1.6, { cue: Tt.s.cue, buttons: tb, speed: Tt.s.craft.speed });
      await shot(page, 'float-tied');
      // (Astra's own focus order: the button that was pressed, "Tie up", is now "Step off" and still has the focus, so
      // Space or Enter there would step off. Recorded; the keys are tried with the focus off the buttons, as after a
      // press on the water.)
      note('after Tie up by a press, the focus is on', await focusName(page));
      await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; if (d.activeElement) d.activeElement.blur(); });
      // ---- tied: the keys do not row her
      const p0 = (await st(page)).passed;
      await page.keyboard.down('KeyW'); await page.waitForTimeout(1800); await page.keyboard.up('KeyW'); await page.keyboard.press('Space'); await page.waitForTimeout(400);
      s = await st(page);
      ok('tied, W held for two seconds and Space (nothing focused): no key reaches the game, she does not move, she is still tied and the player still aboard', s.passed === p0 && s.dock === 'tied' && !!s.craft && s.craft.speed < 0.3 && s.who === 'rowboat', { passed: s.passed - p0, speed: s.craft && s.craft.speed, dock: s.dock, who: s.who });
      // ---- rowed away all the same (a body rowing: placed): she has cast off, and it is said
      await hold(2.2, 900);
      const Rw = await until(page, (x) => x.dock === 'open', 2500);
      ok('under way while tied (placed, 2.2 m/s): she has cast off; “Cast off” is said; still aboard', Rw.held && Rw.s.who === 'rowboat' && /Cast off/.test(Rw.s.cue), { dock: Rw.s.dock, cue: Rw.s.cue });
      // ---- in again, tied, Cast off by its button
      await place(berth.x - 14, berth.z + 70, 0, 0.4); await page.waitForTimeout(700);
      await place(berth.x + 1, berth.z + 9, toBerth(berth.x + 1, berth.z + 9), 0.3);
      await until(page, (x) => x.dock === 'alongside', 5000);
      await btn(page, 'Tie up').click(); await until(page, (x) => x.dock === 'tied', 3000);
      await btn(page, 'Cast off').click();
      const Co = await until(page, (x) => x.dock === 'open', 3000); await page.waitForTimeout(600);
      s = await st(page);
      ok('Cast off: open water, aboard, and not “at the float” again the next moment', Co.held && s.dock === 'open' && s.who === 'rowboat' && /Cast off/.test(Co.s.cue), { dock: s.dock, cue: Co.s.cue });
      // ---- in again, tied, Step off: where the game puts the player
      await place(berth.x - 14, berth.z + 70, 0, 0.4); await page.waitForTimeout(700);
      await place(berth.x + 1, berth.z + 9, toBerth(berth.x + 1, berth.z + 9), 0.3);
      await until(page, (x) => x.dock === 'alongside', 5000);
      await btn(page, 'Tie up').click(); await until(page, (x) => x.dock === 'tied', 3000);
      const e0 = (await st(page)).elapsed, emb0 = (await st(page)).embarked;
      await btn(page, 'Step off').click();
      const So = await until(page, (x) => x.playerMode !== 'arcade' && x.active && x.active.animal !== 'Rowboat', 4000);
      const inWater = So.s.playerMode === 'dolphin';
      // (what Astra draws follows a frame or two after the game's state)
      s = inWater ? (await until(page, (x) => /Rowboat tied up/.test(x.cue), 3000)).s : So.s;
      ok(`Step off: the game put the player ${inWater ? 'back in the water as the dolphin (they came from the water)' : 'on the float on foot'}, and Astra shows exactly that`, So.held && (inWater ? s.who === 'dolphin' && s.active.animal === 'Dolphin' && s.dock === 'open' && s.limit === 36 && /Rowboat tied up/.test(s.cue) : s.dock === 'ashore'), { mode: s.playerMode, who: s.who, active: s.active, dock: s.dock, cue: s.cue, limit: s.limit });
      ok('the outing went on: the same clock, nothing finished', !!s.active && s.elapsed >= e0 && s.card === 'none' && s.page === 'Play', { elapsed: [e0, s.elapsed], embarked: s.embarked - emb0 });
      await shot(page, 'float-stepped-off');
      await page.waitForTimeout(4500);
      s = await st(page);
      ok('five seconds on, “tied up” is no longer said and nothing is stuck', !/tied up/.test(s.cue) && s.notice === null, { cue: s.cue, notice: s.notice });
      if (inWater) {
        // ---- aboard again by the game's own offer, and off again by the game's own key
        await game(page, ([x, z]) => window.__TIDEWATER_DOLPHIN.test.placeAndFace(x, z + 9, -0.8, Math.PI, 1.2), [berth.x, berth.z]);
        const Of = await until(page, (x) => !!x.prompt && /rowboat/i.test(x.prompt.text) && /^Board the rowboat/.test(x.cue), 8000);
        ok('back at her side (placed): the game offers her, and Astra says so in the player’s own input', Of.held && /^Board the rowboat · Enter/.test(Of.s.cue) && !/raise both arms/.test(Of.s.cue), { prompt: Of.s.prompt && Of.s.prompt.text, cue: Of.s.cue });
        await shot(page, 'float-offered');
        await page.keyboard.press('Enter');
        const Ab = await until(page, (x) => x.who === 'rowboat' && x.active && x.active.animal === 'Rowboat', 5000);
        ok('Enter: aboard again; Astra’s display, dial and action are the boat’s; she is at her berth, not “at the float”', Ab.held && Ab.s.limit === 12 && Ab.s.dock === 'open' && (await playButtons()).some((b) => /^Row/.test(b)), { who: Ab.s.who, limit: Ab.s.limit, dock: Ab.s.dock, buttons: await playButtons() });
        await shot(page, 'float-aboard-again');
        await page.waitForTimeout(800);
        await page.keyboard.press('Enter');
        const Lv = await until(page, (x) => x.playerMode === 'dolphin' && x.active && x.active.animal === 'Dolphin', 5000);
        ok('Enter at her berth (the game’s own “tie up and step off”): the dolphin again, on open water, in Astra too', Lv.held && Lv.s.who === 'dolphin' && Lv.s.dock === 'open' && Lv.s.limit === 36, { who: Lv.s.who, dock: Lv.s.dock, cue: Lv.s.cue });
      } else skip('aboard again from the water', 'this player was put on the float on foot: Step aboard is Astra’s own button there');
      ok('nothing was thrown in Astra’s frame', (await st(page)).errors.length === 0, (await st(page)).errors);
    }
    await page.close();
  }

  // ================================================================ board (H10)
  if (want('board')) {
    part = 'board';
    const page = await boot(context, 'noSave&open');
    // the keyboard only, from Today: the launch button by focus and Enter
    const go = F(page).locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first();
    await go.focus(); await page.keyboard.press('Enter');
    const L = await until(page, (x) => x.page === 'Play' && x.card === 'none', 12000);
    ok('from Today by the keyboard: swimming as the dolphin', L.held && L.s.who === 'dolphin', { who: L.s.who });
    const W = await until(page, (x) => /Swim to the float to board a craft/.test(x.cue), 14000, 250);
    const home = await game(page, () => { const b = Object.values(window.__ARCADE.state().berths).filter((x) => x.tie !== 'none'); return { x: b.reduce((a, c) => a + c.x, 0) / b.length, z: Math.max(...b.map((c) => c.z)) + 5 }; });
    const dist = Math.hypot(home.x - W.s.pos[0], home.z - W.s.pos[2]);
    const mark = W.s.marks.find((m) => /^The float · \d+ m$/.test(m));
    ok('after the opening hint, one line says where the craft are, and the float is marked on the water with its distance', W.held && !!mark && Math.abs(parseInt(mark.replace(/\D+/g, ''), 10) - dist) <= 12 && W.s.cues === 1, { at: +W.took.toFixed(1), cue: W.s.cue, mark, distM: +dist.toFixed(0) });
    await shot(page, 'board-line-and-mark');
    // swim there by the keys: Space to kick, A or D to turn (whichever closes the angle)
    const err = (x) => { const a = Math.atan2(home.x - x.pos[0], home.z - x.pos[2]) - x.yaw; return Math.atan2(Math.sin(a), Math.cos(a)); };
    // A turn key is tapped, not held: the heading is read after each tap, so a slow machine cannot over-steer. Which
    // of A and D closes the angle is found from the first taps.
    let right = 'KeyD', lastErr = null, lastKey = null, flips = 0, kicksAt = 0;
    const t0 = Date.now(); let s = W.s, offered = null; const trace = [];
    while (Date.now() - t0 < 150000) {
      s = await st(page);
      if (s.prompt && /^Board /.test(s.prompt.text)) { offered = s; break; }
      const e = err(s), d = Math.hypot(home.x - s.pos[0], home.z - s.pos[2]);
      if (trace.length < 60 && (!trace.length || Date.now() - t0 - trace[trace.length - 1].t * 1000 > 4000)) trace.push({ t: +((Date.now() - t0) / 1000).toFixed(0), pos: [s.pos[0], s.pos[2]], yaw: s.yaw, err: +e.toFixed(2), dist: +d.toFixed(0), speed: s.speed, right });
      // did the last tap close the angle? if it opened it, the other key is the one for this side
      if (lastKey && lastErr !== null && Math.abs(e) > Math.abs(lastErr) + 0.05 && flips < 3) { right = right === 'KeyD' ? 'KeyA' : 'KeyD'; flips++; }
      lastKey = null;
      if (Math.abs(e) > 0.25) {
        const key = e > 0 ? right : right === 'KeyD' ? 'KeyA' : 'KeyD';
        lastErr = e; lastKey = key;
        await page.keyboard.down(key); await sleep(Math.min(600, 120 + Math.abs(e) * 260)); await page.keyboard.up(key);
        await sleep(250);
      } else lastErr = null;
      // swim on when roughly pointed at it; ease off close in (a dolphin that stops kicking stops)
      if ((Math.abs(e) < 0.9 || d > 40) && Date.now() - kicksAt > (d > 25 ? 600 : 1100)) { await page.keyboard.press('Space'); kicksAt = Date.now(); }
      await sleep(120);
    }
    const swam = (Date.now() - t0) / 1000;
    if (offered) offered = (await until(page, (x) => !!x.prompt && /^Board the .+ · Enter/.test(x.cue), 4000)).s;
    ok('swum there by the keys alone: the game offers a craft, and Astra shows the offer in the keyboard’s words', !!offered && !!offered.prompt && /^Board the .+ · Enter/.test(offered.cue) && !/raise both arms/i.test(offered.cue), { seconds: +swam.toFixed(0), prompt: offered && offered.prompt && offered.prompt.text, cue: offered && offered.cue, steerKeyForRight: right, flips, trace: offered ? trace.filter((_, i) => i % 3 === 0) : trace });
    if (offered) {
      await page.waitForTimeout(400);
      s = await st(page);
      ok('the line and the mark for the float are gone now that a craft is on offer', !s.marks.some((m) => /^The float/.test(m)) && !/Swim to the float/.test(s.cue), { marks: s.marks, cue: s.cue });
      await shot(page, 'board-offered');
      // the craft wanted, by name: N offers the next one within reach
      const wantName = /scull/i.test(offered.prompt.text) ? /rowboat/i : /scull/i;
      let tries = 0; s = await st(page);
      const offers = [s.prompt.text.replace(/ · .*/, '')];
      while (tries < 8 && !(s.prompt && wantName.test(s.prompt.text))) { if (!/N for the next craft/.test(s.prompt ? s.prompt.text : '')) break; await page.keyboard.press('KeyN'); await page.waitForTimeout(500); s = await st(page); if (s.prompt) offers.push(s.prompt.text.replace(/ · .*/, '')); tries++; }
      const named = !!s.prompt && wantName.test(s.prompt.text);
      if (named) ok('N goes through the craft within reach until the one wanted is named, in Astra’s line too', wantName.test(s.cue), { offers, cue: s.cue });
      else note('only one craft was within reach here: the one on offer is boarded', { offers });
      const target = s.near;
      await page.keyboard.press('Enter');
      const Ab = await until(page, (x) => x.playerMode === 'arcade' && !!x.craft && x.active && x.active.animal !== 'Dolphin', 6000);
      // (the craft's own first action: Row for a boat; Lift off, Climb or Level out for an aircraft)
      const acts = await names(F(page).locator('main.play button'));
      const rosterNow = await game(page, () => window.__GLASS.providers.bodies().map((b) => ({ id: b.id, name: b.name })));
      ok('Enter: aboard the craft that was on offer, and Astra’s display, dial and first action are that craft’s', Ab.held && Ab.s.who === target && Ab.s.active.animal === (rosterNow.find((r) => r.id === target) || {}).name && acts.some((a) => /^(Row|Lift off|Climb|Level out)/.test(a)) && !acts.includes('Kick'), { offered: target, who: Ab.s.who, active: Ab.s.active, limit: Ab.s.limit, actions: acts, cue: Ab.s.cue });
      await shot(page, 'board-aboard');
      // and back: pause, finish, the results, Done, Today with the plan as it was
      await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Paused', 4000);
      await F(page).getByRole('button', { name: /Finish session/ }).click(); await page.waitForTimeout(500);
      await btn(page, 'Finish').first().click();
      const R = await until(page, (x) => x.card === 'ending' || (!!x.completed && !x.active), 6000);
      await btn(page, 'Done').first().click();
      const D = await until(page, (x) => x.page === 'Today' && x.card === 'menu', 6000);
      // (no character was ever chosen for the next outing in this visit, so Today offers the body the player IS: the
      // craft they are sitting in. A choice made on Today or in Bodies & craft is kept instead: parts today, library.)
      const body = await game(page, () => ({ who: window.__GLASS.providers.who().name, planBody: window.__GLASS.prefs.planBody ?? null }));
      ok('and back: Finish, the results (the craft’s own), Done, Today; with no choice made, Today offers the body the player is in', R.held && D.held && !!R.s.completed && R.s.completed.animal === body.who && D.s.prefs.animal === body.who && body.planBody === null, { results: R.s.page, completed: R.s.completed, today: D.s.page, plan: D.s.prefs.animal, inTheBay: body.who });
    }
    note('the other ways to a craft, which need no swim: Today’s character menu and Bodies & craft (parts today and library)', null);
    ok('nothing was thrown in Astra’s frame', (await st(page)).errors.length === 0, (await st(page)).errors);
    await page.close();
  }

  // ================================================================ edge (H11, G027)
  if (want('edge')) {
    part = 'edge';
    const page = await boot(context, 'noSave&open');
    const L = await launchOuting(page);
    const world = await game(page, () => ({ size: window.__app.terrainData.size, margin: window.__TIDEWATER_DOLPHIN.WORLD_PARAMS.EDGE_MARGIN }));
    const LIMIT = world.size / 2 - world.margin;
    ok(`the world is ${world.size} m across: a swimmer is held ${LIMIT} m from its middle`, L.held && world.margin === 24, world);
    const kick = async (ms, test) => { const t0 = Date.now(); let last = 0, s = await st(page); while (Date.now() - t0 < ms) { if (Date.now() - last > 480) { await page.keyboard.press('Space'); last = Date.now(); } s = await st(page); if (test && test(s)) return { s, held: true, took: (Date.now() - t0) / 1000 }; await sleep(110); } return { s, held: test ? test(s) : true, took: (Date.now() - t0) / 1000 }; };
    // ---- heading in near the edge: nothing
    await game(page, (z) => window.__TIDEWATER_DOLPHIN.test.placeAndFace(0, z, -1.0, Math.PI, 5), LIMIT - 50);
    const In = await kick(6000, (x) => x.notice === 'edge');
    ok('50 m from the limit and swimming IN (placed): nothing is said', !In.held, { notice: In.s.notice, cue: In.s.cue, dist: In.s.edge && In.s.edge.dist });
    // ---- heading out
    await page.waitForTimeout(600);
    await game(page, (z) => window.__TIDEWATER_DOLPHIN.test.placeAndFace(0, z, -1.0, 0, 5), LIMIT - 110);
    const Out = await kick(30000, (x) => x.notice === 'edge');
    const told = Out.s;
    ok('swimming OUT (placed 110 m in): told while there is still room to turn (twelve seconds at this speed, never under 60 m… less what was swum while it was being said)', Out.held && told.edge.dist > 25 && told.edge.dist <= Math.max(60, told.speed * 12) + 2, { distM: told.edge && told.edge.dist, speed: told.speed, after: +Out.took.toFixed(1) });
    const dom = await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument, r = d.querySelector('.cue-region'), c = r.querySelector('.water-cue'); return c ? { title: c.querySelector('h2')?.textContent.trim(), detail: c.querySelector('p')?.textContent.trim(), buttons: [...c.querySelectorAll('button')].map((b) => b.textContent.trim()), live: r.getAttribute('aria-live'), atomic: r.getAttribute('aria-atomic'), spoken: r.innerText.replace(/\s+/g, ' ').trim(), cues: r.querySelectorAll('.water-cue, .flight-tip').length, box: (() => { const b = c.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; })() } : null; });
    ok('it is Astra’s own cue, alone on the water: “Edge of the bay · Turn back toward the islands.” with Turn back', !!dom && dom.title === 'Edge of the bay' && dom.detail === 'Turn back toward the islands.' && JSON.stringify(dom.buttons) === '["Turn back"]' && dom.cues === 1, dom);
    ok('a screen reader is told the same words, politely, once (the cue is in the live region, whole)', !!dom && dom.live === 'polite' && dom.atomic === 'true' && dom.spoken === 'Edge of the bay Turn back toward the islands. Turn back', dom && { live: dom.live, spoken: dom.spoken });
    const wall = await page.evaluate(() => [...document.querySelectorAll('.ba-marks > *')].filter((e) => getComputedStyle(e).display !== 'none').map((e) => e.textContent.trim()));
    ok('nothing is drawn at the limit: no wall, no line, no marker', wall.filter((m) => /edge|limit|wall|boundary/i.test(m)).length === 0, wall);
    await shot(page, 'edge-told');
    // ---- Turn back: the body's own key, held for the player
    const yaw0 = told.yaw;
    await btn(page, 'Turn back').click();
    const Tb = await kick(12000, (x) => x.notice !== 'edge');
    const after = await kick(2500);
    const homeErr = await game(page, () => { const g = window.__GLASS.astra.game; return g.edgeFacts(); });
    ok('Turn back turns the dolphin for the float and the cue ends as “Back on course”', Tb.held && /Back on course/.test(Tb.s.cue) && Math.abs(Math.atan2(Math.sin(after.s.yaw - yaw0), Math.cos(after.s.yaw - yaw0))) > 1.2, { tookS: +Tb.took.toFixed(1), cue: Tb.s.cue, yaw: [yaw0, after.s.yaw], turning: homeErr.turning });
    await shot(page, 'edge-back-on-course');
    const Q = await kick(7000);
    const y1 = Q.s.yaw; await page.waitForTimeout(1200); const y2 = (await st(page)).yaw;
    ok('seven seconds on: nothing is said, nothing is held (the turn key was let go: the heading is steady), nothing is stuck', Q.s.notice === null && !/Edge|course/.test(Q.s.cue) && Q.s.edge.turning === false && Math.abs(Math.atan2(Math.sin(y2 - y1), Math.cos(y2 - y1))) < 0.25, { notice: Q.s.notice, cue: Q.s.cue, yawDrift: +(y2 - y1).toFixed(3) });
    // ---- pressing on: said for ten seconds, then left alone; held by the simulation as before
    await game(page, (z) => window.__TIDEWATER_DOLPHIN.test.placeAndFace(0, z, -1.0, 0, 5), LIMIT - 70);
    const On = await kick(20000, (x) => x.notice === 'edge');
    const t1 = Date.now(); let onFor = 0, maxZ = 0, s = On.s;
    { let last = Date.now(), lk = 0; while (Date.now() - t1 < 22000) { if (Date.now() - lk > 480) { await page.keyboard.press('Space'); lk = Date.now(); } s = await st(page); const now = Date.now(); if (s.notice === 'edge') onFor += (now - last) / 1000; last = now; maxZ = Math.max(maxZ, s.pos[2]); await sleep(110); } }
    ok('pressing on against the limit: told for about ten seconds, then left alone (no constant warning)', On.held && onFor > 6 && onFor < 12.5 && s.notice !== 'edge', { saidForS: +onFor.toFixed(1), notice: s.notice, cue: s.cue });
    ok('and still held by the simulation exactly where it always was', maxZ <= LIMIT + 1.5 && maxZ > LIMIT - 30, { furthestZ: +maxZ.toFixed(1), limit: LIMIT });
    await shot(page, 'edge-pressing-on');
    // ---- a turn by the player's own key ends it too
    await game(page, (z) => window.__TIDEWATER_DOLPHIN.test.placeAndFace(0, z, -1.0, Math.PI, 5), LIMIT - 300); await kick(5000);
    await game(page, (x) => window.__TIDEWATER_DOLPHIN.test.placeAndFace(x, 0, -1.0, Math.PI / 2, 5), LIMIT - 100);
    const E2 = await kick(30000, (x) => x.notice === 'edge');
    await page.keyboard.down('KeyD');
    const M = await kick(9000, (x) => x.notice !== 'edge');
    await page.keyboard.up('KeyD');
    ok('on the east side, told again on a new approach; the player’s own turn (D held) ends it', E2.held && M.held && (M.s.notice === 'return' || M.s.notice === null), { told: E2.held, endedAfterS: +M.took.toFixed(1), notice: M.s.notice, cue: M.s.cue });
    ok('nothing was thrown in Astra’s frame', (await st(page)).errors.length === 0, (await st(page)).errors);
    await page.close();
    // ---- a rower
    {
      const p2 = await boot(context, 'noSave&open');
      const C = await choose(p2, /^Rowboat$/);
      if (!C.pick) skip('a rower at the edge', 'no Rowboat in this build');
      else {
        await launchOuting(p2);
        const t0 = Date.now(); let s2 = await st(p2), toldAt = null;
        await game(p2, (z) => { const c = window.__app.arcade.fleet.active.s; c.x = 0; c.z = z; c.psi = 0; c.u = 2.5; c.v = 0; }, LIMIT - 75);
        while (Date.now() - t0 < 14000) { await game(p2, () => { const c = window.__app.arcade.fleet.active; if (c) c.s.u = 2.5; }); s2 = await st(p2); if (s2.notice === 'edge') { toldAt = s2; break; } await sleep(90); }
        ok('a rowing boat heading out at 2.5 m/s (placed): the same cue, in time', !!toldAt && /Edge of the bay/.test(toldAt.cue) && toldAt.edge.dist > 20, { distM: toldAt && toldAt.edge.dist, cue: toldAt && toldAt.cue, who: toldAt && toldAt.who });
        if (toldAt) {
          await btn(p2, 'Turn back').click();
          const psi0 = toldAt.craft.psi; const t1 = Date.now(); let ended = null;
          while (Date.now() - t1 < 12000) { await game(p2, () => { const c = window.__app.arcade.fleet.active; if (c) c.s.u = 2.5; }); s2 = await st(p2); if (s2.notice !== 'edge') { ended = s2; break; } await sleep(90); }
          ok('Turn back holds her rudder over: she comes round while she has way on, and the cue ends', !!ended && Math.abs(Math.atan2(Math.sin(ended.craft.psi - psi0), Math.cos(ended.craft.psi - psi0))) > 0.6, { psi: [psi0, ended && ended.craft.psi], cue: ended && ended.cue, tookS: +((Date.now() - t1) / 1000).toFixed(1) });
        }
        await shot(p2, 'edge-rowboat');
      }
      await p2.close();
    }
    // ---- an aircraft: her own cue (forced for the length of the check), and where Turn back points her
    {
      const p3 = await boot(context, 'noSave&open');
      const C = await choose(p3, /Macchi M\.33|Supermarine|Macchi/);
      if (!C.pick) skip('an aircraft a long way out', 'no aircraft in this build');
      else {
        await launchOuting(p3); await p3.waitForTimeout(1500);
        const before = await st(p3);
        const forced = await game(p3, () => {
          const c = window.__app.arcade.fleet.active, real = c.telemetry.bind(c);
          window.__realTelemetry = real; window.__aimed = [];
          c.telemetry = () => ({ ...real(), cue: 'back' });
          const f = window.__FLIGHT; if (f && f.aim) { window.__realAim = f.aim; f.aim = (chi, elev) => { window.__aimed.push([chi, elev]); return window.__realAim.call(f, chi, elev); }; }
          return { hasAim: !!(f && f.aim), home: c.homeMark ? c.homeMark() : null, at: (() => { const p = window.__app.arcade.sample(); return [p.x, p.z]; })() };
        });
        const E = await until(p3, (x) => x.notice === 'edge', 4000);
        ok('an aircraft’s own “a long way out” (her cue, forced here) is Astra’s Edge of the bay', E.held && /Edge of the bay/.test(E.s.cue) && before.notice !== 'edge', { cue: E.s.cue, who: E.s.who });
        await shot(p3, 'edge-aircraft');
        if (E.held) {
          await btn(p3, 'Turn back').click(); await p3.waitForTimeout(500);
          const aimed = await game(p3, () => window.__aimed);
          const want = forced.home ? Math.atan2(forced.home.x - forced.at[0], forced.home.z - forced.at[1]) : null;
          if (forced.hasAim && want !== null) ok('Turn back puts 18’s aim on the bearing of her own home mark', aimed.length >= 1 && Math.abs(Math.atan2(Math.sin(aimed[aimed.length - 1][0] - want), Math.cos(aimed[aimed.length - 1][0] - want))) < 0.05, { aimed: aimed[aimed.length - 1], bearing: want, home: forced.home });
          else skip('where Turn back points an aircraft', forced.hasAim ? 'she gave no home mark on the water here' : '18’s aim is not in this build');
        }
        await game(p3, () => { const c = window.__app.arcade.fleet.active; if (c && window.__realTelemetry) c.telemetry = window.__realTelemetry; if (window.__realAim) window.__FLIGHT.aim = window.__realAim; });
        const Aft = await until(p3, (x) => x.notice !== 'edge', 5000);
        ok('her cue gone, Astra’s is gone: nothing stuck', Aft.held, { notice: Aft.s.notice, cue: Aft.s.cue });
      }
      await p3.close();
    }
  }

  // ================================================================ controls (G016, P06)
  if (want('controls')) {
    part = 'controls';
    const page = await boot(context, 'noSave&open');
    const ctl = () => page.evaluate(() => {
      const d = document.querySelector('.ba-astra iframe').contentDocument, w = d.defaultView;
      const t = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null);
      const leap = d.querySelector('section[data-surface=leap]'), other = d.querySelector('section[data-surface=technique]'), moves = d.querySelector('.movements');
      const box = (e) => { if (!e) return null; const b = e.getBoundingClientRect(); return [Math.round(b.left), Math.round(b.top), Math.round(b.right), Math.round(b.bottom)]; };
      const paths = leap ? [...leap.querySelectorAll('svg path')].map((p) => ({ stroke: p.getAttribute('stroke'), dash: p.getAttribute('stroke-dasharray'), fill: p.getAttribute('fill') })) : [];
      const snap = window.__GLASS.astra.api.read();
      return {
        h1: t(d.querySelector('h1')),
        leap: leap ? { title: t(leap.querySelector('h2')), source: t(leap.querySelector('.graph-head small')), tier: t(leap.querySelector('.tier strong')), figure: leap.querySelector('figure').getAttribute('aria-label'), guide: paths.some((p) => p.stroke === '#fff' && p.dash === '6 8'), trace: paths.some((p) => p.stroke === '#20eeff'), waterline: paths.filter((p) => p.stroke === '#5691b4' || p.stroke === '#ffffffd9').length, marks: leap.querySelectorAll('svg circle').length, labels: [...leap.querySelectorAll('.plot b')].map((b) => t(b)), legend: [...leap.querySelectorAll('figcaption span')].map((x) => t(x)), cue: t(leap.querySelector('p[aria-live]')), cues: leap.querySelectorAll('p[aria-live]').length, back: t(leap.querySelector('.graph-jump')), box: box(leap) } : null,
        other: other ? { title: t(other.querySelector('h2')), text: t(other.querySelector('p')), box: box(other) } : null,
        moves: moves ? [...moves.querySelectorAll('.move')].map((m) => { const meter = m.querySelector('[role=meter]'); return { name: t(m.querySelector('h3')), does: t(m.querySelector('.move-label span')), key: t(m.querySelector('kbd')), meter: meter ? { now: +meter.getAttribute('aria-valuenow'), label: meter.getAttribute('aria-label'), fill: meter.querySelector('i').style.width, below: meter.querySelector('i').classList.contains('below'), w: Math.round(meter.getBoundingClientRect().width), h: Math.round(meter.getBoundingClientRect().height), fillColor: w.getComputedStyle(meter.querySelector('i')).backgroundColor, target: !!meter.querySelector('b') } : null }; }) : [],
        movesBox: box(d.querySelector('section[data-surface=controls], .controls-panel, .movements')?.closest('section')),
        attempt: snap.attempt, inner: [w.innerWidth, w.innerHeight],
      };
    });
    // ---- a first visit: a guide and an honest line, no trace, no reading
    await F(page).getByRole('button', { name: /^Controls/ }).first().click(); await until(page, (x) => x.page === 'Controls', 4000);
    let c = await ctl();
    ok('before any leap: the graph is a guide (dashed, with its two white marks and the waterline), there is no trace, and it says so in one line', !!c.leap && c.leap.title === 'Leap guide' && c.leap.guide && !c.leap.trace && c.leap.waterline === 2 && c.leap.cues === 1 && /^First dive\?/.test(c.leap.cue) && !c.leap.tier, c.leap);
    ok('before any leap: Swim, Dive and Burst are named with their moves, and NO meter is drawn (no reading is made up)', JSON.stringify(c.moves.map((m) => m.name)) === '["Swim","Dive","Burst"]' && c.moves.every((m) => m.meter === null) && Array.isArray(c.attempt.meters) && c.attempt.meters.length === 0 && c.attempt.samples === null, { moves: c.moves, attempt: c.attempt });
    ok('the graph is on the left and the moves on the right', !!c.leap && !!c.movesBox && c.leap.box[0] < c.movesBox[0] || (!!c.leap && c.inner[0] < 940), { leap: c.leap && c.leap.box, moves: c.movesBox, inner: c.inner });
    await shot(page, 'controls-first');
    await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Today', 4000);
    // ---- a leap, by the keys
    await launchOuting(page);
    const verb = async () => game(page, () => { const v = window.__ARCADE.state().verb; return v ? { leaps: v.leaps, inAir: v.inAir, diving: v.diving } : null; });
    if (!(await verb())) skip('a completed Dolphin leap', '01’s verb is not in this build: nothing measures a leap');
    else {
      let leapt = false;
      for (let tries = 0; tries < 4 && !leapt; tries++) {
        const had = (await verb()).leaps;
        for (let i = 0; i < 7 + 3 * tries; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(420); }
        await page.keyboard.down('KeyC'); await page.waitForTimeout(1300 + 250 * tries); await page.keyboard.up('KeyC');
        await page.waitForFunction((n) => { const v = window.__ARCADE.state().verb; return v && v.leaps > n && !v.inAir; }, had, { timeout: 12000, polling: 200 }).catch(() => {});
        await page.waitForTimeout(900);
        leapt = (await verb()).leaps > had && !!(await game(page, () => window.__GLASS.recorder.last));
      }
      const rec = await game(page, () => { const r = window.__GLASS.recorder.last; return r ? { samples: r.samples, meters: r.meters, tier: r.tier } : null; });
      await shot(page, 'controls-leap-on-the-water');
      await btn(page, 'Controls').click(); await until(page, (x) => x.page === 'Controls', 4000);
      c = await ctl();
      if (!leapt || !rec) ok('a leap was made by the keys (hold C, let go)', false, { leapt, rec });
      else {
        const low = Math.min(...rec.samples), peak = Math.max(...rec.samples);
        ok('after a leap: “Last leap”, a cyan trace with the game’s own fourteen heights behind it, the waterline, and the tier the game gave (a badge only when one was earned)', c.leap.title === 'Last leap' && c.leap.trace && c.leap.waterline === 2 && Array.isArray(c.attempt.samples) && c.attempt.samples.length === 14 && JSON.stringify(c.attempt.samples) === JSON.stringify(rec.samples) && (c.leap.tier ?? '') === (rec.tier ?? ''), { title: c.leap.title, tierShown: c.leap.tier ?? '(none: no tier was earned)', tierInGame: rec.tier || '(none)', samples: rec.samples.map((x) => +x.toFixed(2)) });
        ok('what the graph says in words is that measurement: its depth and its peak, to the centimetre', c.leap.figure.includes(`dive to ${(-low).toFixed(2)} metres`) && (peak > 0 ? c.leap.figure.includes(`Peak ${peak.toFixed(2)} metres above water`) : c.leap.figure.includes('stayed below the waterline')), { figure: c.leap.figure, low: +low.toFixed(3), peak: +peak.toFixed(3) });
        ok('one cue under the graph, chosen by the measured depth', c.leap.cues === 1 && (low > -0.85 ? /Hold C longer before you rise\./.test(c.leap.cue) : /Good depth\. Keep that rhythm\./.test(c.leap.cue)), { cue: c.leap.cue, low: +low.toFixed(2) });
        const want3 = rec.meters.map((v) => Math.round(100 * v));
        ok('Swim, Dive and Burst: three read-only meters, each the game’s own reading, each with its white target at 68%', c.moves.length === 3 && c.moves.every((m, i) => m.meter && m.meter.now === want3[i] && m.meter.label === `${m.name} · target 68%` && m.meter.target && m.meter.below === (rec.meters[i] < 0.68) && Math.abs(parseFloat(m.meter.fill) - rec.meters[i] * 100) < 0.01), { shown: c.moves.map((m) => m.meter && m.meter.now), game: want3, sizes: c.moves.map((m) => m.meter && `${m.meter.w}x${m.meter.h}`), colours: c.moves.map((m) => m.meter && m.meter.fillColor) });
        ok('the meters are read-only: nothing on them takes the focus or a press', await page.evaluate(() => [...document.querySelector('.ba-astra iframe').contentDocument.querySelectorAll('[role=meter]')].every((m) => m.tabIndex < 0 && !m.querySelector('button, input, [tabindex]'))), null);
        await shot(page, 'controls-leap');
      }
      // ---- "Help for" another body: no leap, no meters, and nobody changes
      const helpFor = F(page).getByRole('button', { name: /^Help for/ });
      if (await helpFor.count()) {
        for (const re of [/^Rowboat$/, /Macchi M\.33|Supermarine|Macchi/]) {
          await helpFor.click(); await page.waitForTimeout(400);
          const opt = F(page).locator('.audience-option').filter({ hasText: re }).first();
          if (!(await opt.count())) { await page.keyboard.press('Escape'); skip(`Controls for ${re}`, 'no such body in this build'); continue; }
          const name = (await opt.innerText()).trim();
          await opt.click(); await page.waitForTimeout(600);
          c = await ctl();
          const s = await st(page);
          ok(`Help for ${name}: its own technique (no leap graph, no meters), and the player is still the dolphin`, !c.leap && !!c.other && c.moves.every((m) => m.meter === null) && s.who === 'dolphin' && s.active.animal === 'Dolphin', { title: c.other && c.other.title, moves: c.moves.map((m) => m.name), who: s.who });
          await shot(page, `controls-${name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}`);
        }
      } else skip('Controls for other bodies', 'no “Help for” menu on this page');
      // ---- a new outing: nothing of the last one is carried over
      await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Play', 4000);
      await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Paused', 4000);
      await F(page).getByRole('button', { name: /Finish session/ }).click(); await page.waitForTimeout(500);
      await btn(page, 'Finish').first().click(); await until(page, (x) => x.card === 'ending' || (!!x.completed && !x.active), 6000);
      await btn(page, 'Done').first().click(); await until(page, (x) => x.page === 'Today' && x.card === 'menu', 6000);
      await launchOuting(page); await page.waitForTimeout(600);
      await btn(page, 'Controls').click(); await until(page, (x) => x.page === 'Controls', 4000);
      c = await ctl();
      ok('a new outing begins with the guide again: the last outing’s leap is not shown as this one’s', !!c.leap && c.leap.title === 'Leap guide' && !c.leap.trace && c.moves.every((m) => m.meter === null) && c.attempt.samples === null, { title: c.leap && c.leap.title, attempt: c.attempt });
    }
    ok('nothing was thrown in Astra’s frame', (await st(page)).errors.length === 0, (await st(page)).errors);
    await page.close();
    // ---- on a phone's width: the graph, and its way back to the moves
    {
      const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, hasTouch: true, isMobile: true });
      await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
      const p2 = await boot(ctx, 'noSave');
      await F(p2).getByRole('button', { name: /^Controls/ }).first().tap(); await until(p2, (x) => x.page === 'Controls', 4000);
      const m = await p2.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument, w = d.defaultView; const leap = d.querySelector('section[data-surface=leap]'), jump = leap ? leap.querySelector('.graph-jump') : null, down = d.querySelector('section[data-surface=controls] .graph-jump'); const b = leap ? leap.getBoundingClientRect() : null; return { leap: !!leap, width: b ? Math.round(b.width) : null, inner: w.innerWidth, scrollW: d.documentElement.scrollWidth, jump: jump ? jump.innerText.trim() : null, jumpShown: jump ? w.getComputedStyle(jump).display !== 'none' : false, down: down ? down.innerText.trim() : null, downShown: down ? w.getComputedStyle(down).display !== 'none' : false, title: leap ? leap.querySelector('h2').innerText.trim() : null }; });
      ok('390 wide: the graph fits the width; the moves have a way down to it (“Leap guide”) and it has its own way back up (“Back to moves”)', m.leap && m.width <= m.inner && m.scrollW <= m.inner + 1 && m.jumpShown && /Back to moves/.test(m.jump ?? '') && m.downShown && /Leap guide|Last leap/.test(m.down ?? ''), m);
      await shot(p2, 'controls-390');
      await p2.close(); await ctx.close();
    }
  }

  // ================================================================ calibrate (G014)
  if (want('calibrate')) {
    part = 'calibrate';
    const { bundle } = await import(resolve(ROOT, 'tools/playtest/lib/bundle.mjs'));
    const { injectAgent } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
    const adapter = (await import(resolve(ROOT, 'tools/playtest/games/tidewater.mjs'))).default;
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
    await injectAgent(ctx, await bundle('inject'));
    await injectAgent(ctx, await bundle('player'));
    const page = await boot(ctx, 'noSave&open');
    const body = () => page.evaluate(() => { const b = window.__app.arcade.body.state(); const v = window.__app.arcade.verb; return { source: b.source, phase: b.phase, calibrated: b.calibrated, standing: +(+b.standing).toFixed(2), calibrations: b.calibrations, trial: v && v.trialActive ? !!v.trialActive() : null }; });
    const b0 = await body();
    // the recorded body: the harness's performer standing still, as landmark frames into arcade.body.inject()
    const stand = function () { return { tag: 'standing still' }; };
    await page.evaluate(([src, n]) => window.__PLAYTEST.sampleOnly(src, n), [adapter.sampler, 2]);
    const startBody = () => page.evaluate((o) => window.__PLAYER.start(o), { policySrc: stand.toString(), samplerSrc: adapter.sampler, goal: null, reactionMs: 220, ppc: true, performer: {}, inject: true });
    await startBody();
    const t0 = Date.now(); let b = await body();
    while (!b.calibrated && Date.now() - t0 < 30000) { await sleep(300); b = await body(); }
    ok('a recorded body is being read by the game’s own body layer (no camera), and its standing start completes', b0.source === 'none' && b.source !== 'none' && b.calibrated === true, { before: b0, after: b, tookS: +((Date.now() - t0) / 1000).toFixed(1) });
    const I = await until(page, (x) => x.prefs.input !== 2, 4000);
    ok('Astra shows the input the game is really reading: no longer “Keyboard”', I.held && (I.s.prefs.input === 0 || I.s.prefs.input === 1), { input: I.s.prefs.input });
    // ---- Stand tall: from Controls
    await F(page).getByRole('button', { name: /^Controls/ }).first().click(); await until(page, (x) => x.page === 'Controls', 4000);
    const foot = await names(F(page).locator('section[data-surface=controls] .foot button'));
    ok('Controls offers both calibrations to a body: Stand tall and Sea trial', foot.some((n) => /^Stand tall/.test(n)) && foot.some((n) => /^Sea trial/.test(n)), foot);
    await shot(page, 'calibrate-controls');
    const cal = () => page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument, c = d.querySelector('section[data-surface=calibration]'); const t = (e) => (e ? e.innerText.replace(/\s+/g, ' ').trim() : null); return c ? { title: t(c.querySelector('h1')), how: t(c.querySelector('p.muted')), says: t(c.querySelector('h2')), text: t(c.querySelectorAll('p')[1]), progress: c.querySelector('progress') ? +c.querySelector('progress').value : null, buttons: [...c.querySelectorAll('button')].map((x) => t(x)), sent: window.__GLASS.astra.api.read().calibration } : null; });
    await F(page).getByRole('button', { name: /^Stand tall/ }).first().click(); await until(page, (x) => x.page === 'Stand tall', 4000);
    let c = await cal();
    ok('Stand tall opens as a dialog that has not started: what to do, Back and Ready', !!c && c.title === 'Stand tall' && /Stand tall and still|Sit upright/.test(c.says) && c.buttons.includes('Ready') && c.buttons.includes('Back') && c.sent < 0, c);
    const cals0 = (await body()).calibrations;
    await btn(page, 'Ready').click();
    const t1 = Date.now(); const seen = [];
    while (Date.now() - t1 < 25000) { c = await cal(); if (c && !seen.includes(c.sent)) seen.push(c.sent); if (c && c.says === 'All set') break; await sleep(200); }
    b = await body();
    const s1 = await st(page);
    ok('Ready: the game’s own standing start runs again on the recorded body, Astra counts it up, and it ends “All set”', !!c && c.says === 'All set' && b.calibrations > cals0 && b.calibrated && s1.prefs.upright === true && c.buttons.includes('Done') && c.buttons.includes('Again'), { counted: seen, says: c && c.says, tookS: +((Date.now() - t1) / 1000).toFixed(1), calibrations: [cals0, b.calibrations], upright: s1.prefs.upright, buttons: c && c.buttons });
    await shot(page, 'calibrate-stand-tall-done');
    // ---- cancelled mid-way: Again, then Back
    await btn(page, 'Again').click(); await page.waitForTimeout(700);
    c = await cal();
    const running = !!c && c.says !== 'All set';
    await page.keyboard.press('Escape');
    const Bk = await until(page, (x) => x.page === 'Controls', 4000); await page.waitForTimeout(600);
    const sent = await page.evaluate(() => window.__GLASS.astra.api.read().calibration);
    ok('Again, then left mid-way (Escape): back on Controls, nothing stuck, the game still reads the body', Bk.held && (await body()).source !== 'none' && (await st(page)).errors.length === 0, { wasRunning: running, calibrationSentAfterLeaving: sent, body: await body() });
    // ---- the body lost mid-way: the frames stop
    await F(page).getByRole('button', { name: /^Stand tall/ }).first().click(); await until(page, (x) => x.page === 'Stand tall', 4000);
    await btn(page, 'Ready').click(); await page.waitForTimeout(500);
    await page.evaluate(() => window.__PLAYER.stop());
    await page.waitForTimeout(6000);
    c = await cal(); b = await body();
    ok('the body lost mid-way (the frames stop): it does NOT say “All set”, and the dialog can still be left', !!c && c.says !== 'All set' && c.buttons.includes('Back'), { says: c && c.says, text: c && c.text, counted: c && c.sent, body: b });
    await shot(page, 'calibrate-body-lost');
    await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Controls', 4000);
    await startBody();
    { const t = Date.now(); b = await body(); while (!(b.source !== 'none' && b.phase === 'ready') && Date.now() - t < 25000) { await sleep(300); b = await body(); } }
    ok('the frames back: the body is read and ready again', b.source !== 'none' && b.phase === 'ready', b);
    // ---- Sea trial
    if (b.trial === null) skip('Sea trial', '01’s verb is not in this build: there is no trial to run');
    else {
      const offered = F(page).getByRole('button', { name: /^Sea trial/ }).first();
      if (!(await offered.count())) { await F(page).getByRole('button', { name: /^Controls/ }).first().click().catch(() => {}); }
      await F(page).getByRole('button', { name: /^Sea trial/ }).first().click(); const Tr = await until(page, (x) => x.page === 'Sea trial', 4000);
      c = await cal();
      ok('Sea trial opens: forty seconds, four cues, Back and Start', Tr.held && !!c && c.title === 'Sea trial' && c.buttons.includes('Start') && /40 seconds/.test(c.text ?? ''), c);
      await btn(page, 'Start').click();
      const t2 = Date.now(); const cues = [];
      let active = false;
      while (Date.now() - t2 < 9000) { c = await cal(); b = await body(); if (b.trial) active = true; if (c && c.says && !cues.includes(c.says)) cues.push(c.says); await sleep(400); }
      ok('Start: 01’s own trial is running in the game while Astra counts and cues it', active && !!c && c.sent >= 1 && cues.length >= 1 && c.progress !== null, { trialActiveInGame: active, cues, counted: c && c.sent, progress: c && c.progress });
      await shot(page, 'calibrate-sea-trial-running');
      await page.keyboard.press('Escape'); const Lt = await until(page, (x) => x.page === 'Controls', 4000); await page.waitForTimeout(1500);
      b = await body();
      note('Sea trial left mid-way (Escape): whether 01’s trial is still running in the game behind the menu', { page: Lt.s.page, trialStillActive: b.trial, body: b });
    }
    await page.evaluate(() => window.__PLAYER.stop());
    ok('nothing was thrown in Astra’s frame', (await st(page)).errors.length === 0, (await st(page)).errors);
    await page.close(); await ctx.close();
  }

  // ================================================================ ending (G011; 02's finding of 2026-12-25)
  if (want('ending')) {
    part = 'ending';
    const page = await boot(context, 'noSave');
    const line = () => page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument, r = d.querySelector('section.summary .headline.result'); return r ? { who: r.querySelector('h2').innerText.trim(), how: r.querySelector('small').innerText.trim(), stats: [...d.querySelectorAll('section.summary .stats > div')].map((x) => x.innerText.replace(/\s+/g, ' ').trim()) } : null; });
    // ---- the player's own Finish
    await F(page).getByRole('radio', { name: /^Dip/ }).click(); await page.waitForTimeout(400);
    await launchOuting(page);
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(420); }
    await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Paused', 4000);
    await F(page).getByRole('button', { name: /Finish session/ }).click(); await page.waitForTimeout(500);
    await btn(page, 'Finish').first().click();
    const E1 = await until(page, (x) => x.card === 'ending' && !x.active, 8000); await page.waitForTimeout(500);
    let l = await line();
    ok('finished by the player’s own Finish, a few seconds in: the results say “Finished early”', E1.held && !!l && l.how === 'Finished early', l);
    await shot(page, 'ending-early');
    await btn(page, 'Done').first().click(); await until(page, (x) => x.page === 'Today' && x.card === 'menu', 6000);
    // ---- a Dip left to run out: the game ends it itself
    await launchOuting(page);
    const t0 = Date.now(); let s = await st(page), lowest = Infinity, kickAt = 0;
    while (Date.now() - t0 < 460000) {
      s = await st(page);
      if (s.card === 'ending' || (!!s.completed && !s.active)) break;
      if (typeof s.remaining === 'number') lowest = Math.min(lowest, s.remaining);
      if (Date.now() - kickAt > 1500 && s.page === 'Play') { await page.keyboard.press('Space'); kickAt = Date.now(); }
      await sleep(400);
    }
    const ran = (Date.now() - t0) / 1000;
    await page.waitForTimeout(800);
    l = await line();
    const by = await game(page, () => { const c = window.__ARCADE.kernel.hud.card.current; const o = c && c.data && c.data.summary ? c.data.summary.outing : null; return o ? { finished: o.finished ?? null, by: o.by ?? null, plannedSec: o.plannedSec ?? null, ranSec: o.ranSec ?? null } : null; });
    if (s.card !== 'ending' && !(s.completed && !s.active)) ok('a Dip left alone is ended by the game itself', false, { waitedS: +ran.toFixed(0), page: s.page, remaining: s.remaining });
    else {
      ok('a Dip left to run out: the game ended it itself, with nobody pressing Finish', true, { afterS: +ran.toFixed(0), lowestCountdown: lowest, theGameSays: by });
      ok('its results say “Time’s up”, not “Finished early”, whatever the clock read against the length’s round four minutes', !!l && l.how === 'Time’s up', { line: l, elapsed: s.elapsed, plannedRoundSec: 240 });
      await shot(page, 'ending-time');
    }
    ok('nothing was thrown in Astra’s frame', (await st(page)).errors.length === 0, (await st(page)).errors);
    await page.close();
  }

  // ================================================================ routes (P05, G014)
  if (want('routes')) {
    part = 'routes';
    const page = await boot(context, 'noSave&open');
    const pages = [];
    // Input (How you play): what it offers, and the two calibrations
    await F(page).getByRole('button', { name: /^How you play/ }).first().click(); await until(page, (x) => x.page === 'Input', 4000);
    const inputButtons = await names(F(page).locator('main button'));
    note('How you play offers', inputButtons);
    await shot(page, 'routes-input');
    for (const cal of ['Stand tall', 'Sea trial']) {
      const b = F(page).getByRole('button', { name: new RegExp('^' + cal) }).first();
      if (!(await b.count())) { note(`${cal} is not offered on How you play with the keyboard as the input (no body is being read)`, inputButtons); continue; }
      await b.click(); const O = await until(page, (x) => x.page === cal, 4000);
      const title = await h1(page), body = await names(F(page).locator('main button'));
      await shot(page, `routes-${cal.toLowerCase().replace(/ /g, '-')}`);
      const s0 = await st(page);
      await page.keyboard.press('Escape'); const B = await until(page, (x) => x.page === 'Input', 4000);
      ok(`${cal}: reachable from How you play; with no body being read it starts nothing and can be left (Escape)`, O.held && B.held && s0.playSec < 0.5 && (await st(page)).errors.length === 0, { title, buttons: body });
      pages.push(cal);
    }
    await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Today', 4000);
    // Breach
    await F(page).getByRole('button', { name: /^Breach/ }).first().click(); const Br = await until(page, (x) => x.page === 'Breach', 4000);
    const brTitle = await h1(page), brButtons = await names(F(page).locator('main button'));
    await shot(page, 'routes-breach');
    ok('Breach: reachable from Today, with its own way on and its way back', Br.held && brButtons.length >= 1, { title: brTitle, buttons: brButtons });
    await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Today', 4000);
    // Flight setup, from an aircraft's detail
    await F(page).getByRole('button', { name: /^Browse all/ }).first().click(); await until(page, (x) => x.page === 'Bodies & craft', 4000);
    await F(page).locator('.catalogue .toggle').getByRole('button', { name: 'Aircraft and boats', exact: true }).first().click(); await page.waitForTimeout(400);
    const plane = F(page).locator('.items .item', { hasText: /Macchi|Supermarine/ }).first();
    if (await plane.count()) {
      await plane.click(); await page.waitForTimeout(300);
      await F(page).locator('.detail').getByRole('button', { name: /^Flight setup/ }).click(); const Fl = await until(page, (x) => x.page === 'Flight', 4000);
      const flButtons = await names(F(page).locator('main button, main [role=switch], main [role=slider]'));
      await shot(page, 'routes-flight-setup');
      ok('Flight setup: reachable from an aircraft’s detail', Fl.held, { title: await h1(page), controls: flButtons });
      await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Bodies & craft', 4000);
    } else skip('Flight setup', 'no aircraft in this build');
    await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Today', 4000);
    // ---- during an outing: every page out of Paused, and back to the exact body, time and record
    await launchOuting(page);
    for (let i = 0; i < 4; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(400); }
    await page.keyboard.press('Escape'); const Pz = await until(page, (x) => x.page === 'Paused', 4000);
    const base = Pz.s;
    const first = await focusName(page);
    const order = (await names(F(page).locator('section.pause button'))).filter((x) => !/Hold to resume/.test(x));
    // (Astra puts the focus on a page's heading when it opens, as on every page: one Tab from there is the first control)
    await page.keyboard.press('Tab'); await page.waitForTimeout(150);
    const afterTab = await focusName(page);
    ok('Paused: Resume is first in the order, and the first thing the keyboard reaches', Pz.held && /^Resume/.test(order[0]) && /^button:Resume/.test(afterTab), { order, focusOnOpening: first, afterOneTab: afterTab });
    for (const name of ['Controls', 'The log', 'Help', 'Settings']) {
      const b = F(page).locator('section.pause').getByRole('button', { name, exact: true });
      await b.focus(); await page.keyboard.press('Enter');
      const O = await until(page, (x) => x.page === name, 4000);
      await page.keyboard.press('Space'); await page.keyboard.press('KeyC'); // (keys in a menu are the menu's)
      await page.keyboard.press('Escape');
      const B = await until(page, (x) => x.page === 'Paused', 4000); await page.waitForTimeout(250);
      const f = await focusName(page);
      ok(`Paused → ${name} → Escape: Paused again, the focus on ${name}, the outing exactly as it was (body, clock, kicks)`, O.held && B.held && B.s.who === base.who && B.s.playSec === base.playSec && B.s.kicks === base.kicks && B.s.elapsed === base.elapsed && JSON.stringify(B.s.active) === JSON.stringify(base.active) && f === `button:${name}`, { focus: f, playSec: [base.playSec, B.s.playSec], kicks: [base.kicks, B.s.kicks] });
    }
    await F(page).locator('section.pause').getByRole('button', { name: /^Resume/ }).first().click();
    const R = await until(page, (x) => x.page === 'Play' && x.card === 'none', 4000);
    const k0 = R.s.kicks; await page.keyboard.press('Space'); await page.waitForTimeout(450);
    const s = await st(page);
    ok('Resume: the same body, the clock running on from where it stood, one Space one kick', R.held && s.who === base.who && s.playSec >= base.playSec && s.kicks - k0 === 1 && s.tally === base.tally + 1, { who: s.who, playSec: [base.playSec, s.playSec], tally: [base.tally, s.tally] });
    ok('nothing was thrown in Astra’s frame', s.errors.length === 0, s.errors);
    await page.close();
  }

  // ================================================================ sizes (G024)
  if (want('sizes')) {
    part = 'sizes';
    const fit = (page) => page.evaluate(() => {
      const w = document.querySelector('.ba-astra iframe').contentWindow, d = w.document;
      const vis = (e) => { const b = e.getBoundingClientRect(), cs = w.getComputedStyle(e); return b.width > 0 && b.height > 0 && cs.visibility !== 'hidden' && cs.display !== 'none'; };
      const outside = [...d.querySelectorAll('button, [role=radio], [role=slider], input, a')].filter(vis).map((e) => { const b = e.getBoundingClientRect(); return { name: (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim().slice(0, 30), l: Math.round(b.left), r: Math.round(b.right), w: Math.round(b.width), h: Math.round(b.height) }; });
      return { inner: [w.innerWidth, w.innerHeight], scrollW: d.documentElement.scrollWidth, scrollH: d.documentElement.scrollHeight, offLeftOrRight: outside.filter((x) => x.l < -1 || x.r > w.innerWidth + 1).map((x) => x.name), small: outside.filter((x) => x.w < 24 || x.h < 24).map((x) => `${x.name} ${x.w}x${x.h}`), controls: outside.length, large: d.documentElement.classList.contains('large'), reduced: w.matchMedia('(prefers-reduced-motion: reduce)').matches, theme: d.documentElement.dataset.theme };
    });
    for (const v of [{ w: 390, h: 844, touch: true }, { w: 844, h: 390, touch: true }, { w: 320, h: 680, touch: true }, { w: 1440, h: 900, touch: false, large: true }, { w: 390, h: 844, touch: true, large: true }, { w: 1440, h: 900, touch: false, reduced: true }]) {
      const tag = `${v.w}x${v.h}${v.large ? '-large' : ''}${v.reduced ? '-reduced' : ''}`;
      const ctx = await browser.newContext({ viewport: { width: v.w, height: v.h }, deviceScaleFactor: 1, hasTouch: v.touch, isMobile: v.touch, reducedMotion: v.reduced ? 'reduce' : 'no-preference' });
      await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
      const page = await boot(ctx, 'noSave&open');
      const tapOrClick = (loc) => (v.touch ? loc.tap() : loc.click());
      if (v.large) {
        await tapOrClick(F(page).getByRole('button', { name: 'Settings', exact: true }).first()); await until(page, (x) => x.page === 'Settings', 4000);
        const big = F(page).getByRole('button', { name: /^Larger text/ }).first();
        if (await big.count()) await tapOrClick(big); else await tapOrClick(F(page).getByText(/Larger text/).first());
        await page.waitForTimeout(500);
        await tapOrClick(F(page).getByRole('button', { name: 'Back', exact: true }).first()); await until(page, (x) => x.page === 'Today', 4000);
      }
      let f = await fit(page);
      const s = await st(page);
      ok(`${tag}: Today fits the width: nothing off either side, no sideways scroll${v.large ? ', larger text on' : ''}${v.reduced ? ', less motion asked for' : ''}`, f.scrollW <= f.inner[0] + 1 && f.offLeftOrRight.length === 0 && (!v.large || (f.large && s.prefs.large)) && (!v.reduced || f.reduced), { inner: f.inner, scrollW: f.scrollW, off: f.offLeftOrRight, controls: f.controls, large: f.large, reduced: f.reduced });
      await shot(page, `sizes-${tag}-today`);
      const go = F(page).locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first();
      await go.scrollIntoViewIfNeeded(); await tapOrClick(go);
      const L = await until(page, (x) => x.page === 'Play' && x.card === 'none', 12000);
      await page.waitForTimeout(900);
      f = await fit(page);
      const k0 = (await st(page)).kicks;
      const kickB = F(page).getByRole('button', { name: 'Kick', exact: true });
      if (await kickB.count()) { await tapOrClick(kickB); await page.waitForTimeout(500); }
      const k1 = (await st(page)).kicks;
      ok(`${tag}: on the water every control is on the screen, and ${v.touch ? 'a tap' : 'a press'} on Kick is one kick`, L.held && f.offLeftOrRight.length === 0 && f.scrollW <= f.inner[0] + 1 && k1 - k0 === 1, { off: f.offLeftOrRight, kicks: k1 - k0, controls: f.controls });
      await shot(page, `sizes-${tag}-play`);
      if (v.touch) {
        const before = (await st(page)).kicks;
        await page.touchscreen.tap(Math.round(v.w / 2), Math.round(v.h * 0.4)); await page.waitForTimeout(500);
        const pauseB = F(page).getByRole('button', { name: /^Pause/ }).first();
        await pauseB.tap(); const P = await until(page, (x) => x.page === 'Paused', 4000);
        ok(`${tag}: a tap on the open water is one kick, and Pause is reachable by touch`, (await st(page)).kicks - before === 1 && P.held, { kicks: (await st(page)).kicks - before, page: P.s.page });
        await shot(page, `sizes-${tag}-paused`);
      }
      ok(`${tag}: nothing was thrown in Astra’s frame`, (await st(page)).errors.length === 0, (await st(page)).errors);
      await page.close(); await ctx.close();
    }
  }

  // ================================================================ lenses (G004)
  if (want('lenses')) {
    part = 'lenses';
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, recordVideo: { dir: join(out, 'film'), size: { width: 1440, height: 900 } } });
    await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
    const page = await boot(ctx, 'noSave&open');
    const box = (sel, i = 0) => page.evaluate(([sel, i]) => { const d = document.querySelector('.ba-astra iframe').contentDocument; const e = d.querySelectorAll(sel)[i]; if (!e) return null; const b = e.getBoundingClientRect(); return { x: +b.left.toFixed(1), y: +b.top.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), r: +b.right.toFixed(1) }; }, [sel, i]);
    const classes = await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; const seen = {}; for (const e of d.querySelectorAll('[class]')) for (const c of e.classList) if (/lens|thumb|track|rail|toggle|liquid|switch|range|glass/i.test(c)) seen[c] = (seen[c] ?? 0) + 1; return seen; });
    note('the lens and track elements on Today (their own class names, counted)', classes);
    // the frame's own offset in the page (the pointer is moved in page coordinates)
    const off = await page.evaluate(() => { const b = document.querySelector('.ba-astra iframe').getBoundingClientRect(); return [b.left, b.top]; });
    const measure = async (label, lensSel, trackSel) => {
      const lens = await box(lensSel), track = await box(trackSel);
      if (!lens || !track) { ok(`${label}: its lens and its track are found`, false, { lensSel, trackSel, lens, track }); return null; }
      return { lens, track };
    };
    // ---- the length choice on Today (Liquid): lens and track
    const liquid = await measure('the length choice', 'section.daily .switch-root.choices .rail-lens', 'section.daily .switch-root.choices .liquid-toggle');
    if (liquid) note('the length choice: lens and track, in CSS pixels', liquid);
    await shot(page, 'lenses-today');
    // ---- a drag out, back and a release, filmed at normal speed (the context records the page)
    if (liquid) {
      const y = off[1] + liquid.lens.y + liquid.lens.h / 2, x0 = off[0] + liquid.lens.x + liquid.lens.w / 2, x1 = off[0] + liquid.track.x + liquid.track.w - 20, xb = off[0] + liquid.track.x + 20;
      const trace = [];
      const sample = async (tag) => { const b = await box('section.daily .switch-root.choices .rail-lens'); trace.push({ tag, t: Date.now() - T0, x: b && b.x, w: b && b.w, h: b && b.h }); };
      const d0 = (await st(page)).prefs.duration;
      await page.mouse.move(x0, y); await page.mouse.down(); await sample('held');
      for (let i = 1; i <= 12; i++) { await page.mouse.move(x0 + ((x1 - x0) * i) / 12, y); await sleep(30); if (i % 3 === 0) await sample('out'); }
      for (let i = 1; i <= 16; i++) { await page.mouse.move(x1 + ((xb - x1) * i) / 16, y); await sleep(30); if (i % 4 === 0) await sample('back'); }
      await page.mouse.up(); await sample('released');
      for (let i = 0; i < 8; i++) { await sleep(90); await sample('settling'); }
      const d1 = (await st(page)).prefs.duration;
      const rest = trace[trace.length - 1], prev = trace[trace.length - 2];
      ok('dragged out to the far end, back to the near end and let go: one choice is made (the nearest), and the lens comes to rest', d1 === 0 && Math.abs(rest.x - prev.x) < 0.6 && rest.w === liquid.lens.w, { duration: [d0, d1], widest: Math.max(...trace.map((t) => t.w ?? 0)), restW: rest.w, trace: trace.filter((_, i) => i % 3 === 0) });
      const s = await st(page);
      ok('the drag began nothing in the game', s.page === 'Today' && s.playSec < 0.5 && s.kicks === 0, { page: s.page });
    }
    // ---- Settings: the glass style choice (Hubs), the switches, and flight's sensitivity (Range)
    await F(page).getByRole('button', { name: 'Settings', exact: true }).first().click(); await until(page, (x) => x.page === 'Settings', 4000);
    const cls2 = await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; const seen = {}; for (const e of d.querySelectorAll('section.settings [class]')) for (const c of e.classList) if (/lens|thumb|track|rail|toggle|liquid|switch|range|glass/i.test(c)) { const b = e.getBoundingClientRect(); (seen[c] ??= []).push(`${Math.round(b.width)}x${Math.round(b.height)}`); } return Object.fromEntries(Object.entries(seen).map(([k, v]) => [k, [...new Set(v)].slice(0, 6)])); });
    note('Settings: the sizes of every lens, track, switch and rail on the page, by class, in CSS pixels', cls2);
    await shot(page, 'lenses-settings');
    // ---- the tabs' lens (Hubs): 46 high, over a 36 high track
    const hubs = await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument, w = d.defaultView, wrap = d.querySelector('section.settings .toggleWrap'); if (!wrap) return null; const glass = wrap.querySelector('[data-liquid-glass]'), tog = wrap.querySelector('.toggle'), lens = glass.querySelector(':scope > div:last-child'); const b = lens.getBoundingClientRect(), g = glass.getBoundingClientRect(); return { lens: [Math.round(b.width), +b.height.toFixed(1)], group: [Math.round(g.width), Math.round(g.height)], track: w.getComputedStyle(tog, '::before').height, trackOfLens: w.getComputedStyle(glass, '::before').height, tabs: [...tog.querySelectorAll('button')].map((x) => x.textContent.trim()) }; });
    ok('the tabs’ lens is 46 px high and its track 36 px', !!hubs && hubs.lens[1] === 46 && (hubs.track === '36px' || hubs.trackOfLens === '36px'), hubs);
    // ---- the two-way switch and the four-way choice, as drawn here
    const small = await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; const box = (e) => { const b = e.getBoundingClientRect(); return `${Math.round(b.width)}x${Math.round(b.height)}`; }; return { switches: [...d.querySelectorAll('section.settings .switch-root.binary')].map((r) => ({ name: r.querySelector('.liquid-toggle').getAttribute('aria-label'), lens: box(r.querySelector('.rail-lens')), track: box(r.querySelector('.rail-groove')) })), choices: [...d.querySelectorAll('section.settings .switch-root.choices')].map((r) => ({ name: r.getAttribute('data-choice'), lens: box(r.querySelector('.rail-lens')), track: box(r.querySelector('.rail-groove')) })) }; });
    ok('every four-way and three-way choice has the 76 x 41 lens, and every two-way switch the small 34 x 28 one', small.choices.length >= 2 && small.choices.every((c) => c.lens === '76x41') && small.switches.length >= 2 && small.switches.every((c) => c.lens === '34x28'), small);
    // ---- the level's round lens (Sound): 36 px, and at the top of its range a quarter of it (9 px) stands past the end of a full channel
    await F(page).locator('section.settings .toggle').getByRole('button', { name: 'Sound', exact: true }).click(); await page.waitForTimeout(600);
    const level = F(page).getByRole('slider', { name: 'Everything' });
    await level.focus(); await page.keyboard.press('End'); await page.waitForTimeout(500);
    const range = () => page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; const r = [...d.querySelectorAll('section.settings .range')].find((x) => x.querySelector('label strong').textContent.trim() === 'Everything'); const g = (q) => { const e = r.querySelector(q); if (!e) return null; const b = e.getBoundingClientRect(); return { l: +b.left.toFixed(1), r: +b.right.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1) }; }; return { value: +r.querySelector('input').value, says: r.querySelector('output').textContent.trim(), lens: g('.rail-lens'), groove: g('.rail-groove'), fill: g('.rail-fill') }; });
    let rg = await range();
    ok('the level’s lens is 36 px round; at 100% the channel is filled to its end and the lens stands 9 px past it', !!rg.lens && rg.value === 100 && rg.lens.w === 36 && rg.lens.h === 36 && Math.abs(rg.lens.r - rg.groove.r - 9) <= 0.6 && (!rg.fill || Math.abs(rg.fill.r - rg.groove.r) <= 1.2), rg);
    await shot(page, 'lenses-level-at-100');
    await page.keyboard.press('Home'); await page.waitForTimeout(500);
    const r0 = await range();
    note('the same level at 0%: where the lens and the fill stand', r0);
    await page.keyboard.press('End'); await page.waitForTimeout(300);
    await page.keyboard.press('Escape'); await until(page, (x) => x.page === 'Today', 4000);
    await page.close();
    const video = await page.video()?.path().catch(() => null);
    await ctx.close();
    note('the film of the drag, at normal speed', video ? video.replace(out + '/', '') : 'none');
    // ---- less motion asked for: the same drag, without the lens's swell, and it still chooses once
    {
      const c2 = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1, reducedMotion: 'reduce', recordVideo: { dir: join(out, 'film-reduced'), size: { width: 1440, height: 900 } } });
      await c2.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
      const p2 = await boot(c2, 'noSave&open');
      const q = (sel) => p2.evaluate((sel) => { const d = document.querySelector('.ba-astra iframe').contentDocument, e = d.querySelector(sel); if (!e) return null; const b = e.getBoundingClientRect(); return { x: +b.left.toFixed(1), y: +b.top.toFixed(1), w: +b.width.toFixed(1), h: +b.height.toFixed(1), active: e.closest('.liquid-toggle') ? e.closest('.liquid-toggle').dataset.active ?? null : null }; }, sel);
      const lens = await q('section.daily .switch-root.choices .rail-lens'), track = await q('section.daily .switch-root.choices .liquid-toggle');
      const o2 = await p2.evaluate(() => { const b = document.querySelector('.ba-astra iframe').getBoundingClientRect(); return [b.left, b.top]; });
      const asked = await p2.evaluate(() => document.querySelector('.ba-astra iframe').contentWindow.matchMedia('(prefers-reduced-motion: reduce)').matches);
      const y = o2[1] + lens.y + lens.h / 2, x0 = o2[0] + lens.x + lens.w / 2, x1 = o2[0] + track.x + track.w - 20;
      await p2.mouse.move(x0, y); await p2.mouse.down(); await sleep(150);
      const held = await q('section.daily .switch-root.choices .rail-lens');
      for (let i = 1; i <= 10; i++) { await p2.mouse.move(x0 + ((x1 - x0) * i) / 10, y); await sleep(30); }
      const mid = await q('section.daily .switch-root.choices .rail-lens');
      await p2.mouse.up(); await sleep(120);
      const a1 = await q('section.daily .switch-root.choices .rail-lens'); await sleep(500);
      const a2 = await q('section.daily .switch-root.choices .rail-lens');
      const d2 = (await st(p2)).prefs.duration;
      ok('with less motion asked for: the lens is never put in its “held” state, it follows the pointer, and on release it is at rest at once on the choice made', asked && held.active !== 'true' && mid.active !== 'true' && mid.x > lens.x + 40 && Math.abs(a1.x - a2.x) < 0.6 && d2 === 2, { asked, held: held.active, during: mid.active, x: [lens.x, mid.x, a1.x, a2.x], duration: d2 });
      await p2.close();
      const v2 = await p2.video()?.path().catch(() => null);
      await c2.close();
      note('the film of the same drag with less motion', v2 ? v2.replace(out + '/', '') : 'none');
    }
  }

  // ================================================================ fallback (G024)
  if (want('fallback')) {
    part = 'fallback';
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => {
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); };
      // no WebGL 2 in this browser, in any document of the page
      const real = HTMLCanvasElement.prototype.getContext;
      HTMLCanvasElement.prototype.getContext = function (type, ...rest) { return type === 'webgl2' ? null : real.call(this, type, ...rest); };
    });
    const page = await boot(ctx, 'noSave');
    const m = await page.evaluate(() => ({ mode: window.__GLASS.mode, astraFrame: !!document.querySelector('.ba-astra iframe'), ui: document.documentElement.getAttribute('data-ba-ui'), card: window.__ARCADE.state().ui.card, port: !!document.querySelector('.ba-shell .apv, .apv'), approved: window.__ARCADE.state().ui.approved, title: document.querySelector('.apv h1')?.textContent.trim() ?? null }));
    ok('with no WebGL 2 the earlier port of the approved design comes up by itself, on Today, and Astra’s frame is not left behind', m.mode === 'port' && !m.astraFrame && m.card === 'today' && !!m.approved && m.approved.open && m.approved.page === 'Today', m);
    await page.screenshot({ path: join(out, 'fallback-today.jpg'), type: 'jpeg', quality: 86 });
    const buttons = await page.evaluate(() => [...document.querySelectorAll('.apv button')].map((e) => (e.getAttribute('aria-label') || e.textContent || '').replace(/\s+/g, ' ').trim()).filter(Boolean));
    const start = page.locator('.apv button', { hasText: /^(Swim|Start|Row|Fly)$/ }).first();
    if (await start.count()) {
      await start.click();
      await page.waitForFunction(() => window.__ARCADE.state().ui.card === 'none', null, { timeout: 12000 }).catch(() => {});
      const k0 = await page.evaluate(() => window.__TIDEWATER_DOLPHIN.state().kickCount);
      await page.evaluate(() => document.activeElement && document.activeElement.blur());
      await page.keyboard.press('Space'); await page.waitForTimeout(500);
      const z = await page.evaluate(() => ({ card: window.__ARCADE.state().ui.card, kicks: window.__TIDEWATER_DOLPHIN.state().kickCount, playSec: window.__ARCADE.state().session.playSec, play: !!document.querySelector('.apv-play') }));
      ok('and it plays: launched from its Today, the clock runs, Space is one kick', z.card === 'none' && z.kicks - k0 === 1 && z.playSec > 0.3, { card: z.card, kicks: z.kicks - k0, playSec: +z.playSec.toFixed(2) });
      await page.screenshot({ path: join(out, 'fallback-play.jpg'), type: 'jpeg', quality: 86 });
    } else ok('the port’s Today has a launch button', false, buttons);
    note('what the fallback does not have (they are the adapter’s, in ui/astra-ui): the float’s line and mark, the edge cue, another owner’s line in the hint, the body in the bay as the outing’s character, estimated days marked in the log’s chart', buttons.slice(0, 24));
    note('what the fallback says of itself on the console (its button faces are drawn plainly, without the painted glass)', [...new Set(said)]);
    const glyphs = await page.evaluate(async () => { const out = {}; for (const n of ['audience.png', 'audience@2x.png', 'gear.png', 'gear@2x.png']) { const u = new URL(`/src/arcade/ui/approved/assets/glyphs/${n}`, location.href).href; try { const r = await fetch(u); const type = r.headers.get('content-type') || ''; out[n] = `${r.status} ${type.split(';')[0]}`; } catch (e) { out[n] = 'failed'; } } return out; });
    note('the port’s four glyph pictures as this server gives them (a dev server answers a missing file with the page: “text/html” here means the file is NOT there)', glyphs);
    await page.close(); await ctx.close();
  }
  part = 'end';
  ok('no page errors in any part', errors.length === 0, errors.slice(0, 8));
} catch (e) {
  ok('the check ran to its end', false, String(e && e.stack ? e.stack : e).slice(0, 900));
} finally {
  const failed = results.filter((r) => !r.ok), skipped = results.filter((r) => r.skipped), notes = results.filter((r) => r.note), ran = results.length - skipped.length - notes.length;
  writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, flags: extra || null, at: new Date().toISOString(), tookS: Math.round((Date.now() - T0) / 1000), only: only || 'every part', mirror: MIRROR, passed: ran - failed.length, of: ran, skipped: skipped.length, results, errors }, null, 1));
  console.log(`\n${ran - failed.length} of ${ran} passed${skipped.length ? `, ${skipped.length} skipped` : ''}${failed.length ? ' — FAILED: ' + failed.map((f) => `[${f.part}] ${f.name}`).join(' | ').slice(0, 1800) : ''}`);
  await browser.close();
  process.exit(failed.length ? 1 : 0);
}
