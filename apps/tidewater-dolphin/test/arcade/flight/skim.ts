// A skim (src/arcade/flight/skim.ts, 2026-12-20), without a screen.
//   npx tsx test/arcade/flight/skim.ts
// Lekan asked to carry speed low over the bay, ease the nose down a fraction, brush the water with the hull and pull
// away; to touch crests with dry gaps between; and to fly just above them without disturbing the water. Until then
// any meeting with the sea was 04's arrival: a hard one above 1.7 times her stalling speed (she kept 55 % of her
// speed), a crash above 2.4, and under Mouse Aim she was held 3.5 m off the water while she was too fast to alight.
// Each thing is flown both ways where there is a "before" (`skimOn` false is the flight layer of the day before), so
// that what it replaced stays on the record; and what must NOT have changed is compared to the last digit.
import { ok, done } from '../_t';
import { rig, airborne, aim, fly, DEG, type Rig } from './_fly';
import { aero, flightState, flightStep, AIRFRAMES, ALIGHT_MAX, type FlightEnv } from '../../../src/arcade/craft/seaplane/FlightPhysics';
import { Skim, SKIM, HULLS, FlatSea, SeaPatch, type Sea, type SeaPoint } from '../../../src/arcade/flight/skim';
import { airState } from '../../../src/arcade/flight/model6';
import { NOSE_DATUM } from '../../../src/arcade/flight/instructor';
import { qFromHPB } from '../../../src/arcade/flight/vec';
import type { PresetId } from '../../../src/arcade/flight/modes';

const r1 = (x: number, d = 1): number => Math.round(x * 10 ** d) / 10 ** d;
const NAME: Record<string, string> = { m33: 'M.33', s6b: 'S.6B', mc72: 'M.C.72' };
const DRAFT: Record<string, number> = { m33: 0.45, s6b: 0.5, mc72: 0.52 };

// ------------------------------------------------------------------ the contact itself (no flight)

/** her rigid body set down at a speed, a fuselage pitch and a bank, with her deepest keel point `over` metres above a level sea at nought */
const posed = (id: string, kmh: number, pitchDeg: number, bankDeg: number, over: number, vy = 0) => {
  const s = airState(), K = new Skim(id);
  qFromHPB(s.q, 0, pitchDeg * DEG + NOSE_DATUM, bankDeg * DEG);
  s.theta = pitchDeg * DEG + NOSE_DATUM; s.phi = bankDeg * DEG; s.v.z = kmh / 3.6; s.v.y = vy; s.V = kmh / 3.6;
  // find her reference height that puts her lowest point at `over`
  const sea = new FlatSea();
  s.p.y = 10; K.step(AIRFRAMES[id], s, sea, 1 / 120);
  s.p.y = 10 - K.clearance + over;
  // (four steps where she stands: "deep" is said of four steps running, not of one)
  const K2 = new Skim(id); for (let i = 0; i < 4; i++) K2.step(AIRFRAMES[id], s, sea, 1 / 120);
  return { s, K: K2 };
};

