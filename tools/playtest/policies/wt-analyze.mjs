// wt-analyze.mjs — what a per-frame flight trace says (18 Flight, the follow-up of 2026-12-20).
// Pure functions over the rows wt-trace.mjs saves (src/arcade/flight/trace.ts names the columns), and a
// small command line:
//
//   node tools/playtest/policies/wt-analyze.mjs <run dir | trace.json>                 one run's figures
//   node tools/playtest/policies/wt-analyze.mjs <run A> <run B> [--same-hand]          two runs side by side; with
//        --same-hand also how far apart the two aircraft were, frame for frame (the same flight with and without C held);
//        with --stretch=<mark>,<mark> the two are laid together at the first mark and compared to the second
//
// Every figure is of what was DRAWN, frame by frame. None is a frame rate: the virtual clock has none.

import { readFileSync, existsSync, statSync } from 'node:fs';

const DEG = Math.PI / 180;
const pct = (a, p) => { if (!a.length) return 0; const s = [...a].sort((x, y) => x - y); return s[Math.min(s.length - 1, Math.max(0, Math.ceil(p * s.length) - 1))]; };
const r = (x, d = 3) => { const k = 10 ** d; return Math.round(x * k) / k; };
const med = (a) => pct(a, 0.5);
const rms = (a) => (a.length ? Math.sqrt(a.reduce((s, x) => s + x * x, 0) / a.length) : 0);

export function load(path) {
  const p = existsSync(path) && statSync(path).isDirectory() ? `${path}/trace.json` : path;
  return JSON.parse(readFileSync(p, 'utf8'));
}

/** angle between two unit quaternions, rad (from the vector part of the turn between them: the cosine form has no
 *  precision left for the hundredths of a degree a frame turns through) */
const qAngle = (a, b) => {
  const [ax, ay, az, aw] = a, [bx, by, bz, bw] = b;
  const x = aw * bx - ax * bw - ay * bz + az * by, y = aw * by + ax * bz - ay * bw - az * bx, z = aw * bz - ax * by + ay * bx - az * bw, w = aw * bw + ax * bx + ay * by + az * bz;
  return 2 * Math.atan2(Math.hypot(x, y, z), Math.abs(w));
};

