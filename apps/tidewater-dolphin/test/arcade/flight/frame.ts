// She stays on the picture, and the view never steps (18 Flight, the playtest follow-up of 2026-12-23).
// npx tsx test/arcade/flight/frame.ts
//
// What was found. Two metres over flat water at 200 km/h in the chase view, 500 mouse counts upward in a fifth of a
// second put the whole of her outline under the bottom of the picture for 19 frames at 60 a second (Arcade; 20 in
// Realistic), and the view turned 32.31 degrees between two frames. 443 counts did not do it and 444 did; at
// sensitivity 2, 225 did. Held free look upward and let go, the view turned 33.68 degrees in one frame on its way
// back. The cause was one line of keepInFrame (camera.ts): its turn after her was let go when her outline measured
// larger than the picture, and that was measured on the flat picture, where anything far from the centre is stretched.
// The baseline numbers are kept outside the repository (the probes of Tidewater-18-Test-Evidence.zip, run against
// b8815f76); these are the same cases, flown through the same real Controls, Flyer, DrawnPose and FlightCamera.
//
// What is asked of every case: no frame with the whole of her outline off the picture in an external view, and no
// frame in which the view turns more than the hand's own sweep turns it where there is no sea to hold the camera up
// (the same hand flown at 140 m is the measure: 15 % and half a degree over it is allowed).
import { ok, done } from '../_t';
import { chase, sweep, onPicture, type ChaseOpts, type ChaseResult, type Hand } from './_chase';
import { keepInFrame, OUTLINE, CORE, FIT_FROM, CAMERA, type CamPose } from '../../../src/arcade/flight/camera';
import { v3, quat, qFromHPB, rotAbout, cross, norm, DEG } from '../../../src/arcade/flight/vec';

const r2 = (x: number): number => Math.round(x * 100) / 100;
/** the reported hand: `n` counts up over `s` seconds, then held */
const pull = (n: number, s: number) => { const y = sweep(n, s); return (t: number, _i: number, dt: number): Hand => ({ dy: -y(t, dt) }); };
/** a case near the water against the same hand at 140 m */
function pair(o: ChaseOpts): { low: ChaseResult; high: ChaseResult; fine: boolean } {
  const low = chase(o), high = chase({ ...o, alt: 140, sea: undefined });
  return { low, high, fine: low.lost === 0 && !low.wrecked && low.stepDeg <= high.stepDeg * 1.15 + 0.5 };
}
const brief = (p: { low: ChaseResult; high: ChaseResult }): unknown => ({ lostFrames: p.low.lost, clippedFrames: p.low.clipped, largestTurnDeg: p.low.stepDeg, at: p.low.stepAt, sameHandAt140mDeg: p.high.stepDeg, keptByDeg: p.low.turnDeg, aimDeg: p.low.aimDegMost });

// ---- 1. the reported case, as reported
for (const preset of ['arcade', 'realistic'] as const) {
  const p = pair({ preset, alt: 2, seconds: 2, hand: pull(500, 0.2) });
  ok(`${preset}: 2 m over the water at 200 km/h, 500 counts up in 0.2 s (60 frames a second, 16:9, chase): she is never off the picture and the view never steps`, p.fine, brief(p));
  const bare = chase({ preset, alt: 2, seconds: 2, hand: pull(500, 0.2), bare: true });
  ok(`${preset}: (the same with nothing keeping her on the picture: she is off it, so the case does ask something)`, bare.lost > 10, { lostFrames: bare.lost, lostMs: bare.lostMs });
}
{
  const a = pair({ alt: 2, seconds: 2, hand: pull(443, 0.2) }), b = pair({ alt: 2, seconds: 2, hand: pull(444, 0.2) });
  ok('443 counts and 444 (it used to pass at one and fail at the other): the same picture to within a hair', a.fine && b.fine && Math.abs(a.low.stepDeg - b.low.stepDeg) < 0.2 && Math.abs(a.low.turnDeg - b.low.turnDeg) < 0.5, { at443: brief(a), at444: brief(b) });
  const s2 = pair({ alt: 2, seconds: 2, sensitivity: 2, hand: pull(225, 0.2) });
  ok('sensitivity 2, 225 counts (lost her for 15 frames): kept', s2.fine, brief(s2));
}

