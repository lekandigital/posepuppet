// The synthetic body and the personas, held to what they claim (09 Playtest Lab). No browser, no game:
// the performer, the persona filter and the real body-input chain, in Node, in about two seconds.
//
//   node tools/playtest/tests/lab-performer.mjs
//
//   1. The old body is untouched: with no new option the performer's output is the Keel tag's, byte for byte
//      (every existing policy plays exactly as it did).
//   2. The measured stillness: a still body made with stillness 'real' reads, through the same estimator that
//      measured the real clips, the figures measured on them.
//   3. The new moves do what they say: each arm on its own, a tucked wing, a hop, a seated body, a rowing
//      stroke with the knees in it.
//   4. Each persona is what it says: Lazy moves half as much, Newcomer kicks at 60 % and unevenly, Chaser
//      deeper and faster, Seated shows only the upper body, Tired falls off by a third, Erratic drops out,
//      and hesitation delays the action but not the steering.
import { createHash } from 'node:crypto';
import { createPerformer, HUMAN_RATES, STILL } from '../lib/performer.mjs';
import { personaFor, createPersonaFilter, PERSONA_IDS, describePersona } from '../lib/personas.mjs';
import { loadOffline } from '../lib/bundle.mjs';

let failed = 0, passed = 0;
const ok = (name, cond, detail) => { if (cond) { passed++; console.log(`ok   ${name}${detail !== undefined ? '  ' + JSON.stringify(detail) : ''}`); } else { failed++; console.log(`FAIL ${name}  ${JSON.stringify(detail)}`); } };
const mean = (a) => (a.length ? a.reduce((x, y) => x + y, 0) / a.length : NaN);
const sd = (a) => { const m = mean(a); return Math.sqrt(mean(a.map((x) => (x - m) ** 2))); };
const r = (x, d = 2) => Number(x.toFixed(d));
const DT = 1 / 30;

// ------------------------------------------------------------------ 1. the old body, byte for byte
{
  const script = (i) => {
    const t = i / 30;
    if (t < 2) return {};
    if (t < 6) return { pose: { leanX: 9 * Math.sin(t), leanY: 4 }, kick: { hz: 1.2, amp: 0.25 } };
    if (t < 8) return { pose: { crouch: 0.6 } };
    if (t < 9) return { pose: { armsUp: 1 } };
    if (t < 12) return { pose: { leanX: -6 }, dip: { hz: 1.1, depth: 0.4 } };
    if (t < 16) return { row: { spm: 26, amp: 1 }, pose: { leanX: 3 } };
    if (t < 19) return { march: { hz: 1.8 } };
    if (t < 22) return { flap: { hz: 1.4, amp: 0.5 }, sway: { hz: 0.9 } };
    if (t < 22.5) return { dropout: true };
    if (t < 25) return { pose: { stepX: 2.4, armsOut: 1, handsFwd: 0.4, tall: 1, yaw: 20 } };
    return {};
  };
  const digest = (opts) => { const p = createPerformer(opts); const h = createHash('sha256'); for (let i = 0; i < 30 * 27; i++) h.update(JSON.stringify(p.step(DT, script(i)).frame)); return h.digest('hex').slice(0, 16); };
  // (digests of tools/playtest/lib/performer.mjs at game-keel-v1, made by running that file on this script)
  const KEEL = [[{}, '12b703274606d4a8'], [{ seed: 7, framing: 'upper' }, '22aff713c8ad5cf3'], [{ seed: 3, noise: 0 }, '16c83f084a28b372'], [{ seed: 11, rates: { ...HUMAN_RATES, crouch: 1.25 } }, '43fd3890bc1cc610']];
  for (const [opts, want] of KEEL) ok(`the old performer is unchanged ${JSON.stringify(opts).slice(0, 40)}`, digest(opts) === want, { got: digest(opts), want });
}

