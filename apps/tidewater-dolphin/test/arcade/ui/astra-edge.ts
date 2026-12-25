// The edge of the water (07 Glass, ui/astra-ui/logic.ts): a body heading out of the bay is told once, in time to
// turn; never while heading in; never for long; and it is said again only on a new approach.
import { ok, done } from '../_t';
import { EdgeWatch, EDGE_IN_M, EDGE_SAY_S, bearingErr, lineFor } from '../../../src/arcade/ui/astra-ui/logic';

const SIZE = 2048, LIMIT = SIZE / 2 - EDGE_IN_M; // 1000 m
const DT = 1 / 60;
/** swim from (x, z) on heading yaw at speed for `sec`, the limit holding the body as the simulation does */
function swim(w: EdgeWatch, s: { x: number; z: number }, yaw: number, speed: number, sec: number, size = SIZE): { firstOn: number | null; onFor: number; turned: boolean; distAtOn: number | null } {
  const lim = size / 2 - EDGE_IN_M;
  let firstOn: number | null = null, onFor = 0, turned = false, distAtOn: number | null = null;
  for (let t = 0; t < sec; t += DT) {
    s.x = Math.max(-lim, Math.min(lim, s.x + Math.sin(yaw) * speed * DT));
    s.z = Math.max(-lim, Math.min(lim, s.z + Math.cos(yaw) * speed * DT));
    w.step(DT, { x: s.x, z: s.z, yaw, speed, size });
    if (w.on) { onFor += DT; if (firstOn === null) { firstOn = t; distAtOn = w.dist; } }
    if (w.turned) turned = true;
  }
  return { firstOn, onFor, turned, distAtOn };
}

