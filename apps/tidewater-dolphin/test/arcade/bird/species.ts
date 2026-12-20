// The two species held against the published figures they were set from (docs/arcade/05-bird.md
// has the sources). If a later change to a definition or to the core moves one of these, this fails.
//   npx tsx test/arcade/bird/species.ts
import { ok, done } from '../_t';
import { circleOf, levelPowerOf, polarOf } from '../../../src/arcade/craft/bird/core/polar';
import { G0 } from '../../../src/arcade/craft/bird/core/types';
import { PTERANODON, FIGURES as PF, BEHAVIOUR as PB, SPAN_M, SCALE } from '../../../src/arcade/craft/bird/pteranodon/species';
import { MONARCH, FIGURES as MF, BEHAVIOUR as MB } from '../../../src/arcade/craft/bird/butterfly/species';
import { aloft, beatsAt, fly, mean, r2, r3 } from './_fly';
import { LAUNCH, vaultClock } from '../../../src/arcade/craft/bird/pteranodon/Pteranodon';

// ---------------------------------------------------------------- Pteranodon
{
  const sp = PTERANODON, p = polarOf(sp), flare = polarOf(sp, 1, 1);
  ok('Pteranodon: the mass chosen is inside the published range (14 to 37 kg for about six metres)', sp.massKg > 14 && sp.massKg < 37, sp.massKg);
  ok('it is Henderson\'s animal scaled to 6.0 m: wing loading within 15 % of his 80.7 N/m² × the scale', Math.abs(p.loading - 80.7 * (SPAN_M / 5.34)) / (80.7 * (SPAN_M / 5.34)) < 0.02, r2(p.loading));
  ok('aspect ratio 12.6 (Henderson 2010)', Math.abs(p.aspect - 12.6) < 0.2, r2(p.aspect));
  ok('drawn at 1.105 of the file (6.0 m of 5.43)', Math.abs(SCALE - 6 / 5.43) < 1e-9);
  // Goto et al. 2022's equations for the nearest published case (18.6 kg, 2.26 m²): stall 8.1 m/s, least sink 0.90 at 10.1,
  // best glide 11.6 at 10.9. The same animal a ninth larger is a little faster (speeds go with the root of the loading: × 1.06).
  ok('stall near 9 to 10 m/s clean', p.stall > 8.6 && p.stall < 10.2, r2(p.stall));
  ok('least sink 0.75 to 1.0 m/s (published: 0.90; Palmer: "approx. 1.0")', p.minSink > 0.75 && p.minSink < 1.0, r2(p.minSink));
  ok('best glide 11 to 13 to 1 (published for this drag: 11.6; the range for pterosaurs 10 to 17)', p.ratio > 11 && p.ratio < 13, r2(p.ratio));
  ok('best glide flown at 10 to 12.5 m/s', p.bestV > 10 && p.bestV < 12.5, r2(p.bestV));
  ok('with the wing cambered for the flare it flies slower still', flare.stall < p.stall - 0.9 && flare.stall > 7.5, r2(flare.stall));
  const c = circleOf(sp, 30 * Math.PI / 180);
  ok('a circle at 30° of bank: 13 to 20 m radius (published for the nearest case: 13 m)', c.radius > 13 && c.radius < 20, r2(c.radius));
  ok('  sinking under 1.3 m/s: a thermal of 2 m/s carries it up', c.sink < 1.3, r2(c.sink));
  const need = levelPowerOf(sp);
  ok('what it can keep up is less than level flight needs (Brower 1983)', sp.beat.aerobicW < 0.8 * need, { aerobicW: sp.beat.aerobicW, levelW: Math.round(need) });
  ok('flat out it has power to spare, for under a minute (Witton & Habib: 30 to 60 s)', sp.beat.burstW > 2.5 * need && sp.beat.reserveS >= 30 && sp.beat.reserveS <= 60);
  ok('every figure and every behaviour carries a grade and a source', Object.values(PF).every((f) => f.grade && f.source.length > 8) && PB.every((b) => b.grade && b.why.length > 8), { figures: Object.keys(PF).length, behaviours: PB.length });

  // ---- flown, not only computed
  const g = fly(sp, aloft(sp, 300), 40);
  const last = g.rows.slice(-600);
  ok('left alone it settles into a steady glide (no porpoising): speed steady to 0.1 m/s', Math.max(...last.map((x) => x.v)) - Math.min(...last.map((x) => x.v)) < 0.1, r2(mean(last.map((x) => x.v))));
  const ratio = (g.rows.at(-1)!.z - g.rows[600].z) / (g.rows[600].y - g.rows.at(-1)!.y);
  ok('  at 10 to 12 to 1 in cruise', ratio > 10 && ratio < 12.3, r2(ratio));
  // beating flat out: it climbs while its reserve lasts, and then cannot hold its height
  const b = fly(sp, aloft(sp, 300), 120, beatsAt(1.6));
  const at = (t: number) => b.rows[Math.round(t * 60)];
  ok('beating flat out it climbs 2 to 3.5 m/s while the reserve lasts', (at(25).y - at(5).y) / 20 > 2 && (at(25).y - at(5).y) / 20 < 3.5, r2((at(25).y - at(5).y) / 20));
  ok('  the reserve is gone in under a minute', b.rows.findIndex((_x, i) => i > 60 && b.rows[i].y < b.rows[i - 60].y) / 60 < 60, r2(b.s.reserve));
  ok('  and after that, still beating, it sinks: level flight cannot be held by flapping', at(118).y < at(70).y - 3, { y70: r2(at(70).y), y118: r2(at(118).y) });
  const half = fly(sp, aloft(sp, 300), 20, beatsAt(1.6, 0.35));
  ok('a beat at a third of the strength climbs under a third as fast', (half.rows.at(-1)!.y - 300) < 0.34 * (at(20).y - 300), { weak: r2(half.rows.at(-1)!.y - 300), full: r2(at(20).y - 300) });
  // still air against rising air
  const still = fly(sp, aloft(sp, 300), 60);
  const therm = fly(sp, aloft(sp, 300), 60, () => ({ turn: 0.8 }), (_t, _s, a) => { a.y = 2.4; a.thermal = 2.4; return a; });
  ok('in still air it only comes down', still.s.y < 300 - 40, r2(still.s.y));
  ok('circling in air rising 2.4 m/s it gains height', therm.s.y > 300 + 60, r2(therm.s.y));
  // the turn
  const turn = fly(sp, aloft(sp, 300), 30, () => ({ turn: 1 }));
  const rate = Math.abs((() => { let tot = 0; for (let i = 601; i < turn.rows.length; i++) { let d = turn.rows[i].psi - turn.rows[i - 1].psi; d = Math.atan2(Math.sin(d), Math.cos(d)); tot += d; } return tot; })()) / 20;
  ok('a full turn takes 10 to 16 s (wide and slow)', (2 * Math.PI) / rate > 10 && (2 * Math.PI) / rate < 16, r2((2 * Math.PI) / rate));
  const tr = fly(sp, aloft(sp, 300), 3, () => ({ turn: 1 }));
  ok('it answers late: under 20° of bank a second after the lean, over 30° after three', Math.abs(tr.rows[60].psi) < 0.2 && tr.s.bank > 0.52, { bankAfter3s: r2(tr.s.bank * 57.3) });
  // the vault: off flat ground at 8.5 m/s, forty degrees up. With its burst of beats that is a flight; without, a hop
  const vault = (beats: boolean) => {
    const s = aloft(sp, 1.1), v = 8.5, up = 40 * Math.PI / 180;
    s.vz = v * Math.cos(up); s.vy = v * Math.sin(up); s.theta = 0.3; s.open = 0.5; s.camber = 0.6;
    if (beats) { s.beatsLeft = 2; s.beatStrength = 1; }
    let top = 0, downAt = -1;
    const run = fly(sp, s, 10, beats ? beatsAt(1.5) : () => ({}));
    for (const x of run.rows) { top = Math.max(top, x.y); if (downAt < 0 && x.t > 0.3 && x.y < 0.8) downAt = x.t; }
    return { top, downAt, end: run.s.y };
  };
  const hop = vault(false), off = vault(true);
  ok('a vault alone is a hop: under 3.5 m up, and down again within three seconds', hop.top < 3.5 && hop.downAt > 0.5 && hop.downAt < 3, { top: r2(hop.top), down: r2(hop.downAt) });
  ok('a vault and its burst of beats is a flight: it never comes back down, and is 10 m up ten seconds on', off.downAt < 0 && off.end > 10, { end: r2(off.end) });
  // the slowest it flies: a full lean back does not stall it; the flare lets it fly slower still
  const back = fly(sp, aloft(sp, 300), 12, () => ({ pitch: 1 }));
  ok('a full lean back is its slowest clean flight, 9.7 to 10.5 m/s, and it does not stall', !back.s.stalled && back.s.airspeed > 9.7 && back.s.airspeed < 10.5 && Math.max(...back.rows.slice(120).map((x) => x.v)) < 12, r2(back.s.airspeed));
  const flared = fly(sp, aloft(sp, 300), 12, () => ({ pitch: 1, flare: 1 }));
  ok('flared and leaning back it flies at 8 to 9 m/s, sinking about a metre a second: the landing', !flared.s.stalled && flared.s.airspeed > 8 && flared.s.airspeed < 9 && flared.s.sink < 1.4, { v: r2(flared.s.airspeed), sink: r2(flared.s.sink) });
  // rough air troubles it more than it would a heavily loaded wing: a 3 m/s up-gust is a big share of its weight
  const dn = 0.5 * 1.2 * p.bestV * 3 * sp.aero.slope * sp.wingAreaM2 / (sp.massKg * G0);
  ok('a 3 m/s gust changes the load on its wing by more than half its weight', dn > 0.5, r2(dn));
}

