// Where the current's light goes (src/arcade/director/ribbon.ts) — 02 The Current's area.
//   npx tsx test/arcade/current/ribbon.ts
import { ok, done } from '../_t';
import { ribbon, LIGHT, type RibbonInput } from '../../../src/arcade/director/ribbon';
import { project, type Pt } from '../../../src/arcade/director/bay';
import { MOTES } from '../../../src/arcade/director/Lights.js';

interface Mote { x: number; y: number; z: number; size: number; r: number; g: number; b: number; soft: number }
const run = (inp: Partial<RibbonInput> & { line: Pt[] | null }): Mote[] => {
  const out: Mote[] = [];
  ribbon({ t: 0, sea: 0, height: () => 0, ...inp }, (x, y, z, size, r, g, b, soft) => out.push({ x, y, z, size, r, g, b, soft }));
  return out;
};
const straight: Pt[] = [{ x: 0, z: 0 }, { x: 0, z: 200 }];
const bent: Pt[] = [{ x: 0, z: 0 }, { x: 0, z: 60 }, { x: 50, z: 110 }, { x: 50, z: 200 }];
const surface = (m: Mote[]): Mote[] => m.filter((q) => q.y > -0.5);
const under = (m: Mote[]): Mote[] => m.filter((q) => q.y <= -0.5);

{
  ok('no line and no gate: no light', run({ line: null }).length === 0);
  const m = run({ line: bent });
  ok('a line gives light on the water and under it', surface(m).length > 20 && under(m).length > 10, { surface: surface(m).length, under: under(m).length });
  ok('the light on the water lies on the line (within its sideways wander)', surface(m).every((q) => project(bent, q).off <= 1.2), Math.max(...surface(m).map((q) => project(bent, q).off)));
  ok('the light under the water is a lane: a line either side of the way, 2.8 m off it', under(m).every((q) => { const o = project(bent, q).off; return o > 2.1 && o <= 2.9; }) && under(m).length % 2 === 0, [Math.min(...under(m).map((q) => project(bent, q).off)), Math.max(...under(m).map((q) => project(bent, q).off))]);
  ok('none is nearer than five metres to the player, none beyond the reach', m.every((q) => { const s = project(bent, q).s; return s >= 4.5 && s <= 116; }), [Math.min(...m.map((q) => project(bent, q).s)), Math.max(...m.map((q) => project(bent, q).s))]);
  ok('every mote has a size and a colour that can be drawn', m.every((q) => q.size > 0 && [q.r, q.g, q.b, q.soft].every((v) => Number.isFinite(v) && v >= 0)));
  // (a swimmer under the surface steers by the lane: looked at from the chase camera on 2026-12-09)
  {
    const us = under(m).map((q) => ({ s: project(bent, q).s, g: q.g }));
    const nearest = us.filter((u) => u.s < Math.min(...us.map((x) => x.s)) + 1);
    ok('the lane starts about five metres ahead, and its nearest lights are never faint: at least a quarter as bright as its brightest', nearest.length === 2 && nearest[0].s >= 4 && nearest[0].s < 10 && nearest.every((u) => u.g >= 0.25 * Math.max(...us.map((x) => x.g))), { at: +nearest[0].s.toFixed(1), g: +nearest[0].g.toFixed(2), brightest: +Math.max(...us.map((x) => x.g)).toFixed(2) });
    ok('it is drawn no further than the water lets it be seen (64 m), a light every four metres', Math.max(...us.map((u) => u.s)) <= 66 && us.length >= 24 && us.length <= 32, { furthest: Math.round(Math.max(...us.map((u) => u.s))), lights: us.length });
  }
  ok('the light under the water is about two metres down, the light on it rides above the surface', under(m).every((q) => q.y < -1.2 && q.y > -3) && surface(m).every((q) => q.y > 0.3 && q.y < 0.6));
  ok('the reach can be shortened', Math.max(...run({ line: straight, reach: 40 }).map((q) => q.z)) <= 40.01);
  const lifted = run({ line: straight, height: (s) => (s < 50 ? 0.8 : -0.4) });
  ok('the light on the water rides the water it is given', surface(lifted).filter((q) => q.z < 49).every((q) => q.y > 1.1) && surface(lifted).filter((q) => q.z > 51).every((q) => q.y < 0.2));
}