// ---- 2. the frame rate, uneven frames, the height, the hand, the view, the window
{
  // (a display that hitches: 1/144, 1/60, 1/30, and a twentieth of a second every 23rd frame)
  const uneven = (i: number): number => (i % 23 === 22 ? 0.05 : [1 / 144, 1 / 60, 1 / 30, 1 / 60, 1 / 120][i % 5]);
  const bad: unknown[] = []; let n = 0, worst = 0, kept = 0;
  const rates: [string, number | ((i: number) => number)][] = [['30', 30], ['60', 60], ['120', 120], ['uneven', uneven]];
  // (the ring raised 15 to 81 degrees. Past straight up is its own case, below)
  const hands: [string, number, number, number][] = [['500/0.2', 500, 0.2, 1], ['640/0.25', 640, 0.25, 1], ['500/0.5', 500, 0.5, 1], ['120/0.1', 120, 0.1, 1], ['300/0.2 at 2', 300, 0.2, 2]];
  for (const preset of ['arcade', 'realistic'] as const) for (const [rn, rate] of rates) for (const alt of [2, 5, 20]) for (const [hn, c, s, sens] of hands) {
    const p = pair({ preset, rate, alt, seconds: 2.5, sensitivity: sens, hand: pull(c, s) }); n++;
    worst = Math.max(worst, p.low.stepDeg - p.high.stepDeg); kept = Math.max(kept, p.low.turnDeg);
    if (!p.fine) bad.push({ preset, rate: rn, alt, hand: hn, ...(brief(p) as object) });
  }
  ok(`30, 60 and 120 frames a second and uneven frames; 2, 5 and 20 m; five hands from 120 counts to 640: never off the picture, never a step (${n} flights)`, bad.length === 0, bad.length ? bad.slice(0, 4) : { flights: n, mostOverTheSameHandAt140mDeg: r2(worst), mostKeptByDeg: r2(kept) });
  // (high up nothing holds the camera: she is never lost there either, by any of these hands)
  const high: unknown[] = []; let m = 0;
  for (const preset of ['arcade', 'realistic'] as const) for (const [rn, rate] of rates) for (const [hn, c, s, sens] of hands) for (const up of [1, -1]) {
    const y = sweep(c, s); const R = chase({ preset, rate, alt: 140, seconds: 2.5, sensitivity: sens, hand: (t, _i, dt) => ({ dy: -up * y(t, dt) }) }); m++;
    if (R.lost > 0 || R.coreClipped > 0) high.push({ preset, rate: rn, hand: hn, up, lost: R.lost, coreClipped: R.coreClipped });
  }
  ok(`at 140 m, the same hands up and down: never off the picture, her fuselage and wing roots never cut by its edge (${m} flights)`, high.length === 0, high.length ? high.slice(0, 4) : { flights: m });
  // The ring swept PAST straight up (900 counts is 113 degrees: a loop asked for) within a boom's length of the sea.
  // High up the camera passes under her and comes up ahead of her, looking back. Over the sea it cannot: it stays on
  // the water at the boom's length and goes round her as the picture is turned upright again. (On b8815f76, by the
  // playtest's own probe asked for these hands: from 2 and 5 m the view turned 23 to 42 degrees in a frame and her
  // outline was cut by the picture's edge for up to three quarters of a second; from 12 m and from 140 m it was never
  // a fault, and there the camera is still simply lifted.) Asked: never off the picture, her fuselage never cut by its
  // edge, the camera never nearer than 0.85 of her span (inside that keepInFrame begins to let go), and the picture
  // never turning faster than twice and a half what the same hand turns it high up.
  const over: unknown[] = []; let o2 = 0, ratio = 0, nearest = 9;
  for (const preset of ['arcade', 'realistic'] as const) for (const [rn, rate] of rates) for (const alt of [2, 5, 8, 12]) for (const [hn, c, s, sens] of [['900/0.3', 900, 0.3, 1], ['450/0.2 at 2', 450, 0.2, 2], ['1100/0.4', 1100, 0.4, 1]] as [string, number, number, number][]) {
    let near = 9; const y = sweep(c, s);
    const low = chase({ preset, rate, alt, seconds: 3, sensitivity: sens, hand: (t, _i, dt) => ({ dy: -y(t, dt) }), each: (F) => { const d = Math.hypot(F.pose.pos.x - F.drawnAt.x, F.pose.pos.y - F.drawnAt.y, F.pose.pos.z - F.drawnAt.z) / F.rig.sortie.a.span; if (d < near) near = d; } });
    const high = chase({ preset, rate, alt: 140, seconds: 3, sensitivity: sens, hand: (t, _i, dt) => ({ dy: -y(t, dt) }) }); o2++;
    ratio = Math.max(ratio, low.stepDegPerS / high.stepDegPerS); nearest = Math.min(nearest, near);
    if (low.lost > 0 || low.coreClipped > 0 || low.wrecked || near < 0.85 || low.stepDegPerS > 2.5 * high.stepDegPerS) over.push({ preset, rate: rn, alt, hand: hn, lost: low.lost, coreClipped: low.coreClipped, nearestSpans: r2(near), degPerS: low.stepDegPerS, highUpDegPerS: high.stepDegPerS, at: low.stepAt, wrecked: low.left });
  }
  ok(`the ring swept past straight up (to 113 and 139 degrees) from 2, 5, 8 and 12 m: she is never off the picture, the camera is never nearer than 0.85 of her span, and the picture turns no faster than two and a half times what the same hand turns it high up (${o2} flights)`, over.length === 0, over.length ? over.slice(0, 4) : { flights: o2, fastestAgainstTheSameHandHighUp: r2(ratio), nearestSpans: r2(nearest) });
}
{
  const bad: unknown[] = []; let n = 0; const seen: Record<string, unknown> = {};
  const cases: [string, Partial<ChaseOpts>, boolean][] = [
    ['zoom held', {}, true], ['close view', { view: 'close' }, false], ['close view, zoom held', { view: 'close' }, true],
    ['4:3', { aspect: 4 / 3 }, false], ['21:9', { aspect: 21 / 9 }, false], ['9:16 (a tall window)', { aspect: 9 / 16 }, false],
    ['distance 1.1', { dist: 1.1 }, false], ['distance 2.4', { dist: 2.4 }, false], ['a 7 m/s crosswind', { wind: { x: 7, z: 0 } }, false],
    ['shake off', { shake: 0 }, false], ['the S.6B', { id: 's6b', kmh: 300 }, false], ['the M.C.72', { id: 'mc72', kmh: 300 }, false],
  ];
  for (const [name, o, zoom] of cases) for (const alt of [2, 5]) for (const preset of ['arcade', 'realistic'] as const) {
    const y = sweep(500, 0.2);
    const p = pair({ preset, alt, seconds: 2.5, ...o, hand: (t, _i, dt) => ({ dy: -y(t, dt), held: zoom ? ['KeyZ'] : [] }) }); n++;
    if (alt === 2 && preset === 'arcade') seen[name] = { largestTurnDeg: p.low.stepDeg, sameAt140m: p.high.stepDeg, clippedFrames: p.low.clipped, coreOffFrames: p.low.coreLost };
    if (!p.fine || p.low.coreLost > 0) bad.push({ name, alt, preset, ...(brief(p) as object) });
  }
  ok(`zoom, the close view, wide and narrow windows, near and far cameras, a crosswind, the racers: never off the picture, never a step (${n} flights)`, bad.length === 0, bad.length ? bad.slice(0, 4) : seen);
}