// ---------------------------------------------------------------- monarch
{
  const sp = MONARCH, p = polarOf(sp);
  ok('monarch: 0.57 g on 31 cm² (Gibo & Pallett 1979): 1.7 to 1.9 N/m²', p.loading > 1.7 && p.loading < 1.9, r2(p.loading));
  const g = fly(sp, aloft(sp, 50), 20);
  const last = g.rows.slice(-300), v = mean(last.map((x) => x.v));
  const ratio = (g.rows.at(-1)!.z - g.rows[300].z) / (g.rows[300].y - g.rows.at(-1)!.y);
  ok('wings held open it glides at 2.4 to 3.0 m/s (measured 2.6; 3.0 assumed alive)', v > 2.4 && v < 3.0, r2(v));
  ok('  at 3.3 to 4 to 1 (measured 3.5 to 4)', ratio > 3.3 && ratio < 4, r2(ratio));
  // beats: the wings keep the insect's rate whatever the player's
  for (const hz of [0.5, 1, 2, 3]) {
    const b = fly(sp, aloft(sp, 50), 10, beatsAt(hz));
    // (count beats only while a burst is running)
    let running = 0; for (const x of b.rows) if (x.phase > 0) running++;
    const rate = b.s.beatCount / (running / 60);
    ok(`the player beats ${hz} a second: the wings beat ${sp.beat.hz} a second while they beat`, Math.abs(rate - sp.beat.hz) < 0.6, r2(rate));
  }
  const slow = fly(sp, aloft(sp, 50), 10, beatsAt(0.5)), fast = fly(sp, aloft(sp, 50), 10, beatsAt(2));
  ok('a faster rhythm is more bursts, not faster wings: four times the rhythm, about four times the wingbeats (until bursts join)', fast.s.beatCount > 3 * slow.s.beatCount && fast.s.beatCount <= 4.2 * slow.s.beatCount, { slow: slow.s.beatCount, fast: fast.s.beatCount });
  // the bob
  const c = fly(sp, aloft(sp, 50), 6, () => ({ hold: 1 }));
  const tail = c.rows.slice(-120);
  // take out the steady climb, leave the rise and fall of each beat
  const slope = (tail.at(-1)!.y - tail[0].y) / (tail.length - 1);
  const dev = tail.map((x, i) => x.y - (tail[0].y + slope * i));
  const bob = (Math.max(...dev) - Math.min(...dev)) / 2;
  ok('the body rises and falls with every beat: 3 to 8 mm (measured on monarchs: 4.9 mm)', bob > 0.003 && bob < 0.008, r3(bob));
  ok('under steady beating it cruises at 4 to 5 m/s (measured: 4.1 to 5)', mean(tail.map((x) => x.v)) > 4 && mean(tail.map((x) => x.v)) < 5, r2(mean(tail.map((x) => x.v))));
  ok('and it never goes faster than a few metres a second, even nose down', Math.max(...fly(sp, aloft(sp, 80), 10, () => ({ hold: 1, pitch: -1 })).rows.map((x) => x.v)) < 8.5);
  // heading
  const t = fly(sp, aloft(sp, 50), 2, () => ({ hold: 1, turn: 1 }));
  ok('it turns about 180° a second while its wings beat (measured on a white: about 185°/s)', Math.abs(t.s.psi) > 0 && (() => { let tot = 0; for (let i = 1; i < t.rows.length; i++) { let d = t.rows[i].psi - t.rows[i - 1].psi; d = Math.atan2(Math.sin(d), Math.cos(d)); tot += Math.abs(d); } return tot * 57.3 / 2; })() > 150, null);
  // a gust: what a breeze does to it against what it does to the pterosaur
  const push = (species: typeof sp, y: number) => {
    const calm = fly(species, aloft(species, y), 2);
    const gust = fly(species, aloft(species, y), 2, () => ({}), (tt, _s, a) => { if (tt > 0.5 && tt < 1.5) a.x = 2; return a; });
    return gust.s.x - calm.s.x;
  };
  const mb = push(sp, 50), pb = push(PTERANODON, 200);
  ok('a 2 m/s gust across its path for one second carries it 1.2 to 2 m sideways (the air carries it almost whole)', mb > 1.2 && mb < 2.05, r2(mb));
  ok('  the same gust moves the pterosaur a tenth as far in the same time', pb < 0.35 && pb > 0, r2(pb));
  ok('wings closed in the air it falls; opened again it flies', (() => { const f = fly(sp, aloft(sp, 50), 1.5, () => ({ fold: true, spread: 0 })); const y1 = f.s.y; const o = fly(sp, f.s, 3); return y1 < 50 - 3 && o.s.airspeed > 1.8 && Math.abs(o.s.vy) < 1.2; })());
  ok('every figure and every behaviour carries a grade and a source', Object.values(MF).every((f) => f.grade && f.source.length > 8) && MB.every((b) => b.grade && b.why.length > 8), { figures: Object.keys(MF).length, behaviours: MB.length });
}