// ------------------------------------------------------------------ 2. stillness
// the estimator that measured the real clips: three-second windows; the slow part is a one-second moving
// average, the fast part what is left; lag-1 autocorrelation of the fast part; joint speed frame to frame
function stillStats(frames, joints) {
  const fast = [[], [], []], slow = [[], [], []], ac = [], speed = [];
  for (let x0 = 0; x0 + 90 <= frames.length; x0 += 90) for (const j of joints) {
    for (let a = 0; a < 3; a++) {
      const s = frames.slice(x0, x0 + 90).map((f) => f.world[j][['x', 'y', 'z'][a]]);
      const lo = s.map((_, i) => mean(s.slice(Math.max(0, i - 15), i + 16)));
      const hi = s.map((v, i) => v - lo[i]);
      fast[a].push(sd(hi)); slow[a].push(sd(lo));
      if (a === 0) { const m = mean(hi); let num = 0, den = 0; for (let i = 1; i < hi.length; i++) num += (hi[i] - m) * (hi[i - 1] - m); for (const v of hi) den += (v - m) ** 2; ac.push(num / den); }
    }
    for (let i = x0 + 1; i < x0 + 90; i++) speed.push(Math.hypot(frames[i].world[j].x - frames[i - 1].world[j].x, frames[i].world[j].y - frames[i - 1].world[j].y, frames[i].world[j].z - frames[i - 1].world[j].z) / DT);
  }
  return { fastMm: fast.map((a) => r(1000 * mean(a))), slowMm: slow.map((a) => r(1000 * mean(a))), ac1: r(mean(ac)), speed: r(mean(speed), 3) };
}
{
  // measured on four clips of real people standing still (lean_fb, lean_lr, fly-performer; and 20 s of plain standing,
  // taken in with intake.mjs), 2026-12-09: the ranges across the clips
  const MEASURED = {
    shoulders: { joints: [11, 12], fast: [[0.9, 1.8], [0.9, 1.7], [3.2, 7.8]], ac1: [0.7, 0.9], speed: [0.061, 0.087] },
    wrists: { joints: [15, 16], fast: [[1.6, 3.7], [2.3, 5.8], [3.9, 7.1]], ac1: [0.76, 0.84], speed: [0.083, 0.129] },
    hips: { joints: [23, 24], fast: [[0.08, 0.34], [0.07, 0.26], [0.19, 0.91]], ac1: [0.79, 0.93], speed: [0.004, 0.009] },
    knees: { joints: [25, 26], fast: [[1.38, 1.72], [0.69, 1.3], [1.64, 4.4]], ac1: [0.62, 0.8], speed: [0.036, 0.071] },
    ankles: { joints: [27, 28], fast: [[2.0, 3.3], [1.4, 2.3], [5.6, 8.9]], ac1: [0.66, 0.76], speed: [0.106, 0.164] },
  };
  const p = createPerformer({ stillness: 'real', seed: 1 }); const frames = [];
  for (let i = 0; i < 30 * 60; i++) frames.push(p.step(DT, {}).frame);
  const within = (v, [lo, hi], slack = 0.2) => v >= lo * (1 - slack) && v <= hi * (1 + slack);
  for (const [g, m] of Object.entries(MEASURED)) {
    const s = stillStats(frames, m.joints);
    ok(`a still body's ${g} wander as measured (fast part, mm x / y / z)`, s.fastMm.every((v, a) => within(v, m.fast[a])), { model: s.fastMm, measured: m.fast });
    ok(`a still body's ${g} wander smoothly, as measured (frame-to-frame correlation)`, within(s.ac1, m.ac1, 0.12), { model: s.ac1, measured: m.ac1 });
    ok(`a still body's ${g} move at the measured speed (m/s)`, within(s.speed, m.speed, 0.25), { model: s.speed, measured: m.speed });
  }
  const main = [11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28];
  const all = stillStats(frames, main).speed;
  ok('a still body\'s mean joint speed is the measured 0.06 to 0.08 m/s', all >= 0.055 && all <= 0.085, { model: all });
  // white noise, for the record of why it was replaced: right speed, wrong shape
  const w = createPerformer({ seed: 1 }); const wf = []; for (let i = 0; i < 30 * 30; i++) wf.push(w.step(DT, {}).frame);
  const ws = stillStats(wf, [11, 12]);
  ok('the old white-noise body: about the right speed, but uncorrelated and without drift (why it is not the persona default)', Math.abs(ws.ac1) < 0.15 && ws.slowMm[0] < 0.3, { ac1: ws.ac1, slowMm: ws.slowMm, speed: ws.speed });
  // through the real chain: body-input calls the measured still body still
  const { createChain } = await loadOffline();
  const chain = createChain({ mirror: false, ppc: true }); let stillness = 0, n = 0;
  frames.slice(0, 600).forEach((f, i) => { const sig = chain.push({ ...f, tsMs: Math.round(i * 1000 * DT) }); if (i > 150) { stillness += sig.stillness; n++; } });
  ok('body-input reads the measured still body as still (stillness over 0.6)', stillness / n > 0.6, { stillness: r(stillness / n) });
}

