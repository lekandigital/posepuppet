#!/usr/bin/env node
// pack-animal.mjs — make a game-sized .glb of a rigged animal package without touching its rig.
//
//   node pack-animal.mjs <in.glb> <out.glb> <config.json> [--report=<file.json>]
//
// What it does (and nothing else):
//   - every skinned mesh node becomes one mesh with one primitive per source primitive, on the
//     first skin (Tidewater's SkinnedModel draws the first skinned mesh node only);
//   - the attributes the engine does not read are dropped (tangents, second and later UV sets, colours);
//   - joint indices are stored as bytes when they fit; weights as normalised bytes when asked;
//   - embedded images are resized with ffmpeg and re-encoded (config.images, by image index);
//   - only the clips named in config.clips are kept, renamed; a channel that never leaves the
//     node's rest value is dropped; keys that lie on the line between their neighbours (within a
//     stated tolerance) are dropped;
//   - material extensions the engine ignores are removed from the file.
// The skeleton, the inverse bind matrices, the vertices, their joints and their weights (up to the
// byte rounding, when asked) and the kept keys are the source's own. Nothing is scaled.
//
// No dependencies beyond Node and an `ffmpeg` on the path. 05 Bird, 2026-12-09.
import { readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

const [inFile, outFile, cfgFile] = process.argv.slice(2);
if (!inFile || !outFile || !cfgFile) { console.error('usage: node pack-animal.mjs <in.glb> <out.glb> <config.json> [--report=file]'); process.exit(2); }
const reportFile = (process.argv.find((a) => a.startsWith('--report=')) || '').slice(9);
const cfg = JSON.parse(readFileSync(cfgFile, 'utf8'));

// ------------------------------------------------------------------ read
const buf = readFileSync(inFile);
const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
let off = 12, src = null, bin = null;
while (off < buf.length) {
  const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
  if (type === 0x4e4f534a) src = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString('utf8'));
  else if (type === 0x004e4942) bin = buf.subarray(off + 8, off + 8 + len);
  off += 8 + len;
}
if (!src || !bin) throw new Error('GLB needs a JSON and a BIN chunk');

const COMP = { SCALAR: 1, VEC2: 2, VEC3: 3, VEC4: 4, MAT4: 16 };
const ARR = { 5120: Int8Array, 5121: Uint8Array, 5122: Int16Array, 5123: Uint16Array, 5125: Uint32Array, 5126: Float32Array };
const GET = { 5120: 'getInt8', 5121: 'getUint8', 5122: 'getInt16', 5123: 'getUint16', 5125: 'getUint32', 5126: 'getFloat32' };
const NORM = { 5120: 127, 5121: 255, 5122: 32767, 5123: 65535 };
const bdv = new DataView(bin.buffer, bin.byteOffset, bin.byteLength);

function read(i) {
  const a = src.accessors[i];
  if (a.sparse) throw new Error('sparse accessor');
  const n = COMP[a.type], A = ARR[a.componentType], out = new A(a.count * n);
  const bv = src.bufferViews[a.bufferView];
  const base = (bv.byteOffset || 0) + (a.byteOffset || 0), size = A.BYTES_PER_ELEMENT, stride = bv.byteStride || n * size;
  const get = GET[a.componentType];
  for (let k = 0; k < a.count; k++) for (let c = 0; c < n; c++) out[k * n + c] = bdv[get](base + k * stride + c * size, true);
  return { array: out, type: a.type, normalized: !!a.normalized, componentType: a.componentType, count: a.count };
}
function readFloat(i) {
  const r = read(i);
  if (r.array instanceof Float32Array) return r.array;
  const k = r.normalized ? 1 / NORM[r.componentType] : 1;
  return Float32Array.from(r.array, (x) => Math.max(x * k, -1));
}

