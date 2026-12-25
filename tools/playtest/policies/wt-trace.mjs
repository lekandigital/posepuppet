// wt-trace.mjs — ONE scripted flight by mouse and keys, on a frame clock of its own, with a row kept for
// every frame that is drawn (18 Flight, the follow-up of 2026-12-20).
//
// wt-fly.mjs samples the aircraft ten times a second and waits in real time, so two runs never get the
// same hand at the same moment and a hitch of a frame or two is not seen. This script is for the
// opposite job: the same aircraft, sea, seed and hand, frame for frame, before and after a change.
//
//   node tools/playtest/policies/wt-trace.mjs <new out dir> <url> [m33|s6b|mc72] [arcade|realistic] [flight|short|look|takeoff|shadow]
//        [--cadence=60|120|30|80|uneven|drift|hitch] [--flags=a=b&c] [--variant=nolook] [--stills] [--film=takeoff,look,…]
//        [--real] [--debug] [--aspect=wide|narrow] [--sea=calm|choppy|storm] [--eval=<script run in the page once it is up>]
//
//   owner    (a piece) one owner of the camera and of the renderer's settings: flown fast on the water, then left for the
//            dolphin with C held: what the camera, the field of view and the shadow maps' periods were at each moment
//   shadow   (a piece) the take-off run and a low pass with the ring on the horizon: eight stills of eight frames
//            running at each of three moments, to lay a frame beside the next. One thing is varied between two runs
//            with --eval, e.g. --eval='window.__app.shadows.periods=[1,1,1]' (every shadow map redrawn every frame)
//
//   virtual clock (the default)  the page is loaded with ?bench (Tidewater's seeded mode: nothing draws a frame
//       by itself), and every frame is stepped from here with the time step the cadence names. The game cannot
//       tell: its frame function is given a time step, as its own loop gives it one. Nothing here measures speed.
//         60, 120, 30   even frames
//         80            12.5 ms frames (a 120 Hz adaptive display running at 80): one and a half flight steps a frame
//         uneven        8.3, 12.5 and 16.7 ms frames mixed (the same display under load), a fixed pattern
//         drift         120 Hz with a clock 0.1 % fast and 0.05 ms of jitter (two real clocks that disagree)
//         hitch         60 Hz with one frame of 100 ms every eight seconds
//   --real   the game's own loop on the browser's own clock; the same hand by the clock; frame intervals are the
//            machine's. Uncaptured (no stills, no film): this is the one for p50 / p95 / p99.
//
//   frame    (a piece, 2026-12-23) she stays on the picture and her wings settle: after a real take-off, the
//            playtest's cases flown in the page with whole mouse counts through the page's own pointer path: 500
//            counts up in 0.2 s from 2 m over the sea at 200 km/h (and the same at 140 m, to measure against); a
//            smaller sweep; C held, the same sweep, let go a second later; V pressed while the view is being turned
//            after her; the ring swept past straight up; then a fixed ring for 25 s at 140 m (her wings' rocking in
//            the sea's own wind). The low cases are begun by placing her (the playtest's cases are seeded too); the
//            take-off before them is real. result.frame has every case; every drawn frame is in the trace.
//
//   water    (a piece, 2026-12-22) open water from a REAL take-off: taxi, run, lift-off, then down onto the sea by the hand
//            the page was loaded with. --profile=mouseAim|direct|mouseJoystick (the whole flight is flown with it: the
//            arrow keys pressed as a hand presses them, or the mouse as a stick in whole counts); --kmh; --throttle=hold|
//            full|closed; --hand=rough (an unsteady hand: the ring wanders a degree or two and from side to side);
//            --variant=graze|destroy|increase|dive|closed|long|bank|steps (long: --seconds of the ring held --under
//            degrees down, what becomes of her recorded and not asserted; bank: touched while turning each way and with
//            a wing put down by its key; steps: --angles=4,8,10,… one approach at each, from a kiss to a wreck);
//            --seaAfter=calm|choppy|storm (the sea changed once she is up); --expectModel=<file> (the aircraft file the
//            page must have asked for and got, e.g. m33-porco-rosso.glb). Every contact is in result.water.contacts and
//            every ending in result.water.crashes, each with the phase it happened in and whether that phase MEANT it.
//   --audio  the page is loaded with its sound on (06's request of 2026-12-22: `noAudio` is left out)
//
// --film=<names> films the named stretches of the flight (takeoff, manoeuvres, look, landing, or all) at --filmFps
// frames of GAME time a second (30); --filmRate plays them back at another rate (film every frame of an 80 Hz
// cadence with --filmFps=80 and play it at --filmRate=20 to see each drawn frame for four times as long).
// Stills and film are taken BETWEEN frames with the clock stopped, so they cost the flight nothing and a film is
// frame-exact. A film is piped straight into ffmpeg: no frames are written to disk and nothing is removed.
// The out dir must not exist: this never writes over a run.
import { mkdirSync, writeFileSync, existsSync } from 'node:fs';
import { spawn, execFileSync } from 'node:child_process';
import { launch, environment } from '../lib/browser.mjs';
import { installMirror, mirrorFresh } from './fly-mirror.mjs';
import { summarize, picture, rocking } from './wt-analyze.mjs';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const opt = (name) => { const a = process.argv.find((x) => x === '--' + name || x.startsWith('--' + name + '=')); return a ? (a.includes('=') ? a.slice(a.indexOf('=') + 1) : true) : null; };
const out = args[0], base = args[1], plane = args[2] ?? 'm33', preset = args[3] ?? 'arcade', piece = args[4] ?? 'flight';
if (!out || !base) { console.error('usage: wt-trace.mjs <new out dir> <url> [plane] [preset] [piece] [--cadence=…]'); process.exit(2); }
if (existsSync(out)) { console.error(`wt-trace: ${out} exists. A run is never written over another: name a new folder.`); process.exit(2); }
const cadence = String(opt('cadence') || '60'), real = !!opt('real'), variant = String(opt('variant') || '');
const profile = ['direct', 'mouseJoystick'].includes(String(opt('profile'))) ? String(opt('profile')) : 'mouseAim';
const hand = String(opt('hand') || ''), expectModel = opt('expectModel') ? String(opt('expectModel')) : '';
if (profile !== 'mouseAim' && piece !== 'water' && piece !== 'skim') { console.error('wt-trace: --profile is flown by the water piece (the skim piece flies each profile in --variant=modes). wt-fly.mjs has the smoke flights by direct controls and the mouse joystick.'); process.exit(2); }
const filmOf = opt('film') ? String(opt('film')).split(',') : [];
const stills = !!opt('stills') && !real;
const sizes = { wide: { width: 1720, height: 720 }, narrow: { width: 720, height: 900 } };
const viewport = sizes[opt('aspect')] ?? { width: 1280, height: 720 };
mkdirSync(out, { recursive: true });

const { browser, context } = await launch({ label: `wt-trace ${plane} ${preset} ${piece} ${cadence}${real ? ' real' : ''}`, viewport, slot: real && opt('measure') ? 'measure' : 'play' });
const page = await context.newPage();
const errors = [], missing = [], notes = [];
page.on('pageerror', (e) => errors.push(String(e).slice(0, 300)));
page.on('console', (m) => { if (m.type() === 'error' && !/Failed to load resource/.test(m.text())) errors.push('console: ' + m.text().slice(0, 200)); });
const models = [];
page.on('response', (r) => { const u = r.url().replace(/^https?:\/\/[^/]+/, ''); if (r.status() >= 400) missing.push(`${r.status()} ${u}`); else if (/\/models\/arcade\/[^/]+\.glb/.test(u)) models.push(`${r.status()} ${u}`); });
const t0 = Date.now();
const note = (s) => { notes.push({ s: Math.round((Date.now() - t0) / 100) / 10, note: s }); console.log(`  [${((Date.now() - t0) / 1000).toFixed(1)}s] ${s}`); };

