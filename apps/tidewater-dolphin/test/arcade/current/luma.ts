// Luma and the plain swimming body she, the pod and the ghosts share (src/arcade/director/Luma.ts).
//   npx tsx test/arcade/current/luma.ts
import { ok, done } from '../_t';
import { Luma, SwimBody, type LumaInput } from '../../../src/arcade/director/Luma';
import { project, type Pt } from '../../../src/arcade/director/bay';

const DT = 1 / 30;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));
const r1 = (v: number): number => Math.round(v * 10) / 10;
const anywhere = (): boolean => true;

// ------------------------------------------------------------------ the swimming body
{
  const b = new SwimBody();
  b.place(0, 0, 0);
  ok('placed, it is still, level, in the water at its cruising depth', b.x === 0 && b.z === 0 && b.yaw === 0 && b.speed === 0 && b.y === -1.4 && !b.airborne && b.pitch === 0 && b.roll === 0);
  let top = 0, upMax = 0, downMax = 0, reachedAt = -1;
  for (let t = 0; t < 40; t += DT) {
    const v0 = b.speed;
    b.chase(DT, 0, 100, 5);
    top = Math.max(top, b.speed);
    upMax = Math.max(upMax, (b.speed - v0) / DT); downMax = Math.max(downMax, (v0 - b.speed) / DT);
    if (reachedAt < 0 && Math.hypot(b.x, b.z - 100) < 1.5) reachedAt = t;
  }
  ok('it reaches a point it is sent to, and is nearly still when it has', reachedAt > 15 && reachedAt < 30 && Math.hypot(b.x, b.z - 100) < 1.5 && b.speed < 1.5, { reachedAt: r1(reachedAt), left: r1(Math.hypot(b.x, b.z - 100)), speed: r1(b.speed) });
  ok('never faster than it was told to go', top <= 5 + 1e-9 && top > 4.5, r1(top));
  ok('it gathers way at 3.5 m/s a second at most, and loses it at 5 at most', upMax <= 3.5 + 1e-6 && downMax <= 5 + 1e-6, { up: r1(upMax), down: r1(downMax) });
  const fast = new SwimBody();
  fast.place(0, 0, 0);
  let ftop = 0;
  for (let t = 0; t < 20; t += DT) { fast.chase(DT, 0, 500, 30); ftop = Math.max(ftop, fast.speed); }
  ok('nor faster than it can swim (7.5 m/s), whatever it is asked', ftop <= fast.maxSpeed + 1e-9 && ftop > 7, r1(ftop));
  const turn = new SwimBody();
  turn.place(0, 0, 0);
  let rate = 0, came = -1;
  for (let t = 0; t < 20; t += DT) {
    const y0 = turn.yaw;
    turn.chase(DT, 0, -100, 5);
    rate = Math.max(rate, Math.abs(wrap(turn.yaw - y0)) / DT);
    if (came < 0 && Math.abs(wrap(turn.yaw - Math.PI)) < 0.15) came = t;
  }
  ok('it turns no faster than its turning rate (2.4 rad/s): about a second and a half to come about', rate <= turn.turnRate + 1e-6 && rate > 2 && came > 1.1 && came < 3, { rate: +rate.toFixed(2), cameAbout: r1(came) });
  ok('and banks into the turn, coming upright again when it is through', Math.abs(turn.roll) < 0.05 && (() => { const c = new SwimBody(); c.place(0, 0, 0); let m = 0; for (let t = 0; t < 1; t += DT) { c.chase(DT, 50, -50, 5); m = Math.max(m, Math.abs(c.roll)); } return m > 0.3 && m <= 0.7; })());
  // forbidden water
  const shy = new SwimBody();
  shy.place(0, 0, 0);
  let crossed = false, furthest = 0;
  for (let t = 0; t < 40; t += DT) { shy.chase(DT, 0, 100, 5, 1.4, 0, (_x, z) => z < 50); if (shy.z >= 50) crossed = true; furthest = Math.max(furthest, shy.z); }
  ok('it never swims into water it is told it cannot enter', !crossed && furthest > 45 && furthest < 50, r1(furthest));
  ok('and does not stop dead against it: it slows and turns along it', Number.isFinite(shy.x) && Math.abs(shy.yaw) > 0.2);
  // depth and the swell
  const d = new SwimBody();
  d.place(0, 0, 0);
  for (let t = 0; t < 6; t += DT) d.chase(DT, 0, 100, 4, 6.5, 0.4);
  ok('it goes to the depth it is given, under the water where it is (the swell lifts it)', Math.abs(d.y - (0.4 - 6.5)) < 0.15, r1(d.y));
  // a leap
  const l = new SwimBody();
  l.place(0, 0, 0);
  for (let t = 0; t < 2; t += DT) l.chase(DT, 0, 200, 4);
  l.leap(2);
  let peak = -9, air = 0, again = false, nose = 0;
  ok('a leap leaves the water', l.airborne && l.speed >= 4.5);
  for (let t = 0; t < 6; t += DT) {
    if (l.airborne && t > 0.3 && !again) { again = true; const y = l.y; l.leap(5); if (l.y !== y) peak = 99; }
    l.chase(DT, 0, 200, 4);
    if (l.airborne) { air += DT; peak = Math.max(peak, l.y); nose = Math.max(nose, Math.abs(l.pitch)); }
  }
  ok('it rises about as high as it was asked (two metres) and is back in the water in under four seconds', peak > 1.6 && peak < 2.4 && air > 1 && air < 4 && !l.airborne, { peak: r1(peak), secondsInTheAir: r1(air) });
  ok('a second leap asked for in the air changes nothing; it noses over the top; and it settles at its cruising depth again', peak < 3 && nose > 0.5 && Math.abs(l.y + 1.4) < 0.2, { nose: +nose.toFixed(2), y: r1(l.y) });
  const p = l.pose();
  ok('its pose is its position, its attitude and how fast its tail should beat', p.x === l.x && p.y === l.y && p.z === l.z && p.yaw === l.yaw && p.airborne === false && p.kickRate >= 0 && p.kickRate <= 2.2 && Math.abs(p.kickRate - Math.min(2.2, l.speed / 3.2)) < 1e-9);
  const still = new SwimBody(); still.place(3, 4, 1);
  still.chase(0, 100, 100, 5); still.chase(-1, 100, 100, 5);
  ok('no time passing is no movement', still.x === 3 && still.z === 4 && still.yaw === 1 && still.speed === 0);
}

