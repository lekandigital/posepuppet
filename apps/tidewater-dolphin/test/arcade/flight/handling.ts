// The aircraft by hand, and the corners of her envelope (18 Flight, Phase 2).
//   npx tsx test/arcade/flight/handling.ts
// What the other files do not fly: the bare airframe with no Instructor (a roll, a loop, inverted
// flight, a sideslip), a spin and the Instructor's recovery from one, an accelerated stall, torque,
// level acceleration, the throttle, a glide and an alighting with the engine stopped, the smaller
// step sizes, and Mouse Aim from her back, with the pitch and rudder keys, low down and in a crosswind.
import { ok, done } from '../_t';
import { rig, aim, fly, airborne, offAim, DEG, type Rig } from './_fly';
import { aero, AIRFRAMES } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { HANDLING, airState, airStep, airFromPath, TUNE_PLAIN } from '../../../src/arcade/flight/model6';

const r1 = (x: number): number => Math.round(x * 10) / 10;
const r2 = (x: number): number => Math.round(x * 100) / 100;
const direct = (id: string, preset: 'realistic' | 'arcade', o: Parameters<typeof airborne>[1] = {}): Rig => { const r = rig(id, preset, { source: 'direct' }); airborne(r, o); r.flyer.cmd.guard = false; r.flyer.spinGuard = false; return r; };
const stick = (r: Rig, roll: number, pitch: number, yaw = 0): void => { const s = r.flyer.cmd.stick; s.roll = roll; s.pitch = pitch; s.yaw = yaw; };

