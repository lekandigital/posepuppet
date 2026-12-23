// Her wings settle when a heading is held, and steering is not dulled for it (18 Flight, 2026-12-23).
// npx tsx test/arcade/flight/settle.ts
//
// What was found (the playtest's probes, on b8815f76): holding a fixed ring at 140 m and 200 km/h for thirty seconds
// in a 7 m/s crosswind, her bank moved through 4.24 degrees in Arcade and 6.86 in Realistic (seconds 10 to 30), at
// 2.43 and 3.60 degrees a second RMS. Frame rate made no difference, nor did the camera's shake; with only the gust
// ACROSS her path taken away there was no rocking at all. The chain, each link measured below: the gust across her
// path jitters from step to step -> her nose swings into it -> the Instructor banks for a nose that is off the ring.
// The remedy is at the first link (flyer.ts, roughAir: GUST.settle); no gain of the Instructor's is touched.
// `GUST.settle = 0` is the air exactly as it was, so every "before" here is flown, not remembered.
import { ok, done } from '../_t';
import { rig, airborne, aim, fly, DEG, type Rig } from './_fly';
import { chase, trimFor } from './_chase';
import { GUST } from '../../../src/arcade/flight/flyer';
import { aero } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { NOSE_DATUM } from '../../../src/arcade/flight/instructor';
import type { PresetId } from '../../../src/arcade/flight/modes';
import { v3, rot, dot } from '../../../src/arcade/flight/vec';

const r2 = (x: number): number => Math.round(x * 100) / 100;
const span = (xs: number[]): number => Math.max(...xs) - Math.min(...xs);
const rms = (xs: number[]): number => Math.sqrt(xs.reduce((s, x) => s + x * x, 0) / xs.length);
const sd = (xs: number[]): number => { const m = xs.reduce((s, x) => s + x, 0) / xs.length; return Math.sqrt(xs.reduce((s, x) => s + (x - m) ** 2, 0) / xs.length); };
/** fly `f` in the air as it was (no settling of the gust) */
function asItWas<T>(f: () => T): T { const was = GUST.settle; GUST.settle = 0; try { return f(); } finally { GUST.settle = was; } }
function levelAim(r: Rig, kmh: number): number { const A = aero(r.sortie.a), V = r.flyer.air.V || kmh / 3.6; return A.W / (0.5 * 1.225 * V * V * r.sortie.a.wingArea * A.clAlpha) - NOSE_DATUM; }
interface Held { bankSpan: number; rollRms: number; reversals: number; cmdSpan: number; headingSpan: number; slipSpan: number; pitchSpan: number; gustSd: number; feltSd: number; upSd: number; drift: number }
/** thirty seconds on a fixed ring; measured from the tenth second. `from`: where the wind comes across her from, degrees off her bow */
function hold(id: string, preset: PresetId, kmh: number, wind: number, from = 90, rate: number | ((i: number) => number) = 60): Held {
  const w = { x: wind * Math.sin(from * DEG), z: wind * Math.cos(from * DEG) };
  const r = rig(id, preset, { wind: w }), f = r.flyer, s = f.air, A = aero(r.sortie.a);
  airborne(r, { height: 140, fast: kmh / 3.6 / A.stall, throttle: trimFor(id, preset, kmh) });
  aim(r, 0, levelAim(r, kmh));
  const bank: number[] = [], rate_: number[] = [], cmd: number[] = [], psi: number[] = [], slip: number[] = [], pitch: number[] = [], g: number[] = [], felt: number[] = [], up: number[] = [];
  fly(r, 30, () => {
    if (r.t <= 10) return;
    bank.push(s.phi / DEG); rate_.push(s.pRate / DEG); cmd.push((f.inst.rollErr + s.phi) / DEG); psi.push(s.psi / DEG); slip.push(s.beta / DEG); pitch.push(s.theta / DEG);
    g.push(f.gust.x); felt.push(f.felt.x); up.push(f.gust.y);
  }, rate);
  let last = 0, rev = 0; for (const x of rate_) { if (Math.abs(x) < 1) continue; if (last * x < 0) rev++; last = x; }
  return { bankSpan: r2(span(bank)), rollRms: r2(rms(rate_)), reversals: rev, cmdSpan: r2(span(cmd)), headingSpan: r2(span(psi)), slipSpan: r2(span(slip)), pitchSpan: r2(span(pitch)), gustSd: r2(sd(g)), feltSd: r2(sd(felt)), upSd: r2(sd(up)), drift: r2(s.p.x) };
}

