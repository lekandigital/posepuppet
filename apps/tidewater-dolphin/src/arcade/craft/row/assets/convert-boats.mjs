#!/usr/bin/env node
// convert-boats.mjs — the rowing boats' model-lab packages → the files the game loads.
//
//   node src/arcade/craft/row/assets/convert-boats.mjs --rowboat=<package dir> --scull=<package dir>
//        [--out=public/models/arcade/row] [--rig=src/arcade/craft/row/rig] [--tex=1024]
//
// The packages live on the box (~/model-lab-handoff/dist/vehicles/<slug>/) and are read in place or
// pulled one at a time to a scratch directory outside git (docs/arcade/CONTRACT.md, section 9).
// Nothing here runs in the game; it is kept so that the two GLBs can be made again.
//
// What it does to a package's rigged GLB (THREE.GLTFExporter output, embedded buffers):
//   - keeps the first scene only, and drops the package's water-mask helper (an unlit box);
//   - bakes every static part into ONE mesh per material in the model frame (+Z bow, +X port, +Y up,
//     origin on the keel amidships): 42 draw calls become 1 for the rowboat, 56 become 4 for the scull;
//   - keeps each oar's pivots as named nodes (sweep_ → lift_ → feather_), with the oar baked into the
//     feather node's frame, lying along ±X (blade outboard), and its grip and blade tip as empty
//     child nodes. The sweep node is placed at the oarlock (the rowing position);
//   - keeps the scull's sliding seat as a node (slide_seat) at the middle of its travel;
//   - makes a closed, low-poly HULL VOLUME (water_mask): the hull's own sections, set in a little
//     from the skin, with a lid at the sheer. Tidewater's renderer does not draw the sea behind the
//     nearest face of such a volume (engine/render/SceneRenderer.js addHullMask), which is how its
//     own lobster boat stays dry. The node is not drawn;
//   - re-encodes the rowboat's three 2048 px textures (base colour, normal, occlusion-roughness-
//     metal) as JPEG at --tex px;
//   - writes <id>.glb and a rig file <id>.json: oarlock positions, oar lengths, seat, feet, grips,
//     moored (shipped) oar positions, hull size, triangle count.
//
// Requires: Node 20+, and macOS `sips` for the texture step.