// ------------------------------------------------------------------ Luma leading
interface Sim { luma: Luma; P: { x: number; y: number; z: number; speed: number; airborne: boolean }; t: number; modes: Record<string, number> }
const LINE: Pt[] = [{ x: 0, z: 0 }, { x: 0, z: 400 }];
function sim(): Sim {
  const luma = new Luma();
  luma.place(3, -4, 0);
  return { luma, P: { x: 0, y: -1.5, z: 0, speed: 0, airborne: false }, t: 0, modes: {} };
}
/** one step: the player moves, then Luma is updated with the line she is given */
function step(s: Sim, move: { vx?: number; vz?: number }, line: Pt[] | null, extra: Partial<LumaInput> = {}): void {
  const vx = move.vx ?? 0, vz = move.vz ?? 0;
  s.P.x += vx * DT; s.P.z += vz * DT; s.P.speed = Math.hypot(vx, vz);
  s.luma.update({ dt: DT, player: s.P, line, waterH: 0, canGo: anywhere, ...extra });
  s.t += DT;
  s.modes[s.luma.mode] = (s.modes[s.luma.mode] ?? 0) + DT;
}
const aheadOf = (s: Sim, line: Pt[]): number => project(line, s.luma.body).s - project(line, s.P).s;

/** as the director gives it to her: the line cut afresh from where the player is, every frame */
const cut = (s: Sim, len = 2000): Pt[] => [{ x: 0, z: s.P.z }, { x: 0, z: len }];