export function summarize(trace, { real = false } = {}) {
  const C = Object.fromEntries(trace.columns.map((c, i) => [c, i])), R = trace.rows, n = R.length, marks = trace.marks || [];
  if (n < 10) return { frames: n };
  const g = (i, c) => R[i][C[c]];
  const markAt = (what) => { const m = marks.find((x) => x.what === what); return m ? m.i : -1; };
  const nearMark = (i) => { let best = ''; for (const m of marks) if (m.i <= i) best = m.what; return best; };
  const dts = R.map((x) => x[C.dt] * 1000);
  const realInt = []; for (let i = 1; i < n; i++) realInt.push(g(i, 'realMs') - g(i - 1, 'realMs'));
  const iv = real ? realInt : dts;

  // ---- the flight model's steps a frame
  const steps = {}; for (let i = 0; i < n; i++) { const s = g(i, 'steps'); steps[s] = (steps[s] || 0) + 1; }

  // ---- how evenly she was drawn to move: each frame's drawn speed over the middle speed of the frames about it.
  // 1 is even. A frame drawn where it stood reads 0; one that makes up for it reads 2.
  const sp = new Array(n).fill(0), cs = new Array(n).fill(0), rot = new Array(n).fill(0);
  for (let i = 1; i < n; i++) {
    const dt = g(i, 'dt');
    sp[i] = Math.hypot(g(i, 'rx') - g(i - 1, 'rx'), g(i, 'ry') - g(i - 1, 'ry'), g(i, 'rz') - g(i - 1, 'rz')) / dt;
    cs[i] = Math.hypot(g(i, 'cx') - g(i - 1, 'cx'), g(i, 'cy') - g(i - 1, 'cy'), g(i, 'cz') - g(i - 1, 'cz')) / dt;
    rot[i] = qAngle([g(i, 'rqx'), g(i, 'rqy'), g(i, 'rqz'), g(i, 'rqw')], [g(i - 1, 'rqx'), g(i - 1, 'rqy'), g(i - 1, 'rqz'), g(i - 1, 'rqw')]) / dt;
  }
  // (against the MEAN of the eleven frames about it: a frame drawn one step on reads -33 % where its neighbours are drawn two)
  const ripple = (v, minV, pick) => {
    const out = [], twice = [];
    for (let i = 6; i < n - 6; i++) {
      if (pick && !pick(i)) continue;
      const w = v.slice(i - 5, i + 6), m = w.reduce((s, x) => s + x, 0) / w.length;
      if (m > minV) { out.push(v[i] / m - 1); twice.push(v[i - 1] > 0.05 * m ? v[i] / v[i - 1] : 9); }
    }
    return { out, twice };
  };
  const inAir = (i) => g(i, 'rigid') === 1 && g(i - 1, 'rigid') === 1;
  const onWater = (i) => g(i, 'air') === 0 && g(i - 1, 'air') === 0;
  const fig = ({ out: a, twice }) => ({ frames: a.length, rmsPct: r(100 * rms(a), 1), worstPct: r(100 * Math.max(0, ...a.map(Math.abs)), 1), stoodStill: a.filter((x) => x < -0.9).length, twiceTheFrameBefore: twice.filter((x) => x > 1.8).length });
  const moved = { air: fig(ripple(sp, 15, inAir)), water: fig(ripple(sp, 8, onWater)), cameraAir: fig(ripple(cs, 15, inAir)), turningAir: fig(ripple(rot, 8 * DEG, inAir)) };

  // ---- steps in what was drawn: the camera against the aircraft, the camera's direction, her own attitude.
  // A change of speed between one frame and the next that the frames about it do not have.
  const jumps = (val, label, unit, floor) => {
    const d = []; for (let i = 2; i < n; i++) d.push({ i, v: Math.abs(val(i) - val(i - 1)) });
    const all = d.map((x) => x.v), base = Math.max(pct(all, 0.9), floor);
    const top = d.filter((x) => x.v > 4 * base).sort((a, b) => b.v - a.v).slice(0, 6).map((x) => ({ t: g(x.i, 't'), i: x.i, [unit]: r(x.v, 2), after: nearMark(x.i) }));
    return { label, p90: r(base, 3), count: d.filter((x) => x.v > 4 * base).length, worst: top };
  };
  const rel = (i, k) => (g(i, 'c' + k) - g(i, 'r' + k));
  const relSpeed = (i) => Math.hypot(rel(i, 'x') - rel(i - 1, 'x'), rel(i, 'y') - rel(i - 1, 'y'), rel(i, 'z') - rel(i - 1, 'z')) / g(i, 'dt');
  const camTurn = (i) => Math.acos(Math.min(1, g(i, 'cfx') * g(i - 1, 'cfx') + g(i, 'cfy') * g(i - 1, 'cfy') + g(i, 'cfz') * g(i - 1, 'cfz'))) / g(i, 'dt') / DEG;
  const steady = { cameraAgainstAircraft: jumps(relSpeed, 'the camera against the aircraft: change of speed frame to frame', 'mps', 0.5), cameraDirection: jumps(camTurn, 'the camera\'s direction: change of turn rate frame to frame', 'degps', 4), attitude: jumps((i) => rot[i] / DEG, 'her drawn attitude: change of turn rate frame to frame', 'degps', 6) };

  // ---- the hand-overs: what the frame at each one did to her drawn height and attitude, beside the frame before it
  const hand = [];
  for (const m of marks) if (m.what === 'rigid:on' || m.what === 'rigid:off') {
    const i = m.i; if (i < 2 || i >= n) continue;
    hand.push({ what: m.what === 'rigid:on' ? 'unstick' : 'back on the water', t: m.t, heightStepM: r(g(i, 'ry') - g(i - 1, 'ry'), 3), heightStepBeforeM: r(g(i - 1, 'ry') - g(i - 2, 'ry'), 3), attitudeStepDeg: r((rot[i] * g(i, 'dt')) / DEG, 2), attitudeStepBeforeDeg: r((rot[i - 1] * g(i - 1, 'dt')) / DEG, 2), cameraHeightStepM: r(g(i, 'cy') - g(i - 1, 'cy'), 3) });
  }

  // ---- her outline on the picture (chase and close views, the view not turned away by free look or look back)
  const lo = markAt('run'), lf = markAt('liftoff');
  // (not in the cockpit, not turned away by free look or look back, and not in the second after a change of view, which
  // carries the camera through her)
  const changes = marks.filter((m) => m.what.startsWith('view:')).map((m) => m.t);
  const settledView = (i) => { const t = g(i, 't'); for (const c of changes) if (t >= c - 0.05 && t < c + 1.0) return false; return true; };
  const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
  const watching = (i) => g(i, 'view') !== 2 && (g(i, 'held') & 3) === 0 && Math.abs(wrap(g(i, 'lookYaw'))) < 0.02 && Math.abs(g(i, 'lookPitch')) < 0.02 && settledView(i);
  const off = (i) => g(i, 'outF') + g(i, 'outW') + g(i, 'outT');
  const view = (from, to, name) => {
    let frames = 0, bad = 0, run = 0, longest = 0, secs = 0, worstAt = -1, low = 9, high = -9, parts = { fuselage: 0, wing: 0, tail: 0 };
    for (let i = Math.max(0, from); i < Math.min(n, to); i++) {
      if (!watching(i)) continue; frames++;
      low = Math.min(low, g(i, 'by0')); high = Math.max(high, g(i, 'by1'));
      if (off(i) > 0) { bad++; run++; secs += g(i, 'dt'); if (run > longest) { longest = run; worstAt = g(i, 't'); } if (g(i, 'outF')) parts.fuselage++; if (g(i, 'outW')) parts.wing++; if (g(i, 'outT')) parts.tail++; } else run = 0;
    }
    return { window: name, frames, framesPartlyOff: bad, secondsPartlyOff: r(secs, 2), longestRunFrames: longest, at: worstAt, lowestEdge: r(low, 2), highestEdge: r(high, 2), parts };
  };
  const tAt = (t) => { let i = 0; while (i < n - 1 && g(i, 't') < t) i++; return i; };
  const outline = [view(0, n, 'whole flight')];
  if (lo >= 0 && lf >= 0) outline.push(view(lo, tAt(g(lf, 't') + 6), 'take-off (the run to six seconds after lift-off)'));
  // the camera lifted off the boom by the sea or the ground
  let lifted = 0, liftMax = 0; for (let i = 0; i < n; i++) { const l = g(i, 'floorUp'); if (l > 0.01) lifted++; liftMax = Math.max(liftMax, l); }

  // ---- the two marks against the camera that drew the frame: her nose's cross and the aim's ring, worked out again here
  // from the attitude she was drawn at and the camera as it was finally placed (after the floor, the boom, the push out
  // of the float and the turn that keeps her on the picture). The picture's shape is found from the rows themselves.
  let markErr = 0, markFrames = 0, aspect = trace.aspect || 0;
  {
    const cam = (i) => { const f = [g(i, 'cfx'), g(i, 'cfy'), g(i, 'cfz')], u = [g(i, 'cux'), g(i, 'cuy'), g(i, 'cuz')]; const rt = [f[1] * u[2] - f[2] * u[1], f[2] * u[0] - f[0] * u[2], f[0] * u[1] - f[1] * u[0]]; return { f, u, rt, t: Math.tan((g(i, 'fov') * DEG) / 2) }; };
    const noseDir = (i) => { const x = g(i, 'rqx'), y = g(i, 'rqy'), z = g(i, 'rqz'), w = g(i, 'rqw'); return [2 * (x * z + w * y), 2 * (y * z - w * x), 1 - 2 * (x * x + y * y)]; };
    const dot3 = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
    // (the shape: from a frame whose nose mark is well off the centre line)
    for (let i = 0; i < n && !aspect; i++) { const c = cam(i), d = noseDir(i), zf = dot3(d, c.f), nx = g(i, 'noseX'); if (zf > 0.3 && Math.abs(nx) > 0.2 && Math.abs(nx) < 0.9) aspect = dot3(d, c.rt) / zf / c.t / nx; }
    if (!aspect && !trace.aspect) aspect = 16 / 9; // (no frame to tell it from: the harness's ordinary picture)
    if (aspect > 0.3 && aspect < 4) for (let i = 0; i < n; i++) {
      const c = cam(i), d = noseDir(i), zf = dot3(d, c.f); if (zf < 0.1) continue;
      const x = dot3(d, c.rt) / zf / (c.t * aspect), y = dot3(d, c.u) / zf / c.t;
      if (Math.abs(x) > 1.5 || Math.abs(y) > 1.5) continue;
      markErr = Math.max(markErr, Math.hypot(x - g(i, 'noseX'), y - g(i, 'noseY'))); markFrames++;
    }
  }

  // ---- free look: the aim must not move while C is held, nor in the frame it is pressed or let go
  let aimMoved = 0, lookFrames = 0, edge = 0;
  for (let i = 1; i < n; i++) {
    const a = g(i, 'held') & 1, b = g(i - 1, 'held') & 1;
    const d = Math.hypot(g(i, 'aimPsi') - g(i - 1, 'aimPsi'), g(i, 'aimElev') - g(i - 1, 'aimElev'));
    if (a) { lookFrames++; aimMoved = Math.max(aimMoved, d); }
    if (a !== b) edge = Math.max(edge, d);
  }
  // the view's own turn at each press and release: the largest change of free-look angle in one frame around it
  const lookEdges = [];
  for (const m of marks) if (m.what === 'look:on' || m.what === 'look:off') {
    let worst = 0, at = m.i; for (let i = Math.max(1, m.i - 1); i < Math.min(n, m.i + 20); i++) { const d = Math.hypot(wrap(g(i, 'lookYaw') - g(i - 1, 'lookYaw')), g(i, 'lookPitch') - g(i - 1, 'lookPitch')) / g(i, 'dt'); if (d > worst) { worst = d; at = i; } }
    // (for a release: how far the view travelled coming back, and how long it took to be within a degree of ahead)
    let travel = 0, back = null;
    if (m.what === 'look:off') for (let i = Math.max(1, m.i); i < Math.min(n, m.i + 400); i++) { if (g(i, 'held') & 1) break; travel += Math.abs(wrap(g(i, 'lookYaw') - g(i - 1, 'lookYaw'))); if (Math.abs(wrap(g(i, 'lookYaw'))) < DEG && Math.abs(g(i, 'lookPitch')) < DEG) { back = r(g(i, 't') - m.t, 2); break; } }
    lookEdges.push({ what: m.what, t: m.t, lookYawDeg: r(wrap(g(Math.min(n - 1, m.i), 'lookYaw')) / DEG, 1), fastestTurnDegPerS: r(worst / DEG, 0), framesAfter: at - m.i, ...(m.what === 'look:off' ? { returnTravelDeg: r(travel / DEG, 0), backAheadAfterS: back } : {}) });
  }

  // ---- the hand to the aircraft: from the first frame of a mouse movement (after a quiet third of a second) to the
  // first frame the aim has moved, the first a control surface has, and the first her drawn attitude has
  const delays = [];
  let quiet = 99;
  for (let i = 1; i < n - 40; i++) {
    const moving = g(i, 'mdx') !== 0 || g(i, 'mdy') !== 0;
    if (moving && quiet > 0.33 && g(i, 'rigid') === 1 && (g(i, 'held') & 1) === 0) {
      const t0 = g(i, 't') - g(i, 'dt');
      const first = (test) => { for (let j = i; j < i + 40; j++) if (test(j)) return { frames: j - i, ms: r((g(j, 't') - t0) * 1000, 1) }; return null; };
      const aim = first((j) => Math.hypot(g(j, 'aimPsi') - g(i - 1, 'aimPsi'), g(j, 'aimElev') - g(i - 1, 'aimElev')) > 1e-4);
      const base = Math.max(1e-4, ...[1, 2, 3, 4].map((k) => Math.abs(g(i - k, 'da') - g(i - k - 1, 'da')) + Math.abs(g(i - k, 'de') - g(i - k - 1, 'de')) + Math.abs(g(i - k, 'dr') - g(i - k - 1, 'dr'))));
      const surf = first((j) => Math.abs(g(j, 'da') - g(j - 1, 'da')) + Math.abs(g(j, 'de') - g(j - 1, 'de')) + Math.abs(g(j, 'dr') - g(j - 1, 'dr')) > 3 * base + 2e-3);
      const rb = Math.max(...[1, 2, 3, 4].map((k) => Math.abs(rot[i - k] - rot[i - k - 1])));
      const att = first((j) => Math.abs(rot[j] - rot[j - 1]) > 3 * rb + 0.4 * DEG);
      delays.push({ t: r(t0, 2), after: nearMark(i), aim, surface: surf, drawnAttitude: att });
    }
    quiet = moving ? 0 : quiet + g(i, 'dt');
  }
  const dms = (k) => delays.map((d) => d[k] && d[k].ms).filter((x) => typeof x === 'number');

  // ---- a skim (the columns of 2026-12-20): every contact with the water while she flew on, what it did to her, and
  // what 04's mode did meanwhile. (A row is the flight model's last step of the frame: a touch of one step between two
  // frames shows in `wetT` of the next row, not as a row of its own.)
  let skim = null;
  if (C.clr !== undefined) {
    const contacts = []; let cur = null, lowDry = 99, lowDryFrames = 0, openLow = 0, low = 0, dmg = 0, seaN = [], groundWet = 0, wakeFrames = 0;
    const modes = [];
    for (let i = 0; i < n; i++) {
      const air = g(i, 'air') === 1, wl = g(i, 'wload'), clr = g(i, 'clr'), wetT = g(i, 'wetT');
      if (i && g(i, 'air') !== g(i - 1, 'air')) modes.push({ t: r(g(i, 't'), 2), to: air ? 'air' : 'water', kmh: r(g(i, 'V') * 3.6, 0), after: nearMark(i) });
      dmg = Math.max(dmg, g(i, 'dmg'));
      if (air && clr < 90 && clr < 8) { low++; openLow += g(i, 'open') > 0.5 ? 1 : 0; seaN.push(g(i, 'seaN')); }
      const wet = air && (wl > 0 || (wetT > 0 && clr < 0.05));
      if (wet) {
        if (!cur) { cur = { t: r(g(i, 't'), 2), after: nearMark(i), kmhIn: r(g(Math.max(0, i - 1), 'V') * 3.6, 1), sinkIn: r(-(g(i, 'sy') - g(Math.max(0, i - 1), 'sy')) / Math.max(g(i, 'dt'), 1e-4), 2), closingIn: r(g(i, 'un'), 2), most: 0, lowest: 99, peakG: 0, frames: 0, ground: 0, wake: 0, lost: 0, seconds: 0 }; contacts.push(cur); }
        cur.frames++; cur.most = Math.max(cur.most, wl); cur.lowest = Math.min(cur.lowest, clr); cur.peakG = Math.max(cur.peakG, g(i, 'n')); cur.lost = Math.max(cur.lost, g(i, 'vlost') * 3.6); cur.seconds = Math.max(cur.seconds, wetT);
        if (g(i, 'lim') === 3) { cur.ground++; groundWet++; }
        if (g(i, 'wake') === 1) { cur.wake++; wakeFrames++; }
        cur.kmhOut = r(g(i, 'V') * 3.6, 1); cur.until = r(g(i, 't'), 2);
      } else {
        if (cur && wetT <= 0) cur = null;
        if (air && clr < 90 && clr < 1) { lowDryFrames++; lowDry = Math.min(lowDry, clr); }
      }
    }
    for (const c of contacts) { c.most = r(c.most, 3); c.lowest = r(c.lowest, 3); c.peakG = r(c.peakG, 2); c.lost = r(c.lost, 2); c.seconds = r(c.seconds, 2); }
    const sorted = [...seaN].sort((a, b) => a - b);
    skim = {
      contacts: contacts.length, wetFrames: contacts.reduce((a, c) => a + c.frames, 0), longestS: Math.max(0, ...contacts.map((c) => c.seconds)),
      mostWeights: Math.max(0, ...contacts.map((c) => c.most)), peakG: Math.max(0, ...contacts.map((c) => c.peakG)), deepestM: r(-Math.min(0, ...contacts.map((c) => c.lowest)), 3),
      lostToWaterKmhMost: Math.max(0, ...contacts.map((c) => c.lost)), framesWithWakeFed: wakeFrames, framesGroundLimitedWhileWet: groundWet,
      dryUnderOneMetre: { frames: lowDryFrames, lowestM: lowDryFrames ? r(lowDry, 3) : null },
      holdOffLetGoShareUnder8m: low ? r(openLow / low, 2) : null, seaReadingsUsedMedian: sorted.length ? sorted[Math.floor(sorted.length / 2)] : null,
      damageMost: r(dmg, 3), modeChanges: modes, each: contacts.slice(0, 60),
    };
  }

  return {
    frames: n, seconds: r(g(n - 1, 't'), 1),
    interval: { what: real ? 'real frame intervals, ms' : 'the time steps given, ms (a virtual clock: not a frame rate)', p50: r(pct(iv, 0.5), 2), p95: r(pct(iv, 0.95), 2), p99: r(pct(iv, 0.99), 2), longest: r(Math.max(...iv), 2), over25ms: iv.filter((x) => x > 25).length, over50ms: iv.filter((x) => x > 50).length },
    stepsPerFrame: steps,
    drawnMotion: moved,
    steps: steady,
    handOvers: hand,
    outline, cameraLifted: { frames: lifted, mostM: r(liftMax, 2) },
    marks: { what: 'her nose\'s cross against the camera that drew each frame, worked out again from the row: the largest difference, in half-pictures', framesChecked: markFrames, largest: r(markErr, 5), pictureShape: r(aspect, 3) },
    freeLook: { framesHeld: lookFrames, aimMovedWhileHeldRad: r(aimMoved, 6), aimMovedAtPressOrReleaseRad: r(edge, 6), edges: lookEdges },
    ...(skim ? { skim } : {}),
    inputDelay: { movements: delays.length, aimMs: { p50: r(med(dms('aim')), 1), worst: r(Math.max(0, ...dms('aim')), 1) }, surfaceMs: { p50: r(med(dms('surface')), 1), worst: r(Math.max(0, ...dms('surface')), 1) }, drawnAttitudeMs: { p50: r(med(dms('drawnAttitude')), 1), worst: r(Math.max(0, ...dms('drawnAttitude')), 1) }, each: delays.slice(0, 24) },
  };
}

