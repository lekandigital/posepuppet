// bird-stage.mjs — 05 Bird, stage B of the 24 December pack (2026-12-25): the page checks of that day's items, each
// a short plan flown in a real page with ordinary means (keys, the page's stand-in for a locked pointer, and for F029
// the three calls of `arcade.animals`, which are what is being tested). Nothing is warped except where a plan says
// "staged" (a start in the air by 05's own ?birdAt flag, a strength set low to meet a refusal): each such step says so
// in its own check and is never the thing under test.
//
//   node tools/playtest/policies/bird-stage.mjs <plan> <new out dir> [url] [--flags=<query>] [--film] [--mood=<m>]
//   node tools/playtest/policies/bird-stage.mjs many <new out dir> --plans=<spec>,<spec>,… [--urls=T=<url>,X=<url>] [--film]
//        several plans in ONE browser, under ONE play slot (the slots are shared by every session on the machine and are
//        not handed out in turn: one run of twelve minutes waits once, twelve of one minute wait twelve times). A spec is
//        <plan>[@<mood>][/<world>][^<url name>][:<option>=<value>…]: `wall@noon/legacy`, `astra^X`, `events:event=warm-air`.
//        A plan that stops on an error is recorded as stopped, and the next one still runs.
//
//   plan  course    F029: `arcade.animals.course('climb' | 'descend')`, release(), state() for --animal=pteranodon or
//                   butterfly (default both, one after the other): refused at rest for 'descend'; 'climb' at rest lifts
//                   off; height and path while it is held against the same seconds with nothing held; its own end;
//                   release; the player's nose key takes it back; a turn key still turns it; a card that holds the bay
//                   holds the animal and lets the course go; leaving the animal lets it go; a tired Pteranodon is
//                   refused (staged: its strength set to a fifth)
//         wall      F032: the monarch by Mouse Aim flown at the keeper's house wall with the aim a little above level
//                   and held there: how far its nose swings, and whether it gets over
//         settle    F032: by keys, twice running: rail, flower, rail (two landings and two relaunches each), and in
//                   the second a settling on the flower taken back by a new beat and made again
//         landing   F035: the Pteranodon over the sea (staged start, 25 m up): --case=flare+nose | flare | nothing |
//                   goaround (default: all four, a page each): what it is told, the touch, and whether it is clean
//         posture   H16: the Pteranodon from one start: fifteen seconds with nothing asked, fifteen with the wings
//                   swept (Q), read from the page's own flight state (airspeed, sink, drag, lift)
//         guide     F031: the monarch's line and mark as the page has them (`hud.prompt`, the kernel's `fleet:home`
//                   marker) through a breezy flight by the pilot who knows only those (bird-bay-player.mjs 'guide')
//         menu      F026, F027: a fresh profile in the default interface (Today open): the two animals are in the
//                   roster, each is chosen there and launched, nothing is asked of it (no outing, no clock, no goal)
//         astra     F029 through 07's own controls (needs a build with 07's lines for an animal: see the handoff):
//                   Astra's "Lift off", "Climb", "Skim" and "Level out" pressed in its frame, the animal's height after
//                   each; a pause; and what the hint pill and the home mark show in a breeze
//         swim      F027 with nothing injected: the game opens as the dolphin, which is swum BY KEYS to each animal's
//                   place on the water off the float's west end (--animal=pteranodon,butterfly) and takes it with Enter:
//                   what is offered on the way, what wins, where the swimmer is and how far from every other craft
//         edge      07's request of 2026-12-25 07:32 (needs 07's follow-up, 59b3ad1b): each animal flown out toward the
//                   terrain's limit under Astra (staged: set down 260 m inside it, heading out): whether Astra's "Edge of
//                   the bay" is said, and what its "Turn back" does to an animal (it holds the animal's own turn key)
//         events    F038: --event=warm-air | flower-round begun through 02's director (?events=<id>) and, beside it,
//                   by 05's own runner (?birdEvent=<id>): what is offered, where, the number, the end
//
// Writes result.json (checks, notes), trace.json where a flight is traced, stills, and with --film a film piped to
// ffmpeg. Refuses a folder that already holds a result. Takes a play slot like every game run.
import { existsSync, mkdirSync, writeFileSync } from 'node:fs';
import { spawn } from 'node:child_process';
import { launch, screencast } from '../lib/browser.mjs';
import { installMirror, mirrorFresh } from './fly-mirror.mjs';
import { bayPlayer } from './bird-bay-player.mjs';

const args = process.argv.slice(2), opt = (n, d = null) => { const a = args.find((x) => x.startsWith(`--${n}=`)); return a ? a.slice(n.length + 3) : d; };
const pos = args.filter((a) => !a.startsWith('--'));
const first = pos[0] ?? 'course', out = pos[1] ?? `.local/bird-stage-${first}`, base0 = pos[2] ?? process.env.TIDEWATER_URL ?? 'http://127.0.0.1:5405';
const film = args.includes('--film');
const PLANS = ['course', 'wall', 'settle', 'landing', 'posture', 'guide', 'menu', 'astra', 'edge', 'events', 'swim', 'round'];
/** the plans to run, in order: one (the old way), or `many` with --plans= */
const URLS = Object.fromEntries((opt('urls', '') || '').split(',').filter(Boolean).map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; }));
const SPECS = first === 'many'
  ? (opt('plans', '') || '').split(',').filter(Boolean).map((spec) => {
    const [head, ...o] = spec.split(':'), m = /^([a-z]+)(?:@([a-z]+))?(?:\/([a-z]+))?(?:\^([A-Za-z0-9]+))?$/.exec(head);
    if (!m) { console.error(`not a plan spec: ${spec}`); process.exit(2); }
    return { spec, plan: m[1], mood: m[2] || '', extra: m[3] && m[3] !== 'moanara' ? `world=${m[3]}` : '', base: m[4] ? URLS[m[4]] : base0, opts: Object.fromEntries(o.map((x) => { const i = x.indexOf('='); return [x.slice(0, i), x.slice(i + 1)]; })) };
  })
  : [{ spec: first, plan: first, mood: opt('mood', ''), extra: opt('flags', ''), base: base0, opts: {} }];
for (const S of SPECS) { if (!PLANS.includes(S.plan)) { console.error(`no such plan: ${S.plan} (${PLANS.join(', ')})`); process.exit(2); } if (!S.base) { console.error(`no url for ${S.spec} (--urls=)`); process.exit(2); } }
if (!SPECS.length) { console.error('no plans (--plans=)'); process.exit(2); }
// (what the plan in hand is flown with: set for each spec in turn)
let plan = SPECS[0].plan, mood = SPECS[0].mood, extra = SPECS[0].extra, base = SPECS[0].base, tag = '', planOpts = {};
/** an option of the plan in hand (its own `:name=value`, else the command line's `--name=value`) */
const popt = (n, d = null) => (planOpts[n] !== undefined ? planOpts[n] : opt(n, d));
if (existsSync(`${out}/result.json`)) { console.error(`${out} already holds a result: not written over`); process.exit(2); }
mkdirSync(out, { recursive: true });

const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const r1 = (x) => Math.round(x * 10) / 10, r2 = (x) => Math.round(x * 100) / 100;
const checks = [], notes = {}, events = [];
const ok = (name, cond, detail = null) => { name = tag + name; checks.push({ name, ok: !!cond, detail }); console.log(`${cond ? 'ok  ' : 'FAIL'} ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`); return !!cond; };
const say = (name, detail = null) => { name = tag + name; (notes.seen ??= []).push({ name, detail }); console.log(`--   ${name}${detail !== null ? ' — ' + JSON.stringify(detail) : ''}`); };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const { browser, context } = await launch({ label: `bird-stage ${SPECS.map((S) => S.spec).join(' ')} (05)`.slice(0, 110) });
let failed = false, build = null, env = null, shots = 0, ff = null, stopCast = null;
const errors = [], allBuilds = [];