{
  // the current as the director hands it to her (it begins at the player), the player swimming up it at 4 m/s
  const s = sim();
  for (let t = 0; t < 20; t += DT) step(s, { vz: 4 }, cut(s));
  const a20 = s.luma.body.z - s.P.z;
  let lo = Infinity, hi = -Infinity, sum = 0, n = 0, sideLo = Infinity, sideHi = 0, leaps = 0, wasAir = false, deepest = 0;
  for (let t = 0; t < 60; t += DT) {
    step(s, { vz: 4 }, cut(s));
    const a = s.luma.body.z - s.P.z;
    lo = Math.min(lo, a); hi = Math.max(hi, a); sum += s.luma.body.speed; n++;
    sideLo = Math.min(sideLo, Math.abs(s.luma.body.x)); sideHi = Math.max(sideHi, Math.abs(s.luma.body.x));
    if (s.luma.body.airborne && !wasAir) leaps++;
    wasAir = s.luma.body.airborne;
    deepest = Math.min(deepest, s.luma.body.y);
  }
  ok('twenty seconds in she is ahead of a player swimming at 4 m/s, by between 6 and 22 m', a20 >= 6 && a20 <= 22, r1(a20));
  ok('and stays between 6 and 22 m ahead for the next minute', lo >= 6 && hi <= 22, { least: r1(lo), most: r1(hi) });
  ok('swimming, over that minute, at the player\'s own speed to within a fifth', Math.abs(sum / n - 4) <= 0.8, +(sum / n).toFixed(2));
  ok('she leads (she is not waiting, nor coming back)', (s.modes.lead ?? 0) > 70 && !s.modes.return && !s.modes.station, Object.fromEntries(Object.entries(s.modes).map(([k, v]) => [k, Math.round(v)])));
  ok('to one side of the line, never squarely on it: between two and a half and five metres off', sideLo >= 2.5 && sideHi <= 5, { least: r1(sideLo), most: r1(sideHi) });
  ok('she comes up for air now and then (four to eight low arcs in a minute), and otherwise swims a metre or two down', leaps >= 4 && leaps <= 8 && deepest > -2.6, { leaps, deepest: r1(deepest) });
  ok('she has learned the player\'s pace', Math.abs(s.luma.pace - 4) < 0.1, +s.luma.pace.toFixed(2));

  // from beside the player at the start, how long she takes to be ahead
  const early = sim();
  let aheadAt = -1;
  for (let t = 0; t < 30; t += DT) { step(early, { vz: 4 }, cut(early)); if (aheadAt < 0 && early.luma.body.z - early.P.z >= 6) aheadAt = t; }
  ok('from four metres behind a player who sets off at 4 m/s she is six metres ahead inside a quarter of a minute', aheadAt > 0 && aheadAt <= 15, r1(aheadAt));

  // every pace a dolphin can swim at, a gentle 2 m/s to the 9 m/s of a burst
  const paces = [2, 5, 6.5, 8, 9].map((v) => { const x = sim(); let l2 = Infinity, h2 = -Infinity; for (let t = 0; t < 70; t += DT) { step(x, { vz: v }, cut(x)); if (t >= 30) { const a = x.luma.body.z - x.P.z; l2 = Math.min(l2, a); h2 = Math.max(h2, a); } } return { v, least: r1(l2), most: r1(h2), pace: +x.luma.pace.toFixed(2) }; });
  ok('whatever the player\'s pace, from a gentle 2 m/s to the 9 m/s of a burst, she is led from 4 to 22 m ahead and never left behind', paces.every((p) => p.least >= 4 && p.most <= 22 && Math.abs(p.pace - p.v) < 0.3), paces);
  ok('she can outswim the dolphin\'s burst (9 m/s), and the body the pod and the ghosts share is left as it was (7.5)', Luma.TOP_SPEED > 9.9 && new Luma().body.maxSpeed === Luma.TOP_SPEED && new SwimBody().maxSpeed === 7.5);

  // a line that stays where it is (not how the director gives it): she draws ahead a tenth faster than the player's pace
  const f = sim();
  let f20 = 0, flo = Infinity, fhi = -Infinity, behind = 0;
  for (let t = 0; t < 90; t += DT) {
    step(f, { vz: 4 }, LINE);
    const a = aheadOf(f, LINE);
    if (Math.abs(t - 20) < DT / 2) f20 = a;
    if (t >= 10 && a < -5) behind++;
    if (t >= 60) { flo = Math.min(flo, a); fhi = Math.max(fhi, a); }
  }
  ok('on a line that stays where it is she draws ahead more slowly (a tenth faster than the player), and is 6 to 22 m ahead from a minute in', behind === 0 && flo >= 6 && fhi <= 22, { aheadAt20s: r1(f20), fromAMinuteIn: [r1(flo), r1(fhi)] });

  // in a rest she takes it easier
  const rest = sim(), work = sim();
  for (let t = 0; t < 6; t += DT) { step(rest, { vz: 4 }, LINE, { resting: true }); step(work, { vz: 4 }, LINE); }
  ok('in a rest she draws ahead more gently than she otherwise would', rest.luma.body.z < work.luma.body.z, { rest: r1(rest.luma.body.z), work: r1(work.luma.body.z) });
}

