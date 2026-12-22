// Mouse Aim and the Virtual Instructor, flown (18 Flight).
//   npx tsx test/arcade/flight/mouseaim.ts
// The experiments are the ones the research asks for (DR-WT-02, "Required experiments"): small aim
// steps, large turns, a reversal, the keys over the Instructor, inverted flight, the approach to
// the stall, the ground assistance, a take-off from the water and an alighting. What is measured is
// this game's own behaviour: no War Thunder figure exists to compare against (none was measured).
import { ok, done } from '../_t';
import { rig, aim, fly, airborne, offAim, DEG, type Rig } from './_fly';
import { aero } from '../../../src/arcade/craft/seaplane/FlightPhysics';

const PLANES = ['m33', 's6b', 'mc72'];
const r1 = (x: number): number => Math.round(x * 10) / 10;

for (const id of PLANES) {
  const name = id.toUpperCase();

  // ---- off the water by Mouse Aim: throttle open, the aim a little above the horizon, nothing else
  {
    const r = rig(id);
    r.flyer.cmd.throttle = 1;
    aim(r, 0, 8 * DEG);
    let unstickT = -1, swing = 0;
    fly(r, 120, (q) => { swing = Math.max(swing, Math.abs(q.sortie.s.chi)); if (q.sortie.s.mode === 'air' && unstickT < 0) unstickT = q.t; return unstickT >= 0 && q.t > unstickT + 12; });
    const s = r.sortie.s;
    ok(`${name}: lifts off the water under Mouse Aim and climbs away (the take-off run held straight by the Instructor)`, unstickT > 0 && s.mode === 'air' && s.y > 15 && swing < 6 * DEG && !r.events.includes('mishap'),
      { unstickS: r1(unstickT), heightAfter12s: Math.round(s.y), kmh: Math.round(s.airspeed * 3.6), swingDeg: r1(swing / DEG), rigid: r.flyer.rigid });
  }

  // ---- off the water by direct controls: the keys are the stick; with the guard on her swing is met, with it off it is the pilot's
  {
    const run = (guard: boolean): { air: boolean; swing: number; t: number } => {
      const r = rig(id, 'realistic', { source: 'direct' });
      r.flyer.cmd.throttle = 1; r.flyer.cmd.guard = guard;
      const stall = aero(r.sortie.a).stall; let swing = 0, t = -1;
      fly(r, 90, (q) => { const s = q.sortie.s; if (s.mode === 'water') swing = Math.max(swing, Math.abs(s.chi)); q.flyer.cmd.stick.pitch = s.airspeed > 1.12 * stall ? 0.8 : 0.15; if (s.mode === 'air' && t < 0) t = q.t; return t >= 0 && q.t > t + 6; });
      return { air: r.sortie.s.mode === 'air' && r.sortie.s.y > 8, swing: swing / DEG, t };
    };
    const guarded = run(true), bare = run(false);
    ok(`${name}: direct controls, guard on: off the water with the stick alone (her swing met); guard off, the swing is hers to hold${id === 's6b' ? ', and the S.6B left alone swings right round' : ''}`,
      guarded.air && guarded.swing < 6 && (id === 's6b' ? bare.swing > 25 : bare.swing >= guarded.swing), { guarded: { unstickS: r1(guarded.t), swingDeg: r1(guarded.swing) }, unguarded: { airborne: bare.air, swingDeg: r1(bare.swing) } });
  }

  for (const preset of ['realistic', 'arcade'] as const) {
    const tag = `${name} ${preset}`;
    const A = aero(rig(id).sortie.a);

    // ---- settles in level flight on the aim, wings level
    const level = (): Rig => { const r = rig(id, preset); airborne(r); fly(r, 6); return r; };
    {
      const r = level(), a = r.flyer.air;
      ok(`${tag}: holds the aim wings level (nose on it, no bank, no sideslip)`, offAim(r) < 1.5 && Math.abs(a.phi) < 2 * DEG && Math.abs(a.beta) < 1 * DEG && Math.abs(a.n - 1) < 0.08,
        { offDeg: r1(offAim(r)), bankDeg: r1(a.phi / DEG), slipDeg: r1(a.beta / DEG), g: r1(a.n), kmh: Math.round(a.V * 3.6) });
    }

    // ---- a small step of the aim: answered mostly without rolling far, and without hunting
    {
      const r = level();
      aim(r, r.aimPsi - 5 * DEG, 0); // five degrees to the right (a turn to the right DEcreases ψ)
      let bankMax = 0, t90 = -1, over = 0; const t0 = r.t;
      fly(r, 6, (q) => { bankMax = Math.max(bankMax, Math.abs(q.flyer.air.phi)); const e = offAim(q); if (t90 < 0 && q.t - t0 > 0.2 && e < 0.5) t90 = q.t - t0; });
      fly(r, 0.1, (q) => { over = offAim(q); });
      ok(`${tag}: a 5 degree step of the aim is followed with a shallow bank and settles`, t90 > 0 && t90 < 4 && bankMax < 45 * DEG && over < 0.6,
        { secondsTo90pc: r1(t90), bankMaxDeg: r1(bankMax / DEG), leftOverDeg: r1(over) });
    }

    // ---- a ninety degree turn: rolls in, pulls, the nose lags the aim, rolls out level on it
    {
      const r = level();
      const psi0 = r.aimPsi;
      aim(r, psi0 - 90 * DEG, 0);
      let bankMax = 0, gMax = 0, lagAt1s = 0, tOn = -1, minH = 1e9, aMax = 0; const t0 = r.t;
      fly(r, 25, (q) => {
        const a = q.flyer.air;
        bankMax = Math.max(bankMax, a.phi); gMax = Math.max(gMax, a.n); minH = Math.min(minH, a.p.y); aMax = Math.max(aMax, a.alpha);
        if (Math.abs(q.t - t0 - 1) < 0.01) lagAt1s = offAim(q);
        if (tOn < 0 && offAim(q) < 2 && q.t - t0 > 1) tOn = q.t - t0;
      });
      const a = r.flyer.air;
      ok(`${tag}: a 90 degree turn to the right: banks right, pulls, the nose lags the aim, and she rolls out level on it`,
        bankMax > 40 * DEG && gMax > 1.8 && lagAt1s > 40 && tOn > 0 && offAim(r) < 1.5 && Math.abs(a.phi) < 3 * DEG && aMax <= A.alphaStall * 1.02 && minH > 450,
        { bankMaxDeg: Math.round(bankMax / DEG), gMax: r1(gMax), offAimAfter1sDeg: Math.round(lagAt1s), secondsToAim: r1(tOn), endBankDeg: r1(a.phi / DEG), endOffDeg: r1(offAim(r)), heightLostM: Math.round(600 - minH), alphaMaxShare: r1(aMax / A.alphaStall) });
    }

    // ---- a reversal out of a steady turn: the ailerons reverse first, she unloads as she rolls through
    {
      const r = level();
      const psi0 = r.aimPsi;
      // hold the aim 60 degrees to the right of the nose for a while (a steady turn), then put it 120 degrees to the left
      fly(r, 5, (q) => { aim(q, q.flyer.air.psi - 60 * DEG, 0); });
      const before = r.flyer.air.phi;
      let nMin = 9, tRev = -1; const t0 = r.t, psiNow = r.flyer.air.psi;
      aim(r, psiNow + 120 * DEG, 0);
      fly(r, 4, (q) => { const a = q.flyer.air; if (tRev < 0 && q.flyer.surfaces.aileron < -0.3) tRev = q.t - t0; if (a.phi < 20 * DEG && a.phi > -20 * DEG) nMin = Math.min(nMin, a.n); });
      const mid = r.flyer.air.phi;
      fly(r, 25);
      ok(`${tag}: a reversal: the ailerons go over at once, she unloads through wings-level, banks the other way and arrives`,
        before > 30 * DEG && tRev >= 0 && tRev < 0.35 && mid < -25 * DEG && offAim(r) < 2 && Math.abs(r.flyer.air.phi) < 4 * DEG,
        { bankBeforeDeg: Math.round(before / DEG), aileronReversedAfterS: r1(tRev), bankAfter4sDeg: Math.round(mid / DEG), gThroughLevel: r1(nMin), endOffDeg: r1(offAim(r)) });
      void psi0;
    }

    // ---- downward: a little is pushed for; a lot is rolled over and pulled for
    {
      const r = level();
      aim(r, r.aimPsi, -6 * DEG);
      let bankMax = 0, nMin = 9;
      fly(r, 5, (q) => { bankMax = Math.max(bankMax, Math.abs(q.flyer.air.phi)); nMin = Math.min(nMin, q.flyer.air.n); });
      const small = { bankMaxDeg: r1(bankMax / DEG), gMin: r1(nMin), offDeg: r1(offAim(r)) };
      const r2 = rig(id, preset); airborne(r2, { height: 3000 }); fly(r2, 6);
      aim(r2, r2.aimPsi, -70 * DEG);
      let bank2 = 0, t70 = -1; const t0 = r2.t;
      fly(r2, 8, (q) => { bank2 = Math.max(bank2, Math.abs(q.flyer.air.phi)); if (t70 < 0 && q.t - t0 > 0.3 && offAim(q) < 5) t70 = q.t - t0; });
      ok(`${tag}: 6 degrees down is a push with the wings level; 70 degrees down is a roll onto her back and a pull`,
        small.bankMaxDeg < 12 && small.gMin < 0.9 && small.offDeg < 1.5 && bank2 > 120 * DEG && t70 > 0,
        { small, steep: { bankMaxDeg: Math.round(bank2 / DEG), secondsToAim: r1(t70) } });
    }

    // ---- over the top: the aim carried up and round, as a mouse dragged up does it
    {
      const r = level();
      airborne(r, { fast: 3, throttle: 1 });
      fly(r, 3);
      let top = 0, inverted = false, minV = 1e9; const psi0 = r.aimPsi;
      // the aim goes round the vertical circle at 30 degrees a second: up, over, down the back, level again
      let ang = 0;
      fly(r, 14, (q, dt) => {
        ang = Math.min(ang + 30 * DEG * dt, 360 * DEG);
        const el = ang <= 90 * DEG ? ang : ang <= 270 * DEG ? 180 * DEG - ang : ang - 360 * DEG;
        aim(q, ang > 90 * DEG && ang < 270 * DEG ? psi0 + Math.PI : psi0, el);
        const a = q.flyer.air;
        top = Math.max(top, a.p.y); minV = Math.min(minV, a.V);
        if (Math.abs(a.phi) > 150 * DEG && Math.abs(a.theta) < 30 * DEG) inverted = true;
      });
      fly(r, 6);
      const a = r.flyer.air;
      ok(`${tag}: follows the aim over the top of a loop and comes out the right way up`, inverted && top > 700 && offAim(r) < 3 && Math.abs(a.phi) < 5 * DEG && !r.events.includes('mishap'),
        { topM: Math.round(top), slowestKmh: Math.round(minV * 3.6), inverted, endBankDeg: r1(a.phi / DEG), endOffDeg: r1(offAim(r)) });
    }

    // ---- the keys over the Instructor: a held roll key is the player's; let go and she comes back to the aim
    {
      const r = level();
      r.flyer.cmd.manual.roll = 1;
      let bank = 0, pitchHeld = true;
      fly(r, 2.5, (q) => { bank = Math.max(bank, Math.abs(q.flyer.air.phi)); if (q.flyer.inst.mPitch > 0) pitchHeld = false; });
      r.flyer.cmd.manual.roll = null;
      fly(r, 0.3);
      const handed = r.flyer.inst.mRoll;
      fly(r, 10);
      ok(`${tag}: a held roll key rolls her against the Instructor (pitch stays the Instructor's); released, she returns to the aim`,
        bank > 100 * DEG && pitchHeld && handed === 0 && offAim(r) < 2 && Math.abs(r.flyer.air.phi) < 4 * DEG,
        { bankReachedDeg: Math.round(bank / DEG), endOffDeg: r1(offAim(r)), endBankDeg: r1(r.flyer.air.phi / DEG) });
    }

    // ---- the approach to the stall: throttle closed, the aim held high. The wing is kept short of its stalling angle
    {
      const r = level();
      r.flyer.cmd.throttle = 0;
      aim(r, r.aimPsi, 25 * DEG);
      let aMax = 0, spun = false, vMin = 1e9;
      fly(r, 30, (q) => { const a = q.flyer.air; aMax = Math.max(aMax, a.alpha); vMin = Math.min(vMin, a.V); if (Math.abs(a.rRate) > 1.2) spun = true; });
      ok(`${tag}: throttle closed and the aim held high: she is held just short of the stall and does not spin`, aMax < A.alphaStall * 1.06 && !spun && vMin > 0.7 * A.stall,
        { alphaMaxShare: r1(aMax / A.alphaStall), slowestOverStall: r1(vMin / A.stall), limiter: r.flyer.inst.limiter });
    }

    // ---- the sea. Until 2026-12-22 a dive at the water was pulled out of whatever the ring said, and this test held
    // that. Lekan flew it and asked for the water itself ("do not keep it artificially suspended"): over OPEN water a ring
    // left pointing into the sea takes her into it, assistance on or off. What is kept is the safety that is real: raised
    // in time she is pulled out; and over water that is not clear (shallows, a shore, something solid ahead: the page says),
    // or with the open-water rule left out (?flyWithout=skim), she is pulled out whatever the ring says, as she always was.
    {
      const dive = (o: { assist?: boolean; clear?: number; raiseAt?: number; rule?: boolean } = {}): { lowestM: number; mishap: boolean } => {
        const r = rig(id, preset); airborne(r, { height: 400 }); r.flyer.groundAssist = o.assist ?? true; r.flyer.clear = o.clear ?? 1; r.flyer.skimOn = o.rule ?? true;
        fly(r, 3);
        aim(r, r.aimPsi, -35 * DEG);
        let minH = 1e9;
        fly(r, 14, (q) => { if (o.raiseAt && q.sortie.height < o.raiseAt) aim(r, r.aimPsi, 3 * DEG); if (q.sortie.s.mode === 'air') minH = Math.min(minH, q.sortie.height); return q.events.includes('mishap'); });
        return { lowestM: r1(minH), mishap: r.events.includes('mishap') };
      };
      const held = dive(), off = dive({ assist: false }), raised = dive({ raiseAt: 200 }), shore = dive({ clear: 0 }), was = dive({ rule: false });
      ok(`${tag}: a dive at the open sea with the ring left 35 degrees down takes her into it, with the ground assistance or without`, held.mishap && off.mishap, { assisted: held, unassisted: off });
      ok(`${tag}: the ring raised again at 200 m she is pulled out of the same dive; and over water that is not clear, or with the open-water rule out, she is pulled out whatever the ring says, as she always was`,
        !raised.mishap && raised.lowestM > 1.2 && !shore.mishap && shore.lowestM > 1.2 && !was.mishap && was.lowestM > 1.2, { ringRaised: raised, notClear: shore, ruleOut: was });
    }

    // ---- an alighting: throttle closed, the aim a little below the horizon, onto the water by 04's own rule
    {
      const r = rig(id, preset); airborne(r, { height: 40, fast: 1.5, throttle: 0 });
      aim(r, r.aimPsi, -4 * DEG);
      fly(r, 60, (q) => q.sortie.s.mode === 'water' || q.events.includes('mishap'));
      const down = r.events.find((e) => e.startsWith('alighted'));
      ok(`${tag}: throttle closed and the aim just under the horizon: she comes down onto the water (04's touchdown rule decides it)`, !!down && down === 'alighted' && !r.events.includes('mishap') && r.sortie.s.mode === 'water' && !r.flyer.rigid,
        { arrival: down ?? 'none', events: r.events.filter((e) => e !== 'throttle').slice(-3), kmh: Math.round(r.sortie.s.v * 3.6) });
    }

    // ---- an alighting however the ring is left. Throttle closed at 300 m and twice her stalling speed, the ring 8 and 4
    // degrees under the horizon, on it, and 10 and 25 degrees above it; and one in a wind.
    // (Found in the browser flights of 2026-12-09: with the ring left above the horizon and the throttle closed she was
    // held at the edge of her stall, came down at four to six metres a second with nothing to flare with, and 04 called
    // every arrival hard. The steeper approaches arrived hard too, out of a pitching hold-off.) The ground assistance
    // keeps approach speed in hand, flares, and lets her down: none of these may be an arrival 04 calls hard.
    {
      const rows: Record<string, unknown> = {};
      let all = true, worst = 0;
      const cases: { name: string; elev: number; throttle?: number; wind?: { x: number; z: number } }[] = [
        { name: '8 under', elev: -8 }, { name: '4 under', elev: -4 }, { name: 'on the horizon', elev: 0 }, { name: '10 above', elev: 10 }, { name: '25 above', elev: 25 },
        { name: '4 under, wind 7 m/s across and behind', elev: -4, wind: { x: 5, z: -5 } },
      ];
      for (const c of cases) {
        const r = rig(id, preset, { wind: c.wind }); airborne(r, { height: 300, fast: 2, throttle: c.throttle ?? 0 });
        aim(r, r.aimPsi, c.elev * DEG);
        let sink = 0, v = 0;
        fly(r, 500, (q) => { const s = q.sortie.s; if (s.mode === 'air') { sink = -s.vs; v = s.v; } return s.mode === 'water' || q.events.includes('mishap'); });
        const clean = r.events.includes('alighted') && !r.events.includes('alighted-hard') && !r.events.includes('mishap') && r.flyer.damage.airframe === 0;
        all &&= clean; worst = Math.max(worst, sink);
        rows[c.name] = `${clean ? 'clean' : r.events.filter((e) => e !== 'throttle').slice(-2).join('/')}, sink ${r1(sink)} m/s at ${r1(v / A.stall)} of her stalling speed`;
      }
      ok(`${tag}: throttle closed and the ring left anywhere from 8 degrees under the horizon to 25 above it (and in a wind): every arrival is one 04 does not call hard, at under 2 m/s`, all && worst < 2, rows);
      // with power on and too fast to alight. As it was until 2026-12-20 (and still, with the skim left out): she is held a few
      // metres off the water (04's rule for its own aid). Now: she is let down onto it and skims, flying on (skim.ts; its own
      // tests are test/arcade/flight/skim.ts). Either way: throttle closed, she slows and is let down to an alighting
      for (const skim of [false, true]) {
        const r = rig(id, preset); r.flyer.skimOn = skim; airborne(r, { height: 120, fast: 2, throttle: 0.3 });
        aim(r, r.aimPsi, -3 * DEG);
        let low = 9e9, wet = false;
        fly(r, 90, (q) => { if (q.t > 60) { low = Math.min(low, q.sortie.height); if (q.flyer.skim.wet) wet = true; } return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
        const flying = r.sortie.s.mode === 'air' && r.sortie.s.v > 1.5 * A.stall && r.events.filter((e) => e !== 'throttle').length === 0;
        const asAsked = skim ? flying && wet && low < 0.2 : flying && !wet && low > 2 && low < 7;
        r.flyer.cmd.throttle = 0;
        let sink = 0;
        fly(r, 160, (q) => { const s = q.sortie.s; if (s.mode === 'air') sink = -s.vs; return s.mode === 'water' || q.events.includes('mishap'); });
        ok(`${tag}: three tenths power and the ring just under the horizon, too fast to alight${skim ? ': she is let down onto the water and skims it, flying on' : ', as it was: she is held a few metres off the water'}; throttle closed, she slows and is let down, an alighting 04 does not call hard`,
          asAsked && r.events.includes('alighted') && !r.events.includes('alighted-hard') && !r.events.includes('mishap') && sink < 2, { lowestM: r1(low), wet, sink: r1(sink), events: r.events.filter((e) => e !== 'throttle').slice(-2) });
      }
      // and it is the assistance that does it: without it, the ring left above the horizon is a hard arrival or worse
      const r = rig(id, preset); r.flyer.groundAssist = false; airborne(r, { height: 300, fast: 2, throttle: 0 });
      aim(r, r.aimPsi, 10 * DEG);
      fly(r, 500, (q) => q.sortie.s.mode === 'water' || q.events.includes('mishap'));
      ok(`${tag}: with the ground assistance off, the same closed throttle and the ring 10 degrees up ends hard or worse (as it would in any aircraft)`, r.events.includes('alighted-hard') || r.events.includes('mishap'), { events: r.events.filter((e) => e !== 'throttle').slice(-2) });
    }
  }
}

done();