for (const id of ['m33', 's6b', 'mc72']) {
  const a = AIRFRAMES[id], A = aero(a), H = HANDLING[id], name = a.name;

  // ---- by hand, no Instructor: a full roll on the ailerons alone
  {
    const r = direct(id, 'realistic', { height: 1200, fast: a.rollRef / A.stall, throttle: 0.8 }); fly(r, 1);
    let turned = 0, last = r.flyer.air.phi, t = -1; const t0 = r.t;
    fly(r, 14, (q) => { stick(q, 1, 0.05); const p = q.flyer.air.phi; let d = p - last; d = Math.atan2(Math.sin(d), Math.cos(d)); turned += d; last = p; if (t < 0 && turned > 2 * Math.PI) t = q.t - t0; return t > 0; });
    stick(r, 0, 0); 
    ok(`${name}, by hand: full aileron takes her right round (a roll in about ${r1(2 * Math.PI / a.rollRate)} s by 04's figure) and she is still flying`, t > 0 && Math.abs(t / ((2 * Math.PI) / a.rollRate) - 1) < 0.3 && !r.events.includes('mishap') && r.flyer.air.V > A.stall, { rollS: r1(t), kmh: Math.round(r.flyer.air.V * 3.6) });
  }

  // ---- by hand: a loop on the stick, holding about three and a half g
  {
    const r = direct(id, 'realistic', { height: 1500, fast: Math.min(3.2, (0.95 * a.record.topKmh) / 3.6 / A.stall), throttle: 1 }); fly(r, 1);
    let pitched = 0, last = r.flyer.air.theta, top = 0, onBack = false, minV = 1e9, p = 0.3;
    fly(r, 40, (q, dt) => {
      const s = q.flyer.air; p = Math.max(0.05, Math.min(0.9, p + (3.3 - s.n) * 0.25 * dt)); stick(q, -s.phi > 0 && Math.abs(s.phi) < 1 ? 0.2 * -s.phi : 0, p);
      top = Math.max(top, s.p.y); minV = Math.min(minV, s.V);
      if (Math.abs(s.phi) > 150 * DEG && Math.abs(s.theta) < 35 * DEG) onBack = true;
      void pitched; void last;
      return onBack && Math.abs(s.phi) < 30 * DEG && Math.abs(s.theta) < 15 * DEG && s.p.y < top - 60;
    });
    ok(`${name}, by hand: the stick held back at about three and a half g takes her over the top of a loop and out the other side`, onBack && top > 1700 && !r.events.includes('mishap') && Math.abs(r.flyer.air.phi) < 30 * DEG, { topM: Math.round(top), slowestOverStall: r2(minV / A.stall), endBankDeg: Math.round(r.flyer.air.phi / DEG) });
  }

  // ---- by hand: on her back, held there with the stick forward
  {
    const r = direct(id, 'realistic', { height: 1200, fast: 2.6, throttle: 1 }); fly(r, 1);
    fly(r, 8, (q) => { const s = q.flyer.air; const e = Math.atan2(Math.sin(Math.PI - s.phi), Math.cos(Math.PI - s.phi)); stick(q, Math.max(-1, Math.min(1, e * 1.5 - s.pRate * 0.6)), Math.abs(e) < 0.6 ? -0.45 : 0); return Math.abs(e) < 0.1 && Math.abs(s.pRate) < 0.1; });
    const y0 = r.flyer.air.p.y; let nMean = 0, n = 0, push = -0.45;
    fly(r, 6, (q, dt) => { const s = q.flyer.air; const e = Math.atan2(Math.sin(Math.PI - s.phi), Math.cos(Math.PI - s.phi)); push = Math.max(-1, Math.min(0, push + (s.v.y * 0.06 + (s.p.y - y0) * 0.004) * -1 * dt * -1)); push = Math.max(-1, Math.min(0, push - (y0 - s.p.y) * 0.002 * dt - s.v.y * -0.0 )); stick(q, Math.max(-1, Math.min(1, e * 1.5 - s.pRate * 0.6)), Math.max(-1, -0.45 + s.v.y * 0.05 - (y0 - s.p.y) * 0.01)); nMean += s.n; n++; });
    const s = r.flyer.air;
    ok(`${name}, by hand: rolled onto her back and held there with the stick forward, she flies inverted (about minus one g) without losing more than 80 m in six seconds`, Math.abs(Math.abs(s.phi) - Math.PI) < 25 * DEG && nMean / n < -0.6 && y0 - s.p.y < 80 && !r.events.includes('mishap'), { bankDeg: Math.round(s.phi / DEG), g: r1(nMean / n), lostM: Math.round(y0 - s.p.y) });
  }

  // ---- by hand: full rudder with the wings held level is a steady sideslip about what the rudder is given for
  {
    const r = direct(id, 'realistic', { height: 800, fast: 2.2, throttle: 0.7 }); fly(r, 1);
    fly(r, 8, (q) => { const s = q.flyer.air; stick(q, Math.max(-1, Math.min(1, -s.phi * 3 - s.pRate * 0.8)), 0.05, 1); });
    const s = r.flyer.air;
    ok(`${name}, by hand: full right rudder with the wings held level: a steady sideslip of about ${Math.round(H.rudderBeta / DEG)} degrees, nose to the right of her path`, s.beta < -0.5 * H.rudderBeta && s.beta > -1.5 * H.rudderBeta && Math.abs(s.phi) < 12 * DEG, { slipDeg: r1(s.beta / DEG), bankDeg: r1(s.phi / DEG) });
  }

  // ---- a spin, and the Instructor's recovery from it (Realistic); in Arcade the same hands cannot spin her
  {
    const spin = (preset: 'realistic' | 'arcade'): { spun: boolean; yawMax: number; alphaMax: number; r: Rig } => {
      const r = direct(id, preset, { height: 2500, fast: 1.25, throttle: 0.2 }); fly(r, 0.5);
      let spun = false, yawMax = 0, alphaMax = 0;
      fly(r, 9, (q) => { const s = q.flyer.air; stick(q, 0, 1, 1); yawMax = Math.max(yawMax, Math.abs(s.rRate)); alphaMax = Math.max(alphaMax, s.alpha); if (s.stalled && Math.abs(s.rRate) > 0.7 && Math.abs(s.alpha) > 1.15 * A.alphaStall) spun = true; });
      return { spun, yawMax, alphaMax, r };
    };
    const real = spin('realistic'), arc = spin('arcade');
    // the Instructor is given her, spinning: Mouse Aim, guards on, the aim level on the heading she had
    const r = real.r; const h0 = r.flyer.air.p.y;
    r.flyer.cmd.source = 'mouseAim'; r.flyer.spinGuard = true; r.flyer.cmd.throttle = 0.8; aim(r, r.aimPsi, 0);
    let t = -1, said = false; const t0 = r.t;
    fly(r, 30, (q) => { const s = q.flyer.air; if (q.flyer.inst.limiter === 'spin') said = true; if (t < 0 && q.t - t0 > 1 && !q.flyer.inst.recovering && Math.abs(s.alpha) < 0.75 * A.alphaStall && Math.abs(s.rRate) < 0.35 && offAim(q) < 5 && Math.abs(s.phi) < 10 * DEG) t = q.t - t0; return t > 0; });
    ok(`${name} Realistic: stalled with the stick right back and full rudder she spins; given to the Instructor she is recovered and back on the aim`, real.spun && t > 0 && !r.events.includes('mishap'), { yawRateMax: r2(real.yawMax), alphaMaxShare: r2(real.alphaMax / A.alphaStall), recoveredInS: r1(t), heightLostM: Math.round(h0 - r.flyer.air.p.y), guardSpoke: said });
    ok(`${name} Arcade: the same hands cannot spin her (the wing does not let go)`, !arc.spun && !arc.r.events.includes('mishap'), { yawRateMax: r2(arc.yawMax), alphaMaxShare: r2(arc.alphaMax / A.alphaStall) });
  }

  // ---- an accelerated stall: the stick hauled right back at speed stalls her above her one-g stalling speed, under
  // load. How fast that can be done is the aircraft's own: the racers' elevators will do it at twice their stalling
  // speed; the M.33's runs out first there (she loops instead) and it takes a slower entry
  {
    let found = { from: 0, at: 0, n: 0 };
    for (const fast of [2, 1.7, 1.5, 1.35]) {
      const r = direct(id, 'realistic', { height: 1500, fast, throttle: 0.6 }); fly(r, 1);
      let at = 0, n = 0;
      fly(r, 4, (q) => { stick(q, 0, 1); const s = q.flyer.air; if (!at && s.stalled) { at = s.V; n = s.n; } return at > 0; });
      if (at > 0) { found = { from: fast, at, n }; break; }
    }
    ok(`${name} Realistic: the stick hauled right back at speed stalls her under load, well above her one-g stalling speed`, found.at > 1.2 * A.stall && found.n > 1.4, { enteredAtOverStall: found.from, stalledAtOverStall: r2(found.at / A.stall), g: r1(found.n) });
  }

  // ---- level acceleration: Arcade's help is felt where it is given
  {
    const run = (preset: 'realistic' | 'arcade'): number => {
      const r = rig(id, preset); airborne(r, { height: 500, fast: 1.5, throttle: 1 });
      const to = 0.85 * a.record.topKmh / 3.6; let t = -1;
      fly(r, 120, (q) => { const s = q.flyer.air; aim(q, q.aimPsi, Math.max(-0.2, Math.min(0.2, (500 - s.p.y) * 0.004 - s.v.y * 0.012))); if (q.flyer.rigid && s.V >= to) t = q.t; return t > 0; });
      return t;
    };
    const real = run('realistic'), arc = run('arcade');
    ok(`${name}: level, flat out, from 1.5 times her stalling speed to 85 per cent of her top speed: Arcade gets there sooner`, real > 0 && arc > 0 && arc < 0.9 * real, { realisticS: r1(real), arcadeS: r1(arc) });
  }

  // ---- the throttle: chopped, she slows; opened, the power comes in over a second or so and the propeller follows
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 600, fast: 2.4, throttle: 0.2 }); fly(r, 4);
    const p0 = r.sortie.s.power, rev0 = r.flyer.rev;
    r.flyer.cmd.throttle = 1; fly(r, 1.1); const p1 = r.sortie.s.power; fly(r, 4); const p5 = r.sortie.s.power, rev5 = r.flyer.rev, v5 = r.flyer.air.V;
    r.flyer.cmd.throttle = 0; fly(r, 6); const v11 = r.flyer.air.V;
    ok(`${name}: the throttle opened: about two thirds of the power is there after 1.1 s (04's engine) and the propeller speeds up; chopped, she slows`, (p1 - p0) / (1 - p0) > 0.5 && (p1 - p0) / (1 - p0) < 0.75 && p5 > 0.95 && rev5 > rev0 + 0.15 && v11 < v5 - 5, { powerAfter1s: r2(p1), revFrom: r2(rev0), revTo: r2(rev5), slowedMs: r1(v5 - v11) });
  }

  // ---- the engine stopped at height: she glides, and is put down on the water by the aim and the ground assistance
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 350, fast: 1.8, throttle: 0.6 }); fly(r, 2);
    r.sortie.s.engine = false; r.sortie.s.startT = 0; r.flyer.cmd.throttle = 0;
    aim(r, r.aimPsi, -6 * DEG);
    fly(r, 150, (q) => { if (q.sortie.s.engine) { q.sortie.s.engine = false; } return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
    ok(`${name}: engine stopped at 350 m: she glides down and alights (04's rule: not a crash)`, r.events.some((e) => e.startsWith('alighted')) && !r.events.includes('mishap') && r.sortie.s.power < 0.05, { arrival: r.events.filter((e) => e.startsWith('alighted')), power: r2(r.sortie.s.power) });
  }

  // ---- the research's other aim steps and turns (mouseaim.ts flies 5 degrees and 90): 2 and 10 degree steps, 45 and 135 degree turns
  {
    const step = (deg: number): { t: number; bank: number; left: number } => {
      const r = rig(id, 'realistic'); airborne(r); fly(r, 6);
      aim(r, r.aimPsi - deg * DEG, 0); let t = -1, bank = 0; const t0 = r.t;
      fly(r, 40, (q) => { bank = Math.max(bank, Math.abs(q.flyer.air.phi)); if (t < 0 && q.t - t0 > 0.3 && offAim(q) < Math.max(0.4, deg * 0.04) && Math.abs(q.flyer.air.phi) < 5 * DEG) t = q.t - t0; return t > 0 && q.t - t0 > t + 3; });
      return { t, bank: bank / DEG, left: offAim(r) };
    };
    const s2 = step(2), s10 = step(10), t45 = step(45), t135 = step(135);
    // (in the 45 degree turn she banks past ninety for a moment near the end: her nose has risen in the pull and the aim
    // is then below her lift, so she rolls her lift down onto it. That is the same rule as everything else, not a special case)
    ok(`${name}, Mouse Aim: a 2 and a 10 degree step and a 45 and a 135 degree turn each end with her nose on the aim and her wings level; a small step is a shallow bank, a turn a steep one, and a longer turn takes longer`,
      [s2, s10, t45, t135].every((x) => x.t > 0 && x.left < 1) && s2.bank < s10.bank && s10.bank < t45.bank && s2.bank < 15 && t135.bank > 60 && t135.t > t45.t,
      { '2': { s: r1(s2.t), bankDeg: r1(s2.bank) }, '10': { s: r1(s10.t), bankDeg: r1(s10.bank) }, '45': { s: r1(t45.t), bankDeg: r1(t45.bank) }, '135': { s: r1(t135.t), bankDeg: r1(t135.bank) } });
  }

  // ---- Mouse Aim from her back: she rolls the right way up onto the aim
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 1200, fast: 2.4, throttle: 0.8 });
    r.sortie.s.phi = 179 * DEG; fly(r, 12);
    ok(`${name}, Mouse Aim, starting on her back with the aim level ahead: she rolls upright and holds the aim`, Math.abs(r.flyer.air.phi) < 4 * DEG && offAim(r) < 2 && !r.events.includes('mishap'), { endBankDeg: r1(r.flyer.air.phi / DEG), offDeg: r1(offAim(r)), heightLostM: Math.round(1200 - r.flyer.air.p.y) });
  }

  // ---- the stick and rudder keys over the Instructor, in flight
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 900, fast: 2.4, throttle: 0.7 }); fly(r, 5);
    r.flyer.cmd.manual.pitch = 1; let up = 0; fly(r, 1.2, (q) => { up = Math.max(up, q.flyer.air.theta); }); r.flyer.cmd.manual.pitch = null; fly(r, 8);
    const backP = offAim(r);
    r.flyer.cmd.manual.yaw = 1; let slip = 0; fly(r, 2, (q) => { slip = Math.min(slip, q.flyer.air.beta); }); r.flyer.cmd.manual.yaw = null; fly(r, 8);
    ok(`${name}, Mouse Aim: the stick-back key lifts her nose off the aim and she comes back to it; the right-rudder key skids her and she comes back`, up > 8 * DEG && backP < 2 && slip < -3 * DEG && offAim(r) < 2 && Math.abs(r.flyer.air.beta) < 1 * DEG, { noseRoseDeg: r1(up / DEG), slipDeg: r1(slip / DEG), endOffDeg: r1(offAim(r)) });
  }

  // ---- low down the bank is limited (a wingtip is half a span away), and she still turns
  {
    const r = rig(id, 'realistic'); airborne(r, { height: 6, fast: 1.7, throttle: 0.5 }); fly(r, 2);
    const psi0 = r.flyer.air.psi; let bank = 0, low = 1e9, high = 0;
    // (the aim is kept just on the horizon so that she stays down there: higher up the limit is lifted, as it should be)
    fly(r, 10, (q) => { const h = q.sortie.height; aim(q, psi0 - 90 * DEG, Math.max(-0.03, Math.min(0.03, (6 - h) * 0.01 - q.flyer.air.v.y * 0.02))); if (q.sortie.s.mode === 'air' && q.flyer.rigid) { bank = Math.max(bank, Math.abs(q.flyer.air.phi)); low = Math.min(low, h); high = Math.max(high, h); } });
    const turned = Math.atan2(Math.sin(psi0 - r.flyer.air.psi), Math.cos(psi0 - r.flyer.air.psi)) / DEG;
    ok(`${name}, Mouse Aim, six metres up and kept there: asked to turn hard she banks no more than about 20 degrees, still turns, and does not touch`, bank < 24 * DEG && bank > 5 * DEG && turned > 8 && !r.events.includes('mishap') && low > 1.5 && high < 14, { bankMaxDeg: r1(bank / DEG), turnedDeg: Math.round(turned), lowestM: r1(low), highestM: r1(high) });
  }

  // ---- off the water in a crosswind
  {
    const r = rig(id, 'realistic', { wind: { x: 7, z: 0 } }); r.flyer.cmd.throttle = 1; aim(r, 0, 8 * DEG);
    let t = -1, swing = 0;
    fly(r, 120, (q) => { const s = q.sortie.s; if (s.mode === 'water') swing = Math.max(swing, Math.abs(s.chi)); if (s.mode === 'air' && t < 0) t = q.t; return t >= 0 && q.t > t + 10; });
    ok(`${name}, Mouse Aim: off the water with 7 m/s of wind across her run, held straight, and climbing away`, t > 0 && swing < 8 * DEG && r.sortie.s.y > 10 && !r.events.includes('mishap'), { unstickS: r1(t), swingDeg: r1(swing / DEG), heightAfter10s: Math.round(r.sortie.s.y) });
  }
}