// ---- 3. free look: up from near the water and let go; round her; the aim is never touched
{
  const y = sweep(500, 0.2), x = sweep(760, 0.5);
  const up = (alt: number, preset: 'arcade' | 'realistic', rate = 60): ChaseResult => chase({ preset, alt, rate, seconds: 4, hand: (t, _i, dt) => ({ dy: -y(t, dt), held: t < 1 ? ['KeyC'] : [] }) });
  for (const preset of ['arcade', 'realistic'] as const) {
    const low = up(2, preset), high = up(140, preset);
    ok(`${preset}: C held 2 m over the water, 500 counts up, let go a second later (the view turned 33.68 degrees in one frame on its way back): it comes back as it does high up, and the aim never moved`,
      low.stepDeg <= high.stepDeg * 1.15 + 0.5 && low.aimMoved < 1e-9 && low.lookDegMost > 60 && low.lost === 0, { largestTurnDeg: low.stepDeg, at: low.stepAt, sameAt140m: high.stepDeg, aimMoved: low.aimMoved, lookedUpDeg: low.lookDegMost, lostFrames: low.lost });
  }
  const bad: unknown[] = [];
  for (const rate of [30, 120]) for (const preset of ['arcade', 'realistic'] as const) { const low = up(2, preset, rate), high = up(140, preset, rate); if (!(low.stepDeg <= high.stepDeg * 1.15 + 0.5 && low.lost === 0)) bad.push({ rate, preset, low: low.stepDeg, high: high.stepDeg, lost: low.lost }); }
  ok('...and at 30 and 120 frames a second', bad.length === 0, bad);
  const round = (alt: number): ChaseResult => chase({ alt, seconds: 4, hand: (t, _i, dt) => ({ dx: x(t, dt), held: t < 1 ? ['KeyC'] : [] }) });
  const lo = round(2), hi = round(140);
  ok('C held and swung round her near the water: the orbit goes as far and comes back as fast as it does high up; nothing is turned for her; the aim never moved', lo.lookDegMost > 95 && Math.abs(lo.lookDegMost - hi.lookDegMost) < 0.1 && Math.abs(lo.stepDeg - hi.stepDeg) < 0.1 && lo.turnDeg < 0.01 && lo.aimMoved < 1e-9 && lo.lost === 0,
    { orbitDeg: lo.lookDegMost, highUp: hi.lookDegMost, largestTurnDeg: lo.stepDeg, highUpTurn: hi.stepDeg, keptByDeg: lo.turnDeg });
}

