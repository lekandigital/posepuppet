// What is drawn of the aircraft (src/arcade/flight/draw.ts), without a screen.
//   npx tsx test/arcade/flight/draw.ts
// The follow-up of 2026-12-20: drawn between the flight model's fixed steps, and a hand-over's step eased.
import { ok, done } from '../_t';
import { DrawnPose, DRAW } from '../../../src/arcade/flight/draw';
import { v3, quat, qIntegrate, qFromHPB, qcopy, DEG, type Quat } from '../../../src/arcade/flight/vec';

const r3 = (x: number): number => Math.round(x * 1000) / 1000;
const angle = (a: Quat, b: Quat): number => { const x = a.w * b.x - a.x * b.w - a.y * b.z + a.z * b.y, y = a.w * b.y + a.x * b.z - a.y * b.w - a.z * b.x, z = a.w * b.z - a.x * b.y + a.y * b.x - a.z * b.w, w = a.w * b.w + a.x * b.x + a.y * b.y + a.z * b.z; return 2 * Math.atan2(Math.hypot(x, y, z), Math.abs(w)); };

/** a flight model as 04's Sortie runs one: whole steps of 1/120 s from an accumulator, straight and level at `V`, rolling at `p` */
const model = (V: number, p: number) => {
  const h = 1 / 120, at = v3(0, 100, 0), att = quat(), vel = v3(0, 0, V), w = v3(0, 0, p); let acc = 0;
  return { at, att, vel, w, get acc() { return acc; }, step(dt: number): number { acc += dt; let n = 0; while (acc >= h) { at.z += V * h; qIntegrate(att, w.x, w.y, w.z, h); acc -= h; n++; } return n; } };
};
const fly = (between: boolean, frames: number[]) => {
  const M = model(80, 60 * DEG), D = new DrawnPose(); D.polish.between = between;
  const moved: number[] = [], turned: number[] = [], ahead: number[] = []; let lastZ = 0; const lastQ = quat(); let first = true;
  for (const dt of frames) {
    M.step(dt); D.update(dt, M.at, M.att, M.vel, M.w, M.acc, 'air:rigid');
    if (!first) { moved.push((D.p.z - lastZ) / dt); turned.push(angle(lastQ, D.q) / dt / DEG); }
    ahead.push(D.p.z - M.at.z); lastZ = D.p.z; qcopy(lastQ, D.q); first = false;
  }
  const spread = (a: number[]): number => (Math.max(...a) - Math.min(...a)) / (a.reduce((s, x) => s + x, 0) / a.length);
  return { speedSpread: spread(moved), turnSpread: spread(turned), aheadMax: Math.max(...ahead), aheadMin: Math.min(...ahead) };
};

// ---- between steps: frames of 12.5 ms (a 120 Hz adaptive display at 80) hold one step, then two
{
  const frames = new Array(240).fill(0.0125);
  const before = fly(false, frames), after = fly(true, frames);
  ok('12.5 ms frames, drawn at the model\'s last step: she is drawn to move at two speeds, one twice the other (the judder that was traced)',
    before.speedSpread > 0.6 && before.turnSpread > 0.6, { speedSpread: r3(before.speedSpread), turnSpread: r3(before.turnSpread) });
  ok('the same frames, carried on between steps: every frame moves her and turns her the same',
    after.speedSpread < 1e-6 && after.turnSpread < 1e-6, { speedSpread: after.speedSpread, turnSpread: after.turnSpread });
  ok('she is never drawn behind the flight model, and never more than one step\'s travel ahead of it',
    after.aheadMin >= -1e-9 && after.aheadMax < 80 / 120 + 1e-9, { aheadMinM: r3(after.aheadMin), aheadMaxM: r3(after.aheadMax) });
  // an uneven display: 8.3, 12.5 and 16.7 ms frames mixed
  const U = [1, 1.5, 1, 2, 1, 1, 1.5, 1.5, 2, 1, 1, 1.5], uneven = new Array(240).fill(0).map((_, i) => U[i % U.length] / 120);
  const b2 = fly(false, uneven), a2 = fly(true, uneven);
  ok('frames of mixed length: even with the carry, uneven without', a2.speedSpread < 1e-6 && b2.speedSpread > 0.3, { before: r3(b2.speedSpread), after: a2.speedSpread });
  // a clock that disagrees with the model's by a thousandth: without the carry a frame with no step, then one with two
  const drift = new Array(2400).fill(1 / 120 * 1.001), b3 = fly(false, drift), a3 = fly(true, drift);
  ok('a display clock 0.1 % off the model\'s: without the carry there is a frame that draws two steps; with it, none', b3.speedSpread > 0.9 && a3.speedSpread < 1e-6, { before: r3(b3.speedSpread), after: a3.speedSpread });
  // frames that are whole steps were even already, and still are
  const even = fly(true, new Array(120).fill(1 / 60));
  ok('frames that are whole steps long: nothing is carried, and she is drawn exactly where the model is', even.speedSpread < 1e-9 && Math.abs(even.aheadMax) < 1e-9, { aheadMax: even.aheadMax });
}

