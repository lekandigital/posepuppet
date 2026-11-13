// Playtest metrics: frame pacing, did each move do what the body asked, how late, where tracking
// was lost, and which moments are worth replaying. Pure functions over the run record.

const q = (arr, p) => {
  if (!arr.length) return NaN;
  const s = [...arr].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.max(0, Math.round(p * (s.length - 1))))];
};
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const r = (x, d = 2) => (Number.isFinite(x) ? Number(x.toFixed(d)) : null);

export function frameStats(framesMs, fromMs = -Infinity, toMs = Infinity) {
  const f = framesMs.filter((t) => t >= fromMs && t <= toMs);
  const d = [];
  for (let i = 1; i < f.length; i++) d.push(f[i] - f[i - 1]);
  if (!d.length) return null;
  return {
    fps: r(1000 / mean(d), 1),
    p50ms: r(q(d, 0.5), 1),
    p95ms: r(q(d, 0.95), 1),
    p99ms: r(q(d, 0.99), 1),
    over33: r((100 * d.filter((x) => x > 33.4).length) / d.length, 1),
    over50: r((100 * d.filter((x) => x > 50).length) / d.length, 1),
    frames: d.length,
  };
}

function unwrap(angles) {
  const out = [];
  let off = 0;
  for (let i = 0; i < angles.length; i++) {
    if (i > 0) {
      const d = angles[i] + off - out[i - 1];
      if (d > Math.PI) off -= 2 * Math.PI;
      else if (d < -Math.PI) off += 2 * Math.PI;
    }
    out.push(angles[i] + off);
  }
  return out;
}

/** derivative of y(t) over a centred window of ±halfMs */
function rate(ts, ys, halfMs = 150) {
  const out = new Array(ts.length).fill(0);
  let a = 0, b = 0;
  for (let i = 0; i < ts.length; i++) {
    while (ts[a] < ts[i] - halfMs) a++;
    while (b < ts.length - 1 && ts[b + 1] <= ts[i] + halfMs) b++;
    out[i] = b > a ? ((ys[b] - ys[a]) / (ts[b] - ts[a])) * 1000 : 0;
  }
  return out;
}

/** first time (ms) in [t0, t1] at which series crosses frac of the way from its value at t0
 *  toward its settled value (mean of the last 40% of the window); null if no clear move */
function onsetLatency(ts, ys, t0, t1, frac = 0.5, minMove) {
  const idx = ts.map((t, i) => (t >= t0 && t <= t1 ? i : -1)).filter((i) => i >= 0);
  if (idx.length < 4) return null;
  const base = ys[idx[0]];
  const tail = idx.filter((i) => ts[i] >= t0 + 0.6 * (t1 - t0));
  const settled = mean(tail.map((i) => ys[i]));
  const move = settled - base;
  if (!(Math.abs(move) >= minMove)) return { move, latencyMs: null };
  for (const i of idx) {
    if ((ys[i] - base) / move >= frac) return { move, latencyMs: ts[i] - t0 };
  }
  return { move, latencyMs: null };
}

function runs(flags, ts) {
  const out = [];
  let start = null;
  for (let i = 0; i < flags.length; i++) {
    if (flags[i] && start === null) start = i;
    if ((!flags[i] || i === flags.length - 1) && start !== null) {
      const end = flags[i] ? i : i - 1;
      out.push({ fromS: r(ts[start] / 1000), toS: r(ts[end] / 1000), durS: r((ts[end] - ts[start]) / 1000) });
      start = null;
    }
  }
  return out;
}