// ---- 4. V near the water with the view being turned after her: no step at the press, none when the change is done
{
  const y = sweep(380, 0.2);
  const views = (t: number): 'chase' | 'close' | 'cockpit' => (t < 0.35 ? 'chase' : t < 1.1 ? 'cockpit' : t < 1.8 ? 'chase' : t < 2.5 ? 'close' : 'chase');
  const bad: unknown[] = []; const seen: unknown[] = [];
  for (const preset of ['arcade', 'realistic'] as const) for (const rate of [30, 60, 120]) {
    const run = (alt: number): ChaseResult => chase({ preset, alt, rate, seconds: 3.4, hand: (t, _i, dt) => ({ dy: -y(t, dt), view: views(t) }) });
    const low = run(2), high = run(140);
    seen.push({ preset, rate, largestTurnDeg: low.stepDeg, at: low.stepAt, sameAt140m: high.stepDeg, keptByDeg: low.turnDeg });
    if (!(low.lost === 0 && low.stepDeg <= high.stepDeg * 1.15 + 0.5)) bad.push({ preset, rate, low: low.stepDeg, at: low.stepAt, high: high.stepDeg, lost: low.lost });
  }
  ok('V pressed 2 m over the water while the view is being turned after her (chase, cockpit, chase, close, chase): no frame turns the view more than the same presses do high up', bad.length === 0, bad.length ? bad : seen.filter((_, i) => i % 3 === 1));
}