// ------------------------------------------------------------------ write
const chunks = []; let binLen = 0;
const out = {
  asset: { version: '2.0', generator: 'tidewater pack-animal.mjs (from ' + (src.asset.generator || 'unknown') + ')' },
  scene: 0, scenes: [{ nodes: src.scenes[src.scene || 0].nodes }],
  nodes: [], meshes: [], skins: [], materials: [], textures: [], images: [], samplers: src.samplers || [], animations: [],
  accessors: [], bufferViews: [], buffers: [{ byteLength: 0 }],
};
function addView(bytes, target) {
  const pad = (4 - (binLen % 4)) % 4;
  if (pad) { chunks.push(Buffer.alloc(pad)); binLen += pad; }
  const v = { buffer: 0, byteOffset: binLen, byteLength: bytes.byteLength };
  if (target) v.target = target;
  chunks.push(Buffer.from(bytes.buffer, bytes.byteOffset, bytes.byteLength)); binLen += bytes.byteLength;
  out.bufferViews.push(v);
  return out.bufferViews.length - 1;
}
const CT = new Map([[Int8Array, 5120], [Uint8Array, 5121], [Int16Array, 5122], [Uint16Array, 5123], [Uint32Array, 5125], [Float32Array, 5126]]);
function addAccessor(array, type, { normalized = false, minmax = false, target } = {}) {
  const n = COMP[type], a = { bufferView: addView(array, target), componentType: CT.get(array.constructor), count: array.length / n, type };
  if (normalized) a.normalized = true;
  if (minmax) {
    const mn = new Array(n).fill(Infinity), mx = new Array(n).fill(-Infinity);
    for (let k = 0; k < array.length; k++) { const c = k % n; if (array[k] < mn[c]) mn[c] = array[k]; if (array[k] > mx[c]) mx[c] = array[k]; }
    a.min = mn; a.max = mx;
  }
  out.accessors.push(a);
  return out.accessors.length - 1;
}

const report = { source: inFile, sourceBytes: buf.length, meshes: [], images: [], clips: [], dropped: { attributes: {}, clips: [] } };

// ---- nodes: as they are; every skinned mesh is gathered onto the first skinned mesh node
const meshNodes = src.nodes.map((n, i) => ({ n, i })).filter((x) => x.n.mesh !== undefined && x.n.skin !== undefined);
if (!meshNodes.length) throw new Error('no skinned mesh node');
const skinIndex = meshNodes[0].n.skin;
for (const m of meshNodes) if (m.n.skin !== skinIndex) throw new Error('mesh nodes use different skins');
out.nodes = src.nodes.map((n, i) => {
  const o = {};
  for (const k of ['name', 'children', 'translation', 'rotation', 'scale', 'matrix']) if (n[k] !== undefined) o[k] = n[k];
  if (i === meshNodes[0].i) { o.mesh = 0; o.skin = 0; }
  return o;
});

// ---- skin
{
  const sk = src.skins[skinIndex];
  const o = { joints: sk.joints };
  if (sk.skeleton !== undefined) o.skeleton = sk.skeleton;
  if (sk.name) o.name = sk.name;
  if (sk.inverseBindMatrices !== undefined) o.inverseBindMatrices = addAccessor(readFloat(sk.inverseBindMatrices), 'MAT4');
  out.skins.push(o);
}
const jointCount = src.skins[skinIndex].joints.length;