// ------------------------------------------------------------------ she waits, comes back, leaps
{
  const s = sim();
  for (let t = 0; t < 30; t += DT) step(s, { vz: 4 }, LINE);
  const m0 = { ...s.modes };
  let furthest = 0, swum = 0, lx = s.luma.body.x, lz = s.luma.body.z, widest = 0;
  for (let t = 0; t < 25; t += DT) {
    step(s, {}, LINE);
    furthest = Math.max(furthest, aheadOf(s, LINE));
    if (t >= 5) { swum += Math.hypot(s.luma.body.x - lx, s.luma.body.z - lz); widest = Math.max(widest, Math.hypot(s.luma.body.x - s.P.x, s.luma.body.z - s.P.z)); }
    lx = s.luma.body.x; lz = s.luma.body.z;
  }
  ok('when the player stops she stops too, no more than 30 m on, and waits', furthest <= 30 && s.luma.mode === 'wait' && (s.modes.wait ?? 0) - (m0.wait ?? 0) > 20, { furthestAhead: r1(furthest), mode: s.luma.mode });
  // (she still comes up for air, and each breath carries her a few metres: under 1.5 m/s on average)
  ok('she idles there, nowhere near gone: under a metre and a half a second on average, never 30 m from the player', swum / 20 < 1.5 && widest < 30, { metresASecond: +(swum / 20).toFixed(2), furthestFromThePlayer: r1(widest) });
  for (let t = 0; t < 15; t += DT) step(s, { vz: 4 }, LINE);
  ok('when they set off again she leads again', s.luma.mode === 'lead' && aheadOf(s, LINE) >= 6 && aheadOf(s, LINE) <= 22, { mode: s.luma.mode, ahead: r1(aheadOf(s, LINE)) });

  // the player leaves the current
  const w = sim();
  for (let t = 0; t < 30; t += DT) step(w, { vz: 4 }, LINE);
  let offAt = -1, returnAt = -1, nearest = Infinity, wide = 0;
  for (let t = 0; t < 45; t += DT) {
    step(w, w.P.x < 50 ? { vx: 4 } : {}, LINE);
    const away = Math.hypot(w.luma.body.x - w.P.x, w.luma.body.z - w.P.z);
    if (offAt < 0 && w.P.x > 34) offAt = t;
    if (offAt >= 0 && returnAt < 0 && w.luma.mode === 'return') returnAt = t;
    if (returnAt >= 0) nearest = Math.min(nearest, away);
    if (offAt >= 0) wide = Math.max(wide, away);
  }
  ok('when the player has gone well off the current she turns back for them within five seconds', offAt >= 0 && returnAt >= 0 && returnAt - offAt <= 5, { strayedAt: r1(offAt), cameBackAt: r1(returnAt) });
  ok('and comes up to within 14 m of them', nearest <= 14, r1(nearest));
  ok('while they stay away she goes to and fro between them and the current, never out of sight (under 60 m)', wide < 60 && (w.modes.return ?? 0) > 5, { furthestAway: r1(wide), secondsComingBack: Math.round(w.modes.return ?? 0) });
  for (let t = 0; t < 40; t += DT) step(w, w.P.x > 0.2 ? { vx: -4 } : { vz: 4 }, LINE);
  ok('back on the current, she leads on from there', (w.luma.mode === 'lead' || w.luma.mode === 'wait') && aheadOf(w, LINE) >= 4 && aheadOf(w, LINE) <= 24, { mode: w.luma.mode, ahead: r1(aheadOf(w, LINE)) });

  // the player leaps
  const j = sim();
  for (let t = 0; t < 12; t += DT) step(j, { vz: 4 }, LINE);
  // (wait for her to be in the water)
  for (let t = 0; t < 5 && j.luma.body.airborne; t += DT) step(j, { vz: 4 }, LINE);
  j.P.airborne = true; j.P.y = 1.5;
  step(j, { vz: 4 }, LINE);
  const up = j.luma.body.airborne;
  let peak = -9;
  for (let t = 0; t < 1.2; t += DT) { step(j, { vz: 4 }, LINE); peak = Math.max(peak, j.luma.body.y); }
  j.P.airborne = false; j.P.y = -1.5;
  let inWater = 0;
  for (let t = 0; t < 4; t += DT) { step(j, { vz: 4 }, LINE); if (!j.luma.body.airborne && j.luma.body.y < -0.3) inWater += DT; }
  ok('when the player leaves the water, so does she, at once, and clear of it', up && peak > 0.8, { peak: r1(peak) });
  ok('and she is back in it afterwards, leading', inWater > 2 && j.luma.mode === 'lead', { secondsInTheWaterOfTheNextFour: r1(inWater), mode: j.luma.mode });
  const farLeap = sim();
  farLeap.luma.place(0, 200, 0);
  farLeap.P.airborne = true;
  step(farLeap, {}, null);
  ok('a leap sixty metres and more away is not hers to answer', !farLeap.luma.body.airborne);
}