// ---- a hand-over: the model that has her changes, and the pose it gives is 20 cm higher and half a degree different
{
  const run = (hz: number, handover: boolean) => {
    const D = new DrawnPose(); D.polish.handover = handover; D.polish.between = false;
    const dt = 1 / hz, at = v3(0, 0.5, 0), vel = v3(0, 0, 40), qa = qFromHPB(quat(), 0, 9 * DEG, 0), qb = qFromHPB(quat(), 0, 9.5 * DEG, 0.3 * DEG);
    let worstStep = 0, lastY = 0, lastQ = quat(), owedAt03 = 0, monotone = true, lastOwed = 9;
    for (let i = 0; i < hz * 2; i++) {
      const air = i >= hz * 0.5;
      at.z += vel.z * dt; if (i === hz * 0.5) at.y += 0.2;
      D.update(dt, at, air ? qb : qa, vel, null, 0, air ? 'air:rigid' : 'water');
      if (i > 0) worstStep = Math.max(worstStep, Math.abs(D.p.y - lastY) + angle(lastQ, D.q));
      if (air) { const owed = Math.abs(D.owedP.y); if (owed > lastOwed + 1e-12) monotone = false; lastOwed = owed; if (Math.abs(i / hz - 0.8) < 0.5 / hz) owedAt03 = owed; }
      lastY = D.p.y; qcopy(lastQ, D.q);
    }
    return { worstStep, owedAt03, monotone, endY: D.p.y, endTurn: angle(D.q, qb), easing: D.easing };
  };
  const off = run(60, false), on = run(60, true), on30 = run(30, true), on120 = run(120, true);
  ok('without the easing the hand-over is one frame\'s step of 20 cm (as traced at unstick)', off.worstStep > 0.2, { worstStep: r3(off.worstStep) });
  ok('with it, no frame moves her more than 3 cm, the step is let go steadily, and after a second and a half she is drawn exactly where the model is',
    on.worstStep < 0.03 && on.monotone && Math.abs(on.endY - 0.7) < 1e-4 && on.endTurn < 1e-5 && !on.easing, { worstStepM: r3(on.worstStep), endY: r3(on.endY) });
  ok('the easing is the same at 30, 60 and 120 frames a second (what is still owed 0.3 s after the hand-over)',
    Math.abs(on30.owedAt03 - on.owedAt03) < 0.004 && Math.abs(on120.owedAt03 - on.owedAt03) < 0.004 && on.owedAt03 > 0.005 && on.owedAt03 < 0.04, { at30: r3(on30.owedAt03), at60: r3(on.owedAt03), at120: r3(on120.owedAt03) });
}
{
  // put somewhere else (a tow, a reset): not a hand-over, and not eased across the bay
  const D = new DrawnPose(), at = v3(0, 1, 0), vel = v3(0, 0, 0), q = quat();
  D.update(1 / 60, at, q, vel, null, 0, 'water'); at.x = 60; D.update(1 / 60, at, q, vel, null, 0, 'air:rigid');
  ok('a step of sixty metres is a new place, not a hand-over: she is drawn there at once', Math.abs(D.p.x - 60) < 1e-9 && !D.easing, { x: D.p.x, maxStep: DRAW.maxStep });
  D.reset(); at.x = 0; D.update(1 / 60, at, q, vel, null, 0, 'water');
  ok('after a reset nothing is owed', !D.easing && D.p.x === 0);
}
done();