import { readFileSync, writeFileSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { resolve, join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const APP = resolve(HERE, '../../../../..');
const arg = (k, d) => { const a = process.argv.find((x) => x.startsWith(`--${k}=`)); return a ? a.slice(k.length + 3) : d; };
const OUT = resolve(arg('out', join(APP, 'public/models/arcade/row')));
const RIG = resolve(arg('rig', join(APP, 'src/arcade/craft/row/rig')));
const TEX = Number(arg('tex', '1024'));
mkdirSync(OUT, { recursive: true });
mkdirSync(RIG, { recursive: true });

// ------------------------------------------------------------------ small maths (column-major 4x4)
const I4 = () => [1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1];
function mul(a, b) {
  const o = new Array(16);
  for (let c = 0; c < 4; c++) for (let r = 0; r < 4; r++) o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
  return o;
}
function trs(t = [0, 0, 0], q = [0, 0, 0, 1], s = [1, 1, 1]) {
  const [x, y, z, w] = q;
  const xx = x * x, yy = y * y, zz = z * z, xy = x * y, xz = x * z, yz = y * z, wx = w * x, wy = w * y, wz = w * z;
  return [
    (1 - 2 * (yy + zz)) * s[0], 2 * (xy + wz) * s[0], 2 * (xz - wy) * s[0], 0,
    2 * (xy - wz) * s[1], (1 - 2 * (xx + zz)) * s[1], 2 * (yz + wx) * s[1], 0,
    2 * (xz + wy) * s[2], 2 * (yz - wx) * s[2], (1 - 2 * (xx + yy)) * s[2], 0,
    t[0], t[1], t[2], 1,
  ];
}
function inv(m) {
  // general 4x4 inverse (affine in practice)
  const a = m, o = new Array(16);
  const b00 = a[0] * a[5] - a[1] * a[4], b01 = a[0] * a[6] - a[2] * a[4], b02 = a[0] * a[7] - a[3] * a[4], b03 = a[1] * a[6] - a[2] * a[5];
  const b04 = a[1] * a[7] - a[3] * a[5], b05 = a[2] * a[7] - a[3] * a[6], b06 = a[8] * a[13] - a[9] * a[12], b07 = a[8] * a[14] - a[10] * a[12];
  const b08 = a[8] * a[15] - a[11] * a[12], b09 = a[9] * a[14] - a[10] * a[13], b10 = a[9] * a[15] - a[11] * a[13], b11 = a[10] * a[15] - a[11] * a[14];
  const det = b00 * b11 - b01 * b10 + b02 * b09 + b03 * b08 - b04 * b07 + b05 * b06;
  const d = 1 / det;
  o[0] = (a[5] * b11 - a[6] * b10 + a[7] * b09) * d; o[1] = (a[2] * b10 - a[1] * b11 - a[3] * b09) * d; o[2] = (a[13] * b05 - a[14] * b04 + a[15] * b03) * d; o[3] = (a[10] * b04 - a[9] * b05 - a[11] * b03) * d;
  o[4] = (a[6] * b08 - a[4] * b11 - a[7] * b07) * d; o[5] = (a[0] * b11 - a[2] * b08 + a[3] * b07) * d; o[6] = (a[14] * b02 - a[12] * b05 - a[15] * b01) * d; o[7] = (a[8] * b05 - a[10] * b02 + a[11] * b01) * d;
  o[8] = (a[4] * b10 - a[5] * b08 + a[7] * b06) * d; o[9] = (a[1] * b08 - a[0] * b10 - a[3] * b06) * d; o[10] = (a[12] * b04 - a[13] * b02 + a[15] * b00) * d; o[11] = (a[9] * b02 - a[8] * b04 - a[11] * b00) * d;
  o[12] = (a[5] * b07 - a[4] * b09 - a[6] * b06) * d; o[13] = (a[0] * b09 - a[1] * b07 + a[2] * b06) * d; o[14] = (a[13] * b01 - a[12] * b03 - a[14] * b00) * d; o[15] = (a[8] * b03 - a[9] * b01 + a[10] * b00) * d;
  return o;
}
const pt = (m, p) => [m[0] * p[0] + m[4] * p[1] + m[8] * p[2] + m[12], m[1] * p[0] + m[5] * p[1] + m[9] * p[2] + m[13], m[2] * p[0] + m[6] * p[1] + m[10] * p[2] + m[14]];
const r4 = (x) => Math.round(x * 1e4) / 1e4;

// ------------------------------------------------------------------ reading a GLB
const SIZE = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const ARR = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
function readGLB(file) {
  const b = readFileSync(file);
  if (b.readUInt32LE(0) !== 0x46546c67) throw new Error(`${file}: not a GLB`);
  let json = null, bin = null;
  for (let o = 12; o < b.length; ) {
    const len = b.readUInt32LE(o), type = b.readUInt32LE(o + 4);
    if (type === 0x4e4f534a) json = JSON.parse(b.subarray(o + 8, o + 8 + len).toString('utf8'));
    else if (type === 0x004e4942) bin = b.subarray(o + 8, o + 8 + len);
    o += 8 + len;
  }
  if ((json.extensionsRequired ?? []).length) throw new Error(`${file}: requires ${json.extensionsRequired}`);
  const view = (i) => { const v = json.bufferViews[i]; return bin.subarray(v.byteOffset ?? 0, (v.byteOffset ?? 0) + v.byteLength); };
  const read = (i) => {
    const a = json.accessors[i];
    if (a.sparse) throw new Error('sparse accessor');
    const n = SIZE[a.type], A = ARR[a.componentType], out = new A(a.count * n);
    const bv = json.bufferViews[a.bufferView], bytes = view(a.bufferView), size = A.BYTES_PER_ELEMENT, stride = bv.byteStride || n * size;
    const dv = new DataView(bytes.buffer, bytes.byteOffset + (a.byteOffset ?? 0));
    const get = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' }[a.componentType];
    for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = dv[get](k * stride + c * size, true);
    return out;
  };
  return { json, read, view };
}

// ------------------------------------------------------------------ one boat
function convert(id, dir, spec) {
  const slug = dir.replace(/\/$/, '').split('/').pop();
  const { json, read, view } = readGLB(join(dir, `${slug}.glb`));
  const nodes = json.nodes;
  const world = new Array(nodes.length).fill(null);
  const parent = new Array(nodes.length).fill(-1);
  const local = (n) => (n.matrix ? n.matrix.slice() : trs(n.translation, n.rotation, n.scale));
  const walk = (i, m) => { world[i] = mul(m, local(nodes[i])); for (const c of nodes[i].children ?? []) { parent[c] = i; walk(c, world[i]); } };
  for (const r of json.scenes[json.scene ?? 0].nodes) walk(r, I4());
  const byName = (name) => { const i = nodes.findIndex((n, k) => n.name === name && world[k]); if (i < 0) throw new Error(`${id}: no node ${name}`); return i; };
  const under = (i, root) => { for (let p = i; p >= 0; p = parent[p]) if (p === root) return true; return false; };
  const unlit = new Set((json.materials ?? []).map((m, i) => (m.extensions?.KHR_materials_unlit ? i : -1)).filter((i) => i >= 0));

  // pivots: every sweep_* (an oar), and the sliding seat
  const oars = nodes.map((n, i) => ({ n, i })).filter(({ n, i }) => world[i] && /^sweep_/.test(n.name ?? '')).map(({ n, i }) => {
    const name = n.name.replace(/^sweep_/, '');
    const feather = byName(`feather_${name}`);
    const side = /port/.test(name) ? 1 : -1;
    const ex = n.extras ?? {};
    const lock = ex.rowingPosition ?? ex.handMotion?.position;
    const moored = ex.mooredPosition ?? ex.handMotion?.mooredPosition;
    if (!lock) throw new Error(`${id}: ${n.name} has no rowing position`);
    return { name, sweep: i, feather, side, lock, moored, mooredSweepDeg: ex.mooredSweepDeg ?? (/aft/.test(name) ? -1 : 1) * side * 90 };
  });
  const slideIdx = nodes.findIndex((n, i) => world[i] && n.name === 'sliding_seat');

  // which frame a mesh node is baked into
  const frameOf = (i) => {
    for (const o of oars) if (under(i, o.sweep)) return { key: `oar:${o.name}`, m: inv(world[o.feather]) };
    if (slideIdx >= 0 && under(i, slideIdx)) return { key: 'slide', m: inv(world[slideIdx]) };
    return { key: 'static', m: I4() };
  };

  // ---- gather triangles, by frame and material
  const groups = new Map(); // key → Map(material → { pos, nor, uv, idx })
  let tris = 0;
  let hullPts = null; // the hull's own vertices and triangles, model frame (for the water mask and the size)
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!world[i] || n.mesh === undefined) continue;
    const fr = frameOf(i);
    const M = mul(fr.m, world[i]);
    // normals: inverse transpose of the upper 3x3
    const Mi = inv(M);
    const nrm = (v) => { const x = Mi[0] * v[0] + Mi[1] * v[1] + Mi[2] * v[2], y = Mi[4] * v[0] + Mi[5] * v[1] + Mi[6] * v[2], z = Mi[8] * v[0] + Mi[9] * v[1] + Mi[10] * v[2]; const l = Math.hypot(x, y, z) || 1; return [x / l, y / l, z / l]; };
    const det = M[0] * (M[5] * M[10] - M[6] * M[9]) - M[4] * (M[1] * M[10] - M[2] * M[9]) + M[8] * (M[1] * M[6] - M[2] * M[5]);
    for (const p of json.meshes[n.mesh].primitives) {
      if (unlit.has(p.material)) continue; // the package's water-mask helper
      if ((p.mode ?? 4) !== 4) continue;
      const P = read(p.attributes.POSITION), N = p.attributes.NORMAL !== undefined ? read(p.attributes.NORMAL) : null, U = p.attributes.TEXCOORD_0 !== undefined ? read(p.attributes.TEXCOORD_0) : null;
      const idx = p.indices !== undefined ? read(p.indices) : Uint32Array.from({ length: P.length / 3 }, (_, k) => k);
      if (!groups.has(fr.key)) groups.set(fr.key, new Map());
      const g = groups.get(fr.key);
      if (!g.has(p.material)) g.set(p.material, { pos: [], nor: [], uv: [], idx: [], hasUV: true, hasN: true });
      const G = g.get(p.material);
      const base = G.pos.length / 3;
      const isHull = fr.key === 'static' && spec.hull.includes(n.name);
      if (isHull && !hullPts) hullPts = { pos: [], idx: [] };
      const hb = isHull ? hullPts.pos.length / 3 : 0;
      for (let k = 0; k < P.length; k += 3) {
        const q = pt(M, [P[k], P[k + 1], P[k + 2]]);
        G.pos.push(q[0], q[1], q[2]);
        if (isHull) hullPts.pos.push(q[0], q[1], q[2]);
        if (N) { const m = nrm([N[k], N[k + 1], N[k + 2]]); G.nor.push(m[0], m[1], m[2]); } else G.hasN = false;
      }
      if (U) for (let k = 0; k < U.length; k++) G.uv.push(U[k]); else G.hasUV = false;
      // a mirrored transform flips the winding
      for (let k = 0; k < idx.length; k += 3) {
        const a = idx[k], b = det < 0 ? idx[k + 2] : idx[k + 1], c = det < 0 ? idx[k + 1] : idx[k + 2];
        G.idx.push(base + a, base + b, base + c);
        if (isHull) hullPts.idx.push(hb + a, hb + b, hb + c);
      }
      tris += idx.length / 3;
    }
  }
  if (!hullPts) throw new Error(`${id}: hull node(s) ${spec.hull} not found`);

  // ---- hull size (model frame)
  const ext = [[Infinity, -Infinity], [Infinity, -Infinity], [Infinity, -Infinity]];
  for (let k = 0; k < hullPts.pos.length; k += 3) for (let c = 0; c < 3; c++) { ext[c][0] = Math.min(ext[c][0], hullPts.pos[k + c]); ext[c][1] = Math.max(ext[c][1], hullPts.pos[k + c]); }

  // ---- the hull volume for the water mask: sections of the hull itself
  const mask = hullVolume(hullPts, ext, spec.mask);

  // ---- the output document
  const out = { asset: { version: '2.0', generator: 'bodyarcade convert-boats.mjs (03 Oars)' }, scene: 0, scenes: [{ nodes: [0] }], nodes: [], meshes: [], materials: [], accessors: [], bufferViews: [], buffers: [] };
  const chunks = [];
  let offset = 0;
  const pushView = (bytes, target) => {
    const pad = (4 - (offset % 4)) % 4;
    if (pad) { chunks.push(Buffer.alloc(pad)); offset += pad; }
    out.bufferViews.push({ buffer: 0, byteOffset: offset, byteLength: bytes.length, ...(target ? { target } : {}) });
    chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength));
    offset += bytes.length;
    return out.bufferViews.length - 1;
  };
  const accessor = (arr, type, target, minmax = false) => {
    const A = arr instanceof Float32Array ? 5126 : arr instanceof Uint16Array ? 5123 : 5125;
    const n = SIZE[type];
    const a = { bufferView: pushView(new Uint8Array(arr.buffer, arr.byteOffset, arr.byteLength), target), componentType: A, count: arr.length / n, type };
    if (minmax) {
      a.min = new Array(n).fill(Infinity); a.max = new Array(n).fill(-Infinity);
      for (let k = 0; k < arr.length; k++) { a.min[k % n] = Math.min(a.min[k % n], arr[k]); a.max[k % n] = Math.max(a.max[k % n], arr[k]); }
    }
    out.accessors.push(a);
    return out.accessors.length - 1;
  };

  // materials (and the rowboat's textures, re-encoded)
  const matMap = new Map();
  const texMap = new Map();
  const tmp = mkdtempSync(join(tmpdir(), 'row-tex-'));
  const texture = (info, kind) => {
    if (!info) return undefined;
    const src = json.textures[info.index].source;
    const key = `${src}`;
    if (!texMap.has(key)) {
      const im = json.images[src];
      const ext0 = im.mimeType === 'image/png' ? 'png' : 'jpg';
      const a = join(tmp, `in-${src}.${ext0}`), b = join(tmp, `out-${src}.jpg`);
      writeFileSync(a, view(im.bufferView));
      execFileSync('sips', ['-s', 'format', 'jpeg', '-s', 'formatOptions', kind === 'normal' ? '92' : '86', '-Z', String(TEX), a, '--out', b], { stdio: 'ignore' });
      const bytes = readFileSync(b);
      out.images = out.images ?? []; out.textures = out.textures ?? []; out.samplers = out.samplers ?? [{ magFilter: 9729, minFilter: 9987, wrapS: 10497, wrapT: 10497 }];
      out.images.push({ mimeType: 'image/jpeg', bufferView: pushView(new Uint8Array(bytes)), name: `${id}-${kind}` });
      out.textures.push({ sampler: 0, source: out.images.length - 1 });
      texMap.set(key, out.textures.length - 1);
    }
    return { index: texMap.get(key) };
  };
  const material = (i) => {
    if (matMap.has(i)) return matMap.get(i);
    const m = json.materials[i] ?? {};
    const pbr = m.pbrMetallicRoughness ?? {};
    const o = { name: m.name ?? `${id}-${i}`, pbrMetallicRoughness: { baseColorFactor: pbr.baseColorFactor ?? [1, 1, 1, 1], metallicFactor: pbr.metallicFactor ?? 0, roughnessFactor: pbr.roughnessFactor ?? 0.8 }, doubleSided: true };
    const bc = texture(pbr.baseColorTexture, 'colour'), mr = texture(pbr.metallicRoughnessTexture, 'orm'), nm = texture(m.normalTexture, 'normal');
    if (bc) o.pbrMetallicRoughness.baseColorTexture = bc;
    if (mr) o.pbrMetallicRoughness.metallicRoughnessTexture = mr;
    if (nm) o.normalTexture = nm;
    out.materials.push(o);
    matMap.set(i, out.materials.length - 1);
    return out.materials.length - 1;
  };
  const mesh = (g, name) => {
    const prims = [];
    for (const [mi, G] of [...g.entries()].sort((a, b) => a[0] - b[0])) {
      const n = G.pos.length / 3;
      const attributes = { POSITION: accessor(Float32Array.from(G.pos), 'VEC3', 34962, true) };
      if (G.hasN && G.nor.length === G.pos.length) attributes.NORMAL = accessor(Float32Array.from(G.nor), 'VEC3', 34962);
      if (G.hasUV && G.uv.length === n * 2) attributes.TEXCOORD_0 = accessor(Float32Array.from(G.uv), 'VEC2', 34962);
      prims.push({ attributes, indices: accessor(n > 65535 ? Uint32Array.from(G.idx) : Uint16Array.from(G.idx), 'SCALAR', 34963), material: material(mi), mode: 4 });
    }
    out.meshes.push({ name, primitives: prims });
    return out.meshes.length - 1;
  };
  const node = (o) => { out.nodes.push(o); return out.nodes.length - 1; };
  const root = node({ name: id, children: [] });
  const add = (parentIdx, o) => { const i = node(o); (out.nodes[parentIdx].children ??= []).push(i); return i; };

  add(root, { name: 'hull', mesh: mesh(groups.get('static'), `${id}-hull`) });

  // anchors of the model frame (seat, feet, entries), as empty nodes and in the rig
  const rig = { id, source: slug, frame: '+Z bow, +X port, +Y up; origin on the keel amidships; metres', triangles: Math.round(tris), hull: { lengthM: r4(ext[2][1] - ext[2][0]), beamM: r4(ext[0][1] - ext[0][0]), heightM: r4(ext[1][1] - ext[1][0]), bowZ: r4(ext[2][1]), sternZ: r4(ext[2][0]), sheerY: r4(ext[1][1]) }, anchors: {}, oars: [], slide: null, mask: { triangles: mask.idx.length / 3, inset: spec.mask.inset } };
  for (let i = 0; i < nodes.length; i++) {
    const n = nodes[i];
    if (!world[i] || !/^anchor_/.test(n.name ?? '') || n.mesh !== undefined) continue;
    if (oars.some((o) => under(i, o.sweep))) continue;
    if (slideIdx >= 0 && under(i, slideIdx)) continue;
    if ((n.children ?? []).length) continue;
    const p = pt(world[i], [0, 0, 0]).map(r4);
    const name = n.name.replace(/^anchor_/, '');
    if (rig.anchors[name]) continue;
    rig.anchors[name] = p;
    add(root, { name: `anchor_${name}`, translation: p });
  }

  // oars
  for (const o of oars) {
    const g = groups.get(`oar:${o.name}`);
    if (!g) continue;
    const Fi = inv(world[o.feather]);
    const grip = pt(mul(Fi, world[byName(`anchor_grip_${o.name}`)]), [0, 0, 0]).map(r4);
    const blade = pt(mul(Fi, world[byName(`blade_tip_${o.name}`)]), [0, 0, 0]).map(r4);
    const sweep = add(root, { name: `sweep_${o.name}`, translation: o.lock.map(r4) });
    const lift = add(sweep, { name: `lift_${o.name}` });
    const feather = add(lift, { name: `feather_${o.name}` });
    add(feather, { name: `oar_${o.name}`, mesh: mesh(g, `${id}-oar-${o.name}`) });
    add(feather, { name: `grip_${o.name}`, translation: grip });
    add(feather, { name: `blade_${o.name}`, translation: blade });
    // the blade's own extent, to tell which feather angle is square (blade tall) and which flat
    let by = [Infinity, -Infinity], bz = [Infinity, -Infinity];
    for (const G of g.values()) for (let k = 0; k < G.pos.length; k += 3) {
      if (Math.abs(G.pos[k]) < Math.abs(blade[0]) - 0.45) continue; // the outboard 45 cm
      by = [Math.min(by[0], G.pos[k + 1]), Math.max(by[1], G.pos[k + 1])]; bz = [Math.min(bz[0], G.pos[k + 2]), Math.max(bz[1], G.pos[k + 2])];
    }
    rig.oars.push({
      name: o.name, side: o.side, station: /aft/.test(o.name) ? 'aft' : 'forward',
      lock: o.lock.map(r4), moored: o.moored ? o.moored.map(r4) : null, mooredSweepDeg: o.mooredSweepDeg,
      grip, blade, inboardM: r4(Math.hypot(...grip)), outboardM: r4(Math.hypot(...blade)), lengthM: r4(Math.hypot(blade[0] - grip[0], blade[1] - grip[1], blade[2] - grip[2])),
      bladeHeightM: r4(by[1] - by[0]), bladeWidthM: r4(bz[1] - bz[0]),
    });
  }

  // the sliding seat (scull): a node at the middle of its travel; the seat's top is a child
  if (slideIdx >= 0) {
    const ex = nodes[slideIdx].extras?.handMotion ?? {};
    const base = ex.position ?? nodes[slideIdx].translation ?? [0, 0, 0];
    const s = add(root, { name: 'slide_seat', translation: base.map(r4) });
    add(s, { name: 'seat', mesh: mesh(groups.get('slide'), `${id}-seat`) });
    const contact = nodes.findIndex((n, i) => world[i] && n.name === 'seat_contact');
    const top = contact >= 0 ? pt(mul(inv(world[slideIdx]), world[contact]), [0, 0, 0]).map(r4) : [0, 0, 0];
    add(s, { name: 'seat_top', translation: top });
    rig.slide = { base: base.map(r4), travelM: ex.travel ?? 0, seatTop: top };
    rig.anchors.rower_seat = [r4(base[0] + top[0]), r4(base[1] + top[1]), r4(base[2] + top[2])];
  }

  // the hull volume (not drawn: craft/row/RowModel.js hands it to the renderer's hull mask)
  const mi = out.meshes.push({ name: `${id}-water-mask`, primitives: [{ attributes: { POSITION: accessor(Float32Array.from(mask.pos), 'VEC3', 34962, true) }, indices: accessor(Uint16Array.from(mask.idx), 'SCALAR', 34963), mode: 4 }] }) - 1;
  add(root, { name: 'water_mask', mesh: mi });

  // ---- write
  const binAll = Buffer.concat(chunks);
  const binPad = (4 - (binAll.length % 4)) % 4;
  const bin = binPad ? Buffer.concat([binAll, Buffer.alloc(binPad)]) : binAll;
  out.buffers.push({ byteLength: bin.length });
  let js = Buffer.from(JSON.stringify(out), 'utf8');
  if (js.length % 4) js = Buffer.concat([js, Buffer.alloc(4 - (js.length % 4), 0x20)]);
  const head = Buffer.alloc(12);
  head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + js.length + 8 + bin.length, 8);
  const jh = Buffer.alloc(8); jh.writeUInt32LE(js.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
  const bh = Buffer.alloc(8); bh.writeUInt32LE(bin.length, 0); bh.writeUInt32LE(0x004e4942, 4);
  const file = join(OUT, `${id}.glb`);
  writeFileSync(file, Buffer.concat([head, jh, js, bh, bin]));
  rmSync(tmp, { recursive: true, force: true });
  rig.file = { name: `${id}.glb`, bytes: 12 + 8 + js.length + 8 + bin.length, drawCalls: out.meshes.reduce((s, m) => s + m.primitives.length, 0) - 1, materials: out.materials.length, textures: (out.images ?? []).length };
  writeFileSync(join(RIG, `${id}.json`), JSON.stringify(rig, null, 1) + '\n');
  console.log(`${id}: ${rig.triangles} triangles, ${rig.file.drawCalls} draw calls, ${(rig.file.bytes / 1e6).toFixed(2)} MB → ${file}`);
  console.log(`   hull ${rig.hull.lengthM} × ${rig.hull.beamM} × ${rig.hull.heightM} m · ${rig.oars.length} oars (${rig.oars.map((o) => `${o.name} ${o.lengthM} m, inboard ${o.inboardM}, blade ${o.bladeHeightM}×${o.bladeWidthM}`).join('; ')})`);
  console.log(`   anchors ${Object.entries(rig.anchors).map(([k, v]) => `${k} [${v}]`).join(' ')}${rig.slide ? ` · slide ${rig.slide.travelM} m about z ${rig.slide.base[2]}` : ''} · mask ${rig.mask.triangles} triangles`);
}