// ------------------------------------------------------------------ stationed, shown, keeping company, at a gate
{
  const s = sim();
  for (let t = 0; t < 10; t += DT) step(s, { vz: 4 }, LINE);
  let sz = 60, off = 0;
  for (let t = 0; t < 10; t += DT) { sz += 4 * DT; s.luma.station(8, sz, 0, 4, 2); step(s, { vz: 4 }, LINE); off = Math.hypot(s.luma.body.x - 8, s.luma.body.z - sz); }
  ok('given a station by an event she is within four metres of it ten seconds later, though it moves at 4 m/s, at the depth it names', s.luma.mode === 'station' && off <= 4 && Math.abs(s.luma.body.y + 2) < 0.4, { off: r1(off), y: r1(s.luma.body.y) });
  for (let t = 0; t < 10; t += DT) { sz += 4 * DT; s.luma.station(8, sz, 0, 4, 2); step(s, { vz: 4 }, LINE); off = Math.hypot(s.luma.body.x - 8, s.luma.body.z - sz); }
  ok('and holds it to within a metre and a half, moving with it and not past it', off <= 1.5 && Math.abs(s.luma.body.speed - 4) < 0.5, { off: r1(off), speed: r1(s.luma.body.speed) });
  s.luma.release();
  for (let t = 0; t < 12; t += DT) step(s, { vz: 4 }, LINE);
  ok('let go, she takes up the lead again', s.luma.mode === 'lead' && aheadOf(s, LINE) >= 5 && aheadOf(s, LINE) <= 24, { mode: s.luma.mode, ahead: r1(aheadOf(s, LINE)) });

  // showing a move
  const d = sim();
  for (let t = 0; t < 8; t += DT) step(d, { vz: 4 }, LINE);
  for (let t = 0; t < 5 && d.luma.body.airborne; t += DT) step(d, { vz: 4 }, LINE);
  d.luma.show('leap');
  let rose = -9;
  for (let t = 0; t < 2; t += DT) { step(d, { vz: 4 }, LINE); rose = Math.max(rose, d.luma.body.y); }
  ok('shown a leap, she leaps well clear (two metres and more)', rose > 2, r1(rose));
  for (let t = 0; t < 4; t += DT) step(d, { vz: 4 }, LINE);
  d.luma.show('dive');
  let deep = 0, after = -9;
  for (let t = 0; t < 2.4; t += DT) { step(d, { vz: 4 }, LINE); deep = Math.min(deep, d.luma.body.y); }
  for (let t = 0; t < 2.4; t += DT) { step(d, { vz: 4 }, LINE); after = Math.max(after, d.luma.body.y); }
  ok('shown a dive, she goes down four metres and more, then comes up through the surface', deep < -4 && after > 0.5, { deepest: r1(deep), then: r1(after) });

  // no current: she keeps company
  const c = sim();
  let widest = 0;
  for (let t = 0; t < 60; t += DT) { step(c, { vz: 3 }, null); if (t > 10) widest = Math.max(widest, Math.hypot(c.luma.body.x - c.P.x, c.luma.body.z - c.P.z)); }
  ok('with no current she keeps the player company, within twenty metres', c.luma.mode === 'idle' && widest < 20, r1(widest));
  const one: Pt[] = [{ x: 0, z: 0 }];
  step(c, { vz: 3 }, one);
  ok('a line of a single point is no line', c.luma.mode === 'idle');

  // at a gate that is not open yet she plays there
  const g = sim();
  const short: Pt[] = [{ x: 0, z: 0 }, { x: 0, z: 60 }];
  let leaps = 0, wasAir = false, far = 0, moved = 0, px = 0, pz = 0;
  for (let t = 0; t < 60; t += DT) {
    step(g, g.P.z < 50 ? { vz: 4 } : {}, short, { holdAtEnd: true });
    if (t > 25) {
      const b = g.luma.body;
      far = Math.max(far, Math.hypot(b.x, b.z - 60));
      moved += Math.hypot(b.x - px, b.z - pz);
      if (b.airborne && !wasAir) leaps++;
      wasAir = b.airborne;
    }
    px = g.luma.body.x; pz = g.luma.body.z;
  }
  ok('at a gate that is not open yet she circles it and leaps, so there is something to watch: never more than 14 m from it, never still', far <= 14 && moved > 60 && leaps >= 3, { furthestFromTheGate: r1(far), metresSwum: Math.round(moved), leaps });
  const h = sim();
  let hswum = 0, hfar = 0, hx = 0, hz = 0;
  for (let t = 0; t < 60; t += DT) {
    step(h, h.P.z < 50 ? { vz: 4 } : {}, short);
    if (t > 30) { hswum += Math.hypot(h.luma.body.x - hx, h.luma.body.z - hz); hfar = Math.max(hfar, Math.hypot(h.luma.body.x, h.luma.body.z - 60)); }
    hx = h.luma.body.x; hz = h.luma.body.z;
  }
  ok('at the end of a line with nothing to hold for, she waits there quietly: within 10 m of it, under two metres a second on average', h.luma.mode === 'wait' && hswum / 30 < 2 && hfar < 10, { mode: h.luma.mode, metresASecond: +(hswum / 30).toFixed(2), furthestFromTheEnd: r1(hfar) });

  // water she cannot enter
  const k = sim();
  let entered = false;
  for (let t = 0; t < 40; t += DT) { step(k, { vz: 4 }, LINE, { canGo: (_x, z) => z < 90 }); if (k.luma.body.z >= 90) entered = true; }
  ok('she never leads into water she cannot swim in', !entered);

  // the same every time
  const a = sim(), b = sim();
  for (let t = 0; t < 40; t += DT) { step(a, { vz: 4, vx: Math.sin(t) }, LINE); step(b, { vz: 4, vx: Math.sin(t) }, LINE); }
  ok('the same swim twice is the same Luma twice', JSON.stringify(a.luma.body.pose()) === JSON.stringify(b.luma.body.pose()) && a.luma.mode === b.luma.mode);
  const before = JSON.stringify(a.luma.body.pose());
  a.luma.update({ dt: 0, player: a.P, line: LINE, waterH: 0, canGo: anywhere });
  ok('no time passing changes nothing', JSON.stringify(a.luma.body.pose()) === before);
}