/** a page of the game. `query`: the rest of the address. `today`: leave 07's Today screen up (the default game's first screen) */
async function boot(query, { today = false, debug = true } = {}) {
  const page = await context.newPage();
  page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
  const q = `noAudio&noCamera&noSave${debug ? '&birdDebug' : ''}${today ? '&today=1' : ''}${mood ? `&bayMood=${mood}` : ''}${query ? '&' + query : ''}${extra ? '&' + extra : ''}`;
  await page.goto(`${base}/?${q}`, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  if (!build) build = await page.evaluate(async () => { try { return await (await fetch('/bird-build.json')).json(); } catch { return null; } });
  if (build && !allBuilds.includes(build.id)) allBuilds.push(build.id);
  if (!env) env = await page.evaluate(async () => { const a = navigator.gpu ? await navigator.gpu.requestAdapter() : null; return { gpu: a && a.info ? `${a.info.vendor} ${a.info.architecture}` : null, size: [innerWidth, innerHeight] }; });
  console.log(`   build ${build ? build.id + ' (' + build.made + ')' : 'unknown'} · ${env.gpu} · ?${q}`);
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(1200);
  if (process.env.FLY_MIRROR) {
    await page.evaluate(installMirror, { fps: 30 }).catch(() => null);
    // (07's Astra draws the bay itself, from the game's canvas; where that canvas presents nothing (the box) it is given
    // the mirror's instead, as 07's own picture checks do: without it a still is Astra's display over black. ONLY when
    // the plan asks for pictures (`:pic=1`): on candidate A's 07 (`24986a9d`) the keys Astra passes on to the game
    // stopped arriving after it ("W.KeyboardEvent is not a constructor", 2026-12-25: a dolphin swum by keys took 114 s
    // over a swim of eleven); on 07's `59b3ad1b` they arrive)
    if (pics()) { await page.waitForTimeout(400); await page.evaluate(() => { const g = window.__GLASS, m = document.querySelector('#fly-mirror'); if (g && g.astra && typeof g.astra.remount === 'function' && m) g.astra.remount(m); }).catch(() => null); }
  }
  page.__q = q;
  return page;
}
/** does the plan in hand want pictures of the bay (its own `:pic=1`)? */
const pics = () => popt('pic', '') === '1';
/** what a file of the plan in hand is called after (so that two plans of one run do not write the same name) */
const fileTag = () => `${mood ? '-' + mood : ''}${/world=legacy/.test(extra) ? '-legacy' : ''}`;
const shot = async (page, name) => { if (process.env.FLY_MIRROR) await page.evaluate(mirrorFresh).catch(() => null); const f = `${String(shots++).padStart(2, '0')}-${name}${fileTag()}.jpg`; await page.screenshot({ path: `${out}/${f}`, type: 'jpeg', quality: 86 }); return f; };
async function startFilm(page, name = 'film') {
  if (!film || !pics()) return;
  ff = spawn('ffmpeg', ['-n', '-loglevel', 'error', '-f', 'image2pipe', '-use_wallclock_as_timestamps', '1', '-i', '-', '-vf', 'fps=30', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '25', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', `${out}/${name}${fileTag()}.mp4`], { stdio: ['pipe', 'ignore', 'inherit'] });
  ff.stdin.on('error', () => {});
  stopCast = await screencast(context, page, (jpeg) => { if (ff && ff.stdin.writable) ff.stdin.write(jpeg); }, { maxWidth: 1280, maxHeight: 720, quality: 82 });
}
async function stopFilm() { if (stopCast) await stopCast().catch(() => {}); stopCast = null; if (ff) { ff.stdin.end(); await new Promise((res) => ff.on('close', res)); ff = null; } }

/** the game as a player could see it, the animals' own side of the screen's controls, and the bus since last asked */
let lastSeq = 0;
const read = async (page) => {
  const st = await page.evaluate((since) => {
    const A = window.__ARCADE, s = A.state(['bird', 'craft', 'mode', 'hud', 'prompt', 'markers', 'near', 'outing', 'current', 'passage', 'birdEvent', 'bay']);
    const arcade = window.__app && window.__app.arcade, an = arcade && arcade.animals ? arcade.animals : null;
    const ev = A.kernel.bus.recent(96).filter((e) => e.seq > since && (/^bird:|^craft:|^event:|^outing:|^passage:/.test(e.type) || e.type === 'mode:change'));
    const mk = s.markers && (Array.isArray(s.markers) ? s.markers : s.markers.list || Object.values(s.markers));
    const home = Array.isArray(mk) ? mk.find((m) => m && m.id === 'fleet:home') : null;
    return {
      bird: s.bird, craft: s.craft, mode: s.mode, prompt: s.prompt || null, cue: s.hud && s.hud.cue, number: s.hud && s.hud.number, card: s.hud && s.hud.card, gauges: s.hud && s.hud.gauges,
      mark: home ? { x: home.x, y: home.y, z: home.z, label: home.label } : null, markers: Array.isArray(mk) ? mk.map((m) => m && m.id).filter(Boolean) : null,
      animals: an ? an.state() : undefined, hasApi: !!an, outing: s.outing || null, current: s.current || null, passage: s.passage || null, birdEvent: s.birdEvent || null, bay: s.bay || null, ev,
    };
  }, lastSeq);
  for (const e of st.ev) { lastSeq = Math.max(lastSeq, e.seq); events.push({ t: r2(e.t), type: e.type, ...e.data }); }
  return st;
};
const api = (page, fn, ...a) => page.evaluate(([fn, a]) => { const an = window.__app.arcade.animals; return an ? an[fn](...a) : { ok: false, why: 'this build has no arcade.animals' }; }, [fn, a]);
const held = new Set();
const down = async (page, k) => { if (!held.has(k)) { await page.keyboard.down(k); held.add(k); } };
const up = async (page, k) => { if (held.has(k)) { await page.keyboard.up(k); held.delete(k); } };
const upAll = async (page) => { for (const k of [...held]) await up(page, k); };
const tap = async (page, k, ms = 80) => { await page.keyboard.down(k); await page.waitForTimeout(ms); await page.keyboard.up(k); };
const mouse = (page, dx, dy, button) => page.evaluate(([dx, dy, button]) => { const m = window.__BIRD && window.__BIRD.mouse; if (m) { m.locked = true; m.dx += dx; m.dy += dy; if (button && !m.down[0]) m.hit[0] = true; m.down[0] = !!button; } }, [dx, dy, button]);
const traceStart = (page) => page.evaluate(() => window.__BIRD.trace.start());
const traceTake = (page) => page.evaluate(() => { window.__BIRD.trace.stop(); return window.__BIRD.trace.take(); });
/** watch for `seconds`, a look every tenth: rows of [t, y, agl, airspeed, climb, psi, x, z, course, reserve] */
async function watch(page, seconds, until = null) {
  const rows = [], t0 = Date.now();
  for (;;) {
    const s = await read(page), b = s.bird, t = (Date.now() - t0) / 1000;
    if (b) rows.push([r2(t), r2(b.y), r2(b.agl), r2(b.airspeed), r2(b.climb), r2(b.psi), r1(b.x), r1(b.z), b.course ? b.course.kind : null, r2(b.reserve)]);
    if (t >= seconds || (until && until(s, t))) return { rows, last: s, seconds: t };
    await page.waitForTimeout(100);
  }
}
const gain = (w) => (w.rows.length > 1 ? r2(w.rows.at(-1)[1] - w.rows[0][1]) : 0);
const rate = (w) => (w.rows.length > 1 ? r2((w.rows.at(-1)[1] - w.rows[0][1]) / Math.max(w.rows.at(-1)[0] - w.rows[0][0], 0.1)) : 0);
/** in the air over open water, heading out along the clearest line: ?birdAt for it (staged) */
const seaStart = (page, agl, speed) => page.evaluate(([agl, speed]) => {
  const t = window.__app.terrainData, F = window.__ARCADE.state(['berths']).berths || {}, ids = Object.keys(F);
  // (from the float outward: the bearing whose next 900 m is all sea)
  const b0 = ids.length ? F[ids[0]] : { x: 0, z: 0 };
  let best = null;
  for (let k = 0; k < 16; k++) { const a = (k / 16) * Math.PI * 2; let sea = 0; for (let d = 150; d <= 1050; d += 30) { if (t.heightAt(b0.x + Math.sin(a) * d, b0.z + Math.cos(a) * d) < -1) sea++; else break; } if (!best || sea > best.sea) best = { a, sea }; }
  const x = b0.x + Math.sin(best.a) * 180, z = b0.z + Math.cos(best.a) * 180;
  return { at: `${x.toFixed(1)},${agl},${z.toFixed(1)},${(best.a * 180 / Math.PI).toFixed(1)},${speed}`, seaAheadM: best.sea * 30, from: { x: b0.x, z: b0.z } };
}, [agl, speed]);

async function runPlan() {
  // ============================================================================================ swim (F027)
  if (plan === 'swim') {
    for (const id of popt('animal', 'pteranodon,butterfly').split(',')) {
      const page = await boot('', { debug: true });
      const dol = () => page.evaluate((id) => { const d = window.__TIDEWATER_DOLPHIN.state(), A = window.__ARCADE, q = A.state(['near', 'prompt', 'mode', 'birds', 'berths']); const me = (q.birds || []).find((b) => b.id === id); return { x: d.x, y: d.y, z: d.z, yaw: d.yaw, speed: d.speed, near: q.near || null, prompt: q.prompt || null, mode: q.mode, spot: me ? me.choose : null, steer: typeof A.steerSign === 'number' ? A.steerSign : 1, berths: q.berths || {} }; }, id);
      let d = await dol(); const tC = Date.now(), now = () => (Date.now() - tC) / 1000, offers = [], way = []; let offered = null, kickT = 0, wayT = -9;
      ok(`[${id}] the game opens as the dolphin; the ${id} is still to be chosen, and nothing is injected (keys only)`, d.mode !== 'arcade' && !!d.spot, { mode: d.mode, place: d.spot, metresOff: d.spot ? Math.round(Math.hypot(d.spot.x - d.x, d.spot.z - d.z)) : null });
      while (d.spot && now() < 150) {
        d = await dol();
        const nearId = d.near && typeof d.near === 'object' ? d.near.id : d.near;
        if (nearId && offers.at(-1) !== nearId) offers.push(nearId);
        if (nearId === id && d.prompt && /Enter/.test(d.prompt.text || '')) {
          const others = Object.keys(d.berths).filter((k) => k !== id && Number.isFinite(d.berths[k].x)).map((k) => ({ id: k, m: r1(Math.hypot(d.berths[k].x - d.x, d.berths[k].z - d.z)) })).sort((a, b) => a.m - b.m);
          offered = { seconds: r1(now()), text: d.prompt.text, at: { x: r1(d.x), z: r1(d.z) }, spot: { x: r1(d.spot.x), z: r1(d.spot.z) }, fromItsSpotM: r1(Math.hypot(d.spot.x - d.x, d.spot.z - d.z)), reachM: 5.5, nearestOthers: others.slice(0, 3) };
          break;
        }
        const dist = Math.hypot(d.spot.x - d.x, d.spot.z - d.z), e = wrap(Math.atan2(d.spot.x - d.x, d.spot.z - d.z) - d.yaw), turn = e * d.steer, want = new Set();
        if (now() - wayT >= 2) { wayT = now(); way.push([r1(now()), r1(d.x), r1(d.z), r1(-d.y), r1(dist), r2(e), r1(d.speed), nearId || '-']); }
        if (turn > 0.12) want.add('KeyD'); else if (turn < -0.12) want.add('KeyA');
        if (-d.y > 1.2) want.add('KeyS');
        if (dist > 9 || d.speed < 0.6) want.add('Space');
        for (const k of [...held]) if (!want.has(k)) await up(page, k);
        for (const k of want) await down(page, k);
        if (d.speed < 0.3 && dist > 4 && now() > 4 && now() - kickT > 0.65) { kickT = now(); await tap(page, 'ShiftLeft', 60); }
        await page.waitForTimeout(100);
      }
      await upAll(page);
      ok(`[${id}] swum by keys to its place on the water, the game offers the ${id} there and nothing else wins`, !!offered, offered ?? { offers, seconds: r1(now()) });
      await shot(page, `${id}-offered`);
      await tap(page, 'Enter');
      let s = await read(page);
      for (let i = 0; i < 40 && s.mode !== 'arcade'; i++) { await page.waitForTimeout(100); s = await read(page); }
      await page.waitForTimeout(800); s = await read(page);
      await shot(page, `${id}-taken`);
      ok(`[${id}] Enter: the player is the ${id}, at rest where it lives`, s.mode === 'arcade' && s.bird && s.bird.species === id && ['stand', 'perched'].includes(s.bird.mode), { craft: s.craft && s.craft.id, mode: s.bird && s.bird.mode, on: s.bird && s.bird.on });
      // what the default interface then shows a player who came to the animal by swimming (Astra, where it is up): whose
      // bar it is, and which actions it offers. Written down and, under 07's follow-up (^X), held: the animal, "Lift off".
      const glass = await page.evaluate(() => { const G = window.__GLASS; if (!G || !G.astra || !G.providers) return null; try { return { who: G.providers.who().id }; } catch (e) { return { who: null, error: String(e) }; } });
      if (glass) {
        const fr = page.frameLocator('.ba-astra iframe');
        glass.buttons = (await fr.getByRole('button').allInnerTexts().catch(() => [])).map((x) => x.trim().split('\n')[0]).filter(Boolean);
        glass.line = s.prompt && s.prompt.text ? s.prompt.text : null;
        ok(`[${id}] and the default interface is then the ${id}'s: it is who Astra says the player is, and Astra offers "Lift off" (not the dolphin's "Kick" and "Dive")`, glass.who === id && glass.buttons.some((n) => /^Lift off$/.test(n)) && !glass.buttons.some((n) => /^(Kick|Dive)$/.test(n)), glass);
      }
      notes[`swim:${id}`] = { underAstra: glass, offersSeen: offers, won: offered, became: s.craft && s.craft.id, steerSign: d.steer, way: { columns: ['t', 'x', 'z', 'depth', 'metresOff', 'headingError', 'speed', 'offered'], rows: way } };
      events.length = 0;
      await page.close();
    }
  }

  // ============================================================================================ course (F029)
  if (plan === 'course') {
    const who = (popt('animal', 'pteranodon,butterfly')).split(',');
    for (const id of who) {
      const page = await boot(`animal=${id}`);
      await startFilm(page, `course-${id}`);
      let s = await read(page);
      ok(`[${id}] this build has the animals' side of the screen's controls: arcade.animals { course, release, state }`, s.hasApi && s.animals && s.animals.craft === id, s.animals);
      if (!s.hasApi) { await page.close(); continue; }
      ok(`[${id}] chosen, it is at rest and nothing is held for the player`, s.mode === 'arcade' && s.bird && s.bird.species === id && s.animals.flying === false && s.animals.course === null, { mode: s.bird && s.bird.mode });
      await traceStart(page);
      // ---- at rest
      const no = await api(page, 'course', 'descend');
      ok(`[${id}] at rest it cannot be asked down, and says why`, no.ok === false && /at rest/.test(no.why || ''), no);
      const y0 = s.bird.y;
      const lift = await api(page, 'course', 'climb');
      const up1 = await watch(page, 30, (q) => !q.bird.course);
      s = up1.last;
      ok(`[${id}] asked to climb at rest it lifts off by its own launch and climbs until the course ends by itself`, lift.ok && s.bird.mode === 'air' && s.bird.y > y0 + (id === 'butterfly' ? 3 : 8) && s.animals.ended && ['time', 'spent'].includes(s.animals.ended.why), { gainedM: r2(s.bird.y - y0), heldS: r1(up1.seconds), ended: s.animals.ended, strengthLeft: s.bird.reserve });
      notes[`${id}:liftOff`] = { gainedM: r2(s.bird.y - y0), heldS: r1(up1.seconds), ended: s.animals.ended, rows: up1.rows.filter((_, i) => i % 5 === 0) };
      await shot(page, `${id}-after-the-climb`);
      // ---- the same seconds with nothing held, then a climb, from flight
      const free = await watch(page, 5);
      const a2 = await api(page, 'course', 'climb', { seconds: 5 });
      const up2 = await watch(page, 5.2, (q) => !q.bird.course);
      ok(`[${id}] in flight: five seconds left alone it ${rate(free) < 0 ? 'sinks' : 'rises'} ${Math.abs(rate(free))} m/s; five seconds asked to climb it climbs, and the course ends when its five seconds are out`, a2.ok && rate(up2) > rate(free) + (id === 'butterfly' ? 0.8 : 1.5) && up2.last.animals.ended && up2.last.animals.ended.why === 'time', { leftAloneMs: rate(free), climbMs: rate(up2), ended: up2.last.animals.ended });
      // ---- its path: a turn key still turns it while it climbs
      const a3 = await api(page, 'course', 'climb', { seconds: 6 });
      const psi0 = (await read(page)).bird.psi;
      await down(page, 'KeyA'); const turn = await watch(page, 2.5); await up(page, 'KeyA');
      s = turn.last;
      ok(`[${id}] its path stays the player's: a turn key held through the climb turns it, and the climb is still held`, a3.ok && Math.abs(wrap(s.bird.psi - psi0)) > (id === 'butterfly' ? 1.0 : 0.25) && s.bird.course && s.bird.course.kind === 'climb' && rate(turn) > 0, { turnedDeg: Math.round(wrap(s.bird.psi - psi0) * 57.3), climbMs: rate(turn) });
      // ---- release
      await api(page, 'release');
      s = await read(page);
      const after = await watch(page, 2);
      ok(`[${id}] release() lets go at once: nothing is held, it says "released", and the next seconds are the animal's own flight`, s.animals.course === null && s.animals.ended.why === 'released' && !after.rows.some((r) => r[8]), { ended: s.animals.ended, thenMs: rate(after) });
      // ---- the player takes it back with a nose key
      await api(page, 'course', 'climb');
      await page.waitForTimeout(800);
      await down(page, 'KeyS'); await page.waitForTimeout(250); s = await read(page); await up(page, 'KeyS');
      ok(`[${id}] the player's own nose key takes it back`, s.animals.course === null && s.animals.ended.why === 'player', s.animals.ended);
      // ---- descend
      const yD = (await read(page)).bird.y, pre = await watch(page, 3);
      const d1 = await api(page, 'course', 'descend');
      const dn = await watch(page, id === 'butterfly' ? 16 : 32, (q) => !q.bird.course);
      s = dn.last;
      const lowest = Math.min(...dn.rows.map((r) => r[2])), arrived = dn.rows.findIndex((r) => r[2] < (id === 'butterfly' ? 2.2 : 8.2));
      const fall = arrived > 2 ? r2((dn.rows[arrived][1] - dn.rows[0][1]) / Math.max(dn.rows[arrived][0] - dn.rows[0][0], 0.1)) : rate(dn);
      const low = dn.rows.filter((r) => r[8] === 'descend' && r[2] < 3).length / 10;
      // (the monarch's stoop is 3.8 m/s through its air; over a sunny headland the air rises two to three, so what is
      // seen from the ground is one to two: the first page run read 1.81 against 1.08 left alone in air rising up to 3.1)
      ok(`[${id}] asked down it comes down faster than left alone (${rate(pre)} m/s before), ${id === 'butterfly' ? 'and then stays low to the end of its time (a skim: seconds spent under three metres)' : 'and lets go eight metres over the surface'}`, d1.ok && fall < Math.min(rate(pre), 0) - (id === 'butterfly' ? 0.5 : 0.8) && s.animals.ended && (id === 'butterfly' ? ['time', 'landed'].includes(s.animals.ended.why) && low > 2 : s.animals.ended.why === 'reached' && lowest > 3), { fromM: r1(yD), downMs: fall, lowestOverSurfaceM: r2(lowest), secondsUnder3m: r1(low), ended: s.animals.ended, heldS: r1(dn.seconds) });
      notes[`${id}:descend`] = { downMs: fall, lowestM: r2(lowest), ended: s.animals.ended, rows: dn.rows.filter((_, i) => i % 5 === 0) };
      await shot(page, `${id}-after-the-descent`);
      // ---- a card that holds the bay holds the animal, and the course is let go
      if ((await read(page)).bird.mode !== 'air') { await api(page, 'course', 'climb', { seconds: 4 }); await watch(page, 6, (q) => !q.bird.course); }
      await api(page, 'course', 'climb');
      await page.waitForTimeout(700);
      const b0 = (await read(page)).bird;
      await page.evaluate(() => window.__ARCADE.kernel.hud.card.show({ kind: 'bird-stage-held', pauses: true, plain: { kicker: 'test', title: 'Held', sub: 'a card that holds the bay (05 bird-stage)' } }));
      await page.waitForTimeout(300); const h1 = (await read(page)); await page.waitForTimeout(1500); const h2 = (await read(page));
      const refused = await api(page, 'course', 'climb');
      await shot(page, `${id}-held-under-a-card`);
      ok(`[${id}] a card that holds the bay holds the animal where it is, and what was held for the player is let go ("paused"); asked again under the card, it is refused`, h2.bird.held === true && Math.hypot(h2.bird.x - h1.bird.x, h2.bird.y - h1.bird.y, h2.bird.z - h1.bird.z) < 0.02 && h2.animals.course === null && h2.animals.ended.why === 'paused' && refused.ok === false, { movedM: r2(Math.hypot(h2.bird.x - h1.bird.x, h2.bird.y - h1.bird.y, h2.bird.z - h1.bird.z)), ended: h2.animals.ended, refused });
      await page.evaluate(() => window.__ARCADE.kernel.hud.card.close());
      await page.waitForTimeout(600); const g1 = (await read(page)); await page.waitForTimeout(900); const g2 = (await read(page));
      ok(`[${id}] the card closed, it flies on from there with the speed it had, nothing held`, g2.bird.held === false && g2.bird.mode === 'air' && Math.hypot(g2.bird.x - g1.bird.x, g2.bird.z - g1.bird.z) > 0.5 && Math.abs(g1.bird.airspeed - b0.airspeed) < Math.max(2.5, 0.35 * b0.airspeed) && g2.animals.course === null, { before: b0.airspeed, after: g1.bird.airspeed, movedIn0_9sM: r2(Math.hypot(g2.bird.x - g1.bird.x, g2.bird.z - g1.bird.z)) });
      // ---- a tired Pteranodon (staged: its strength is set to a fifth)
      if (id === 'pteranodon') {
        const kept = await page.evaluate(() => { const c = window.__BIRD.animals.find((a) => a.id === 'pteranodon'); const k = c.s.reserve; c.s.reserve = 0.2; return k; });
        const tired = await api(page, 'course', 'climb');
        await page.evaluate((k) => { const c = window.__BIRD.animals.find((a) => a.id === 'pteranodon'); c.s.reserve = k; }, kept);
        ok('[pteranodon] (staged: its strength set to a fifth) too tired, it is refused a climb and says why; nothing is held', tired.ok === false && /strength/.test(tired.why || ''), tired);
      }
      // ---- another body: the animal is left with a climb in hand
      await api(page, 'course', 'climb');
      await page.waitForTimeout(500);
      await tap(page, 'Backspace');
      await page.waitForTimeout(900);
      s = await read(page);
      const left = await page.evaluate((id) => { const c = window.__BIRD.animals.find((a) => a.id === id); return { aboard: c.aboard, course: c.course ? c.course.kind : null, ended: c.courseEnded, mode: c.mode }; }, id);
      ok(`[${id}] left with a climb in hand (Backspace), the climb is let go ("left"), the animal is home at rest, and nothing is held for a player who is no longer it`, s.mode !== 'arcade' && s.animals === null && left.course === null && left.ended && left.ended.why === 'left' && !left.aboard, { mode: s.mode, animal: left });
      const other = id === 'pteranodon' ? 'butterfly' : 'pteranodon';
      await page.evaluate((o) => window.__ARCADE.fleet.board(o), other);
      await page.waitForTimeout(900); s = await read(page);
      ok(`[${id}] and the other animal, taken next, has nothing held and is at rest`, s.mode === 'arcade' && s.animals && s.animals.craft === other && s.animals.course === null && s.animals.ended === null && s.animals.flying === false, s.animals);
      const T = await traceTake(page);
      writeFileSync(`${out}/trace-course-${id}${fileTag()}.json`, JSON.stringify(T));
      notes[`${id}:courseEvents`] = events.filter((e) => e.type === 'bird:course').map((e) => `${e.kind} ${e.on ? 'on' : 'off: ' + e.why}`);
      events.length = 0;
      await stopFilm();
      await page.close();
    }
  }

  // ============================================================================================ wall (F032)
  if (plan === 'wall') {
    const page = await boot('animal=butterfly');
    await startFilm(page, 'wall');
    const W = await page.evaluate(() => { const B = window.__BIRD, L = B.lighthouse(), c = B.animals.find((a) => a.id === 'butterfly'); return { house: B.house ? B.house(0) : null, top: L ? L.y + 8.5 * (L.s || 1) : null, home: c.home, hasMouse: !!B.mouse }; });
    if (!W.house) throw new Error('this build has no keeper\'s house');
    const ground = (x, z) => page.evaluate(([x, z]) => window.__app.terrainData.heightAt(x, z), [x, z]);
    // the wall of the house that faces away from the tower: its middle, and a place eight metres out from it
    const hc = { x: W.house.reduce((a, q) => a + q.x, 0) / 4, z: W.house.reduce((a, q) => a + q.z, 0) / 4 };
    const sides = W.house.map((p, i) => { const q = W.house[(i + 1) % 4], mx = (p.x + q.x) / 2, mz = (p.z + q.z) / 2; return { mx, mz, far: Math.hypot(mx - W.home.x, mz - W.home.z), nx: (mx - hc.x), nz: (mz - hc.z) }; }).sort((a, b) => b.far - a.far);
    const S = sides[0], n = Math.hypot(S.nx, S.nz), A = { x: S.mx + (S.nx / n) * 9, z: S.mz + (S.nz / n) * 9 };
    const gA = await ground(A.x, A.z), gW = await ground(S.mx, S.mz);
    notes.wall = { middle: { x: r1(S.mx), z: r1(S.mz) }, from: { x: r1(A.x), z: r1(A.z) }, groundThere: r1(gW), roofTop: r1(W.top) };
    await traceStart(page);
    await tap(page, 'Space');
    await page.waitForTimeout(1200);
    const K = 0.0022;
    const lay = async (b, yaw, pitch, f = 0.5) => { const a = b.aim || { yaw: b.psi, pitch: 0 }; await mouse(page, Math.max(-400, Math.min(400, (-wrap(yaw - a.yaw) * f) / K)), Math.max(-300, Math.min(300, (-(pitch - a.pitch) * f) / K)), true); };
    // to the place eight metres out from the wall, a couple of metres up
    let s = await read(page), t0 = Date.now();
    while ((Date.now() - t0) / 1000 < 70) {
      s = await read(page); const b = s.bird; if (b.mode !== 'air') { await tap(page, 'Space'); await page.waitForTimeout(400); continue; }
      const d = Math.hypot(A.x - b.x, A.z - b.z), dy = (gA + 2.2) - b.y;
      if (d < 2.5 && Math.abs(dy) < 2) break;
      await lay(b, Math.atan2(A.x - b.x, A.z - b.z), d > 6 ? Math.max(-1.0, Math.min(0.5, dy * 0.3)) : Math.atan2(dy, Math.max(d, 1.2)));
      await page.waitForTimeout(100);
    }
    ok('by Mouse Aim it is brought to a place nine metres out from the keeper\'s wall, two metres up (how it got there is not what is tested)', Math.hypot(A.x - s.bird.x, A.z - s.bird.z) < 4, { metresOff: r1(Math.hypot(A.x - s.bird.x, A.z - s.bird.z)), agl: s.bird.agl });
    await shot(page, 'before-the-wall');
    // the aim on the middle of the wall, a little above level, and held there
    const aimDeg = Number(popt('aim', '5')), tW = Date.now(), rows = [];
    let over = null;
    while ((Date.now() - tW) / 1000 < 30) {
      s = await read(page); const b = s.bird;
      if (b.mode !== 'air') { await tap(page, 'Space'); await page.waitForTimeout(300); continue; }
      rows.push([r2((Date.now() - tW) / 1000), r2(b.pitch), r2(b.y), r2(b.agl), r2(b.groundspeed), r1(Math.hypot(S.mx - b.x, S.mz - b.z))]);
      // (over it: past the wall's line, on the house's side)
      const pastWall = (b.x - S.mx) * (S.nx / n) + (b.z - S.mz) * (S.nz / n) < -1.0;
      if (pastWall && over === null) { over = r1((Date.now() - tW) / 1000); await shot(page, 'over-the-wall'); break; }
      await lay(b, Math.atan2(hc.x - b.x, hc.z - b.z), aimDeg * Math.PI / 180);
      await page.waitForTimeout(100);
      if (rows.length === 60) await shot(page, 'at-the-wall');
    }
    await mouse(page, 0, 0, false);
    const T = await traceTake(page);
    writeFileSync(`${out}/trace-wall${fileTag()}.json`, JSON.stringify(T));
    // from the trace: while it was within three metres of the wall and making under 1.5 m/s over the ground, how its nose went
    const C = Object.fromEntries(T.columns.map((c, i) => [c, i])), AIR = T.modes.indexOf('air');
    const near = T.rows.filter((r) => r[C.mode] === AIR && Math.hypot(S.mx - r[C.x], S.mz - r[C.z]) < 4 && Math.hypot(r[C.vx], r[C.vz]) < 1.5);
    let swings = 0, way = 0, lo = 9, hi = -9;
    for (const r of near) { const th = r[C.theta]; lo = Math.min(lo, th); hi = Math.max(hi, th); const side = th > 0.35 ? 1 : th < -0.35 ? -1 : 0; if (side && way && side !== way) swings++; if (side) way = side; }
    const slowS = r1(near.reduce((a, r) => a + r[C.dt], 0));
    notes.atTheWall = { aimDeg, slowSeconds: slowS, noseDeg: near.length ? [Math.round(lo * 57.3), Math.round(hi * 57.3)] : null, swings20Deg: swings, overAfterS: over };
    say(`held against the wall (within 4 m of it, under 1.5 m/s over the ground) for ${slowS} s with the aim ${aimDeg} degrees up`, notes.atTheWall);
    ok('held against the wall its nose does not swing: never twenty degrees down and then twenty up', swings === 0, { swings, noseDeg: notes.atTheWall.noseDeg, slowSeconds: slowS });
    ok('and it is not held there: it rises along the wall and is over it within thirty seconds', over !== null, { overAfterS: over });
    await stopFilm();
    await page.close();
  }

  // ============================================================================================ settle (F032)
  // (`round`, F038: the butterfly's event "Flower to flower" begun by ?birdEvent=flower-round and flown by the same
  // pilot as `settle`: rail, a flower, rail, again and again until the event ends; the second time to a flower of
  // another plant, the third time back to the first one (a flower sat on twice is counted once), then another)
  if (plan === 'settle' || plan === 'guide' || plan === 'round') {
    const knows = plan === 'guide' ? 'guide' : 'route';
    const page = await boot(plan === 'round' ? 'animal=butterfly&birdEvent=flower-round' : 'animal=butterfly');
    const evStart = events.length, visited = new Set(), sat = new Set(), numbers = []; let sittings = 0, wasOnFlower = false, lastNum = null;
    await startFilm(page, plan);
    const world = await page.evaluate(() => {
      const B = window.__BIRD, A = window.__ARCADE, c = B.animals.find((a) => a.id === 'butterfly'), L = B.lighthouse ? B.lighthouse() : null;
      return { lighthouse: L, home: c.home, rail: (c.perches.extras || []).map((p) => ({ x: p.x, y: p.y, z: p.z, psi: p.psi, k: p.plantIndex })), perches: c.perches.all.map((p) => ({ x: p.x, y: p.y, z: p.z, plant: p.plant, plantIndex: p.plantIndex })), wind: { x: A.fleet.ctx.wind.x, z: A.fleet.ctx.wind.z }, house: B.house && L ? { corners: B.house(0), top: L.y + 8.5 * (L.s || 1) } : null, bay: A.state(['bay']).bay || null };
    });
    for (let i = 0; i < 16 && world.perches.length < 20; i++) { await page.waitForTimeout(500); world.perches = await page.evaluate(() => window.__BIRD.animals.find((a) => a.id === 'butterfly').perches.all.map((p) => ({ x: p.x, y: p.y, z: p.z, plant: p.plant, plantIndex: p.plantIndex }))); }
    if (!world.lighthouse || !world.rail.length) throw new Error('this build has no lighthouse with a rail');
    const AX = { x: world.rail.reduce((a, p) => a + p.x, 0) / world.rail.length, z: world.rail.reduce((a, p) => a + p.z, 0) / world.rail.length };
    const G = { x0: Math.floor(AX.x) - 90, z0: Math.floor(AX.z) - 90, n: 181 };
    G.h = await page.evaluate(([x0, z0, n]) => { const t = window.__app.terrainData, a = []; for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) a.push(Math.round(t.heightAt(x0 + i, z0 + j) * 100) / 100); return a; }, [G.x0, G.z0, G.n]);
    const ground = (x, z) => { const fx = Math.max(0, Math.min(G.n - 1.001, x - G.x0)), fz = Math.max(0, Math.min(G.n - 1.001, z - G.z0)), i = Math.floor(fx), j = Math.floor(fz), u = fx - i, v = fz - j, at = (a, b) => G.h[b * G.n + a]; return at(i, j) * (1 - u) * (1 - v) + at(i + 1, j) * u * (1 - v) + at(i, j + 1) * (1 - u) * v + at(i + 1, j + 1) * u * v; };
    notes.day = world.bay; notes.wind10m = r1(Math.hypot(world.wind.x, world.wind.z));
    console.log(`   day ${JSON.stringify(world.bay && { mood: world.bay.mood, hour: world.bay.hour, wind: world.bay.wind })} · wind ${notes.wind10m} m/s · ${world.perches.length} perches`);
    /** what the pilot has: for 'guide' ONLY the line and the mark the page is showing (and the picture) */
    const seenOf = (s) => {
      const b = s.bird, fl = s.craft && s.craft.flower, sheltered = b.shelter > 0.3, line = s.prompt && s.prompt.text ? s.prompt.text : null;
      const o = { x: b.x, y: b.y, z: b.z, psi: b.psi, vx: b.vx, vz: b.vz, vy: b.vy, agl: b.agl, airspeed: b.mode === 'air' ? b.airspeed : 0, mode: b.mode, on: b.on, aim: b.aim || null, breeze: b.wind, sheltered, strong: !sheltered && b.wind > 4.6, reach: b.mode === 'air' && fl && fl.aim ? (/rail/.test(fl.plant || '') ? 'rail' : 'flower') : null };
      if (knows === 'guide') { o.hint = line; o.mark = s.mark; o.strong = !!line && /stronger than you/.test(line); o.reach = line && /to settle on the rail/.test(line) ? 'rail' : line && /to settle on the (heliconia|bird of paradise)/.test(line) ? 'flower' : null; o.breeze = NaN; o.sheltered = false; }
      return o;
    };
    await traceStart(page);
    const lines = new Map(), marksSeen = new Map(), cycles = [];
    const rounds = plan === 'guide' ? 1 : plan === 'round' ? 5 : 2;
    for (let c = 0; c < rounds; c++) {
      if (plan === 'round' && events.slice(evStart).some((e) => e.type === 'event:end')) break;
      // (the flower round: a flower of a plant not yet sat on, but the third time any flower, which is the first one again)
      const flowersNow = plan === 'round' && c !== 2 ? world.perches.filter((p) => !visited.has(p.plantIndex)) : world.perches;
      const player = bayPlayer({ home: world.home, rail: world.rail, axis: AX, flowers: flowersNow, wind: world.wind, ground, house: world.house }, { mouse: false, flower: 'nearest', knows });
      let shotOnFlower = false;
      const tC = Date.now(); let st = await read(page), turnOff = 0, noseOff = 0, turnKey = null, noseKey = null, abortTried = null, landings = [], takeoffs = [], lookN = 0;
      const ev0 = events.length;
      for (;;) {
        st = await read(page); const t = (Date.now() - tC) / 1000;
        if (!st.bird) break;
        if (st.prompt && st.prompt.text && st.bird.mode === 'air') lines.set(st.prompt.text.replace(/[\d.]+ m\b/g, 'N m'), (lines.get(st.prompt.text.replace(/[\d.]+ m\b/g, 'N m')) || 0) + 1);
        if (st.mark) marksSeen.set(st.mark.label, (marksSeen.get(st.mark.label) || 0) + 1);
        if (plan === 'round') {
          const onFlower = st.bird.mode === 'perched' && st.bird.on === 'flower', E = st.birdEvent;
          if (onFlower && !wasOnFlower) { sittings++; sat.add(`${Math.round(st.bird.x * 5)}:${Math.round(st.bird.z * 5)}`); }
          wasOnFlower = onFlower;
          if (E && E.number !== lastNum) { lastNum = E.number; numbers.push([r1(t), c + 1, E.number]); }
          if (onFlower && !shotOnFlower) { shotOnFlower = true; await shot(page, `round-${c + 1}-on-the-flower`); }
        }
        // ---- (second round only) a settling on the flower is taken back once by a new beat
        if (plan === 'settle' && c === 1 && !abortTried && st.bird.mode === 'landing' && !landings.some((e) => e.on === 'flower')) {
          await upAll(page); await page.waitForTimeout(60); await tap(page, 'Space', 90); await page.waitForTimeout(350);
          const a = await read(page);
          abortTried = { at: r1(t), then: a.bird.mode, landEvents: events.slice(ev0).filter((e) => e.type === 'bird:land').length };
          continue;
        }
        const look = player.step(seenOf(st), t);
        lookN++;
        const want = new Set(look.keys);
        if (look.turn) { want.add(look.turn.key); turnKey = look.turn.key; turnOff = t + look.turn.for; } else turnKey = null;
        if (look.nose) { want.add(look.nose.key); noseKey = look.nose.key; noseOff = t + look.nose.for; } else noseKey = null;
        for (const k of [...held]) if (!want.has(k)) await up(page, k);
        for (const k of want) await down(page, k);
        // (a tap: the key is let go when the player said, between looks)
        const until = Math.min(turnKey ? turnOff : 9e9, noseKey ? noseOff : 9e9);
        if (until - t < 0.19 && until > t) { await page.waitForTimeout(Math.max(10, (until - t) * 1000)); if (turnKey && turnOff <= until + 1e-6) await up(page, turnKey); if (noseKey && noseOff <= until + 1e-6) await up(page, noseKey); await page.waitForTimeout(Math.max(10, 190 - (until - t) * 1000)); }
        else await page.waitForTimeout(190);
        if (look.done || t > 330) { cycles.push({ round: c + 1, ok: !look.fail && look.done, fail: look.fail || (look.done ? '' : 'time ran out in ' + look.phase), marks: player.marks, rounds: player.rounds, strays: player.strays, abort: abortTried }); break; }
      }
      await upAll(page);
      const evs = events.slice(ev0);
      cycles.at(-1).landings = evs.filter((e) => e.type === 'bird:land').map((e) => `${e.on}${e.plant ? ' (' + e.plant + ')' : ''}`);
      cycles.at(-1).takeoffs = evs.filter((e) => e.type === 'bird:takeoff').map((e) => e.from);
      if (plan === 'round' && player.F && player.F.plantIndex !== undefined) visited.add(player.F.plantIndex);
      await shot(page, `round-${c + 1}-home`);
      await page.waitForTimeout(1500);
    }
    const T = await traceTake(page);
    writeFileSync(`${out}/trace-${plan}${fileTag()}.json`, JSON.stringify(T));
    notes.cycles = cycles.map((c) => ({ ...c, toFlowerS: c.marks.landed ? r1(c.marks.landed.t - c.marks.lift) : null, homeS: c.marks.home && c.marks.lift2 !== undefined ? r1(c.marks.home.t - c.marks.lift2) : null }));
    notes.linesSaid = [...lines.entries()].map(([text, looks]) => ({ text, looks })); notes.marksShown = [...marksSeen.entries()].map(([label, looks]) => ({ label, looks }));
    if (plan === 'settle') {
      ok('twice running, by keys: off the rail, onto a flower, off it, home onto the rail (two landings and two relaunches in each round)', cycles.length === 2 && cycles.every((c) => c.ok && c.landings.some((l) => /^flower/.test(l)) && c.landings.some((l) => /^lighthouse/.test(l)) && c.takeoffs.includes('lighthouse') && c.takeoffs.includes('flower')), notes.cycles.map((c) => ({ round: c.round, ok: c.ok, fail: c.fail, toFlowerS: c.toFlowerS, homeS: c.homeS, landings: c.landings, takeoffs: c.takeoffs })));
      const ab = cycles[1] && cycles[1].abort;
      ok('in the second round a settling on the flower, begun, is taken back by a new beat: it is flying again a third of a second later, no landing was published, and it settles on a flower afterwards all the same', !!ab && ab.then === 'air' && ab.landEvents === 0 && cycles[1].landings.some((l) => /^flower/.test(l)), ab);
    } else if (plan === 'round') {
      // the event ends by itself (80 s): wait for it if the last round was over first
      for (let i = 0; i < 240 && !events.slice(evStart).some((e) => e.type === 'event:end'); i++) { await page.waitForTimeout(500); await read(page); }
      const evs = events.slice(evStart), begun = evs.find((e) => e.type === 'event:accept') || null, ended = evs.find((e) => e.type === 'event:end') || null;
      await page.waitForTimeout(1200); await shot(page, 'event-flower-round-ended');
      await page.waitForTimeout(6500);
      const quiet = await read(page);
      notes.round = { begun, ended, numbers, sittings, differentFlowers: sat.size, plantsFlownAt: [...visited], ticks: evs.filter((e) => e.type === 'event:tick').length, landings: evs.filter((e) => e.type === 'bird:land').map((e) => `${e.on}${e.plant ? ' (' + e.plant + ')' : ''}`), rounds: notes.cycles.map((c) => ({ round: c.round, ok: c.ok, fail: c.fail, toFlowerS: c.toFlowerS, homeS: c.homeS })), after: { number: quiet.number, birdEvent: quiet.birdEvent, mode: quiet.bird && quiet.bird.mode } };
      ok('(05\'s own runner, ?birdEvent=flower-round) the flower round begins once the monarch is flying among the flowers', !!begun, begun);
      ok('flown rail, flower, rail by keys while it runs, it settles on flowers: at least two different ones', sat.size >= 2 && sittings >= 2, { sittings, differentFlowers: sat.size, rounds: notes.round.rounds });
      ok('its one number is the count of DIFFERENT flowers settled on, each once (a flower sat on twice is counted once), ticked on the bus', !!ended && ended.number === sat.size && numbers.length >= 2 && notes.round.ticks > 3, { counted: ended && ended.number, differentFlowers: sat.size, sittings, numbers });
      ok('it ends by itself with a mark, and six seconds later nothing of it is on the screen: free flight or rest, nothing asked', !!ended && typeof ended.mark === 'number' && !(quiet.number && Object.keys(quiet.number).length) && quiet.bird && quiet.mode === 'arcade', { ended, after: notes.round.after });
    } else {
      const c = cycles[0], breezy = notes.wind10m > 4.6;
      ok(`a pilot with only the keys, the picture, the line the page shows (hud.prompt) and the mark it shows (the kernel's fleet:home label) reaches a flower and settles, and is home on the rail${breezy ? ' on this breezy day' : ''}`, !!c && c.ok && c.landings.some((l) => /^flower/.test(l)) && c.landings.some((l) => /^lighthouse/.test(l)), notes.cycles[0]);
      ok('  what the page said while it flew: how to settle when something was within reach', notes.linesSaid.some((l) => /to settle on/.test(l.text)), notes.linesSaid);
      if (breezy) {
        ok('  and, in the breeze: where the wind was from and to fly low or get behind something', notes.linesSaid.some((l) => /stronger than you/.test(l.text) && /Wind from|Headwind/.test(l.text)), notes.linesSaid.filter((l) => /stronger/.test(l.text)));
        ok('  the page marked the sheltered side, and then the rail', notes.marksShown.some((m) => m.label === 'Sheltered side') && notes.marksShown.some((m) => m.label === 'Rail'), notes.marksShown);
        ok('  home within a minute of leaving the flower', notes.cycles[0].homeS !== null && notes.cycles[0].homeS < 60, notes.cycles[0].homeS);
      } else ok('  in the calm nothing was said of the wind and nothing was marked near home', !notes.linesSaid.some((l) => /stronger/.test(l.text)) && !notes.marksShown.some((m) => m.label !== 'Lighthouse'), { lines: notes.linesSaid, marks: notes.marksShown });
    }
    await stopFilm();
    await page.close();
  }

  // ============================================================================================ landing (F035)
  if (plan === 'landing') {
    const cases = popt('case', 'flare+nose,flare,nothing,goaround').split(',');
    for (const kase of cases) {
      const probe = await boot('animal=pteranodon');
      const S0 = await seaStart(probe, 25, 12);
      await probe.close();
      const page = await boot(`animal=pteranodon&birdAt=${S0.at}`);
      await startFilm(page, `landing-${kase.replace('+', '-')}`);
      await traceStart(page);
      let s = await read(page);
      const said = [], rows = []; let land = null, went = false, lowest = 99, t0 = Date.now();
      ok(`[${kase}] (staged start: ?birdAt, 25 m over open sea at 12 m/s, ${S0.seaAheadM} m of sea ahead) it is in the air`, s.bird && s.bird.mode === 'air' && s.bird.agl > 15, { agl: s.bird && s.bird.agl, at: S0.at });
      while ((Date.now() - t0) / 1000 < 60) {
        s = await read(page); const b = s.bird, t = (Date.now() - t0) / 1000;
        const line = s.prompt && s.prompt.text ? s.prompt.text : null;
        if (line && said.at(-1)?.text !== line) said.push({ t: r1(t), agl: r1(b.agl), text: line });
        rows.push([r2(t), r2(b.agl), r2(b.airspeed), r2(b.groundspeed), r2(b.climb), r2(b.camber ?? 0), r2(b.reserve)]);
        lowest = Math.min(lowest, b.agl);
        const ev = events.find((e) => e.type === 'bird:land'); if (ev) { land = ev; break; }
        if (b.mode !== 'air') break;
        if (kase === 'flare+nose') { if (b.agl < 10) await down(page, 'ShiftLeft'); if (b.agl < 3) await down(page, 'KeyW'); }
        else if (kase === 'flare') { if (b.agl < 10) await down(page, 'ShiftLeft'); }
        else if (kase === 'goaround') {
          if (!went && b.agl < 10) await down(page, 'ShiftLeft');
          if (!went && b.agl < 3) { went = true; await up(page, 'ShiftLeft'); await down(page, 'Space'); await shot(page, 'goaround-begins'); }
          if (went && t > 0 && b.agl > 20) break;
        }
        if (b.agl < 4 && !rows.shot) { rows.shot = true; await shot(page, `${kase.replace('+', '-')}-at-4-m`); }
        await page.waitForTimeout(80);
      }
      await upAll(page);
      await page.waitForTimeout(700); await shot(page, `${kase.replace('+', '-')}-after`);
      // (a tumble is published a moment after the animal is no longer 'air': read once more before judging)
      if (!land) { s = await read(page); land = events.find((e) => e.type === 'bird:land') ?? null; }
      const after = s.bird ? { mode: s.bird.mode, agl: s.bird.agl, reserve: s.bird.reserve } : null;
      const T = await traceTake(page);
      writeFileSync(`${out}/trace-landing-${kase.replace('+', '-')}${fileTag()}.json`, JSON.stringify(T));
      notes[`landing:${kase}`] = { land, after, said, lowestM: r2(lowest), rows: rows.filter((_, i) => i % 6 === 0) };
      // (offline 8.9 m/s; in a page at 20 to 30 frames a second the keys go down a frame or two later: 10.2 m/s was flown. The limit of a landing on its feet is 11.46)
      if (kase === 'flare+nose') ok('[flare+nose] the flare from ten metres with the nose raised over the last three: it comes down on its feet, under the 11.46 m/s a landing on its feet allows', !!land && land.clean === true && land.speed < 11.46, land);
      if (kase === 'flare') ok('[flare] the flare alone from ten metres: down, at about eleven metres a second (inside what a clean landing allows by a hair, or just outside it)', !!land && land.speed > 10 && land.speed < 12.5, land);
      if (kase === 'nothing') ok('[nothing] left to glide onto the surface with nothing asked: a tumble at its gliding speed (an ordinary miss), and nothing is lost', !!land && land.clean === false && land.speed > 11.3, land);
      if (kase === 'goaround') ok('[goaround] flaring, a beat from three metres goes round again: it never touches, and is twenty metres up again', !land && lowest > 0.5 && s.bird.agl > 20, { lowestM: r2(lowest), nowM: s.bird.agl, strengthLeft: s.bird.reserve });
      if (kase !== 'nothing') ok(`[${kase}] on the way down it was told how to flare`, said.some((x) => /to flare for landing/.test(x.text)), said);
      if (kase === 'flare+nose') ok('[flare+nose] and, flaring, that it would land on its feet', said.some((x) => /it will land on its feet/.test(x.text)), said.map((x) => x.text));
      if (kase === 'flare') ok('[flare] and, flaring with the nose left where it was, to raise the nose (either line: "Flaring: hold W to slow it", or "Too fast to land on its feet: hold W, or Space to go round again")', said.some((x) => /to slow it|Too fast to land on its feet: hold/.test(x.text)), said.map((x) => x.text));
      events.length = 0;
      await stopFilm();
      await page.close();
    }
  }

  // ============================================================================================ posture (H16)
  if (plan === 'posture') {
    const probe = await boot('animal=pteranodon');
    const S0 = await seaStart(probe, 160, 12);
    await probe.close();
    const page = await boot(`animal=pteranodon&birdAt=${S0.at}`);
    const flight = () => page.evaluate(() => { const c = window.__BIRD.animals.find((a) => a.id === 'pteranodon'), s = c.s; return { airspeed: s.airspeed, sink: s.sink, climb: s.climb, drag: s.drag, lift: s.lift, open: s.open, y: s.y, weight: c.species.massKg * 9.81, air: Math.hypot(c.airNow.x, c.airNow.z), up: c.airNow.y }; });
    const leg = async (name, seconds, key) => {
      if (key) await down(page, key);
      await page.waitForTimeout(6000);
      const a = []; const t0 = Date.now();
      while ((Date.now() - t0) / 1000 < seconds - 6) { a.push(await flight()); await page.waitForTimeout(150); }
      if (key) await up(page, key);
      const m = (f) => r2(a.reduce((t, x) => t + f(x), 0) / a.length);
      const o = { airspeed: m((x) => x.airspeed), sinkThroughItsAir: m((x) => x.sink), dragN: m((x) => x.drag), liftN: m((x) => x.lift), weightN: r2(a[0].weight), wingOpen: m((x) => x.open), windAtIt: m((x) => x.air) };
      notes[`posture:${name}`] = o; say(name, o); return o;
    };
    const spread = await leg('wings spread, nothing asked', 16, null);
    await shot(page, 'spread');
    const swept = await leg('wings swept back (Q held)', 16, 'KeyQ');
    await shot(page, 'swept');
    const again = await leg('wings spread again', 14, null);
    ok('(staged start: ?birdAt, 160 m over the sea) the player\'s tuck changes the wing it flies on: Q held, the wing is swept right back, and spread again when it is let go', spread.wingOpen > 0.97 && swept.wingOpen < 0.05 && again.wingOpen > 0.97, { spread: spread.wingOpen, swept: swept.wingOpen, again: again.wingOpen });
    ok('swept, it settles two to four metres a second faster through its air and sinks faster; spread again, it is back to its glide', swept.airspeed > spread.airspeed + 2 && swept.airspeed < spread.airspeed + 4.5 && swept.sinkThroughItsAir > spread.sinkThroughItsAir + 0.4 && Math.abs(again.airspeed - spread.airspeed) < 0.8, { spread: [spread.airspeed, spread.sinkThroughItsAir], swept: [swept.airspeed, swept.sinkThroughItsAir], again: [again.airspeed, again.sinkThroughItsAir] });
    ok('the drag is the swept wing\'s own (more of it at that speed than the spread wing has at its own), and in both the lift only carries its weight: no speed is given for the posture', swept.dragN > spread.dragN + 3 && Math.abs(spread.liftN - spread.weightN) < 0.06 * spread.weightN && Math.abs(swept.liftN - swept.weightN) < 0.06 * swept.weightN, { dragSpreadN: spread.dragN, dragSweptN: swept.dragN, liftSpreadN: spread.liftN, liftSweptN: swept.liftN, weightN: spread.weightN });
    await page.close();
  }

  // ============================================================================================ menu (F026, F027)
  if (plan === 'menu' || plan === 'astra' || plan === 'edge') {
    const F = (page) => page.frameLocator('.ba-astra iframe');
    const bootAstra = async (query) => {
      const page = await boot(query, { today: true });
      await page.waitForFunction('!!window.__GLASS && window.__GLASS.mode === "astra" && !!window.__GLASS.astra && window.__GLASS.astra.isShown', null, { timeout: 90000 });
      if (process.env.FLY_MIRROR) await page.evaluate(() => { const m = document.querySelector('#fly-mirror'); if (m && window.__GLASS.astra.remount) window.__GLASS.astra.remount(m); }).catch(() => null);
      await page.waitForTimeout(1500);
      return page;
    };
    const roster = async (page) => {
      await F(page).getByRole('button', { name: /^Choose your character/ }).click(); await page.waitForTimeout(500);
      const names = (await F(page).locator('.audience-option').allInnerTexts()).map((x) => x.trim().split('\n')[0]).filter((x) => x && x !== 'Browse all');
      await page.keyboard.press('Escape'); await page.waitForTimeout(300);
      return names;
    };
    const choose = async (page, who) => { await F(page).getByRole('button', { name: /^Choose your character/ }).click(); await page.waitForTimeout(400); await F(page).locator('.audience-option', { hasText: who }).first().click(); await page.waitForTimeout(700); };
    const launchPlan = async (page) => { await F(page).locator('section.daily .row.launch button', { hasText: /^(Row|Fly|Swim)$/ }).first().click(); await page.waitForTimeout(3500); };
    const astraSaid = (page) => page.evaluate(() => { const G = window.__GLASS, s = G.astra.api.read(), A = window.__ARCADE.state(['ui']); return { who: G.providers.who().id, page: A.ui && A.ui.astra ? A.ui.astra.page : null, altitude: s.session.altitude, course: s.session.course, landed: s.session.landed, notice: s.session.notice ?? null, remaining: s.remaining ?? null, hint: s.session.hint ?? null }; }).catch((e) => ({ error: String(e).slice(0, 200) }));
    const buttons = async (page) => (await F(page).getByRole('button').allInnerTexts()).map((x) => x.trim().split('\n')[0]).filter(Boolean);

    if (plan === 'menu') {
      // a fresh profile: nothing saved (noSave), with the log's chapters in force (journey), the default interface, Today open
      const page0 = await bootAstra('journey');
      await shot(page0, 'today-fresh-profile');
      const names = await roster(page0);
      notes.roster = names;
      ok('a fresh profile (nothing saved, the chapters in force), the default interface, Today: the Pteranodon and the butterfly are both in "Choose your character"', names.some((n) => /Pteranodon/i.test(n)) && names.some((n) => /Butterfly/i.test(n)), names);
      await page0.close();
      for (const who of ['Pteranodon', 'Butterfly']) {
        const page = await bootAstra('journey');
        await choose(page, who);
        await shot(page, `${who.toLowerCase()}-chosen-on-today`);
        const before = await read(page);
        ok(`[${who}] chosen on Today, it is not yet the player (the bay is held; nothing is boarded until it is launched)`, before.mode !== 'arcade', { mode: before.mode });
        await launchPlan(page);
        let s = await read(page);
        for (let i = 0; i < 30 && s.mode !== 'arcade'; i++) { await page.waitForTimeout(200); s = await read(page); }
        const said = await astraSaid(page);
        await shot(page, `${who.toLowerCase()}-launched`);
        const id = who.toLowerCase();
        ok(`[${who}] launched from the menu: the player is the ${id}, at rest where it lives`, s.mode === 'arcade' && s.bird && s.bird.species === id && ['stand', 'perched'].includes(s.bird.mode), { craft: s.craft && s.craft.id, mode: s.bird && s.bird.mode, on: s.bird && s.bird.on, at: s.bird && { x: r1(s.bird.x), y: r1(s.bird.y), z: r1(s.bird.z) }, astra: said });
        notes[`menu:${id}`] = { won: s.craft && s.craft.id, at: s.bird && { x: r1(s.bird.x), y: r1(s.bird.y), z: r1(s.bird.z) }, on: s.bird && s.bird.on, astra: said, buttons: await buttons(page) };
        // ten seconds as it: nothing is asked
        await page.waitForTimeout(10000);
        s = await read(page);
        const said2 = await astraSaid(page);
        // (an outing that candidate A's director begins at Astra's launch and sets aside in the same moment asks nothing:
        // 09's `no-outing-aloft`. What counts: anything offered, resumed, turned for home or ended, a passage begun, or
        // a segment AFTER the first second)
        const tAside = (events.find((e) => e.type === 'outing:aside') || {}).t;
        const asked = events.filter((e) => /^event:|^outing:(resume|homeward|end)|^passage:start/.test(e.type) || (e.type === 'outing:segment' && !(tAside !== undefined && e.t <= tAside + 1))), outingBus = events.filter((e) => /^outing:/.test(e.type)).map((e) => e.type);
        ok(`[${who}] ten seconds as it: nothing is asked of it. No clock on the screen, no event offered, no passage, no number, no goal (what the bus says of an outing is noted beside)`, asked.length === 0 && !(s.number && Object.keys(s.number).length) && (said2.remaining === null || said2.remaining === undefined) && !(s.passage && Object.keys(s.passage).length), { asked: asked.map((e) => e.type), number: s.number, remaining: said2.remaining, outingOnTheBus: outingBus, outing: s.outing && (s.outing.phase ?? s.outing) });
        notes[`menu:${id}`].outingOnTheBus = outingBus;
        events.length = 0;
        await page.close();
      }
    }

    // ========================================================================================== edge (07's request)
    if (plan === 'edge') {
      for (const name of popt('animal', 'Pteranodon,Butterfly').split(',')) {
        const id = name.toLowerCase();
        const page = await bootAstra('journey');
        await choose(page, name);
        await launchPlan(page);
        let s = await read(page);
        for (let i = 0; i < 30 && s.mode !== 'arcade'; i++) { await page.waitForTimeout(200); s = await read(page); }
        // (staged: set down in the air 260 m inside the terrain's nearest limit along +z, heading straight out)
        const placed = await page.evaluate((id) => {
          const c = window.__BIRD.animals.find((a) => a.id === id), size = window.__app.terrainData.size, half = size / 2, s = c.s;
          const z = half - 260, x = Math.max(-half + 400, Math.min(half - 400, c.home.x)), y = Math.max(window.__app.terrainData.heightAt(x, z), 0) + (id === 'butterfly' ? 6 : 45), v = id === 'butterfly' ? 4.5 : 12.5;
          s.x = x; s.y = y; s.z = z; s.psi = 0; s.vx = 0; s.vz = v; s.vy = 0; s.theta = 0; s.bank = 0; s.open = 1; c.mode = 'air'; c.on = 'air'; c.plant = undefined; c.cam.reset();
          return { size, half, x, y, z, speed: v, home: { x: c.home.x, z: c.home.z } };
        }, id);
        await page.waitForTimeout(400);
        const rows = [], t0 = Date.now(); let cueAt = null, pressedAt = null, btn = null, psiAtPress = null;
        const toHome = (b) => wrap(Math.atan2(placed.home.x - b.x, placed.home.z - b.z) - b.psi);
        while ((Date.now() - t0) / 1000 < 75) {
          s = await read(page); const b = s.bird, t = (Date.now() - t0) / 1000;
          if (!b || s.mode !== 'arcade') break;
          if (id === 'butterfly' && b.mode === 'air') await down(page, 'Space');
          const a = await page.evaluate(() => { const g = window.__GLASS.astra, snap = g.api.read(), u = window.__ARCADE.state(['ui']).ui; return { edge: !!snap.session.edge, notice: snap.session.notice ?? null, hint: snap.session.hint ?? null, ui: u && u.astra ? { edge: u.astra.edge ?? null } : null }; }).catch(() => ({}));
          const names = await buttons(page);
          const turn = names.find((n) => /turn back/i.test(n)) || null;
          rows.push([r1(t), r1(placed.half - b.z), r2(b.psi), r1(b.airspeed), r1(b.agl), a.edge ? 1 : 0, turn ? 1 : 0, r2(toHome(b))]);
          if ((a.edge || turn) && cueAt === null) { cueAt = { t: r1(t), toLimitM: r1(placed.half - b.z), astra: a, buttons: names }; await shot(page, `${id}-edge-of-the-bay`); }
          if (turn && pressedAt === null) { btn = turn; psiAtPress = b.psi; await F(page).getByRole('button', { name: /turn back/i }).first().click(); pressedAt = { t: r1(t), toLimitM: r1(placed.half - b.z), headingOffHomeDeg: Math.round(toHome(b) * 57.3) }; }
          if (pressedAt && t - pressedAt.t > 18) break;
          await page.waitForTimeout(250);
        }
        await upAll(page);
        s = await read(page);
        const end = s.bird ? { toLimitM: r1(placed.half - s.bird.z), headingOffHomeDeg: Math.round(toHome(s.bird) * 57.3), mode: s.bird.mode, agl: s.bird.agl } : null;
        await shot(page, `${id}-after-turn-back`);
        notes[`edge:${id}`] = { placed, cueAt, pressedAt, button: btn, end, leastToLimitM: Math.min(...rows.map((r) => r[1])), rows: rows.filter((_, i) => i % 4 === 0) };
        ok(`[${name}] (staged: set down 260 m inside the terrain's limit, heading out) Astra says "Edge of the bay" for a flying animal before the limit`, cueAt !== null && cueAt.toLimitM > 0, cueAt);
        ok(`[${name}] its "Turn back" brings the animal round toward where it lives (within 60 degrees of it eighteen seconds on), and it never reaches the limit`, pressedAt !== null && end && Math.abs(end.headingOffHomeDeg) < 60 && notes[`edge:${id}`].leastToLimitM > 0, { pressedAt, end, leastToLimitM: notes[`edge:${id}`].leastToLimitM });
        events.length = 0;
        await page.close();
      }
    }

    // ========================================================================================== astra (F029, F031)
    if (plan === 'astra') {
      const who = popt('animal', 'Pteranodon,Butterfly').split(',');
      for (const name of who) {
        const id = name.toLowerCase();
        const page = await bootAstra('journey');
        await choose(page, name);
        await launchPlan(page);
        let s = await read(page);
        for (let i = 0; i < 30 && s.mode !== 'arcade'; i++) { await page.waitForTimeout(200); s = await read(page); }
        const b0 = await buttons(page);
        notes[`astra:${id}:buttonsAtRest`] = b0;
        await shot(page, `${id}-at-rest-under-astra`);
        const press = async (re) => { const b = F(page).getByRole('button', { name: re }).first(); if (!(await b.count())) return false; await b.click(); return true; };
        const y0 = s.bird.y;
        const lifted = await press(/^(Lift off|Climb)$/);
        const w1 = await watch(page, 14, (q) => q.bird.mode === 'air' && !q.bird.course);
        s = w1.last;
        ok(`[${name}] Astra's first action for it ("Lift off") pressed at rest: it leaves what it is on and climbs until the climb ends by itself`, lifted && s.bird.mode === 'air' && s.bird.y > y0 + 2, { pressed: lifted, buttonsAtRest: b0, gainedM: r2(s.bird.y - y0), ended: s.animals && s.animals.ended, astra: await astraSaid(page) });
        await shot(page, `${id}-after-lift-off`);
        // (Astra offers "Skim" from up high and "Climb" from down low: so down first, then up)
        const pre = await watch(page, 3);
        notes[`astra:${id}:buttonsHigh`] = await buttons(page);
        const skimmed = await press(/^Skim$/);
        await page.waitForTimeout(900);
        const aS = await astraSaid(page), bS = await buttons(page);
        await shot(page, `${id}-skim-pressed`);
        const w3 = await watch(page, id === 'butterfly' ? 16 : 30, (q) => !q.bird.course);
        ok(`[${name}] "Skim" pressed up high: it comes down (${rate(pre)} m/s before), Astra shows the descent and offers "Level out" while it lasts`, skimmed && w3.rows.some((r) => r[8] === 'descend') && rate(w3) < rate(pre) - 0.4 && aS.course === 'down' && bS.some((n) => /^Level out$/.test(n)), { pressed: skimmed, downMs: rate(w3), lowestM: Math.min(...w3.rows.map((r) => r[2])), ended: w3.last.animals && w3.last.animals.ended, astraCourse: aS.course, buttonsWhileItLasts: bS, saidThen: w3.last.prompt && w3.last.prompt.text });
        await shot(page, `${id}-after-skim`);
        // a climb from down low, and Level out
        if ((await read(page)).bird.mode !== 'air') { await press(/^(Lift off|Climb)$/); await watch(page, 3); }
        const free = await watch(page, 2);
        notes[`astra:${id}:buttonsLow`] = await buttons(page);
        const climbed = await press(/^Climb$/);
        await page.waitForTimeout(700);
        const a1 = await astraSaid(page), b1 = await buttons(page);
        const w2 = await watch(page, 3.5);
        await shot(page, `${id}-climbing`);
        ok(`[${name}] "Climb" pressed down low: it climbs (it was ${rate(free)} m/s left alone), Astra shows the climb and offers "Level out"`, climbed && rate(w2) > rate(free) + (id === 'butterfly' ? 0.6 : 1.2) && w2.rows.some((r) => r[8] === 'climb') && a1.course === 'up', { pressed: climbed, climbMs: rate(w2), astraCourse: a1.course, buttonsWhileItLasts: b1, buttonsLow: notes[`astra:${id}:buttonsLow`] });
        const levelled = await press(/^Level out$/);
        await page.waitForTimeout(500); s = await read(page);
        const a2 = await astraSaid(page);
        ok(`[${name}] "Level out": the climb is let go ("released"), and Astra shows nothing held`, levelled && s.animals.course === null && s.animals.ended && s.animals.ended.why === 'released' && a2.course === 'free', { pressed: levelled, ended: s.animals.ended, astraCourse: a2.course });
        // a pause from Astra's own key, with a climb in hand
        if ((await read(page)).bird.mode === 'air') {
          // (whichever Astra offers at this height: "Climb" down low, "Skim" up high)
          const again = (await press(/^Climb$/)) || (await press(/^Skim$/)); await page.waitForTimeout(600);
          const before = await read(page);
          await page.keyboard.press('Escape'); await page.waitForTimeout(500);
          const h1 = await read(page); await page.waitForTimeout(1500); const h2 = await read(page);
          await shot(page, `${id}-paused`);
          ok(`[${name}] paused from the interface (Escape) with a climb or a descent in hand: the animal is held where it is and what was held is let go ("paused")`, again && before.animals.course !== null && h2.bird.held === true && Math.hypot(h2.bird.x - h1.bird.x, h2.bird.y - h1.bird.y, h2.bird.z - h1.bird.z) < 0.02 && h2.animals.course === null && h2.animals.ended.why === 'paused', { card: h2.card && { kind: h2.card.kind, pauses: h2.card.pauses }, movedM: r2(Math.hypot(h2.bird.x - h1.bird.x, h2.bird.y - h1.bird.y, h2.bird.z - h1.bird.z)), ended: h2.animals.ended, pressed: again, inHandBefore: before.animals.course, aglBefore: before.bird.agl });
          await page.keyboard.press('Escape'); await page.waitForTimeout(500);
          const g1 = await read(page); await page.waitForTimeout(700); const g2 = await read(page);
          ok(`[${name}] resumed, it is no longer held and goes on from where it hung`, g2.bird.held === false && Math.hypot(g2.bird.x - h2.bird.x, g2.bird.y - h2.bird.y, g2.bird.z - h2.bird.z) > 0.3, { held: g2.bird.held, mode: g2.bird.mode, movedM: r2(Math.hypot(g2.bird.x - h2.bird.x, g2.bird.y - h2.bird.y, g2.bird.z - h2.bird.z)), airspeedBefore: before.bird.airspeed, after: g1.bird.airspeed });
        }
        notes[`astra:${id}:courseEvents`] = events.filter((e) => e.type === 'bird:course').map((e) => `${e.kind} ${e.on ? 'on' : 'off: ' + e.why}`);
        events.length = 0;
        await page.close();
      }
    }
  }

  // ============================================================================================ events (F038)
  if (plan === 'events') {
    const id = popt('event', 'warm-air'), animal = id === 'warm-air' ? 'pteranodon' : 'butterfly';
    // ---- (a) through 02's director: asked for by name, as the dolphin the game opens as
    {
      const page = await boot(`events=${id}&open`);
      const t0 = Date.now(), seen = [];
      let s = await read(page);
      while ((Date.now() - t0) / 1000 < 45) { s = await read(page); await page.waitForTimeout(500); if (events.some((e) => e.type === 'event:offer')) break; }
      const cards = await page.evaluate(() => window.__ARCADE.kernel.registry.events.list().map((c) => ({ id: c.id, body: c.body, name: c.name, effort: c.effort, seconds: c.seconds })));
      notes.cards = cards.filter((c) => c.body === 'pteranodon' || c.body === 'butterfly');
      notes.director = { outing: s.outing, current: s.current && { phase: s.current.phase, plan: s.current.plan, segment: s.current.segment }, bus: events.map((e) => `${e.type}${e.event ? ' ' + e.event : ''}`), markers: s.markers };
      ok(`the card "${id}" is registered for 02's director, for the ${animal}, easy, optional`, cards.some((c) => c.id === id && c.body === animal && c.effort === 'easy'), notes.cards);
      say(`asked of the director by name (?events=${id}) as the dolphin: what it composed and offered in 45 s`, notes.director);
      await shot(page, `director-${id}`);
      events.length = 0;
      await page.close();
    }
    // ---- (b) 05's own runner: the event begun for the animal in hand, flown, scored, ended
    {
      const probe = await boot(`animal=${animal}`);
      const lift = animal === 'pteranodon' ? await probe.evaluate(() => { const c = window.__BIRD.animals.find((a) => a.id === 'pteranodon'), T = (window.__BIRD.thermals() || []).slice().sort((a, b) => Math.hypot(a.x - c.home.x, a.z - c.home.z) - Math.hypot(b.x - c.home.x, b.z - c.home.z))[0]; return T ? { x: T.x, z: T.z, radius: T.radius, strength: T.strength, top: T.top, ground: window.__app.terrainData.heightAt(T.x, T.z) } : null; }) : null;
      await probe.close();
      const at = lift ? `&birdAt=${(lift.x + lift.radius * 0.3).toFixed(1)},${(Math.max(lift.ground, 0) + 60).toFixed(1)},${lift.z.toFixed(1)},90,12` : '';
      const page = await boot(`animal=${animal}&birdEvent=${id}${at}`);
      await startFilm(page, `event-${id}`);
      notes.thermal = lift;
      let s = await read(page); const t0 = Date.now(), numbers = [];
      if (animal === 'butterfly') { await tap(page, 'Space'); }
      let lastNum = null, ended = null; const sat = [];
      while ((Date.now() - t0) / 1000 < 190) {
        s = await read(page); const t = (Date.now() - t0) / 1000, b = s.bird, E = s.birdEvent;
        if (E && E.number !== lastNum) { lastNum = E.number; numbers.push([r1(t), E.number]); }
        ended = events.find((e) => e.type === 'event:end') || null;
        if (ended) break;
        if (animal === 'pteranodon') {
          // a slow circle in the plume: a little bank held, wings still (what its cue asks)
          if (lift) { const d = Math.hypot(lift.x - b.x, lift.z - b.z); if (d > lift.radius * 0.55) { const e = wrap(Math.atan2(lift.x - b.x, lift.z - b.z) - b.psi); await (e < 0 ? down(page, 'KeyD') : down(page, 'KeyA')); await (e < 0 ? up(page, 'KeyA') : up(page, 'KeyD')); } else { await down(page, 'KeyA'); await up(page, 'KeyD'); } }
        } else {
          // flower to flower: at the nearest flower it has not sat on; wings in when the line says it is within reach
          const fl = s.craft && s.craft.flower, line = s.prompt && s.prompt.text;
          if (b.mode === 'perched') { if (b.on === 'flower') sat.push(`${Math.round(b.x * 5)}:${Math.round(b.z * 5)}`); await page.waitForTimeout(700); await tap(page, 'Space'); await page.waitForTimeout(500); }
          else if (line && /to settle on the (heliconia|bird of paradise)/.test(line)) { await upAll(page); await down(page, 'KeyQ'); await page.waitForTimeout(500); await up(page, 'KeyQ'); }
          else if (fl) { const e = wrap(Math.atan2(fl.x - b.x, fl.z - b.z) - b.psi); await down(page, 'Space'); if (e < -0.15) { await down(page, 'KeyD'); await up(page, 'KeyA'); } else if (e > 0.15) { await down(page, 'KeyA'); await up(page, 'KeyD'); } else { await up(page, 'KeyA'); await up(page, 'KeyD'); } if (b.y - fl.y > 0.5) await tap(page, 'KeyS', 120); else if (b.y - fl.y < -0.2) await tap(page, 'KeyW', 160); }
          else await down(page, 'Space');
        }
        if (numbers.length === 2 && !notes.shotMid) { notes.shotMid = await shot(page, `event-${id}-running`); }
        await page.waitForTimeout(150);
      }
      await upAll(page);
      await page.waitForTimeout(1200); await shot(page, `event-${id}-ended`);
      // (a staged start begins the event before this driver is listening: then that it ticked and ended is what says it began)
      const begun = events.find((e) => e.type === 'event:accept') || (numbers.length && ended ? { note: 'begun before the driver was listening: it ticked and ended', firstNumberAtS: numbers[0][0] } : null);
      s = await read(page);
      await page.waitForTimeout(6500);
      const quiet = await read(page);
      notes.event = { begun, ended, numbers, ticks: events.filter((e) => e.type === 'event:tick').length, landings: events.filter((e) => e.type === 'bird:land').map((e) => e.plant || e.on), cueSeen: s.birdEvent && s.birdEvent.cue, after: { number: quiet.number, birdEvent: quiet.birdEvent, mode: quiet.bird && quiet.bird.mode } };
      ok(`(05's own runner, ?birdEvent=${id}; ${lift ? 'staged start in the nearest plume' : 'begun among the flowers'}) the event begins only once its animal is flying where it is done`, !!begun, begun);
      ok('it shows one number that counts what the card says it counts, ticked on the bus', numbers.length >= 1 && notes.event.ticks > 3, { numbers, ticks: notes.event.ticks });
      ok('it ends by itself with a mark, and six seconds later nothing of it is on the screen: free flight again, nothing asked', !!ended && typeof ended.mark === 'number' && !(quiet.number && Object.keys(quiet.number).length) && quiet.bird && quiet.mode === 'arcade', { ended, after: notes.event.after });
      if (animal === 'butterfly') ok('the flowers it counted are different flowers, each once (the number is the count of different flowers it sat on)', !!ended && ended.number === new Set(sat).size, { counted: ended && ended.number, differentFlowersSatOn: new Set(sat).size, sittings: sat.length });
      await stopFilm();
      await page.close();
    }
  }

}

const allNotes = {}, stopped = [];
try {
  for (const S of SPECS) {
    plan = S.plan; mood = S.mood; extra = S.extra; base = S.base; planOpts = S.opts; tag = SPECS.length > 1 ? `{${S.spec}} ` : '';
    for (const k of Object.keys(notes)) delete notes[k];
    events.length = 0; lastSeq = 0; held.clear(); build = null;
    console.log(`\n=== ${S.spec} · ${base}`);
    const e0 = errors.length;
    try {
      await runPlan();
      ok('no page error', errors.length === e0, errors.slice(e0, e0 + 3));
    } catch (e) {
      // (this plan stopped: say so, close what it left open, and go on to the next)
      const why = String(e && e.stack ? e.stack : e).slice(0, 1200);
      console.log(`STOPPED {${S.spec}}:`, why); stopped.push({ spec: S.spec, why });
      checks.push({ name: `${tag}the plan ran to its end`, ok: false, detail: why.slice(0, 400) });
      await stopFilm().catch(() => {});
      for (const pg of context.pages()) await pg.close().catch(() => {});
    }
    allNotes[S.spec] = { url: base, build, ...JSON.parse(JSON.stringify(notes)) };
  }
} catch (e) {
  failed = true; console.log('STOPPED:', String(e && e.stack ? e.stack : e).slice(0, 1200));
} finally {
  await stopFilm().catch(() => {});
  await browser.close().catch(() => {});
}
const bad = checks.filter((c) => !c.ok);
const verdict = failed ? 'STOPPED by an error' : bad.length ? `FAIL: ${bad.map((c) => c.name).join('; ')}` : `PASS: ${checks.length} checks`;
writeFileSync(`${out}/result.json`, JSON.stringify({ plans: SPECS.map((S) => S.spec), stopped, env, verdict, checks, notes: SPECS.length > 1 ? allNotes : allNotes[SPECS[0].spec] }, null, 1));
writeFileSync(`${out}/events.json`, JSON.stringify(events));
console.log(`\n${verdict}\n${out}`);
process.exit(failed || bad.length ? 1 : 0);