// ---- 5. take-off with the ring raised; bank reversals; a dive to the water and a pull-out; a swell under the camera
{
  const y = sweep(250, 0.4, 2);
  for (const preset of ['arcade', 'realistic'] as const) {
    const R = chase({ preset, afloat: true, seconds: 40, settle: 0, hand: (t, _i, dt) => ({ dy: -y(t, dt) }) });
    ok(`${preset}: a take-off from rest with the ring raised 31 degrees two seconds into the run (the traced case of 2026-12-20): she is never off the picture, from the water to 40 s on`, R.lost === 0 && !R.wrecked && R.height[1] > 20, { lostFrames: R.lost, clippedFrames: R.clipped, largestTurnDeg: R.stepDeg, keptByDeg: R.turnDeg, topKmh: R.kmh[1], topM: r2(R.height[1]) });
  }
  const bad: unknown[] = []; let n = 0, clipped = 0;
  for (const preset of ['arcade', 'realistic'] as const) for (const alt of [5, 20, 140]) for (const rate of [30, 60, 120]) {
    // right 165, left 330, right 165 (the ZIP's bank hand), then down 95 and up 190 and down 95
    const a = sweep(165, 0.5, 0), b = sweep(330, 1, 2), c2 = sweep(165, 0.5, 4), d = sweep(alt > 10 ? 95 : 40, 0.5, 6), e = sweep(alt > 10 ? 190 : 80, 1, 7.2), g = sweep(alt > 10 ? 95 : 40, 0.5, 9);
    const R = chase({ preset, alt, rate, seconds: 11, hand: (t, _i, dt) => ({ dx: a(t, dt) - b(t, dt) + c2(t, dt), dy: d(t, dt) - e(t, dt) + g(t, dt) }) }); n++; clipped += R.coreClipped;
    if (R.lost > 0 || R.wrecked || R.coreClipped > 0) bad.push({ preset, alt, rate, lost: R.lost, coreClipped: R.coreClipped, wrecked: R.left, heights: R.height });
  }
  ok(`bank reversals, then a dive and a pull-out, from 5, 20 and 140 m: never off the picture, her fuselage and wing roots never cut by its edge (${n} flights)`, bad.length === 0, bad.length ? bad.slice(0, 4) : { flights: n, coreClippedFrames: clipped });
  const p = pair({ alt: 3, seconds: 6, sea: (t) => 1.2 * Math.sin((2 * Math.PI * t) / 4), hand: pull(500, 0.2) });
  ok('a swell of 1.2 m rising and falling under the camera while the ring is swept up from 3 m: never off the picture, never a step', p.fine, brief(p));
}

