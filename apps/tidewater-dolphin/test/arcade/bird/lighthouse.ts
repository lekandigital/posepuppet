// The lighthouse's rail as a perch (src/arcade/craft/bird/butterfly/lighthouse.ts), held to the
// model file the scenery draws (public/models/additions/lighthouse.glb): where the rail's top is,
// that there is open walkway behind it and open air in front, and that the butterfly's home is
// found from the scenery's own placement record in any world, with the flowers when there is none.
//   npx tsx test/arcade/bird/lighthouse.ts
import { readFileSync } from 'node:fs';
import { ok, done } from '../_t';
import { RAIL, HOUSE_BOX, railPerches, homeSide, houseCorners, lighthousePlaced, lighthouseHome, insideTower, insideWalls, toWorld, axisOf, type Placed } from '../../../src/arcade/craft/bird/butterfly/lighthouse';
import { Perches } from '../../../src/arcade/craft/bird/butterfly/flowers';
import { LIFT_OFF_S, CLEAR_M } from '../../../src/arcade/craft/bird/butterfly/Butterfly';
import { flightStep } from '../../../src/arcade/craft/bird/core/flight';
import { newFlight, noIntent, seeded, stillAir } from '../../../src/arcade/craft/bird/core/types';
import { MONARCH } from '../../../src/arcade/craft/bird/butterfly/species';
import { r3 } from './_fly';

// ---- the model file: its most detailed mesh, as triangles in the model's frame
const glb = readFileSync(new URL('../../../public/models/additions/lighthouse.glb', import.meta.url));
const jsonLen = glb.readUInt32LE(12), gltf = JSON.parse(glb.subarray(20, 20 + jsonLen).toString()) as { nodes: { name: string; mesh?: number; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[] }[]; meshes: { primitives: { attributes: { POSITION: number }; indices: number }[] }[]; accessors: { bufferView: number; byteOffset?: number; componentType: number; count: number; type: string }[]; bufferViews: { byteOffset?: number; byteStride?: number }[] };
const bin = glb.subarray(20 + jsonLen + 8);
function read(i: number): number[][] {
  const a = gltf.accessors[i], v = gltf.bufferViews[a.bufferView], off = (v.byteOffset ?? 0) + (a.byteOffset ?? 0), n = a.type === 'VEC3' ? 3 : 1;
  const size = a.componentType === 5126 || a.componentType === 5125 ? 4 : a.componentType === 5123 ? 2 : 1, stride = v.byteStride || n * size, out: number[][] = [];
  for (let k = 0; k < a.count; k++) { const r: number[] = []; for (let c = 0; c < n; c++) { const o = off + k * stride + c * size; r.push(a.componentType === 5126 ? bin.readFloatLE(o) : a.componentType === 5125 ? bin.readUInt32LE(o) : a.componentType === 5123 ? bin.readUInt16LE(o) : bin.readUInt8(o)); } out.push(r); }
  return out;
}
const lod0 = gltf.nodes.find((n) => n.name === 'LOD0')!;
ok('the model file has its detailed mesh, with no transform of its own', !!lod0 && lod0.mesh !== undefined && !lod0.matrix && (!lod0.rotation || lod0.rotation.every((v, i) => Math.abs(v - (i === 3 ? 1 : 0)) < 1e-6)) && (!lod0.scale || lod0.scale.every((v) => Math.abs(v - 1) < 1e-6)) && (!lod0.translation || lod0.translation.every((v) => Math.abs(v) < 1e-6)));
const tris: number[][][] = [];
for (const p of gltf.meshes[lod0.mesh!].primitives) { const P = read(p.attributes.POSITION), I = read(p.indices); for (let k = 0; k < I.length; k += 3) tris.push([P[I[k][0]], P[I[k + 1][0]], P[I[k + 2][0]]]); }
/** the highest surface under a point of the model, below `under` */
function top(x: number, z: number, under = 15): number {
  let best = -Infinity;
  for (const [a, b, c] of tris) {
    const d = (b[2] - c[2]) * (a[0] - c[0]) + (c[0] - b[0]) * (a[2] - c[2]);
    if (Math.abs(d) < 1e-12) continue;
    const u = ((b[2] - c[2]) * (x - c[0]) + (c[0] - b[0]) * (z - c[2])) / d, v = ((c[2] - a[2]) * (x - c[0]) + (a[0] - c[0]) * (z - c[2])) / d, w = 1 - u - v;
    if (u < -1e-6 || v < -1e-6 || w < -1e-6) continue;
    const y = u * a[1] + v * b[1] + w * c[1];
    if (y > best && y < under) best = y;
  }
  return best;
}
const at = (k: number, r: number): [number, number] => { const b = (k / RAIL.sides) * Math.PI * 2; return [RAIL.axisX + Math.sin(b) * r, RAIL.axisZ + Math.cos(b) * r]; };
const sides = Array.from({ length: RAIL.sides }, (_, k) => k);