// ---- torque: felt in Realistic where the aircraft has it, met by the Instructor, absent in Arcade
{
  const lean = (id: string, preset: 'realistic' | 'arcade', mouse = false): number => {
    const r = rig(id, preset, { source: mouse ? 'mouseAim' : 'direct' }); airborne(r, { height: 800, fast: 1.15, throttle: 1 }); r.sortie.s.power = 1;
    if (!mouse) { r.flyer.cmd.guard = false; r.flyer.spinGuard = false; }
    let bank = 0; fly(r, 3, (q) => { if (!mouse) stick(q, 0, 0); bank = Math.min(bank, q.flyer.air.phi); });
    return bank / DEG;
  };
  const s6b = lean('s6b', 'realistic'), mc72 = lean('mc72', 'realistic'), arc = lean('s6b', 'arcade'), met = lean('s6b', 'realistic', true);
  ok('torque: slow and at full power the S.6B rolls left if nothing holds her (Realistic); the contra-rotating M.C.72 does not; in Arcade neither does; under Mouse Aim the Instructor holds her', s6b < -6 && mc72 > -2 && arc > -2 && met > -2, { s6bDeg: r1(s6b), mc72Deg: r1(mc72), s6bArcadeDeg: r1(arc), s6bMouseAimDeg: r1(met) });
}

