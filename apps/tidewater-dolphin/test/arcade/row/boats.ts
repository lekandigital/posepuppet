// The two rowing boats as files and as data (public/models/arcade/row/*.glb, src/arcade/craft/row/
// rig/*.json, boats.ts) — 03 Oars' area. What the engine can read, real scale, the hull volume that
// keeps the sea out, and that the physics is told about the oars that are drawn.
//   npx tsx test/arcade/row/boats.ts
import { readFileSync, existsSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { ok, done } from '../_t';
import { BOATS, workingOars, spareOars, seatOf, feetOf, gripAt, bladeAt, anchorsOf } from '../../../src/arcade/craft/row/boats';
import { RowCalibrator, reachFor, DEFAULT_ROW_CALIBRATION } from '../../../src/arcade/craft/row/calibration';

const APP = join(dirname(fileURLToPath(import.meta.url)), '../../..');
const DEG = Math.PI / 180;
const r3 = (x: number): number => Math.round(x * 1000) / 1000;

interface Doc { nodes: { name?: string; mesh?: number; children?: number[]; translation?: number[] }[]; meshes: { primitives: { attributes: Record<string, number>; indices?: number; targets?: unknown[]; extensions?: unknown; material?: number }[] }[]; accessors: { count: number; sparse?: unknown; bufferView: number; byteOffset?: number; componentType: number; type: string; min?: number[]; max?: number[] }[]; bufferViews: { byteOffset?: number; byteLength: number }[]; buffers: { uri?: string; byteLength: number }[]; images?: { uri?: string; mimeType?: string; bufferView?: number }[]; materials?: { name?: string; extensions?: unknown }[]; skins?: unknown[]; animations?: unknown[]; extensionsRequired?: string[]; extensionsUsed?: string[]; scenes: { nodes: number[] }[] }
function glb(file: string): { doc: Doc; bin: Buffer; bytes: number } {
  const b = readFileSync(file);
  const jl = b.readUInt32LE(12);
  return { doc: JSON.parse(b.subarray(20, 20 + jl).toString('utf8')) as Doc, bin: b.subarray(20 + jl + 8), bytes: b.length };
}
function read(g: { doc: Doc; bin: Buffer }, i: number): number[] {
  const a = g.doc.accessors[i], v = g.doc.bufferViews[a.bufferView];
  const n = { SCALAR: 1, VEC2: 2, VEC3: 3 }[a.type as 'SCALAR']!;
  const out: number[] = [];
  const base = (v.byteOffset ?? 0) + (a.byteOffset ?? 0);
  for (let k = 0; k < a.count * n; k++) out.push(a.componentType === 5126 ? g.bin.readFloatLE(base + k * 4) : a.componentType === 5123 ? g.bin.readUInt16LE(base + k * 2) : g.bin.readUInt32LE(base + k * 4));
  return out;
}

for (const id of ['rowboat', 'scull'] as const) {
  const S = BOATS[id], rig = S.rig;
  const file = join(APP, 'public/models/arcade/row', `${id}.glb`);
  ok(`${id}: the model is a file in this repository`, existsSync(file), file);
  if (!existsSync(file)) continue;
  const g = glb(file);
  const d = g.doc;
  ok(`${id}: what the engine reads: one embedded buffer, no required extensions, no Draco or meshopt, no sparse accessors, no morph targets, no skins, no clips`,
    d.buffers.length === 1 && !d.buffers[0].uri && !(d.extensionsRequired ?? []).length && !(d.extensionsUsed ?? []).some((e) => /draco|meshopt/i.test(e)) && d.accessors.every((a) => !a.sparse) && d.meshes.every((m) => m.primitives.every((p) => !p.targets && !p.extensions)) && !(d.skins ?? []).length && !(d.animations ?? []).length && (d.images ?? []).every((im) => !im.uri));
  ok(`${id}: under the 5 MB aim (${(g.bytes / 1e6).toFixed(2)} MB), and the rig file says the same size`, g.bytes < 5e6 && rig.file.bytes === g.bytes, g.bytes);
  const names = d.nodes.map((n) => n.name ?? '');
  const want = ['hull', 'water_mask', ...rig.oars.flatMap((o) => [`sweep_${o.name}`, `lift_${o.name}`, `feather_${o.name}`, `oar_${o.name}`, `grip_${o.name}`, `blade_${o.name}`]), ...(rig.slide ? ['slide_seat', 'seat', 'seat_top'] : [])];
  ok(`${id}: every pivot the craft turns is a named node (the hull, each oar's swing, lift and feather, its grip and blade${rig.slide ? ', the sliding seat' : ''})`, want.every((n) => names.includes(n)), want.filter((n) => !names.includes(n)));
  let tris = 0;
  for (const n of d.nodes) if (n.mesh !== undefined && n.name !== 'water_mask') for (const p of d.meshes[n.mesh].primitives) tris += d.accessors[p.indices!].count / 3;
  ok(`${id}: ${tris} triangles, as the rig file and the credits say; ${rig.file.drawCalls} draw calls`, tris === rig.triangles && rig.file.drawCalls <= 12, { tris, rig: rig.triangles });

  // real scale
  const len = rig.hull.lengthM, beam = rig.hull.beamM;
  ok(`${id}: real scale (${len} m long, ${beam} m beam)`, id === 'scull' ? len > 7.8 && len < 8.3 && beam > 0.25 && beam < 0.4 : len > 3.6 && len < 4.6 && beam > 1.1 && beam < 1.6);
  const [port, star] = workingOars(S);
  ok(`${id}: two working oars, mirror images of each other, ${port.lengthM} m long`, port.side === 1 && star.side === -1 && Math.abs(port.lock[0] + star.lock[0]) < 0.002 && Math.abs(port.lengthM - star.lengthM) < 0.01 && (id === 'scull' ? port.lengthM > 2.8 && port.lengthM < 3 : port.lengthM > 2.2 && port.lengthM < 2.7));
  ok(`${id}: the physics is told about the oars that are drawn (inboard, outboard, spread and station within 2 cm of the model)`, Math.abs(S.hull.oar.inboard - port.inboardM) < 0.02 && Math.abs(S.hull.oar.outboard - port.outboardM) < 0.02 && Math.abs(S.hull.oar.spread - port.lock[0]) < 0.02 && Math.abs(S.hull.oar.lockZ - port.lock[2]) < 0.02 && Math.abs(S.hull.lengthM - len) < 0.05,
    { physics: S.hull.oar, model: { inboard: port.inboardM, outboard: port.outboardM, spread: port.lock[0], lockZ: port.lock[2] } });

  // the blades meet the water where the water is
  const inY = bladeAt(S, 1, 0, S.dipIn)[1], outY = bladeAt(S, 1, 0, S.dipOut)[1];
  // (a squared blade stands 10 cm above its own axis: with its middle 13 cm or more under, the whole blade is covered)
  ok(`${id}: buried, the blade's middle is 13 to 24 cm under the waterline (a squared blade just covered); on the recovery it is 10 to 25 cm clear of it`, S.draft - inY > 0.13 && S.draft - inY < 0.24 && outY - S.draft > 0.1 && outY - S.draft < 0.25, { under: r3(S.draft - inY), clear: r3(outY - S.draft) });

  // the hull volume that keeps the sea out
  const mask = d.nodes.find((n) => n.name === 'water_mask')!;
  const prim = d.meshes[mask.mesh!].primitives[0];
  const pos = read(g, prim.attributes.POSITION), idx = read(g, prim.indices!);
  const edges = new Map<string, number>();
  const key = (i: number): string => `${r3(pos[i * 3])},${r3(pos[i * 3 + 1])},${r3(pos[i * 3 + 2])}`;
  let degenerate = 0;
  for (let k = 0; k < idx.length; k += 3) {
    const t = [key(idx[k]), key(idx[k + 1]), key(idx[k + 2])];
    if (t[0] === t[1] || t[1] === t[2] || t[0] === t[2]) { degenerate++; continue; }
    for (let e = 0; e < 3; e++) { const a = t[e], b = t[(e + 1) % 3]; const ek = a < b ? `${a}|${b}` : `${b}|${a}`; edges.set(ek, (edges.get(ek) ?? 0) + 1); }
  }
  const open = [...edges.values()].filter((n) => n !== 2).length;
  ok(`${id}: the hull volume is closed (every edge of its ${idx.length / 3} triangles is shared by two): the renderer discards the sea behind it`, open === 0, { open, degenerate });
  let lo = [9, 9, 9], hi = [-9, -9, -9];
  for (let k = 0; k < pos.length; k += 3) for (let c = 0; c < 3; c++) { lo[c] = Math.min(lo[c], pos[k + c]); hi[c] = Math.max(hi[c], pos[k + c]); }
  ok(`${id}: it lies inside the hull's own skin: narrower than the beam, shorter than the hull, its lid under the sheer`, hi[0] < beam / 2 && lo[0] > -beam / 2 && hi[2] < rig.hull.bowZ && lo[2] > rig.hull.sternZ && hi[1] < rig.hull.sheerY && lo[1] >= 0, { lo: lo.map(r3), hi: hi.map(r3) });
  ok(`${id}: and it reaches from under the waterline to above it all along (the lid is ${r3(hi[1] - S.draft)} m above the water amidships)`, lo[1] < S.draft - 0.05 && hi[1] > S.draft + 0.08);

  // seats and grips, for prompt 12
  const A = anchorsOf(S) as { seat: { finish: number[]; catch: number[]; slideM: number }; feet: number[]; grips: Record<string, Record<string, number[]>>; oarlocks: number[][]; waterlineY: number };
  ok(`${id}: a seat, the feet, both oarlocks and both grips at the catch, the finish and at rest are published`, A.seat.finish.length === 3 && A.feet.length === 3 && A.oarlocks.length === 2 && ['port', 'starboard'].every((s) => ['catch', 'finish', 'rest'].every((k) => A.grips[s][k].length === 3 && A.grips[s][k].every(Number.isFinite))));
  ok(`${id}: the rower faces the stern: the feet are astern of the seat, and the seat ${S.slide ? `slides ${S.slide} m toward them for the catch` : 'is a fixed thwart'}`, feetOf(S)[2] < seatOf(S, 1)[2] && Math.abs(seatOf(S, 1)[2] - seatOf(S, 0)[2] - S.slide) < 1e-9 && (S.slide ? seatOf(S, 0)[2] > feetOf(S)[2] : true), { seat: seatOf(S, 1).map(r3), feet: feetOf(S).map(r3) });
  // a 0.5 m trunk on that seat, leaning as the lay figure does: the hands on the handles are within an arm's length
  const reachOK = [0, 1].every((legs) => {
    const seat = seatOf(S, legs), lean = (legs ? 18 : -28) * DEG;
    const sh = [0.19, seat[1] + 0.09 + Math.cos(lean) * 0.5 - 0.03, seat[2] + Math.sin(lean) * 0.5];
    const gp = gripAt(S, 1, (legs ? S.hull.oar.finishDeg : S.hull.oar.catchDeg) * DEG, S.dipIn);
    return Math.hypot(gp[0] - sh[0], gp[1] - sh[1], gp[2] - sh[2]) < 0.72;
  });
  ok(`${id}: seated there, a rower's hands reach the handles at the catch and at the finish (within 0.72 m of the shoulder)`, reachOK);
  ok(`${id}: the handles are above the seat and below the chin all through the stroke`, [S.hull.oar.catchDeg, 0, S.hull.oar.finishDeg].every((a) => { const y = gripAt(S, 1, a * DEG, S.dipIn)[1]; return y > seatOf(S)[1] + 0.1 && y < seatOf(S)[1] + 0.75; }));
}
ok('the rowboat carries a spare pair of oars, shipped; the scull has none', spareOars(BOATS.rowboat).length === 2 && spareOars(BOATS.scull).length === 0);
ok('the credits file names both models, their sources and their licences', (() => { const f = join(APP, 'public/models/arcade/row/CREDITS.md'); if (!existsSync(f)) return false; const t = readFileSync(f, 'utf8'); return /rowboat\.glb/.test(t) && /scull\.glb/.test(t) && /assetfactory/.test(t) && /unknown/i.test(t) && /8,560/.test(t) && /43,324/.test(t); })());

// ------------------------------------------------------------------ calibration
{
  const c = new RowCalibrator();
  ok('with nothing learnt the reach is 0 (the tracker learns it within the outing) and the rate is 24 a minute', c.result().reach === 0 && Math.abs(c.result().rate - 0.4) < 1e-9 && reachFor(DEFAULT_ROW_CALIBRATION) === 0);
  for (let i = 0; i < 40; i++) c.add(0.7 + 0.2 * ((i * 7) % 10) / 10, 0.42 + 0.02 * ((i * 3) % 5));
  const r = c.result();
  ok('from forty strokes of 0.7 to 0.88 arm lengths the reach is their 80th percentile, and the rate their median', r.reach > 0.82 && r.reach <= 0.88 && r.rate > 0.43 && r.rate < 0.48 && r.strokes === 40, r);
  ok('that reach is given to the tracker; a reach from fewer than twelve strokes is not', reachFor(r) === r.reach && reachFor({ reach: 0.9, rate: 0.4, strokes: 5 }) === 0);
  const again = new RowCalibrator(c.store());
  ok('it survives being kept in the progress document and read back', JSON.stringify(again.result()) === JSON.stringify(r));
  for (let i = 0; i < 60; i++) again.add(1.0, 0.45);
  ok('it follows the player: sixty longer strokes later the reach is theirs (the window is the last sixty)', Math.abs(again.result().reach - 1.0) < 1e-9);
  const junk = new RowCalibrator(); junk.add(0.05, 0.4); junk.add(3, 0.4); junk.add(NaN, 0.4);
  ok('a flick, a glitch and a not-a-number are not strokes to learn from', junk.result().strokes === 0);
}

done();
