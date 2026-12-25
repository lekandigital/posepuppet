// The M.33's paint (src/arcade/craft/seaplane/livery.ts): the red Porco Rosso finish is hers by default (Lekan,
// 2026-12-25), the blue is asked for by name, and the two files are the same aircraft in everything the game binds to:
// every node, the seven needles and their dials, the seven pivots, both clips, every mesh's primitives.
//   npx tsx test/arcade/seaplane/livery.ts
import { readFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { ok, done } from '../_t';

{
  const { liveryFor, LIVERIES } = await import('../../../src/arcade/craft/seaplane/livery');
  const { INSTRUMENTS } = await import('../../../src/arcade/craft/seaplane/instruments');
  const here = dirname(fileURLToPath(import.meta.url));
  const models = join(here, '../../../public/models/arcade');
  const RED = 'm33-porco-rosso.glb', BLUE = 'm33.glb';

  // ---- which file, for which address
  const none = liveryFor('m33', null, BLUE);
  ok('with nothing in the address the M.33 is the red Porco Rosso one', none.file === RED && none.livery === 'porco-rosso' && !none.unknown, none);
  ok('?m33Livery=blue is the blue one: the alternate paint is kept, by name', liveryFor('m33', 'blue', BLUE).file === BLUE && liveryFor('m33', 'blue', BLUE).livery === 'blue');
  ok('?m33Livery=porco-rosso (every address written before 2026-12-25) still gives the red one', liveryFor('m33', 'porco-rosso', BLUE).file === RED);
  ok('the name is read without regard to case or spaces round it', liveryFor('m33', ' Blue ', BLUE).file === BLUE && liveryFor('m33', 'PORCO-ROSSO', BLUE).file === RED);
  const odd = liveryFor('m33', 'green', BLUE), empty = liveryFor('m33', '', BLUE);
  ok('a name that is not a finish of hers gives the default and says it was not known; an empty value is the default', odd.file === RED && odd.unknown && empty.file === RED && !empty.unknown, { odd, empty });
  ok('the racers have one finish each: their own file whatever is asked', liveryFor('s6b', 'porco-rosso', 's6b.glb').file === 's6b.glb' && liveryFor('mc72', 'blue', 'mc72.glb').file === 'mc72.glb' && liveryFor('s6b', null, 's6b.glb').livery === null);
  ok('the flag is m33Livery and the default is one of her finishes', LIVERIES.m33.flag === 'm33Livery' && !!LIVERIES.m33.files[LIVERIES.m33.default]);

  // ---- the loader uses it (source: Seaplane.js needs the engine and is not imported here)
  const src = readFileSync(join(here, '../../../src/arcade/craft/seaplane/Seaplane.js'), 'utf8');
  ok('Seaplane.load() takes her file from liveryFor() and no longer from a comparison with "porco-rosso"', /liveryFor\( this\.id,/.test(src) && /m\.load\( base \+ paint\.file,/.test(src) && !/=== 'porco-rosso'/.test(src));
  const flags = readFileSync(join(here, '../../../src/arcade/events/seaplane/fly.flags.ts'), 'utf8');
  ok('m33Livery is a defined flag (so FLAGS.md lists it and its two values)', /name: 'm33Livery'/.test(flags) && /porco-rosso \| blue/.test(flags));

  // ---- the manifest says the same, and the files are the ones it names
  const manifest = JSON.parse(readFileSync(join(models, 'manifest.json'), 'utf8')) as { liveries: Record<string, Record<string, { file: string; bytes: number; sha256: string }>>; liveryDefault: Record<string, string>; liveryFlag: Record<string, string> };
  ok('the manifest names the same default and the same flag', manifest.liveryDefault.m33 === LIVERIES.m33.default && manifest.liveryFlag.m33 === LIVERIES.m33.flag, manifest.liveryDefault);
  const read = (file: string) => { const b = readFileSync(join(models, file)); return { b, sha: createHash('sha256').update(b).digest('hex'), json: JSON.parse(b.subarray(20, 20 + b.readUInt32LE(12)).toString('utf8')) as Gltf }; };
  interface Gltf { nodes: { name?: string; translation?: number[]; rotation?: number[]; scale?: number[]; matrix?: number[]; mesh?: number }[]; meshes: { name?: string; primitives: { indices?: number; attributes: Record<string, number> }[] }[]; materials: { name?: string }[]; animations?: { name?: string; channels: unknown[] }[]; accessors: { count: number }[]; asset?: { extras?: Record<string, unknown> } }
  const files: Record<string, ReturnType<typeof read>> = {};
  for (const [name, file] of Object.entries(LIVERIES.m33.files)) {
    const f = files[name] = read(file), rec = manifest.liveries.m33[name];
    ok(`${file} is in the build and is byte for byte the file the manifest records for "${name}" (${f.b.length} bytes)`, !!rec && rec.file === file && rec.bytes === f.b.length && rec.sha256 === f.sha, { sha: f.sha.slice(0, 16) });
  }
  const red = files['porco-rosso'].json, blue = files.blue.json;
  ok('the red file says it is the Porco Rosso finish; the blue one carries no livery mark', red.asset?.extras?.tidewaterLivery === 'porco-rosso' && blue.asset?.extras?.tidewaterLivery === undefined);

  // ---- the same aircraft under the paint
  const names = (g: Gltf) => g.nodes.map((n) => n.name ?? '');
  const rn = new Set(names(red)), bn = new Set(names(blue));
  ok(`every node of the blue file is in the red one and the other way (${bn.size} names, ${blue.nodes.length} nodes)`, red.nodes.length === blue.nodes.length && [...bn].every((n) => rn.has(n)) && [...rn].every((n) => bn.has(n)), { red: red.nodes.length, blue: blue.nodes.length });
  const tf = (g: Gltf) => g.nodes.map((n) => JSON.stringify([n.name, n.translation, n.rotation, n.scale, n.matrix, n.mesh !== undefined])).sort().join('\n');
  ok('every node stands where it stands in the blue file (translation, rotation, scale)', tf(red) === tf(blue));
  const hands = INSTRUMENTS.m33;
  const missing = hands.flatMap((h) => [h.node, h.face]).filter((n) => !rn.has(n) || !bn.has(n));
  ok(`all ${hands.length} of her cockpit needles and their dials are in both files`, hands.length === 7 && missing.length === 0, missing);
  const pivots = (s: Set<string>) => [...s].filter((n) => n.startsWith('pivot_')).sort();
  ok(`the rig: the same ${pivots(bn).length} pivots (ailerons, elevators, rudder, propellers)`, pivots(bn).length === 7 && JSON.stringify(pivots(rn)) === JSON.stringify(pivots(bn)), pivots(rn));
  const clips = (g: Gltf) => (g.animations ?? []).map((a) => `${a.name}:${a.channels.length}`).sort().join(' ');
  ok('the clips: "spin" and "control_surfaces", with the same channels', clips(red) === clips(blue) && /control_surfaces:\d+ spin:\d+/.test(clips(red)), clips(red));
  const prims = (g: Gltf) => g.meshes.map((m) => `${m.name}:${m.primitives.map((p) => (p.indices !== undefined ? g.accessors[p.indices].count : g.accessors[p.attributes.POSITION].count)).join('+')}`).sort().join('|');
  ok(`the geometry: the same ${blue.meshes.length} meshes with the same primitives`, red.meshes.length === blue.meshes.length && prims(red) === prims(blue));
  const mats = (g: Gltf) => g.materials.map((m) => m.name ?? '');
  const onlyRed = mats(red).filter((m) => !mats(blue).includes(m)), onlyBlue = mats(blue).filter((m) => !mats(red).includes(m));
  ok('what differs is the paint: two materials of the airframe, and nothing of the cockpit, the glass or the propeller', red.materials.length === blue.materials.length && onlyRed.length === 2 && onlyBlue.length === 2 && onlyRed.every((m) => /[Vv]ermilion/.test(m)) && !onlyBlue.some((m) => /Cockpit|windscreen|airscrew|Propeller/i.test(m)), { onlyRed, onlyBlue });
}
done();