// ------------------------------------------------------------------ the point she makes for is a place
// (the director cuts the line afresh from the player every frame; found by measuring her in a simulated
// warm-up on 2026-12-09: she kept 43 m ahead of a swimmer for the whole of it, out of sight)
{
  // a way that winds back beside its own beginning: out 80 m, across 12, and back past the start
  const wind = (zP: number): Pt[] => [{ x: 0, z: zP }, { x: 0, z: 80 }, { x: 12, z: 80 }, { x: 12, z: -60 }];
  const s = sim();
  s.luma.place(9, -6, Math.PI); // where she lies when an outing is laid: beside the player, and beside the way BACK
  for (let t = 0; t < 4; t += DT) step(s, {}, wind(s.P.z));
  const upTheWay = (q: Sim): number => (Math.abs(q.luma.body.x) < 6 ? q.luma.body.z - q.P.z : 999);
  ok('lying beside a way that winds back past its start, she takes her place a few metres up it, not on the limb that comes back (170 m on)', Math.hypot(s.luma.body.x - s.P.x, s.luma.body.z - s.P.z) < 14 && s.luma.body.z > -8, { x: r1(s.luma.body.x), z: r1(s.luma.body.z) });
  let far = 0, near = 99, lead = 0, n = 0;
  for (let t = 0; t < 18; t += DT) { step(s, { vz: 3.6 }, wind(s.P.z)); if (t > 5) { const d = upTheWay(s); far = Math.max(far, d); near = Math.min(near, d); n++; if (s.luma.mode === 'lead') lead++; } }
  ok('and leads a swimmer along it from seven to thirteen metres ahead, in sight, all the way', far < 13 && near > 6 && lead / n > 0.95, { nearest: r1(near), farthest: r1(far), leading: Math.round((100 * lead) / n) });
  // begun well ahead (an event left her forty metres up the way): the swimmer comes up to her, and then she leads
  const a = sim();
  a.luma.place(0, 40, 0);
  const gaps: number[] = [];
  for (let k = 0; k < 24 * 30; k++) { step(a, { vz: 3.6 }, cut(a)); if (k % 120 === 119) gaps.push(r1(a.luma.body.z - a.P.z)); }
  ok('begun forty metres ahead, she comes back to meet the swimmer: under twenty metres ahead within eight seconds, and at her lead from then on', gaps.length === 6 && gaps[1] < 20 && gaps.slice(2).every((g) => g < 13.5 && g > 6), gaps);
  ok('she never falls behind doing it', Math.min(...gaps) > 5, Math.min(...gaps));
  // the player stops: she stops too, at her lead, and does not creep away
  const b = sim();
  for (let t = 0; t < 12; t += DT) step(b, { vz: 3.6 }, cut(b));
  const g0 = b.luma.body.z - b.P.z;
  for (let t = 0; t < 40; t += DT) step(b, {}, cut(b));
  ok('when the swimmer stops for forty seconds she stays where she was, a little ahead, and does not creep away up the current', Math.abs(b.luma.body.z - b.P.z - g0) < 5 && b.luma.mode === 'wait', { before: r1(g0), after: r1(b.luma.body.z - b.P.z) });
}