/** two runs of the same hand, frame for frame: how far apart the two aircraft were (free look must not steer) */
export function sameHand(a, b) {
  const C = Object.fromEntries(a.columns.map((c, i) => [c, i])), n = Math.min(a.rows.length, b.rows.length);
  let pos = 0, ang = 0, aim = 0, at = -1, firstDiff = -1;
  for (let i = 0; i < n; i++) {
    const x = a.rows[i], y = b.rows[i];
    const d = Math.hypot(x[C.sx] - y[C.sx], x[C.sy] - y[C.sy], x[C.sz] - y[C.sz]);
    const q = Math.max(Math.abs(x[C.psi] - y[C.psi]), Math.abs(x[C.theta] - y[C.theta]), Math.abs(x[C.phi] - y[C.phi]));
    const m = Math.hypot(x[C.aimPsi] - y[C.aimPsi], x[C.aimElev] - y[C.aimElev]);
    if (firstDiff < 0 && (d > 1e-4 || q > 1e-4 || m > 1e-5)) firstDiff = i;
    if (d > pos) { pos = d; at = i; }
    ang = Math.max(ang, q); aim = Math.max(aim, m);
  }
  return { framesCompared: n, framesA: a.rows.length, framesB: b.rows.length, farthestApartM: r(pos, 4), atSeconds: at >= 0 ? a.rows[at][C.t] : null, mostAttitudeDifferenceDeg: r(ang / DEG, 4), mostAimDifferenceDeg: r(aim / DEG, 4), firstDifferenceAtSeconds: firstDiff >= 0 ? a.rows[firstDiff][C.t] : null };
}

