// The real site (Tidewater 19): the drowned temple as the scenery additions place it on the island this
// tree builds, its real triangles, the additions' own max-height field, and the solid volumes beside it.
// "Compare rendered geometry with active collision data before choosing a remedy."
import { ok, done } from '../_t';
import { buildWorld, solidsFor } from './_world';
import { SolidBuilder } from '../../../src/arcade/underwater/build';
import { ruinsOf } from '../../../src/arcade/underwater/site';
import { SOLID } from '../../../src/arcade/underwater/solids';

const r2 = (v: number): number => Math.round(v * 100) / 100;
const w = await buildWorld();
const P = w.additions.placed.drownedTemple!;
const t0 = Date.now();
const { set, grids } = solidsFor(w);
const buildMs = Date.now() - t0;
const n = { x: 0, y: 0, z: 0 };
console.log(`# world: ${w.name}`);

ok('the site is placed: the temple, the ruined wall and standing columns', !!P.temple && !!P.ruin && (P.columns ?? []).length >= 3, { temple: P.temple, ruin: P.ruin, columns: (P.columns ?? []).length });
const tris = grids.reduce((a, g) => a + g.tris, 0), cells = grids.reduce((a, g) => a + g.d.length, 0);
ok('every solid instance of every category has a volume, from the triangles drawn up close', grids.length >= 30 && tris > 100000, { grids: grids.length, triangles: tris, cells, megabytes: r2(set.bytes / 1e6), builtInMs: buildMs, slowestMs: Math.round(Math.max(...grids.map((g) => g.ms))) });

// ---- what the max-height field hides, instance by instance: water the field calls solid that the triangles leave open
// to a body (0.45 m clear of stone and of the bed), per model
const field = w.additions.categories.get('drownedTemple')!.field!;
const hidden: Record<string, { m3: number; n: number; tallest: number }> = {};
for (const g of grids.filter((x) => x.id.startsWith('drownedTemple/'))) {
  const model = g.id.split('/')[1]!.split('#')[0]!;
  let vol = 0, tallest = 0;
  const c = g.cell;
  for (let k = 0; k < g.nz; k++) for (let i = 0; i < g.nx; i++) {
    const x = g.ox + i * c, z = g.oz + k * c;
    const top = field.at(x, z), bed = w.bareGround(x, z);
    if (!(top > bed + 0.5)) continue;
    let col = 0;
    for (let j = 0; j < g.ny; j++) {
      const y = g.oy + j * c;
      if (y < bed + 0.45 || y > top) continue;
      if (set.sample(x, y, z) >= 0.45) col++;
    }
    vol += col * c * c * c; tallest = Math.max(tallest, col * c);
  }
  const h = hidden[model] ?? (hidden[model] = { m3: 0, n: 0, tallest: 0 });
  h.m3 += vol; h.n++; h.tallest = Math.max(h.tallest, tallest);
}
const table = Object.fromEntries(Object.entries(hidden).map(([k, v]) => [k, `${r2(v.m3 / v.n)} m3 each (${v.n}), tallest closed column of water ${r2(v.tallest)} m`]));
console.log('# water the max-height field closes that a body fits in, by model:');
for (const k in table) console.log(`#   ${k.padEnd(16)} ${table[k]}`);
ok('the temple: the field closes more than 150 m3 of water under its roof that a body fits in', (hidden.temple?.m3 ?? 0) > 150 && (hidden.temple?.tallest ?? 0) > 3, { m3: r2(hidden.temple?.m3 ?? 0), tallestM: r2(hidden.temple?.tallest ?? 0) });
ok('a standing column: the field closes next to none (it is a pillar; what was wrong there is the way it was met)', (hidden.column?.m3 ?? 9) / (hidden.column?.n ?? 1) < 1, { m3Each: r2((hidden.column?.m3 ?? 0) / (hidden.column?.n ?? 1)) });