// ---------------------------------------------------------------- two animals, one core: they are not the same flight
{
  const P = polarOf(PTERANODON), M = polarOf(MONARCH);
  ok('the pterosaur flies four times as fast as the butterfly glides', P.bestV > 3.5 * 2.7);
  ok('and turns four times more slowly at its tightest than the butterfly does at will', PTERANODON.control.turn === 'bank' && MONARCH.control.turn === 'yaw' && MONARCH.control.yawRate > 4 * (G0 * Math.tan(PTERANODON.control.bankMaxRad) / P.bestV));
  ok('the butterfly\'s beats carry its weight; the pterosaur\'s buy speed and height with muscle', MONARCH.beat.liftG > 1 && MONARCH.beat.burstW === 0 && PTERANODON.beat.liftG === 0 && PTERANODON.beat.burstW > 0);
  ok('their wing loadings differ fifty-fold', P.loading / M.loading > 45, r2(P.loading / M.loading));
}

// ---------------------------------------------------------------- the vault is given at every frame cadence
{
  // frame times as a browser gives them: a steady 60 (to the tenth of a millisecond and exactly), 120, 50, 30, 144, a
  // slowed machine, and a hitch in the middle of the wind-up
  const cadences: [string, number[]][] = [
    ['60 a second (16.7, 16.7, 16.6 ms)', [0.0167, 0.0167, 0.0166]], ['60 a second exactly', [1 / 60]], ['16.6, 16.7, 16.7 ms', [0.0166, 0.0167, 0.0167]],
    ['120 a second', [1 / 120]], ['8.3, 8.4, 8.3 ms', [0.0083, 0.0084, 0.0083]], ['50 a second', [1 / 50]], ['30 a second', [1 / 30]], ['144 a second', [1 / 144]],
    ['a slowed machine (50 ms)', [0.05]], ['a hitch (16.7, 100, 16.7 ms)', [0.0167, 0.1, 0.0167]], ['a quarter of a second in one frame', [0.25]],
  ];
  const bad: unknown[] = [], oldBad: string[] = [];
  for (const [name, pat] of cadences) for (let off = 0; off < pat.length; off++) {
    const c = { t: 0, pushed: false }; let pushes = 0, at = -1, flewBefore = false, T = 0, oldPushed = false, oldFlew = false;
    for (let i = 0; i < 400; i++) {
      const dt = pat[(i + off) % pat.length], r = vaultClock(c, dt);
      if (r === 'push') { pushes++; if (at < 0) at = c.t; }
      if (r === 'flying' && pushes === 0) flewBefore = true;
      // the test as it was written until 2026-12-20
      T += dt; if (T >= LAUNCH.windUp && !oldPushed && !oldFlew) { if (T - dt < LAUNCH.windUp) oldPushed = true; else oldFlew = true; }
    }
    if (pushes !== 1 || flewBefore || at < LAUNCH.windUp || at > LAUNCH.windUp + Math.max(...pat) + 1e-9) bad.push({ name, off, pushes, at: r3(at), flewBefore });
    if (oldFlew && !oldBad.includes(name)) oldBad.push(name);
  }
  ok('the vault\'s push is given once, on the first frame at or past the wind-up, at every frame cadence (60, 120, 50, 30 and 144 a second, a slowed machine, a hitch)', bad.length === 0, bad.slice(0, 3));
  ok('  as it was written before, a steady 60 frames a second never gave it (the Pteranodon gathered itself and dropped back onto its feet)', oldBad.includes('60 a second exactly') && oldBad.includes('60 a second (16.7, 16.7, 16.6 ms)'), oldBad);
}

done();