// ---- the step: the same eight seconds of stick at 60, 120 and 240 steps a second end in the same place
{
  const run = (hz: number): { x: number; y: number; z: number; v: number } => {
    const a = AIRFRAMES.s6b, H = HANDLING.s6b, s = airState();
    airFromPath(s, { x: 0, y: 1000, z: 0, v: 2.4 * aero(a).stall, chi: 0, gamma: 0, phi: 0, alpha: 0.05 }, { x: 0, z: 0 });
    const u = { aileron: 0, elevator: 0, rudder: 0 }, h = 1 / hz;
    for (let i = 0; i < 8 * hz; i++) { const t = i * h; u.aileron = t > 1 && t < 2 ? 0.6 : t > 4 && t < 5 ? -0.6 : 0; u.elevator = t > 2 && t < 4 ? 0.35 : 0.02; u.rudder = t > 5 && t < 6 ? 0.5 : 0; airStep(a, H, TUNE_PLAIN, s, u, 0.7, { wind: { x: 0, z: 0 } }, h); }
    return { x: s.p.x, y: s.p.y, z: s.p.z, v: s.V };
  };
  const a60 = run(60), a120 = run(120), a240 = run(240), again = run(120);
  const gap = (p: typeof a60, q: typeof a60): number => Math.hypot(p.x - q.x, p.y - q.y, p.z - q.z);
  ok('eight seconds of the same stick (a bank, a pull, the other bank, a boot of rudder) at 60, 120 and 240 steps a second: the game\'s 120 is within 8 m and half a per cent of speed of 240 after 900 m flown, and the same run is the same to the last digit', gap(a120, a240) < 8 && Math.abs(a120.v / a240.v - 1) < 0.005 && gap(a60, a240) < 30 && JSON.stringify(again) === JSON.stringify(a120), { m120v240: r1(gap(a120, a240)), m60v240: r1(gap(a60, a240)), speed120v240: r2((a120.v / a240.v - 1) * 100) + ' %' });
}

done();