for (const id of ['m33', 's6b', 'mc72']) {
  const W = aero(AIRFRAMES[id]).W;
  {
    const dry = posed(id, 200, 2, 0, 0.05), wet = posed(id, 200, 2, 0, -0.06);
    ok(`${NAME[id]}: five centimetres over the water nothing touches and nothing pushes; six under, the water pushes up and drags back, a small share of her weight`,
      !dry.K.wet && dry.K.f.y === 0 && dry.K.f.z === 0 && Math.abs(dry.K.clearance - 0.05) < 1e-6 && wet.K.wet && wet.K.f.y > 0 && wet.K.f.z < 0 && wet.K.load > 0.02 && wet.K.load < 0.5 && -wet.K.f.z < 0.3 * wet.K.f.y && wet.K.unsafe === '',
      { dry: { clearance: r1(dry.K.clearance, 3), push: dry.K.f.y }, wet: { clearance: r1(wet.K.clearance, 3), weights: r1(wet.K.load, 3), dragOverPush: r1(-wet.K.f.z / wet.K.f.y, 2) } });
  }
  {
    // the water never pulls: going up fast with a point still under, the push is nought, not negative
    const up = posed(id, 200, 2, 0, -0.03, 3);
    ok(`${NAME[id]}: leaving the water fast the push falls to nothing and never pulls her down`, up.K.f.y >= 0 && up.K.f.y < 0.02 * W, { pushWeights: r1(up.K.f.y / W, 4) });
  }
  {
    // her attitude decides what touches: nose up, the step; nose down, the forebody; banked, one side only
    const which = (pitch: number, bank: number): string => {
      const { K } = posed(id, 200, pitch, bank, -0.02); return K.trails.map((t, i) => (t.on ? HULLS[id].names[i] : '')).filter(Boolean).join('+');
    };
    const nose = (pitch: number): number => { const { s, K } = posed(id, 200, pitch, 0, -0.02); return (K.trails[0].x1 * 0 + K.trails[0].z1) - s.p.z; };
    const up = nose(3), down = nose(-2), banked = which(2, id === 'm33' ? 11 : 5), level = which(2, 0);
    ok(`${NAME[id]}: three degrees nose-up it is her step that touches, two nose-down her forebody; level, ${id === 'm33' ? 'her hull alone' : 'both floats'}; banked ${id === 'm33' ? 'eleven' : 'five'} degrees, ${id === 'm33' ? 'a wing-tip float' : 'one float alone'}`,
      up < 1.2 && down > 1.5 && (id === 'm33' ? level === 'hull' && banked.includes('tip float') : level === 'port float+starboard float' && (banked === 'port float' || banked === 'starboard float')),
      { touchesAtZ: { noseUp3: r1(up), noseDown2: r1(down) }, level, banked });
  }
  {
    const steep = posed(id, 200, 2, 0, -0.03, -2.8), kind = posed(id, 200, 2, 0, -0.03, -1), nose = posed(id, 200, -4, 0, -0.03), bank = posed(id, 200, 2, 13, -0.03), deep = posed(id, 200, 2, 0, -(DRAFT[id] + 0.05));
    ok(`${NAME[id]}: sinking a metre a second is a skim; sinking 2.8, the fuselage four degrees nose-down, banked thirteen degrees, or under by more than her draught is not`,
      kind.K.unsafe === '' && steep.K.unsafe === 'steep' && nose.K.unsafe === 'nose' && bank.K.unsafe === 'bank' && deep.K.unsafe === 'deep', { kind: kind.K.unsafe, steep: steep.K.unsafe, nose: nose.K.unsafe, bank: bank.K.unsafe, deep: deep.K.unsafe });
  }
  {
    // ...and those limits are 04's own for an arrival it calls hard (its step, either side of each)
    const a = AIRFRAMES[id], A = aero(a), env: FlightEnv = { wind: { x: 0, z: 0 }, waterH: 0, groundH: -50, floatDrop: DRAFT[id] };
    const arrive = (sink: number, bankDeg: number, pitchDeg: number): string => {
      const s = flightState(0, 0, 0, 0.001); s.mode = 'air'; s.v = 1.3 * A.stall; s.gamma = -Math.asin(sink / s.v); s.phi = bankDeg * DEG; s.alpha = pitchDeg * DEG - s.gamma; s.engine = true;
      flightStep(a, s, { pitch: 0, roll: bankDeg * DEG / (75 * DEG), yaw: 0, throttle: 0, turnG: 1.6 }, env, 1 / 120);
      return s.events.find((e) => e.startsWith('touchdown') || e.startsWith('crash')) ?? 'none';
    };
    const rows = { sink: [arrive(SKIM.sinkHard - 0.15, 0, 3), arrive(SKIM.sinkHard + 0.15, 0, 3)], bank: [arrive(1, SKIM.bankHard / DEG - 0.7, 3), arrive(1, SKIM.bankHard / DEG + 0.7, 3)], nose: [arrive(1, 0, SKIM.noseHard / DEG + 0.4), arrive(1, 0, SKIM.noseHard / DEG - 0.4)] };
    ok(`${NAME[id]}: 04's step calls an arrival hard just past each of the same limits and not just inside it (2.6 m/s of sink, 12 degrees of bank, 1.5 degrees nose-down)`,
      Object.values(rows).every(([inside, past]) => inside === 'touchdown' && past === 'touchdown-hard'), rows);
  }
}