// ---- in the middle of the bay, nothing
{
  const w = new EdgeWatch(), r = swim(w, { x: 0, z: 0 }, 0.4, 6, 30);
  ok('a swimmer in the middle of the bay is told nothing', r.firstOn === null && !w.on);
}
// ---- heading out: told in time to turn
{
  const w = new EdgeWatch(), p = { x: 0, z: 800 }, r = swim(w, p, 0, 5, 40);
  ok('heading out at 5 m/s, the swimmer is told 60 m from the limit: twelve seconds of swimming', r.firstOn !== null && r.distAtOn !== null && r.distAtOn > 50 && r.distAtOn <= 60, { at: r.firstOn, dist: r.distAtOn });
}
{
  const w = new EdgeWatch(), p = { x: 0, z: 400 }, r = swim(w, p, 0, 9, 80);
  ok('at a burst of 9 m/s the telling comes sooner, 108 m out: still twelve seconds', r.distAtOn !== null && r.distAtOn > 95 && r.distAtOn <= 108, { dist: r.distAtOn });
}
// ---- never for long: a swimmer who presses on against the limit is told for ten seconds and then left alone
{
  const w = new EdgeWatch(), p = { x: 0, z: 900 }, r = swim(w, p, 0, 5, 90);
  ok('pressing on against the limit: said for ten seconds, then quiet, and not said again', Math.abs(r.onFor - EDGE_SAY_S) < 0.1 && !w.on && !r.turned && Math.abs(p.z - LIMIT) < 1e-6, { onFor: +r.onFor.toFixed(2), z: p.z });
}
// ---- a turn for home ends it, and is said
{
  const w = new EdgeWatch(), p = { x: 0, z: 900 };
  swim(w, p, 0, 5, 12);
  const was = w.on;
  const r = swim(w, p, Math.PI, 5, 3);
  ok('turning for home ends it within a second, as a turn back', was && !w.on && r.turned && r.onFor < 1, { onFor: +r.onFor.toFixed(2) });
  const r2 = swim(w, p, Math.PI, 5, 30);
  ok('and nothing is said on the way in', r2.firstOn === null);
}
// ---- slowing down while still heading out is not a turn back (found in the page on 2026-12-25: at 7 m/s the telling
// came 79 m out; the swimmer eased to 4 m/s, was no longer within twelve seconds of the limit, and was told
// "Back on course" while still heading out)
{
  const w = new EdgeWatch(), p = { x: 0, z: 880 };
  const fast = swim(w, p, 0, 7, 10);
  const was = w.on, at = w.dist;
  const slow = swim(w, p, 0, 3, 4);
  ok('eased from 7 to 3 m/s while still heading out: still told, and not told "back on course"', was && w.on && !slow.turned && fast.firstOn !== null, { toldAtM: +at.toFixed(0), afterM: +w.dist.toFixed(0), on: w.on, turned: slow.turned });
  const stop = swim(w, p, 0, 0.2, 3);
  ok('stopped dead, still facing out: no "back on course" either', !stop.turned);
  const back = swim(w, p, Math.PI, 3, 3);
  ok('a real turn for home then ends it as a turn back (unless its ten seconds were already up)', !w.on && (back.turned || fast.onFor + slow.onFor + stop.onFor >= EDGE_SAY_S - 0.1));
}
{
  // and the telling does not flicker on and off with the speed
  // (75 m from the limit: within twelve seconds of it at 7 m/s, and not at 4)
  const w = new EdgeWatch(), p = { x: 0, z: 925 };
  let starts = 0, prev = false;
  // (two seconds fast, two slow, for half a minute, hardly gaining on the limit)
  for (let i = 0; i < 60 * 30; i++) { const v = i % 240 < 120 ? 7 : 4; p.z = Math.min(LIMIT, p.z + v * DT * 0.02); w.step(DT, { x: p.x, z: p.z, yaw: 0, speed: v, size: SIZE }); if (w.on && !prev) starts++; prev = w.on; }
  ok('a swimmer whose speed swings between 4 and 7 m/s near the edge is told once, not again and again', starts === 1, { starts });
}
// ---- a slow turn (found in the page on 2026-12-25: a dolphin's half-turn by the held key takes about eight
// seconds; the ten seconds ran out mid-turn and the telling ended in silence as the turn completed)
{
  const w = new EdgeWatch(), p = { x: 0, z: 880 };
  swim(w, p, 0, 7, 8);                                   // told, and pressing on for a couple of seconds
  let turned = false, onAtEnd = true, t = 0;
  for (; t < 12 && !turned; t += DT) {                   // a half-turn at 0.4 rad/s, still swimming
    const yaw = Math.min(Math.PI, 0.4 * t);
    p.x += Math.sin(yaw) * 4 * DT; p.z = Math.min(LIMIT, p.z + Math.cos(yaw) * 4 * DT);
    w.step(DT, { x: p.x, z: p.z, yaw, speed: 4, size: SIZE });
    if (w.turned) turned = true; onAtEnd = w.on;
  }
  ok('a half-turn that takes eight seconds still ends as a turn back, when the body is facing home', turned && !onAtEnd && t > 3.5 && t < 6, { turnedAfterS: +t.toFixed(1) });
}
// ---- a WIDE turn at full speed (found in the page on 2026-12-25, second pass: the dolphin kept kicking at 7 m/s
// and took more than ten seconds to come about; the telling ended in silence two seconds before she faced home)
{
  const w = new EdgeWatch(), p = { x: 0, z: 870 };
  swim(w, p, 0, 7, 9);                                   // told at about 84 m, then seven seconds of pressing on
  const was = w.on;
  let turned = false, t = 0;
  for (; t < 30 && !turned && (w.on || t === 0); t += DT) {     // then a turn at 0.2 rad/s: nearly seven seconds before she is even side on
    const yaw = Math.min(Math.PI, 0.2 * t);
    p.x += Math.sin(yaw) * 7 * DT; p.z = Math.min(LIMIT, p.z + Math.cos(yaw) * 7 * DT);
    w.step(DT, { x: p.x, z: p.z, yaw, speed: 7, size: SIZE });
    if (w.turned) turned = true;
  }
  ok('a wide turn begun late still ends as a turn back: the clock does not run on a body that is coming about', was && turned && !w.on && t > 8 && t < 11, { turnedAfterS: +t.toFixed(1), stillOn: w.on });
}
{
  // the interface is turning the body for the player ("Turn back"): the clock stands however slowly the heading moves
  const w = new EdgeWatch(), p = { x: 0, z: 880 };
  swim(w, p, 0, 7, 9);
  let on = true;
  for (let t = 0; t < 12; t += DT) { w.step(DT, { x: p.x, z: p.z, yaw: 0.02 * t, speed: 7, size: SIZE, steered: true }); on = w.on; }
  ok('while the interface holds the turn key for the player the telling is not taken down, even before the heading has moved', on);
}
// ---- going along the edge after being told: not pressing on, not going home: said for six seconds, no more
{
  const w = new EdgeWatch(), p = { x: 0, z: 950 };
  swim(w, p, 0, 5, 2);
  const was = w.on;
  const along = swim(w, p, Math.PI / 2, 5, 20);
  // (six seconds of going along it, after the second or two in which the turn itself was still being read)
  ok('told, then swimming along the edge: it is taken down after about six seconds, without "back on course"', was && !w.on && !along.turned && along.onFor >= 6 && along.onFor < 8.5, { onFor: +along.onFor.toFixed(1) });
}
// ---- swimming along the edge, a few metres in: not out, so nothing
{
  const w = new EdgeWatch(), p = { x: -400, z: 980 }, r = swim(w, p, Math.PI / 2, 5, 60);
  ok('swimming along the edge, twenty metres in, is not heading out: nothing is said', r.firstOn === null, r);
}
// ---- drifting, not swimming: nothing
{
  const w = new EdgeWatch(), p = { x: 0, z: 990 }, r = swim(w, p, 0, 0.3, 20);
  ok('lying still near the edge is told nothing', r.firstOn === null);
}
// ---- said again only on a new approach
{
  const w = new EdgeWatch(), p = { x: 0, z: 930 };
  swim(w, p, 0, 5, 6);            // told
  swim(w, p, Math.PI, 5, 2);      // turned (two seconds in: not yet re-armed)
  const again = swim(w, p, 0, 5, 3);
  ok('a wobble back toward the edge two seconds after turning is not a new telling', again.firstOn === null, again);
  swim(w, p, Math.PI, 5, 6);      // heading home for six seconds
  const next = swim(w, p, 0, 5, 20);
  ok('after heading home for a while, a new approach is told again', next.firstOn !== null);
}
// ---- every side, and the corner
{
  const sides: [string, { x: number; z: number }, number][] = [['north', { x: 0, z: 900 }, 0], ['east', { x: 900, z: 0 }, Math.PI / 2], ['south', { x: 0, z: -900 }, Math.PI], ['west', { x: -900, z: 0 }, -Math.PI / 2], ['the corner', { x: 900, z: 900 }, Math.PI / 4]];
  for (const [name, p, yaw] of sides) { const w = new EdgeWatch(); ok(`told heading out to ${name}`, swim(w, p, yaw, 5, 30).firstOn !== null); }
}
// ---- the larger world: its own size decides
{
  const w = new EdgeWatch(), r = swim(w, { x: 0, z: 1500 }, 0, 6, 60, 8192);
  ok('in a world 8192 m across, 1500 m out is still the middle', r.firstOn === null);
  const w2 = new EdgeWatch(), r2 = swim(w2, { x: 0, z: 3900 }, 0, 6, 60, 8192);
  ok('and its own edge is told as the smaller world\'s is', r2.firstOn !== null && r2.distAtOn !== null && r2.distAtOn <= 72, { dist: r2.distAtOn });
}
// ---- no world, no heading: nothing, and it lets go
{
  const w = new EdgeWatch(), p = { x: 0, z: 950 };
  swim(w, p, 0, 5, 8);
  const was = w.on;
  w.step(DT, null);
  ok('with nothing to read (an aircraft in hand, no terrain) it lets go at once and says no turn', was && !w.on && !w.turned && w.dist === Infinity);
}
// ---- the way home
ok('the pier dead ahead is no turn; to the right is positive, to the left negative, behind is half a turn', Math.abs(bearingErr(0, 0, 0, 0, 50)) < 1e-9 && bearingErr(0, 0, 0, 50, 0) > 1.5 && bearingErr(0, 0, 0, -50, 0) < -1.5 && Math.abs(Math.abs(bearingErr(0, 0, 0, 0, -50)) - Math.PI) < 1e-9);
// ---- another owner's line, in the words for the way the player is playing
{
  const offer = 'Board the rowboat · Enter, or raise both arms · N for the next craft';
  ok('the fleet\'s offer with the keyboard: Enter, and N', lineFor(offer, 2) === 'Board the rowboat · Enter · N for the next craft');
  ok('the same offer to a standing body: raise both arms (the accessible way in, with no key)', lineFor(offer, 0) === 'Board the rowboat · Raise both arms · N for the next craft');
  ok('and to a seated one', lineFor('Tie up and step off · Enter, or raise both arms', 1) === 'Tie up and step off · Raise both arms');
  ok('a line with no such choice in it is said as its owner wrote it', lineFor('Flying speed: hold W to lift off', 0) === 'Flying speed: hold W to lift off' && lineFor('', 2) === '');
}
done();
