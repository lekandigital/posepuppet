// The water under a flying aircraft (src/arcade/flight/skim.ts), without a screen.
//   npx tsx test/arcade/flight/skim.ts
// 2026-12-20: Lekan asked to brush the water at speed. Until then any meeting with the sea was 04's arrival (a hard one
// above 1.7 times her stalling speed, a crash above 2.4) and under Mouse Aim she was held 3.5 m off it while too fast
// to alight. The first skim let a gentle touch through a narrow door. 2026-12-22: he flew it, was still held off, and
// asked for the water itself: fly her down until she touches; a survivable contact skims, a violent one hurts or throws
// her, one that cannot be survived crashes her at that moment; no hold-off, no throttle or angle to satisfy first.
// These tests were rewritten that day. What they held of the old hold-off is gone (each place says so); what they held
// of real safety is kept: shallows and shores, alightings, the take-off, what is not flown by this layer.
// `skimOn` false is the flight layer as it was before any of it, so "before" stays on the record.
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
const posed = (id: string, kmh: number, pitchDeg: number, bankDeg: number, over: number, vy = 0, steps = 4) => {
  const s = airState(), K = new Skim(id);
  qFromHPB(s.q, 0, pitchDeg * DEG + NOSE_DATUM, bankDeg * DEG);
  s.theta = pitchDeg * DEG + NOSE_DATUM; s.phi = bankDeg * DEG; s.v.z = kmh / 3.6; s.v.y = vy; s.V = kmh / 3.6;
  // find her reference height that puts her lowest point at `over`
  const sea = new FlatSea();
  s.p.y = 10; K.step(AIRFRAMES[id], s, sea, 1 / 120);
  s.p.y = 10 - K.clearance + over;
  // (four steps where she stands: "deep" is said of four steps running, not of one)
  const K2 = new Skim(id); for (let i = 0; i < steps; i++) K2.step(AIRFRAMES[id], s, sea, 1 / 120);
  return { s, K: K2 };
};