// ------------------------------------------------------------------ the sea near her, from late and sparse readings
{
  // a chop of 0.25 m with waves 9 and 23 m long, read as the page reads it: six points a frame along her track, each
  // answer two frames late, at 280 km/h. What the patch then says the sea is under her keel, against what it is.
  const wave = (x: number, z: number, t: number): SeaPoint => {
    const a = 0.16 * Math.sin((2 * Math.PI * (z - 3.7 * t)) / 9) + 0.09 * Math.sin((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23);
    const dz = 0.16 * ((2 * Math.PI) / 9) * Math.cos((2 * Math.PI * (z - 3.7 * t)) / 9) + 0.09 * ((2 * Math.PI * 0.8) / 23) * Math.cos((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23);
    const dx = 0.09 * ((2 * Math.PI * 0.6) / 23) * Math.cos((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23);
    return { h: a, sx: dx, sz: dz };
  };
  const errs = (hz: number, V: number): { rms: number; worst: number; readings: number } => {
    const patch = new SeaPatch(96), dt = 1 / hz, late = 2, out: SeaPoint = { h: 0, sx: 0, sz: 0 };
    const pending: { due: number; pts: { x: number; z: number; t: number }[] }[] = [];
    let z = 0, sum = 0, n = 0, worst = 0, flip = 0, used = 0;
    for (let f = 0; f < 6 * hz; f++) {
      const t = f * dt;
      while (pending.length && pending[0].due <= f) { for (const p of pending.shift()!.pts) { const w = wave(p.x, p.z, p.t); patch.add(p.x, p.z, w.h, w.sx, w.sz, t); } }
      patch.prune(t);
      if (f > 30) for (const along of [3, 1.8, 0.6, -1.5]) { for (let k = 0; k < 2; k++) { const zz = z + along + V * dt * 0.5 * k, e = patch.at(0, zz, out).h - wave(0, zz, t + dt * 0.5 * k).h; sum += e * e; n++; worst = Math.max(worst, Math.abs(e)); used += patch.used; } }
      const lead = late * dt + dt, span = 5.5 + V * 0.06, step = span / 5, a0 = -1.5 + (flip ^= 1) * 0.5 * step + V * lead;
      pending.push({ due: f + late, pts: Array.from({ length: 6 }, (_, j) => ({ x: 0, z: z + a0 + j * step, t })) });
      z += V * dt;
    }
    return { rms: Math.sqrt(sum / n), worst, readings: used / n };
  };
  const at60 = errs(60, 280 / 3.6), at30 = errs(30, 280 / 3.6), at120 = errs(120, 200 / 3.6);
  ok('the sea under her keel from six readings a frame, each two frames late, over a quarter-metre chop at 280 km/h: within a few centimetres of what it is, at 30, 60 and 120 frames a second',
    at60.rms < 0.035 && at60.worst < 0.12 && at30.rms < 0.06 && at120.rms < 0.035 && at60.readings > 1.5,
    { cm: { at60: [r1(at60.rms * 100), r1(at60.worst * 100)], at30: [r1(at30.rms * 100), r1(at30.worst * 100)], at120: [r1(at120.rms * 100), r1(at120.worst * 100)] }, readingsUsed: r1(at60.readings) });
  const empty = new SeaPatch(8); empty.base.h = 0.3; empty.base.sx = 0.1; empty.base.x = 5;
  ok('with no reading near, the sea is the one height the fleet keeps under her', Math.abs(empty.at(7, 0, { h: 0, sx: 0, sz: 0 }).h - 0.3) < 1e-9 && empty.used === 0);
  // and a reading is never carried along its own slope: a ripple's slope three metres on is a metre wrong
  { const one = new SeaPatch(8); one.add(0, 0, 0.2, 0.4, 0, 0); ok('a reading two and a half metres off gives its height, whatever its slope', Math.abs(one.at(2.5, 0, { h: 0, sx: 0, sz: 0 }).h - 0.2) < 1e-9); }
}

// ------------------------------------------------------------------ flown

/** where her nose's cross sits in level flight at the speed she has (what a player's eye does: the ring is held against it) */
const levelOf = (r: Rig, fast: number): number => { const A = aero(r.sortie.a), V = r.flyer.air.V || fast * A.stall; return A.W / (0.5 * 1.225 * V * V * r.sortie.a.wingArea * A.clAlpha) - NOSE_DATUM; };
/** the lever that about holds a speed in level flight (found by flying it) */
const leverFor = (id: string, preset: PresetId, fast: number): number => {
  let thr = 0.5;
  for (let i = 0; i < 10; i++) { const q = rig(id, preset); airborne(q, { height: 60, fast, throttle: thr }); fly(q, 1, () => { aim(q, 0, levelOf(q, fast)); }); const v0 = q.flyer.air.V; fly(q, 3, () => { aim(q, 0, levelOf(q, fast)); }); thr = Math.min(1, Math.max(0.05, thr - (q.flyer.air.V - v0) * 0.02)); }
  return thr;
};
const LEVER = new Map<string, number>();
const lever = (id: string, preset: PresetId, fast: number): number => { const k = `${id}:${preset}:${fast}`; if (!LEVER.has(k)) LEVER.set(k, leverFor(id, preset, fast)); return LEVER.get(k)!; };

interface Pass { r: Rig; touched: boolean; tTouch: number; sinkAt: number; peakG: number; deepest: number; loadMost: number; load: number; lowest: number; events: string[]; kmhIn: number; kmhOut: number; contacts: number; bankMost: number; flagSeen: boolean; flagWhenDry: boolean;
  /** from her first touch to the end of the pass: the share of the time a point of her was wet, and the water's push averaged over all of it, in weights */
  wetShare: number; meanLoad: number }
/** low and level at a speed, then the ring held `down` degrees under where her nose sits in level flight for `seconds` */
const pass = (id: string, preset: PresetId, fast: number, down: number, o: { on?: boolean; seconds?: number; sea?: Sea; rate?: number | ((i: number) => number); height?: number; clear?: number; assist?: boolean } = {}): Pass => {
  const r = rig(id, preset); r.flyer.skimOn = o.on ?? true; r.flyer.sea = o.sea ?? null; r.flyer.clear = o.clear ?? 1; r.flyer.groundAssist = o.assist ?? true;
  airborne(r, { height: o.height ?? 4, fast, throttle: lever(id, preset, fast) });
  fly(r, 3, () => { aim(r, 0, levelOf(r, fast)); }, o.rate);
  const P: Pass = { r, touched: false, tTouch: -1, sinkAt: 0, peakG: 0, deepest: 0, loadMost: 0, load: 0, lowest: 99, events: [], kmhIn: r.flyer.air.V * 3.6, kmhOut: 0, contacts: 0, bankMost: 0, flagSeen: false, flagWhenDry: false, wetShare: 0, meanLoad: 0 };
  const t0 = r.t; let after = 0, wetN = 0, sum = 0;
  fly(r, o.seconds ?? 12, (q) => {
    aim(r, 0, levelOf(r, fast) - down * DEG);
    const K = q.flyer.skim, a = q.flyer.air;
    if (q.sortie.s.mode === 'air') P.lowest = Math.min(P.lowest, q.flyer.rigid && K.clearance < 90 ? K.clearance : q.sortie.s.y - q.sortie.env.waterH);
    if (P.touched || K.wet) { after++; sum += K.load; if (K.wet) wetN++; }
    if (K.wet) { if (!P.touched) { P.touched = true; P.tTouch = q.t - t0; P.sinkAt = -a.v.y; } P.peakG = Math.max(P.peakG, a.n); P.deepest = Math.max(P.deepest, K.depth); P.loadMost = Math.max(P.loadMost, K.load); P.bankMost = Math.max(P.bankMost, Math.abs(a.phi) / DEG); }
    if (q.sortie.touching) P.flagSeen = true; else if (K.dryT > 0.2 && q.sortie.touching) P.flagWhenDry = true;
    return q.sortie.s.mode === 'water' || q.events.includes('mishap');
  }, o.rate);
  P.wetShare = after ? wetN / after : 0; P.meanLoad = after ? sum / after : 0;
  P.load = r.flyer.skim.load; P.kmhOut = r.flyer.air.V * 3.6; P.contacts = r.flyer.skim.contacts; P.events = r.events.filter((e) => e !== 'throttle');
  return P;
};

for (const id of ['m33', 's6b', 'mc72']) for (const preset of ['arcade', 'realistic'] as PresetId[]) {
  const tag = `${NAME[id]} ${preset}`, A = aero(AIRFRAMES[id]);
  // the two speeds of the brief for the M.33 (200 and 280 km/h: one past 04's speed for a hard arrival, one past its speed
  // for a crash), and the same two multiples of the stalling speed for the racers
  const speeds = [1.8, 2.52];
  for (const fast of speeds) {
    const kmh = Math.round(fast * A.stall * 3.6), at = `${tag}, ${kmh} km/h`;
    // ---- a dry near miss: eased down to half a metre over the water, then the ring put back on level flight and held
    {
      const r = rig(id, preset); airborne(r, { height: 4, fast, throttle: lever(id, preset, fast) });
      fly(r, 3, () => { aim(r, 0, levelOf(r, fast)); });
      const little = (0.3 / (fast * A.stall)) / DEG;
      fly(r, 40, (q) => { aim(r, 0, levelOf(r, fast) - little * DEG); return q.flyer.skim.clearance < 0.5; });
      let lowest = 99, highest = 0, wet = false;
      fly(r, 6, (q) => { aim(r, 0, levelOf(r, fast)); const c = q.flyer.skim.clearance; lowest = Math.min(lowest, c); highest = Math.max(highest, c); if (q.flyer.skim.wet) wet = true; });
      ok(`${at}: eased down to half a metre over the water and held level there for six seconds, she never touches it: no push, no contact, no event`,
        !wet && r.flyer.skim.contacts === 0 && lowest > 0.1 && highest < 1.2 && r.events.filter((e) => e !== 'throttle').length === 0 && r.sortie.touching === false, { keelOverWaterM: [r1(lowest, 2), r1(highest, 2)] });
    }
    // ---- a brush: the ring eased a degree under level flight
    const B = pass(id, preset, fast, 1);
    {
      const s = B.r.sortie.s, st = B.r.sortie.stats;
      ok(`${at}: the ring eased a degree under level flight, she comes down onto the water and brushes it: still in the air, no arrival, no event, nothing counted, no damage`,
        B.touched && s.mode === 'air' && B.r.flyer.rigid && B.events.length === 0 && st.flights === 0 && st.alightings === 0 && st.firm === 0 && st.mishaps === 0 && B.r.flyer.damage.airframe === 0
        // (on level water one contact, or a skip on the way in; the S.6B at her faster speed skips lightly all the way: touch after touch, wet most of the time)
        && (fast > 2 ? B.contacts <= 12 && B.wetShare > 0.5 : B.contacts === 1 && B.wetShare > 0.95),
        { touchedAfterS: r1(B.tTouch), sinkingMs: r1(B.sinkAt, 2), events: B.events, contacts: B.contacts, wetShareAfterTheFirstTouch: r1(B.wetShare, 2) });
      ok(`${at}: the first touch is a nudge (under 1.3 g, under 10 cm deep), the brush that follows a small push (2 to 20 % of her weight on average, never over 40 %), and she keeps her speed (within 5 % over twelve seconds, the water's own share under 3 %)`,
        B.peakG < 1.3 && B.deepest < 0.1 && B.meanLoad > 0.02 && B.meanLoad < 0.2 && B.loadMost < 0.4 && Math.abs(B.kmhOut - B.kmhIn) < 0.05 * B.kmhIn && B.r.flyer.skim.speedLost * 3.6 < 0.03 * B.kmhIn,
        { peakG: r1(B.peakG, 2), deepestCm: r1(B.deepest * 100), meanWeights: r1(B.meanLoad, 3), mostWeights: r1(B.loadMost, 3), kmh: [Math.round(B.kmhIn), Math.round(B.kmhOut)], lostToWaterKmh: r1(B.r.flyer.skim.speedLost * 3.6) });
      ok(`${at}: the course is told her floats are wet while they are, and only then`, B.flagSeen && !B.flagWhenDry && B.r.sortie.touching === true);
    }
    // ---- pulled away: the ring lifted two degrees over level flight
    {
      const r = B.r; let dryAt = -1, gMost = 0, vsMost = 0; const t0 = r.t;
      fly(r, 4, (q) => { aim(r, 0, levelOf(r, fast) + 2 * DEG); const K = q.flyer.skim; if (dryAt < 0 && !K.wet && K.clearance > 0.02) dryAt = q.t - t0; gMost = Math.max(gMost, q.flyer.air.n); vsMost = Math.max(vsMost, q.flyer.air.v.y); return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
      ok(`${at}: the ring lifted, she is off the water in under six tenths of a second and climbs away in one movement (no snatch: under 1.6 g, the hold-off not brought back), with no take-off counted`,
        dryAt >= 0 && dryAt < 0.6 && gMost < 1.6 && r.flyer.inst.open > 0.9 && r.sortie.s.mode === 'air' && r.sortie.stats.flights === 0 && !r.events.some((e) => e === 'airborne') && r.sortie.touching === false && r.flyer.skim.clearance > 2,
        { offAfterS: r1(dryAt, 2), gMost: r1(gMost, 2), climbMostMs: r1(vsMost), metresUpAfter4s: r1(r.flyer.skim.clearance) });
    }
    // ---- under the hand's control: more ring, more water
    {
      // (the lighter one: the ring under by the angle that asks for a quarter of a metre a second of sink at this speed)
      const little = (0.25 / (fast * A.stall)) / DEG;
      const light = pass(id, preset, fast, little, { seconds: 24, height: 2 }), firm = pass(id, preset, fast, 2.5);
      ok(`${at}: how hard she touches is the hand's: the ring ${r1(little, 2)} of a degree under level flight is a lighter brush than two and a half degrees under`, light.touched && firm.touched && light.meanLoad < 0.8 * firm.meanLoad && light.events.length === 0 && firm.events.length === 0, { meanWeights: [r1(light.meanLoad, 3), r1(firm.meanLoad, 3)] });
    }
    // ---- as it was: held off the water
    {
      const W = pass(id, preset, fast, 1, { on: false });
      ok(`${at}, as it was: the same ring, and she is held more than two metres off the water`, !W.touched && W.lowest > 2 && W.events.length === 0, { lowestM: r1(W.lowest) });
    }
    // ---- the water ahead is not clear (shallows, the shore, something solid): held off as ever
    {
      const S = pass(id, preset, fast, 1, { clear: 0 });
      ok(`${at}: over water that is not clear she is held off as she always was`, !S.touched && S.lowest > 2, { lowestM: r1(S.lowest) });
    }
  }

  // ---- direct controls, no Instructor's hand on the sea: a gentle touch, as it was and as it is
  for (const fast of speeds) {
    const kmh = Math.round(fast * A.stall * 3.6);
    const gentle = (on: boolean): { events: string[]; mode: string; kept: number; wet: boolean } => {
      const r = rig(id, preset, { source: 'direct' }); r.flyer.skimOn = on;
      airborne(r, { height: 1.2, fast, throttle: lever(id, preset, fast) });
      const v0 = fast * A.stall; let wet = false;
      fly(r, 14, (q) => { const sink = -q.flyer.air.v.y; q.flyer.cmd.stick.pitch = q.flyer.skim.wet ? 0.02 : sink < 0.45 ? -0.05 : sink > 0.7 ? 0.05 : 0; if (q.flyer.skim.wet) wet = true; return q.sortie.s.mode === 'water' || q.events.includes('mishap') || (wet && q.flyer.skim.wetT > 1.5); });
      return { events: r.events.filter((e) => e !== 'throttle'), mode: r.sortie.s.mode, kept: (r.sortie.s.mode === 'air' ? r.flyer.air.V : r.sortie.s.v) / v0, wet };
    };
    const was = gentle(false), now = gentle(true);
    ok(`${tag}, ${kmh} km/h, direct controls: set gently onto the water, as it was: ${fast > 2.4 ? 'she goes in (04: over 2.4 times her stalling speed)' : 'a hard arrival that takes nearly half her speed (04: over 1.7 times)'}; now: a skim, flying on with her speed`,
      (fast > 2.4 ? was.events.includes('mishap') : was.events.includes('alighted-hard') && was.kept < 0.62) && now.wet && now.mode === 'air' && now.events.length === 0 && now.kept > 0.95,
      { was: { events: was.events, speedKept: r1(was.kept, 2) }, now: { events: now.events, speedKept: r1(now.kept, 2) } });
  }

  // ---- what is not a skim still costs what it cost
  {
    // (ground assistance off, the ring well under the horizon at the faster speed: she flies into the sea)
    const steep = (on: boolean): string[] => { const r = rig(id, preset); r.flyer.skimOn = on; r.flyer.groundAssist = false; airborne(r, { height: 50, fast: 2.52, throttle: 0.6 }); fly(r, 1); aim(r, 0, -9 * DEG); fly(r, 20, (q) => q.sortie.s.mode === 'water' || q.events.includes('mishap')); return r.events.filter((e) => e !== 'throttle'); };
    // (direct controls, banked and let down)
    const banked = (on: boolean): string[] => { const r = rig(id, preset, { source: 'direct' }); r.flyer.skimOn = on; airborne(r, { height: 6, fast: 1.8, throttle: lever(id, preset, 1.8) });
      fly(r, 14, (q) => { const a = q.flyer.air; q.flyer.cmd.stick.roll = Math.max(-1, Math.min(1, (22 * DEG - a.phi) * 3)); q.flyer.cmd.stick.pitch = -a.v.y < 1 ? -0.06 : 0.04; return q.sortie.s.mode === 'water' || q.events.includes('mishap'); }); return r.events.filter((e) => e !== 'throttle'); };
    const s1 = steep(true), s0 = steep(false), b1 = banked(true), b0 = banked(false);
    ok(`${tag}: flown steeply into the sea without the ground assistance she goes in, and banked twenty degrees onto it she arrives hard or worse: both exactly as before`,
      s1.includes('mishap') && s0.includes('mishap') && (b1.includes('alighted-hard') || b1.includes('mishap')) && JSON.stringify(b1) === JSON.stringify(b0), { steep: { now: s1, was: s0 }, banked: { now: b1, was: b0 } });
  }

  // ---- what must not have changed, to the last digit: a dive at the sea, an alighting, a take-off and climb away
  {
    const same = (fn: (on: boolean) => Rig): { same: boolean; a: number[]; b: number[] } => {
      const A2 = fn(true), B2 = fn(false), sig = (r: Rig): number[] => { const s = r.sortie.s; return [s.x, s.y, s.z, s.v, s.chi, s.vs, r.t, r.events.length]; };
      const a = sig(A2), b = sig(B2); return { same: a.every((x, i) => x === b[i]) && JSON.stringify(A2.events) === JSON.stringify(B2.events), a, b };
    };
    const dive = same((on) => { const r = rig(id, preset); r.flyer.skimOn = on; airborne(r, { height: 400 }); fly(r, 3); aim(r, r.aimPsi, -35 * DEG); fly(r, 14); return r; });
    const alight = same((on) => { const r = rig(id, preset); r.flyer.skimOn = on; airborne(r, { height: 40, fast: 1.5, throttle: 0 }); aim(r, r.aimPsi, -4 * DEG); fly(r, 60, (q) => q.sortie.s.mode === 'water' && q.sortie.s.v < 3); return r; });
    const takeoff = same((on) => { const r = rig(id, preset); r.flyer.skimOn = on; r.flyer.cmd.throttle = 1; aim(r, 0, 0); fly(r, 90, (q) => { if (q.sortie.s.v > 1.12 * A.stall) aim(r, 0, 8 * DEG); return q.sortie.s.mode === 'air' && q.sortie.height > 80; }); return r; });
    ok(`${tag}: a 35 degree dive at the sea and its pull-out, a slow alighting with the throttle closed, and a take-off and climb away are each the same flight to the last digit with the skim and without it`,
      dive.same && alight.same && takeoff.same, { dive: dive.same, alight: alight.same, takeoff: takeoff.same, alightEnds: alight.a.slice(0, 4).map((x) => r1(x, 2)), takeoffEnds: takeoff.a.slice(0, 4).map((x) => r1(x, 2)) });
  }

  // ---- too fast to alight with the throttle closed: held off until she is slow, then an alighting, as ever
  {
    const r = rig(id, preset); airborne(r, { height: 30, fast: 2.2, throttle: 0 });
    aim(r, r.aimPsi, -3 * DEG);
    let wetFast = false, low = 99;
    fly(r, 200, (q) => { const a = q.flyer.air; if (q.sortie.s.mode === 'air' && a.V > (ALIGHT_MAX + 0.12) * A.stall) { low = Math.min(low, q.sortie.height); if (q.flyer.skim.wet) wetFast = true; } return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
    ok(`${tag}: throttle closed and too fast to alight she is still held off the water (no skim without power), and let down to a clean alighting when she is slow`, !wetFast && low > 1.5 && r.events.includes('alighted') && !r.events.includes('alighted-hard') && !r.events.includes('mishap'), { lowestWhileFastM: r1(low), events: r.events.filter((e) => e !== 'throttle') });
  }

  // ---- a turn asked for in the middle of a brush: no wing in the water
  {
    const P = pass(id, preset, 1.8, 1, { seconds: 8 }); const r = P.r;
    let bank = 0;
    fly(r, 8, (q) => { aim(r, 50 * DEG, levelOf(r, 1.8) - 1 * DEG); bank = Math.max(bank, Math.abs(q.flyer.air.phi) / DEG); return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
    ok(`${tag}: the ring swung fifty degrees to one side in the middle of a brush: she turns without putting a wing in (no arrival, no mishap, no damage)`, r.events.filter((e) => e !== 'throttle').length === 0 && r.flyer.damage.airframe === 0 && r.sortie.s.mode === 'air', { bankMostDeg: r1(bank), events: r.events.filter((e) => e !== 'throttle') });
  }
}

// ------------------------------------------------------------------ waves, and the frame rate (the M.33, Arcade and Realistic)
for (const preset of ['arcade', 'realistic'] as PresetId[]) {
  const id = 'm33', tag = `M.33 ${preset}`;
  // a chop a quarter of a metre from trough to crest and more, waves 9 and 23 m long, moving
  const chop = (r: () => number): Sea => ({ at(x, z, out) { const t = r(); out.h = 0.16 * Math.sin((2 * Math.PI * (z - 3.7 * t)) / 9) + 0.09 * Math.sin((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23); out.sz = 0.16 * ((2 * Math.PI) / 9) * Math.cos((2 * Math.PI * (z - 3.7 * t)) / 9) + 0.09 * ((2 * Math.PI * 0.8) / 23) * Math.cos((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23); out.sx = 0.09 * ((2 * Math.PI * 0.6) / 23) * Math.cos((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23); return out; } });
  for (const fast of [1.8, 2.52]) {
    const kmh = Math.round(fast * aero(AIRFRAMES[id]).stall * 3.6);
    let clock = 0; const sea = chop(() => clock);
    // (the ring held where it keeps her about at the crests' height: found by flying down onto them)
    const r = rig(id, preset); r.flyer.sea = sea; airborne(r, { height: 3, fast, throttle: lever(id, preset, fast) });
    fly(r, 3, (q) => { clock = q.t; aim(r, 0, levelOf(r, fast)); });
    let gMost = 0, wetSteps = 0, frames = 0;
    fly(r, 12, (q) => { clock = q.t; aim(r, 0, levelOf(r, fast) - 0.6 * DEG); const K = q.flyer.skim; if (K.wet) { wetSteps++; gMost = Math.max(gMost, q.flyer.air.n); } frames++; return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
    const K = r.flyer.skim, events = r.events.filter((e) => e !== 'throttle');
    ok(`${tag}, ${kmh} km/h over a quarter-metre chop, the ring a little under level flight: she touches crest after crest with dry water between (several contacts, wet less than two thirds of the time), no arrival, nothing over 1.8 g`,
      K.contacts >= 3 && wetSteps / frames < 0.67 && events.length === 0 && r.sortie.s.mode === 'air' && gMost < 1.8 && r.flyer.damage.airframe === 0,
      { contacts: K.contacts, wetShare: r1(wetSteps / frames, 2), longestS: r1(K.longest, 2), gMost: r1(gMost, 2), events });
    // ...and held a little higher she flies over the same crests dry
    let clock2 = 0; const r2 = rig(id, preset); r2.flyer.sea = chop(() => clock2); airborne(r2, { height: 1.1, fast, throttle: lever(id, preset, fast) });
    fly(r2, 6, (q) => { clock2 = q.t; aim(r2, 0, levelOf(r2, fast)); });
    ok(`${tag}, ${kmh} km/h over the same chop, held level a metre up: dry`, r2.flyer.skim.contacts === 0 && r2.events.filter((e) => e !== 'throttle').length === 0, { lowestM: r1(r2.flyer.skim.clearance, 2) });
  }
  // a swell a metre and a half from trough to crest and 80 m long, with a chop on it (what the game's calm sea is like
  // outside the bay: surveyed in the page, 2026-12-20). The flight model is given the sea along her way, as the page gives it.
  // Flown in the page before this was right she met a swell's face as she was let down, 46 to 72 cm deep, at 3 g, and once
  // 04 called it a hard arrival. She is brought to the level of the crests and held there across the troughs: she touches
  // crest after crest at its top
  for (const fast of [1.8, 2.52]) {
    const kmh = Math.round(fast * aero(AIRFRAMES[id]).stall * 3.6);
    let clock = 0;
    const k = (2 * Math.PI) / 80, c = Math.sqrt(9.81 / k);
    const swell: Sea = { at(x, z, out) { const t = clock;
      out.h = 0.75 * Math.sin(k * (z - c * t)) + 0.1 * Math.sin((2 * Math.PI * (z - 3.7 * t)) / 9) + 0.06 * Math.sin((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23);
      out.sz = 0.75 * k * Math.cos(k * (z - c * t)) + 0.1 * ((2 * Math.PI) / 9) * Math.cos((2 * Math.PI * (z - 3.7 * t)) / 9) + 0.06 * ((2 * Math.PI * 0.8) / 23) * Math.cos((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23);
      out.sx = 0.06 * ((2 * Math.PI * 0.6) / 23) * Math.cos((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23); return out; } };
    const r = rig(id, preset); r.flyer.sea = swell; r.flyer.ahead = swell; airborne(r, { height: 4, fast, throttle: lever(id, preset, fast) });
    fly(r, 3, (q) => { clock = q.t; aim(r, 0, levelOf(r, fast)); });
    let gMost = 0, deep = 0, wetN = 0, n = 0, vyMost = 0, most = 0;
    fly(r, 24, (q) => { clock = q.t; aim(r, 0, levelOf(r, fast) - 1 * DEG); const K = q.flyer.skim, a = q.flyer.air; n++; if (K.wet) wetN++; gMost = Math.max(gMost, a.n); deep = Math.max(deep, K.depth); most = Math.max(most, K.load); vyMost = Math.max(vyMost, Math.abs(a.v.y)); return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
    const events = r.events.filter((e) => e !== 'throttle');
    ok(`${tag}, ${kmh} km/h over a swell 1.5 m high and 80 m long with a chop on it, the ring a degree under level flight for 24 seconds: she touches crest after crest at its top (several contacts, wet under a fifth of the time, never over 2 g, never as deep as her draught), neither climbs nor sinks faster than 1.5 m/s, and nothing is an arrival`,
      r.flyer.skim.contacts >= 4 && wetN / n < 0.2 && gMost < 2 && deep < 0.4 && vyMost < 1.5 && events.length === 0 && r.sortie.s.mode === 'air' && r.flyer.damage.airframe === 0,
      { contacts: r.flyer.skim.contacts, wetShare: r1(wetN / n, 2), gMost: r1(gMost, 2), mostWeights: r1(most, 2), deepestCm: r1(deep * 100), climbOrSinkMostMs: r1(vyMost), events });
  }
  // the same brush at 30, 60 and 120 frames a second, and in frames of mixed lengths
  {
    const mixed = (i: number): number => [1 / 120, 1 / 80, 1 / 60, 1 / 48, 1 / 60, 1 / 80][i % 6];
    const runs = { at30: pass(id, preset, 1.8, 1, { rate: 30 }), at60: pass(id, preset, 1.8, 1, { rate: 60 }), at120: pass(id, preset, 1.8, 1, { rate: 120 }), mixed: pass(id, preset, 1.8, 1, { rate: mixed }) };
    const loads = Object.values(runs).map((P) => P.load), mid = runs.at60.load;
    ok(`${tag}: the same brush at 30, 60 and 120 frames a second and in frames of mixed lengths: one contact each, no event, the same steady push within a tenth`,
      Object.values(runs).every((P) => P.touched && P.contacts === 1 && P.events.length === 0 && P.r.sortie.s.mode === 'air') && loads.every((l) => Math.abs(l - mid) < 0.1 * mid + 0.003),
      Object.fromEntries(Object.entries(runs).map(([k2, P]) => [k2, { weights: r1(P.load, 3), peakG: r1(P.peakG, 2), contacts: P.contacts }])));
  }
}

done();
