// The Astra material's fitted tables and shader text: packed as the source packs them, every table
// the shader names is there, and (where the source's own copy is on this machine) the values are
// the source's, merged as the source merges them (07 Glass).
import { ok, done } from '../_t';
import { existsSync, readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { resolve, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { packTables, SOURCE } from '../../../src/arcade/ui/astra/tables';
import { COMMON, MATERIALS, STAGE, BLUR, PRESENT } from '../../../src/arcade/ui/astra/wgsl';
import TABLES from '../../../src/arcade/ui/astra/data/tables.json';

const here = dirname(fileURLToPath(import.meta.url));
const t = packTables();
ok('256 texels wide, four floats a texel', t.width === 256 && t.data.length === t.width * t.height * 4);
const names = Object.keys(TABLES as Record<string, number[][]>);
ok('a row for every table', names.every((n) => Number.isInteger(t.rows[n])) && new Set(Object.values(t.rows)).size === names.length);
let headers = true, values = true;
for (const n of names) {
  const recs = (TABLES as unknown as Record<string, number[][]>)[n];
  const row = t.rows[n], stride = recs[0].length / 4;
  if (t.data[row * 4] !== row + 1 + stride * recs.length || t.data[row * 4 + 1] !== stride || t.data[row * 4 + 2] !== recs.length) headers = false;
  // (the texture holds 32-bit floats)
  const near = (a: number, b: number): boolean => Math.abs(a - b) <= 1e-6 * Math.max(1, Math.abs(b));
  if (!near(t.data[(row + 1) * 4], recs[0][0]) || !near(t.data[(row + stride * recs.length) * 4 + 3], recs[recs.length - 1][recs[0].length - 1])) values = false;
}
ok('each header holds the index after its last parameter, its stride and its count (main.js materialTable)', headers);
ok('each table\'s first and last values sit where the header says', values);
const shader = COMMON + MATERIALS + STAGE;
const used = Array.from(new Set(Array.from(shader.matchAll(/\bT_([A-Za-z0-9]+)\b/g)).map((m) => m[1])));
const missing = used.filter((n) => !(n in t.rows));
ok('every table the shader names is packed', missing.length === 0 && used.length >= 10, { used: used.length, missing });
ok('the shader has no leftover GLSL', !/\bvec[234]\(|\bfloat \w+\s*=|#ifdef|#define/.test(shader + BLUR + PRESENT));
// (the edge multiplier is what a rim bends by: 1 at rest, plus whatever a piece in motion or in use adds; with
// "Glass that bends the light" off it is 0 and nothing bends. The Hubs lens is the Hubs lens until it is pressed.)
ok('at rest the edge multiplier is exactly 1, and 0 with bending switched off', /var<private> EDGE: f32 = 1\.0;/.test(MATERIALS) && /let bendOn = select\(1\.0, 0\.0, \(U\.flags & 8u\) != 0u\);/.test(STAGE) && /EDGE = bendOn \+ R\.more\.z;/.test(STAGE));
ok('the Hubs lens\'s pressed figure and a field\'s depth are 0 at rest, where each draws exactly what it drew before', /let A = clamp\(R\.more\.y, 0\.0, 1\.5\);/.test(MATERIALS) && /if \(depth <= 0\.002\) \{ return c; \}/.test(MATERIALS));
// (Astra Reference: a button's face is shaded over a solid base in place of the scene; nothing else is, in any style)
ok('only a lens marked as a button\'s face is shaded over a solid base, and what lies behind it is then never sampled', /var<private> SOLID: vec4f = vec4f\(0\.0\);/.test(COMMON) && /fn scene\(p: vec2f\) -> vec3f \{ if \(SOLID\.a > 0\.5\) \{ return SOLID\.rgb; \}/.test(COMMON) && /fn soft\(p: vec2f\) -> vec3f \{ if \(SOLID\.a > 0\.5\) \{ return SOLID\.rgb; \}/.test(COMMON) && /SOLID = vec4f\(0\.0\);\s*if \(kind >= 20 && kind < 33 && R\.iradii\.w < -0\.5\) \{ SOLID = vec4f\(R\.iradii\.xyz, 1\.0\); \}/.test(STAGE));
ok('the source frame\'s geometry is the source\'s (glass.glsl outerBounds)', SOURCE.frame.rect.join() === '383.02,24.94,1485.21,1001.62' && SOURCE.artboard.w === 1535 && SOURCE.artboard.h === 1024);

// ---- against the source itself, when its read-only copy is here (.local/ref, not in the repository)
const ref = resolve(here, '../../../../../.local/ref/astra-3b61c4a/public');
if (existsSync(resolve(ref, 'materials.json'))) {
  const part = (f: string): Record<string, number[][]> => JSON.parse(readFileSync(resolve(ref, f), 'utf8'));
  // main.js: Object.assign({}, materials, highlights, frost): a later file's table replaces an earlier one's
  const merged = { ...part('materials.json'), ...part('highlights.json'), ...part('frost.json') };
  const differ = names.filter((n) => JSON.stringify(merged[n]) !== JSON.stringify((TABLES as unknown as Record<string, number[][]>)[n]));
  ok('every table is the source\'s, value for value, as the source merges its three files', differ.length === 0, differ);
  const sha = createHash('sha256').update(readFileSync(resolve(ref, 'materials.json'))).digest('hex');
  ok('the source copy is the one recorded (materials.json)', sha === 'b5310ad1d4f912ad59028436008b5de86cf5bbdb028205f778d79834d2fb73a4', sha);
} else {
  console.log('note the source\'s own copy is not on this machine (.local/ref/astra-3b61c4a): values not compared with it here');
}
done();