/**
 * Two runs of the same hand over one stretch of the flight, laid together at a mark both carry (the frame numbers of
 * two runs cannot be compared after the take-off run: the sea's height reaches the page at a moment that depends on
 * the card, so she leaves the water a few frames apart). From the mark `from` to the mark `to`: how far she went and
 * how her heading, pitch, bank and aim changed, in each run, measured from where each was AT the mark.
 */
export function sameStretch(a, b, from, to) {
  const C = Object.fromEntries(a.columns.map((c, i) => [c, i]));
  const at = (t, what, nth = 0) => { const m = (t.marks || []).filter((x) => x.what === what)[nth]; return m ? Math.min(m.i, t.rows.length - 1) : -1; };
  const a0 = at(a, from), a1 = at(a, to), b0 = at(b, from), b1 = at(b, to);
  if (a0 < 0 || a1 < 0 || b0 < 0 || b1 < 0) return { error: `a mark is missing: ${from}, ${to}` };
  const wrap = (x) => Math.atan2(Math.sin(x), Math.cos(x));
  // (each run in its own frame at the mark: along her heading then, to her left, up)
  const rel = (t, i0, i) => { const r0 = t.rows[i0], r = t.rows[i], ps = r0[C.psi], dx = r[C.sx] - r0[C.sx], dz = r[C.sz] - r0[C.sz]; return { along: dx * Math.sin(ps) + dz * Math.cos(ps), left: dx * Math.cos(ps) - dz * Math.sin(ps), up: r[C.sy] - r0[C.sy], psi: wrap(r[C.psi] - ps), theta: r[C.theta], phi: r[C.phi], aimPsi: wrap(r[C.aimPsi] - r0[C.aimPsi]), aimElev: r[C.aimElev] - r0[C.aimElev], t: r[C.t] - r0[C.t] }; };
  const n = Math.min(a1 - a0, b1 - b0);
  let apart = 0, head = 0, bank = 0, aim = 0, atS = 0;
  for (let k = 0; k <= n; k++) { const x = rel(a, a0, a0 + k), y = rel(b, b0, b0 + k); const d = Math.hypot(x.along - y.along, x.left - y.left, x.up - y.up); if (d > apart) { apart = d; atS = x.t; } head = Math.max(head, Math.abs(wrap(x.psi - y.psi))); bank = Math.max(bank, Math.abs(x.phi - y.phi)); aim = Math.max(aim, Math.hypot(wrap(x.aimPsi - y.aimPsi), x.aimElev - y.aimElev)); }
  const ea = rel(a, a0, a0 + n), eb = rel(b, b0, b0 + n);
  const start = { speedA: r(a.rows[a0][C.V], 1), speedB: r(b.rows[b0][C.V], 1), bankADeg: r(a.rows[a0][C.phi] / DEG, 1), bankBDeg: r(b.rows[b0][C.phi] / DEG, 1) };
  return { from, to, frames: n, seconds: r(ea.t, 1), atTheMark: start, farthestApartM: r(apart, 2), afterSeconds: r(atS, 1), wentM: { a: r(Math.hypot(ea.along, ea.left, ea.up), 1), b: r(Math.hypot(eb.along, eb.left, eb.up), 1) }, mostHeadingDifferenceDeg: r(head / DEG, 2), mostBankDifferenceDeg: r(bank / DEG, 2), mostAimDifferenceDeg: r(aim / DEG, 3), aimTurnedDeg: { a: r(Math.hypot(ea.aimPsi, ea.aimElev) / DEG, 3), b: r(Math.hypot(eb.aimPsi, eb.aimElev) / DEG, 3) } };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const files = process.argv.slice(2).filter((x) => !x.startsWith('--'));
  if (!files.length) { console.error('usage: wt-analyze.mjs <run dir | trace.json> [<another>] [--same-hand]'); process.exit(2); }
  const T = files.map(load);
  const out = T.map((t, k) => ({ run: files[k], cadence: t.cadence, real: !!t.real, build: t.build && (t.build.id || t.build), ...summarize(t, { real: !!t.real }) }));
  if (T.length === 2 && process.argv.includes('--same-hand')) out.push({ sameHand: sameHand(T[0], T[1]) });
  const st = process.argv.find((x) => x.startsWith('--stretch='));
  if (T.length === 2 && st) { const [from, to] = st.slice(10).split(','); out.push({ sameStretch: sameStretch(T[0], T[1], from, to) }); }
  console.log(JSON.stringify(out.length === 1 ? out[0] : out, null, 1));
}