export function analyze({ tape, signals, dump, adapter, latencyFloorMs = 0 }) {
  const S = dump.samples.filter((x) => x.s);
  const ts = S.map((x) => x.t);
  const ch = adapter.channels;
  const out = { frame: frameStats(dump.frames), segments: [], checks: [], latency: [], tracking: {}, highlights: [], summary: adapter.summary ? adapter.summary(S) : {} };

  // signal pacing honesty: how late did the agent post each signal vs its schedule
  if (dump.postedAt?.length && signals.length) {
    const base = signals[0].ts;
    const late = dump.postedAt.map((t, i) => t - (signals[i].ts - base));
    out.signalPosting = { p50ms: r(q(late, 0.5), 1), p95ms: r(q(late, 0.95), 1), max: r(Math.max(...late), 1) };
  }

  const heading = ch.heading ? unwrap(S.map((x) => ch.heading(x.s))) : null;
  // turn rate in °/s, + = right: the game's own rate when it has one (globe worlds: heading vs north
  // spins near a pole), else the derivative of the unwrapped heading
  const yawRateDeg = ch.turnRateDeg
    ? S.map((x) => ch.turnRateDeg(x.s) * (ch.rightSign ?? 1))
    : heading ? rate(ts, heading).map((v) => (v * 180) / Math.PI * (ch.rightSign ?? 1)) : null;
  const speed = ch.speed ? S.map((x) => ch.speed(x.s)) : null;
  const depth = ch.depth ? S.map((x) => ch.depth(x.s)) : null;
  const alt = ch.altitude ? S.map((x) => ch.altitude(x.s)) : null;
  const pitchDown = ch.pitchDown ? S.map((x) => ch.pitchDown(x.s)) : null;

  // signals on the same clock (truth / signal ts are ms from the tape's start)
  const sigT = signals.map((s) => s.ts - signals[0].ts);
  const sig = (f) => signals.map(f);
  const sigLeanX = sig((s) => s.axes.leanX);
  const sigSwimRate = sig((s) => s.swim?.rate ?? 0);

  for (const seg of tape.segments) {
    const t0 = seg.start * 1000, t1 = seg.end * 1000;
    const inSeg = (i) => ts[i] >= t0 && ts[i] <= t1;
    const ii = ts.map((_, i) => i).filter(inSeg);
    const excluded = adapter.exclude ? ii.filter((i) => adapter.exclude(S[i].s)) : [];
    const settle = ii.filter((i) => ts[i] >= t0 + 0.5 * (t1 - t0) && !(adapter.exclude && adapter.exclude(S[i].s)));
    const row = { label: seg.label, fromS: seg.start, toS: seg.end, frame: frameStats(dump.frames, t0, t1) };
    if (yawRateDeg && settle.length) row.turnDegS = r(mean(settle.map((i) => yawRateDeg[i])), 1);
    if (speed && ii.length) { row.speedStart = r(speed[ii[0]]); row.speedEnd = r(speed[ii.at(-1)]); row.speedMean = r(mean(ii.map((i) => speed[i]))); }
    if (depth && ii.length) { row.depthStart = r(depth[ii[0]]); row.depthEnd = r(depth[ii.at(-1)]); }
    if (alt && ii.length) { row.altStart = r(alt[ii[0]]); row.altEnd = r(alt[ii.at(-1)]); }
    if (pitchDown && settle.length) row.pitchDownMean = r(mean(settle.map((i) => pitchDown[i])), 3);
    if (ch.tracking && ii.length) {
      const states = {};
      for (const i of ii) { const k = ch.tracking(S[i].s); states[k] = (states[k] ?? 0) + 1; }
      row.tracking = states;
    }
    if (ch.source && ii.length) row.source = [...new Set(ii.map((i) => ch.source(S[i].s)))].join('/');
    if (excluded.length) row.note = `${((excluded.length / Math.max(1, ii.length)) * 100).toFixed(0)}% of samples excluded (${adapter.excludeReason ?? 'game event'})`;
    out.segments.push(row);

    // expectations
    const e = seg.expect ?? {};
    const check = (what, ok, detail) => out.checks.push({ segment: seg.label, what, ok, detail });
    if (e.turn && row.turnDegS != null) {
      const want = e.turn === 'right' ? 1 : -1;
      check(`turns ${e.turn}`, row.turnDegS * want > 5, `${row.turnDegS}°/s (positive = right)${row.note ? '; ' + row.note : ''}`);
      const lat = onsetLatency(ts, yawRateDeg, t0, t1, 0.5, 5);
      const sl = onsetLatency(sigT, sigLeanX, t0, t1, 0.5, 0.15);
      out.latency.push({ segment: seg.label, channel: 'turn', signalMs: sl?.latencyMs ?? null, gameMs: lat?.latencyMs ?? null });
    }
    if (e.speed && speed && ii.length) {
      const base = speed[ii[0]];
      const end = mean(settle.map((i) => speed[i]));
      // thresholds in the game's own speed units (adapter.speed: { eps, cruise, unit }; default m/s)
      const sp = adapter.speed ?? { eps: 0.5, cruise: 3.5, unit: 'm/s' };
      const u = sp.unit;
      const hi = Math.max(...ii.map((i) => speed[i]));
      if (e.speed === 'up') check('speeds up', end - base > sp.eps || end > sp.cruise, `${r(base, 3)} → ${r(end, 3)} ${u}`);
      if (e.speed === 'down') check('slows down', end < base - 0.6 * sp.eps, `${r(base, 3)} → ${r(end, 3)} ${u}`);
      if (e.speed === 'hold') check('keeps speed', end > 0.7 * sp.cruise, `${r(base, 3)} → ${r(end, 3)} ${u}`);
      if (e.speed === 'burst') check('bursts', hi > base + 2 * sp.eps, `peak ${r(hi, 3)} from ${r(base, 3)} ${u}`);
      if (e.speed === 'up') {
        const lat = onsetLatency(ts, speed, t0, t1, 0.5, (adapter.speed ?? { eps: 0.5 }).eps);
        const sl = onsetLatency(sigT, sigSwimRate, t0, t1, 0.5, 0.3);
        out.latency.push({ segment: seg.label, channel: 'speed', signalMs: sl?.latencyMs ?? null, gameMs: lat?.latencyMs ?? null });
      }
    }
    if (e.depth && depth && ii.length) {
      const d = depth[ii.at(-1)] - depth[ii[0]];
      check(e.depth === 'deeper' ? 'goes deeper' : 'rises', e.depth === 'deeper' ? d > 0.3 : d < -0.3, `${r(d)} m (+ = deeper)`);
    }
    if (e.pitch && pitchDown && row.pitchDownMean != null) {
      check(`noses ${e.pitch}`, e.pitch === 'down' ? row.pitchDownMean > 0.05 : row.pitchDownMean < -0.05, `pitch ${row.pitchDownMean} rad (+ = nose down)`);
    }
    if (e.altitude && alt && ii.length) {
      const d = alt[ii.at(-1)] - alt[ii[0]];
      check(e.altitude === 'up' ? 'climbs' : 'descends', e.altitude === 'up' ? d > 0 : d < 0, `${r(d, 3)} altitude units`);
    }
  }

  // tracking: what the signal stream said, and what the game said
  const lowConf = signals.map((s) => s.confidence < 0.5);
  out.tracking.signalLowConfidence = runs(lowConf, sigT);
  if (ch.tracking) {
    const notLive = S.map((x) => { const k = ch.tracking(x.s); return k !== 'live'; });
    out.tracking.gameNotLive = runs(notLive, ts).filter((x) => x.durS > 0.05);
  }
  if (ch.source) {
    const notBody = S.map((x) => ch.source(x.s) !== 'body');
    out.tracking.gameNotOnBody = runs(notBody, ts).filter((x) => x.durS > 0.05);
  }

  // highlights: score per sample, then the best non-overlapping 5 s windows
  if (adapter.highlight) {
    const sc = S.map((x, i) => adapter.highlight(x.s, i ? S[i - 1].s : null));
    const W = 5000;
    const cands = [];
    for (let i = 0; i < S.length; i += 6) {
      let tot = 0; const tags = {};
      for (let j = i; j < S.length && ts[j] < ts[i] + W; j++) { tot += sc[j].score; for (const t of sc[j].tags) tags[t] = (tags[t] ?? 0) + 1; }
      cands.push({ fromS: r(ts[i] / 1000, 1), toS: r((ts[i] + W) / 1000, 1), score: r(tot / 60, 2), tags: Object.entries(tags).sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k]) => k) });
    }
    cands.sort((a, b) => b.score - a.score);
    for (const c of cands) {
      if (out.highlights.length >= 4) break;
      if (c.score <= 0) break;
      if (out.highlights.every((h) => c.toS <= h.fromS || c.fromS >= h.toS)) out.highlights.push(c);
    }
  }
  out.latencyFloorMs = latencyFloorMs;
  return out;
}