// ---- fixed in the world: the player swims past the light, it does not keep its distance from them
{
  // the same leg, seen from 0 m along it and from 7.3 m along it (the line handed over is what is left of the leg)
  const a = surface(run({ line: straight, s0: 0 }));
  const b = surface(run({ line: [{ x: 0, z: 7.3 }, { x: 0, z: 200 }], s0: 7.3 }));
  const places = (m: Mote[]): number[] => m.map((q) => Math.round(q.z * 100) / 100);
  const shared = places(b).filter((z) => places(a).includes(z));
  ok('as the player moves up the leg the motes stay where they were', shared.length >= places(b).length - 6 && shared.length > 20, { a: places(a).slice(0, 4), b: places(b).slice(0, 4), shared: shared.length, of: places(b).length });
  // and over time they do not drift along the line: only their brightness and size change
  const t0 = surface(run({ line: straight, t: 10 })), t1 = surface(run({ line: straight, t: 10.5 }));
  ok('over time a mote stays put on the line (it bobs; it does not travel)', t0.length === t1.length && t0.every((q, i) => Math.abs(q.z - t1[i].z) < 1e-9 && Math.abs(q.x - t1[i].x) < 1e-9));
  ok('what moves is a pulse of brightness', t0.some((q, i) => Math.abs(q.size - t1[i].size) > 0.05));
  // the pulse runs away from the player; against the tide it runs toward them
  // (times chosen so that the crest of the pulse lies inside the stretch looked at)
  const peakAt = (t: number, flow: 1 | -1): number => { const m = surface(run({ line: straight, t, flow, reach: 110 })).filter((q) => q.z > 20 && q.z < 60); return m.reduce((best, q) => (q.size > best.size ? q : best), m[0]).z; };
  const fwd = peakAt(1.7, 1) - peakAt(1.5, 1), back = peakAt(1.7, -1) - peakAt(1.5, -1);
  ok('the pulse runs up the current, away from the player', fwd > 0 && fwd < 6, fwd);
  ok('against the tide it runs toward the player', back < 0 && back > -6, back);
  // a line drawn to something (a gate): fixed by its distance from that
  const g0 = surface(run({ line: [{ x: 0, z: 0 }, { x: 0, z: 80 }], fromEnd: true }));
  const g1 = surface(run({ line: [{ x: 0, z: 6.1 }, { x: 0, z: 80 }], fromEnd: true }));
  const far0 = places(g0).filter((z) => z > 20), far1 = places(g1).filter((z) => z > 20);
  ok('light leading to a gate is fixed by its distance from the gate', far1.every((z) => far0.includes(z)) && far1.length > 10, { far0: far0.slice(-3), far1: far1.slice(-3) });
}

// ---- a rest is gentler; an event's course is its own colour
{
  const sum = (m: Mote[]): number => m.reduce((s, q) => s + q.r + q.g + q.b, 0);
  ok('in a rest the light is gentler', sum(surface(run({ line: straight, resting: true }))) < sum(surface(run({ line: straight }))) * 0.8);
  const race = surface(run({ line: straight, racing: true })), easy = surface(run({ line: straight }));
  const hue = (m: Mote[]): number => m.reduce((s, q) => s + q.r, 0) / m.reduce((s, q) => s + q.g, 0);
  ok('an event\'s course is lit in its own colour', Math.abs(hue(race) - LIGHT.racing[0] / LIGHT.racing[1]) < 0.02 && Math.abs(hue(easy) - LIGHT.surface[0] / LIGHT.surface[1]) < 0.02, [hue(race), hue(easy)]);
}

// ---- gates
{
  const gate = { x: 0, z: 100, psi: 0, width: 12, open: true, gather: 1 };
  const open = run({ line: null, gate });
  const posts = open.filter((q) => Math.abs(Math.abs(q.x) - 6) < 0.01), across = open.filter((q) => Math.abs(q.x) < 5.9);
  ok('an open gate: light climbing both posts (and down them under the water), and a line of it across between them', posts.length === 20 && posts.filter((q) => q.y < 0).length === 6 && across.length === 9 && across.every((q) => Math.abs(q.z - 100) < 0.01 && q.y < 0.6) && Math.max(...posts.map((q) => q.y)) > 3.5, { posts: posts.length, across: across.length });
  const shut = run({ line: null, gate: { ...gate, open: false, gather: 0 } });
  ok('a gate that has not begun to gather: low light at the posts, nothing across', shut.length === 20 && shut.every((q) => Math.abs(Math.abs(q.x) - 6) < 0.01) && Math.max(...shut.map((q) => q.y)) < 1.8, { n: shut.length, top: Math.max(...shut.map((q) => q.y)) });
  const half = run({ line: null, gate: { ...gate, open: false, gather: 0.5 } });
  ok('as it gathers the light climbs and begins to cross', half.length > shut.length && Math.max(...half.map((q) => q.y)) > Math.max(...shut.map((q) => q.y)));
  const b = (m: Mote[]): number => m.reduce((s, q) => s + q.r + q.g + q.b, 0) / m.length;
  ok('an open gate is brighter than one still gathering', b(open) > b(shut) * 1.5);
  const turned = run({ line: null, gate: { ...gate, psi: Math.PI / 2 } });
  ok('the gate stands across the way one passes through it', turned.every((q) => Math.abs(q.x) < 0.01) && turned.some((q) => Math.abs(q.z - 106) < 0.01) && turned.some((q) => Math.abs(q.z - 94) < 0.01));
  const all = run({ line: bent, gate });
  ok('a full ribbon and a gate fit in the pool of motes', all.length <= MOTES && all.length > 80, { motes: all.length, pool: MOTES });
}
done();