// ---- (2026-12-23) the picture, frame by frame: was she on it, and how far did it turn
/**
 * Over rows [from, to) of a trace (all of it by default), in the external views only:
 *   lost         frames with her whole outline's box off the picture (every point off it, and all on one side of an edge)
 *   pointsOff    frames with every point of her outline off the picture (a lens close to her can do that with the picture full of her)
 *   stepDeg      the most the picture turned between two frames, degrees: the one rotation that carries the camera's
 *                frame (where it looks and how it is rolled) onto the next; stepAtS since `from`; stepDegPerS the same as a rate
 *   lookStepDeg  the most the line it looks along turned (the playtest's probes' measure)
 */
export function picture(trace, from = 0, to = Infinity) {
  const C = Object.fromEntries(trace.columns.map((c, i) => [c, i])), R = trace.rows, n = Math.min(R.length, to);
  const out = { frames: 0, lost: 0, lostMs: 0, pointsOff: 0, stepDeg: 0, stepAtS: 0, stepDegPerS: 0, lookStepDeg: 0, liftedMost: 0, counts: 0, dtMs: [1e9, 0] };
  if (!('cfx' in C) || n - from < 2) return out;
  const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const cl = (x) => Math.max(-1, Math.min(1, x)), DEG = Math.PI / 180;
  let pf = null, pu = null, pr = null, t = 0, streak = 0, pv = -1;
  for (let i = Math.max(0, from); i < n; i++) {
    const r = R[i], dt = r[C.dt], view = r[C.view], f = [r[C.cfx], r[C.cfy], r[C.cfz]], u = [r[C.cux], r[C.cuy], r[C.cuz]], rt = cross(f, u);
    out.frames++; out.counts += Math.abs(r[C.mdx]) + Math.abs(r[C.mdy]); out.dtMs[0] = Math.min(out.dtMs[0], dt * 1000); out.dtMs[1] = Math.max(out.dtMs[1], dt * 1000);
    if (r[C.floorUp] > out.liftedMost) out.liftedMost = r[C.floorUp];
    if (view !== 2) {
      const all = r[C.outF] + r[C.outW] + r[C.outT] >= 8;
      if (all) out.pointsOff++;
      if (all && (r[C.by1] < -1 || r[C.by0] > 1 || r[C.bx1] < -1 || r[C.bx0] > 1)) { out.lost++; streak += dt; out.lostMs = Math.max(out.lostMs, streak * 1000); } else streak = 0;
    } else streak = 0;
    // (the frame a view is changed to or from the cockpit, and the first frame, are not turns of the picture)
    if (pf && view === pv) {
      const look = Math.acos(cl(dot(pf, f))) / DEG, whole = Math.acos(cl((dot(pf, f) + dot(pu, u) + dot(pr, rt) - 1) / 2)) / DEG;
      if (look > out.lookStepDeg) out.lookStepDeg = look;
      if (whole > out.stepDeg) { out.stepDeg = whole; out.stepAtS = t; out.stepDegPerS = whole / dt; }
    }
    pf = f; pu = u; pr = rt; pv = view; t += dt;
  }
  for (const k of ['lostMs', 'stepDeg', 'stepAtS', 'stepDegPerS', 'lookStepDeg', 'liftedMost']) out[k] = Math.round(out[k] * 100) / 100;
  out.dtMs = out.dtMs.map((x) => Math.round(x * 100) / 100);
  return out;
}

