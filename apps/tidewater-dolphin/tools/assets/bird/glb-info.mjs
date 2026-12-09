// glb-info.mjs — what is inside a .glb, as far as Tidewater's loader and skinning care.
//   node glb-info.mjs <file.glb> [--json]
// No dependencies. Reads only.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
if (!file) { console.error('usage: node glb-info.mjs <file.glb>'); process.exit(2); }
const buf = readFileSync(file);
const dv = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
if (dv.getUint32(0, true) !== 0x46546c67) throw new Error('not a GLB');
let off = 12, json = null, binLen = 0;
while (off < buf.length) {
  const len = dv.getUint32(off, true), type = dv.getUint32(off + 4, true);
  if (type === 0x4e4f534a) json = JSON.parse(buf.subarray(off + 8, off + 8 + len).toString('utf8'));
  else if (type === 0x004e4942) binLen = len;
  off += 8 + len;
}
const g = json;
const acc = (i) => g.accessors[i];
const CT = { 5120: 'i8', 5121: 'u8', 5122: 'i16', 5123: 'u16', 5125: 'u32', 5126: 'f32' };
const out = {
  file, bytes: buf.length, bin: binLen,
  generator: g.asset && g.asset.generator,
  extensionsUsed: g.extensionsUsed || [], extensionsRequired: g.extensionsRequired || [],
  scenes: (g.scenes || []).length, nodes: (g.nodes || []).length,
  skins: (g.skins || []).map((s) => ({ name: s.name, joints: s.joints.length, skeleton: s.skeleton })),
  meshNodes: (g.nodes || []).map((n, i) => ({ i, name: n.name, mesh: n.mesh, skin: n.skin })).filter((n) => n.mesh !== undefined),
  meshes: (g.meshes || []).map((m, i) => ({
    i, name: m.name,
    prims: m.primitives.map((p) => ({
      material: p.material, mode: p.mode ?? 4,
      verts: acc(p.attributes.POSITION).count,
      tris: p.indices !== undefined ? acc(p.indices).count / 3 : acc(p.attributes.POSITION).count / 3,
      attrs: Object.fromEntries(Object.entries(p.attributes).map(([k, v]) => [k, CT[acc(v).componentType] + (acc(v).normalized ? 'n' : '') + ':' + acc(v).type])),
      targets: p.targets ? p.targets.length : 0,
      sparse: Object.values(p.attributes).some((v) => acc(v).sparse),
    })),
  })),
  materials: (g.materials || []).map((m) => ({
    name: m.name, alphaMode: m.alphaMode || 'OPAQUE', alphaCutoff: m.alphaCutoff, doubleSided: !!m.doubleSided,
    base: m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorTexture ? m.pbrMetallicRoughness.baseColorTexture.index : null,
    baseFactor: m.pbrMetallicRoughness && m.pbrMetallicRoughness.baseColorFactor,
    mr: m.pbrMetallicRoughness && m.pbrMetallicRoughness.metallicRoughnessTexture ? m.pbrMetallicRoughness.metallicRoughnessTexture.index : null,
    rough: m.pbrMetallicRoughness && m.pbrMetallicRoughness.roughnessFactor, metal: m.pbrMetallicRoughness && m.pbrMetallicRoughness.metallicFactor,
    normal: m.normalTexture ? m.normalTexture.index : null, occlusion: m.occlusionTexture ? m.occlusionTexture.index : null,
    emissive: m.emissiveTexture ? m.emissiveTexture.index : null, extensions: m.extensions ? Object.keys(m.extensions) : [],
  })),
  textures: (g.textures || []).map((t) => t.source),
  images: (g.images || []).map((im, i) => {
    const bv = im.bufferView !== undefined ? g.bufferViews[im.bufferView] : null;
    let w = 0, h = 0;
    if (bv) {
      const start = off0(bv), b = buf.subarray(start, start + bv.byteLength);
      if (im.mimeType === 'image/png') { w = b.readUInt32BE(16); h = b.readUInt32BE(20); }
      else if (im.mimeType === 'image/jpeg') { let p = 2; while (p < b.length) { const m = b[p + 1], l = b.readUInt16BE(p + 2); if (m >= 0xc0 && m <= 0xcf && m !== 0xc4 && m !== 0xc8 && m !== 0xcc) { h = b.readUInt16BE(p + 5); w = b.readUInt16BE(p + 7); break; } p += 2 + l; } }
    }
    return { i, name: im.name, mime: im.mimeType, bytes: bv ? bv.byteLength : null, uri: im.uri ? im.uri.slice(0, 40) : undefined, w, h };
  }),
  animations: (g.animations || []).map((a) => {
    let dur = 0; const paths = {}; const interp = {};
    for (const ch of a.channels) { const s = a.samplers[ch.sampler]; dur = Math.max(dur, acc(s.input).max ? acc(s.input).max[0] : 0); paths[ch.target.path] = (paths[ch.target.path] || 0) + 1; interp[s.interpolation || 'LINEAR'] = (interp[s.interpolation || 'LINEAR'] || 0) + 1; }
    const keys = Math.max(...a.samplers.map((s) => acc(s.input).count));
    return { name: a.name, duration: +dur.toFixed(3), channels: a.channels.length, paths, interp, maxKeys: keys };
  }),
};
function off0(bv) {
  // the BIN chunk starts after the JSON chunk
  const jsonLen = dv.getUint32(12, true);
  return 12 + 8 + jsonLen + 8 + (bv.byteOffset || 0);
}
if (process.argv.includes('--json')) console.log(JSON.stringify(out));
else {
  console.log(`${file}: ${(out.bytes / 1e6).toFixed(2)} MB, generator ${out.generator}`);
  console.log(`extensions used ${JSON.stringify(out.extensionsUsed)} required ${JSON.stringify(out.extensionsRequired)}`);
  console.log(`nodes ${out.nodes}, skins ${JSON.stringify(out.skins)}`);
  console.log(`mesh nodes ${JSON.stringify(out.meshNodes)}`);
  for (const m of out.meshes) for (const p of m.prims) console.log(`mesh ${m.i} "${m.name}": ${p.verts} verts, ${p.tris} tris, material ${p.material}, targets ${p.targets}, sparse ${p.sparse}, ${JSON.stringify(p.attrs)}`);
  for (const m of out.materials) console.log('material', JSON.stringify(m));
  console.log('textures -> images', JSON.stringify(out.textures));
  for (const im of out.images) console.log('image', JSON.stringify(im));
  for (const a of out.animations) console.log('clip', JSON.stringify(a));
}