// ---- the temple, at its own depth
const T = P.temple!, floor = w.bareGround(T.x, T.z);
const roofY = set.ceilingAbove(T.x, floor + 1, T.z, 12);
ok('under the temple roof there is more than four metres of open water over the floor', roofY - floor > 4 && roofY - floor < 6.5, { floorY: r2(floor), roofUndersideY: r2(roofY), headroomM: r2(roofY - floor), fieldSaysSolidUpTo: r2(field.at(T.x, T.z)) });
const ruins = ruinsOf(P as never, w.bareGround, true) as { temple: { in: { x: number; z: number }; out: { x: number; z: number } }; columns: number[][] };
let least = Infinity;
for (let k = 0; k <= 60; k++) { const a = k / 60; const x = ruins.temple.in.x + (ruins.temple.out.x - ruins.temple.in.x) * a, z = ruins.temple.in.z + (ruins.temple.out.z - ruins.temple.in.z) * a; least = Math.min(least, set.sample(x, floor + 1.6, z), set.sample(x, floor + 2.4, z)); }
ok('the way through it (in by the gap that faces the colonnade, out opposite) is clear for a body', least >= 0.6, { leastWaterToStoneM: r2(least) });
// a ring through its pillars, two metres up: eight pillars of stone and eight gaps of water (the ring's radius is found, not assumed)
{
  let best = { r: 0, runs: 0, stone: 0 };
  for (let r = 3.4; r <= 5.3; r += 0.1) {
    let runs = 0, prev = set.sample(T.x + Math.sin(-0.01) * r, floor + 2.2, T.z + Math.cos(-0.01) * r) < 0, stone = 0;
    for (let k = 0; k < 360; k++) { const a = (k * Math.PI) / 180; const st = set.sample(T.x + Math.sin(a) * r, floor + 2.2, T.z + Math.cos(a) * r) < 0; if (st) stone++; if (st && !prev) runs++; prev = st; }
    if (stone > best.stone) best = { r, runs, stone };
  }
  const gapDeg = (360 - best.stone) / 8, gapM = (gapDeg * Math.PI / 180) * best.r;
  ok('a ring through its pillars two metres up: eight of them, with gaps a body fits through between', best.runs === 8 && gapM > 1.6, { pillars: best.runs, ringRadiusM: r2(best.r), degreesOfStone: best.stone, gapBetweenPillarsM: r2(gapM) });
}
// ---- what is stone right through is stone right through (the bed seals a scan with no bottom); what is a
// shell with holes in it (a scan) is a wall all the same. Along a line from 3 m above each instance to
// its middle: stone is crossed. (An instance whose middle is under the sand is the bed's business.)
{
  const rows: Record<string, string> = {};
  let allWalled = true;
  for (const id of ['column', 'slab', 'rock_cluster', 'rock_tall', 'boulder_layered', 'rock_slab', 'rock_lump', 'statue_head', 'temple', 'ruin_wall']) {
    const recs = P.models![id] ?? [];
    let above = 0, solidHeart = 0, walled = 0;
    for (const r of recs) {
      const c = r.center;
      if (c.y < w.bareGround(c.x, c.z) + 0.3) continue;
      above++;
      if (set.sample(c.x, c.y, c.z) < 0) solidHeart++;
      let m = Infinity;
      for (let k = 0; k <= 40; k++) m = Math.min(m, set.sample(c.x, c.y + (r.radius + 1) * (1 - k / 40), c.z));
      if (m < 0.13) walled++;
    }
    rows[id] = `${recs.length} placed, ${above} with their middle above the sand: ${solidHeart} stone at heart, ${walled} met from above`;
    if (id !== 'temple' && id !== 'ruin_wall' && walled !== above) allWalled = false;
  }
  for (const k in rows) console.log(`#   ${k.padEnd(16)} ${rows[k]}`);
  const heart = (id: string): number => (P.models![id] ?? []).filter((r) => r.center.y >= w.bareGround(r.center.x, r.center.z) + 0.3 && set.sample(r.center.x, r.center.y, r.center.z) < 0).length;
  ok('every column, slab, rock and the carved head is met from above (none can be swum into)', allWalled, rows);
  ok('the standing columns, the rock clusters, the tall rocks and the layered boulder are stone at heart', heart('rock_cluster') === 2 && heart('rock_tall') === 2 && heart('boulder_layered') === 1 && heart('column') >= 4, { column: heart('column'), cluster: heart('rock_cluster'), tall: heart('rock_tall') });
}
// ---- a standing column from the side, at half its height: stone, with water a body's width away
{
  const c0 = ruins.columns[0]!;
  const bed = w.bareGround(c0[0]!, c0[1]!);
  ok('a standing column at half height: stone in it, open water 1.2 m beside it', set.sample(c0[0]!, bed + 2.8, c0[1]!) < 0 && set.sample(c0[0]! + 1.2, bed + 2.8, c0[1]!) > 0.45, { at: c0, inIt: r2(set.sample(c0[0]!, bed + 2.8, c0[1]!)), beside: r2(set.sample(c0[0]! + 1.2, bed + 2.8, c0[1]!)) });
  ok('…and over its top, open water (the field and the volume agree there)', set.sample(c0[0]!, field.at(c0[0]!, c0[1]!) + 1.0, c0[1]!) > 0.6);
}