/** her wings over rows [from, to), from `skipS` seconds in: how far her bank moved, degrees; her roll rate's RMS,
 *  degrees a second; reversals of it past 1 degree a second; and the same line as it is seen (her wing tips on the picture) */
export function rocking(trace, from, to, skipS = 0) {
  const C = Object.fromEntries(trace.columns.map((c, i) => [c, i])), R = trace.rows, DEG = Math.PI / 180;
  const bank = [], rate = [], psi = [], V = []; let t = 0;
  for (let i = from; i < Math.min(R.length, to); i++) { const r = R[i]; t += r[C.dt]; if (t < skipS || !r[C.rigid]) continue; bank.push(r[C.phi] / DEG); rate.push(r[C.p] / DEG); psi.push(r[C.psi] / DEG); V.push(r[C.V] * 3.6); }
  if (bank.length < 2) return { frames: bank.length };
  const span = (xs) => Math.max(...xs) - Math.min(...xs), r2 = (x) => Math.round(x * 100) / 100;
  let last = 0, rev = 0; for (const x of rate) { if (Math.abs(x) < 1) continue; if (last * x < 0) rev++; last = x; }
  return { frames: bank.length, seconds: r2(t - skipS), bankSpanDeg: r2(span(bank)), rollRateRmsDegS: r2(Math.sqrt(rate.reduce((s, x) => s + x * x, 0) / rate.length)), reversalsPast1DegS: rev, headingSpanDeg: r2(span(psi)), kmh: [Math.round(Math.min(...V)), Math.round(Math.max(...V))] };
}