// ---- 1. the reported case, before and after, and each link of the chain
for (const preset of ['arcade', 'realistic'] as const) {
  const was = asItWas(() => hold('m33', preset, 200, 7)), now = hold('m33', preset, 200, 7);
  ok(`${preset}: a fixed ring for 30 s at 140 m and 200 km/h in a 7 m/s crosswind: her wings rock at least 35 % less fast than they did, through at least 25 % less bank`,
    now.rollRms <= 0.65 * was.rollRms && now.bankSpan <= 0.75 * was.bankSpan, { rollRateRmsDegS: [was.rollRms, now.rollRms], bankSpanDeg: [was.bankSpan, now.bankSpan], reversals: [was.reversals, now.reversals], commandedBankSpanDeg: [was.cmdSpan, now.cmdSpan], noseSwingDeg: [was.headingSpan, now.headingSpan], sideslipSpanDeg: [was.slipSpan, now.slipSpan] });
  ok(`${preset}: what she is asked to bank and what she banks go down together (the rocking is the Instructor answering her nose, and her nose answering the gust)`,
    now.cmdSpan < was.cmdSpan && now.headingSpan < was.headingSpan && now.slipSpan < was.slipSpan && Math.abs(now.cmdSpan - now.bankSpan) < 0.6, { commandedLessActualDeg: r2(now.cmdSpan - now.bankSpan) });
  ok(`${preset}: the gust up and down is as it was (her pitch moves as it did), and the gust across her is as strong in what lasts (its spread is 84 % of the drawn one's: only the jitter is gone)`,
    Math.abs(now.pitchSpan - was.pitchSpan) <= 0.03 && now.upSd === was.upSd && now.gustSd === was.gustSd && now.feltSd / now.gustSd > 0.74 && now.feltSd / now.gustSd < 0.94, { pitchSpanDeg: [was.pitchSpan, now.pitchSpan], drawnSpreadMs: now.gustSd, feltSpreadMs: now.feltSd, share: r2(now.feltSd / now.gustSd) });
  const calm = hold('m33', preset, 200, 0), half = hold('m33', preset, 200, 3.5), halfWas = asItWas(() => hold('m33', preset, 200, 3.5));
  ok(`${preset}: no wind, no rocking; half the wind, about half of it (weather still makes the difference)`, calm.bankSpan === 0 && half.bankSpan < 0.65 * now.bankSpan && half.bankSpan > 0.3 * now.bankSpan && half.rollRms <= 0.65 * halfWas.rollRms, { calmDeg: calm.bankSpan, at3p5: [halfWas.bankSpan, half.bankSpan], at7: now.bankSpan });
  ok(`${preset}: the steady wind is not touched: in 20 s of crosswind she is carried as far sideways as she was`, Math.abs(now.drift - was.drift) < 0.02 * Math.abs(was.drift) + 0.5, { driftM: [was.drift, now.drift] });
}

// ---- 2. other headings, winds, speeds and aircraft: never worse, and much better where the wind is across her
{
  const rows: unknown[] = []; const worse: unknown[] = []; let n = 0, sumWas = 0, sumNow = 0, acrossWas = 0, acrossNow = 0;
  const cases: [string, number][] = [['m33', 160], ['m33', 200], ['m33', 260], ['s6b', 300], ['mc72', 320]];
  for (const preset of ['arcade', 'realistic'] as const) for (const [id, kmh] of cases) for (const wind of [3.5, 7, 12]) for (const from of [0, 45, 90, 135, 180]) {
    if (id !== 'm33' && (wind === 3.5 || from === 45 || from === 135)) continue;
    const was = asItWas(() => hold(id, preset, kmh, wind, from)), now = hold(id, preset, kmh, wind, from); n++;
    sumWas += was.rollRms; sumNow += now.rollRms;
    if (from !== 0 && from !== 180) { acrossWas += was.rollRms; acrossNow += now.rollRms; }
    // (never worse: a tenth of a degree a second is allowed for a different draw of the same weather)
    if (now.rollRms > was.rollRms + 0.1 || now.bankSpan > was.bankSpan + 0.3) worse.push({ id, preset, kmh, wind, from, rollRms: [was.rollRms, now.rollRms], bankSpan: [was.bankSpan, now.bankSpan] });
    if (preset === 'arcade' && wind === 7 && (from === 90 || from === 0)) rows.push(`${id} ${kmh} km/h wind from ${from}: ${was.rollRms} -> ${now.rollRms} deg/s, ${was.bankSpan} -> ${now.bankSpan} deg`);
  }
  ok(`three aircraft, 160 to 320 km/h, winds of 3.5, 7 and 12 m/s from ahead, astern and across: never worse, and with the wind anywhere across her the rocking is down by at least 35 % taken together (${n} flights)`,
    worse.length === 0 && acrossNow <= 0.65 * acrossWas, worse.length ? worse.slice(0, 4) : { flights: n, acrossHerRollRmsSum: [r2(acrossWas), r2(acrossNow)], allRollRmsSum: [r2(sumWas), r2(sumNow)], some: rows });
}