// ---- 6. the turn itself, as a function: no step through the boundary where she stops fitting, either way, on either axis
{
  const q = qFromHPB(quat(), 0, 3 * DEG, 0), at = v3(0, 30, 0), span = 10;
  // a camera behind her at `d` spans, its view turned `p` up and `yw` right of the line to her
  const pose = (d: number, p: number, yw: number, fov = 55): CamPose => {
    const o: CamPose = { pos: v3(0, 30, -d * span), right: v3(-1, 0, 0), up: v3(0, 1, 0), fwd: v3(0, 0, 1), fov };
    rotAbout(o.fwd, o.fwd, o.up, -yw); cross(o.right, o.fwd, o.up); norm(o.right, o.right, 1, 0, 0);
    rotAbout(o.fwd, o.fwd, o.right, p); rotAbout(o.up, o.up, o.right, p);
    return o;
  };
  const turned = (o: CamPose, aspect: number, share: number): number => keepInFrame(o, aspect, at, q, span, share) / DEG;
  // (the view swung away from her a twentieth of a degree at a time: the turn after her may change by no more than
  // a little over the swing itself between one and the next)
  const sweepOf = (name: string, f: (x: number) => CamPose, from: number, to: number, dx: number, aspect: number, share: number, perStep: number): { name: string; worstDeg: number; at: number; most: number } => {
    let prev: number | null = null, worst = 0, where = 0, most = 0;
    for (let x = from; (to > from ? x <= to : x >= to); x += (to > from ? dx : -dx)) { const c = turned(f(x), aspect, share); if (prev !== null && Math.abs(c - prev) > worst) { worst = Math.abs(c - prev); where = x; } prev = c; if (c > most) most = c; }
    return { name, worstDeg: +worst.toFixed(4), at: r2(where), most: r2(most) };
  };
  const S = [
    sweepOf('view swung up to 150 degrees off her, chase distance, held camera', (x) => pose(1.5, x * DEG, 0), 0, 150, 0.05, 16 / 9, 1, 0.05),
    sweepOf('...and back', (x) => pose(1.5, x * DEG, 0), 150, 0, 0.05, 16 / 9, 1, 0.05),
    sweepOf('view swung down', (x) => pose(1.5, -x * DEG, 0), 0, 150, 0.05, 16 / 9, 1, 0.05),
    sweepOf('view swung right, free camera', (x) => pose(1.5, 0, x * DEG), 0, 150, 0.05, 16 / 9, 0, 0.05),
    sweepOf('view swung left, a tall window (her wings do not fit it)', (x) => pose(1.5, 0, -x * DEG), 0, 150, 0.05, 9 / 16, 1, 0.05),
    sweepOf('view 40 up, the camera brought in from 3 spans to her middle', (x) => pose(x, 40 * DEG, 0), 3, 0.02, 0.002, 16 / 9, 1, 0.002),
    sweepOf('view 40 up and 20 right, zoomed (30 degrees), camera brought in', (x) => pose(x, 40 * DEG, 20 * DEG, 30), 3, 0.02, 0.002, 16 / 9, 1, 0.002),
    sweepOf('the picture narrowed from 2.4:1 to 0.4:1 with the view 30 right', (x) => pose(1.2, 0, 30 * DEG), 2.4, 0.4, 0.002, 0, 1, 0.002),
  ];
  // (the last one varies the window's shape: flown through `aspect`)
  { let prev: number | null = null, worst = 0, where = 0; for (let asp = 2.4; asp >= 0.4; asp -= 0.002) { const c = turned(pose(1.2, 0, 30 * DEG), asp, 1); if (prev !== null && Math.abs(c - prev) > worst) { worst = Math.abs(c - prev); where = asp; } prev = c; } S[7] = { name: S[7].name, worstDeg: +worst.toFixed(4), at: r2(where), most: 0 }; }
  // swinging the view by 0.05 degrees changes the turn by at most that plus the blend's own slope; bringing the camera in 2 cm likewise
  const steps = S.filter((s2, i) => s2.worstDeg > (i < 5 ? 0.2 : 0.6));
  ok('the turn after her has no step in it: the view swung away from her up, down, left and right until she is far behind it, the camera brought in until it is inside her, the window narrowed until she does not fit', steps.length === 0, S.map((s2) => `${s2.name}: ${s2.worstDeg} deg at ${s2.at}`));
  // she fits: her whole outline is on the picture after the turn, however far off it she was
  let out = 0, n = 0;
  // (at 1.2 spans, thrown 140 one way and 60 the other, her wings stand up the picture and take 97 % of its height:
  // there her core is what is kept)
  let coreOff = 0;
  for (const p of [-140, -80, -45, -20, 20, 45, 80, 140]) for (const yw of [-60, -25, 0, 25, 60]) for (const d of [1.2, 1.5, 2.4]) { const o = pose(d, p * DEG, yw * DEG); keepInFrame(o, 16 / 9, at, q, span, 1); n++; if (d > 1.3 && onPicture(o, 16 / 9, at, q, span, OUTLINE).off > 0) out++; if (onPicture(o, 16 / 9, at, q, span, CORE).off > 0) coreOff++; }
  ok(`wherever the view was thrown (to 140 degrees up or down and 60 to a side, three distances): after the turn her fuselage and wing roots are on the picture, and from the chase distance out the whole of her is (${n} poses)`, out === 0 && coreOff === 0, { posesWithAPointOff: out, posesWithCoreOff: coreOff });
  // she does not fit (a tall window in the close view): her fuselage and wing roots are kept on it, her tips are let go
  let coreOut = 0, tipsOut = 0, m = 0;
  for (const yw of [-70, -40, -15, 15, 40, 70]) for (const p of [-50, 0, 50]) { const o = pose(0.975, p * DEG, yw * DEG); keepInFrame(o, 9 / 16, at, q, span, 1); m++; if (onPicture(o, 9 / 16, at, q, span, CORE).off > 0) coreOut++; if (onPicture(o, 9 / 16, at, q, span, OUTLINE).off > 0) tipsOut++; }
  ok(`a window her wings cannot fit (9:16, the close view), the view thrown to a side: her fuselage and wing roots are on the picture after the turn, her tips are not (${m} poses)`, coreOut === 0 && tipsOut === m, { coreOff: coreOut, withATipOff: tipsOut, wholeOutlineKeptToShareOfPicture: FIT_FROM });
  // in her ordinary place nothing is turned at all
  const still = turned(pose(CAMERA.dist, -8 * DEG, 0), 16 / 9, 0);
  ok('where the boom puts the camera, nothing is turned', still === 0, { turnedDeg: still });
}

done();