// ---- built a little at a time, a structure at a time, with no gap and no double
{
  const isSolid = (id: string) => w.solidIds.has(id);
  let clock = 0;
  const b = new SolidBuilder(w.additions as never, w.terrain, w.reef, isSolid, ['drownedTemple', 'wreck'], () => (clock += 0.4));
  const col = ruins.columns[0]!;
  const fieldTop = field.at(col[0]!, col[1]!);
  ok('before anything is built the bed still includes the category\'s own height field (nothing is unmet)', b.ground(col[0]!, col[1]!) === fieldTop && b.set.sample(col[0]!, fieldTop - 2, col[1]!) === SOLID.FAR, { groundAtColumn: r2(b.ground(col[0]!, col[1]!)) });
  // (2026-12-22: a structure's volume is in use the moment it is built, not when its whole category is: coldstart.ts)
  let slices = 0, sawEarly = false, neitherOrBoth = 0;
  while (!b.done.has('drownedTemple')) {
    b.step(3); slices++;
    const byVolume = b.set.sample(col[0]!, fieldTop - 2, col[1]!) < 0, byField = b.ground(col[0]!, col[1]!) === fieldTop;
    if (byVolume === byField) neitherOrBoth++;
    if (byVolume && !b.done.has('drownedTemple')) sawEarly = true;
    if (slices > 5000) break;
  }
  ok('while the temple\'s structures are being built: at a column its field answers until its own volume is built and its volume from then on, before the rest of its category is built; at every visit one of the two, never both, never neither', sawEarly && neitherOrBoth === 0 && slices > 3, { visits: slices, neitherOrBoth });
  ok('the moment all of the category is built: its volumes answer and its field no longer counts as bed (met once, not twice)', b.set.sample(col[0]!, fieldTop - 2, col[1]!) < 0 && b.ground(col[0]!, col[1]!) < fieldTop - 3, { groundAtColumn: r2(b.ground(col[0]!, col[1]!)), bare: r2(w.bareGround(col[0]!, col[1]!)) });
  while (!b.ready) b.step(3);
  ok('all of it built in slices is what is built in one go', b.set.grids.length === grids.length && b.total === grids.length && b.set.grids.every((g) => { const o = grids.find((x) => x.id === g.id)!; return o && o.d.length === g.d.length && o.inside === g.inside; }), { grids: b.set.grids.length });
  // a category switched off in the Play tab: gone from the volumes AND from the bed
  w.additions.enabled.drownedTemple = false;
  b.syncEnabled();
  ok('the category switched off: no volume, no field, the bare bed (no invisible barrier)', b.set.sample(col[0]!, fieldTop - 2, col[1]!) === SOLID.FAR && b.ground(col[0]!, col[1]!) === w.bareGround(col[0]!, col[1]!));
  w.additions.enabled.drownedTemple = true;
  b.syncEnabled();
  ok('…and switched on again it is back', b.set.sample(col[0]!, fieldTop - 2, col[1]!) < 0);
  // a category whose models never loaded (?noAdditions, a failed download): no jobs, and its field is null in the page
  const none = new SolidBuilder({ categories: new Map([['drownedTemple', { def: { id: 'drownedTemple' }, field: null, models: [] }]]), enabled: { drownedTemple: true } } as never, w.terrain, w.reef, isSolid);
  ok('a site whose models never loaded: nothing to build, ready at once, the bed is the bare bed', none.ready && none.total === 0 && none.ground(T.x, T.z) === w.bareGround(T.x, T.z));
}
ok('a question about stone costs tens of nanoseconds', (() => { const t = Date.now(); let a = 0; for (let k = 0; k < 300000; k++) a += set.sample(T.x + (k % 100) * 0.1 - 5, floor + 2, T.z + (k % 77) * 0.13 - 5, n); return (Date.now() - t) * 1e6 / 300000 < 500 && a !== 0; })());
done();