// ---- the rail, where this file says it is
ok('on each of the eight sides the rail\'s top is under the perch, within a centimetre', sides.every((k) => Math.abs(top(...at(k, RAIL.r)) - RAIL.y) < 0.01), sides.map((k) => r3(top(...at(k, RAIL.r)))));
const ring = (k: number, r: number, offDeg: number): [number, number] => { const b = (k / RAIL.sides) * Math.PI * 2 + offDeg / 57.2958; return [RAIL.axisX + Math.sin(b) * r, RAIL.axisZ + Math.cos(b) * r]; };
ok('  its top is five centimetres wide there (two either side of the perch are still rail, within 3 cm of height)', sides.every((k) => Math.abs(top(...at(k, RAIL.r - 0.02)) - RAIL.y) < 0.03 && Math.abs(top(...at(k, RAIL.r + 0.02)) - RAIL.y) < 0.03));
ok('  the rail is a ring: sixty centimetres either way round it from the perch is the same rail (room for wings ten centimetres across)', sides.every((k) => [-12, -6, 6, 12].every((deg) => Math.abs(top(...ring(k, RAIL.r, deg)) - RAIL.y) < 0.03)));
ok('  its posts stand midway between the perches and rise above it (a perch is never on a post)', sides.every((k) => top(...ring(k, RAIL.r, 22.5)) > RAIL.y + 0.1), sides.map((k) => r3(top(...ring(k, RAIL.r, 22.5)))));
ok('behind it is the walkway\'s deck (where the chase camera hangs): from the deck\'s edge in to the glass, nothing above the deck but the roof three metres up', sides.every((k) => [RAIL.deckR - 0.04, 2.55, 2.45].every((r) => Math.abs(top(...at(k, r)) - RAIL.deckY) < 0.03)), sides.map((k) => r3(top(...at(k, 2.55)))));
ok('in front of it is open air: the nearest thing under a point half a metre out is five metres down or more', sides.every((k) => top(...at(k, RAIL.r + 0.5)) < RAIL.y - 5), sides.map((k) => r3(top(...at(k, RAIL.r + 0.5)))));
ok('the place this file calls the house\'s is the one with a roof under it', sides.filter((k) => top(...at(k, RAIL.r + 1.5)) > 7).join() === String(RAIL.houseSide), sides.map((k) => r3(top(...at(k, RAIL.r + 1.5)))));
ok('the lantern\'s glass and the roof\'s eave are where it says', sides.every((k) => top(...at(k, RAIL.glassR - 0.08), 17) > RAIL.y + 1 && top(...at(k, RAIL.glassR + 0.2), 17) < RAIL.y && top(...at(k, RAIL.eaveR - 0.12), 18) > RAIL.eaveY - 0.1 && top(...at(k, RAIL.eaveR + 0.12), 18) < RAIL.y), sides.map((k) => r3(top(...at(k, RAIL.glassR - 0.08), 17))));