/** the driver, in the page. Self-contained (it is sent as source). */
function installDriver(cfg) {
  const DEG = Math.PI / 180, COUNT = 0.0022; // radians of aim per mouse count at sensitivity 1 (controls.ts)
  const app = window.__app, A = window.__ARCADE, F = window.__FLIGHT;
  const D = window.__WTT = { t: 0, i: 0, done: false, error: null, log: [], pause: null, filming: null, every: 1, since: 0, realDts: [] };
  const say = (s) => D.log.push({ t: Math.round(D.t * 100) / 100, i: D.i, note: s });
  // ---- the cadence: this frame's time step, seconds
  let seed = 12345; const rnd = () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
  const U = [1, 1.5, 1, 2, 1, 1, 1.5, 1.5, 2, 1, 1, 1.5];
  let nextHitch = 8;
  const dtOf = (i) => {
    const c = cfg.cadence;
    if (c === 'uneven') return (U[i % U.length] + (rnd() < 0.1 ? 0.5 : 0)) / 120;
    if (c === 'drift') return 1 / 120 * 1.001 + (rnd() - 0.5) * 1e-4;
    if (c === 'hitch') { if (D.t >= nextHitch) { nextHitch += 8; return 0.1; } return 1 / 60; }
    return 1 / Number(c);
  };
  // ---- the hand
  const keyEv = (code, down) => window.dispatchEvent(new KeyboardEvent(down ? 'keydown' : 'keyup', { code, bubbles: true }));
  const st = () => { const s = A.state(['flight', 'craft']); return { f: s.flight || {}, c: s.craft || {} }; };
  let dtNow = 1 / 60;
  const H = {
    DEG, st, say,
    mark: (w) => { F.trace.mark(w); say(w); },
    key: (code, down) => keyEv(code, down),
    *wait(seconds) { const end = D.t + seconds; while (D.t < end - 1e-9) yield; },
    *tap(code, seconds = 0.06) { keyEv(code, true); yield* H.wait(seconds); keyEv(code, false); yield; },
    /** the mouse moved so that the aim (or the view) travels (right, up) degrees over `seconds`, at an even speed whatever the frame rate */
    *drag(right, up, seconds = 0.4) {
      const cx = (right * DEG) / COUNT, cy = (-up * DEG) / COUNT; let done = 0; const start = D.t;
      // (the last counts are given a frame to be read in before anything else is done: a key let go in the same step
      // as the hand's last movement would hand that movement to whatever the key had been keeping it from)
      for (;;) { yield; const share = Math.min(1, (D.t - start) / seconds); F.mouse(cx * (share - done), cy * (share - done)); done = share; if (share >= 1) { yield; return; } }
    },
    /** the aim's elevation brought to `elev` degrees (from where the page says it is), over `seconds` */
    *elevTo(elev, seconds = 0.6) { const now = (st().f.aim ? st().f.aim.elev : 0) / DEG; yield* H.drag(0, elev - now, seconds); },
    *until(fn, seconds, what) { const end = D.t + seconds; while (D.t < end) { if (fn(st())) return true; yield; } say('timed out: ' + what); return false; },
    still: function* (name) { if (cfg.stills) { D.pause = { kind: 'still', name }; yield; } },
    film: function* (name, on) { if (cfg.film.includes(name) || cfg.film.includes('all')) { D.pause = { kind: on ? 'film:on' : 'film:off', name }; D.filming = on ? name : null; yield; } },
  };
  const gen = cfg.program(H, cfg);
  D.program = gen;
  const stepProgram = () => { if (D.done) return; try { if (D.each) D.each(); const r = gen.next(); if (r.done) { D.done = true; D.result = r.value ?? null; } } catch (e) { D.done = true; D.error = String(e && e.stack ? e.stack : e).slice(0, 600); } };

  if (cfg.real) {
    // the game's own loop: the hand is moved once a frame, just before it, by the page's own clock
    let last = 0;
    const tick = (now) => { if (D.done) return; if (last) { dtNow = Math.min((now - last) / 1000, 0.1); D.t += dtNow; D.i++; D.realDts.push(Math.round((now - last) * 100) / 100); } last = now; stepProgram(); requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
    return { real: true };
  }
  // the virtual clock: frames are stepped from pump() and from nowhere else (the page was loaded with ?bench)
  const turn = () => new Promise((r) => requestAnimationFrame(() => r()));
  D.pump = async (maxFrames) => {
    D.pause = null;
    for (let n = 0; n < maxFrames && !D.done; n++) {
      stepProgram();
      if (D.pause && D.pause.kind !== 'frame') { const p = D.pause; D.pause = null; return { pause: p, t: D.t, i: D.i }; }
      dtNow = dtOf(D.i);
      app.frame(dtNow);
      D.t += dtNow; D.i++;
      await turn();
      // (the water pieces: a read-back of the sea that this frame asked for is given real time to arrive before the next
      // frame is stepped, as it has in play at a display's rate. Without it the frames outrun the card: on the box,
      // 2026-12-22, the sea under her was known half a second late, which no player's ever is)
      if (cfg.piece === 'skim' || cfg.piece === 'water') { let n = 0; while (app.query && app.query._pending && n++ < 12) await turn(); }
      if (D.filming) { D.since += dtNow; if (D.since >= 1 / cfg.filmFps - 1e-6) { D.since -= 1 / cfg.filmFps; return { pause: { kind: 'frame', name: D.filming }, t: D.t, i: D.i }; } }
    }
    return { pause: null, done: D.done, t: D.t, i: D.i, error: D.error };
  };
  return { real: false };
}

/** the flights, as generators that give up one frame at each `yield`. They run in the page (sent as source). */
function program(H, cfg) {
  const { DEG, st } = H, plane = cfg.plane, look = cfg.variant !== 'nolook';
  const A = window.__ARCADE, F = window.__FLIGHT;
  return (function* () {
    // ---- settle, aboard, engine, cast off
    yield* H.wait(1.0);
    if (A.fleet.active) A.fleet.leave(true);
    A.fleet.board(plane);
    yield* H.wait(1.2);
    // (aboard, or tried again: on a busy machine the page was once not ready to be boarded this soon, the script went on
    // as a dolphin, and six runs "never cast off". A second of game time is a few hundredths of a second of the machine's)
    for (let i = 0; i < 1500 && !(A.fleet.active && A.fleet.active.id === plane); i++) { if (i % 60 === 0) { if (A.fleet.active) A.fleet.leave(true); A.fleet.board(plane); } yield; }
    if (!(A.fleet.active && A.fleet.active.id === plane)) throw new Error('never got aboard the ' + plane);
    F.trace.start();
    H.mark('aboard');
    yield* H.still('aboard');
    // (what she is painted with, for the record: the materials of the model that was loaded)
    try { const root = A.fleet.active.model && A.fleet.active.model.root, seen = {}; if (root) root.traverse((o) => { const m = o.material; if (m && m.color && !seen[m.name || m.uuid]) seen[m.name || m.uuid] = '#' + m.color.getHexString() + (m.map ? ' +map' : ''); }); window.__WTT.paint = seen; } catch (e) { window.__WTT.paint = { error: String(e) }; }
    const aimHand = cfg.profile === 'mouseAim';
    if (cfg.piece === 'skim') {
      // ---- a skim (2026-12-20): begun in the air over open water, in still air, and flown from there by the mouse and
      // the lever's keys. For each speed asked for: a dry near miss, a brief graze, a longer brush and a pull away; the
      // wake seen looking back; a brush seen from the side with C held. Then (--variant=all, or one of them) a gentle
      // touch with the ground assistance off (04's two speed penalties, as they were), a steep one that is not a skim,
      // the same brush at other frame rates, in the other preset, by direct controls, on rougher seas, in the racers.
      // What happened at each named moment goes into result.skim; every drawn frame is in the trace.
      const W2 = window.__WTT, COUNT = 0.0022, R = W2.skim = { passes: [] };
      const want = (name) => cfg.variant === 'all' || String(cfg.variant).split('+').includes(name);
      const r2 = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
      let fl = null, core = null, id = plane, wKey = false, sKey = false, speed = 200, P = null;
      const use = (which) => { id = which; fl = F.flyers().find((x) => x.id === which).flyer; core = A.fleet.active.core; };
      const elev = () => Math.asin(Math.max(-1, Math.min(1, fl.cmd.aim.y))) / DEG;
      /** her keel over the water: the flight model's own figure where it has one (every hull point, at her attitude, over the sea
       *  there), else her reference point's height less her draught (a build without the skim, or she is slow) */
      const clr = () => (fl.skim && fl.skim.clearance < 90 ? fl.skim.clearance : core.s.y - core.env.waterH + core.spec.ride - core.spec.draft);
      // (in the water now, or within the last tenth of a second: the flight model steps twice a frame and more, and a touch
      // that began and ended between two frames was not seen at all: `wake:none` with a 4.7-weight contact counted, 2026-12-22)
      const wetNow = () => !!(fl.skim && (fl.skim.wet || fl.skim.dryT < 0.1));
      const level = () => { const V = Math.max(fl.air.V, 20); return core.A.W / (0.5 * 1.225 * V * V * core.a.wingArea * core.A.clAlpha) / DEG - 2; };
      const keys = (w, s2) => { if (w !== wKey) { wKey = w; H.key('KeyW', w); } if (s2 !== sKey) { sKey = s2; H.key('KeyS', s2); } };
      // (the lever kept about on the speed, and never shut: a closed throttle is an alighting, and she is held off the water for one)
      const lever = () => { const v = fl.air.V * 3.6, thr = fl.cmd.throttle; keys(v < speed - 3 && thr < 0.97, v > speed + 4 && thr > 0.2); };
      const wakeSim = () => { const w = window.__app.wake; return w ? { sleeping: !!w.sleeping, amount: r2(w.uAmount ? w.uAmount.value : -1), amplitude: r2(w.amplitude ? w.amplitude.value : -1, 3), foam: r2(w.foamGain ? w.foamGain.value : -1, 3), source: r2(w.sourceGain ?? -1, 3), boatIsFleets: w.boat === A.fleet.wakeProxy } : null; };
      const bus = () => (A.state(['bus']).bus || []).map((e) => e.type + (e.data && e.data.what ? ':' + e.data.what : '') + (e.type === 'flight:skim' ? (e.data.on ? ':on' : ':off') : '')).filter((e) => /^(craft:(alight|takeoff|mishap)|flight:skim|fly:touch)/.test(e));
      const snap = (what) => {
        const K = fl.skim, s = st(), row = { what, t: r2(W2.t), kmh: r2(fl.air.V * 3.6, 1), mode: s.c.mode, rigid: fl.rigid, keelOverWaterM: r2(clr(), 3), wet: K.wet, weights: r2(K.load, 3), contacts: K.contacts, contactS: r2(K.wetT > 0 ? K.wetT : K.lastT), lostToWaterKmh: r2(K.speedLost * 3.6), open: r2(fl.inst.open), clear: r2(fl.clear), limiter: fl.inst.limiter, damage: r2(fl.damage.airframe), g: r2(fl.air.n), seaReadings: s.f.skim ? s.f.skim.seaReadings : null, wake: s.f.skim ? s.f.skim.wake : null, wakeLeftS: s.f.skim ? s.f.skim.wakeLeft : null, wakeSim: wakeSim(), bus: bus(), stats: core.stats ? { flights: core.stats.flights, alightings: core.stats.alightings, firm: core.stats.firm, mishaps: core.stats.mishaps } : null };
        if (P) P.rows.push(row); H.mark(what); return row;
      };
      /** the ring held `under` degrees below where her nose sits in level flight (a quarter of what is left to go, each frame), the
       *  lever kept on the speed, for `seconds` or until `stop` says so. `low` and `peak` keep the lowest she got and the most g */
      const ring = function* (under, seconds, stop) {
        const end = W2.t + seconds;
        while (W2.t < end) {
          lever(); F.mouse(0, (-((level() - under - elev()) * DEG) / COUNT) * 0.25);
          watch();
          if (stop && stop()) return true;
          if (st().c.mode !== 'air' || st().c.wreck) return false;
          yield;
        }
        return false;
      };
      const watch = () => { if (!P) return; const K = fl.skim, c = clr(); if (st().c.mode === 'air' && c < P.low) P.low = c; if (fl.air.n > P.peakG) P.peakG = fl.air.n; if (K.load > P.most) P.most = K.load; if (K.depth > P.deepest) P.deepest = K.depth; };
      /** the hand off the mouse (the ring stays where it is), the lever still kept on the speed */
      const hold = function* (seconds, stop) { const end = W2.t + seconds; while (W2.t < end) { lever(); watch(); if (stop && stop()) return true; if (st().c.mode !== 'air') return false; yield; } return false; };
      /** (`intent`: 'survive': a crash in this pass was not meant and fails the run; 'destroy': it is flown to wreck her; 'either':
       *  04's old rule or the sea decides, and it is recorded. Unless a pass says, it is 'survive' on the Calm sea, and on
       *  the game's default sea for the M.33 at up to 210 km/h; on any other sea, and for the racers and for faster passes
       *  on the default one, it is 'either': a metre or two of sea at a racer's speed breaks her, and that is the model) */
      const windNow = () => { const f = window.__app.fft; return f && f.local ? f.local.windSpeed : 7; };
      const meansFor = (kmh) => (windNow() <= 4 || (id === 'm33' && kmh <= 210 && windNow() <= 7.5) ? 'survive' : 'either');
      const begin = (name, o) => { keys(false, false); P = { name, plane: id, kmh: o.kmh, wind: windNow(), intent: o.intent ?? meansFor(o.kmh), mishaps0: core.stats ? core.stats.mishaps : 0, low: 99, peakG: 0, most: 0, deepest: 0, rows: [] }; R.passes.push(P); speed = o.kmh; if (!F.place({ x: o.x ?? 20, z: o.z ?? 700, psi: 0, height: o.height ?? 6, kmh: o.kmh, throttle: o.throttle ?? 0.4, stillAir: true })) throw new Error('place refused (is ?flyHarness on?)'); };
      const end = () => { keys(false, false); if (P) { P.mishaps = (core.stats ? core.stats.mishaps : 0) - P.mishaps0; delete P.mishaps0; P.low = r2(P.low, 3); P.peakG = r2(P.peakG); P.most = r2(P.most, 3); P.deepestCm = r2(P.deepest * 100, 1); delete P.deepest; P.end = snap('end:' + P.name); } P = null; };
      /** one whole pass at a speed: near miss, graze, brush, pull away, the wake behind, the brush from the side */
      const whole = function* (name, kmh, o = {}) {
        begin(name, { kmh, z: o.z ?? 700 });
        yield* H.wait(0.2); snap('start');
        yield* ring(0, 3);
        if (o.film) yield* H.film('chase' + kmh, true);
        // a dry near miss: down to a metre and a half, eased down to half a metre, then held level
        yield* ring(1, 8, () => clr() < 1.6); yield* ring((0.35 / Math.max(fl.air.V, 20)) / DEG, 8, () => clr() < 0.5);
        snap('near-miss:down'); yield* ring(0, 1.8); yield* H.still(name + '-near-miss'); yield* ring(0, 1.8); snap('near-miss:held');
        // a brief graze: eased down until she touches, and the ring lifted at once
        // (given until she touches, up to twenty-five seconds: at half a metre a second from three and a half metres up over a
        // swell, nine seconds ran out with her still coming down, and since 2026-12-22 a graze that never touches fails the run)
        const g = yield* ring((0.5 / Math.max(fl.air.V, 20)) / DEG, 25, wetNow);
        snap(g ? 'graze:touch' : 'graze:none'); yield* ring(-1.5, 0.12); yield* H.still(name + '-graze'); yield* ring(-1.5, 2.2); snap('graze:away');
        // a longer brush: level again, a degree under, three seconds on the water, and away
        yield* ring(0, 1.5);
        const b = yield* ring(1, 10, wetNow);
        snap(b ? 'brush:touch' : 'brush:none'); yield* ring(1, 1.5); yield* H.still(name + '-brush'); yield* ring(1, 1.5); snap('brush:held');
        yield* ring(-2, 0.5); yield* H.still(name + '-pull-away'); yield* ring(-2, 2.5); snap('brush:away');
        if (o.film) yield* H.film('chase' + kmh, false);
        // once more, for the wake she leaves: looking back over her tail as she climbs away from it (X held)
        yield* ring(0, 1.2);
        // (given until she touches, up to twenty-five seconds, as the graze is: from the seven metres the pull-away leaves her at,
        // ten seconds ran out a second before she touched, and `wake:none` was written over a contact that then happened)
        const w = yield* ring(1, 25, wetNow); yield* ring(1, 2); snap(w ? 'wake:brushed' : 'wake:none');
        H.key('KeyX', true); yield* ring(1, 0.5); yield* H.still(name + '-wake-behind-while-brushing'); yield* ring(-2, 0.7); yield* H.still(name + '-wake-behind'); yield* ring(-2, 1.0); yield* H.still(name + '-wake-behind-2'); H.key('KeyX', false); yield* ring(-2, 1.0); snap('wake:away');
        // the brush from the side: the ring set for it first, then C and a quarter turn of the view
        yield* ring(1, 6, () => clr() < 2.2); yield* ring(1, 0.3); keys(false, false);
        H.key('KeyC', true); yield* H.drag(-88, 4, 0.5);
        if (o.film) yield* H.film('side' + kmh, true);
        const s3 = yield* hold(8, wetNow);
        snap(s3 ? 'side:touch' : 'side:none'); yield* hold(0.25); yield* H.still(name + '-side-touch'); yield* hold(1.6); yield* H.still(name + '-side-brush'); snap('side:held');
        // (and lifted off with the stick's own key, the down arrow: the mouse is the view's while C is held)
        yield* hold(0.6); H.key('ArrowDown', true); yield* hold(0.12); H.key('ArrowDown', false); yield* hold(0.6); yield* H.still(name + '-side-away'); yield* hold(0.9);
        if (o.film) yield* H.film('side' + kmh, false);
        keys(false, false); H.key('KeyC', false); yield* H.wait(0.4);
        yield* ring(-2, 3);
        end();
      };
      /** just a brush and away (for the other frame rates, presets, profiles, seas and aircraft) */
      const brush = function* (name, kmh, o = {}) {
        begin(name, { kmh, height: 3, z: o.z });
        yield* H.wait(0.2); yield* ring(0, 2.5);
        const b = yield* ring(o.under ?? 1, 10, wetNow);
        snap(b ? 'brush:touch' : 'brush:none'); yield* ring(o.under ?? 1, 1.5); if (o.still) yield* H.still(name + '-brush'); yield* ring(o.under ?? 1, 1.5); snap('brush:held');
        yield* ring(-2, 3); snap('brush:away');
        end();
      };
      const sea = (label) => { const el = [...document.querySelectorAll('button, [role=button], .preset, li, div')].find((e) => e.children.length <= 2 && (e.textContent || '').trim().toLowerCase() === label); if (el) el.click(); const f = window.__app.fft; return { asked: label, found: !!el, wind: f && f.local ? f.local.windSpeed : null }; };

      use(plane);
      R.seaPoints = st().f.skim ? st().f.skim.seaPoints : null; R.skimOn = fl.skimOn;
      // ---- (--variant=fx) what is drawn of a touch, looked at by itself: a touch that is not there, held for two and a half
      // seconds at each of the settings given (--fx='{"perMetre":120}|{"wakeAmp":1.5}'; the first is the build's own), seen
      // from behind, looking back, and from the side. Nothing of the flight is in question here: only the picture
      if (cfg.variant === 'fx') {
        const sets = (cfg.fx && cfg.fx.length ? cfg.fx : [{}]);
        const own = { ...F.skimFx };
        for (let k = 0; k < sets.length; k++) {
          Object.assign(F.skimFx, own, sets[k]);
          begin('fx' + k, { kmh: cfg.kmh[0], height: sets[k].height ?? 2.5, z: 700 + 2600 * k });
          R['fx' + k] = sets[k];
          yield* H.wait(0.2); yield* ring(0, 2.5);
          const zFrom = core.s.z;
          F.skimFx.force = sets[k].force ?? 0.12;
          yield* ring(0, 0.8); snap('forced'); yield* H.still('fx' + k + '-chase'); yield* ring(0, 0.9);
          H.key('KeyX', true); yield* ring(0, 0.7); yield* H.still('fx' + k + '-behind-while-touching');
          F.skimFx.force = 0;
          const zTo = core.s.z;
          yield* ring(-1, 0.6); yield* H.still('fx' + k + '-behind-0.6s-after'); yield* ring(-1, 1.2); yield* H.still('fx' + k + '-behind-1.8s-after'); yield* ring(-1, 2); yield* H.still('fx' + k + '-behind-3.8s-after'); snap('after');
          H.key('KeyX', false); yield* ring(1.5, 2.2); yield* ring(0, 1.2); keys(false, false);
          H.key('KeyC', true); yield* H.drag(-88, 6, 0.5);
          F.skimFx.force = sets[k].force ?? 0.12;
          yield* hold(0.7); yield* H.still('fx' + k + '-side-while-touching'); yield* hold(0.8);
          F.skimFx.force = 0;
          yield* hold(0.5); yield* H.still('fx' + k + '-side-0.5s-after');
          H.key('KeyC', false); yield* H.wait(0.5);
          end();
          // what is left on the water, seen from above: placed 45 m up and 260 m to one side of the middle of the stretch she
          // touched, flying across it at right angles (the first forced stretch: from zFrom to zTo at x 20)
          begin('fx' + k + '-above', { kmh: cfg.kmh[0], height: 45, x: 20 - 260, z: (zFrom + zTo) / 2 });
          fl.cmd.aim.x = 1; fl.cmd.aim.y = 0; fl.cmd.aim.z = 0; core.s.chi = Math.PI / 2;
          F.place({ x: 20 - 260, z: (zFrom + zTo) / 2, psi: Math.PI / 2, height: 45, kmh: cfg.kmh[0], throttle: 0.4, stillAir: true });
          yield* H.wait(0.2); P.touchedZ = [r2(zFrom, 0), r2(zTo, 0)];
          yield* ring(3, 2.0); snap('above:150m-before'); yield* H.still('fx' + k + '-above-150m-before');
          yield* ring(3, 1.2); snap('above:80m-before'); yield* H.still('fx' + k + '-above-80m-before');
          yield* ring(3, 0.8); snap('above:35m-before'); yield* H.still('fx' + k + '-above-35m-before');
          end();
        }
        Object.assign(F.skimFx, own);
        return 'fx';
      }
      // ---- (--variant=survey) the sea itself: flown level four metres up from inside the bay out to sea, and nothing else.
      // The trace then holds the sea's height under her keel all the way (her height less her keel's clearance)
      if (cfg.variant === 'survey') {
        begin('survey', { kmh: cfg.kmh[0], z: 110, height: 4 });
        yield* H.wait(0.2); snap('start');
        for (let i = 0; i < 12; i++) { yield* ring(0, 3); snap('z' + Math.round(core.s.z)); }
        end();
        return 'survey';
      }
      // (the first pass begins inside the bay, the float astern, and runs out through its mouth; the next out at sea)
      { let n = 0; for (const kmh of cfg.kmh) yield* whole('pass' + kmh, kmh, { film: true, z: n++ === 0 ? 150 : 900 }); }
      // ---- the ground assistance off: the same gentle touch. As it was, this is 04's hard arrival at the first speed and its crash at the second
      if (want('noassist')) for (const kmh of cfg.kmh) {
        F.set({ groundAssist: false });
        begin('noassist' + kmh, { kmh, height: 2.5, intent: 'either' });
        yield* H.wait(0.2); yield* ring(0, 2);
        const t = yield* ring((0.5 / Math.max(fl.air.V, 20)) / DEG, 14, () => wetNow() || st().c.mode !== 'air');
        snap(t ? 'noassist:touch' : 'noassist:none'); yield* ring((0.5 / Math.max(fl.air.V, 20)) / DEG, 1.5); snap('noassist:held'); yield* H.still('noassist' + kmh);
        if (st().c.mode === 'air') { yield* ring(-2, 2.5); snap('noassist:away'); } else yield* H.wait(3.5);
        end();
        F.set({ groundAssist: true });
        if (st().c.mode !== 'air') { yield* H.until((x) => x.c.phase === 'aboard' || x.c.phase === 'free', 12, 'back from the arrival'); }
      }
      // ---- not a skim: flown into the sea at ten degrees with the assistance off. 04's rule decides, as it always did
      if (want('unsafe')) {
        F.set({ groundAssist: false });
        begin('unsafe' + cfg.kmh[cfg.kmh.length - 1], { kmh: cfg.kmh[cfg.kmh.length - 1], height: 40, intent: 'destroy' });
        yield* H.wait(0.2); yield* ring(0, 1.5);
        yield* ring(10, 14, () => st().c.mode !== 'air' || !!st().c.wreck);
        snap('unsafe:met'); yield* H.wait(0.4); yield* H.still('unsafe'); yield* H.wait(3.2);
        end();
        F.set({ groundAssist: true });
      }
      // ---- the same brush at other frame rates (the script's own clock)
      if (want('cadences')) { const was = cfg.cadence; for (const c of ['30', '120', 'uneven']) { cfg.cadence = c; yield* brush('at-' + c, cfg.kmh[0]); } cfg.cadence = was; }
      // ---- in the other preset, and by direct controls (the stick: keys S and W are the lever's, so the lever is left where it is put)
      if (want('modes')) {
        const other = cfg.preset === 'arcade' ? 'realistic' : 'arcade';
        F.set({ preset: other }); yield* brush(other, cfg.kmh[0]); F.set({ preset: cfg.preset });
        F.set({ profile: 'direct' });
        begin('direct' + cfg.kmh[0], { kmh: cfg.kmh[0], height: 1.5 });
        yield* H.wait(0.3);
        // (direct controls: the up arrow is stick forward, the down arrow stick back. A key is the whole stick, on its way there
        // at six a second, so it is PRESSED AND LET GO as a hand does it: never under a twentieth of a second nor over three
        // tenths, about five times a second at most, for as much change of her sink as is wanted. Until 2026-12-22 this was
        // one frame in eight, which no hand can do and which never brought her down: `direct:none` in every run, and it passed)
        {
          const perStick = () => 9.81 * (fl.H.elevUp / Math.max(fl.air.trim, 0.5 * DEG)), tap = { code: null, until: 0, next: 0 };
          const letGo = () => { if (tap.code) { H.key(tap.code, false); tap.code = null; } };
          const to = (vy) => { const want = ((vy - fl.air.v.y) * 0.7) / perStick(); if (tap.code) { if (W2.t >= tap.until) { H.key(tap.code, false); tap.code = null; tap.next = W2.t + 0.14; } return; } if (W2.t < tap.next || Math.abs(want) < 0.00625) return; tap.code = want > 0 ? 'ArrowDown' : 'ArrowUp'; tap.until = W2.t + Math.max(0.05, Math.min(0.3, Math.sqrt(Math.abs(want) / 5))); H.key(tap.code, true); };
          const dEnd = W2.t + 25; let touchedD = false;
          while (W2.t < dEnd && st().c.mode === 'air') { if (wetNow()) touchedD = true; to(-Math.min(3, 0.5 + 0.5 * Math.max(clr() - 1.5, 0))); watch(); if (touchedD && (fl.skim.wetT > 0.6 || fl.skim.contacts >= 3)) break; yield; }
          letGo();
          snap(touchedD ? 'direct:touch' : 'direct:none'); yield* H.still('direct');
          const aEnd = W2.t + 2.2; while (W2.t < aEnd && st().c.mode === 'air') { to(3); watch(); yield; }
          letGo(); snap('direct:away');
        }
        end();
        // ---- and by the mouse joystick: the mouse is the stick, and the stick stays where it is put. Moved in whole counts, no
        // more than six a frame, for a sink of about half a metre a second until she touches; then drawn back, and away
        F.set({ profile: 'mouseJoystick' });
        begin('joystick' + cfg.kmh[0], { kmh: cfg.kmh[0], height: 1.5 });
        yield* H.wait(0.3);
        {
          const pos = F.controls.stickPos, kS = 0.004 * (F.settings.stickSensitivity || 1), perStick = () => 9.81 * (fl.H.elevUp / Math.max(fl.air.trim, 0.5 * DEG));
          const to = (vy) => { const py = Math.max(-0.3, Math.min(0.3, (vy - fl.air.v.y) / 0.6 / perStick())), px = Math.max(-0.3, Math.min(0.3, -fl.air.phi * 1.6 - fl.air.pRate * 0.35)); const dy = Math.max(-6, Math.min(6, Math.round((py - pos.y) / kS))), dx = Math.max(-6, Math.min(6, Math.round((px - pos.x) / kS))); if (dx || dy) F.mouse(dx, dy); };
          const jEnd = W2.t + 20; let touchedJ = false;
          while (W2.t < jEnd && st().c.mode === 'air') { if (wetNow()) touchedJ = true; to(-0.5); watch(); if (touchedJ && (fl.skim.wetT > 0.6 || fl.skim.contacts >= 3)) break; yield; }
          snap(touchedJ ? 'joystick:touch' : 'joystick:none'); yield* H.still('joystick');
          const aEnd = W2.t + 2.2; while (W2.t < aEnd && st().c.mode === 'air') { to(3); watch(); yield; }
          snap('joystick:away');
          for (let i = 0; i < 60 && (Math.abs(pos.x) > 0.004 || Math.abs(pos.y) > 0.004); i++) { F.mouse(Math.max(-12, Math.min(12, Math.round(-pos.x / kS))), Math.max(-12, Math.min(12, Math.round(-pos.y / kS)))); yield; }
        }
        end();
        F.set({ profile: 'mouseAim' });
      }
      // ---- rougher seas (the game's own presets): crest after crest
      for (const label of cfg.seas) {
        R['sea:' + label] = sea(label);
        yield* H.wait(4);   // (the sea takes a few seconds to become what was asked for)
        begin('sea-' + label, { kmh: cfg.kmh[0], height: 3.5, intent: 'either' });
        yield* H.wait(0.2); yield* ring(0, 2.5);
        // the ring a little under level flight for ten seconds: down onto the crests
        const t = yield* ring(0.5, 12, wetNow); snap(t ? 'crests:first' : 'crests:none');
        yield* ring(0.5, 2); yield* H.still('sea-' + label + '-crests'); yield* ring(0.5, 3); yield* H.still('sea-' + label + '-crests-2'); yield* ring(0.5, 4); snap('crests:after-ten-seconds');
        // and held level a metre and a half up: dry
        yield* ring(-1.5, 1.5); const c0 = fl.skim.contacts; yield* ring(0, 4); snap('over-the-crests'); P.contactsWhileHeldOver = fl.skim.contacts - c0;
        end();
      }
      // ---- the two racers: each float its own trail
      if (want('racers')) for (const other of ['s6b', 'mc72']) {
        if (other === plane) continue;
        A.fleet.leave(true); yield* H.wait(0.6); A.fleet.board(other); yield* H.wait(1.2); use(other);
        const k1 = Math.round(1.8 * core.A.stall * 3.6);
        yield* brush(other + '-' + k1, k1, { still: true });
        // (and a look back at her two trails)
        H.key('KeyX', true); yield* H.wait(0.7); yield* H.still(other + '-wake-behind'); H.key('KeyX', false); yield* H.wait(0.5);
      }
      keys(false, false);
      return 'skim';
    }
    H.key('KeyW', true); yield* H.wait(1.7); H.key('KeyW', false);
    if (!(yield* H.until((x) => x.c.phase === 'free', 60, 'cast off'))) throw new Error('never cast off');
    H.mark('cast-off');
    const stall = st().c.stallKmh;

    // ---- taxi: part throttle, two small corrections of the heading
    H.key('KeyS', true); yield* H.until((x) => x.f.throttle <= 0.36, 6, 'lever back to a third'); H.key('KeyS', false);
    yield* H.film('takeoff', true);
    H.mark('taxi');
    yield* H.wait(2.0);
    if (aimHand) { yield* H.drag(6, 0, 0.5); yield* H.wait(1.5); yield* H.drag(-6, 0, 0.5); yield* H.wait(1.5); } else yield* H.wait(4.0);
    yield* H.still('taxi');

    // ---- the run: the lever held until it is open, up to flying speed, the ring lifted
    H.mark('run');
    H.key('KeyW', true); yield* H.until((x) => x.f.throttle >= 0.98, 8, 'lever open'); H.key('KeyW', false);
    yield* H.until((x) => x.c.kmh > stall * 0.6, 60, 'speed on the water');
    yield* H.still('run');
    if (cfg.piece === 'owner') {
      // one owner of the camera and of the renderer's settings at a time: fast on the water with this layer flying her,
      // then left for the dolphin, with C held as the dolphin's own key
      const app = window.__app, snap = () => ({ flightCamera: !!st().f.camera, on: !!st().f.on, fov: Math.round(app.camera.fov * 10) / 10, shadowPeriods: app.shadows && app.shadows.periods ? [...app.shadows.periods] : null, mode: app.playerMode, craft: A.fleet.active ? A.fleet.active.id : null, freeLook: !!F.controls.freeLook, rows: F.trace.rows.length });
      const R = { moored: snap() };
      yield* H.until((x) => x.c.kmh > 60, 60, 'fast on the water');
      R.fastOnTheWater = snap();
      H.key('KeyC', true); yield* H.drag(60, 0, 0.4); R.lookingAboard = snap(); H.key('KeyC', false); yield* H.wait(0.8);
      A.fleet.leave(true);
      yield* H.wait(1.0);
      R.left = snap();
      const rows0 = F.trace.rows.length, aim0 = st().f.aim ? { ...st().f.aim } : null;
      H.key('KeyC', true); yield* H.wait(0.2);
      R.dolphinHoldingC = { ...snap(), engineSeesC: app.input.down('KeyC'), flightRowsAdded: F.trace.rows.length - rows0, aimMoved: JSON.stringify(st().f.aim || null) !== JSON.stringify(aim0) };
      yield* H.wait(1.0); H.key('KeyC', false); yield* H.wait(0.5);
      R.after = snap();
      window.__WTT.owner = R;
      return 'owner';
    }
    if (cfg.piece === 'paused') {
      // a card that pauses the game, opened while she is being flown: what the mouse does behind it must not reach the
      // aim, then or afterwards (07's request of 2026-12-20). The state's aim is rounded to a hundredth of a radian;
      // 600 counts are far more than that
      yield* H.until((x) => x.c.kmh > 60, 60, 'fast on the water');
      const aimOf = () => (st().f.aim ? { ...st().f.aim } : null), off = (a, b) => (a && b ? Math.round(Math.hypot(a.psi - b.psi, a.elev - b.elev) * 1000) / 1000 : null);
      const R = { before: aimOf(), leverBefore: st().f.throttle };
      A.kernel.hud.card.show({ kind: 'wt-paused', pauses: true, plain: { title: 'A card that pauses the game (wt-trace)' } });
      yield* H.wait(0.2);
      R.cardOpen = { open: A.kernel.hud.card.open, pauses: A.kernel.hud.card.pauses, flightCamera: !!st().f.camera };
      H.key('KeyS', true);                                        // the lever's key held behind the card as well
      for (let i = 0; i < 30; i++) { F.mouse(20, -6); yield; }
      H.key('KeyS', false);
      R.behindTheCard = aimOf(); R.leverBehindTheCard = st().f.throttle;
      A.kernel.hud.card.close();
      yield* H.wait(0.5);
      R.after = aimOf();
      R.cardClosed = { open: A.kernel.hud.card.open, flightCamera: !!st().f.camera };
      R.aimMovedBehindTheCardRad = off(R.before, R.behindTheCard); R.aimMovedAfterwardsRad = off(R.before, R.after);
      // and the hand still reaches her once the card is gone
      yield* H.drag(8, 0, 0.3); yield* H.wait(0.2);
      R.aimMovedByTheHandAfterwardsRad = off(R.after, aimOf());
      window.__WTT.paused = R;
      return 'paused';
    }
    if (cfg.piece === 'shadow') {
      // eight frames running at speed on the water; off the water and held low with the ring on the horizon, eight more
      // in the chase view and eight in the close one. Nothing else: the frames are for laying beside each other
      yield* H.until((x) => x.c.kmh > stall * 1.0, 90, 'speed for the shadow frames');
      H.mark('shadow-run'); for (let i = 1; i <= 8; i++) { yield* H.still('shadow-run-' + i); yield; }
      yield* H.until((x) => x.c.kmh > stall * 1.12, 90, 'flying speed');
      yield* H.drag(0, 5, 0.4);
      if (!(yield* H.until((x) => x.c.mode === 'air' && x.c.height > 1.5, 60, 'off the water'))) throw new Error('never left the water');
      yield* H.elevTo(0.5, 0.4); yield* H.wait(2.5);
      H.mark('shadow-low'); for (let i = 1; i <= 8; i++) { yield* H.still('shadow-low-' + i); yield; }
      yield* H.tap('KeyV'); yield* H.wait(1.2);
      H.mark('shadow-close'); for (let i = 1; i <= 8; i++) { yield* H.still('shadow-close-' + i); yield; }
      yield* H.tap('KeyV'); yield* H.tap('KeyV'); yield* H.wait(0.8);
      yield* H.drag(55, 0, 0.4); yield* H.wait(1.3);
      H.mark('shadow-banked'); for (let i = 1; i <= 8; i++) { yield* H.still('shadow-banked-' + i); yield; }
      return 'shadow';
    }
    if (!(yield* H.until((x) => x.c.kmh > stall * 1.12, 90, 'flying speed'))) throw new Error('never reached flying speed');
    H.mark('rotate');
    // (the stick eased back: the ring lifted; or the mouse drawn back a hundred and thirty counts over half a second, a little
    // over half the stick; or the down arrow, which is the whole stick, held until she is off)
    if (aimHand) yield* H.drag(0, cfg.piece === 'takeoff' && cfg.variant === 'steep' ? 32 : 9, 0.5);
    else if (cfg.profile === 'mouseJoystick') { for (let i = 0; i < 26; i++) { F.mouse(0, 5); yield; } }
    else H.key('ArrowDown', true);
    if (!(yield* H.until((x) => x.c.mode === 'air' && x.c.height > 0.5, 40, 'off the water'))) throw new Error('never left the water');
    if (cfg.profile === 'direct') H.key('ArrowDown', false);
    H.mark('liftoff');
    yield* H.still('liftoff');
    if (aimHand) {
      yield* H.wait(1.2);
      yield* H.still('liftoff-1s');
      // ---- ease into a climb, then steepen it
      H.mark('climb-ease');
      yield* H.drag(0, 4, 1.0); yield* H.wait(3.0);
      yield* H.still('climb-eased');
    }
    if (cfg.piece === 'water') {
      // ---- open water (2026-12-22): flown from the take-off above (no placing), by the mouse and the lever's keys, with
      // the profile, preset and assistance the page came up with. --kmh is the speed flown at; --throttle is how the
      // lever is worked (hold: kept on the speed; full; closed: shut before she is brought down); --variant is what is
      // done (graze, increase, dive, closed, slow, destroy). Every thing the piece is FOR is an assertion: a run in
      // which she never touched the water is a failure, whatever else it shows. What happened is in result.water.
      const W2 = window.__WTT, COUNT = 0.0022, R = W2.water = { setup: null, asserts: [], phases: [], timeline: [], contacts: [], crashes: [], alightings: [] };
      const r2 = (x, d = 2) => Math.round(x * 10 ** d) / 10 ** d;
      const fl = F.flyers().find((x) => x.id === plane).flyer, core = A.fleet.active.core, K = fl.skim;
      const stallK = core.A.stall * 3.6, kmhWant = Number(cfg.kmh[0]), V = () => fl.air.V * 3.6;
      const elev = () => Math.asin(Math.max(-1, Math.min(1, fl.cmd.aim.y))) / DEG;
      const clr = () => (fl.rigid && K.clearance < 90 ? K.clearance : core.s.y - core.env.waterH + core.spec.ride - core.spec.draft);
      const flying = () => { const c = st().c; return c.mode === 'air' && !c.wreck; };
      const level = () => { const v = Math.max(fl.air.V, 20); return core.A.W / (0.5 * 1.225 * v * v * core.a.wingArea * core.A.clAlpha) / DEG - 2; };
      const bus = () => (A.state(['bus']).bus || []).map((e) => e.type + (e.data && e.data.what ? ':' + e.data.what : '') + (e.type === 'flight:skim' ? (e.data.on ? ':on' : ':off') : '')).filter((e) => /^(craft:(alight|takeoff|mishap)|flight:skim)/.test(e));
      const arrivals = () => bus().filter((e) => !e.startsWith('flight:skim'));
      /** what 04 has counted since a phase began (its own counters: the bus keeps only its last few events, and a run of skims fills it) */
      const since = (s0) => { const s1 = core.stats, out = []; if (s1.flights > s0.flights) out.push('craft:takeoff'); if (s1.alightings > s0.alightings) out.push('craft:alight'); if (s1.firm > s0.firm) out.push('craft:alight:hard'); if (s1.mishaps > s0.mishaps) out.push('craft:mishap'); return out; };
      const ask = (name, ok, detail) => { R.asserts.push({ name, ok: !!ok, detail }); H.say((ok ? 'ok   ' : 'FAIL ') + name); };
      let wKey = false, sKey = false, lev = cfg.throttle || 'hold', speed = kmhWant, Ph = null;
      const keys = (w, s2) => { if (w !== wKey) { wKey = w; H.key('KeyW', w); } if (s2 !== sKey) { sKey = s2; H.key('KeyS', s2); } };
      const lever = () => { const v = V(), thr = fl.cmd.throttle; if (lev === 'full') keys(thr < 0.985, false); else if (lev === 'closed') keys(false, thr > 0.005); else keys(v < speed - 3 && thr < 0.985, v > speed + 4 && thr > 0.03); };
      // ---- what a phase keeps: every frame of it is looked at
      const watch = () => {
        if (!Ph) return;
        const a = fl.air, c = clr(); Ph.frames++;
        if (flying() && c < Ph.lowestM) Ph.lowestM = c;
        if (K.wet && fl.rigid) {
          Ph.wetFrames++;
          if (!Ph.first) Ph.first = { afterS: r2(W2.t - Ph.t0), kmh: r2(V(), 1), timesStall: r2(V() / stallK), sinkMs: r2(-a.v.y), metAtMs: r2(K.hit), ringUnderHorizonDeg: r2(-elev(), 1), throttle: r2(fl.cmd.throttle), fuselageDeg: r2(a.theta / DEG - 2, 1), bankDeg: r2(a.phi / DEG, 1), waveFace: r2(K.face, 3), heldOffShare: r2(1 - fl.inst.open) };
          if (K.load > Ph.pushMostW) Ph.pushMostW = K.load; if (K.depth > Ph.deepestM) Ph.deepestM = K.depth; if (K.hit > Ph.metMostMs) Ph.metMostMs = K.hit;
        }
        if (a.n > Ph.gMost) Ph.gMost = a.n; if (-a.v.y > Ph.sinkMostMs) Ph.sinkMostMs = -a.v.y;
        if (fl.inst.limiter === 'ground') Ph.assistFrames++; if (fl.inst.ground > Ph.assistMost) Ph.assistMost = fl.inst.ground; if (fl.inst.open < Ph.openLeast) Ph.openLeast = fl.inst.open;
        if (fl.clear < Ph.clearLeast) Ph.clearLeast = fl.clear;
        const sk = st().f.skim; if (sk && sk.wake) Ph.wakeFrames++;
      };
      /** a phase, and what it means for her: 'survive' (she is to fly on: a crash in it was not meant), 'destroy' (it is flown
       *  to wreck her: no crash in it is a failure) or 'either' (a measurement: what becomes of her is recorded, not asserted) */
      const phase = (name, expect = 'survive') => { Ph = { name, expect, t0: W2.t, frames: 0, wetFrames: 0, first: null, lowestM: 99, pushMostW: 0, deepestM: 0, metMostMs: 0, gMost: 0, sinkMostMs: -99, assistFrames: 0, assistMost: 0, openLeast: 1, clearLeast: 1, wakeFrames: 0, c0: K.contacts, d0: fl.damage.airframe, v0: V(), thr0: fl.cmd.throttle, s0: { ...core.stats } }; H.mark('water:' + name); return Ph; };
      const close = () => {
        const p = Ph; Ph = null; if (!p) return null;
        const out = { name: p.name, expect: p.expect, seconds: r2(W2.t - p.t0), kmh: [r2(p.v0, 1), r2(V(), 1)], throttle: [r2(p.thr0), r2(fl.cmd.throttle)], lowestM: r2(p.lowestM, 3), contacts: Math.max(K.contacts - p.c0, p.first ? 1 : 0), wetS: r2(p.wetFrames * dtMean()), first: p.first, metMostMs: r2(p.metMostMs), pushMostW: r2(p.pushMostW), deepestCm: r2(p.deepestM * 100, 1), gMost: r2(p.gMost), sinkMostMs: r2(p.sinkMostMs),
          assistance: { framesLimiting: p.assistFrames, shareMost: r2(p.assistMost), heldOffMost: r2(1 - p.openLeast), openWaterLeast: r2(p.clearLeast) }, wakeFedFrames: p.wakeFrames, damage: [r2(p.d0), r2(fl.damage.airframe)], lostToWaterKmh: r2(K.speedLost * 3.6), mode: st().c.mode, wreck: !!st().c.wreck, events: since(p.s0) };
        R.phases.push(out); return out;
      };
      const dtMean = () => (W2.i > 0 ? W2.t / W2.i : 1 / 60);
      // ---- every contact and every ending, whatever the script is doing at the time (the driver calls this once a frame).
      // A contact is from her first wet step to an eighth of a second dry; what is SEEN of it is the spray thrown (drops)
      // and the times the ocean's wake was fed. An ending is counted by 04's own counters, and is given the phase it
      // happened in and what that phase meant: a crash in a phase that did not mean one is `meant: false`
      const fxN = () => { const k2 = st().f.skim || {}; return [k2.sprayDrops || 0, k2.wakeFed || 0]; };
      const handNow = () => (cfg.profile === 'mouseAim' ? { ringUnderHorizonDeg: r2(-elev(), 1) } : { stickBack: r2(fl.cmd.stick.pitch), stickRight: r2(fl.cmd.stick.roll) });
      const splash0 = (st().f.skim || {}).splashes || 0;
      let Ct = null, lastClr = 99, lastT = W2.t, prev = null, ended = 0, dryDamage = fl.damage.airframe, counted = { alightings: core.stats.alightings, firm: core.stats.firm, mishaps: core.stats.mishaps };
      W2.each = () => {
        // (wet at this frame, or wet and dry again inside it: a contact shorter than a frame is still a contact)
        const a = fl.air, wet = fl.rigid && (K.wet || K.dryT < 0.02), fly = flying(), dtF = W2.t - lastT; lastT = W2.t;
        if (wet && !Ct) Ct = { n: R.contacts.length + 1, phase: Ph ? Ph.name : '', expect: Ph ? Ph.expect : 'survive', t: r2(W2.t), strip: null, kmh: r2(V(), 1), timesStall: r2(V() / stallK), sinkMs: r2(-a.v.y), metAtMs: r2(K.hit), keelBeforeM: r2(lastClr), throttle: r2(fl.cmd.throttle), bankDeg: r2(a.phi / DEG, 1), fuselageDeg: r2(a.theta / DEG - 2, 1), ...handNow(), waveFace: r2(K.face, 3), wetS: 0, pushMostW: 0, deepestCm: 0, gMost: 0, bankMostDeg: 0, d0: dryDamage, n0: fxN() };
        // (the word in the strip beside her name, a few frames into the contact: 04's status as the page shows it)
        if (Ct && wet && Ct.strip === null && Ct.wetS > 0.05) Ct.strip = st().c.status || '';
        if (Ct && wet) { Ct.wetS += dtF; if (Math.max(K.load, K.peak) > Ct.pushMostW) Ct.pushMostW = Math.max(K.load, K.peak); if (K.depth * 100 > Ct.deepestCm) Ct.deepestCm = K.depth * 100; if (a.n > Ct.gMost) Ct.gMost = a.n; if (Math.abs(a.phi / DEG) > Ct.bankMostDeg) Ct.bankMostDeg = Math.abs(a.phi / DEG); if (K.hit > Ct.metAtMs) Ct.metAtMs = r2(K.hit); }
        if (Ct && (!fly || (!wet && K.dryT > 0.12))) {
          const n1 = fxN(), c2 = st().c;
          Ct.wetS = r2(Ct.wetS); Ct.pushMostW = r2(Ct.pushMostW); Ct.deepestCm = r2(Ct.deepestCm, 1); Ct.gMost = r2(Ct.gMost); Ct.bankMostDeg = r2(Ct.bankMostDeg, 1);
          Ct.lostToWaterKmh = r2(K.speedLost * 3.6); Ct.kmhAfter = r2(V(), 1); Ct.damageAdded = r2(fl.damage.airframe - Ct.d0, 3); Ct.damageAfter = r2(fl.damage.airframe, 3);
          Ct.sprayDrops = n1[0] - Ct.n0[0]; Ct.wakeFed = n1[1] - Ct.n0[1];
          Ct.outcome = fly ? 'flew on' : c2.wreck ? 'wrecked' : 'on the water'; Ct.crash = K.crash || '';
          delete Ct.d0; delete Ct.n0; if (!fly) ended = Ct.n; R.contacts.push(Ct); Ct = null;
        }
        const s1 = core.stats;
        if (s1.mishaps > counted.mishaps) R.crashes.push({ t: r2(W2.t), phase: Ph ? Ph.name : '', expect: Ph ? Ph.expect : 'survive', meant: !!Ph && Ph.expect !== 'survive', cause: K.crash || "04's own rule", contact: ended || null, before: prev });
        if (s1.alightings > counted.alightings) R.alightings.push({ t: r2(W2.t), phase: Ph ? Ph.name : '', hard: s1.firm > counted.firm, before: prev });
        counted = { alightings: s1.alightings, firm: s1.firm, mishaps: s1.mishaps };
        if (!wet) { lastClr = clr(); dryDamage = fl.damage.airframe; }
        if (fly) prev = { kmh: r2(V(), 1), sinkMs: r2(-a.v.y), keelM: r2(clr()), pushW: r2(K.load), deepCm: r2(K.depth * 100, 1), bankDeg: r2(a.phi / DEG, 1), fuselageDeg: r2(a.theta / DEG - 2, 1), throttle: r2(fl.cmd.throttle), g: r2(a.n), ...handNow() };
      };
      // ---- an unsteady hand (--hand=rough): the ring wanders a degree or two up and down and four or five from side to side,
      // slowly, the same way every run (--seed moves it). Nothing is corrected for it: she touches when it brings her down
      const rough = cfg.hand === 'rough', seedPh = Number(cfg.seed || 1) * 1.7;
      const wander = () => { const t = W2.t * 2 * Math.PI; return { v: 1.1 * Math.sin(0.29 * t + seedPh) + 0.6 * Math.sin(0.83 * t + 2.3 * seedPh), h: 3.5 * Math.sin(0.11 * t + 0.7 * seedPh) + 1.5 * Math.sin(0.37 * t + 1.9 * seedPh) }; };
      let sideGiven = null;
      /** the ring brought to `e` degrees under the HORIZON (a quarter of what is left to go, each frame) and held, the lever worked, for `seconds` or until `stop` */
      const ring = function* (e, seconds, stop) {
        const end = W2.t + seconds;
        while (W2.t < end) {
          lever(); const w = rough ? wander() : null, want = (typeof e === 'function' ? e() : e) + (w ? w.v : 0);
          let dx = 0; if (w) { if (sideGiven === null) sideGiven = w.h; dx = ((w.h - sideGiven) * DEG) / COUNT; sideGiven = w.h; }
          F.mouse(dx, (-((-want - elev()) * DEG) / COUNT) * 0.25);
          watch();
          if (stop && stop()) return true;
          if (!flying()) return false;
          yield;
        }
        return false;
      };
      // ---- the stick (the other two profiles). Direct controls: the arrow keys and A / D. A key is the whole stick, on its
      // way there at six a second, so it is PRESSED AND LET GO as a hand does it: never for less than a twentieth of a
      // second nor more than three tenths, never more than about five times a second. Mouse joystick: the mouse, in whole counts, no more than
      // fourteen a frame. Either way the hand does what a pilot's does: it looks at how fast she is coming down and at
      // her wings, and moves the stick for them
      const stickPerG = () => 9.81 * (fl.H.elevUp / Math.max(fl.air.trim, 0.5 * DEG));        // m/s2 of vertical acceleration for the whole stick
      const mkTap = (plus, minus) => ({ plus, minus, code: null, until: 0, next: 0 });
      const pitchKeys = mkTap('ArrowDown', 'ArrowUp'), rollKeys = mkTap('KeyD', 'KeyA');
      /** one key press that gives about `want` of (the axis x seconds): a press of T seconds is 5 T^2 of it (up at 6 a second, back at 9) */
      const tapper = (S, want) => {
        if (S.code) { if (W2.t >= S.until) { H.key(S.code, false); S.code = null; S.next = W2.t + 0.14; } return; }
        if (W2.t < S.next || Math.abs(want) < 0.5 * 5 * 0.05 * 0.05) return;
        S.code = want > 0 ? S.plus : S.minus; S.until = W2.t + Math.max(0.05, Math.min(0.3, Math.sqrt(Math.abs(want) / 5))); H.key(S.code, true);
      };
      const letGo = () => { for (const S of [pitchKeys, rollKeys]) { if (S.code) { H.key(S.code, false); S.code = null; } } };
      /** one frame of the hand on the stick: her vertical speed brought to `vyW` m/s and her bank to `bankW` degrees; or (`push`) the stick simply held that far forward */
      const stickFrame = (vyW, bankW = 0, push = 0) => {
        const a = fl.air, w = rough ? wander() : null;
        const vyWant = vyW + (w ? w.v * 0.35 : 0), bankWant = (bankW + (w ? w.h * 0.9 : 0)) * DEG;
        if (cfg.profile === 'mouseJoystick') {
          const pos = F.controls.stickPos, k = 0.004 * (F.settings.stickSensitivity || 1), most = 14;
          const py = push ? -push : Math.max(-0.5, Math.min(0.5, (vyWant - a.v.y) / 0.6 / stickPerG())), px = Math.max(-0.4, Math.min(0.4, (bankWant - a.phi) * 1.6 - a.pRate * 0.35));
          const dx = Math.max(-most, Math.min(most, Math.round((px - pos.x) / k))), dy = Math.max(-most, Math.min(most, Math.round((py - pos.y) / k)));
          if (dx || dy) F.mouse(dx, dy);
        } else {
          if (push) { if (pitchKeys.code !== 'ArrowUp') { letGo(); pitchKeys.code = 'ArrowUp'; pitchKeys.until = 1e9; H.key('ArrowUp', true); } }
          else tapper(pitchKeys, ((vyWant - a.v.y) * 0.7) / stickPerG());
          tapper(rollKeys, ((bankWant - a.phi) * 0.7 - a.pRate * 0.15) / 1.6);
        }
      };
      /** the stick flown for `seconds` or until `stop`: to a height over the water (`metres`), at a vertical speed (`vy`), or
       *  brought DOWN (`down`, m/s: that sink near the water, and faster the higher she is, to three metres a second: a
       *  touch by the stick throws her up, and a hand brings her back at more than a crawl), wings at `bank` */
      const stick = function* (o, seconds, stop) {
        const end = W2.t + seconds;
        while (W2.t < end) {
          lever(); stickFrame(o.metres !== undefined ? Math.max(-3, Math.min(3, (o.metres - clr()) * 0.6)) : o.down !== undefined ? -Math.min(3, o.down + 0.5 * Math.max(clr() - 1.5, 0)) : o.vy ?? 0, o.bank ?? 0, o.push ?? 0);
          watch();
          if (stop && stop()) return true;
          if (!flying()) return false;
          yield;
        }
        return false;
      };
      /** every crash is one that was meant, or the run has failed; and the hands are taken off */
      const finish = () => {
        const not = R.crashes.filter((c) => !c.meant);
        ask('no crash but those that were meant (a phase flown to wreck her, or one that only measures)', not.length === 0, { crashes: R.crashes.map((c) => ({ t: c.t, phase: c.phase, expect: c.expect, meant: c.meant, cause: c.cause, kmh: c.before && c.before.kmh, sinkMs: c.before && c.before.sinkMs })) });
        // (what is DRAWN of a wreck: the page counts the splashes it threw. A build before 2026-12-22's has no such count)
        const sk = st().f.skim || {};
        if (R.crashes.length && sk.splashes !== undefined) ask('every wreck in the sea threw up its splash', sk.splashes - splash0 >= R.crashes.length, { wrecks: R.crashes.length, splashes: sk.splashes - splash0 });
        const wreckers = R.phases.filter((x) => x.expect === 'destroy');
        if (wreckers.length) ask('every phase flown to wreck her did', wreckers.every((x) => x.events.some((e) => e.includes('mishap'))), wreckers.map((x) => ({ phase: x.name, events: x.events })));
        keys(false, false); letGo();
        return 'water';
      };
      /** level at a height over the water (the ring worked about where it rides in level flight) until `stop` or for `seconds` */
      const hold = function* (metres, seconds, stop) { return yield* ring(() => -(level() + Math.max(-3, Math.min(4, (metres - clr()) * 0.3 - fl.air.v.y * 0.9))), seconds, stop); };
      const wetNow = () => fl.rigid && (K.wet || K.dryT < 0.1);
      R.setup = { build: null, url: location.search, profile: st().f.profile, preset: st().f.preset, scheme: st().f.scheme, conventional: st().f.on, groundAssist: fl.groundAssist, openWaterRule: fl.skimOn, stallKmh: r2(stallK, 1), sea: window.__app.fft && window.__app.fft.local ? { wind: window.__app.fft.local.windSpeed } : null, kmh: kmhWant, throttle: lev, variant: cfg.variant || 'graze' };
      R.setup.hand = cfg.hand || 'steady'; R.setup.paint = W2.paint || null;
      ask(`she is flown by this layer with ${{ mouseAim: 'Mouse Aim', direct: 'Direct controls', mouseJoystick: 'the Mouse joystick' }[cfg.profile]}, the ground assistance ON and the open-water rule in`, st().f.on && st().f.profile === cfg.profile && fl.groundAssist === true && fl.skimOn === true && fl.rigid, R.setup);
      // ---- level off low and get the speed
      const settle = function* (metres, kmh, mode) {
        speed = kmh; lev = mode; let good = 0;
        const there = () => { const okV = mode === 'full' ? fl.cmd.throttle > 0.97 && W2.t - tSet > 10 : mode === 'closed' ? fl.cmd.throttle < 0.01 : Math.abs(V() - kmh) < 6; good = okV && Math.abs(clr() - metres) < 1.5 ? good + 1 : 0; return good > 45; };
        if (cfg.profile === 'mouseAim') yield* hold(metres, 45, there); else yield* stick({ metres }, 70, there);
      };
      let tSet = W2.t;
      const variant = cfg.variant && cfg.variant !== '' ? String(cfg.variant) : 'graze', modeIn = lev === 'closed' ? 'hold' : lev;
      const slow = kmhWant < 1.45 * stallK;
      phase('settle'); tSet = W2.t; yield* settle(variant === 'dive' ? 70 : 12, kmhWant, modeIn); close();
      if (!flying()) { ask('she is flying, low and at her speed, before anything is tried', false, { mode: st().c.mode }); return finish(); }
      // (--seaAfter: the sea is changed once she is up, by the page's own button. She cannot cast off from her float in a
      // storm, and nobody would: the take-off is made on the sea the page came up with, the meeting on the one asked for)
      if (cfg.seaAfter) {
        const el = [...document.querySelectorAll('button, [role=button], .preset, li, div')].find((e) => e.children.length <= 2 && (e.textContent || '').trim().toLowerCase() === String(cfg.seaAfter).toLowerCase());
        const before = window.__app.fft && window.__app.fft.local ? window.__app.fft.local.windSpeed : null; if (el) el.click();
        phase('sea-change'); if (aimHand) yield* hold(12, 14); else yield* stick({ metres: 12 }, 14); close();
        R.setup.seaAfter = { asked: cfg.seaAfter, found: !!el, windBefore: before, windAfter: window.__app.fft && window.__app.fft.local ? window.__app.fft.local.windSpeed : null };
        ask(`the sea was changed to ${cfg.seaAfter} once she was up`, !!el && R.setup.seaAfter.windAfter !== before, R.setup.seaAfter);
      }
      yield* H.still('settled');
      // ---- WHERE SHE IS PROMISED TO SURVIVE, and where the sea decides (2026-12-22). The game's Calm sea is about a metre
      // from crest to trough and its default one nearly two. On the Calm sea every phase that is not flown to wreck her
      // means her to fly on. On any other sea that holds only for the first touch, the six-second skim and the pull-away
      // (and only for the M.33 at up to 210 km/h on the default one); in everything after them a wave may end it, and
      // that is the model: those phases are 'either', what becomes of her is recorded, and only the touching is asked for.
      // (The Mouse joystick on the default sea, the same day: a nine-weight first touch, and twenty-one seconds later a
      // twelve-weight one that broke her up, in a phase that had asserted she would fly on.)
      const windNow = () => { const f = window.__app.fft; return f && f.local ? f.local.windSpeed : 7; };
      const calm = windNow() <= 4, later = calm ? 'survive' : 'either';
      const first6 = calm || (plane === 'm33' && kmhWant <= 210 && windNow() <= 7.5) ? 'survive' : 'either';
      R.setup.promised = { calm, firstTouchAndSixSeconds: first6, everythingAfter: later, wind: windNow() };
      const endOfIt = (en) => { if (calm) ask('she ends the piece flying', flying(), en); else R.endedBy = flying() ? { flying: true, ...en } : { flying: false, theSea: R.crashes.length ? R.crashes[R.crashes.length - 1] : null }; };

      if (!aimHand) {
        // ---- by the stick (Direct controls, or the Mouse joystick): the same things, asked of the hand a stick has. There is
        // no ring to hold two degrees down: she is brought down at about half a metre a second, as she is by the ring
        const near = Number(cfg.near || 3), quick = cfg.profile === 'direct' ? 1.5 : 1, bank = Number(cfg.bank || 8);
        phase('near-miss:down'); yield* stick({ metres: near }, 25, () => Math.abs(clr() - near) < 0.6 && Math.abs(fl.air.v.y) < 0.5); close();
        phase('near-miss'); yield* stick({ metres: near }, 5); const nm = close();
        if (!rough) ask(`a dry near miss: held about ${near} m over the water for five seconds by the stick, nothing touches`, nm.contacts === 0 && nm.wetS === 0 && flying(), { lowestM: nm.lowestM, contacts: nm.contacts });
        yield* H.still('near-miss');
        if (cfg.throttle === 'closed') lev = 'closed';
        yield* H.film('chase', true);
        phase('shallow:down', first6); const touched = yield* stick({ vy: -0.6 }, 30, () => wetNow() || st().c.mode === 'water'); const dn = close();
        ask('brought down at about half a metre a second by the stick: her hull touches the water', touched && !!dn.first, { afterS: dn.seconds, first: dn.first, lowestM: dn.lowestM, events: dn.events });
        yield* H.still('first-touch');
        phase('shallow:held', first6); yield* stick({ down: 0.3 }, 6); const hd = close();
        if (first6 === 'survive' || flying()) ask('...and kept coming down gently for six seconds she is in the water again and again (or stays in it), still flying, with no arrival counted', hd.wetS > 0.15 && flying() && !hd.events.some((e) => e.startsWith('craft:')), { contacts: hd.contacts, wetS: hd.wetS, pushMostW: hd.pushMostW, deepestCm: hd.deepestCm, gMost: hd.gMost, lostToWaterKmh: hd.lostToWaterKmh, wakeFedFrames: hd.wakeFedFrames, events: hd.events, damage: hd.damage });
        yield* H.still('held-on-the-water');
        phase('away', first6); let dryAt = -1, upAt = -1; const tA = W2.t;
        yield* stick({ vy: 4 }, 4, () => { if (dryAt < 0 && !K.wet && clr() > 0.05) dryAt = W2.t - tA; if (upAt < 0 && clr() > 1.5) upAt = W2.t - tA; return false; });
        const aw = close();
        if (first6 === 'survive' || flying()) ask(`an immediate pull-away: the stick eased back, she is clear of the water within ${quick} s and a metre and a half up within three, no arrival and no take-off counted`, dryAt >= 0 && dryAt < quick && upAt >= 0 && upAt < 3 && flying() && !aw.events.some((e) => e.startsWith('craft:')), { clearAfterS: r2(dryAt), aMetreAndAHalfUpAfterS: r2(upAt), gMost: aw.gMost, events: aw.events });
        yield* H.film('chase', false);
        yield* H.still('pulled-away');
        // (a stick's touch is a bounce: nothing holds her path for her, and she comes off the water climbing. So she is brought
        // back down from a metre and a half, and given sixteen seconds of it)
        const wavesToo = calm || flying();
        phase('waves:down', later); yield* stick({ metres: 1.5 }, 12, () => Math.abs(clr() - 1.5) < 0.5); close();
        phase('waves', later); yield* stick({ down: 0.5 }, 16); const wv = close();
        if (wavesToo) ask(calm ? 'repeated contact with the waves: sixteen seconds of being brought down again each time she comes off, she touches more than once and flies on' : 'repeated contact with the waves, on a sea that is not calm: brought down again, she touches again (what becomes of her is recorded)', calm ? wv.contacts >= 2 && flying() : wv.contacts >= 1, { contacts: wv.contacts, wetS: wv.wetS, metMostMs: wv.metMostMs, pushMostW: wv.pushMostW, deepestCm: wv.deepestCm, gMost: wv.gMost, damage: wv.damage, events: wv.events });
        if (flying()) {
          // ---- a small bank, held by the hand as she is brought down: a wing-tip float of the M.33 is in the water at under nine degrees
          phase('bank:level', later); yield* stick({ metres: 2.5 }, 12, () => Math.abs(clr() - 2.5) < 0.6); close();
          yield* H.film('bank', true);
          phase('bank', later); const tb = yield* stick({ vy: -0.5, bank }, 16, wetNow); if (tb) yield* stick({ vy: -0.3, bank }, 1.5); const bk = close();
          ask(`a small bank (${bank} degrees) held as she is brought down: she touches with a wing down${calm ? ', and flies on' : ' (what becomes of her is recorded)'}`, tb && !!bk.first && Math.abs(bk.first.bankDeg) >= bank / 2 && (flying() || !calm), { first: bk.first, contacts: bk.contacts, pushMostW: bk.pushMostW, deepestCm: bk.deepestCm, damage: bk.damage, events: bk.events });
          yield* H.still('banked-touch');
          phase('bank:away', later); if (flying()) yield* stick({ vy: 4 }, 3); close();
          yield* H.film('bank', false);
        }
        if (variant === 'destroy' && flying()) {
          phase('destroy:up', later); tSet = W2.t; yield* settle(12, kmhWant, modeIn); const up = close();
          yield* H.film('chase2', true);
          phase('destroy', 'destroy'); yield* stick({ push: 0.5 }, 12, () => !flying()); letGo(); yield* H.wait(0.3); const ds = close();
          yield* H.still('destroyed'); yield* H.wait(1.0); yield* H.still('destroyed-1s'); yield* H.wait(1.2); yield* H.film('chase2', false);
          ask('at the same speed, the stick held forward: she goes into the sea and the flight ends there', ds.events.some((e) => e.includes('mishap')) && Math.abs(up.kmh[1] - kmhWant) < 25, { kmhBefore: up.kmh[1], metMostMs: r2(K.hitMost), sinkMostMs: ds.sinkMostMs, first: ds.first, events: ds.events });
        } else if (flying()) {
          phase('end', later); yield* stick({ vy: 3 }, 3); const en = close();
          endOfIt({ mode: en.mode, damage: en.damage, events: en.events });
        } else endOfIt({ mode: st().c.mode, wreck: !!st().c.wreck });
        return finish();
      }

      if (variant === 'graze' || variant === 'destroy') {
        // ---- a dry near miss: level, a few metres up (--near, 3), for five seconds: nothing touches
        const near = Number(cfg.near || 3);
        phase('near-miss:down'); yield* hold(near, 20, () => Math.abs(clr() - near) < 0.5 && Math.abs(fl.air.v.y) < 0.5); close();
        phase('near-miss'); yield* hold(near, 5); const nm = close();
        if (!slow && !rough) ask(`a dry near miss: held level about ${near} m over the water for five seconds, nothing touches`, nm.contacts === 0 && nm.wetS === 0 && flying(), { lowestM: nm.lowestM, contacts: nm.contacts });
        yield* H.still('near-miss');
        // ---- sustained shallow downward input: the ring two degrees under the horizon, held until she touches, then six seconds more
        if (lev !== 'full' && cfg.throttle === 'closed') lev = 'closed';
        yield* H.film('chase', true);
        phase('shallow:down', first6);
        const touched = yield* ring(2, 16, () => wetNow() || st().c.mode === 'water');
        const dn = close();
        ask(slow ? 'sustained shallow downward input (the ring two degrees under the horizon): she comes down onto the water (slow enough to alight: an alighting)' : 'sustained shallow downward input (the ring two degrees under the horizon): her hull touches the water', touched && (slow || !!dn.first), { afterS: dn.seconds, first: dn.first, lowestM: dn.lowestM, assistance: dn.assistance, events: dn.events });
        yield* H.still('first-touch');
        if (slow) {
          phase('alighted'); yield* H.wait(2.5); const al = close();
          const ev = dn.events.concat(al.events);
          ask('...and it is an alighting 04 does not call hard, with no mishap', ev.includes('craft:alight') && !ev.includes('craft:alight:hard') && !ev.includes('craft:mishap') && fl.damage.airframe === 0, { events: ev, kmhAtTheWater: dn.kmh[1], sinkMostMs: dn.sinkMostMs, damage: al.damage });
          yield* H.film('chase', false); return finish();
        }
        phase('shallow:held', first6); yield* ring(2, 6); const hd = close();
        if (first6 === 'survive' || flying()) ask('...and with the ring still held there for six seconds she is in the water again and again (or stays in it), still flying, with no arrival counted', hd.wetS > 0.15 && flying() && !hd.events.some((e) => e.startsWith('craft:')), { contacts: hd.contacts, wetS: hd.wetS, pushMostW: hd.pushMostW, deepestCm: hd.deepestCm, gMost: hd.gMost, lostToWaterKmh: hd.lostToWaterKmh, wakeFedFrames: hd.wakeFedFrames, events: hd.events, damage: hd.damage });
        yield* H.still('held-on-the-water');
        // ---- immediate pull-away: the ring six degrees over the horizon
        phase('away', first6); let dryAt = -1, upAt = -1; const tA = W2.t;
        yield* ring(-6, 4, () => { if (dryAt < 0 && !K.wet && clr() > 0.05) dryAt = W2.t - tA; if (upAt < 0 && clr() > 1.5) upAt = W2.t - tA; return false; });
        const aw = close();
        if (first6 === 'survive' || flying()) ask('an immediate pull-away: the ring lifted, she is clear of the water within a second and a metre and a half up within three, no arrival and no take-off counted', dryAt >= 0 && dryAt < 1 && upAt >= 0 && upAt < 3 && flying() && !aw.events.some((e) => e.startsWith('craft:')), { clearAfterS: r2(dryAt), aMetreAndAHalfUpAfterS: r2(upAt), gMost: aw.gMost, events: aw.events });
        yield* H.film('chase', false);
        yield* H.still('pulled-away');
        // ---- repeated wave contact: down again, the ring a degree under the horizon for ten seconds
        const wavesToo = calm || flying();
        phase('waves:down', later); yield* hold(2.5, 10, () => Math.abs(clr() - 2.5) < 0.6); close();
        phase('waves', later); yield* ring(1, 10); const wv = close();
        if (wavesToo) ask(calm ? 'repeated contact with the waves: the ring a degree under the horizon for ten seconds, she touches more than once and flies on' : 'repeated contact with the waves, on a sea that is not calm: the ring a degree under the horizon for ten seconds, she touches again (what becomes of her is recorded)', calm ? wv.contacts >= 2 && flying() : wv.contacts >= 1, { contacts: wv.contacts, wetS: wv.wetS, metMostMs: wv.metMostMs, pushMostW: wv.pushMostW, deepestCm: wv.deepestCm, gMost: wv.gMost, damage: wv.damage, events: wv.events });
        // ---- the same from the side: C held, the view turned a quarter (the mouse is the view's then; the ring stays)
        if (flying()) {
          phase('side:down', later); yield* hold(2.5, 8, () => Math.abs(clr() - 2.5) < 0.6); yield* ring(2, 0.4); close();
          H.key('KeyC', true); yield* H.drag(-88, 4, 0.5);
          yield* H.film('side', true);
          phase('side', later); const end2 = W2.t + 9; let seen = false, tSeen = 0;
          while (W2.t < end2 && flying()) { lever(); watch(); if (wetNow() && !seen) { seen = true; tSeen = W2.t; yield* H.still('side-touch'); } if (seen && W2.t - tSeen > 2.2) break; yield; }
          H.key('ArrowDown', true); for (let i = 0; i < 9; i++) { lever(); watch(); yield; } H.key('ArrowDown', false);
          for (let i = 0; i < 70 && flying(); i++) { lever(); watch(); yield; }
          const sd = close();
          yield* H.film('side', false);
          H.key('KeyC', false); yield* H.wait(0.4);
          ask('the same seen from the side (C held): her hull touches the water in the picture', sd.contacts >= 1, { contacts: sd.contacts, first: sd.first, pushMostW: sd.pushMostW });
        }
        if (variant === 'destroy' && flying()) {
          // ---- and at the same speed, a destructive one: up to twelve metres, then the ring twenty degrees under the horizon
          phase('destroy:up', later); tSet = W2.t; yield* settle(12, kmhWant, modeIn); const up = close();
          yield* H.film('chase2', true);
          phase('destroy', 'destroy'); yield* ring(20, 12, () => !flying()); yield* H.wait(0.3); const ds = close();
          yield* H.still('destroyed'); yield* H.wait(1.0); yield* H.still('destroyed-1s'); yield* H.wait(1.2); yield* H.film('chase2', false);
          ask('at the same speed, the ring held twenty degrees under the horizon: she goes into the sea and the flight ends there', ds.events.some((e) => e.includes('mishap')) && Math.abs(up.kmh[1] - kmhWant) < 25, { kmhBefore: up.kmh[1], metMostMs: r2(K.hitMost), sinkMostMs: ds.sinkMostMs, first: ds.first, events: ds.events });
        } else {
          phase('end', later); if (flying()) yield* ring(-5, 3); const en = close();
          endOfIt({ mode: en.mode, damage: en.damage, events: en.events });
        }
      } else if (variant === 'increase') {
        // ---- gradually increasing downward input: from two degrees over the horizon, a degree further down every second
        phase('increase', 'destroy'); const t1 = W2.t; let lastRow = -1;
        yield* H.film('chase', true);
        yield* ring(() => -2 + (W2.t - t1), 26, () => { const k = Math.floor((W2.t - t1) * 4); if (k !== lastRow) { lastRow = k; R.timeline.push({ t: r2(W2.t - t1), ringUnderHorizonDeg: r2(-elev(), 1), kmh: r2(V(), 0), clearanceM: r2(clr()), vyMs: r2(fl.air.v.y), wet: K.wet, pushW: r2(K.load), deepCm: r2(K.depth * 100, 0), metAtMs: r2(K.hit), contacts: K.contacts, assistShare: r2(fl.inst.ground), damage: r2(fl.damage.airframe) }); } return !flying(); });
        yield* H.wait(0.3); const inc = close(); yield* H.still('increase-end'); yield* H.wait(2.0); yield* H.film('chase', false);
        ask('gradually increasing downward input: she touches the water while the ring is still shallow', !!inc.first && inc.first.ringUnderHorizonDeg < 9, { first: inc.first });
        ask('...and held further and further down she ends in the sea: nothing pulls her out', inc.events.some((e) => e.includes('mishap')), { events: inc.events, metMostMs: r2(K.hitMost), pushMostW: inc.pushMostW, damage: inc.damage, ringAtTheEndDeg: R.timeline.length ? R.timeline[R.timeline.length - 1].ringUnderHorizonDeg : null });
      } else if (variant === 'dive') {
        // ---- a catastrophic dive: from seventy metres, the ring thirty degrees under the horizon and left there
        yield* H.film('chase', true);
        phase('dive', 'destroy'); yield* ring(30, 14, () => !flying()); yield* H.wait(0.3); const dv = close();
        yield* H.still('dived-in'); yield* H.wait(1.0); yield* H.still('dived-in-1s'); yield* H.wait(1.2); yield* H.film('chase', false);
        ask('a dive at the sea with the ring left thirty degrees down: she is not pulled out, and she crashes at the moment she meets the water', dv.events.some((e) => e.includes('mishap')) && dv.sinkMostMs > 8, { sinkMostMs: dv.sinkMostMs, metMostMs: r2(K.hitMost), lowestM: dv.lowestM, assistance: dv.assistance, events: dv.events });
      } else if (variant === 'closed') {
        // ---- the throttle closed while she is still fast, then brought down: no hold-off, no asking for anything
        lev = 'closed'; phase('closed:shut'); yield* hold(8, 6, () => fl.cmd.throttle < 0.01); close();
        yield* H.film('chase', true);
        phase('closed:down'); const tc = yield* ring(2, 20, () => wetNow() || st().c.mode === 'water'); const cd = close();
        ask('throttle closed and still too fast to alight, the ring two degrees under the horizon: her hull touches the water (she is not held off until she is slow)', tc && !!cd.first && cd.first.throttle < 0.02 && cd.first.timesStall > 1.5, { first: cd.first, assistance: cd.assistance, lowestM: cd.lowestM });
        phase('closed:on'); yield* ring(2, 45, () => st().c.mode === 'water' || !flying()); yield* H.wait(1.5); const co = close();
        yield* H.film('chase', false);
        ask('...and left so she skims, slows, and alights without a mishap', co.events.some((e) => e.startsWith('craft:alight')) && !co.events.some((e) => e.includes('mishap')), { events: co.events, contacts: co.contacts, kmh: co.kmh, damage: co.damage });
      } else if (variant === 'long') {
        // ---- a long skim, measured: the ring held --under degrees below the horizon (1) for --seconds (30). What becomes of
        // her is RECORDED and not asserted (the sea decides): how long she flew, every contact, the push of each. The one
        // assertion is the one that matters: her hull touched the water
        const secs = Number(cfg.seconds || 30), under = Number(cfg.under || 1);
        phase('long:down'); yield* hold(2.5, 12, () => Math.abs(clr() - 2.5) < 0.6); close();
        yield* H.film('chase', true);
        phase('long', 'either'); const t1 = W2.t; yield* ring(under, secs * 0.55, () => !flying());
        // (what she has left on the water, seen looking back over her tail with X held, the ring held where it is: her wake)
        if (flying()) { H.key('KeyX', true); yield* ring(under, 0.7, () => !flying()); yield* H.still('long-wake-behind'); yield* ring(under, 0.9, () => !flying()); yield* H.still('long-wake-behind-2'); H.key('KeyX', false); }
        if (flying()) yield* ring(under, Math.max(0, secs - (W2.t - t1)), () => !flying());
        const flew = W2.t - t1; yield* H.wait(0.3); const lg = close();
        yield* H.still('long-end'); if (!flying()) { yield* H.wait(1.0); yield* H.still('long-wreck-1s'); yield* H.wait(1.2); } yield* H.film('chase', false);
        const mine = R.contacts.filter((c) => c.phase === 'long');
        R.long = { askedS: secs, ringUnderHorizonDeg: under, flewS: r2(flew), survived: flying(), contacts: mine.length, wetS: lg.wetS, pushes: mine.map((c) => c.pushMostW), deepestCm: lg.deepestCm, gMost: lg.gMost, damage: lg.damage, kmh: lg.kmh, sprayDrops: mine.reduce((n, c) => n + (c.sprayDrops || 0), 0), wakeFed: mine.reduce((n, c) => n + (c.wakeFed || 0), 0), crash: R.crashes.length ? R.crashes[R.crashes.length - 1] : null };
        ask(`a long skim: the ring ${under} degree${under === 1 ? '' : 's'} under the horizon for ${secs} s. Her hull touches the water (what becomes of her is recorded, not asserted)`, mine.length >= 1, R.long);
        // (a kiss of under a tenth of her weight, a hand's breadth deep, throws nothing that could be seen, and none is drawn)
        ask('...and every contact of a tenth of her weight or more threw spray', mine.length >= 1 && mine.every((c) => c.sprayDrops > 0 || (c.pushMostW < 0.1 && c.deepestCm < 8)), { without: mine.filter((c) => !(c.sprayDrops > 0)).map((c) => ({ n: c.n, wetS: c.wetS, pushMostW: c.pushMostW, deepestCm: c.deepestCm })) });
        if (flying()) { phase('end'); yield* ring(-5, 3); close(); }
      } else if (variant === 'bank') {
        // ---- small banks: the ring put --bank degrees (12) to one side and two under the horizon, so she is turning as she
        // comes onto the water, each way; then a wing put down by its own key (D held a quarter of a second) just over it
        const deg = Number(cfg.bank || 12);
        for (const side of [1, -1]) {
          if (!flying()) break;
          const name = side > 0 ? 'right' : 'left';
          phase('bank:level'); yield* hold(2.5, 12, () => Math.abs(clr() - 2.5) < 0.6); close();
          if (side > 0) yield* H.film('chase', true);
          phase('bank:' + name); yield* H.drag(side * deg, 0, 0.3);
          const tb = yield* ring(2, 14, wetNow); if (tb) yield* ring(2, 1.5); const bk = close();
          ask(`turning ${name} (the ring ${deg} degrees to that side, two under the horizon): her hull or a float touches the water, and she flies on`, tb && !!bk.first && flying(), { first: bk.first, contacts: bk.contacts, pushMostW: bk.pushMostW, deepestCm: bk.deepestCm, damage: bk.damage, events: bk.events });
          yield* H.still('bank-' + name);
          phase('bank:away'); yield* ring(-6, 3); close();
          if (side > 0) yield* H.film('chase', false);
        }
        if (flying()) {
          phase('bank:keys:level'); yield* hold(2.5, 12, () => Math.abs(clr() - 2.5) < 0.6); close();
          phase('bank:keys', 'either'); yield* ring(2, 14, () => clr() < 0.6);
          H.key('KeyD', true); yield* ring(2, 0.25); H.key('KeyD', false);
          const tk = yield* ring(2, 6, wetNow); if (tk) yield* ring(2, 1.2); const kk = close();
          ask('a wing put down by its own key (D held a quarter of a second) just over the water: she touches banked (what becomes of her is recorded)', (tk || kk.contacts > 0) && !!kk.first, { first: kk.first, contacts: kk.contacts, pushMostW: kk.pushMostW, deepestCm: kk.deepestCm, damage: kk.damage, events: kk.events, flying: flying() });
          yield* H.still('bank-keys');
          if (flying()) { phase('end'); yield* ring(-5, 3); close(); }
        }
      } else if (variant === 'steps') {
        // ---- steeper and steeper (--angles=4,8,10,11,12,13,16): one approach at each, from ten metres up, the ring put that far
        // under the horizon and held until she touches, a third of a second more (a hand's), then lifted. Up to eight
        // degrees she is to fly on; at sixteen she is to be wrecked; between them the sea and her speed decide, and it is
        // recorded. She meets the water harder as the ring goes lower: that, and that every approach flown touched
        const angles = cfg.angles && cfg.angles.length ? cfg.angles : [4, 8, 10, 11, 12, 13, 16]; R.steps = [];
        yield* H.film('chase', true);
        for (const ang of angles) {
          if (!flying()) { R.steps.push({ ringUnderHorizonDeg: ang, flown: false }); continue; }
          const expect = ang <= 8 ? 'survive' : ang >= 16 ? 'destroy' : 'either';
          phase('steps:up'); tSet = W2.t; yield* settle(10, kmhWant, modeIn); close();
          const d0 = fl.damage.airframe, n0 = R.contacts.length;
          phase('steps:' + ang, expect);
          yield* ring(ang, 12, () => wetNow() || !flying());
          if (flying()) yield* ring(ang, 0.33);
          if (flying()) yield* ring(-6, 3.5);
          yield* H.wait(0.3); const sp = close(), c1 = R.contacts[n0] || null, went = R.crashes.find((c) => c.phase === 'steps:' + ang) || null;
          R.steps.push({ ringUnderHorizonDeg: ang, expect, flown: true, touched: !!sp.first || !!went, first: sp.first, metAtMs: c1 ? c1.metAtMs : went && went.before ? went.before.sinkMs : null, pushMostW: sp.pushMostW, deepestCm: sp.deepestCm, gMost: sp.gMost, contacts: sp.contacts, sprayDrops: R.contacts.slice(n0).reduce((n, c) => n + (c.sprayDrops || 0), 0), damageAdded: went ? null : r2(fl.damage.airframe - d0, 3), outcome: flying() ? 'flew on' : st().c.wreck || went ? 'wrecked' : 'on the water', crash: went ? went.cause : R.contacts.slice(n0).map((c) => c.crash).filter(Boolean).join(','), events: sp.events });
          yield* H.still('steps-' + ang);
        }
        if (!flying()) { yield* H.wait(1.0); yield* H.still('steps-wreck-1s'); yield* H.wait(1.2); }
        yield* H.film('chase', false);
        const flown = R.steps.filter((x) => x.flown);
        ask('steeper and steeper: every approach that was flown touched the water', flown.length > 0 && flown.every((x) => x.touched), R.steps);
        ask('...up to eight degrees under the horizon she flies on', flown.filter((x) => x.expect === 'survive').every((x) => x.outcome === 'flew on'), flown.filter((x) => x.expect === 'survive').map((x) => ({ deg: x.ringUnderHorizonDeg, metAtMs: x.metAtMs, pushMostW: x.pushMostW, damageAdded: x.damageAdded, outcome: x.outcome })));
        ask('...she meets the water harder as the ring goes lower (her own sink at the first wet point never less by more than half a metre a second)', flown.every((x, i) => i === 0 || x.metAtMs === null || flown[i - 1].metAtMs === null || x.metAtMs >= flown[i - 1].metAtMs - 0.5), flown.map((x) => ({ deg: x.ringUnderHorizonDeg, metAtMs: x.metAtMs })));
        ask('...and by the steepest she is wrecked: nothing pulls her out', !flying() && R.crashes.length > 0, { crashes: R.crashes.map((c) => ({ phase: c.phase, cause: c.cause, kmh: c.before && c.before.kmh, sinkMs: c.before && c.before.sinkMs })) });
      }
      return finish();
    }
    H.mark('climb-steepen');
    yield* H.drag(0, 16, 0.8); yield* H.wait(4.0);
    yield* H.still('climb-steep');
    yield* H.film('takeoff', false);
    if (cfg.piece === 'takeoff') { yield* H.wait(1.0); return 'takeoff only'; }
    if (cfg.piece === 'frame') {
      const W2 = window.__WTT, COUNT = 0.0022, R = W2.frame = { cases: [], settings: { sensitivity: F.settings.sensitivity, smoothing: F.settings.smoothing, profile: F.settings.profile, preset: F.settings.preset, countRad: COUNT }, pointerLocked: !!document.pointerLockElement };
      const core = A.fleet && A.fleet.active ? A.fleet.active.core : null;
      const aimEl = () => (st().f.aim ? st().f.aim.elev : 0) / DEG;
      // whole counts, as a mouse gives them: `n` up over `seconds` (the page's pointer path takes them: F.mouse)
      const counts = function* (right, up, seconds) { let doneX = 0, doneY = 0; const start = W2.t; for (;;) { yield; const share = Math.min(1, (W2.t - start) / seconds), x = Math.round(right * share), y = Math.round(up * share); F.mouse(x - doneX, -(y - doneY)); doneX = x; doneY = y; if (share >= 1) { yield; return; } } };
      // (level flight over open water, well off the bay, heading out to sea; the ring put on her level line)
      // (placed where the skim piece places her: open water a kilometre off the bay, heading out. Placing her puts the ring on her nose as she flies level; the page's wind is left as the sea has it)
      // The ring is put on her level line after she is placed. (Placing her has the controls take the ring from her nose
      // as it is DRAWN in the next frame, and that is still on its way from where it was: flown 2026-12-23, every case
      // after the first began with the ring 30 to 80 degrees up, and the sweeps went over the top. So: place, let that
      // frame pass, then the ring is written, as the skim piece writes it.)
      const fl = F.flyers().find((x) => x.id === plane).flyer;
      const put = function* (height, kmh = 200) { if (!F.place({ x: 20, z: 700, psi: 0, height, kmh, throttle: 0.5 })) throw new Error('place refused (is ?flyHarness on?)'); yield; yield; yield; fl.cmd.aim.x = 0; fl.cmd.aim.y = Math.sin(2 * DEG); fl.cmd.aim.z = Math.cos(2 * DEG); yield* H.wait(1.0); };
      const run = function* (name, height, body) { yield* put(height); const c = { name, heightM: height, kmhAtStart: Math.round(st().c.kmh), aimAtStartDeg: Math.round(aimEl() * 10) / 10, t0: W2.t, i0: W2.i }; H.mark('frame:' + name); yield* body(); c.aimAtEndDeg = Math.round(aimEl() * 10) / 10; c.t1 = W2.t; c.i1 = W2.i; c.mode = st().c.mode; R.cases.push(c); H.mark('frame:end'); };
      yield* H.wait(2.0);
      yield* run('sweep500@140m', 140, function* () { yield* counts(0, 500, 0.2); yield* H.wait(2.2); });
      yield* H.film('frame', true);
      yield* run('sweep500@2m', 2, function* () { yield* counts(0, 500, 0.2); yield* H.wait(0.4); yield* H.still('frame-sweep500-0.6s'); yield* H.wait(1.8); });
      yield* run('sweep150@2m', 2, function* () { yield* counts(0, 150, 0.15); yield* H.wait(2.2); });
      yield* run('look500@2m', 2, function* () { H.key('KeyC', true); yield* counts(0, 500, 0.2); yield* H.wait(0.8); yield* H.still('frame-look-up-held'); H.key('KeyC', false); yield* H.wait(0.25); yield* H.still('frame-look-returning'); yield* H.wait(1.75); });
      yield* run('views380@2m', 2, function* () { yield* counts(0, 380, 0.2); yield* H.wait(0.15); yield* H.tap('KeyV'); yield* H.wait(0.7); yield* H.tap('KeyV'); yield* H.wait(0.7); yield* H.tap('KeyV'); yield* H.wait(1.2); });
      yield* run('overTop900@5m', 5, function* () { yield* counts(0, 900, 0.3); yield* H.wait(0.6); yield* H.still('frame-over-the-top-0.9s'); yield* H.wait(2.0); });
      yield* H.film('frame', false);
      yield* run('look500@140m', 140, function* () { H.key('KeyC', true); yield* counts(0, 500, 0.2); yield* H.wait(0.8); H.key('KeyC', false); yield* H.wait(2.0); });
      yield* run('views380@140m', 140, function* () { yield* counts(0, 380, 0.2); yield* H.wait(0.15); yield* H.tap('KeyV'); yield* H.wait(0.7); yield* H.tap('KeyV'); yield* H.wait(0.7); yield* H.tap('KeyV'); yield* H.wait(1.2); });
      yield* run('overTop900@140m', 140, function* () { yield* counts(0, 900, 0.3); yield* H.wait(2.6); });
      // her wings on a fixed ring, in the wind the sea has (the page's own: not stilled)
      // (the lever's keys keep her at 200 km/h, as a hand would)
      yield* run('hold25s@140m', 140, function* () { const end = W2.t + 25; let wKey = false, sKey = false; const keys = (w, s2) => { if (w !== wKey) { wKey = w; H.key('KeyW', w); } if (s2 !== sKey) { sKey = s2; H.key('KeyS', s2); } }; while (W2.t < end) { const v = fl.air.V * 3.6, thr = fl.cmd.throttle; keys(v < 197 && thr < 0.97, v > 204 && thr > 0.2); yield; } keys(false, false); });
      R.wind = core && core.env && core.env.wind ? { x: Math.round(core.env.wind.x * 100) / 100, z: Math.round(core.env.wind.z * 100) / 100 } : null;
      return 'frame';
    }
    yield* H.until((x) => x.c.height > 220, 60, 'height for the piece');

    // ---- level out; small corrections each way
    yield* H.film('manoeuvres', true);
    H.mark('level');
    yield* H.elevTo(0, 1.0); yield* H.wait(4.0);
    yield* H.still('level');
    H.mark('small-corrections');
    yield* H.drag(4, 0, 0.3); yield* H.wait(1.5); yield* H.drag(-4, 0, 0.3); yield* H.wait(1.5);
    yield* H.drag(0, 3, 0.3); yield* H.wait(1.2); yield* H.drag(0, -3, 0.3); yield* H.wait(1.5);

    // ---- a dive, and out of it
    H.mark('dive');
    yield* H.elevTo(-30, 0.8); yield* H.wait(1.2);
    yield* H.still('dive-entry');
    yield* H.until((x) => x.c.height < 130, 6, 'down to 130 m');
    yield* H.still('dive');
    H.mark('pull-out');
    yield* H.elevTo(6, 0.6); yield* H.wait(4.0);
    yield* H.still('pulled-out');
    yield* H.elevTo(0, 0.6); yield* H.wait(2.0);

    // ---- a bank, and an abrupt reversal
    H.mark('bank-right');
    yield* H.drag(70, 0, 0.5); yield* H.wait(2.4);
    yield* H.still('banked-right');
    H.mark('reverse');
    yield* H.drag(-140, 0, 0.35); yield* H.wait(1.0);
    yield* H.still('reversing');
    yield* H.wait(3.0);
    yield* H.until((x) => x.f.off < 0.05, 20, 'on the aim after the reversal');
    yield* H.wait(1.5);
    yield* H.film('manoeuvres', false);
    if (cfg.piece === 'short') { return 'short'; }

    // ---- free look (C): an orbit past dead astern, released; a quick second press; V during an orbit; released banked
    yield* H.film('look', true);
    H.mark('look-orbit');
    if (look) H.key('KeyC', true);
    if (look) yield* H.drag(120, 10, 1.0); else yield* H.wait(1.0);
    yield* H.wait(0.5); yield* H.still('look-120');
    if (look) yield* H.drag(120, 0, 1.0); else yield* H.wait(1.0);
    yield* H.wait(0.5); yield* H.still('look-240');
    H.mark('look-release');
    if (look) H.key('KeyC', false);
    yield* H.wait(0.25); yield* H.still('look-returning');
    yield* H.wait(1.25);
    H.mark('look-reentry');
    if (look) H.key('KeyC', true);
    if (look) yield* H.drag(-70, 0, 0.4); else yield* H.wait(0.4);
    if (look) H.key('KeyC', false);
    yield* H.wait(0.15);
    if (look) H.key('KeyC', true);
    yield* H.wait(0.1); yield* H.still('look-reentered');
    if (look) yield* H.drag(40, 0, 0.3); else yield* H.wait(0.3);
    if (look) H.key('KeyC', false);
    yield* H.wait(1.5);
    H.mark('look-view-change');
    if (look) H.key('KeyC', true);
    if (look) yield* H.drag(90, 0, 0.5); else yield* H.wait(0.5);
    yield* H.tap('KeyV'); yield* H.wait(0.7); yield* H.still('look-then-close');
    yield* H.tap('KeyV'); yield* H.wait(0.7);
    yield* H.tap('KeyV'); yield* H.wait(0.7);
    if (look) H.key('KeyC', false);
    yield* H.wait(1.2);
    H.mark('look-banked');
    yield* H.drag(60, 0, 0.4); yield* H.wait(1.0);
    if (look) H.key('KeyC', true);
    if (look) yield* H.drag(-80, 5, 0.5); else yield* H.wait(0.5);
    yield* H.wait(0.4);
    if (look) H.key('KeyC', false);
    yield* H.wait(0.3); yield* H.still('look-released-banked');
    yield* H.until((x) => x.f.off < 0.05, 20, 'on the aim after the look'); yield* H.wait(1.0);
    yield* H.film('look', false);
    if (cfg.piece === 'look') { return 'look'; }

    // ---- the views (V): close, cockpit, chase
    H.mark('views');
    yield* H.tap('KeyV'); yield* H.wait(1.5); yield* H.still('view-close');
    yield* H.tap('KeyV'); yield* H.wait(1.5); yield* H.still('view-cockpit');
    yield* H.drag(-30, 0, 0.4); yield* H.wait(2.0);
    yield* H.tap('KeyV'); yield* H.wait(1.2);

    // ---- home: the throttle closed, the ring a little under the horizon, then near it, and onto the water
    yield* H.film('landing', true);
    H.mark('approach');
    H.key('KeyS', true); yield* H.until((x) => x.f.throttle <= 0.02, 8, 'throttle closed'); H.key('KeyS', false);
    yield* H.elevTo(-12, 0.6);
    yield* H.until((x) => x.c.height < 150, 180, 'down to 150 m');
    yield* H.elevTo(2, 0.6);
    yield* H.until((x) => x.c.height < 12, 240, 'down to 12 m');
    yield* H.still('over-the-water');
    if (!(yield* H.until((x) => x.c.mode === 'water', 120, 'on the water'))) throw new Error('never came back onto the water');
    H.mark('alighted');
    yield* H.wait(0.4); yield* H.still('alighted');
    yield* H.wait(3.0);
    yield* H.film('landing', false);
    return 'landed';
  })();
}

let result = { plane, preset, piece, cadence, real, variant, profile, hand: hand || 'steady', ok: false };
let ff = null, filmName = null;
const films = [];
try {
  const flags = [
    real ? '' : 'bench', opt('audio') ? '' : 'noAudio', 'noCamera', 'noSave', 'flyHarness', opt('debug') ? 'flyDebug' : '',
    `flyMode=${preset}`, `flyProfile=${profile}`, opt('flags') ? String(opt('flags')) : '',
  ].filter(Boolean).join('&');
  const url = `${base}/?${flags}`;
  result.url = url;
  await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 120000 });
  await page.waitForFunction('!!(window.__TIDEWATER_DOLPHIN && window.__app && window.__app.ui && window.__ARCADE && window.__FLIGHT && window.__FLIGHT.trace)', null, { timeout: 15 * 60 * 1000, polling: 500 });
  await page.waitForFunction(() => { const s = document.querySelector('.tw-start'); return !!s && !s.hidden && s.classList.contains('is-on'); }, null, { timeout: 90000 }).catch(() => {});
  await page.evaluate(() => { const s = document.querySelector('.tw-start'); if (s) s.click(); });
  await page.waitForTimeout(800);
  result.env = await environment(page);
  // which build the page is: the file the tree was given when it was made (wt-box.sh), and the page's own flags
  result.build = await page.evaluate(async () => { try { const r = await fetch('/wt-build.json', { cache: 'no-store' }); const t = await r.text(); return r.ok && t.trim().startsWith('{') ? JSON.parse(t) : { none: true }; } catch (e) { return { error: String(e) }; } });
  // (a worktree served as it stands has no build file: it is named by the commit this script itself was run from)
  if (result.build.none) { try { result.build = { servedFromWorktree: true, head: execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim(), branch: execFileSync('git', ['rev-parse', '--abbrev-ref', 'HEAD'], { encoding: 'utf8' }).trim(), uncommitted: execFileSync('git', ['status', '--short'], { encoding: 'utf8' }).trim().split('\n').filter(Boolean).length }; } catch { /* not a repository */ } }
  // (which aircraft files the page really asked for: the red M.33 is m33-porco-rosso.glb, the default since 2026-12-25; the blue one, m33.glb, by ?m33Livery=blue)
  result.models = models.filter((m) => m.includes(`/${plane}`));
  note(`page up: ${JSON.stringify(result.build)} · ${result.env.webgpu ? result.env.webgpu.vendor + '/' + result.env.webgpu.architecture : 'no webgpu'} · ${viewport.width}x${viewport.height}`);
  // (the sea, by the engine's own preset buttons: Calm, Breezy (its default), Choppy, Storm)
  if (opt('sea')) { result.sea = await page.evaluate((want) => { const el = [...document.querySelectorAll('button, [role=button], .preset, li, div')].find((e) => e.children.length <= 2 && (e.textContent || '').trim().toLowerCase() === want); const before = window.__app.fft && window.__app.fft.local ? window.__app.fft.local.windSpeed : null; if (el) el.click(); return { asked: want, found: !!el, windBefore: before, windAfter: window.__app.fft && window.__app.fft.local ? window.__app.fft.local.windSpeed : null }; }, String(opt('sea')).toLowerCase()); note('sea: ' + JSON.stringify(result.sea)); }
  if (opt('eval')) { result.eval = String(opt('eval')); note('eval: ' + result.eval + ' -> ' + JSON.stringify(await page.evaluate(String(opt('eval'))))); }
  result.shadows = await page.evaluate(() => { const s = window.__app.shadows; return s ? { enabled: s.enabled, periods: s.periods ? [...s.periods] : null } : null; });
  const wantPicture = stills || filmOf.length > 0;
  if (wantPicture && process.env.FLY_MIRROR) note('mirror: ' + JSON.stringify(await page.evaluate(installMirror, { fps: 30 })));

  const filmFps = Number(opt('filmFps') || 30);
  await page.evaluate(`(${installDriver.toString()})({ cadence: ${JSON.stringify(cadence)}, real: ${real}, plane: ${JSON.stringify(plane)}, piece: ${JSON.stringify(piece)}, variant: ${JSON.stringify(variant)}, stills: ${stills}, film: ${JSON.stringify(filmOf)}, filmFps: ${filmFps}, preset: ${JSON.stringify(preset)}, kmh: ${JSON.stringify(String(opt('kmh') || '200,280').split(',').map(Number))}, profile: ${JSON.stringify(profile)}, hand: ${JSON.stringify(hand)}, seed: ${JSON.stringify(opt('seed') || '')}, seconds: ${JSON.stringify(opt('seconds') || '')}, under: ${JSON.stringify(opt('under') || '')}, bank: ${JSON.stringify(opt('bank') || '')}, angles: ${JSON.stringify(opt('angles') ? String(opt('angles')).split(',').map(Number) : [])}, throttle: ${JSON.stringify(opt('throttle') || '')}, near: ${JSON.stringify(opt('near') || '')}, seaAfter: ${JSON.stringify(opt('seaAfter') || '')}, seas: ${JSON.stringify(opt('seas') ? String(opt('seas')).split(',') : [])}, fx: ${JSON.stringify(opt('fx') ? String(opt('fx')).split('|').map((x) => JSON.parse(x)) : [])}, program: ${program.toString()} })`);

  let shots = 0;
  const grab = async () => { if (process.env.FLY_MIRROR) await page.evaluate(mirrorFresh); return page.screenshot({ type: 'jpeg', quality: 86 }); };
  const endFilm = async () => { if (!ff) return; const p = ff; ff = null; await new Promise((r) => { p.on('close', r); p.stdin.end(); }); films.push(filmName); note('film written: ' + filmName); };
  if (real) {
    // nothing is asked of the page while it flies but "are you done"
    for (;;) { await page.waitForTimeout(1000); const d = await page.evaluate(() => ({ done: window.__WTT.done, t: window.__WTT.t, error: window.__WTT.error })); if (d.done) { if (d.error) throw new Error(d.error); break; } if (d.t > 900) throw new Error('the flight ran over fifteen minutes'); }
  } else {
    for (;;) {
      const r = await page.evaluate(() => window.__WTT.pump(240));
      if (r.pause) {
        const k = r.pause.kind;
        if (k === 'still') { writeFileSync(`${out}/${String(++shots).padStart(2, '0')}-${r.pause.name}.jpg`, await grab()); }
        else if (k === 'film:on') { filmName = `${out}/film-${r.pause.name}.mp4`; ff = spawn('ffmpeg', ['-nostdin', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(opt('filmRate') || filmFps), '-i', 'pipe:0', '-vf', 'scale=trunc(iw/2)*2:trunc(ih/2)*2', '-c:v', 'libx264', '-preset', 'veryfast', '-crf', '23', '-pix_fmt', 'yuv420p', filmName], { stdio: ['pipe', 'inherit', 'inherit'] }); }
        else if (k === 'film:off') await endFilm();
        else if (k === 'frame' && ff) { const b = await grab(); if (!ff.stdin.write(b)) await new Promise((res) => ff.stdin.once('drain', res)); }
        continue;
      }
      if (r.error) throw new Error(r.error);
      if (r.done) break;
      if (r.t > 900) throw new Error('the flight ran over fifteen minutes of game time');
    }
    await endFilm();
  }
  const D = await page.evaluate(() => ({ t: window.__WTT.t, i: window.__WTT.i, log: window.__WTT.log, result: window.__WTT.result, realDts: window.__WTT.realDts, owner: window.__WTT.owner || null, paused: window.__WTT.paused || null, skim: window.__WTT.skim || null, water: window.__WTT.water || null, paint: window.__WTT.paint || null, frame: window.__WTT.frame || null }));
  if (D.paint) result.paint = D.paint;
  if (D.owner) result.owner = D.owner;
  if (D.paused) result.paused = D.paused;
  if (D.skim) result.skim = D.skim;
  if (D.water) { result.water = D.water; result.water.setup.build = result.build; }
  const trace = await page.evaluate(() => window.__FLIGHT.trace.dump());
  const s = await page.evaluate(() => { const x = window.__ARCADE.state(['flight', 'craft', 'bus']); return { f: x.flight, c: x.craft, bus: (x.bus || []).map((e) => `${e.type}${e.data && e.data.what ? ':' + e.data.what : ''}`) }; });
  writeFileSync(`${out}/trace.json`, JSON.stringify({ ...trace, cadence, real, plane, preset, piece, variant, url, build: result.build, aspect: viewport.width / viewport.height }));
  const sum = summarize(trace, { real });
  // (2026-12-23) every run, whatever its piece: was she ever off the picture, and what was the most the picture turned in a frame
  result.picture = picture(trace);
  if (D.frame) {
    // the frame piece: each case from the trace's own frames; asked of each: never off the picture; and near the water
    // the picture turns in no frame by more than the same hand turns it at 140 m (15 % and half a degree over)
    const F2 = result.frame = { ...D.frame, asserts: [] }, by = Object.fromEntries(F2.cases.map((c) => [c.name, c]));
    // (each case's rows are found by the marks the piece put in the trace: 'frame:<name>' to the next 'frame:end')
    const marks = trace.marks || [], rowsOf = (name) => { const k = marks.findIndex((m) => m.what === 'frame:' + name); const e = k < 0 ? null : marks.slice(k + 1).find((m) => m.what === 'frame:end'); return k < 0 ? [0, 0] : [marks[k].i, e ? e.i : trace.rows.length]; };
    for (const c of F2.cases) { const [a, b] = rowsOf(c.name); c.rows = [a, b]; Object.assign(c, picture(trace, a, b)); }
    const ask = (name, ok, detail) => F2.asserts.push({ name, ok: !!ok, detail });
    const low = F2.cases.filter((c) => c.heightM < 20), brief = (c) => c && ({ lostFrames: c.lost, pointsAllOff: c.pointsOff, largestTurnDeg: c.stepDeg, atS: c.stepAtS, keptLiftedM: c.liftedMost, counts: c.counts, frames: c.frames });
    ask('near the water she is never off the picture in any case', low.every((c) => c.lost === 0), Object.fromEntries(low.map((c) => [c.name, c.lost])));
    for (const [a, b] of [['sweep500@2m', 'sweep500@140m'], ['look500@2m', 'look500@140m'], ['views380@2m', 'views380@140m']]) if (by[a] && by[b]) ask(`${a}: the picture turns in no frame by more than the same hand turns it at 140 m`, by[a].stepDeg <= by[b].stepDeg * 1.15 + 0.5, { low: brief(by[a]), high: brief(by[b]) });
    if (by['overTop900@5m'] && by['overTop900@140m']) ask('the ring swept past straight up from 5 m: never off the picture, and the picture turns no faster than two and a half times what the same hand turns it at 140 m', by['overTop900@5m'].lost === 0 && by['overTop900@5m'].stepDegPerS <= 2.5 * by['overTop900@140m'].stepDegPerS, { low: brief(by['overTop900@5m']), high: brief(by['overTop900@140m']) });
    if (by['look500@2m']) ask('C held and the view swept up, let go: the aim never moved', Math.abs(by['look500@2m'].aimAtEndDeg - by['look500@2m'].aimAtStartDeg) < 0.05, { aimDeg: [by['look500@2m'].aimAtStartDeg, by['look500@2m'].aimAtEndDeg] });
    if (by['hold25s@140m']) { const h = by['hold25s@140m']; F2.rocking = rocking(trace, h.rows[0], h.rows[1], 5); ask('a fixed ring for 25 s: recorded (her wings\' rocking in the sea\'s own wind, from the fifth second)', F2.rocking.frames > 100, F2.rocking); }
  }
  const hard = !!(s.f && s.f.damage && (s.f.damage.airframe > 0 || s.f.damage.engine > 0));
  result = { ...result, ok: errors.length === 0 && !hard, ended: D.result, gameSeconds: Math.round(D.t * 10) / 10, frames: D.i, end: { mode: s.c && s.c.mode, phase: s.c && s.c.phase, kmh: s.c && s.c.kmh, height: s.c && s.c.height }, arrival: D.result === 'landed' ? { hard, firmCountedBy04: s.c && s.c.stats ? s.c.stats.firm : null } : null,
    mishaps: s.bus.filter((e) => e.includes('mishap')).length, summary: sum, films, stills: shots, log: D.log, errors, missing, notes };
  // (the skim piece, with the rule in: a pass in which she was brought down for a graze or a brush and never touched the
  // water is a FAILURE. Until 2026-12-22 `brush:none` was only written down, and the 200 km/h brush that never touched
  // in seven runs passed every time)
  // (2026-12-22, later: EVERY contact a pass is flown for is required, by whichever hand: `direct:none` was written down
  // and passed, as `brush:none` had been. A stick's pass must also be flown away from the water afterwards. A crash in a
  // pass that did not mean one fails the run; a pass flown to wreck her that does not, fails it; where 04's old rule or
  // the sea decides (the assistance off, the rougher seas) it is recorded. DAMAGE is not a failure of this piece any
  // more: on a real sea a skim costs her something, and that is the model, not a fault of the run)
  if (result.skim && result.skim.skimOn) {
    const fails = [];
    for (const P of result.skim.passes) {
      for (const x of P.rows) if (/:none$/.test(x.what)) fails.push(`${P.name} ${x.what}: the contact this was flown for never happened`);
      for (const x of P.rows) if (/^(direct|joystick):away$/.test(x.what) && !(x.mode === 'air' && !x.wet && x.keelOverWaterM > 0.3)) fails.push(`${P.name} ${x.what}: she was not flown away from the water (${x.mode}, keel ${x.keelOverWaterM} m over it)`);
      const intent = P.intent || 'survive', crashed = (P.mishaps || 0) > 0;
      if (intent === 'survive' && crashed) fails.push(`${P.name}: a crash that was not meant`);
      if (intent === 'destroy' && !crashed) fails.push(`${P.name}: flown to wreck her, and she was not wrecked`);
    }
    result.skim.crashes = result.skim.passes.filter((P) => (P.mishaps || 0) > 0).map((P) => ({ pass: P.name, intent: P.intent, meant: P.intent !== 'survive' }));
    result.ok = errors.length === 0 && fails.length === 0; result.failed = fails;
  }
  // (the water piece passes by its own assertions and by nothing else: damage and a mishap are what some of its runs are for,
  // and a run in which she never touched the water has failed)
  // (--expectModel: the aircraft file the page asked for and was given. The red M.33 is m33-porco-rosso.glb; the blue one m33.glb)
  if (expectModel) {
    const got = models.filter((m) => m.includes('/' + expectModel)), other = result.models.filter((m) => !m.includes('/' + expectModel));
    result.model = { expected: expectModel, ok: got.some((m) => m.startsWith('200')) && other.length === 0, asked: result.models, paint: result.paint || null };
    if (result.water) result.water.asserts.push({ name: `the aircraft drawn is ${expectModel}: the page asked for that file, was given it, and asked for no other ${plane}`, ok: result.model.ok, detail: { asked: result.models } });
    else if (!result.model.ok) { result.ok = false; result.failed = [...(result.failed || []), `the aircraft file was not ${expectModel}`]; }
  }
  if (result.water) { result.water.summary = { contacts: result.water.contacts.length, crashes: result.water.crashes.length, crashesNotMeant: result.water.crashes.filter((c) => !c.meant).length, alightings: result.water.alightings.length, sprayDrops: result.water.contacts.reduce((n, c) => n + (c.sprayDrops || 0), 0), wakeFed: result.water.contacts.reduce((n, c) => n + (c.wakeFed || 0), 0), pushMostW: Math.max(0, ...result.water.contacts.map((c) => c.pushMostW)), damageAtEnd: s.f && s.f.damage ? s.f.damage.airframe : null }; }
  if (result.water) { const bad = result.water.asserts.filter((x) => !x.ok); result.ok = errors.length === 0 && result.water.asserts.length > 1 && bad.length === 0; result.failed = bad.map((x) => x.name); }
  // (the frame piece passes by its own assertions)
  if (result.frame) { const bad = result.frame.asserts.filter((x) => !x.ok); result.ok = errors.length === 0 && bad.length === 0; result.failed = bad.map((x) => x.name); }
  // (the paused piece passes only if the card did pause, neither the aim nor the lever moved behind it or afterwards, and the hand still reaches her)
  if (result.paused) { const P = result.paused; if (!(P.cardOpen && P.cardOpen.pauses) || P.aimMovedBehindTheCardRad !== 0 || P.aimMovedAfterwardsRad !== 0 || P.leverBehindTheCard !== P.leverBefore || !(P.aimMovedByTheHandAfterwardsRad > 0)) result.ok = false; }
} catch (e) {
  result.error = String(e && e.message ? e.message : e);
  result.errors = errors; result.missing = missing; result.notes = notes;
  try { const trace = await page.evaluate(() => window.__FLIGHT.trace.dump()); writeFileSync(`${out}/trace.json`, JSON.stringify({ ...trace, cadence, real, plane, preset, piece, variant, partial: true })); result.log = await page.evaluate(() => window.__WTT && window.__WTT.log); } catch { /* no page */ }
  try { writeFileSync(`${out}/failed.jpg`, await page.screenshot({ type: 'jpeg', quality: 80 })); } catch { /* no page */ }
} finally {
  if (ff) { try { ff.stdin.end(); } catch { /* gone */ } }
  await browser.close();
}
writeFileSync(`${out}/result.json`, JSON.stringify(result, null, 1));
console.log(JSON.stringify({ ...result, log: undefined, notes: undefined }, null, 1));
process.exit(result.ok ? 0 : 1);