for (const id of ['m33', 's6b', 'mc72']) {
  const W = aero(AIRFRAMES[id]).W;
  {
    const dry = posed(id, 200, 2, 0, 0.05), wet = posed(id, 200, 2, 0, -0.06);
    ok(`${NAME[id]}: five centimetres over the water nothing touches and nothing pushes; six under, the water pushes up and drags back, a small share of her weight`,
      !dry.K.wet && dry.K.f.y === 0 && dry.K.f.z === 0 && Math.abs(dry.K.clearance - 0.05) < 1e-6 && wet.K.wet && wet.K.f.y > 0 && wet.K.f.z < 0 && wet.K.load > 0.02 && wet.K.load < 0.5 && -wet.K.f.z < 0.3 * wet.K.f.y && wet.K.crash === '',
      { dry: { clearance: r1(dry.K.clearance, 3), push: dry.K.f.y }, wet: { clearance: r1(wet.K.clearance, 3), weights: r1(wet.K.load, 3), dragOverPush: r1(-wet.K.f.z / wet.K.f.y, 2) } });
  }
  {
    // the water never pulls: going up fast with a point still under, the push is nought, not negative
    const up = posed(id, 200, 2, 0, -0.03, 3);
    ok(`${NAME[id]}: leaving the water fast the push falls to next to nothing and never pulls her down`, up.K.f.y >= 0 && up.K.f.y < 0.05 * W, { pushWeights: r1(up.K.f.y / W, 4) });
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
    // her bottom meets the water along its own normal: bow up she planes on it (a push that grows with her speed), bow
    // down there is nothing to plane on, and the same depth carries far less
    const up = posed(id, 200, 3, 0, -0.1), down = posed(id, 200, -3, 0, -0.1), slowUp = posed(id, 120, 3, 0, -0.1);
    ok(`${NAME[id]}: ten centimetres under at 200 km/h, bow up three degrees she is pushed more than twice as hard as bow down three, and harder than at 120 km/h`,
      up.K.load > 2 * down.K.load && up.K.load > 1.2 * slowUp.K.load && up.K.closing > 2 && down.K.closing < 0, { weights: { bowUp: r1(up.K.load, 2), bowDown: r1(down.K.load, 2), bowUpAt120: r1(slowUp.K.load, 2) }, closingMs: [r1(up.K.closing), r1(down.K.closing)] });
    // ...and soft at the surface, stiff with depth
    const d5 = posed(id, 200, 2, 0, -0.05), d15 = posed(id, 200, 2, 0, -0.15), d30 = posed(id, 200, 2, 0, -0.3);
    ok(`${NAME[id]}: five centimetres under is a nudge (under a third of her weight), thirty is several times five times that`, d5.K.load < 0.34 && d30.K.load > 8 * d5.K.load && d15.K.load > d5.K.load && d30.K.load > d15.K.load, { weights: [r1(d5.K.load, 2), r1(d15.K.load, 2), r1(d30.K.load, 2)] });
  }
  {
    // what she cannot survive, each by itself, and each just inside it
    const D = DRAFT[id];
    const gentle = posed(id, 200, 2, 0, -0.03, -1), hardish = posed(id, 200, 2, 0, -0.03, -(SKIM.hitCrash - 0.3), 1), steep = posed(id, 200, 2, 0, -0.03, -(SKIM.hitCrash + 0.3), 1);
    const banked = posed(id, 200, 2, 30, -0.03), wing = posed(id, 200, 2, 36, -0.03);
    const bowIn = posed(id, 200, -7, 0, -(SKIM.noseDeep + 0.1)), bowInBriefly = posed(id, 200, -7, 0, -(SKIM.noseDeep + 0.1), 0, 2), bowUp = posed(id, 200, 3, 0, -(SKIM.noseDeep + 0.05), 0, 2);
    const under = posed(id, 120, 2, 0, -(SKIM.sunk + 0.1)), broke = posed(id, 280, 3, 0, -(D + 0.12));
    ok(`${NAME[id]}: met at a metre a second she is touching; met at over six she does not survive it; banked thirty degrees she is touching, past thirty-five a wing is in; her bow half a metre under and seven degrees nose-down for four steps, she has gone in (for two steps, not yet; bow up, not at all); under by 0.9 m, she does not survive either; pushed at nine of her weights for four steps, broken`,
      gentle.K.crash === '' && hardish.K.crash === '' && steep.K.crash === 'steep' && banked.K.crash === '' && wing.K.crash === 'wing' && bowIn.K.crash === 'nose' && bowInBriefly.K.crash === '' && bowUp.K.crash === '' && under.K.crash !== '' && broke.K.crash === 'broke' && broke.K.load >= SKIM.breakAt,
      { gentle: gentle.K.crash, justUnderSix: hardish.K.crash, overSix: steep.K.crash, banked30: banked.K.crash, banked36: wing.K.crash, bowIn: bowIn.K.crash, bowInTwoSteps: bowInBriefly.K.crash, deepBowUp: bowUp.K.crash, under: under.K.crash, broke: [broke.K.crash, r1(broke.K.load)] });
    ok(`${NAME[id]}: the speed she met the water at is her own sink there (${SKIM.hitHard} and ${SKIM.hitCrash} m/s are its two figures)`, Math.abs(gentle.K.hit - 1) < 0.05 && Math.abs(steep.K.hit - (SKIM.hitCrash + 0.3)) < 0.05 && gentle.K.began === false && posed(id, 200, 2, 0, -0.03, -1, 1).K.began === true, { metAt: [r1(gentle.K.hit, 2), r1(steep.K.hit, 2)] });
  }
  {
    // ...and those figures are 04's own for an arrival (its step, either side of each): sink for a hard one and for a crash, bank for a crash
    const a = AIRFRAMES[id], A = aero(a), env: FlightEnv = { wind: { x: 0, z: 0 }, waterH: 0, groundH: -50, floatDrop: DRAFT[id] };
    const arrive = (sink: number, bankDeg: number, pitchDeg: number): string => {
      const s = flightState(0, 0, 0, 0.001); s.mode = 'air'; s.v = 1.3 * A.stall; s.gamma = -Math.asin(sink / s.v); s.phi = bankDeg * DEG; s.alpha = pitchDeg * DEG - s.gamma; s.engine = true;
      flightStep(a, s, { pitch: 0, roll: bankDeg * DEG / (75 * DEG), yaw: 0, throttle: 0, turnG: 1.6 }, env, 1 / 120);
      return s.events.find((e) => e.startsWith('touchdown') || e.startsWith('crash')) ?? 'none';
    };
    const rows = { hardSink: [arrive(SKIM.hitHard - 0.15, 0, 3), arrive(SKIM.hitHard + 0.15, 0, 3)], crashSink: [arrive(SKIM.hitCrash - 0.2, 0, 3), arrive(SKIM.hitCrash + 0.2, 0, 3)], crashBank: [arrive(1, SKIM.wingIn / DEG - 0.7, 3), arrive(1, SKIM.wingIn / DEG + 0.7, 3)] };
    ok(`${NAME[id]}: 04's step calls an arrival hard just past ${SKIM.hitHard} m/s of sink, and a crash just past ${SKIM.hitCrash} m/s or 35 degrees of bank, and not just inside them`,
      rows.hardSink[0] === 'touchdown' && rows.hardSink[1] === 'touchdown-hard' && rows.crashSink[0] === 'touchdown-hard' && rows.crashSink[1] === 'crash-water' && rows.crashBank[0] === 'touchdown-hard' && rows.crashBank[1] === 'crash-water', rows);
  }
  {
    // what she is told of the sea can be late: a step in it is taken as the steepest face a wave has, not as a wall
    const s = airState(), K = new Skim(id), sea = new FlatSea();
    qFromHPB(s.q, 0, 2 * DEG + NOSE_DATUM, 0); s.theta = 2 * DEG + NOSE_DATUM; s.v.z = 200 / 3.6; s.V = 200 / 3.6;
    s.p.y = 10; K.step(AIRFRAMES[id], s, sea, 1 / 120); s.p.y = 10 - K.clearance + 0.1;
    const K2 = new Skim(id); K2.step(AIRFRAMES[id], s, sea, 1 / 120);
    sea.h = 0.5; K2.step(AIRFRAMES[id], s, sea, 1 / 120); const one = K2.depth, loadOne = K2.load;
    for (let i = 0; i < 12; i++) K2.step(AIRFRAMES[id], s, sea, 1 / 120);
    ok(`${NAME[id]}: the sea under her stepping up half a metre in one step is believed a step at a time (no deeper than ${r1(((200 / 3.6) * SKIM.faceMost + SKIM.seaOwn) / 120 * 100)} cm in the first), and arrives in a tenth of a second`,
      one < ((200 / 3.6) * SKIM.faceMost + SKIM.seaOwn) / 120 + 1e-6 && loadOne < 0.2 && Math.abs(K2.depth - 0.4) < 0.02, { afterOneStepCm: r1(one * 100), weightsThen: r1(loadOne, 2), after13StepsCm: r1(K2.depth * 100) });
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
  // and with nothing within reach, the readings further off are used before the one old height
  { const far = new SeaPatch(8); far.base.h = -0.6; far.add(0, 0, 0.3, 0, 0, 0); far.add(0, 10, 0.5, 0, 0, 0); const at = far.at(0, 6, { h: 0, sx: 0, sz: 0 }).h, beyond = far.at(0, 60, { h: 0, sx: 0, sz: 0 }).h;
    ok('with no reading within reach, readings up to eighteen metres off answer before the one old height under her (the nearer the more); beyond them, that height', at > 0.3 && at < 0.5 && far.used === 0 && beyond === -0.6, { sixMetresFromOneFourFromTheOther: r1(at, 2), sixtyMetresOff: beyond }); }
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
        // (on level water she rides it or skips along it: a few contacts, wet from a third of the time to nearly all of it)
        && B.contacts >= 1 && B.contacts <= 12 && B.wetShare > 0.3,
        { touchedAfterS: r1(B.tTouch), sinkingMs: r1(B.sinkAt, 2), events: B.events, contacts: B.contacts, wetShareAfterTheFirstTouch: r1(B.wetShare, 2) });
      ok(`${at}: the first touch is a nudge (under 1.3 g, under 10 cm deep), the brush that follows a small push (2 to 20 % of her weight on average, never over 40 %), and she keeps her speed (within 5 % over twelve seconds, the water's own share under 3 %)`,
        B.peakG < 1.3 && B.deepest < 0.1 && B.meanLoad > 0.02 && B.meanLoad < 0.2 && B.loadMost < 0.4 && Math.abs(B.kmhOut - B.kmhIn) < 0.05 * B.kmhIn && B.r.flyer.skim.speedLost * 3.6 < 0.03 * B.kmhIn,
        { peakG: r1(B.peakG, 2), deepestCm: r1(B.deepest * 100), meanWeights: r1(B.meanLoad, 3), mostWeights: r1(B.loadMost, 3), kmh: [Math.round(B.kmhIn), Math.round(B.kmhOut)], lostToWaterKmh: r1(B.r.flyer.skim.speedLost * 3.6) });
      ok(`${at}: the course is told her floats are wet while they are, and only then`, B.flagSeen && !B.flagWhenDry);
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

  // ---- what the ring means (Mouse Aim, ground assistance ON): held within eight degrees of the horizon it is an approach
  // and she arrives gently; further under, she meets the water at the sink of a path that much steeper; far enough, she
  // does not survive. (Until 2026-12-22 every one of these was pulled out and held off: that is what was asked to go.)
  {
    const fast = 1.8, V = fast * A.stall;
    const down = (underHorizonDeg: number): { met: number; events: string[]; dmg: number; flying: boolean } => {
      const r = rig(id, preset); airborne(r, { height: 8, fast, throttle: lever(id, preset, fast) });
      fly(r, 3, () => { aim(r, 0, levelOf(r, fast)); });
      fly(r, 12, (q) => { aim(r, 0, -underHorizonDeg * DEG); return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
      return { met: r.flyer.skim.hitMost, events: r.events.filter((e) => e !== 'throttle'), dmg: r.flyer.damage.airframe, flying: r.sortie.s.mode === 'air' };
    };
    const a2 = down(2), a8 = down(8), a11 = down(11), a20 = down(20);
    ok(`${tag}, ${Math.round(V * 3.6)} km/h, Mouse Aim, assistance on: the ring 2 or 8 degrees under the horizon she meets the water at under 0.7 m/s and flies on unhurt; 11 degrees under, at about the sink of a path three degrees down (firmer, still flying); 20 degrees under, she goes in`,
      a2.flying && a8.flying && a2.met > 0 && a2.met < 0.7 && a8.met < 0.7 && a2.dmg === 0 && a8.dmg === 0 && a2.events.length === 0 && a8.events.length === 0
      && a11.met > 0.6 * V * Math.sin(3 * DEG) && a11.met < 1.6 * V * Math.sin(3 * DEG) && a11.met > 2 * a8.met && a20.events.includes('mishap'),
      { metAtMs: { under2: r1(a2.met, 2), under8: r1(a8.met, 2), under11: r1(a11.met, 2), aPathThreeDegreesDown: r1(V * Math.sin(3 * DEG), 2) }, under11: { flying: a11.flying, damage: r1(a11.dmg, 2) }, under20: a20.events });
  }

  // ---- what cannot be survived, with no Instructor's hand on the sea at all
  {
    // (ground assistance off, the ring well under the horizon at the faster speed: she flies into the sea)
    const steep = (on: boolean): string[] => { const r = rig(id, preset); r.flyer.skimOn = on; r.flyer.groundAssist = false; airborne(r, { height: 50, fast: 2.52, throttle: 0.6 }); fly(r, 1); aim(r, 0, -9 * DEG); fly(r, 20, (q) => q.sortie.s.mode === 'water' || q.events.includes('mishap')); return r.events.filter((e) => e !== 'throttle'); };
    // (direct controls, banked and let down gently: a float out from her centre line meets the water first)
    const banked = (on: boolean, deg: number): { events: string[]; deep: number; flying: boolean } => { const r = rig(id, preset, { source: 'direct' }); r.flyer.skimOn = on; airborne(r, { height: 6, fast: 1.8, throttle: lever(id, preset, 1.8) }); let deep = 0;
      fly(r, 14, (q) => { const a = q.flyer.air; q.flyer.cmd.stick.roll = Math.max(-1, Math.min(1, (deg * DEG - a.phi) * 3)); q.flyer.cmd.stick.pitch = -a.v.y < 1 ? -0.06 : 0.04; if (q.flyer.skim.wet) deep = Math.max(deep, q.flyer.skim.depth); return q.sortie.s.mode === 'water' || q.events.includes('mishap'); }); return { events: r.events.filter((e) => e !== 'throttle'), deep, flying: r.sortie.s.mode === 'air' }; };
    const s1 = steep(true), s0 = steep(false), b1 = banked(true, 22), b0 = banked(false, 22), w1 = banked(true, 42);
    ok(`${tag}: flown steeply into the sea without the ground assistance she goes in, as before; banked twenty-two degrees and let down gently, as it was a hard arrival, now a float touches (under ${SKIM.floatIn} m deep) and she flies on; banked forty-two degrees, a wing is in and she does not`,
      s1.includes('mishap') && s0.includes('mishap') && b0.events.includes('alighted-hard') && b1.flying && b1.events.length === 0 && b1.deep > 0 && b1.deep < SKIM.floatIn && w1.events.includes('mishap'),
      { steep: { now: s1, was: s0 }, banked22: { now: { events: b1.events, deepestCm: r1(b1.deep * 100) }, was: b0.events }, banked42: w1.events });
  }

  // ---- what must not have changed. A take-off and climb away: the same flight to the last digit with the open-water rule
  // and without it. A slow alighting with the throttle closed and the ring four degrees under the horizon: a clean one both
  // ways (it is no longer the same flight to the digit: where she gathers speed in the glide she was once held off a while)
  {
    const sig = (r: Rig): number[] => { const s = r.sortie.s; return [s.x, s.y, s.z, s.v, s.chi, s.vs, r.t, r.events.length]; };
    const takeoff = (on: boolean): Rig => { const r = rig(id, preset); r.flyer.skimOn = on; r.flyer.cmd.throttle = 1; aim(r, 0, 0); fly(r, 90, (q) => { if (q.sortie.s.v > 1.12 * A.stall) aim(r, 0, 8 * DEG); return q.sortie.s.mode === 'air' && q.sortie.height > 80; }); return r; };
    const alight = (on: boolean): Rig => { const r = rig(id, preset); r.flyer.skimOn = on; airborne(r, { height: 40, fast: 1.5, throttle: 0 }); aim(r, r.aimPsi, -4 * DEG); fly(r, 60, (q) => q.sortie.s.mode === 'water' && q.sortie.s.v < 3); return r; };
    const t1 = takeoff(true), t0 = takeoff(false), a1 = alight(true), a0 = alight(false);
    const clean = (r: Rig): boolean => r.events.includes('alighted') && !r.events.includes('alighted-hard') && !r.events.includes('mishap') && r.flyer.damage.airframe === 0;
    ok(`${tag}: a take-off and climb away is the same flight to the last digit with the open-water rule and without it; a slow alighting with the throttle closed is a clean one both ways`,
      sig(t1).every((x, i) => x === sig(t0)[i]) && JSON.stringify(t1.events) === JSON.stringify(t0.events) && clean(a1) && clean(a0), { takeoffEnds: sig(t1).slice(0, 4).map((x) => r1(x, 2)), alightSeconds: [r1(a1.t), r1(a0.t)] });
  }

  // ---- too fast to alight with the throttle closed. Until 2026-12-22: "she is still held off the water (no skim without
  // power)". That is exactly what was asked to go ("do not tell me to slow down or close the throttle before allowing
  // contact"): she is flown down onto the water while still fast, skims as she slows, and alights cleanly
  {
    const r = rig(id, preset); airborne(r, { height: 30, fast: 2.2, throttle: 0 });
    aim(r, r.aimPsi, -3 * DEG);
    let wetFast = false, vWet = 0;
    fly(r, 200, (q) => { const a = q.flyer.air; if (q.sortie.s.mode === 'air' && a.V > (ALIGHT_MAX + 0.12) * A.stall && q.flyer.skim.wet && !wetFast) { wetFast = true; vWet = a.V / A.stall; } return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
    ok(`${tag}: throttle closed and too fast to alight, the ring three degrees under the horizon: she is not held off, her hull is in the water while she is still fast, and she slows to a clean alighting`, wetFast && r.events.includes('alighted') && !r.events.includes('alighted-hard') && !r.events.includes('mishap') && r.flyer.damage.airframe === 0, { firstWetAtTimesStall: r1(vWet, 2), events: r.events.filter((e) => e !== 'throttle') });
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
    ok(`${tag}, ${kmh} km/h over a quarter-metre chop, the ring a little under level flight: she touches crest after crest with dry water between (several contacts, wet less than two thirds of the time), no arrival, no damage, nothing over 2.8 g`,
      K.contacts >= 3 && wetSteps / frames < 0.67 && events.length === 0 && r.sortie.s.mode === 'air' && gMost < 2.8 && r.flyer.damage.airframe === 0,
      { contacts: K.contacts, wetShare: r1(wetSteps / frames, 2), longestS: r1(K.longest, 2), gMost: r1(gMost, 2), events });
    // ...and held a little higher she flies over the same crests dry
    let clock2 = 0; const r2 = rig(id, preset); r2.flyer.sea = chop(() => clock2); airborne(r2, { height: 1.1, fast, throttle: lever(id, preset, fast) });
    fly(r2, 6, (q) => { clock2 = q.t; aim(r2, 0, levelOf(r2, fast)); });
    ok(`${tag}, ${kmh} km/h over the same chop, held level a metre up: dry`, r2.flyer.skim.contacts === 0 && r2.events.filter((e) => e !== 'throttle').length === 0, { lowestM: r1(r2.flyer.skim.clearance, 2) });
  }
  // a swell a metre and a half from trough to crest and 80 m long, with a chop on it (what the game's calm sea is like
  // outside the bay: surveyed in the page, 2026-12-20). Until 2026-12-22 she was brought to the level of the crests along
  // her way and held there across the troughs, and this test held that ("never over 2 g, neither climbs nor sinks faster
  // than 1.5 m/s"): it is what left her riding over the water, and it was asked to go. Now nothing ahead of her is looked
  // at: she meets the swell. Brought down gently she is thrown about by it (each face a bounce of several weights) and
  // flies on; pointed well down into it she does not survive
  for (const fast of [1.8, 2.52]) {
    const kmh = Math.round(fast * aero(AIRFRAMES[id]).stall * 3.6);
    const k = (2 * Math.PI) / 80, c = Math.sqrt(9.81 / k);
    const over = (underLevelDeg: number | null, underHorizonDeg = 0): { contacts: number; wetShare: number; gMost: number; most: number; deep: number; events: string[]; dmg: number; flying: boolean } => {
      let clock = 0;
      const swell: Sea = { at(x, z, out) { const t = clock;
        out.h = 0.75 * Math.sin(k * (z - c * t)) + 0.1 * Math.sin((2 * Math.PI * (z - 3.7 * t)) / 9) + 0.06 * Math.sin((2 * Math.PI * (0.6 * x + 0.8 * z - 6 * t)) / 23); out.sz = 0; out.sx = 0; return out; } };
      const r = rig(id, preset); r.flyer.sea = swell; airborne(r, { height: 5, fast, throttle: lever(id, preset, fast) });
      fly(r, 3, (q) => { clock = q.t; aim(r, 0, levelOf(r, fast)); });
      let gMost = 0, deep = 0, wetN = 0, n = 0, most = 0;
      fly(r, 24, (q) => { clock = q.t; aim(r, 0, underLevelDeg === null ? -underHorizonDeg * DEG : levelOf(r, fast) - underLevelDeg * DEG); const K = q.flyer.skim, a = q.flyer.air; n++; if (K.wet) wetN++; gMost = Math.max(gMost, a.n); deep = Math.max(deep, K.depth); most = Math.max(most, K.load); return q.sortie.s.mode === 'water' || q.events.includes('mishap'); });
      return { contacts: r.flyer.skim.contacts, wetShare: wetN / n, gMost, most, deep, events: r.events.filter((e) => e !== 'throttle'), dmg: r.flyer.damage.airframe, flying: r.sortie.s.mode === 'air' };
    };
    const gentle = over(1), down = over(null, 16), hard = over(null, 13);
    ok(`${tag}, ${kmh} km/h over a swell 1.5 m high and 80 m long with a chop on it, the ring a degree under level flight for 24 seconds: she meets it again and again (several contacts, wet under a fifth of the time), is pushed hard by its faces (over one and a half of her weights, never the nine that break her), and flies on with no arrival and little or no damage`,
      gentle.contacts >= 4 && gentle.wetShare < 0.2 && gentle.most > 1.5 && gentle.most < SKIM.breakAt && gentle.events.length === 0 && gentle.flying && gentle.dmg < 0.2,
      { contacts: gentle.contacts, wetShare: r1(gentle.wetShare, 2), gMost: r1(gentle.gMost, 2), mostWeights: r1(gentle.most, 2), deepestCm: r1(gentle.deep * 100), damage: r1(gentle.dmg, 2), events: gentle.events });
    ok(`${tag}, ${kmh} km/h over the same swell with the ring held sixteen degrees under the horizon: she does not survive it; thirteen degrees under, she is wrecked or badly hurt, and if she ends on the water it is not called a clean alighting`,
      down.events.includes('mishap') && (hard.events.includes('mishap') || hard.dmg > 0.1) && !hard.events.includes('alighted'), { under16: down.events, under13: { events: hard.events, mostWeights: r1(hard.most, 2), deepestCm: r1(hard.deep * 100), damage: r1(hard.dmg, 2) } });
  }
  // the same brush at 30, 60 and 120 frames a second, and in frames of mixed lengths
  {
    const mixed = (i: number): number => [1 / 120, 1 / 80, 1 / 60, 1 / 48, 1 / 60, 1 / 80][i % 6];
    const runs = { at30: pass(id, preset, 1.8, 1, { rate: 30 }), at60: pass(id, preset, 1.8, 1, { rate: 60 }), at120: pass(id, preset, 1.8, 1, { rate: 120 }), mixed: pass(id, preset, 1.8, 1, { rate: mixed }) };
    const loads = Object.values(runs).map((P) => P.load), mid = runs.at60.load;
    ok(`${tag}: the same brush at 30, 60 and 120 frames a second and in frames of mixed lengths: the same few contacts each, no event, the same steady push within a tenth`,
      Object.values(runs).every((P) => P.touched && P.contacts === runs.at60.contacts && P.contacts <= 4 && P.events.length === 0 && P.r.sortie.s.mode === 'air') && loads.every((l) => Math.abs(l - mid) < 0.1 * mid + 0.003),
      Object.fromEntries(Object.entries(runs).map(([k2, P]) => [k2, { weights: r1(P.load, 3), peakG: r1(P.peakG, 2), contacts: P.contacts }])));
  }
}

done();