// ---- 3. steering is what it was
interface Turn { firstS: number | null; to90S: number | null; inBandS: number; peakBank: number; overshoot: number; bank: number[] }
function turn(preset: PresetId, wind: number, step: number, pitchStep = 0, wait = 10): Turn {
  const r = rig('m33', preset, { wind: { x: wind, z: 0 } }), s = r.flyer.air, A = aero(r.sortie.a);
  airborne(r, { height: 140, fast: 200 / 3.6 / A.stall, throttle: trimFor('m33', preset, 200) });
  aim(r, 0, levelAim(r, 200)); const el = r.aimElev;
  fly(r, wait);
  const t0 = r.t, psi0 = s.psi / DEG, bank0 = s.phi / DEG, th0 = s.theta / DEG, d = pitchStep ? pitchStep : step - psi0;
  aim(r, step * DEG, el + pitchStep * DEG);
  const bank: number[] = [], err: number[] = [], ts: number[] = [];
  fly(r, 7, () => { bank.push(s.phi / DEG); err.push(pitchStep ? pitchStep - (s.theta / DEG - th0) : step - s.psi / DEG); ts.push(r.t - t0); });
  const at = (i: number): number | null => (i >= 0 && i < ts.length ? r2(ts[i]) : null);
  const first = pitchStep ? err.findIndex((e) => Math.abs(e - pitchStep) > 0.25) : bank.findIndex((b) => Math.abs(b - bank0) > 0.25);
  let last = -1; err.forEach((e, i) => { if (Math.abs(e) > Math.max(0.5, 0.1 * Math.abs(pitchStep || step))) last = i; });
  return { firstS: at(first), to90S: at(err.findIndex((e) => e / d <= 0.1)), inBandS: r2(ts[Math.min(last + 1, ts.length - 1)]), peakBank: r2(Math.max(...bank.map(Math.abs))), overshoot: r2(Math.max(0, -Math.min(...err.map((e) => e * Math.sign(d))))), bank };
}
for (const preset of ['arcade', 'realistic'] as const) {
  const same: boolean[] = [], seen: unknown[] = [];
  for (const step of [3, 25]) { const was = asItWas(() => turn(preset, 0, step)), now = turn(preset, 0, step); same.push(was.bank.length === now.bank.length && was.bank.every((b, i) => b === now.bank[i])); seen.push({ step, to90S: now.to90S, inBandS: now.inBandS, peakBankDeg: now.peakBank, overshootDeg: now.overshoot }); }
  ok(`${preset}: in still air a turn of 3 degrees and one of 25 are what they were, to the last digit of every frame's bank`, same.every(Boolean), seen);
  // In a crosswind each turn meets its own moment of the weather, and her nose wanders by itself while she turns: the
  // moment her nose is first within a tenth of the turn is as much the wander's doing as the turn's, and more wander
  // gets it there sooner by chance. (Flown singly and timed that way, Realistic's 3 degrees to the left took 2.10 s
  // before and 2.38 s after to be within a tenth, and was inside it for good at 6.43 s before and 2.27 s after.) So the
  // turn is taken by itself: the same flight is flown twice in the same weather, once with the ring moved and once
  // without, and what is timed is the difference between the two. Six moments of the weather each, taken together.
  const bad: unknown[] = [], shown: unknown[] = [];
  const mean = (xs: number[]): number => r2(xs.reduce((a2, x) => a2 + x, 0) / xs.length);
  const answer = (step: number, wait: number): { firstS: number; to90S: number; inBandS: number; peakBank: number; overshoot: number } => {
    const fl = (move: boolean): { psi: number[]; bank: number[] } => {
      const r = rig('m33', preset, { wind: { x: 7, z: 0 } }), a = r.flyer.air, A = aero(r.sortie.a);
      airborne(r, { height: 140, fast: 200 / 3.6 / A.stall, throttle: trimFor('m33', preset, 200) });
      aim(r, 0, levelAim(r, 200)); const el = r.aimElev; fly(r, wait);
      if (move) aim(r, step * DEG, el);
      const psi: number[] = [], bank: number[] = []; fly(r, 7, () => { psi.push(a.psi / DEG); bank.push(a.phi / DEG); });
      return { psi, bank };
    };
    const m = fl(true), still = fl(false), d = m.psi.map((x, i) => x - still.psi[i]), bk = m.bank.map((x, i) => x - still.bank[i]), sg = Math.sign(step);
    const first = bk.findIndex((x) => Math.abs(x) > 0.25), to90 = d.findIndex((x) => x * sg >= 0.9 * Math.abs(step));
    let last = -1; d.forEach((x, i) => { if (Math.abs(step - x) > Math.max(0.5, 0.1 * Math.abs(step))) last = i; });
    return { firstS: first < 0 ? 9 : first / 60, to90S: to90 < 0 ? 9 : to90 / 60, inBandS: (last + 1) / 60, peakBank: Math.max(...bk.map(Math.abs)), overshoot: Math.max(0, ...d.map((x) => x * sg - Math.abs(step))) };
  };
  for (const step of [3, 25, -3, -25]) {
    const W: ReturnType<typeof answer>[] = [], N: ReturnType<typeof answer>[] = [];
    for (const wait of [10, 12.5, 15, 17.5, 20, 22.5]) { W.push(asItWas(() => answer(step, wait))); N.push(answer(step, wait)); }
    const row = { step, firstMoveS: [mean(W.map((t) => t.firstS)), mean(N.map((t) => t.firstS))], to90S: [mean(W.map((t) => t.to90S)), mean(N.map((t) => t.to90S))], inBandS: [mean(W.map((t) => t.inBandS)), mean(N.map((t) => t.inBandS))],
      peakBankDeg: [mean(W.map((t) => t.peakBank)), mean(N.map((t) => t.peakBank))], overshootDeg: [mean(W.map((t) => t.overshoot)), mean(N.map((t) => t.overshoot))], slowestSingleTo90S: [r2(Math.max(...W.map((t) => t.to90S))), r2(Math.max(...N.map((t) => t.to90S)))] };
    shown.push(row);
    if (row.to90S[1] > row.to90S[0] + 0.1 || row.firstMoveS[1] > row.firstMoveS[0] + 0.03 || row.overshootDeg[1] > row.overshootDeg[0] + 0.15 || Math.abs(row.peakBankDeg[1] - row.peakBankDeg[0]) > 1 || row.inBandS[1] > row.inBandS[0] + 0.3 || row.slowestSingleTo90S[1] > row.slowestSingleTo90S[0] + 0.3) bad.push(row);
  }
  ok(`${preset}: in a 7 m/s crosswind she answers a move of the ring as soon, gets there as fast and overshoots no more (3 and 25 degrees each way, six moments of the weather each, the weather's own wander taken out; before and after)`, bad.length === 0, bad.length ? bad : shown);
  const pw = asItWas(() => turn(preset, 7, 0, 10)), pn = turn(preset, 7, 0, 10);
  ok(`${preset}: the ring lifted 10 degrees in that crosswind: her nose starts up as soon and is there as fast`, pn.to90S !== null && pw.to90S !== null && (pn.firstS ?? 9) <= (pw.firstS ?? 0) + 0.02 && Math.abs(pn.to90S - pw.to90S) <= 0.1, { firstMoveS: [pw.firstS, pn.firstS], to90S: [pw.to90S, pn.to90S] });
}