// ---- the one mesh
const KEEP = new Set(['POSITION', 'NORMAL', 'TEXCOORD_0', 'JOINTS_0', 'WEIGHTS_0']);
const prims = [];
let tris = 0, verts = 0;
for (const m of meshNodes) for (const p of src.meshes[m.n.mesh].primitives) {
  if (p.targets && p.targets.length) throw new Error('morph targets: the engine has none');
  if ((p.mode ?? 4) !== 4) throw new Error('only triangle lists');
  if (p.attributes.JOINTS_1) throw new Error('more than four influences per vertex: the engine skins with four');
  const A = {};
  for (const k of Object.keys(p.attributes)) {
    if (!KEEP.has(k)) { report.dropped.attributes[k] = (report.dropped.attributes[k] || 0) + 1; continue; }
    const r = read(p.attributes[k]);
    if (k === 'POSITION') A.POSITION = addAccessor(Float32Array.from(r.array), 'VEC3', { minmax: true, target: 34962 });
    else if (k === 'NORMAL') A.NORMAL = addAccessor(Float32Array.from(r.array), 'VEC3', { target: 34962 });
    else if (k === 'TEXCOORD_0') A.TEXCOORD_0 = addAccessor(readFloat(p.attributes[k]), 'VEC2', { target: 34962 });
    else if (k === 'JOINTS_0') {
      let mx = 0; for (const j of r.array) if (j > mx) mx = j;
      if (mx >= jointCount) throw new Error('a joint index beyond the skin');
      A.JOINTS_0 = addAccessor(mx < 256 ? Uint8Array.from(r.array) : Uint16Array.from(r.array), 'VEC4', { target: 34962 });
    } else if (k === 'WEIGHTS_0') {
      const w = readFloat(p.attributes[k]);
      if (cfg.weights === 'u8') {
        // rounded so that each vertex's four still sum to exactly 255
        const b = new Uint8Array(w.length);
        for (let v = 0; v < w.length; v += 4) {
          const s = w[v] + w[v + 1] + w[v + 2] + w[v + 3] || 1;
          let sum = 0, big = 0;
          for (let c = 0; c < 4; c++) { b[v + c] = Math.round((w[v + c] / s) * 255); sum += b[v + c]; if (b[v + c] > b[v + big]) big = c; }
          b[v + big] += 255 - sum;
        }
        A.WEIGHTS_0 = addAccessor(b, 'VEC4', { normalized: true, target: 34962 });
      } else A.WEIGHTS_0 = addAccessor(w, 'VEC4', { target: 34962 });
    }
  }
  const o = { attributes: A, material: p.material };
  const count = src.accessors[p.attributes.POSITION].count;
  if (p.indices !== undefined) {
    const ix = read(p.indices).array;
    o.indices = addAccessor(count < 65536 ? Uint16Array.from(ix) : Uint32Array.from(ix), 'SCALAR', { target: 34963 });
    tris += ix.length / 3;
  } else tris += count / 3;
  verts += count;
  prims.push(o);
  report.meshes.push({ from: src.meshes[m.n.mesh].name || m.n.mesh, material: p.material, vertices: count });
}
out.meshes.push({ name: cfg.name || 'animal', primitives: prims });
report.triangles = tris; report.vertices = verts; report.joints = jointCount;

// ---- materials, textures, images
out.materials = (src.materials || []).map((m) => {
  const o = { name: m.name, pbrMetallicRoughness: { ...(m.pbrMetallicRoughness || {}) } };
  for (const k of ['normalTexture', 'alphaMode', 'alphaCutoff', 'doubleSided']) if (m[k] !== undefined) o[k] = m[k];
  return o;
});
out.textures = (src.textures || []).map((t) => ({ source: t.source, ...(t.sampler !== undefined ? { sampler: t.sampler } : {}) }));
const usedImages = new Set();
for (const m of out.materials) {
  const pbr = m.pbrMetallicRoughness;
  for (const t of [pbr.baseColorTexture, pbr.metallicRoughnessTexture, m.normalTexture]) if (t) usedImages.add(out.textures[t.index].source);
}
const tmp = mkdtempSync(join(process.env.TMPDIR || tmpdir(), 'pack-animal-'));
try {
  out.images = (src.images || []).map((im, i) => {
    const bv = src.bufferViews[im.bufferView];
    let bytes = bin.subarray(bv.byteOffset || 0, (bv.byteOffset || 0) + bv.byteLength), mime = im.mimeType;
    const want = (cfg.images || {})[String(i)];
    if (!usedImages.has(i)) {
      // an image no kept material reads: one grey pixel keeps the indices as they were
      bytes = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAIAAACQd1PeAAAADElEQVR4nGNoaGgAAAMEAYFL09IQAAAAAElFTkSuQmCC', 'base64'); mime = 'image/png';
      report.images.push({ index: i, unused: true });
    } else if (want) {
      const ext = mime === 'image/png' ? 'png' : 'jpg', inP = join(tmp, `in${i}.${ext}`), as = want.as || 'jpeg', outP = join(tmp, `out${i}.${as === 'png' ? 'png' : 'jpg'}`);
      writeFileSync(inP, bytes);
      const args = ['-nostdin', '-loglevel', 'error', '-y', '-i', inP, '-vf', `scale=${want.size}:${want.size}:flags=lanczos`];
      if (as === 'jpeg') args.push('-q:v', String(want.q ?? 3), '-pix_fmt', 'yuvj444p');
      args.push(outP);
      execFileSync('ffmpeg', args);
      const before = bytes.length;
      bytes = readFileSync(outP); mime = as === 'png' ? 'image/png' : 'image/jpeg';
      report.images.push({ index: i, size: want.size, as, bytes: bytes.length, was: before });
    } else report.images.push({ index: i, kept: true, bytes: bytes.length });
    return { mimeType: mime, bufferView: addView(bytes) };
  });
} finally { rmSync(tmp, { recursive: true, force: true }); }

