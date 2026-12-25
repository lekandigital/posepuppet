// game.mjs — Astra's interface in the real game, driven as a player would (07 Glass). Tidewater's engine is running
// behind every step; what is asserted is read from the game itself (the swim simulation's kick count, the session's
// clock, who the player is, the host app's mute, the saved progress document), never from the interface alone.
//
//   node apps/tidewater-dolphin/src/arcade/ui/astra-ui/checks/game.mjs --out=<new folder> [--url=http://127.0.0.1:5247]
//        [--profile=integration|standalone] [--flags=world=legacy]   (--flags: added to every address the check opens)
//
//   A  Today opens before play; choosing a length or a character starts nothing
//   B  no key pressed in a menu reaches the game: nothing focused, a slider focused, the character menu open, after a
//      press on the open water; and a key held down across the launch is not the game's
//   C  play: Space is one kick, Kick is one kick, a key on a focused control is the control's
//   D  Paused: its order; the clock holds through Controls, Help, Settings and the log; "Help for" another
//      character changes neither who the player is nor the camera
//   E  planning the next outing while paused changes nothing of the outing under way; a saved copy, a change, the
//      copy restored; finish to switch asks once; the results are the ended outing's own, both questions unanswered;
//      Done; Today with the plan; a second outing as the planned character
//   F  Sound: exactly Sound · M, Narration, Everything, Music; Narration is on when absent and opening the page
//      writes nothing; switching it writes only `voiceOn` and says so once; M mutes once and leaves Narration alone
//   G  four glass styles in order, Astra Reference for a save with none (and not written); a chosen style and theme
//      survive a reload; the plan and a saved copy survive a reload
//   H  nothing thrown by the page or by Astra's frame
//   P  the parts of the game the interface reads, judged by PROFILE (checks/providers.mjs):
//        --profile=integration   (the default) the combined game: every provider is required, one absent FAILS
//        --profile=standalone    one lane's own branch: another lane's provider that is absent is a named SKIP
//      and a removed provider is shown to fail the integration profile, twice: a part taken away from the running
//      page for the length of one read (the adapter must report it gone), and the game loaded with a fleet that
//      lacks two lanes' craft (`?crafts=`).
//
// A skip is never a pass: it is printed as `skip`, counted apart and listed in RESULT.json.
// No camera is opened. Parts A to E do not save; F and G save only to a profile of their own, made for the run.
import { mkdirSync, existsSync, writeFileSync, readFileSync } from 'node:fs';
import { resolve, dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(HERE, '../../../../../../..');
const { judge, waivedBy, PROFILES } = await import(resolve(HERE, 'providers.mjs'));
const { launch } = await import(resolve(ROOT, 'tools/playtest/lib/browser.mjs'));
// On a machine whose browser presents no WebGPU canvas (the box) the harness's mirror paints the game's frame on a 2D
// canvas: Astra's surface is put up again with that canvas as its picture, so that what is photographed is the bay.
const { mirrorWanted, installMirror, mirrorFresh } = await import(resolve(ROOT, 'tools/playtest/lib/mirror.mjs'));
// (The mirror reads every frame back from the card: with it on, a loaded machine runs the game at a few frames a
// second, and a check that waits for a leap to land is then a check of the machine. It is asked for with --mirror,
// for the pictures; without it the bay is black in this check's pictures on the box, and nothing else differs.)
const MIRROR = mirrorWanted() && process.argv.includes('--mirror');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const url = arg('url', process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5247');
const out = arg('out', '');
const only = arg('only', '');
const profile = arg('profile', process.env.TIDEWATER_PROFILE ?? 'integration');
const extra = arg('flags', '');
if (!PROFILES[profile]) { console.error(`game.mjs: --profile=${profile}: integration or standalone`); process.exit(2); }
if (!out) { console.error('game.mjs: --out=<new folder> is required'); process.exit(2); }
if (existsSync(out)) { console.error(`game.mjs: ${out} exists: give a new folder (nothing is overwritten)`); process.exit(2); }
mkdirSync(out, { recursive: true });

const results = [];
const ok = (name, cond, detail = null) => { results.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null && detail !== undefined ? ' — ' + JSON.stringify(detail).slice(0, 260) : ''}`); };
// (not run, and why: never counted as passed)
const skip = (name, why) => { results.push({ name, ok: true, skipped: true, detail: why }); console.log(`skip ${name} — ${String(why).slice(0, 260)}`); };
/** the providers of one visit, judged by the profile: one line for the whole, one `skip` for each that is not judged */
const judged = (label, list, query) => {
  const j = judge(list, profile, waivedBy(query));
  ok(`P  ${label}: every part the ${profile} profile requires is in this build`, j.ok, { missing: j.missing, faults: j.faults, present: j.present.length });
  for (const sk of j.skipped) skip(`P  ${label}: ${sk.id}`, sk.why);
  return j;
};
const errors = [];
const want = (part) => !only || only.split(',').includes(part);

/** the address of a visit's own flags (what `boot` adds to them) */
const flagsOf = (query, audio) => `${audio ? '' : 'noAudio&'}noCamera&today=1${query ? '&' + query : ''}${extra ? '&' + extra : ''}`;
async function boot(context, query, { start = true, audio = false } = {}) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 300)));
  page.on('console', (m) => { if (m.type() === 'error' && !/favicon|Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 300)); });
  await page.goto(`${url}/?${flagsOf(query, audio)}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  if (start) await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForFunction('!!window.__GLASS && window.__GLASS.mode === "astra" && !!window.__GLASS.astra && window.__GLASS.astra.isShown', null, { timeout: 90000 });
  if (MIRROR) { await page.evaluate(installMirror, { fps: 12 }).catch(() => null); await page.evaluate(() => window.__GLASS.astra.remount(document.querySelector('#fly-mirror'))); }
  await page.waitForTimeout(1200);
  return page;
}
const st = (page) => page.evaluate(() => {
  const A = window.__ARCADE.state(), G = window.__GLASS;
  const d = window.__TIDEWATER_DOLPHIN && window.__TIDEWATER_DOLPHIN.state ? window.__TIDEWATER_DOLPHIN.state() : null;
  const cam = window.__app.camera.position;
  const off = d ? Math.hypot(cam.x - d.x, cam.y - d.y, cam.z - d.z) : null;
  const snap = G.astra.api ? G.astra.api.read() : null;
  return {
    mode: G.mode, card: A.ui.card, astra: A.ui.astra, glass: A.ui.glass, who: G.providers.who().id, playerMode: A.mode, whoName: G.providers.who().name,
    simKicks: d ? d.kickCount : null, phase: d ? d.phase : null, playSec: +A.session.playSec.toFixed(2),
    verb: A.verb ? { kicks: A.verb.kicks, leaps: A.verb.leaps, diving: A.verb.diving, inAir: A.verb.inAir } : null,
    current: A.current ? { phase: A.current.phase, length: A.current.length } : null,
    muted: !!(window.__app.audio && window.__app.audio.muted),
    cam: [+cam.x.toFixed(2), +cam.y.toFixed(2), +cam.z.toFixed(2)], camToDolphin: off === null ? null : +off.toFixed(2),
    session: snap ? { elapsed: snap.session.elapsed, kick: snap.session.kick, leaps: snap.session.leaps, notice: snap.session.notice ?? null, speed: snap.session.speed } : null,
    prefs: snap ? snap.preferences : null, attempt: snap ? snap.attempt : null, remaining: snap ? snap.remaining : null,
  };
});
const F = (page) => page.frameLocator('.ba-astra iframe');
const shot = async (page, name) => { if (MIRROR) { await page.evaluate(mirrorFresh).catch(() => -1); await page.waitForTimeout(120); } await page.screenshot({ path: join(out, `${name}.jpg`), type: 'jpeg', quality: 88 }); };
const btn = (page, name, exact = true) => F(page).getByRole('button', { name, exact });
const press = async (page, name, ms = 600) => { await btn(page, name).first().click(); await page.waitForTimeout(ms); };
const h1 = (page) => F(page).locator('h1').first().innerText().catch(() => null);
const saved = (page) => page.evaluate(() => { for (const k of ['bodyarcade.tidewater.progress.v2', 'bodyarcade.tidewater.progress.v1']) { const v = localStorage.getItem(k); if (v) return { key: k, text: v }; } return null; });

const { browser, context } = await launch({ viewport: { width: 1440, height: 900 }, label: '07 astra-ui check: the interface in the game' });
try {
  // ================================================================ A to E: one visit, nothing saved
  if (want('play')) {
    const page = await boot(context, 'noSave');
    let s = await st(page);
    ok('A  Astra’s interface is the interface, on Today, with the bay held behind it', s.mode === 'astra' && s.astra.page === 'Today' && s.card === 'menu' && s.playSec < 0.5, { page: s.astra.page, card: s.card, playSec: s.playSec });
    const here = judged('this visit', s.astra.providers, flagsOf('noSave', false));
    {
      // a removed provider fails the combined check: 01's part is taken from the running page for the length of one
      // read (no frame runs meanwhile) and put back. The adapter must report it gone, and the integration profile
      // must fail on exactly that.
      const without = await page.evaluate(() => {
        const a = window.__app.arcade, keep = a.verb, had = Object.prototype.hasOwnProperty.call(a, 'verb');
        a.verb = undefined;
        let got;
        try { got = window.__GLASS.astra.state().providers; } finally { if (had) a.verb = keep; else delete a.verb; }
        return { got, back: window.__GLASS.astra.state().providers };
      });
      const gone = judge(without.got, 'integration', waivedBy(flagsOf('noSave', false)));
      const back = judge(without.back, profile, waivedBy(flagsOf('noSave', false)));
      ok('P  a provider removed from the running page is reported gone, and the integration profile fails on it by name', gone.ok === false && gone.missing.includes('01-verb'), { missing: gone.missing });
      ok('P  put back, the judgement is what it was', back.ok === here.ok && JSON.stringify(back.missing) === JSON.stringify(here.missing), { missing: back.missing });
      // the judge itself: nothing reported, an unknown provider and a provider left out all fail; a waiver is only the caller's
      const all = Object.keys((await import(resolve(HERE, 'providers.mjs'))).PROVIDERS).map((id) => ({ id, present: true, without: '' }));
      const j0 = judge([], 'integration'), j1 = judge([...all, { id: '99-new', present: true, without: '' }], 'integration'), j2 = judge(all.slice(1), 'integration');
      const j3 = judge(all.map((p) => (p.id === '06-sound' ? { ...p, present: false } : p)), 'integration'), j4 = judge(all.map((p) => ({ ...p, present: false })), 'standalone');
      ok('P  the judge fails on no report, on a provider it does not know, on one left out, and on an absent one that nobody waived; standalone names every absent one as a skip', !j0.ok && !j1.ok && !j2.ok && !j3.ok && j3.missing[0] === '06-sound' && j4.ok && j4.skipped.length === all.length && judge(all, 'integration').ok, { none: j0.faults, unknown: j1.faults, leftOut: j2.faults, unwaived: j3.missing, standaloneSkips: j4.skipped.length });
    }
    // the stylesheet in Astra's frame is Astra's own build of it, byte for byte (and the module too, in a built game)
    {
      const manifest = JSON.parse(readFileSync(resolve(HERE, '../pkg/MANIFEST.json'), 'utf8'));
      const got = await page.evaluate(async () => {
        const d = document.querySelector('.ba-astra iframe').contentDocument;
        const hex = async (buf) => [...new Uint8Array(await crypto.subtle.digest('SHA-256', buf))].map((b) => b.toString(16).padStart(2, '0')).join('');
        const css = d.querySelector('style[data-astra]');
        const src = d.querySelector('script[type=module]').src;
        const js = await (await fetch(src)).arrayBuffer();
        return { css: css ? await hex(new TextEncoder().encode(css.textContent)) : null, js: await hex(js), src, sheets: d.styleSheets.length };
      });
      const built = !/\/src\//.test(got.src);
      ok('A  Astra’s stylesheet in the frame is byte for byte the one its own build wrote' + (built ? ', and so is its module' : ' (the module is served through the dev server here)'), got.css === manifest.files['surface.css'].sha256 && (!built || got.js === manifest.files['surface.js'].sha256), { css: got.css === manifest.files['surface.css'].sha256, module: built ? got.js === manifest.files['surface.js'].sha256 : 'dev', src: got.src.replace(/^https?:\/\/[^/]+/, '') });
    }
    await shot(page, 'a1-today');
    await F(page).getByRole('radio', { name: /^Dip/ }).click(); await page.waitForTimeout(500);
    await F(page).getByRole('button', { name: /^Choose your character/ }).click(); await page.waitForTimeout(500);
    const options = await F(page).locator('.audience-option').allInnerTexts();
    ok('A  the character menu lists the game’s own bodies and craft', options.length >= 2 && options.some((o) => /Dolphin/.test(o)), options);
    await shot(page, 'a2-characters');
    // ---- B (a dialog open): keys are the dialog's
    await page.keyboard.press('Space'); await page.keyboard.press('KeyC'); await page.waitForTimeout(300);
    await page.keyboard.press('Escape'); await page.waitForTimeout(400);
    s = await st(page);
    ok('A  choosing a length and opening the character menu started nothing', s.astra.page === 'Today' && !s.astra.active && s.simKicks === 0 && s.playSec < 0.5 && s.prefs.duration === 0, { page: s.astra.page, kicks: s.simKicks, duration: s.prefs.duration });
    await F(page).getByRole('radio', { name: /^Swim/ }).click(); await page.waitForTimeout(400);
    // ---- B: nothing focused, then a press on the open water, then a slider
    await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; if (d.activeElement) d.activeElement.blur(); });
    for (const k of ['Space', 'KeyC', 'KeyW', 'KeyA', 'ArrowLeft', 'Enter']) await page.keyboard.press(k);
    await page.mouse.click(60, 60); await page.waitForTimeout(200);
    for (const k of ['Space', 'KeyC', 'KeyD']) await page.keyboard.press(k);
    await page.waitForTimeout(500);
    s = await st(page);
    ok('B  keys with a menu open and nothing focused (and after a press on the open water) do not reach the game', s.simKicks === 0 && s.playSec < 0.5 && s.astra.passed === 0 && s.astra.page === 'Today', { kicks: s.simKicks, passed: s.astra.passed, page: s.astra.page });
    // a key from the page's own document (the focus outside the frame) goes to the interface, not the game
    await page.evaluate(() => { window.focus(); document.body.focus(); });
    await page.keyboard.press('Space'); await page.waitForTimeout(300);
    s = await st(page);
    ok('B  a key pressed with the focus in the page itself does not reach the game either', s.simKicks === 0 && s.astra.passed === 0, { kicks: s.simKicks });
    // ---- launch, with Space held down across it
    await page.keyboard.down('Space');
    await F(page).getByRole('button', { name: /^Swim as Dolphin/ }).click();
    await page.waitForTimeout(1800);
    s = await st(page);
    ok('B  a key held down across the launch is not passed to the game', s.astra.page === 'Play' && s.astra.passed === 0, { passed: s.astra.passed, kicks: s.simKicks });
    await page.keyboard.up('Space'); await page.waitForTimeout(300);
    const k0 = (await st(page)).simKicks;
    ok('C  the outing began: the bay let go, the clock runs, the dolphin is the player', s.card === 'none' && s.playSec > 0.5 && s.who === 'dolphin' && s.astra.active && s.astra.active.animal === 'Dolphin', { card: s.card, playSec: s.playSec, active: s.astra.active });
    for (let i = 0; i < 3; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(380); }
    s = await st(page);
    ok('C  Space during play is one kick each time', s.simKicks - k0 === 3, { kicks: s.simKicks - k0, passed: s.astra.passed, dropped: s.astra.dropped });
    await btn(page, 'Kick').click(); await page.waitForTimeout(500);
    s = await st(page);
    ok('C  Kick on the screen is one kick', s.simKicks - k0 === 4, { kicks: s.simKicks - k0 });
    await page.touchscreen?.tap(720, 300).catch(() => {});
    await F(page).locator('main.play').click({ position: { x: 700, y: 320 } }); await page.waitForTimeout(500);
    s = await st(page);
    ok('C  a press on the open water is one kick', s.simKicks - k0 === 5, { kicks: s.simKicks - k0 });
    await page.waitForTimeout(700);
    s = await st(page);
    ok('C  Astra’s tally is the game’s own count', s.session.kick === s.simKicks - k0 || s.session.kick === (s.verb ? s.verb.kicks : -1), { tally: s.session.kick, sim: s.simKicks - k0, verb: s.verb && s.verb.kicks, speed: s.session.speed });
    await shot(page, 'c1-play');
    // a key on a focused control is the control's: Space on Controls opens Controls and kicks nothing
    await btn(page, 'Controls').focus(); await page.keyboard.press('Space'); await page.waitForTimeout(900);
    s = await st(page);
    ok('C  Space on a focused button presses the button and nothing else', s.astra.page === 'Controls' && s.simKicks - k0 === 5 && s.card === 'menu', { page: s.astra.page, kicks: s.simKicks - k0 });
    await shot(page, 'c2-controls');
    await page.keyboard.press('Escape'); await page.waitForTimeout(700);
    s = await st(page);
    ok('C  Escape goes back to play', s.astra.page === 'Play' && s.card === 'none', { page: s.astra.page });
    // ---- the leap, where 01's verb is in the build: hold C, let go
    if (s.verb) {
      // (A burst from a shallow coil does not always clear the surface: that is the game, not the keys. The dive is
      // asked for up to three times, with a longer run of kicks each time; one leap is what is being shown.)
      let mid = null, tries = 0;
      for (; tries < 3; tries++) {
        const had = (await st(page)).verb.leaps;
        for (let i = 0; i < 7 + 3 * tries; i++) { await page.keyboard.press('Space'); await page.waitForTimeout(420); }
        await page.keyboard.down('KeyC'); await page.waitForTimeout(1300 + 250 * tries);
        mid = await st(page);
        await page.keyboard.up('KeyC');
        await page.waitForFunction((n) => { const v = window.__ARCADE.state().verb; return v && v.leaps > n && !v.inAir; }, had, { timeout: 12000, polling: 200 }).catch(() => {});
        await page.waitForTimeout(900);
        if ((await st(page)).verb.leaps > had) { tries++; break; }
      }
      s = await st(page);
      ok('C  after Controls is closed the keys are the game’s again: hold C dives, letting go bursts', mid.verb.diving === true && s.verb.leaps >= 1 && s.astra.page === 'Play', { diving: mid.verb.diving, leaps: s.verb.leaps, astraLeaps: s.session.leaps, dives: tries });
      ok('C  the leap’s trace is the game’s own measurement (14 heights, not a figure from a best)', !!s.attempt && Array.isArray(s.attempt.samples) && s.attempt.samples.length === 14 && s.attempt.meters.length === 3, s.attempt && s.attempt.samples ? { samples: s.attempt.samples.map((x) => +x.toFixed(2)), meters: s.attempt.meters.map((x) => +x.toFixed(2)), tier: s.attempt.tier } : s.attempt);
      await shot(page, 'c3-leap');
    } else if (profile === 'integration') ok('C  01’s verb is in the build: the dive and the leap can be checked', false, 'window.__ARCADE.state().verb is absent');
    else skip('C  the dive on hold, the burst on release and the leap’s trace', '01’s verb is not in this build (standalone)');
    // ---- the surface taken down and put up again in the middle of an outing: nothing of the outing is lost
    {
      const b4 = await st(page);
      const frames0 = await page.locator('.ba-astra iframe').count();
      await page.evaluate(() => window.__GLASS.astra.remount(document.querySelector('#fly-mirror') ?? undefined)); await page.waitForTimeout(900);
      const af = await st(page);
      const kb = af.simKicks;
      await page.keyboard.press('Space'); await page.waitForTimeout(450);
      const one = (await st(page)).simKicks - kb;
      ok('H  Astra’s surface can be taken down and put up again mid-outing: one frame, the same outing, the keys still the game’s, once', frames0 === 1 && (await page.locator('.ba-astra iframe').count()) === 1 && af.astra.page === 'Play' && af.astra.active.animal === 'Dolphin' && af.session.kick === b4.session.kick && af.astra.errors.length === 0 && one === 1, { frames: await page.locator('.ba-astra iframe').count(), page: af.astra.page, kick: [b4.session.kick, af.session.kick], oneKick: one, remounts: af.astra.remounts });
    }
    // ---- D: paused
    await page.keyboard.press('Escape'); await page.waitForTimeout(800);
    s = await st(page);
    const items = await F(page).locator('section.pause button').allInnerTexts();
    const order = items.map((t) => t.replace(/\s+/g, ' ').trim()).filter(Boolean);
    ok('D  Paused, in order: Resume, Controls, The log, Help, Settings; then Plan next outing, and Finish session apart', JSON.stringify(order.filter((x) => !/Hold to resume/.test(x))) === JSON.stringify(['Resume', 'Controls', 'The log', 'Help', 'Settings', 'Plan next outing', 'Finish session']), order);
    await shot(page, 'd1-paused');
    const t0 = s.playSec, kp = s.simKicks;
    await press(page, 'Controls');
    await F(page).getByRole('button', { name: /^Help for/ }).click(); await page.waitForTimeout(400);
    const other = (await F(page).locator('.audience-option').allInnerTexts()).map((x) => x.trim()).find((x) => x && !/Dolphin/.test(x));
    // (The bay is held, not frozen: a dolphin that was gliding glides on, and the camera goes with it. What must not
    // happen is a change of body: the camera would leave the dolphin.)
    const cam0 = (await st(page)).camToDolphin;
    if (other) { await F(page).locator('.audience-option', { hasText: other }).first().click(); await page.waitForTimeout(700); }
    s = await st(page);
    const moved = Math.abs(s.camToDolphin - cam0);
    ok('D  "Help for" another character changes neither who the player is nor the camera', s.who === 'dolphin' && s.playerMode === 'dolphin' && moved < 1.5 && s.astra.active.animal === 'Dolphin', { other, who: s.who, mode: s.playerMode, cameraToDolphinM: [cam0, s.camToDolphin] });
    await shot(page, 'd2-help-for');
    await page.evaluate(() => { const d = document.querySelector('.ba-astra iframe').contentDocument; if (d.activeElement) d.activeElement.blur(); });
    await page.keyboard.press('Space'); await page.keyboard.press('KeyC'); await page.waitForTimeout(200);
    await F(page).getByRole('button', { name: /Return to play|Back to/ }).first().click(); await page.waitForTimeout(600);
    await press(page, 'Help'); await page.keyboard.press('Space'); await press(page, 'Back');
    await press(page, 'The log'); await shot(page, 'd3-log'); await press(page, 'Back');
    await press(page, 'Settings');
    const tabs = (await F(page).locator('section.settings .hubs button, section.settings [aria-pressed]').allInnerTexts()).map((x) => x.trim()).filter(Boolean).slice(0, 4);
    await shot(page, 'd4-settings');
    const styles = (await F(page).getByRole('radiogroup', { name: 'Glass style' }).getByRole('radio').evaluateAll((els) => els.map((e) => e.getAttribute('aria-label') ?? e.textContent.trim())));
    ok('D  Settings: Look, Bay, Sound, Data; four glass styles in order', JSON.stringify(tabs) === JSON.stringify(['Look', 'Bay', 'Sound', 'Data']) && JSON.stringify(styles.map((x) => x.replace(/^Reference$/, 'Astra Reference'))) === JSON.stringify(['Original', 'Astra', 'Enhanced', 'Astra Reference']), { tabs, styles });
    // a slider focused: its keys are its own
    await press(page, 'Sound');
    const labels = (await F(page).locator('section.settings .options').locator('h3, strong').allInnerTexts()).map((x) => x.trim());
    ok('F  Sound is exactly: Sound · M, Narration, Everything, Music', JSON.stringify(labels) === JSON.stringify(['Sound · M', 'Narration', 'Everything', 'Music']), labels);
    await shot(page, 'f1-sound');
    await F(page).getByRole('slider', { name: 'Music' }).focus();
    for (const k of ['ArrowLeft', 'ArrowLeft', 'Space', 'KeyC']) await page.keyboard.press(k);
    await page.waitForTimeout(300);
    await press(page, 'Back');
    s = await st(page);
    ok('D  the clock held and nothing reached the game through Controls, Help, the log and Settings', s.playSec === t0 && s.simKicks === kp && s.astra.page === 'Paused' && s.card === 'menu', { before: t0, after: s.playSec, kicks: s.simKicks - kp });
    ok('B  a focused slider took its own keys', s.prefs.music < 80, { music: s.prefs.music });
    // ---- E: plan the next outing while paused
    await press(page, 'Plan next outing');
    await F(page).getByRole('radio', { name: /^Voyage/ }).click(); await page.waitForTimeout(400);
    await F(page).getByRole('button', { name: /^Choose your character/ }).click(); await page.waitForTimeout(400);
    const names = (await F(page).locator('.audience-option').allInnerTexts()).map((x) => x.trim()).filter(Boolean);
    const next = names.find((x) => /Rowboat/.test(x)) ?? names.find((x) => !/Dolphin/.test(x));
    await F(page).locator('.audience-option', { hasText: next }).first().click(); await page.waitForTimeout(700);
    s = await st(page);
    const wide = await F(page).locator('.wide-action').first().innerText().catch(() => '');
    ok('E  the next outing is planned while this one is paused: the player and the clock are untouched', s.who === 'dolphin' && s.astra.active.animal === 'Dolphin' && s.astra.active.duration === 1 && s.playSec === t0 && s.prefs.animal === next && s.prefs.duration === 2 && /Finish swim to switch/.test(wide), { next, who: s.who, active: s.astra.active, action: wide.trim() });
    await shot(page, 'e1-plan');
    // a copy saved, a choice changed, the copy restored
    await F(page).getByRole('button', { name: 'Settings' }).first().click(); await page.waitForTimeout(600);
    await press(page, 'Data'); await press(page, 'Save a copy', 700);
    await press(page, 'Look'); await F(page).getByRole('radio', { name: 'Dark', exact: true }).click(); await page.waitForTimeout(500);
    await press(page, 'Data');
    const replace = await F(page).getByRole('button', { name: 'Replace copy' }).count();
    await press(page, 'Restore copy', 800);
    s = await st(page);
    ok('E  a saved copy is restored without ending or reloading anything', replace === 1 && s.prefs.theme !== 'dark' && s.astra.active.animal === 'Dolphin' && s.playSec === t0 && s.prefs.animal === next, { replace, theme: s.prefs.theme, playSec: s.playSec });
    await press(page, 'Back');
    // finish to switch: asked once
    await F(page).locator('.wide-action').first().click(); await page.waitForTimeout(700);
    const q = await h1(page);
    await shot(page, 'e2-finish');
    s = await st(page);
    ok('E  finishing early is asked once, and nothing has ended yet', /^Finish swim\?/.test(q ?? '') && !!s.astra.active && s.card === 'menu', { title: q });
    const before = await st(page);
    await press(page, 'Finish', 1500);
    s = await st(page);
    const stats = (await F(page).locator('.stats > div').allInnerTexts()).map((x) => x.replace(/\s+/g, ' ').trim());
    const answers = await F(page).locator('.question [role="radiogroup"]').count();
    ok('E  the results are the ended outing’s own: its body, its time, its kicks', s.astra.page === 'Today’s swim' && s.card === 'ending' && !s.astra.active && s.astra.completed.animal === 'Dolphin' && stats.some((x) => x.startsWith(`${before.session.kick} kick`)) && s.session.elapsed === before.session.elapsed, { stats, kicks: before.session.kick, elapsed: before.session.elapsed, card: s.card });
    ok('E  both questions start unanswered', answers === 0, { open: answers });
    await shot(page, 'e3-results');
    await press(page, 'Done', 1200);
    s = await st(page);
    const back = await F(page).getByRole('button', { name: 'Back', exact: true }).count();
    ok('E  Done: Today, with the plan as it was left, the ending answered, and no way "back"', s.astra.page === 'Today' && s.card === 'menu' && back === 0 && s.prefs.animal === next && s.prefs.duration === 2 && s.who === 'dolphin', { page: s.astra.page, card: s.card, back, plan: [s.prefs.animal, s.prefs.duration] });
    await shot(page, 'e4-today-next');
    // the second outing
    await F(page).locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first().click(); await page.waitForTimeout(3000);
    s = await st(page);
    ok('E  the second outing launches as the planned character, for 18 minutes, from zero', s.astra.page === 'Play' && s.card === 'none' && s.astra.active.animal === next && s.astra.active.duration === 2 && s.who !== 'dolphin' && s.session.elapsed <= 4 && s.session.kick === 0, { who: s.who, active: s.astra.active, elapsed: s.session.elapsed, kick: s.session.kick, current: s.current });
    await shot(page, 'e5-second-outing');
    await page.keyboard.press('Escape'); await page.waitForTimeout(600);
    await F(page).getByRole('button', { name: /Finish session/ }).click(); await page.waitForTimeout(500);
    await press(page, 'Finish', 1500);
    s = await st(page);
    ok('E  the second outing’s results are its own', s.astra.page.startsWith('Today’s') && s.astra.completed.animal === next && s.card === 'ending', { page: s.astra.page, completed: s.astra.completed });
    await shot(page, 'e6-second-results');
    await press(page, 'Done', 900);
    s = await st(page);
    ok('H  nothing was thrown in Astra’s frame', s.astra.errors.length === 0, s.astra.errors);
    await page.close();
  }

  // ================================================================ F and G: a profile of their own, saving on
  if (want('save')) {
    const ctx = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await ctx.addInitScript(() => { if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); }; });
    let page = await boot(ctx, '', { audio: true });
    let s = await st(page);
    {
      const j = judged('the saving visit, sound on', s.astra.providers, flagsOf('', true));
      if (profile === 'integration') ok('F  06’s sound is live in this visit', j.present.includes('06-sound'), { present: j.present, missing: j.missing });
    }
    ok('G  a save with no glass style shows Astra Reference, with refraction on', s.prefs.glass === 3 && s.prefs.bend === true && s.glass === 'reference', { glass: s.prefs.glass, bend: s.prefs.bend });
    await page.waitForTimeout(800);
    const fresh = await saved(page);
    const ui0 = fresh ? JSON.parse(fresh.text).sections?.ui ?? {} : {};
    ok('G  and that style is not written to the save', !('glass' in ui0), { ui: Object.keys(ui0) });
    // ---- F: Narration on when absent; opening Settings writes nothing
    const snd0 = fresh ? JSON.parse(fresh.text).sections?.sound ?? null : null;
    await F(page).getByRole('button', { name: 'Settings' }).first().click(); await page.waitForTimeout(600);
    await press(page, 'Sound'); await page.waitForTimeout(900);
    const narration = await F(page).getByRole('button', { name: 'Narration', exact: true }).getAttribute('aria-pressed');
    const after = await saved(page);
    const snd1 = after ? JSON.parse(after.text).sections?.sound ?? null : null;
    ok('F  Narration is on when the save holds no choice', narration === 'true' && (!snd0 || !('voiceOn' in snd0)), { pressed: narration, saved: snd0 });
    ok('F  opening Settings and Sound wrote nothing to the save', JSON.stringify(snd0) === JSON.stringify(snd1) && (fresh ? fresh.text : null) === (after ? after.text : null), { same: (fresh ? fresh.text : null) === (after ? after.text : null) });
    await page.evaluate(() => { window.__heard = []; window.__ARCADE.kernel.bus.on('settings:change', (e) => window.__heard.push(e)); });
    // (what 06 holds, in the game's own document, before and after: the save of a new profile may hold nothing of 06's
    // until the first write of anything, and that first write then carries all of 06's own defaults with it. What the
    // switch itself changes is read from the live section, not from which keys happen to be on the disk already.)
    const liveSound = () => page.evaluate(() => { const x = window.__app.arcade.progress.data.sections.sound; return x ? JSON.parse(JSON.stringify(x)) : null; });
    const live1 = await liveSound();
    await press(page, 'Narration', 700);
    let heard = await page.evaluate(() => window.__heard.filter((e) => e.area === 'sound'));
    const live2 = await liveSound();
    const snd2 = JSON.parse((await saved(page)).text).sections?.sound ?? {};
    const changedKeys = [...new Set([...Object.keys(live1 ?? {}), ...Object.keys(live2 ?? {})])].filter((k) => JSON.stringify((live2 ?? {})[k]) !== JSON.stringify((live1 ?? {})[k]));
    const newOnDisk = Object.keys(snd2).filter((k) => !(k in (snd1 ?? {})) && k !== 'voiceOn');
    ok('F  switching Narration off changes only `voiceOn` in 06’s section, says so once, and the save then holds that section as it is', JSON.stringify(changedKeys) === '["voiceOn"]' && live2.voiceOn === false && JSON.stringify(snd2) === JSON.stringify(live2) && heard.length === 1 && heard[0].key === 'voiceOn' && heard[0].value === false, { changedKeys, heard, firstWriteAlsoCarried06sOwnDefaults: newOnDisk });
    // M: one mute, Narration left alone
    const m0 = (await st(page)).muted;
    await page.keyboard.press('m'); await page.waitForTimeout(500);
    s = await st(page);
    const snd3 = JSON.parse((await saved(page)).text).sections?.sound ?? {};
    ok('F  M mutes once (the host’s own mute), and Narration stays as it was', s.muted === !m0 && s.prefs.sound === m0 && snd3.voiceOn === false && s.prefs.narration === false, { muted: s.muted, sound: s.prefs.sound, voiceOn: snd3.voiceOn });
    await page.keyboard.press('m'); await page.waitForTimeout(400);
    s = await st(page);
    ok('F  M again unmutes; an explicit Narration off is still off', s.muted === m0 && s.prefs.narration === false, { muted: s.muted, narration: s.prefs.narration });
    // an older copy with no narration key leaves Narration as it is
    await page.evaluate(() => { const p = window.__GLASS.prefs; const c = { ...window.__GLASS.astra.api.read().preferences }; delete c.narration; c.music = 40; p.copy = { astra: c }; });
    await press(page, 'Data'); await press(page, 'Restore copy', 800);
    s = await st(page);
    ok('F  restoring an older copy with no Narration in it leaves Narration as the player set it', s.prefs.narration === false && s.prefs.music === 40, { narration: s.prefs.narration, music: s.prefs.music });
    // ---- G: a style, a theme, a plan and a copy, across a reload
    await press(page, 'Look');
    await F(page).getByRole('radiogroup', { name: 'Glass style' }).getByRole('radio', { name: 'Enhanced', exact: true }).click(); await page.waitForTimeout(500);
    await F(page).getByRole('radio', { name: 'Dark', exact: true }).click(); await page.waitForTimeout(500);
    await press(page, 'Data'); await press(page, 'Replace copy', 700).catch(() => press(page, 'Save a copy', 700));
    await press(page, 'Back');
    await F(page).getByRole('radio', { name: /^Dip/ }).click(); await page.waitForTimeout(400);
    await shot(page, 'g1-dark-enhanced');
    await page.close();
    page = await boot(ctx, '', { audio: true });
    s = await st(page);
    const kept = JSON.parse((await saved(page)).text).sections?.ui ?? {};
    ok('G  the chosen style, the theme, the plan’s length and Narration off come back after a reload', s.prefs.glass === 2 && s.glass === 'enhanced' && s.prefs.theme === 'dark' && s.prefs.duration === 0 && s.prefs.narration === false, { glass: s.prefs.glass, theme: s.prefs.theme, duration: s.prefs.duration, narration: s.prefs.narration });
    ok('G  the saved copy is still there', !!(kept.copy && kept.copy.astra), { copy: kept.copy ? Object.keys(kept.copy) : null });
    await shot(page, 'g2-after-reload');
    ok('H  nothing was thrown in Astra’s frame (saving profile)', s.astra.errors.length === 0, s.astra.errors);
    await page.close();
    await ctx.close();
    // ---- an older save: narration off, its level at zero, a narrator's name from an earlier build, the master at 0.4
    const old = await browser.newContext({ viewport: { width: 1440, height: 900 }, deviceScaleFactor: 1 });
    await old.addInitScript(() => {
      if (navigator.mediaDevices) navigator.mediaDevices.getUserMedia = async () => { throw new DOMException('No camera in playtest runs', 'NotAllowedError'); };
      const k = 'bodyarcade.tidewater.progress.v1';
      if (!localStorage.getItem(k) && !localStorage.getItem('bodyarcade.tidewater.progress.v2')) localStorage.setItem(k, JSON.stringify({ v: 1, weeks: {}, totals: { sessions: 3, playSec: 900, activeSec: 600, distanceM: {}, kicks: 0, strokes: 0, steps: 0, flaps: 0, breaches: 0 }, records: { breachM: 0, breachGameM: 0, topSpeed: {}, passages: {}, longestActiveSec: 0 }, places: {}, feelings: [], sections: { sound: { master: 0.4, music: 0.8, effects: 1, quieter: false, pteranodonVoice: false, voiceOn: false, voice: 0, narrator: 'george' }, ui: { theme: 'auto', size: 'standard', liquid: true, seenNotice: true, toldFraming: false, glass: 'astra' } } }));
    });
    page = await boot(old, '', { audio: true });
    s = await st(page);
    const o0 = JSON.parse((await saved(page)).text).sections.sound;
    ok('G  a returning player’s own style is kept (Astra), and their Narration off is off', s.prefs.glass === 1 && s.glass === 'astra' && s.prefs.narration === false && s.prefs.volume === 40, { glass: s.prefs.glass, narration: s.prefs.narration, volume: s.prefs.volume });
    await F(page).getByRole('button', { name: 'Settings' }).first().click(); await page.waitForTimeout(600);
    await press(page, 'Sound'); await page.waitForTimeout(1000);
    const o1 = JSON.parse((await saved(page)).text).sections.sound;
    ok('F  an older save is not rewritten by opening Settings and Sound', JSON.stringify(o0) === JSON.stringify(o1), { before: o0, after: o1 });
    await press(page, 'Narration', 1200);
    const o2 = JSON.parse((await saved(page)).text).sections.sound;
    ok('F  Narration switched on from an old level of zero: on, the level restored by 06, the master and the old narrator name left as they were', o2.voiceOn === true && o2.voice === 1 && o2.master === 0.4 && o2.narrator === 'george', o2);
    await shot(page, 'g3-returning-player');
    ok('H  nothing was thrown in Astra’s frame (returning player)', (await st(page)).astra.errors.length === 0, (await st(page)).astra.errors);
    await page.close();
    await old.close();
  }
  // ================================================================ P: the game loaded without two lanes' craft
  if (want('providers')) {
    const q = 'noSave&crafts=rowboat,scull';
    const page = await boot(context, q);
    const s = await st(page);
    const strict = judge(s.astra.providers, 'integration', waivedBy(flagsOf(q, false)));
    const loose = judge(s.astra.providers, 'standalone', waivedBy(flagsOf(q, false)));
    const options = await (async () => { await F(page).getByRole('button', { name: /^Choose your character/ }).click(); await page.waitForTimeout(500); const o = (await F(page).locator('.audience-option').allInnerTexts()).map((x) => x.trim()).filter(Boolean); await page.keyboard.press('Escape'); return o; })();
    if (strict.present.includes('03-oars')) {
      ok('P  loaded with a fleet of the two rowing boats only (?crafts=rowboat,scull), the integration profile FAILS, naming the seaplanes and the flying animals', strict.ok === false && strict.missing.includes('04-seaplanes') && strict.missing.includes('05-bird') && !strict.missing.includes('03-oars'), { missing: strict.missing, menu: options });
      ok('P  the same page judged as standalone passes, with the same two named as skips', loose.ok === true && ['04-seaplanes', '05-bird'].every((id) => loose.skipped.some((x) => x.id === id)), { skipped: loose.skipped.map((x) => x.id) });
      ok('P  and the menu offers none of what was left out', !options.some((o) => /Macchi|Supermarine|Pteranodon|Butterfly/.test(o)) && options.some((o) => /Dolphin/.test(o)), options);
    } else skip('P  the game loaded without two lanes’ craft', 'this build has no rowing boats to keep (?crafts=rowboat,scull leaves an empty fleet): the removal is shown in the running page above');
    await page.close();
  }
  ok('H  no page errors', errors.length === 0, errors.slice(0, 6));
} catch (e) {
  ok('the check ran to its end', false, String(e && e.stack ? e.stack : e).slice(0, 600));
} finally {
  const failed = results.filter((r) => !r.ok), skipped = results.filter((r) => r.skipped), ran = results.length - skipped.length;
  writeFileSync(join(out, 'RESULT.json'), JSON.stringify({ url, profile, flags: extra || null, at: new Date().toISOString(), passed: ran - failed.length, of: ran, skipped: skipped.length, results, errors }, null, 1));
  console.log(`\n${ran - failed.length} of ${ran} passed${skipped.length ? `, ${skipped.length} skipped (${profile})` : ''}${failed.length ? ' — FAILED: ' + failed.map((f) => f.name).join(' | ') : ''}`);
  await browser.close();
  process.exit(failed.length ? 1 : 0);
}