// ---- 4. as it is seen: her wings against the picture, through the real camera and the pose she is drawn at; the frame rate; the same twice
{
  const uneven = (i: number): number => (i % 23 === 22 ? 0.05 : [1 / 144, 1 / 60, 1 / 30, 1 / 60, 1 / 120][i % 5]);
  const tilt = (rate: number | ((i: number) => number)): number => {
    const xs: number[] = []; const L = v3(), Rr = v3(), w = v3();
    chase({ preset: 'arcade', alt: 140, rate, wind: { x: 7, z: 0 }, settle: 10, seconds: 20, each: (F) => {
      const o = F.pose, sp = F.rig.sortie.a.span;
      const at = (side: number, out: typeof L): void => { rot(w, F.drawnQ, v3((sp * side) / 2, 0, 0)); w.x += F.drawnAt.x - o.pos.x; w.y += F.drawnAt.y - o.pos.y; w.z += F.drawnAt.z - o.pos.z; const z = dot(w, o.fwd); out.x = dot(w, o.right) / z; out.y = dot(w, o.up) / z; };
      at(1, L); at(-1, Rr); xs.push(Math.atan2(L.y - Rr.y, Rr.x - L.x) / DEG);
    } });
    return r2(span(xs));
  };
  const was = asItWas(() => tilt(60)), now = [tilt(30), tilt(60), tilt(120), tilt(uneven)];
  ok('on the picture (the real camera, the pose she is drawn at): the line of her wings moves through at least a quarter less than it did, and the same at 30, 60 and 120 frames a second and in uneven frames', now.every((x) => x <= 0.75 * was) && span(now) < 0.25, { wasDeg: was, nowDegAt30_60_120_uneven: now });
  const a = hold('m33', 'arcade', 200, 7), b = hold('m33', 'arcade', 200, 7), c = hold('m33', 'arcade', 200, 7, 90, 120);
  ok('the same flight flown twice is the same flight; and at 120 frames a second it is the same weather', JSON.stringify(a) === JSON.stringify(b) && Math.abs(a.bankSpan - c.bankSpan) < 0.05 && Math.abs(a.rollRms - c.rollRms) < 0.05, { at60: [a.bankSpan, a.rollRms], at120: [c.bankSpan, c.rollRms] });
}

done();
