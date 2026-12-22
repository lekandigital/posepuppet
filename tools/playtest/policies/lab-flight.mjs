// lab-flight — one flight by mouse and keys, played in real time, checked against Lekan's feedback of
// 2026-12-20 (09 Playtest Lab). It needs 18 Flight's layer and its per-frame trace (?flyTrace,
// follow-up of 2026-12-20); on a build without them it says SKIP, which is "unavailable", not a failure.
//
// The hand is 18's own traced flight (tools/playtest/policies/wt-trace.mjs, whose author offered the
// pattern in DECISIONS.md, 2026-12-20 03:15), written again as a policy so that it runs through
// play.mjs: the served build is checked, the whole bus is recorded, the game's own facts are required
// (a takeoff, and an arrival the game did not judge hard), a captured run is stamped, and the record
// carries one line to fly it again. 18's script steps the game on a clock of its own and is the tool
// for frame-for-frame comparison; this one flies on the browser's clock, so it also has frame times.
//
// What it checks, each as its own line of the result (limits are the lab's proposals where the
// specification has none, and say so; how it FEELS is for a person):
//   model       the aircraft file the page asked for is the one that was meant (the red M.33 is its own file)
//   profile     the control scheme and profile that were asked for are the ones in force
//   takeoff     from rotation to the climb her outline is never wholly off the picture, and her fuselage
//               is not off it for more than half a second at a stretch
//   pitch, bank through the dive and pull-out, and the bank and its reversal: how even the drawn turning is from
//               frame to frame (ripple: rms of each frame's turn rate about its five-frame mean, as a share of it)
//   look        C held and the mouse moved: the aim does not move (no steering); the view goes past dead astern;
//               released, it comes back without a jump
//   views       V goes close, cockpit, chase
//   landing     the game's own craft:alight with hard === false, and no mishap (also the run's requirement)
//   frames      the distribution of frame times (on the box these are the box's, never the game's)
//   shadow      NOT judged here: look at the video (the trace has no shadow in it)
//
//   tools/playtest/box.sh play lab-flight --from=<a tree with 18 Flight's follow-up> [--capture] [--flags=m33Livery=porco-rosso]
//   lab-flight-s6b and lab-flight-mc72 are the same flight in the other two aircraft.
const DEG = Math.PI / 180;