// ---- clips
const tol = { rotationDeg: 0.05, translation: 0.0002, scale: 0.0005, ...(cfg.keyTolerance || {}) };
const restOf = (node, path) => {
  const n = src.nodes[node];
  if (n.matrix) return null; // (not met in these files; such a channel is simply kept)
  return path === 'rotation' ? (n.rotation || [0, 0, 0, 1]) : path === 'translation' ? (n.translation || [0, 0, 0]) : (n.scale || [1, 1, 1]);
};
function differs(a, ao, b, bo, path) {
  if (path === 'rotation') {
    const d = Math.abs(a[ao] * b[bo] + a[ao + 1] * b[bo + 1] + a[ao + 2] * b[bo + 2] + a[ao + 3] * b[bo + 3]);
    return 2 * Math.acos(Math.min(1, d)) * 180 / Math.PI > tol.rotationDeg;
  }
  const t = path === 'translation' ? tol.translation : tol.scale;
  return Math.abs(a[ao] - b[bo]) > t || Math.abs(a[ao + 1] - b[bo + 1]) > t || Math.abs(a[ao + 2] - b[bo + 2]) > t;
}
// keys to keep so that linear interpolation (normalised, for rotations: what the engine does) stays within tolerance
function reduce(times, values, w, path) {
  const n = times.length;
  if (n <= 2) return [...Array(n).keys()];
  const keep = [0], tmpv = new Float32Array(4);
  let a = 0;
  const fits = (a, e) => {
    for (let k = a + 1; k < e; k++) {
      const f = (times[k] - times[a]) / (times[e] - times[a]);
      if (w === 4) {
        const d = values[a * 4] * values[e * 4] + values[a * 4 + 1] * values[e * 4 + 1] + values[a * 4 + 2] * values[e * 4 + 2] + values[a * 4 + 3] * values[e * 4 + 3];
        const sb = d < 0 ? -f : f; let l = 0;
        for (let c = 0; c < 4; c++) { tmpv[c] = values[a * 4 + c] * (1 - f) + values[e * 4 + c] * sb; l += tmpv[c] * tmpv[c]; }
        l = 1 / Math.sqrt(l); for (let c = 0; c < 4; c++) tmpv[c] *= l;
      } else for (let c = 0; c < 3; c++) tmpv[c] = values[a * 3 + c] + (values[e * 3 + c] - values[a * 3 + c]) * f;
      if (differs(tmpv, 0, values, k * w, path)) return false;
    }
    return true;
  };
  while (a < n - 1) {
    let e = a + 1;
    while (e + 1 < n && fits(a, e + 1)) e++;
    keep.push(e); a = e;
  }
  return keep;
}
for (const [from, to] of Object.entries(cfg.clips || {})) {
  const an = (src.animations || []).find((x) => x.name === from);
  if (!an) throw new Error('no clip named ' + from);
  const o = { name: to, channels: [], samplers: [] };
  let t0 = Infinity, t1 = 0, keysIn = 0, keysOut = 0, dropped = 0, spans = false;
  const kept = [];
  for (const ch of an.channels) {
    if (ch.target.node === undefined || ch.target.path === 'weights') continue;
    const smp = an.samplers[ch.sampler];
    if ((smp.interpolation || 'LINEAR') === 'CUBICSPLINE') throw new Error('cubic spline keys in ' + from);
    const times = readFloat(smp.input), values = readFloat(smp.output), path = ch.target.path, w = path === 'rotation' ? 4 : 3;
    t0 = Math.min(t0, times[0]); t1 = Math.max(t1, times[times.length - 1]); keysIn += times.length;
    const rest = restOf(ch.target.node, path);
    let moves = !rest;
    if (rest) for (let k = 0; k < times.length && !moves; k++) if (differs(values, k * w, rest, 0, path)) moves = true;
    if (!moves) { dropped++; continue; }
    kept.push({ node: ch.target.node, path, times, values, w, step: smp.interpolation === 'STEP' });
  }
  for (const c of kept) {
    const idx = c.step ? [...Array(c.times.length).keys()] : reduce(c.times, c.values, c.w, c.path);
    const T = new Float32Array(idx.length), V = new Float32Array(idx.length * c.w);
    idx.forEach((k, j) => { T[j] = c.times[k]; for (let q = 0; q < c.w; q++) V[j * c.w + q] = c.values[k * c.w + q]; });
    if (T[0] <= t0 + 1e-6 && T[T.length - 1] >= t1 - 1e-6) spans = true;
    keysOut += idx.length;
    c.T = T; c.V = V;
  }
  // the engine takes a clip's start and length from its channels: one of them must span the whole clip
  if (!spans && kept.length && t1 > t0) {
    const c = kept[0], w = c.w, T = new Float32Array([t0, t1]), V = new Float32Array(2 * w), last = c.T.length - 1;
    if (c.T.length === 1 || (c.T[0] > t0 + 1e-6 || c.T[last] < t1 - 1e-6)) {
      const TT = [], VV = [];
      if (c.T[0] > t0 + 1e-6) { TT.push(t0); for (let q = 0; q < w; q++) VV.push(c.V[q]); }
      for (let k = 0; k < c.T.length; k++) { TT.push(c.T[k]); for (let q = 0; q < w; q++) VV.push(c.V[k * w + q]); }
      if (c.T[last] < t1 - 1e-6) { TT.push(t1); for (let q = 0; q < w; q++) VV.push(c.V[last * w + q]); }
      c.T = Float32Array.from(TT); c.V = Float32Array.from(VV);
    }
    void T; void V;
  }
  for (const c of kept) {
    o.samplers.push({ input: addAccessor(c.T, 'SCALAR', { minmax: true }), output: addAccessor(c.V, c.w === 4 ? 'VEC4' : 'VEC3'), interpolation: c.step ? 'STEP' : 'LINEAR' });
    o.channels.push({ sampler: o.samplers.length - 1, target: { node: c.node, path: c.path } });
  }
  out.animations.push(o);
  report.clips.push({ name: to, from, seconds: +(t1 - (t0 === Infinity ? 0 : t0)).toFixed(4), channels: kept.length, channelsAtRest: dropped, keys: keysOut, keysWere: keysIn });
}
report.dropped.clips = (src.animations || []).map((a) => a.name).filter((n) => !(n in (cfg.clips || {})));