// ---- in the world: the scenery's own transform (turn about y, scale)
const P: Placed = { x: 222, y: 21.5, z: 132, yaw: 1.1, s: 1 };
const rail = railPerches(P);
{
  const a = axisOf(P);
  ok('eight perches, each the rail\'s radius from the tower\'s axis and the rail\'s height above its base', rail.length === 8 && rail.every((q) => Math.abs(Math.hypot(q.x - a.x, q.z - a.z) - RAIL.r) < 1e-6 && Math.abs(q.y - (P.y + RAIL.y)) < 1e-9));
  ok('each faces straight out from the tower', rail.every((q) => { const d = Math.hypot(q.x - a.x, q.z - a.z); return Math.abs(Math.sin(q.psi) - (q.x - a.x) / d) < 1e-6 && Math.abs(Math.cos(q.psi) - (q.z - a.z) / d) < 1e-6; }));
  ok('a point of the model turns with the yaw as the scenery turns it (x to x cos + z sin, z to z cos − x sin)', (() => { const w = toWorld({ x: 0, y: 0, z: 0, yaw: Math.PI / 2, s: 2 }, 1, 3, 0); return Math.abs(w.x) < 1e-9 && Math.abs(w.z + 2) < 1e-9 && w.y === 6; })());
  ok('they are named for what they are', rail.every((q, k) => q.on === 'lighthouse' && q.plant === 'lighthouse rail' && q.plantIndex === k && q.tilt === 0));
}
// ---- which side it lives on
{
  const a = axisOf(P);
  for (const deg of [0, 70, 150, 200, 290]) {
    const t = { x: a.x + Math.sin(deg / 57.2958) * 160, z: a.z + Math.cos(deg / 57.2958) * 160 }, h = homeSide(rail, t);
    const off = Math.abs(Math.atan2(Math.sin(h.psi - deg / 57.2958), Math.cos(h.psi - deg / 57.2958))) * 57.2958;
    ok(`flowers on a bearing of ${deg}°: it sits on a side that looks that way (within 50°), never the one over the house`, off < 50 && h.plantIndex !== RAIL.houseSide, { side: h.plantIndex, off: Math.round(off) });
  }
  const house = rail[RAIL.houseSide], over = { x: house.x + Math.sin(house.psi) * 100, z: house.z + Math.cos(house.psi) * 100 };
  ok('flowers straight out over the keeper\'s house: a side next to that one', [RAIL.houseSide - 1, RAIL.houseSide + 1].includes(homeSide(rail, over).plantIndex));
  ok('no flowers anywhere: the side opposite the house', homeSide(rail, null).plantIndex === (RAIL.houseSide + 4) % 8);
}
// ---- found from the scenery's record; absent or switched off, there is none
{
  const rec = { asset: 'lighthouse', position: [222, 21.5, 132], rotationYXZ: [1.1, 0, 0], scale: [1, 1, 1] };
  const add = (enabled: boolean, records: unknown[]) => ({ enabled: { headland: enabled }, manifest: () => ({ records }) });
  const got = lighthousePlaced(add(true, [{ asset: 'shrub_03', position: [0, 0, 0] }, rec]));
  ok('the lighthouse is read from the scenery\'s manifest: its place, its yaw, its scale', !!got && got.x === 222 && got.y === 21.5 && got.z === 132 && got.yaw === 1.1 && got.s === 1);
  ok('the headland switched off: no lighthouse', lighthousePlaced(add(false, [rec])) === null);
  ok('no scenery additions at all (the original Tidewater), or none placed in this world: none', lighthousePlaced(null) === null && lighthousePlaced(undefined) === null && lighthousePlaced(add(true, [])) === null);
  ok('a manifest that throws, or a lighthouse that is not upright: none (the perches would be wrong)', lighthousePlaced({ manifest: () => { throw new Error('not yet'); } }) === null && lighthousePlaced(add(true, [{ ...rec, rotationYXZ: [1.1, 0.2, 0] }])) === null);
  ok('an older manifest that is a plain list is read too', !!lighthousePlaced({ manifest: () => [rec] }));
}
// ---- its home with flowers about: the rail added to what it can settle on, the side toward the nearest plant
{
  const flowers = new Perches([{ x: 217, y: 18.6, z: -30, s: 1, yaw: 0 }, { x: -10, y: 5.6, z: -133, s: 1, yaw: 2 }], []);
  const L = lighthouseHome(flowers.all, P);
  ok('the nearest flowers are the plant 160 m off, not the garden across the bay', !!L.toward && L.toward.d > 150 && L.toward.d < 172, L.toward && r3(L.toward.d));
  const want = Math.atan2(L.toward!.x - L.perch.x, L.toward!.z - L.perch.z);
  ok('it lives on a side that looks toward them', Math.abs(Math.atan2(Math.sin(L.perch.psi - want), Math.cos(L.perch.psi - want))) < 0.9 && L.perch.plantIndex !== RAIL.houseSide, L.perch.plantIndex);
  flowers.setExtras(L.rail);
  const h = L.perch, fx = Math.sin(h.psi), fz = Math.cos(h.psi);
  const back = flowers.aimed(h.x + fx * 2, h.y + 0.2, h.z + fz * 2, -fx, -fz);
  ok('flying back at the rail from two metres out, wings drawn in: the rail is what it settles on', !!back && back.perch === h);
  ok('  but not while that perch is the one it has just left', flowers.aimed(h.x + fx * 0.5, h.y + 0.3, h.z + fz * 0.5, fx, fz, h) === null || flowers.aimed(h.x + fx * 0.5, h.y + 0.3, h.z + fz * 0.5, fx, fz, h)!.perch !== h);
  flowers.setExtras([]);
  ok('the lighthouse gone: the rail is nowhere to settle', flowers.aimed(h.x + fx * 2, h.y + 0.2, h.z + fz * 2, -fx, -fz) === null);
}
// ---- the walls
{
  ok('a perch, the camera behind it (0.3 m back, 0.13 m up) and a point a metre out are all outside the stonework', rail.every((q) => insideTower(P, q.x, q.y, q.z) === 0 && insideTower(P, q.x - Math.sin(q.psi) * 0.3, q.y + 0.13, q.z - Math.cos(q.psi) * 0.3) === 0 && insideTower(P, q.x + Math.sin(q.psi), q.y, q.z + Math.cos(q.psi)) === 0));
  const a = axisOf(P);
  ok('the lantern, the shaft half way up and the base are inside; above the roof and beside the tower are not', insideTower(P, a.x + 1, P.y + 15, a.z) > 0.5 && insideTower(P, a.x + 2, P.y + 7, a.z) > 0.5 && insideTower(P, a.x, P.y + 1, a.z + 3) > 0.5 && insideTower(P, a.x, P.y + 19, a.z) === 0 && insideTower(P, a.x + 5, P.y + 7, a.z) === 0);
  // the model's own surface against the keep-out: no rail-height or deck-height point of the walkway is "inside"
  ok('the keep-out does not reach the walkway or the rail (every side, from the glass outward, at the deck and at head height)', sides.every((k) => [RAIL.glassR + 0.2, 2.4, RAIL.r, 3.2].every((r) => [RAIL.deckY + 0.05, RAIL.y, RAIL.y + 1.5].every((y) => { const [lx, lz] = at(k, r), w = toWorld(P, lx, y, lz); return insideTower(P, w.x, w.y, w.z) === 0; }))));
}
// ---- the launch: off the rail and away, with nothing asked after the first beat
{
  const h = rail[6], s = newFlight(h.x, h.y + 0.008, h.z, h.psi), rand = seeded(5), air = stillAir();
  // (Butterfly.takeoff: the legs' push and the first beats)
  s.vx = Math.sin(h.psi) * 0.5; s.vz = Math.cos(h.psi) * 0.5; s.vy = 1.1; s.open = 1; s.theta = 0.3; s.beatsLeft = MONARCH.beat.perGesture + 2; s.beatStrength = 0.8;
  let low = 1e9, near = 1e9, inside = 0;
  for (let i = 0; i < 180; i++) { flightStep(MONARCH, s, noIntent(), air, 1 / 60, rand); if (i > 12) near = Math.min(near, Math.hypot(s.x - h.x, s.z - h.z)); low = Math.min(low, s.y - h.y); inside = Math.max(inside, insideTower(P, s.x, s.y, s.z)); }
  const out = (s.x - h.x) * Math.sin(h.psi) + (s.z - h.z) * Math.cos(h.psi);
  ok('one beat and nothing more: three seconds later it is metres out from the rail, never through the wall', out > 2 && inside === 0, { out: r3(out), drop: r3(s.y - h.y) });
  // (a butterfly given one beat and then nothing glides down: that is its glide, a metre in three seconds, not a drop off the perch)
  let lowEarly = 1e9; { const e = newFlight(h.x, h.y + 0.008, h.z, h.psi), rr = seeded(5); e.vx = Math.sin(h.psi) * 0.5; e.vz = Math.cos(h.psi) * 0.5; e.vy = 1.1; e.open = 1; e.theta = 0.3; e.beatsLeft = MONARCH.beat.perGesture + 2; e.beatStrength = 0.8; for (let i = 0; i < 48; i++) { flightStep(MONARCH, e, noIntent(), air, 1 / 60, rr); lowEarly = Math.min(lowEarly, e.y - h.y); } }
  ok('  it rises off the rail first: never below it in its first 0.8 s, and no more than a metre and a half lower after three seconds of nothing', lowEarly > 0 && low > -1.5, { lowEarly: r3(lowEarly), low: r3(low) });
  ok('the first moment in the air is 1.2 s and the perch left is clear at 1.6 m (what the guard waits for)', LIFT_OFF_S === 1.2 && CLEAR_M === 1.6);
}