export function flightPolicy(plane) {
  return {
    name: plane === 'm33' ? 'lab-flight' : `lab-flight-${plane}`,
    describe: `Board the ${plane} directly, take off by keys and mouse aim, climb, level, dive and pull out, bank and reverse, look round with C held, change views with V, come home and alight.`,
    seconds: 600,
    persona: 'keyboard', // no body at all: nothing but the keys and the mouse reaches the aircraft
    flags: 'flyHarness&flyTrace&flyMode=arcade&flyProfile=mouseAim',
    state: ['flight'],
    goal: { plane },
    requires: ['takeoff', 'soft-arrival'],
    setupSays: `the player is put aboard the ${plane} at its float by the fleet's own board() (boarding is not what this test is about), the pointer is taken as a click would take it, and the flight trace is started`,
    setupWaitMs: 1200,
    setup: function (goal) {
      const A = window.__ARCADE, F = window.__FLIGHT;
      if (!A || !A.fleet) return { error: 'this build has no fleet' };
      if (A.fleet.active) A.fleet.leave(true);
      A.fleet.board(goal.plane);
      if (F && F.lock) F.lock(true);
      if (F && F.trace) F.trace.start();
      return { boarded: goal.plane, flightLayer: !!F, trace: !!(F && F.trace) };
    },
    collect: [{
      name: 'flightTrace',
      count: function () { const F = window.__FLIGHT; return F && F.trace ? F.trace.dump().rows.length : 0; },
      part: function (from, n) { return window.__FLIGHT.trace.dump().rows.slice(from, from + n); },
      meta: function () { const d = window.__FLIGHT && window.__FLIGHT.trace ? window.__FLIGHT.trace.dump() : null; return d ? { columns: d.columns, marks: d.marks, held: d.held } : null; },
    }],
    policy: function (s, t, mem, goal) {
      const A = s.arcade, c = A && A.craft, f = A && A.flight;
      if (!c || !f || !window.__FLIGHT || !window.__FLIGHT.trace) return { tag: 'no flight layer with a trace in this build', done: true };
      // the hand: [what, …]. wait s · key code down · tap code · drag right° up° over s · elev to° over s · until name max s · mark text
      const SCRIPT = [
        ['wait', 1], ['mark', 'aboard'], ['key', 'KeyW', 1], ['wait', 1.7], ['key', 'KeyW', 0], ['until', 'cast off', 60], ['mark', 'cast-off'],
        ['key', 'KeyS', 1], ['until', 'lever at a third', 6], ['key', 'KeyS', 0], ['mark', 'taxi'], ['wait', 2], ['drag', 6, 0, 0.5], ['wait', 1.5], ['drag', -6, 0, 0.5], ['wait', 1.5],
        ['mark', 'run'], ['key', 'KeyW', 1], ['until', 'lever open', 8], ['key', 'KeyW', 0], ['until', 'flying speed', 150], ['mark', 'rotate'], ['drag', 0, 9, 0.5], ['until', 'off the water', 40], ['mark', 'liftoff'],
        ['wait', 1.2], ['mark', 'climb-ease'], ['drag', 0, 4, 1], ['wait', 3], ['mark', 'climb-steepen'], ['drag', 0, 16, 0.8], ['wait', 4], ['mark', 'climbing'], ['until', 'height for the piece', 90],
        ['mark', 'level'], ['elev', 0, 1], ['wait', 4], ['mark', 'small-corrections'], ['drag', 4, 0, 0.3], ['wait', 1.5], ['drag', -4, 0, 0.3], ['wait', 1.5], ['drag', 0, 3, 0.3], ['wait', 1.2], ['drag', 0, -3, 0.3], ['wait', 1.5],
        ['mark', 'dive'], ['elev', -30, 0.8], ['wait', 1.2], ['until', 'down to 130 m', 8], ['mark', 'pull-out'], ['elev', 6, 0.6], ['wait', 4], ['elev', 0, 0.6], ['wait', 2], ['mark', 'pitch-done'],
        ['mark', 'bank-right'], ['drag', 70, 0, 0.5], ['wait', 2.4], ['mark', 'reverse'], ['drag', -140, 0, 0.35], ['wait', 4], ['until', 'on the aim', 20], ['wait', 1.5], ['mark', 'bank-done'],
        ['mark', 'look-orbit'], ['key', 'KeyC', 1], ['drag', 120, 10, 1], ['wait', 0.5], ['drag', 120, 0, 1], ['wait', 0.5], ['mark', 'look-release'], ['key', 'KeyC', 0], ['wait', 2.5], ['mark', 'look-done'],
        ['mark', 'views'], ['tap', 'KeyV'], ['wait', 1.5], ['tap', 'KeyV'], ['wait', 1.5], ['tap', 'KeyV'], ['wait', 1.5], ['mark', 'views-done'],
        ['mark', 'approach'], ['key', 'KeyS', 1], ['until', 'throttle closed', 8], ['key', 'KeyS', 0], ['elev', -12, 0.6], ['until', 'down to 150 m', 180], ['elev', 2, 0.6], ['until', 'down to 12 m', 240], ['until', 'on the water', 120], ['mark', 'alighted'], ['wait', 3.4],
      ];
      const UNTIL = {
        'cast off': () => c.phase === 'free', 'lever at a third': () => f.throttle <= 0.36, 'lever open': () => f.throttle >= 0.98, 'flying speed': () => c.kmh > c.stallKmh * 1.12,
        'off the water': () => c.mode === 'air' && c.height > 0.5, 'height for the piece': () => c.height > 220, 'down to 130 m': () => c.height < 130, 'on the aim': () => f.off < 0.05,
        'throttle closed': () => f.throttle <= 0.02, 'down to 150 m': () => c.height < 150, 'down to 12 m': () => c.height < 12, 'on the water': () => c.mode === 'water',
      };
      const COUNTS_PER_DEG = (Math.PI / 180) / 0.0022; // mouse counts for a degree of aim at sensitivity 1 (controls.ts)
      if (mem.i === undefined) { mem.i = 0; mem.since = t; mem.held = []; mem.marks = []; mem.gave = {}; }
      const out = { tag: '', keys: mem.held, mouse: { dx: 0, dy: 0 } };
      for (let guard = 0; guard < 40; guard++) {
        const step = SCRIPT[mem.i];
        if (!step) { mem.finished = true; return { tag: 'flown', keys: [], done: true, note: 'the whole flight was flown' }; }
        const el = t - mem.since, next = () => { mem.i++; mem.since = t; mem.drag = null; };
        const kind = step[0];
        if (kind === 'mark') { mem.marks.push({ what: step[1], t: +t.toFixed(2) }); window.__FLIGHT.trace.mark(step[1]); out.note = step[1]; next(); continue; }
        if (kind === 'key') { mem.held = step[2] ? [...new Set([...mem.held, step[1]])] : mem.held.filter((k) => k !== step[1]); out.keys = mem.held; next(); continue; }
        if (kind === 'wait') { if (el >= step[1]) { next(); continue; } out.tag = `waiting (${SCRIPT.slice(0, mem.i).reverse().find((x) => x[0] === 'mark')?.[1] ?? ''})`; return out; }
        if (kind === 'tap') { if (el < 0.07) { out.keys = [...mem.held, step[1]]; out.tag = `tap ${step[1]}`; return out; } next(); continue; }
        if (kind === 'until') {
          if (UNTIL[step[1]]()) { next(); continue; }
          if (el > step[2]) { mem.gave = { what: step[1], after: step[2] }; return { tag: 'gave up', keys: [], done: true, note: `gave up waiting for "${step[1]}" after ${step[2]} s` }; }
          out.tag = `until ${step[1]}`; return out;
        }
        if (kind === 'drag' || kind === 'elev') {
          // a drag is so many degrees of aim over so many seconds; `elev` is a drag to an elevation of the aim
          if (!mem.drag) { const up = kind === 'elev' ? step[1] - (f.aim ? f.aim.elev * 180 / Math.PI : 0) : step[2]; mem.drag = { x: kind === 'elev' ? 0 : step[1] * COUNTS_PER_DEG, y: -up * COUNTS_PER_DEG, over: kind === 'elev' ? step[2] : step[3], sent: 0 }; }
          const d = mem.drag, share = Math.min(1, el / d.over) - d.sent;
          d.sent += share;
          out.mouse = { dx: d.x * share, dy: d.y * share }; // (the game's stand-in for a taken pointer accepts parts of a count) out.tag = kind === 'elev' ? `ring to ${step[1]}°` : `drag ${step[1]}° right, ${step[2]}° up`;
          if (d.sent >= 1) next();
          return out;
        }
        next();
      }
      return out;
    },
    score({ mem, collected, events, loaded, frames, samples, goal }) {
      const tr = collected && collected.flightTrace;
      if (!tr || !tr.meta || tr.rows.length < 300) return { verdict: `SKIP: this build has no flight trace to fly against (18 Flight's follow-up of 2026-12-20: ?flyTrace); ${tr ? tr.rows.length : 0} rows` };
      const C = Object.fromEntries(tr.meta.columns.map((k, i) => [k, i])), R = tr.rows, M = tr.meta.marks;
      const at = (what) => { const m = M.find((x) => x.what === what); return m ? m.i : null; };
      const between = (a, b) => { const i = at(a), j = at(b); return i === null || j === null ? [] : R.filter((r) => r[C.i] >= i && r[C.i] < j); };
      const r2 = (x, d = 2) => (Number.isFinite(x) ? +x.toFixed(d) : null);
      const pct = (a, p) => { if (!a.length) return null; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.floor(p * s.length))]; };
      const checks = [];
      const check = (id, ok, text) => checks.push({ id, ok, text });
      // ---- model and profile
      const mine = (loaded && loaded.ok ? loaded.ok : []).filter((u) => u.startsWith('/models/arcade/') && u.includes(`/${goal.plane}`));
      check('model', mine.length > 0 && !(loaded.missing || []).some((m) => m.includes('/models/')), `aircraft files the page asked for: ${mine.join(', ') || 'NONE'}${(loaded.missing || []).length ? ` · not found: ${loaded.missing.slice(0, 3).join(', ')}` : ''}`);
      const f0 = (samples.find((x) => x.s && x.s.arcade && x.s.arcade.flight) || { s: { arcade: { flight: {} } } }).s.arcade.flight;
      check('profile', f0.profile === 'mouseAim' && f0.preset === 'arcade', `scheme ${f0.scheme}, profile ${f0.profile}, preset ${f0.preset} (asked for: mouseAim, arcade)`);
      // ---- takeoff framing: from rotation until the climb is established
      {
        const W = between('rotate', 'climbing');
        let whollyOff = 0, run = 0, longest = 0, low = 9;
        for (const r of W) {
          const off = r[C.bx1] < -1 || r[C.bx0] > 1 || r[C.by1] < -1 || r[C.by0] > 1;
          if (off) whollyOff += r[C.dt];
          if (r[C.outF] > 0) { run += r[C.dt]; longest = Math.max(longest, run); } else run = 0;
          low = Math.min(low, r[C.by0]);
        }
        check('takeoff', W.length > 30 && whollyOff === 0 && longest <= 0.5, W.length > 30 ? `rotation to climb (${W.length} frames): wholly off the picture for ${r2(whollyOff)} s; fuselage partly off for ${r2(longest)} s at the longest (the lab's limit: 0.5 s); her lowest edge reached ${r2(low)} (−1 is the bottom of the picture)` : 'the take-off was not flown');
      }
      // ---- how even the drawn turning is, frame to frame
      const qAngle = (a, b) => { const x = a[3] * b[0] - a[0] * b[3] - a[1] * b[2] + a[2] * b[1], y = a[3] * b[1] + a[0] * b[2] - a[1] * b[3] - a[2] * b[0], z = a[3] * b[2] - a[0] * b[1] + a[1] * b[0] - a[2] * b[3], w = a[3] * b[3] + a[0] * b[0] + a[1] * b[1] + a[2] * b[2]; return 2 * Math.atan2(Math.hypot(x, y, z), Math.abs(w)); };
      const ripple = (W) => {
        const rate = [];
        for (let i = 1; i < W.length; i++) { const a = W[i - 1], b = W[i]; if (b[C.dt] > 0) rate.push(qAngle([a[C.rqx], a[C.rqy], a[C.rqz], a[C.rqw]], [b[C.rqx], b[C.rqy], b[C.rqz], b[C.rqw]]) / b[C.dt]); }
        if (rate.length < 20) return null;
        let num = 0, den = 0, worst = 0;
        for (let i = 2; i < rate.length - 2; i++) { const m = (rate[i - 2] + rate[i - 1] + rate[i] + rate[i + 1] + rate[i + 2]) / 5; num += (rate[i] - m) ** 2; den += m; worst = Math.max(worst, Math.abs(rate[i] - m)); }
        const n = rate.length - 4, mean = den / n;
        return { ripple: mean > 0.01 ? Math.sqrt(num / n) / mean : 0, worstDegS: worst / (Math.PI / 180), meanDegS: mean / (Math.PI / 180), frames: rate.length };
      };
      for (const [id, a, b, what] of [['pitch', 'dive', 'pitch-done', 'the dive and the pull-out'], ['bank', 'bank-right', 'bank-done', 'the bank and its reversal']]) {
        const q = ripple(between(a, b));
        check(id, !!q && q.ripple <= 0.15, q ? `${what} (${q.frames} frames, turning at ${r2(q.meanDegS, 1)}°/s on average): ripple ${r2(q.ripple * 100, 0)} % of the turn rate (the lab's limit: 15 %); the largest single-frame departure ${r2(q.worstDegS, 1)}°/s` : `${what} was not flown`);
      }
      // ---- free look: no steering, past dead astern, back without a jump
      {
        const W = between('look-orbit', 'look-release'), after = between('look-release', 'look-done');
        const heldLook = W.filter((r) => (r[C.held] & 1) === 1);
        const span = (k) => (heldLook.length ? Math.max(...heldLook.map((r) => r[k])) - Math.min(...heldLook.map((r) => r[k])) : null);
        const moved = heldLook.reduce((n, r) => n + Math.abs(r[C.mdx]) + Math.abs(r[C.mdy]), 0);
        const aimMoved = heldLook.length ? Math.hypot(span(C.aimPsi), span(C.aimElev)) / (Math.PI / 180) : null;
        const far = heldLook.length ? Math.max(...heldLook.map((r) => Math.abs(r[C.lookYaw]))) / (Math.PI / 180) : 0;
        const { jump, jumpRate, jumpMs, settled } = cameraReturn(after, C);
        check('look', heldLook.length > 20 && moved > 500 && aimMoved <= 0.2 && far >= 200 && jumpRate <= JUMP_DEG_S && settled !== null, heldLook.length > 20 ? `C held for ${heldLook.length} frames with ${Math.round(moved)} mouse counts: the aim moved ${r2(aimMoved, 3)}° (no steering means none); the view went ${r2(far, 0)}° round (240 asked for; a stop at 180 is a failure); released, it was back within 2° after ${settled === null ? 'NEVER in 2.5' : r2(settled)} s, the camera turning at ${r2(jumpRate, 0)}°/s at the most on the way (the lab's limit: ${JUMP_DEG_S}°/s, which is 15° in a sixtieth of a second); its largest turn in one frame ${r2(jump, 1)}°, in a frame of ${r2(jumpMs, 1)} ms` : 'the look was not flown');
      }
      // ---- the views
      {
        // (the view she was in BEFORE the first press is the row just before the mark: the press and the mark are made in
        // the same step, and the view has already changed in the first row after it. Left out on 2026-12-20, run
        // flight-m33-01: the check read "close → cockpit → chase" and failed a game that had done it right.)
        const i0 = at('views'), before = i0 === null ? null : [...R].reverse().find((r) => r[C.i] < i0);
        const W = between('views', 'views-done'), seq = before ? [before[C.view]] : [];
        for (const r of W) if (seq.at(-1) !== r[C.view]) seq.push(r[C.view]);
        check('views', seq.join(',') === '0,1,2,0', `V three times: the view went ${seq.map((v) => ['chase', 'close', 'cockpit'][v] ?? v).join(' → ') || 'nowhere'} (wanted chase → close → cockpit → chase)`);
      }
      // ---- the landing, from the game's own bus
      {
        const ev = events.filter((e) => !e.early), off = ev.filter((e) => e.type === 'craft:takeoff').at(-1), down = off ? ev.filter((e) => e.type === 'craft:alight' && e.t > off.t).at(-1) : null, mishap = ev.filter((e) => e.type === 'craft:mishap').length;
        check('landing', !!(down && down.d && down.d.hard === false && mishap === 0), down ? `craft:alight at ${r2(down.t / 1000, 1)} s: hard = ${down.d && down.d.hard}, ${down.d && Math.round(down.d.kmh)} km/h; ${mishap} mishaps` : off ? 'took off and never alighted' : 'never took off');
      }
      // ---- frame times (reported; judged only by a measurement on the Mac)
      const dts = []; for (let i = 1; i < frames.length; i++) dts.push(frames[i] - frames[i - 1]);
      const judged = checks.filter((c) => c.ok !== null), failed = judged.filter((c) => !c.ok);
      const gave = mem.gave && mem.gave.what ? ` (the hand gave up waiting for "${mem.gave.what}")` : '';
      return {
        aircraft: goal.plane, ...Object.fromEntries(checks.map((c) => [c.id, `${c.ok ? 'yes' : 'NO'}: ${c.text}`])),
        'frame times (ms)': `p50 ${r2(pct(dts, 0.5), 1)}, p95 ${r2(pct(dts, 0.95), 1)}, p99 ${r2(pct(dts, 0.99), 1)}, longest ${r2(Math.max(...dts), 0)} over ${dts.length} frames`,
        shadow: 'not judged by this check: look at the video',
        checks,
        verdict: !mem.finished ? `FAIL: the flight was not flown to its end${gave}; ${failed.length} of ${judged.length} checks failed` : failed.length ? `FAIL: ${failed.map((c) => c.id).join(', ')}` : `PASS: ${judged.length} of ${judged.length} checks`,
      };
    },
  };
}
/** the most the camera may turn, degrees a second, as it comes back from a free look: 15 degrees in a frame at 60 a second.
 *  Until 2026-12-21 the limit was 15 degrees in ONE FRAME whatever the frame's length: on the loaded box a captured run
 *  drops frames, a frame of 33 ms turned 16.4 degrees at the very rate its 16.7 ms neighbours turned 8, and two flights
 *  were called a jump that had none. A jump is a rate, so it is judged as one (the game's own time step, not the look's clock). */
export const JUMP_DEG_S = 900;
/** the camera's way back after C is let go: the largest turn in one frame (degrees), the frame's length (ms), the highest
 *  rate (degrees a second), and when the view was back within 2 degrees (seconds; null: never). `after`: the trace's rows */
export function cameraReturn(after, C) {
  let jump = 0, jumpRate = 0, jumpMs = 0, settled = null;
  for (let i = 1; i < after.length; i++) {
    const a = after[i - 1], b = after[i];
    const dot = a[C.cfx] * b[C.cfx] + a[C.cfy] * b[C.cfy] + a[C.cfz] * b[C.cfz];
    const deg = Math.acos(Math.min(1, Math.max(-1, dot))) / (Math.PI / 180), dt = b[C.dt] > 0 ? b[C.dt] : b[C.t] - a[C.t];
    if (deg > jump) { jump = deg; jumpMs = dt * 1000; }
    if (dt > 0) jumpRate = Math.max(jumpRate, deg / dt);
    if (settled === null && Math.abs(b[C.lookYaw]) < 2 * Math.PI / 180) settled = b[C.t] - after[0][C.t];
  }
  return { jump, jumpRate, jumpMs, settled };
}

export default flightPolicy('m33');