// ------------------------------------------------------------------ a player who is not in the water
// (in the air as a flying animal, or over land as a butterfly: she bides where they left it)
{
  const s = sim();
  for (let t = 0; t < 30; t += DT) step(s, { vz: 4 }, cut(s));
  const left = { x: s.P.x, z: s.P.z }, pace0 = s.luma.pace;
  const flying = s.P as Sim['P'] & { kind?: string };
  flying.kind = 'bird'; flying.y = 14;
  let far = 0, worst = 0, modes = new Set<string>();
  // five minutes away: out over the bay at fifteen metres a second, in a circle half a kilometre off
  for (let t = 0; t < 300; t += DT) {
    const a = t * 0.05;
    step(s, { vx: Math.cos(a) * 15, vz: Math.sin(a) * 15 }, cut(s), { waitAt: left });
    if (t > 12) worst = Math.max(worst, Math.hypot(s.luma.body.x - left.x, s.luma.body.z - left.z));
    far = Math.max(far, Math.hypot(s.P.x - left.x, s.P.z - left.z));
    modes.add(s.luma.mode);
  }
  ok('with the player in the air she bides where they left the water: five minutes on she is within eight metres of it, and they were hundreds of metres off', worst < 8 && far > 250 && modes.size === 1 && modes.has('bide'), { worst: r1(worst), far: Math.round(far) });
  ok('she keeps moving while she waits (slow circles), and still breathes', s.luma.body.speed > 0.5 && s.luma.body.speed < 3, r1(s.luma.body.speed));
  ok('what she takes for the player\'s pace is untouched by fifteen metres a second in the air', s.luma.pace === pace0, { before: r1(pace0), after: r1(s.luma.pace) });
  // back in the water, further up the current
  flying.kind = 'swim'; flying.y = -1.5; s.P.x = 0; s.P.z = left.z + 20;
  let ledAt = -1;
  for (let t = 0; t < 30; t += DT) { step(s, { vz: 4 }, cut(s)); if (ledAt < 0 && s.luma.mode === 'lead' && aheadOf(s, cut(s)) > 3) ledAt = t; }
  ok('when they are back in the water she comes and leads again within a few seconds', ledAt >= 0 && ledAt < 12 && s.luma.mode !== 'bide', r1(ledAt));
  // a boat on the water is not "out of it": with no place to bide, a rowed boat is led as before, and its pace is learned
  const b = sim();
  (b.P as { kind?: string }).kind = 'row';
  for (let t = 0; t < 40; t += DT) step(b, { vz: 3 }, cut(b));
  ok('a rowed boat is on the water: she leads it, and learns its pace', b.luma.mode === 'lead' && Math.abs(b.luma.pace - 3) < 0.3 && aheadOf(b, cut(b)) > 4, { pace: r1(b.luma.pace), ahead: r1(aheadOf(b, cut(b))) });
  // something that is on the water but is no swimmer or rowed boat (a seaplane taxiing): led, but its speed is not a pace
  const f = sim();
  (f.P as { kind?: string }).kind = 'fly';
  const p1 = f.luma.pace;
  for (let t = 0; t < 20; t += DT) step(f, { vz: 9 }, cut(f));
  ok('a seaplane taxiing is not a fast swimmer: her idea of the player\'s pace does not move', f.luma.pace === p1, r1(f.luma.pace));
}

done();