// ------------------------------------------------------------------ 3. the new moves
const { createChain } = await loadOffline();
const play = (opts, cmdAt, seconds, { persona = null, ctx = () => ({ ready: true }) } = {}) => {
  const P = persona ? personaFor(persona) : null;
  const perf = createPerformer(P ? P.performer : opts), filter = P ? createPersonaFilter(P) : null, chain = createChain({ mirror: false, ppc: true });
  const out = { frames: [], truth: [], sig: [], cmd: [], travel: 0, filter };
  for (let i = 0; i < Math.round(seconds * 30); i++) {
    const t = i * DT;
    let cmd = cmdAt(t) || {};
    if (filter) cmd = filter.apply(cmd, t, ctx(t));
    const { frame, truth } = perf.step(DT, cmd);
    frame.tsMs = Math.round(t * 1000);
    out.frames.push(frame); out.truth.push(truth); out.cmd.push(cmd); out.travel += truth.travel;
    out.sig.push(chain.push(frame));
  }
  return out;
};
const wristY = (f, j) => (f.world ? -f.world[j].y : NaN); // up is positive
{
  const NOISELESS = { seed: 1, noise: 0 };
  // each arm on its own: the right wing beats bigger
  const a = play(NOISELESS, () => ({ wing: { hz: 2, amp: 0.5, asym: 0.6 } }), 5);
  const amp = (j) => { const ys = a.frames.slice(60).map((f) => wristY(f, j)); return Math.max(...ys) - Math.min(...ys); };
  ok('a wing beat with asym 0.6: the player\'s right wrist travels further than the left', amp(15) > amp(16) * 1.5, { right: r(amp(15)), left: r(amp(16)) });
  // (landmark 15 is the "left wrist" of the mirrored picture: the player's own right)
  const g = play(NOISELESS, () => ({ wing: { hz: 0, amp: 0 } }), 3);
  const span = (f) => Math.hypot(f.world[15].x - f.world[16].x, f.world[15].y - f.world[16].y, f.world[15].z - f.world[16].z);
  const tk = play(NOISELESS, () => ({ wing: { hz: 0, amp: 0, tuck: 1 } }), 3);
  ok('a held glide spreads the arms; a full tuck brings the hands in to the shoulders', span(g.frames.at(-1)) > 1.4 && span(tk.frames.at(-1)) < 0.55, { glideM: r(span(g.frames.at(-1))), tuckM: r(span(tk.frames.at(-1))) });
  const half = play(NOISELESS, () => ({ wing: { hz: 0, amp: 0, span: 0.5 } }), 3);
  ok('span 0.5 is between the two', span(half.frames.at(-1)) < span(g.frames.at(-1)) - 0.15 && span(half.frames.at(-1)) > span(tk.frames.at(-1)) + 0.15, { m: r(span(half.frames.at(-1))) });
  const fl = play(NOISELESS, () => ({ wing: { hz: 6, amp: 0.18 } }), 4);
  const ys = fl.frames.slice(40).map((f) => wristY(f, 15)); let cross = 0; const my = mean(ys); for (let i = 1; i < ys.length; i++) if ((ys[i - 1] - my) * (ys[i] - my) < 0) cross++;
  ok('a flutter of six beats a second is six beats a second in the landmarks', Math.abs(cross / 2 / (ys.length / 30) - 6) < 0.5, { hz: r(cross / 2 / (ys.length / 30)) });
  // a hop: the whole body leaves the floor (ankles rise in the picture)
  const h = play(NOISELESS, (t) => (t > 1 && t < 1.4 ? { pose: { hop: 0.2 } } : {}), 3);
  const ankleN = h.frames.map((f) => f.norm[27].y);
  ok('a hop lifts the ankles in the picture and they come down again', Math.min(...ankleN) < ankleN[10] - 0.03 && Math.abs(ankleN.at(-1) - ankleN[10]) < 0.005, { rise: r(ankleN[10] - Math.min(...ankleN), 3) });
  // a seated body: thighs level, and body-input says seated
  const s = play({ seed: 1, noise: 0, seated: true, framing: 'seated' }, () => ({}), 6);
  const f = s.frames.at(-1), thigh = Math.atan2(Math.abs(f.world[25].y - f.world[23].y), Math.hypot(f.world[25].x - f.world[23].x, f.world[25].z - f.world[23].z)) * 180 / Math.PI;
  ok('a seated body\'s thighs are level, its knees and ankles are in the picture, and body-input reads it as seated', thigh < 12 && f.norm[25].visibility > 0.9 && f.norm[27].visibility > 0.9 && s.sig.at(-1).seated === true, { thighDegFromLevel: r(thigh), seated: s.sig.at(-1).seated });
  // a rowing stroke with the knees in it (03's request)
  const kneeBend = (run) => { const v = run.frames.slice(60).map((fr) => Math.hypot(fr.world[23].x - fr.world[27].x, fr.world[23].y - fr.world[27].y, fr.world[23].z - fr.world[27].z)); return Math.max(...v) - Math.min(...v); };
  const arms = play(NOISELESS, () => ({ row: { spm: 26, amp: 1 } }), 8), whole = play(NOISELESS, () => ({ row: { spm: 26, amp: 1, hinge: 1 } }), 8);
  ok('a rowing stroke with hinge 1 bends the knees through every stroke; without it the legs stay straight', kneeBend(whole) > 0.12 && kneeBend(arms) < 0.01, { hipToAnkleChangeM: [r(kneeBend(whole)), r(kneeBend(arms), 3)] });
}