// ---- on a slope the tower's foot stands clear of the ground: nothing gets under it and is thrown out as it rises
{
  // the Moanara Isles' placing (read from that world's manifest in a page, 2026-12-20)
  const M: Placed = { x: 378, y: 61.192, z: 30, yaw: 1.1485, s: 1 };
  const ax = axisOf(M);
  // a monarch flying in toward the tower's axis a metre under its base, then up past the base, kept out each frame as
  // the craft keeps it out: the furthest it is moved in any one frame
  let x = ax.x + 9, y = M.y - 1, z = ax.z + 0.3, worst = 0, nearest = 9;
  for (let i = 0; i < 600; i++) {
    const vx = i < 300 ? -2.5 : 0, vy = i < 300 ? 0 : 1.3;
    x += vx / 60; y += vy / 60;
    const inside = insideTower(M, x, y, z);
    if (inside > 0) { let nx = x - ax.x, nz = z - ax.z; const n = Math.hypot(nx, nz) || 1; nx /= n; nz /= n; x += nx * inside; z += nz * inside; worst = Math.max(worst, inside); }
    nearest = Math.min(nearest, Math.hypot(x - ax.x, z - ax.z));
  }
  ok('a monarch that comes in a metre under the tower\'s base and then rises past it is never moved more than its own step in a frame (it was put 2.6 m away in one, in the Moanara Isles)', worst < 0.06, { furthestInOneFrameM: Math.round(worst * 1000) / 1000 });
  ok('  it is held outside the foot, as wide as the base (it never comes nearer the axis than 3.9 m down there)', nearest > 3.9, Math.round(nearest * 100) / 100);
  ok('  far under the tower (the foot reaches fifteen metres) and beside it, nothing is kept out', insideTower(M, ax.x, M.y - 16, ax.z) === 0 && insideTower(M, ax.x + 4.2, M.y - 1, ax.z) === 0);
}
// ---------------------------------------------------------------- the keeper's house is solid too (2026-12-22)
{
  const B = HOUSE_BOX, pts = tris.flat();
  // the house in the model: what stands further than 4.3 m from the tower's axis below nine metres
  const house = pts.filter((v) => Math.hypot(v[0] - RAIL.axisX, v[2] - RAIL.axisZ) > 4.3 && v[1] < 9);
  const lo = [0, 1, 2].map((i) => Math.min(...house.map((v) => v[i]))), hi = [0, 1, 2].map((i) => Math.max(...house.map((v) => v[i])));
  ok('the model has a keeper\'s house against the tower: a block about seven metres by six, its parapet eight and a half metres up', house.length > 300 && hi[0] - lo[0] > 6 && hi[0] - lo[0] < 7.2 && hi[2] - lo[2] > 5.5 && hi[2] - lo[2] < 6.5 && hi[1] > 8 && hi[1] < 8.6, { x: [r3(lo[0]), r3(hi[0])], z: [r3(lo[2]), r3(hi[2])], top: r3(hi[1]), vertices: house.length });
  ok('the block the monarch is kept out of holds all of it, and stands no more than a quarter of a metre out from any wall or the roof', house.every((v) => v[0] >= B.x0 - 1e-6 && v[0] <= B.x1 + 1e-6 && v[2] >= B.z0 - 1e-6 && v[2] <= B.z1 + 1e-6 && v[1] <= B.top + 1e-6) && lo[0] - B.x0 < 0.25 && B.x1 - hi[0] < 0.25 && lo[2] - B.z0 < 0.25 && B.z1 - hi[2] < 0.25 && B.top - hi[1] < 0.25, { box: B });
  const L: Placed = { x: 226, y: 20.855, z: 136, yaw: 0.6116, s: 1 } as Placed, out = { x: 0, y: 0, z: 0 };
  const at = (lx: number, ly: number, lz: number) => { const w = toWorld(L, lx, ly, lz); return { ...w, d: insideWalls(L, w.x, w.y, w.z, out), n: { ...out } }; };
  const mid = at((B.x0 + B.x1) / 2, 4, (B.z0 + B.z1) / 2);
  ok('inside the house is inside (in the middle of it: three metres to the nearest wall)', mid.d > 2.5 && mid.d < 3.5 && insideTower(L, mid.x, mid.y, mid.z) === 0, r3(mid.d));
  // from a little inside each wall, the way out is out through that wall, and going that far is outside
  const probes: [string, number, number, number][] = [['its east wall', B.x1 - 0.3, 4, 0.5], ['its north wall', 4, 4, B.z0 + 0.3], ['its south wall', 4, 4, B.z1 - 0.3], ['its west wall, facing the tower', B.x0 + 0.3, 7.5, 0.5], ['its roof', 4, B.top - 0.3, 0.5]];
  const outs = probes.map(([name, lx, ly, lz]) => { const p = at(lx, ly, lz), q = insideWalls(L, p.x + p.n.x * (p.d + 1e-3), p.y + p.n.y * (p.d + 1e-3), p.z + p.n.z * (p.d + 1e-3), { x: 0, y: 0, z: 0 }); return { name, depth: r3(p.d), up: p.n.y, after: q }; });
  ok('from just inside each wall and the roof the way out is through it (a third of a metre), level out of a wall and up out of the roof, and going that far is outside', outs.every((o) => Math.abs(o.depth - 0.3) < 1e-6 && o.after === 0 && (o.name === 'its roof' ? o.up === 1 : o.up === 0)), outs);
  ok('over the roof, beside the walls, and in the gap between the house and the tower it is open air', at(4, B.top + 0.1, 0.5).d === 0 && at(B.x1 + 0.2, 4, 0).d === 0 && at(4, 4, B.z1 + 0.2).d === 0 && at(B.x0 - 0.25, 7.8, 0).d === 0);
  // the tower is what it was
  const inTower = toWorld(L, RAIL.axisX + 1, 5, RAIL.axisZ), o2 = { x: 0, y: 0, z: 0 }, dT = insideWalls(L, inTower.x, inTower.y, inTower.z, o2), A = axisOf(L);
  ok('inside the tower the depth is the tower\'s own and the way out is straight out from its axis, as it was', dT === insideTower(L, inTower.x, inTower.y, inTower.z) && dT > 2 && Math.abs(o2.x - (inTower.x - A.x) / Math.hypot(inTower.x - A.x, inTower.z - A.z)) < 1e-9 && o2.y === 0);
  // nothing the monarch sits on is inside it, and the rail is well over its roof
  const rail = railPerches(L), free = { x: 0, y: 0, z: 0 };
  ok('every place on the rail is outside the house and five metres over its roof', rail.every((q) => insideWalls(L, q.x, q.y + 0.012, q.z, free) === 0 && q.y - (L.y + B.top) > 5), { railOverRoof: r3(rail[0].y - (L.y + B.top)) });
  const C = houseCorners(L);
  ok('from above it is four corners in the world, east of the tower', C.length === 4 && C.every((q) => q.x > A.x) && Math.min(...C.map((q) => Math.hypot(q.x - A.x, q.z - A.z))) > 4 && Math.max(...C.map((q) => Math.hypot(q.x - A.x, q.z - A.z))) < 13, C.map((q) => [Math.round(q.x * 10) / 10, Math.round(q.z * 10) / 10]));
}

done();