// ------------------------------------------------------------------ the file
const pad4 = (b, fill) => { const p = (4 - (b.length % 4)) % 4; return p ? Buffer.concat([b, Buffer.alloc(p, fill)]) : b; };
let binOut = pad4(Buffer.concat(chunks), 0);
out.buffers[0].byteLength = binOut.length;
if (!out.samplers.length) delete out.samplers;
const jsonOut = pad4(Buffer.from(JSON.stringify(out), 'utf8'), 0x20);
const head = Buffer.alloc(12);
head.writeUInt32LE(0x46546c67, 0); head.writeUInt32LE(2, 4); head.writeUInt32LE(12 + 8 + jsonOut.length + 8 + binOut.length, 8);
const jh = Buffer.alloc(8); jh.writeUInt32LE(jsonOut.length, 0); jh.writeUInt32LE(0x4e4f534a, 4);
const bh = Buffer.alloc(8); bh.writeUInt32LE(binOut.length, 0); bh.writeUInt32LE(0x004e4942, 4);
writeFileSync(outFile, Buffer.concat([head, jh, jsonOut, bh, binOut]));
report.out = outFile; report.bytes = 12 + 8 + jsonOut.length + 8 + binOut.length;
if (reportFile) writeFileSync(reportFile, JSON.stringify(report, null, 1));
console.log(`${outFile}: ${(report.bytes / 1e6).toFixed(2)} MB (was ${(buf.length / 1e6).toFixed(2)}), ${tris} triangles, ${verts} vertices, ${jointCount} joints, ${out.animations.length} clips`);
for (const c of report.clips) console.log(`  clip ${c.name} (${c.from}): ${c.seconds} s, ${c.channels} channels (${c.channelsAtRest} at rest dropped), ${c.keys} keys of ${c.keysWere}`);
for (const im of report.images) console.log('  image', JSON.stringify(im));