// The hull as a closed volume: at each of `stations` sections along the boat, the hull's own outline
// (its triangles cut by that plane), taken as the greatest half-breadth at each of `levels` heights,
// set in by `inset`, from the keel to just under the sheer; a lid across the top; ends closed.
function hullVolume(hull, ext, o) {
  const { stations = 28, levels = 9, inset = 0.012, lidDrop = 0.012, endTrim = 0.02 } = o;
  const P = hull.pos, T = hull.idx;
  const z0 = ext[2][0] + endTrim, z1 = ext[2][1] - endTrim;
  const sections = [];
  for (let i = 0; i <= stations; i++) {
    // closer stations toward the ends, where a hull changes fastest
    const u = i / stations, e = 0.5 - 0.5 * Math.cos(Math.PI * u);
    const z = z0 + (z1 - z0) * (0.35 * u + 0.65 * e);
    const pts = [];
    for (let k = 0; k < T.length; k += 3) {
      const tri = [T[k], T[k + 1], T[k + 2]].map((v) => [P[v * 3], P[v * 3 + 1], P[v * 3 + 2]]);
      for (let a = 0; a < 3; a++) {
        const p = tri[a], q = tri[(a + 1) % 3];
        if ((p[2] - z) * (q[2] - z) > 0 || p[2] === q[2]) continue;
        const t = (z - p[2]) / (q[2] - p[2]);
        pts.push([Math.abs(p[0] + (q[0] - p[0]) * t), p[1] + (q[1] - p[1]) * t]);
      }
    }
    if (pts.length < 4) { sections.push(null); continue; }
    let yLo = Infinity, yHi = -Infinity;
    for (const p of pts) { yLo = Math.min(yLo, p[1]); yHi = Math.max(yHi, p[1]); }
    // the sheer here: the highest point of the OUTER half of the section (a thwart or a deck inboard does not count)
    let xMax = 0; for (const p of pts) xMax = Math.max(xMax, p[0]);
    let sheer = -Infinity; for (const p of pts) if (p[0] > 0.6 * xMax) sheer = Math.max(sheer, p[1]);
    const top = (o.lidAt === 'top' ? yHi : sheer) - lidDrop;
    const row = [];
    for (let j = 0; j <= levels; j++) {
      const v = j / levels;
      const y = yLo + (top - yLo) * (1 - (1 - v) * (1 - v)); // closer levels near the keel, where the section turns
      // the greatest half-breadth of the outline at or below this height (so the volume never leaves the skin)
      let x = 0;
      const band = (top - yLo) / levels;
      for (const p of pts) if (p[1] <= y + band * 0.5 && p[1] >= y - band * 1.5) x = Math.max(x, p[0]);
      row.push([Math.max(x - inset, 0), y + (j === 0 ? inset : 0)]);
    }
    // half-breadths never shrink going up by more than the hull does: keep the outline monotone where it flares
    sections.push({ z, row });
  }
  const live = sections.filter(Boolean);
  const pos = [], idx = [];
  const vert = (x, y, z) => { pos.push(x, y, z); return pos.length / 3 - 1; };
  const port = live.map((s) => s.row.map(([x, y]) => vert(x, y, s.z)));
  const star = live.map((s) => s.row.map(([x, y]) => vert(-x, y, s.z)));
  const nj = port[0].length;
  for (let i = 0; i < live.length - 1; i++) {
    for (let j = 0; j < nj - 1; j++) {
      const a = port[i][j], b = port[i + 1][j], c = port[i + 1][j + 1], d = port[i][j + 1];
      idx.push(a, d, b, d, c, b);
      const a2 = star[i][j], b2 = star[i + 1][j], c2 = star[i + 1][j + 1], d2 = star[i][j + 1];
      idx.push(a2, b2, d2, b2, c2, d2);
    }
    // the bottom between the two keel points, and the lid between the two sheer points
    idx.push(port[i][0], port[i + 1][0], star[i][0], star[i][0], port[i + 1][0], star[i + 1][0]);
    const t = nj - 1;
    idx.push(port[i][t], star[i][t], port[i + 1][t], star[i][t], star[i + 1][t], port[i + 1][t]);
  }
  // the two ends
  for (const e of [0, live.length - 1]) for (let j = 0; j < nj - 1; j++) idx.push(port[e][j], star[e][j], port[e][j + 1], star[e][j], star[e][j + 1], port[e][j + 1]);
  return { pos, idx };
}

// ------------------------------------------------------------------ the two boats
const rowboat = arg('rowboat'), scull = arg('scull');
if (!rowboat && !scull) { console.error('usage: convert-boats.mjs --rowboat=<package dir> --scull=<package dir>'); process.exit(2); }
if (rowboat) convert('rowboat', rowboat, { hull: ['hull'], mask: { inset: 0.012, lidDrop: 0.015 } });
// the scull is decked: its shell is closed, and the lid of the volume is the deck itself
if (scull) convert('scull', scull, { hull: ['scull_hull'], mask: { inset: 0.008, lidDrop: 0.006, lidAt: 'top', stations: 40, levels: 6 } });