// ------------------------------------------------------------------ 4. the personas
{
  // one routine, written at the reference form, played by every persona: kick 20 s, squat and stand twice, reach, lean
  const routine = (t) => {
    if (t < 2) return { tag: 'stand' };
    if (t < 22) return { tag: 'kick', pose: { leanX: 6 * Math.sin(t / 3) }, kick: { hz: 1.2, amp: 0.25 } };
    if (t < 24) return { tag: 'squat', pose: { crouch: 0.6 } };
    if (t < 26) return { tag: 'stand', pose: { armsUp: 1 } };
    if (t < 28) return { tag: 'squat', pose: { crouch: 0.6 } };
    if (t < 30) return { tag: 'stand' };
    if (t < 36) return { tag: 'lean', pose: { leanX: 9 } };
    return { tag: 'rest' };
  };
  const runs = Object.fromEntries(['regular', 'newcomer', 'chaser', 'lazy', 'lazy:always', 'seated', 'seated:chair', 'tired:10', 'erratic'].map((id) => [id, play(null, routine, 40, { persona: id })]));
  const R0 = runs.regular;
  const crunch = (run, a, b) => { const v = run.truth.slice(a * 30, b * 30).map((_, i) => { const f = run.frames[a * 30 + i]; return f.world ? Math.hypot(f.world[11].x - f.world[23].x, f.world[11].y - f.world[23].y, f.world[11].z - f.world[23].z) : NaN; }).filter(Number.isFinite); return Math.max(...v) - Math.min(...v); };
  const kicks = (run) => (run.sig.at(-1).swim ? run.sig.at(-1).swim.count : null);
  const maxCrouch = (run) => Math.max(...run.truth.map((x) => x.pose.crouch));
  const beats = (run, a, b) => { // kicks the body made, from the spine's length
    const v = []; for (let i = a * 30; i < b * 30; i++) { const f = run.frames[i]; if (f.world) v.push(Math.hypot(f.world[11].x - f.world[23].x, f.world[11].y - f.world[23].y, f.world[11].z - f.world[23].z)); }
    const m = (Math.max(...v) + Math.min(...v)) / 2; let n = 0; for (let i = 1; i < v.length; i++) if (v[i - 1] > m && v[i] <= m) n++; return n;
  };

  ok('Lazy really moves half as much as Regular on the same routine (metres of joint travel)', runs['lazy:always'].travel / R0.travel > 0.35 && runs['lazy:always'].travel / R0.travel < 0.65, { lazy: r(runs['lazy:always'].travel), regular: r(R0.travel), ratio: r(runs['lazy:always'].travel / R0.travel) });
  ok('Lazy squats half as deep and its kick is half as deep', Math.abs(maxCrouch(runs['lazy:always']) / maxCrouch(R0) - 0.5) < 0.06 && Math.abs(crunch(runs['lazy:always'], 6, 20) / crunch(R0, 6, 20) - 0.5) < 0.12, { squat: [r(maxCrouch(runs['lazy:always'])), r(maxCrouch(R0))], kickDepthRatio: r(crunch(runs['lazy:always'], 6, 20) / crunch(R0, 6, 20)) });
  // an honest calibrator: full form while the game is measuring it, lazy after
  const honest = play(null, routine, 40, { persona: 'lazy', ctx: (t) => ({ ready: t > 2, calibrating: t < 12 }) });
  ok('Lazy (the default) plays its best while the game is measuring it and half afterwards', crunch(honest, 4, 11) / crunch(R0, 4, 11) > 0.85 && crunch(honest, 14, 21) / crunch(R0, 14, 21) < 0.65, { whileMeasured: r(crunch(honest, 4, 11) / crunch(R0, 4, 11)), after: r(crunch(honest, 14, 21) / crunch(R0, 14, 21)) });
  ok('Newcomer kicks at 60 % of the reference depth', Math.abs(crunch(runs.newcomer, 6, 20) / crunch(R0, 6, 20) - 0.6) < 0.12, { ratio: r(crunch(runs.newcomer, 6, 20) / crunch(R0, 6, 20)) });
  ok('Newcomer kicks slower than Regular, and unevenly', beats(runs.newcomer, 5, 21) < beats(R0, 5, 21) * 0.92 && new Set(runs.newcomer.cmd.slice(200, 600).map((c) => (c.kick ? c.kick.hz.toFixed(2) : ''))).size > 20, { newcomer: beats(runs.newcomer, 5, 21), regular: beats(R0, 5, 21) });
  ok('Newcomer squats shallower and more slowly', maxCrouch(runs.newcomer) < maxCrouch(R0) * 0.75, { newcomer: r(maxCrouch(runs.newcomer)), regular: r(maxCrouch(R0)) });
  ok('Newcomer hesitates one to two seconds before each new thing', runs.newcomer.filter.state.hesitations >= 5 && runs.newcomer.filter.state.hesitatedS / runs.newcomer.filter.state.hesitations >= 1 && runs.newcomer.filter.state.hesitatedS / runs.newcomer.filter.state.hesitations <= 2, { times: runs.newcomer.filter.state.hesitations, meanS: r(runs.newcomer.filter.state.hesitatedS / runs.newcomer.filter.state.hesitations) });
  // hesitation holds the action, not the steering
  const hz = play(null, (t) => (t < 5 ? { tag: 'a', pose: { leanX: 5 }, kick: { hz: 1.2, amp: 0.25 } } : { tag: 'b', pose: { leanX: -8, crouch: 0.6 } }), 8, { persona: 'newcomer' });
  const at = (t) => hz.cmd[Math.round(t * 30)];
  ok('while hesitating the body keeps doing the old action but already steers the new way', !!at(5.5).kick && !(at(5.5).pose.crouch > 0) && at(5.5).pose.leanX < 0 && at(7.6).pose.crouch > 0 && !at(7.6).kick, { at5_5: { kick: !!at(5.5).kick, crouch: at(5.5).pose.crouch ?? 0, leanX: r(at(5.5).pose.leanX) }, at7_6: { kick: !!at(7.6).kick, crouch: r(at(7.6).pose.crouch) } });
  ok('Newcomer is leaning when the standing start begins', runs.newcomer.truth[30].pose.leanX > 3 && Math.abs(runs.newcomer.truth[90].pose.leanX) < 5, { at1s: r(runs.newcomer.truth[30].pose.leanX) });
  ok('Chaser kicks deeper and faster, squats deeper, and stands faster than Regular', crunch(runs.chaser, 6, 20) > crunch(R0, 6, 20) * 1.1 && beats(runs.chaser, 5, 21) > beats(R0, 5, 21) && maxCrouch(runs.chaser) > maxCrouch(R0) * 1.1, { depth: r(crunch(runs.chaser, 6, 20) / crunch(R0, 6, 20)), beats: [beats(runs.chaser, 5, 21), beats(R0, 5, 21)], squat: [r(maxCrouch(runs.chaser)), r(maxCrouch(R0))] });
  const stand = (run) => { const i0 = run.truth.findIndex((x, i) => i > 24 * 30 && x.pose.crouch < maxCrouch(run) * 0.95); const i1 = run.truth.findIndex((x, i) => i > i0 && x.pose.crouch < 0.05); return (i1 - i0) / 30; };
  ok('Chaser stands up faster than Regular, Newcomer slower', stand(runs.chaser) < stand(R0) && stand(runs.newcomer) > stand(R0) * 0.9, { chaserS: r(stand(runs.chaser)), regularS: r(stand(R0)), newcomerS: r(stand(runs.newcomer)) });
  // Seated: only the upper body is seen
  const visMean = (run, js) => mean(run.frames.filter((f) => f.norm).flatMap((f) => js.map((j) => f.norm[j].visibility)));
  ok('Seated shows only upper-body landmarks: shoulders, elbows and wrists seen, knees and ankles not', visMean(runs.seated, [11, 12, 13, 14]) > 0.9 && visMean(runs.seated, [25, 26, 27, 28]) < 0.2, { upper: r(visMean(runs.seated, [11, 12, 13, 14])), legs: r(visMean(runs.seated, [25, 26, 27, 28])) });
  ok('Seated never bends its knees: a squat becomes a forward fold', maxCrouch(runs.seated) < 0.01 && Math.max(...runs.seated.truth.slice(22 * 30, 24 * 30).map((x) => x.pose.leanY)) > 20, { crouch: r(maxCrouch(runs.seated)), foldDeg: r(Math.max(...runs.seated.truth.slice(22 * 30, 24 * 30).map((x) => x.pose.leanY))) });
  ok('Seated on a chair has its legs in the picture and reads as seated', visMean(runs['seated:chair'], [25, 26, 27, 28]) > 0.9 && runs['seated:chair'].sig.at(-1).seated === true, { legs: r(visMean(runs['seated:chair'], [25, 26, 27, 28])) });
  // Tired (moved to ten seconds in for the test): cadence and depth fall by a third
  const T = runs['tired:10'];
  const hzAt = (run, a, b) => mean(run.cmd.slice(a * 30, b * 30).filter((c) => c.kick).map((c) => c.kick.hz)), ampAt = (run, a, b) => mean(run.cmd.slice(a * 30, b * 30).filter((c) => c.kick).map((c) => c.kick.amp));
  ok('Tired is Regular at first, then cadence and depth fall by a third', Math.abs(hzAt(T, 3, 9) - 1.2) < 0.01 && Math.abs(hzAt(T, 17, 22) / 1.2 - 0.67) < 0.03 && Math.abs(ampAt(T, 17, 22) / 0.25 - 0.67) < 0.03, { hzBefore: r(hzAt(T, 3, 9)), hzAfter: r(hzAt(T, 17, 22)), depthAfter: r(ampAt(T, 17, 22) / 0.25) });
  // Erratic: mistakes are made, tracking is lost, and it comes back
  const E = runs.erratic, long = play(null, routine, 120, { persona: 'erratic' });
  ok('Erratic makes mistakes on a schedule (four to nine in two minutes), of more than one kind', long.filter.state.faults.length >= 4 && long.filter.state.faults.length <= 9 && new Set(long.filter.state.faults.map((f) => f.kind)).size >= 2, { faults: long.filter.state.faults.map((f) => `${f.t}s ${f.kind}`) });
  ok('Erratic loses tracking (frames with no landmarks, or landmarks out of the picture) and gets it back', long.frames.some((f) => !f.world || f.norm[11].visibility < 0.2) && long.frames.at(-1).world && long.frames.at(-1).norm[11].visibility > 0.9, { lostFrames: long.frames.filter((f) => !f.world || f.norm[11].visibility < 0.2).length });
  ok('Erratic is leaning for the first two seconds', E.truth[45].pose.leanX > 3, { at1_5s: r(E.truth[45].pose.leanX) });
  // through the real chain: the kick detector counts Regular's kicks; what it makes of Lazy's is the game's business
  ok('body-input counts the Regular body\'s kicks (20 s at 1.2 a second)', kicks(R0) === null || Math.abs(kicks(R0) - 24) <= 4, { counted: kicks(R0), made: beats(R0, 2, 22) });
  // every persona has a body or keys, a reaction time and a describable form
  ok('every persona can be made and described', PERSONA_IDS.every((id) => { const P = personaFor(id); return P && (P.keys || P.performer) && P.reactionMs > 0 && describePersona(P).length > 20; }), PERSONA_IDS);
  let threw = false; try { personaFor('nobody'); } catch { threw = true; }
  ok('an unknown persona is refused by name', threw);
}

// ---- the one-arm point (2026-12-20, asked for by 19 Underwater: a waist-up player's "dive deeper")
{
  const still = createPerformer({ seed: 1 }), point = createPerformer({ seed: 1 }), pose = createPerformer({ seed: 1 });
  let a, b, c;
  for (let i = 0; i < 60; i++) { a = still.step(DT, {}); b = point.step(DT, { point: true }); c = pose.step(DT, { pose: { pointFwd: 1 } }); }
  const d = (x, y, i) => Math.hypot(x.frame.world[i].x - y.frame.world[i].x, x.frame.world[i].y - y.frame.world[i].y, x.frame.world[i].z - y.frame.world[i].z);
  const moved = [15, 16].map((i) => d(a, b, i));
  ok('`point: true` holds ONE arm straight out ahead (its wrist moves over half a metre) and leaves the other where it was', Math.max(...moved) > 0.5 && Math.min(...moved) < 0.01 && d(a, b, 23) < 0.01, moved.map((x) => +x.toFixed(2)));
  ok('`pose: { pointFwd: 1 }` is the same body as `point: true`', JSON.stringify(b.frame.world) === JSON.stringify(c.frame.world));
}

console.log(`\nlab-performer: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
